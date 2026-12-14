import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { proposeSkill } from '../server/skill-draft.mjs';
import { createLigniaServer } from '../server/index.mjs';
import { monitorSkill, relevo } from '../src/skills.ts';
import { initialState } from '../src/plant.ts';

const request = {
  text: 'Dot, crea una skill. Si S31 supera 80 puntos, indica el cambio horario y marca el último valor.',
  focus: 'S31',
  epoch: 1,
};
const draftOf = ({ schema, ...spec }) => ({ status: 'draft', draft: spec });
const allowed = { charts: true };
const response = (value, status = 'completed') =>
  Response.json({ status, output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }] });
const configFor = (value) => ({ key: 'test', model: 'test', fetcher: async () => response(value) });
const result = draftOf(monitorSkill);

test('la propuesta usa salida estructurada sin herramientas, contexto de planta, credenciales ni historial', async () => {
  let options;
  const config = {
    key: 'test',
    model: 'test',
    fetcher: async (url, init) => {
      options = { url, body: JSON.parse(init.body) };
      return response(result);
    },
  };
  const spec = await proposeSkill(config, { ...request, history: ['nota'], private: 'persona' }, allowed);
  assert.deepEqual(spec, monitorSkill);
  assert.equal(options.url, 'https://api.openai.com/v1/responses');
  const { body } = options;
  assert.equal(body.store, false);
  assert.equal(body.tools, undefined);
  assert.equal(body.text.format.name, 'dot_skill');
  assert.equal(body.text.format.strict, true);
  assert.equal(body.text.format.schema.additionalProperties, false);
  assert.deepEqual(JSON.parse(body.input), { request: request.text, focus: 'S31', charts: true });
  const steam = await proposeSkill(
    configFor(draftOf(relevo)),
    { ...request, text: 'Si la línea dos supera los 1.100, destaca el último par de meses.' },
    allowed,
  );
  assert.deepEqual(steam, relevo);
  const decimal = { ...monitorSkill, threshold: 80.5, paint: 'off' };
  assert.deepEqual(
    await proposeSkill(
      configFor(draftOf(decimal)),
      { text: 'Si S31 supera 80,5 puntos indícame el cambio.', focus: null },
      { charts: false },
    ),
    decimal,
  );
});
test('rechaza formatos imprevistos, referencias inventadas, permisos insuficientes y fallos del proveedor', async () => {
  const bad = [
    null,
    [],
    { status: 'draft', draft: null },
    { status: 'clarify', draft: null },
    { status: 'unsupported', draft: null },
    { ...result, patch: { zoom: true } },
    { ...result, draft: monitorSkill },
    { ...result, status: 'publish' },
    ...[
      { status: 'approved' },
      { target: 'wall' },
      { script: 'run()' },
      { series: 'S32' },
      { threshold: 79.9 },
      { when: 'rise', threshold: null },
      { name: '<b>Texto</b>' },
      { dot: 'message' },
      { paint: 'color' },
    ].map((p) => draftOf({ ...monitorSkill, ...p })),
  ];
  for (const value of bad) await assert.rejects(proposeSkill(configFor(value), request, allowed));
  await assert.rejects(proposeSkill(configFor(result), request, { charts: false }), /solo lectura/);
  await assert.rejects(
    proposeSkill(configFor(result), { ...request, text: 'Dame un resumen de S31.' }, allowed),
    /referencia/,
  );
  await assert.rejects(
    proposeSkill(
      configFor(draftOf(relevo)),
      { ...request, text: 'Si línea uno supera los 1100, marca el cambio.' },
      allowed,
    ),
    /línea/,
  );
  await assert.rejects(proposeSkill({ key: '' }, request, allowed), /OpenAI/);
  for (const fetcher of [
    async () => response(result, 'incomplete'),
    async () => Response.json({ output: [{ content: [{ type: 'refusal' }] }] }),
    async () => new Response('privado', { status: 500 }),
    async () => {
      throw new Error('privado');
    },
  ]) {
    await assert.rejects(
      proposeSkill({ key: 'test', fetcher }, request, allowed),
      (e) => e.message.includes('OpenAI') && !e.message.includes('privado'),
    );
  }
  let calls = 0;
  for (const patch of [
    { text: 'ab' },
    { text: 'a'.repeat(1201) },
    { text: 'tengo una contraseña' },
    { text: 'usa https://ejemplo.test' },
    { focus: 'S49' },
    { focus: 'constructor' },
  ]) {
    await assert.rejects(
      proposeSkill(
        {
          key: 'test',
          fetcher: async () => {
            calls++;
            return response(result);
          },
        },
        { ...request, ...patch },
        allowed,
      ),
    );
  }
  assert.equal(calls, 0);
});

