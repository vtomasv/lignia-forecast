import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { io } from 'socket.io-client';
import { catalog } from '../server/catalog.mjs';
import { createLigniaServer } from '../server/index.mjs';
import { createAdmission, createCanvasRuntime, productRead } from '../server/canvas-runtime.mjs';
import {
  initialCanvas as plywood,
  offer,
  BASE,
  PLY,
  FORE,
  readFacts,
  verifiedFrame,
  studioState,
} from '../src/workshop/contract.ts';
import { turnContext } from '../src/canvasContract.ts';
import { costs, admission } from '../src/workshop/calculo.mjs';

const operator = { owner: 'a', role: 'operator', canvas: true };
const guest = { owner: 'b', role: 'viewer', canvas: true };
const forecast = { ...plywood, view: 'forecast' };
const yes = () => true;
function query(state = plywood, mode = 'full', boardVersion = 1, contextId = 'private') {
  const context = turnContext(state, catalog, { contextId, turnId: randomUUID(), boardVersion, revision: 1 });
  return { state, metadata: offer(mode, state.view), context };
}
function validates(frame, data, profile = operator, event) {
  return verifiedFrame(frame, data.state, catalog, data.context, data.metadata, profile.role, event);
}
test('Paquetes v2 · dos productos mediante los handlers A2A, ofertas independientes y trayectoria por hilo', async () => {
  const room = createCanvasRuntime();
  const a = query(),
    b = query(forecast);
  const f = await room.render(operator, a, yes);
  const g = await room.render(operator, b, yes);
  assert.deepEqual(f.ids, [BASE, PLY]);
  assert.deepEqual(g.ids, [BASE, FORE]);
  assert.ok(validates(f, a) && validates(g, b));
  assert.notEqual(f.trace.context, g.trace.context);
  assert.equal(g.facts.limit, 85);
  assert.equal(g.facts.p50, '01:50');
  assert.equal(f.facts.rows[5].line2, 1125);
  assert.equal(f.trace.calls, 1);
  const back = await room.render(operator, query(), yes);
  assert.equal(back.trace.context, f.trace.context);
  assert.notEqual(back.context.turnId, f.context.turnId);
  assert.equal(back.trace.status, 'hit');
  const other = await room.render(operator, query(plywood, 'full', 1, 'second'), yes);
  assert.notEqual(other.trace.context, f.trace.context);
  assert.equal(other.trace.status, 'hit');
  for (const [mode, ids] of [
    ['base', [BASE]],
    ['previous', [BASE]],
    ['none', []],
    ['full', [BASE, PLY]],
  ]) {
    const req = query(plywood, mode),
      result = await room.render(operator, req, yes);
    assert.deepEqual(result.ids, ids);
    assert.equal(result.trace.calls, 0);
    assert.equal(result.messages.length, ids.length ? 3 : 0);
    assert.ok(validates(result, req));
  }
  const invalid = await room.render(
    operator,
    { ...query(), metadata: { a2uiRendererCapabilities: { '1.0': { supportedCatalogIds: [PLY] } } } },
    yes,
  );
  assert.deepEqual(invalid.ids, []);
  const table = await room.render(operator, query({ ...plywood, table: true }), yes);
  assert.equal(table.trace.calls, 0);
  assert.ok(!JSON.stringify(table.messages).includes('SteamTrend'));
});
test('Caché privada · permisos, identidad, revisión, versión, selección, caducidad y borrado', async () => {
  let now = 4000;
  const room = createCanvasRuntime({ now: () => now });
  const read = (who = operator, request = query()) => room.render(who, request, yes);
  const start = await read();
  start.facts.rows[0].value = 9999;
  assert.equal((await read()).facts.rows[0].value, 897);
  assert.equal((await read({ ...operator, role: 'manager' })).trace.status, 'miss');
  assert.equal((await read({ ...operator, owner: 'other' })).trace.status, 'miss');
  assert.equal((await read(operator, query(plywood, 'full', 2))).trace.status, 'miss');
  const selected = await read(operator, query({ ...plywood, start: 4, lines: ['line1'] }));
  assert.equal(selected.trace.status, 'miss');
  assert.deepEqual(
    selected.facts.rows.map((r) => r.line1),
    [941, 957],
  );
  assert.ok(selected.facts.rows.every((r) => !Object.hasOwn(r, 'line2') && !Object.hasOwn(r, 'value')));
  now += 29999;
  assert.equal((await read()).trace.status, 'hit');
  now++;
  assert.equal((await read()).trace.status, 'miss');
  room.forget(operator.owner, 'private');
  const fresh = await read();
  assert.notEqual(fresh.trace.context, start.trace.context);
  assert.equal(fresh.trace.status, 'miss');
  await assert.rejects(room.render(operator, query(), () => false));
  await assert.rejects(read({ ...operator, canvas: false }));
});
test('Una sola consulta en curso por clave, sin mezclar turnos, usuarios ni resultados revocados', async () => {
  let calls = 0,
    access = true;
  const gate = Promise.withResolvers();
  const room = createCanvasRuntime({
    read: async (p) => {
      calls++;
      await gate.promise;
      return productRead(p);
    },
  });
  const a = room.render(operator, query(), () => access);
  const b = room.render(operator, query(plywood, 'none'), yes);
  const c = room.render(guest, query(), yes);
  await Promise.resolve();
  assert.equal(calls, 2);
  access = false;
  gate.resolve();
  await assert.rejects(a);
  const joined = await b;
  assert.equal(joined.trace.status, 'joined');
  assert.equal(joined.messages.length, 0);
  assert.equal((await c).trace.calls, 1);
  assert.equal((await room.render(operator, query(), yes)).trace.status, 'miss');
  const slow = room.render(operator, query(forecast), yes);
  room.forget(operator.owner, 'private');
  await assert.rejects(slow);
});
test('El cliente rechaza rutas intercambiadas, filas falsas, turnos viejos y componentes extra', async () => {
  const req = query(),
    room = createCanvasRuntime();
  const frame = await room.render(operator, req, yes);
  for (const alter of [
    (f) => f.context.revision++,
    (f) => f.context.boardVersion++,
    (f) => f.context.filters.lines.reverse(),
    (f) => f.facts.rows[5].line2++,
    (f) => (f.messages[1].updateComponents.components[1].rows[0].line1['@path'] = '/rows/0/line2'),
    (f) => f.messages[1].updateComponents.components.push({ id: 'other', component: 'ActionButton' }),
    (f) => (f.messages[2].updateDataModel.value.target = '?view=forecast&role=admin'),
    (f) => (f.messages[2].updateDataModel.value.unit = 'kWh'),
    (f) => (f.messages[0].createSurface.catalogId = FORE),
  ]) {
    const modified = structuredClone(frame);
    alter(modified);
    assert.equal(validates(modified, req), false);
  }
  const mismatch = query();
  mismatch.context.entity = 'other';
  await assert.rejects(room.render(operator, mismatch, yes));
  assert.throws(() => studioState({ ...forecast, sensor: 'S19' }));
  const invalid = createCanvasRuntime({
    read: async () => ({ ...readFacts(plywood, catalog), unit: 'kWh' }),
  });
  await assert.rejects(invalid.render(operator, req, yes));
});
test('Cola de inferencia · alterna propietarios, respeta cupos y elimina cancelaciones antes del servicio', async () => {
  const submit = createAdmission(1),
    ctl = new AbortController(),
    cancel = new AbortController();
  const gate = Promise.withResolvers(),
    order = [];
  const first = submit('a', ctl.signal, async () => {
    order.push('A1');
    await gate.promise;
  });
  const second = submit('a', ctl.signal, () => order.push('A2'));
  const b = submit('b', ctl.signal, () => order.push('B'));
  const c = submit('c', cancel.signal, () => order.push('C'));
  cancel.abort();
  await assert.rejects(c, { name: 'AbortError' });
  gate.resolve();
  await Promise.all([first, second, b]);
  assert.deepEqual(order, ['A1', 'B', 'A2']);
  const admit = createAdmission(3),
    start = Promise.withResolvers();
  let active = 0,
    peak = 0;
  const held = new Set();
  const all = Array.from({ length: 12 }, (_, i) => {
    const user = 'u' + (i % 5);
    return admit(user, new AbortController().signal, async () => {
      assert.ok(!held.has(user));
      held.add(user);
      peak = Math.max(peak, ++active);
      await start.promise;
      active--;
      held.delete(user);
    });
  });
  await Promise.resolve();
  assert.equal(peak, 3);
  start.resolve();
  await Promise.all(all);
  assert.equal(peak, 3);
});
test('Costos y simulación · aritmética reproducible y prefijo limitado a la entrada', () => {
  const x = costs();
  assert.equal(x.total, 200000);
  assert.equal(x.ext, 80000);
  assert.equal(+x.infer.toFixed(2), 33.8);
  assert.equal(+x.spend.toFixed(2), 1503.8);
  assert.equal(costs({ modelShare: 0 }).infer, 0);
  assert.equal(costs({ input: 1000, prefix: 9000 }).write + costs({ input: 1000, prefix: 9000 }).hit, 1000);
  assert.ok(admission(true, 4).b95 < admission(false, 4).b95);
});
async function system(t) {
  const server = createLigniaServer({ host: '127.0.0.1', port: 0, config: { key: '' } });
  const { port } = await server.start();
  const sockets = [];
  t.after(async () => {
    for (const s of sockets) s.disconnect();
    await server.stop();
  });
  return async (role = 'operator', canvas = true, device) => {
    const socket = io('http://127.0.0.1:' + port, {
      reconnection: false,
      forceNew: true,
      transports: ['websocket'],
    });
    sockets.push(socket);
    await once(socket, 'connect');
    const emit = (name, payload = {}) => socket.timeout(3500).emitWithAck(name, payload);
    const ready = once(socket, 'session:init');
    const joined = await emit('session:join', { role, canvas, name: role, device });
    assert.equal(joined.ok, true, joined.error);
    return { socket, emit, init: (await ready)[0], device: joined.device };
  };
}
test('Sesión de reunión · aislamiento del muro, de visitas y de los perfiles normales', async (t) => {
  const connect = await system(t);
  const ana = await connect(),
    viewer = await connect('viewer'),
    wall = await connect('display'),
    normal = await connect('operator', false, ana.device);
  assert.notEqual(ana.init.threadScope, normal.init.threadScope);
  for (const c of [wall, normal]) assert.equal((await c.emit('canvas:read', query())).ok, false);
  assert.equal((await ana.emit('state:change', { patch: { heading: 'privado' } })).ok, false);
  assert.equal((await ana.emit('control:request')).ok, false);
  assert.equal((await viewer.emit('canvas:incident')).ok, false);
  const { frame } = await viewer.emit('canvas:read', query(forecast));
  assert.ok(frame);
  assert.doesNotMatch(JSON.stringify(frame), /ActionButton|ConfirmationCard|lab-/);
  assert.equal(
    (await ana.emit('view:resolve', { search: '?view=forecast&role=admin' })).destination.code,
    'INVALID_LINK',
  );
  const invalid = query();
  invalid.context.boardVersion++;
  assert.equal((await ana.emit('canvas:read', invalid)).ok, false);
  const answer = await ana.emit('dot:ask', {
    ...query(),
    privateView: true,
    local: true,
    text: 'Línea 2 en junio',
  });
  assert.equal(answer.ok, true);
  assert.ok(answer.reply.selection);
  const vote = { turnId: answer.reply.context.turnId, responseId: answer.reply.responseId, score: 'up' };
  assert.equal((await viewer.emit('dot:rate', vote)).ok, false);
  assert.equal((await ana.emit('dot:rate', vote)).ok, true);
  await ana.emit('dot:clear', { contextId: 'private' });
  assert.equal((await ana.emit('dot:rate', vote)).ok, false);
});
test('Acuse simulado · invalida propuesta al navegar, cancelar o vencer. Un comprobante recuperable ante reintentos', async (t) => {
  const connect = await system(t),
    ana = await connect(),
    other = await connect();
  const { incident } = await ana.emit('canvas:incident'),
    id = incident.alertId;
  const prepare = (exercise) => ana.emit('alert:prepare', { id, exercise });
  const read = async (state = forecast, mode = 'full') => {
    const r = await ana.emit('canvas:read', query(state, mode));
    assert.ok(r.ok, r.error);
    return r.frame;
  };
  const confirm = (p, decision = 'confirm') => ana.emit('alert:ack', { decision, proposalId: p.id, id });
  assert.equal((await prepare()).ok, false);
  await read(forecast, 'none');
  assert.equal((await prepare()).ok, false);
  await read();
  const stale = (await prepare()).proposal;
  await read(plywood);
  assert.equal((await confirm(stale)).ok, false);
  await read();
  const exp = (await prepare('expired')).proposal;
  await read();
  assert.match((await confirm(exp)).error, /venció/);
  const cancelled = (await prepare()).proposal;
  assert.equal((await confirm(cancelled, 'cancel')).canceled, true);
  assert.equal((await confirm(cancelled)).ok, false);
  const p = (await prepare()).proposal,
    frame = await read();
  assert.equal(frame.incident.proposal.id, p.id);
  assert.equal((await other.emit('alert:ack', { id, proposalId: p.id, decision: 'confirm' })).ok, false);
  const results = await Promise.all([confirm(p), confirm(p)]);
  assert.deepEqual(results.map((r) => r.created).sort(), [false, true]);
  assert.equal(results[0].receipt.id, results[1].receipt.id);
  const receipt = (await ana.emit('alert:status', { id })).receipt;
  assert.equal(receipt.id, results[0].receipt.id);
  assert.equal((await other.emit('alert:status', { id })).receipt, null);
  const next = (await ana.emit('canvas:incident', { renew: true })).incident;
  assert.notEqual(next.alertId, id);
  assert.equal((await ana.emit('alert:status', { id: next.alertId })).receipt, null);
  assert.equal((await ana.emit('alert:status', { id })).receipt.id, receipt.id);
});

test('Mediciones del laboratorio · las dos series de 19.200 turnos corresponden a la evidencia mostrada', () => {
  const get = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const shown = get('../src/workshop/evidence.json');
  for (const [i, name] of ['a', 'b'].entries()) {
    const data = get('../docs/benchmarks/coordinator-' + name + '.json');
    assert.equal(data.turns, 19200);
    assert.deepEqual(data.summary, shown.coordinator[i]);
    for (const row of data.summary)
      for (const policy of ['off', 'private']) {
        const records = data.rows.filter((r) => r.pattern === row.pattern && r.policy === policy);
        assert.equal(records.length, 20);
        assert.ok(records.every((r) => r.miss === row[policy].loads && r.hit + r.miss + r.joined === 240));
        const sorted = records.map((r) => r.p95).sort((a, b) => a - b);
        const middle = Number(((sorted[9] + sorted[10]) / 2).toFixed(3));
        assert.deepEqual([sorted[0], middle, sorted.at(-1)], row[policy].p95);
      }
  }
});
