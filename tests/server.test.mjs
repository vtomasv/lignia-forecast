import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createLigniaServer, DEFAULT_STATE, getNetworkInfo } from '../server/index.mjs';

function event(socket, name, timeout = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(name, received); reject(new Error(`No llegó ${name}`)); }, timeout);
    const received = value => { clearTimeout(timer); resolve(value); };
    socket.once(name, received);
  });
}

function emit(socket, name, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Sin respuesta para ${name}`)), 2000);
    const ack = result => { clearTimeout(timer); resolve(result); };
    if (payload === undefined) socket.emit(name, ack);
    else socket.emit(name, payload, ack);
  });
}

async function setup(t) {
  const server = createLigniaServer({ port: 0, host: '127.0.0.1', staticDir: '/does-not-exist' });
  const { port } = await server.start();
  const url = `http://127.0.0.1:${port}`;
  const sockets = [];
  t.after(async () => { sockets.forEach(socket => socket.disconnect()); await server.stop(); });
  async function client(role, name = role) {
    const socket = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(socket);
    await event(socket, 'connect');
    if (role) {
      const initial = event(socket, 'session:init');
      assert.equal((await emit(socket, 'session:join', { role, name })).ok, true);
      socket.initial = await initial;
    }
    return socket;
  }
  return { server, url, client };
}

test('admin changes reach the display and viewer; a viewer cannot change shared state', async t => {
  const { server, client } = await setup(t);
  const admin = await client('admin', 'Ana');
  const display = await client('display');
  const viewer = await client('viewer');
  assert.deepEqual(display.initial.state, DEFAULT_STATE);
  const displayed = event(display, 'state:update');
  const observed = event(viewer, 'state:update');
  const result = await emit(admin, 'state:change', { patch: { view: 'pulse', sensor: 'S29' } });
  assert.equal(result.ok, true);
  assert.deepEqual((await displayed).changedKeys, ['view', 'sensor']);
  assert.equal((await observed).state.sensor, 'S29');
  assert.equal(result.version, 2);
  const rejected = await emit(viewer, 'state:change', { patch: { view: 'water' } });
  assert.equal(rejected.ok, false);
  assert.equal(server.getSnapshot().state.view, 'pulse');
});

test('unjoined clients and invalid patches cannot mutate the canvas', async t => {
  const { server, client } = await setup(t);
  const stranger = await client();
  assert.equal((await emit(stranger, 'state:change', { patch: { view: 'water' } })).ok, false);
  const admin = await client('admin');
  for (const patch of [{ sensor: 'S99' }, { horizon: 1000 }, { waterTarget: Infinity }, { role: 'admin' }, { showNeighbors: 'yes' }, {}]) {
    assert.equal((await emit(admin, 'state:change', { patch })).ok, false);
  }
  assert.deepEqual(server.getSnapshot().state, DEFAULT_STATE);
  assert.equal(server.getSnapshot().version, 1);
});

test('simulated alerts arrive with chart context, persist across joins and can be acknowledged', async t => {
  const { server, client } = await setup(t);
  const admin = await client('admin');
  const viewer = await client('viewer', 'Tomás');
  assert.equal((await emit(viewer, 'alert:simulate', { sensor: 'S31', delay: 0 })).ok, false);
  const arriving = event(viewer, 'alert:new');
  assert.equal((await emit(admin, 'alert:simulate', { sensor: 'S31', delay: 0 })).ok, true);
  const alert = await arriving;
  assert.equal(alert.sensor, 'S31');
  assert.equal(alert.severity, 'high');
  assert.match(alert.message, /01:50/);
  const late = await client('viewer', 'María');
  assert.equal(late.initial.alerts[0].id, alert.id);
  assert.equal((await emit(viewer, 'alert:prepare', { id: alert.id })).ok, false);
  assert.equal((await emit(admin, 'alert:ack', { id: alert.id })).ok, false);
  const { proposal } = await emit(admin, 'alert:prepare', { id: alert.id });
  assert.equal(proposal.status, 'INPUT_REQUIRED');
  const command = { id: alert.id, proposalId: proposal.id, decision: 'confirm' };
  assert.equal((await emit(viewer, 'alert:ack', command)).ok, false);
  const results = await Promise.all(Array.from({ length: 20 }, () => emit(admin, 'alert:ack', command)));
  assert.ok(results.every(r => r.ok && r.receipt.id === results[0].receipt.id));
  assert.equal(results.filter(r => r.created).length, 1);
  assert.equal(server.getSnapshot().activity.filter(i => i.type === 'acknowledgement').length, 1);
  assert.equal(server.getSnapshot().activity[0].type, 'acknowledgement');
  assert.equal((await emit(admin, 'alert:status', { id: alert.id })).receipt.id, results[0].receipt.id);
  assert.equal((await emit(viewer, 'alert:ack', { id: 'missing' })).ok, false);
});

test('reset clears alerts, canvas and pending alert timers', async t => {
  const { server, client } = await setup(t);
  const admin = await client('admin');
  const mobileViewer = await client('viewer');
  await emit(admin, 'state:change', { patch: { scenario: 'now' } });
  await emit(admin, 'alert:simulate', { sensor: 'S31', delay: 0 });
  const scheduled = await emit(admin, 'alert:simulate', { sensor: 'S31', delay: 5 });
  assert.equal(scheduled.scheduled.delay, 5);
  const mobileReset = event(mobileViewer, 'demo:reset');
  assert.equal((await emit(admin, 'demo:reset')).ok, true);
  assert.deepEqual((await mobileReset).alerts, []);
  assert.deepEqual(server.getSnapshot().state, DEFAULT_STATE);
  assert.deepEqual(server.getSnapshot().alerts, []);
  await new Promise(resolve => setTimeout(resolve, 5200));
  assert.deepEqual(server.getSnapshot().alerts, []);
});

test('HTTP exposes network and explicit machine-readable simulated card data', async t => {
  const { url } = await setup(t);
  const health = await (await fetch(`${url}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.simulated, true);
  const network = await (await fetch(`${url}/api/network`)).json();
  assert.ok(network.preferredUrl.startsWith('http'));
  assert.ok(Array.isArray(network.urls));
  const card = await (await fetch(`${url}/api/card/S31`)).json();
  assert.equal(card.card, 'forecast.S31');
  assert.equal(card.crossing.p50, '01:50');
  assert.equal(card.simulated, true);
  const neighbor = await (await fetch(`${url}/api/card/S29`)).json();
  const expectedNeighbor = 68 + ((29 * 17) % 140) / 10 + Math.sin(29) * .4 + Math.sin(58) * .16 + Math.sin(29) * .09;
  assert.equal(neighbor.now.value, expectedNeighbor);
  assert.equal(neighbor.trend, 'stable');
  assert.equal(neighbor.crossing, null);
  assert.equal(neighbor.trackRecord, null);
  assert.deepEqual(neighbor.scenarios, []);
  assert.equal((await fetch(`${url}/api/card/S99`)).status, 404);
  assert.equal(getNetworkInfo(4567, 'http://demo.local:4567/').preferredUrl, 'http://demo.local:4567');
});
