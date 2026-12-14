// Optional live verification with a synthetic request, an in-memory server and no plant records.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { configuration } from '../server/config.mjs';
import { createLigniaServer } from '../server/index.mjs';
const { key, model, transcription } = configuration();
assert.ok(key, 'Configura OpenAI en el servidor para la prueba en vivo.');
const server = createLigniaServer({ port: 0, host: '127.0.0.1', config: { key, model, transcription } });
const { port } = await server.start();
const base = 'http://127.0.0.1:' + port;
const user = io(base);
try {
  const start = once(user, 'session:init');
  const ack = await user.emitWithAck('session:join', { role: 'operator', name: 'Prueba' });
  assert.equal(ack.ok, true);
  const [{ personal, voice }] = await start;
  const before = server.getSnapshot();
  let text =
    'Dot, crea una skill para el sensor S31. Si supera los ochenta puntos destaca el último valor y dime el cambio en una hora.';
  if (process.argv[2]) {
    const response = await fetch(base + '/api/dot/voice', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + voice, 'Content-Type': 'audio/wav' },
      body: await readFile(process.argv[2]),
    });
    assert.ok(response.ok, 'Falló la transcripción.');
    text = (await response.json()).text;
    assert.match(text, /sensor|treinta|31/i);
    console.log('OpenAI transcribió la muestra de voz de prueba.');
  }
  const epoch = personal.skills.epoch;
  const result = await user.timeout(26000).emitWithAck('skill:propose', { text, focus: 'S31', epoch });
  assert.ok(result.ok, result.error);
  const { spec, id } = result.proposal;
  assert.equal(spec.source, 'forecast');
  assert.equal(spec.series, 'S31');
  assert.equal(spec.when, 'above');
  assert.equal(spec.threshold, 80);
  assert.equal(spec.paint, 'last');
  assert.equal(spec.dot, 'change');
  assert.deepEqual(server.getSnapshot(), before);
  const updated = once(user, 'personal:update');
  const saved = await user.emitWithAck('skill:act', {
    action: 'save',
    base: null,
    spec,
    proposal: id,
    epoch,
  });
  assert.ok(saved.ok, saved.error);
  const [after] = await updated;
  assert.equal(after.skills.entries[0].origin, 'openai');
  assert.equal(after.skills.entries[0].stage, 'private');
  assert.equal(after.skills.active, saved.id);
  assert.deepEqual(server.getSnapshot(), before);
  console.log('OpenAI → propuesta válida para S31 → confirmación → versión privada. Muro intacto.');
} finally {
  user.disconnect();
  await server.stop();
}