async function sessions(t, fetcher) {
  const server = createLigniaServer({
    host: '127.0.0.1',
    port: 0,
    config: { key: 'test', model: 'test', adminPin: 'fixture', fetcher },
  });
  const { port } = await server.start(),
    clients = [];
  t.after(async () => {
    for (const s of clients) s.disconnect();
    await server.stop();
  });
  const connect = async (role) => {
    const s = io('http://127.0.0.1:' + port, {
      forceNew: true,
      reconnection: false,
      transports: ['websocket'],
    });
    clients.push(s);
    s.request = (event, data = {}) => s.timeout(3000).emitWithAck(event, data);
    s.on('session:init', (data) => {
      s.personal = data.personal;
    });
    s.on('personal:update', (data) => {
      s.personal = data;
    });
    const joined = await s.request('session:join', {
      role,
      name: 'Taller',
      pin: 'fixture',
      browser: String(clients.length).padStart(32, '0'),
    });
    assert.ok(joined.ok);
    return s;
  };
  return { connect, server };
}
test('en el servidor normal crear, revisar y guardar son operaciones separadas, privadas y de un solo uso', async (t) => {
  let calls = 0;
  const { connect, server } = await sessions(t, async () => {
    calls++;
    return response(result);
  });
  const op = await connect('operator'),
    admin = await connect('admin'),
    wall = await connect('display'),
    viewer = await connect('viewer');
  const before = server.getSnapshot();
  for (const sender of [wall, viewer])
    assert.equal((await sender.request('skill:propose', request)).ok, false);
  for (const extra of [{ patch: { zoom: true } }, { admin: true }, { epoch: 0 }]) {
    assert.equal((await op.request('skill:propose', { ...request, ...extra })).ok, false);
  }
  assert.equal((await admin.request('dot:ask', { text: request.text, state: initialState })).ok, false);
  assert.equal(calls, 0);
  const { ok, proposal } = await op.request('skill:propose', request);
  assert.ok(ok);
  assert.equal(calls, 1);
  assert.equal(op.personal.skills.active, null);
  assert.deepEqual(op.personal.skills.entries, []);
  const save = { action: 'save', base: null, epoch: 1, proposal: proposal.id, spec: proposal.spec };
  assert.equal((await admin.request('skill:act', save)).ok, false);
  assert.ok((await op.request('skill:act', save)).ok);
  assert.equal((await op.request('skill:act', save)).ok, false);
  assert.equal(op.personal.skills.entries.length, 1);
  assert.equal(op.personal.skills.entries[0].origin, 'openai');
  assert.equal(op.personal.skills.entries[0].stage, 'private');
  const second = (await op.request('skill:propose', request)).proposal;
  assert.ok(second.expiresAt > Date.now());
  assert.ok((await op.request('skill:discard', { id: second.id })).ok);
  assert.equal((await op.request('skill:act', { ...save, proposal: second.id })).ok, false);
  assert.equal(op.personal.skills.entries.length, 1);
  assert.equal(admin.personal.skills.entries.length, 0);
  assert.equal(wall.personal, undefined);
  assert.deepEqual(server.getSnapshot(), before);
});

test('cambios de rol, de política y de control invalidan respuestas de OpenAI en vuelo', async (t) => {
  let queue;
  const { connect, server } = await sessions(t, async () => {
    const { ready, release } = queue;
    ready.resolve();
    await release.promise;
    return response(result);
  });
  const op = await connect('operator'),
    admin = await connect('admin');
  const initial = server.getSnapshot();
  const sendThen = async (fn) => {
    queue = { ready: Promise.withResolvers(), release: Promise.withResolvers() };
    const pending = op.request('skill:propose', request);
    await queue.ready.promise;
    try {
      await fn();
    } finally {
      queue.release.resolve();
    }
    const reply = await pending;
    assert.equal(reply.ok, false);
    assert.equal(reply.proposal, undefined);
    assert.equal(op.personal.skills?.active ?? null, null);
  };
  await sendThen(async () => {
    assert.ok((await admin.request('control:grant', { id: op.id, grant: true })).ok);
    assert.equal((await op.request('skill:propose', request)).ok, false);
    assert.ok((await op.request('control:release')).ok);
  });
  await sendThen(async () => {
    assert.ok((await op.request('session:join', { role: 'manager', name: 'Otro perfil' })).ok);
  });
  await sendThen(async () => {
    const policy = { action: 'policy', enabled: false, epoch: 1, reason: 'Pausa de prueba' };
    assert.ok((await admin.request('skill:act', policy)).ok);
    assert.equal((await op.request('skill:propose', request)).ok, false);
    assert.ok((await admin.request('skill:act', { ...policy, enabled: true, epoch: 2 })).ok);
  });
  assert.equal(server.getSnapshot().version, initial.version);
  assert.deepEqual(server.getSnapshot().state, initial.state);
});
test('el mando temporal es exclusivo, revocable y restringido a navegación', async (t) => {
  const { connect, server } = await sessions(t, async () => response(result));
  const admin = await connect('admin'),
    op = await connect('operator'),
    peer = await connect('manager');
  const atStart = server.getSnapshot().version;
  const granted = once(op, 'control:status');
  assert.ok((await admin.request('control:grant', { id: op.id, grant: true })).ok);
  const [end] = await granted;
  assert.ok(end > Date.now() && end <= Date.now() + 300000);
  assert.equal((await op.request('state:change', { patch: { heading: 'No permitido' } })).ok, false);
  assert.equal(
    (await op.request('skill:act', { action: 'save', spec: monitorSkill, epoch: 1, base: null })).ok,
    false,
  );
  assert.ok((await op.request('state:change', { patch: { zoom: true } })).ok);
  const revoked = once(op, 'control:status');
  assert.ok((await admin.request('control:grant', { id: peer.id, grant: true })).ok);
  assert.deepEqual(await revoked, [0]);
  assert.deepEqual(
    server
      .getSnapshot()
      .clients.filter((c) => c.controlUntil)
      .map((c) => c.id),
    [peer.id],
  );
  assert.equal((await op.request('state:change', { patch: { zoom: false } })).ok, false);
  assert.equal((await op.request('control:release')).ok, false);
  assert.ok((await peer.request('control:release')).ok);
  assert.equal((await peer.request('state:change', { patch: { view: 'consumo' } })).ok, false);
  assert.equal(
    server.getSnapshot().clients.some((c) => c.controlUntil),
    false,
  );
  assert.equal(server.getSnapshot().version, atStart + 1);
});
