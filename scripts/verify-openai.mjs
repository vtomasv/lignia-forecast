// Manually invoked smoke test. Uses only the built-in synthetic sensor scenario.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { configuration } from '../server/config.mjs';
import { createLigniaServer } from '../server/index.mjs';
import { initialState } from '../src/plant.ts';

const { key, model, transcription } = configuration();
assert.ok(key, 'Falta la clave de OpenAI del servidor.');
const server = createLigniaServer({ port: 0, host: '127.0.0.1', config: { key, model, transcription } });
const { port } = await server.start();
const base = 'http://127.0.0.1:' + port;
const editor = io(base);
const wall = io(base);
try {
  await Promise.all([editor, wall].map((s) => s.connected || once(s, 'connect')));
  const init = once(editor, 'session:init');
  await editor.emitWithAck('session:join', { role: 'admin' });
  await wall.emitWithAck('session:join', { role: 'display' });
  const [{ voice }] = await init;
  let text = 'Amplía el gráfico y muestra solo los sensores S29 y S31.';
  const file = process.argv[2];
  if (file) {
    const response = await fetch(base + '/api/dot/voice', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + voice, 'Content-Type': 'audio/wav' },
      body: await readFile(file),
    });
    assert.ok(response.ok, 'Falló la transcripción de la muestra de prueba.');
    text = (await response.json()).text;
    assert.match(text, /ampl[ií]a|zoom/i);
    console.log('Voz sintética transcrita correctamente.');
  }
  const state = { ...initialState, view: 'forecast' };
  const { reply } = await editor.timeout(27000).emitWithAck('dot:ask', { text, state });
  assert.equal(reply?.engine, 'OpenAI');
  assert.deepEqual(reply.patch.subset, ['S29', 'S31']);
  assert.equal(reply.patch.zoom, true);
  const updated = once(wall, 'state:update', { signal: AbortSignal.timeout(4000) });
  assert.ok((await editor.emitWithAck('state:change', { patch: reply.patch })).ok);
  const [data] = await updated;
  assert.equal(data.state.view, 'pulse');
  const api = await (await fetch(base + '/api/v1/dashboard')).json();
  assert.deepEqual(
    api.data.sensors.map((r) => r.id),
    reply.patch.subset,
  );
  console.log('OpenAI → controlador → proyección → API. Dos señales en modo ampliado.');
  const draft = await editor
    .timeout(24000)
    .emitWithAck('decision:distill', {
      state,
      action: 'Comparar con las señales vecinas',
      outcome: 'Los sensores vecinos de S31 se mantienen estables en el simulador.',
      audience: 'operator',
    });
  assert.ok(
    draft.guidance?.length > 0 && draft.guidance.length <= 600,
    draft.error || 'No se obtuvo un borrador de pauta válido.',
  );
  console.log('Pauta sugerida para el simulador. No se guardó ni publicó.');
} finally {
  editor.disconnect();
  wall.disconnect();
  await server.stop();
}
