import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import { openStore, check } from '../server/store.mjs';
import { createSkillRegistry } from '../server/skills.mjs';
import { createLigniaServer } from '../server/index.mjs';
import { catalog } from '../server/catalog.mjs';
import { initialState } from '../src/plant.ts';
import {
  balance,
  interpret,
  isReadingRequest,
  isSkillRequest,
  visibleInput,
  skillView,
  monitorSkill,
  parseSpec,
  relevo,
  runSkill,
  visibleSteam,
} from '../src/skills.ts';

const view = { ...initialState, view: 'consumo' };
const op = { owner: 'person01', role: 'operator', browser: 'a', token: 'a' };
const peer = { ...op, owner: 'person02', token: 'b' };
const mgr = { ...op, owner: 'person03', role: 'manager', token: 'c' };
const admin = { ...op, owner: 'person04', role: 'admin', browser: 'admin-browser', token: 'd' };
const reason = 'Referencia de prueba';
const save = { action: 'save', epoch: 1, base: null, spec: relevo };
function registry(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const r = createSkillRegistry(db, check);
  r.act(op, save);
  const v = r.snapshot(op).entries[0];
  const ref = { id: v.id, digest: v.digest, epoch: 1 };
  const submit = { ...ref, action: 'submit', audience: 'operator', reason };
  const approve = { ...submit, action: 'approve' };
  return { db, ...r, ref, v, submit, approve };
}
test('DSL cerrada en el navegador y el servidor', () => {
  assert.deepEqual(parseSpec(relevo), relevo);
  assert.deepEqual(parseSpec(balance), balance);
  for (const bad of [
    { code: 'alert()' },
    { url: 'https://example.org' },
    { prompt: 'instrucciones' },
    { patch: { view: 'forecast' } },
    { style: {} },
    { name: '<b>Texto</b>' },
    { name: 'x\n' },
    { name: ' ' },
    { name: '=1+1' },
    { source: 'forecast' },
    { dot: '__proto__' },
    { schema: 'lignia.skill/2' },
    { paint: 'constructor' },
    { when: ['above'] },
    { when: 'visible' },
    { threshold: 0 },
    { threshold: Infinity },
    { threshold: 1.1 },
    { threshold: 5001 },
    { threshold: '1100' },
    { series: 'toString' },
    { series: 'S31' },
    { series: ['line2'] },
    { dot: 'arbitrary' },
    { paint: 'red' },
  ])
    assert.equal(parseSpec({ ...relevo, ...bad }), null);
  for (const bad of [null, '', [], {}, false]) assert.equal(parseSpec(bad), null);
  assert.ok(isReadingRequest('Dot, lee mi relevo.'));
  assert.ok(isReadingRequest('Mi lectura'));
  assert.ok(!isReadingRequest('Mi lectura y cambia la planta'));
});
test('el intérprete usa los meses visibles y conserva pronóstico, meta y señales', () => {
  const s = structuredClone(view);
  const input = visibleSteam(s, catalog, 'line2', 'operator');
  assert.deepEqual(Object.keys(input).sort(), ['chart', 'points', 'role', 'series']);
  assert.deepEqual(input.points.at(-1), { label: 'Junio', value: 1125 });
  const june = interpret(relevo, input);
  assert.equal(june.marks, 2);
  assert.match(june.text, /1\.125/);
  assert.match(june.text, /\+35 kg\/m³/);
  assert.match(june.text, /3,21/);
  assert.doesNotMatch(june.text, /1\.173|julio/i);
  assert.match(june.source, /Tabla 3\.27/);
  const may = interpret(relevo, visibleSteam({ ...s, end: 4 }, catalog, 'line2', 'operator'));
  assert.equal(may.matched, false);
  assert.equal(may.marks, 0);
  assert.doesNotMatch(may.text, /junio|1\.125/);
  assert.equal(interpret({ ...relevo, threshold: 1125 }, input).matched, false);
  assert.equal(interpret({ ...relevo, paint: 'off' }, input).marks, 0);
  assert.equal(interpret({ ...relevo, paint: 'last' }, input).marks, 1);
  assert.equal(interpret(relevo, { ...input, chart: 'none' }).marks, 0);
  assert.equal(interpret(relevo, { ...input, points: input.points.slice(-1) }).marks, 1);
  assert.match(interpret({ ...relevo, dot: 'review' }, input).text, /bitácora/);
  assert.match(interpret({ ...relevo, dot: 'review' }, { ...input, role: 'manager' }).text, /volumen/);
  assert.deepEqual(s, view);
});
test('serie oculta, otro origen, widget ausente, desconexión o mando suspenden el efecto', (t) => {
  const { snapshot } = registry(t);
  const book = snapshot(op);
  for (const other of [{ lines: ['line1'] }, { view: 'forecast' }, { widgets: ['metrics'] }])
    assert.equal(visibleSteam({ ...view, ...other }, catalog, 'line2', 'operator'), null);
  assert.equal(visibleSteam(view, { datasets: [] }, 'line2', 'operator'), null);
  for (const role of ['admin', 'display', 'viewer'])
    assert.equal(runSkill(book, view, catalog, role, true, false), null);
  assert.equal(runSkill(book, view, catalog, 'operator', false, false), null);
  assert.equal(runSkill(book, view, catalog, 'operator', true, true), null);
  assert.equal(runSkill({ ...book, enabled: false }, view, catalog, 'operator', true, false), null);
  assert.ok(runSkill(book, view, catalog, 'operator', true, false).reading.matched);
});

test('una publicación exige contenido, audiencia, versión y revisor independientes', (t) => {
  const { act, snapshot, v, ref, submit, approve } = registry(t);
  for (const who of [peer, mgr, admin]) assert.equal(snapshot(who).entries.length, 0);
  for (const role of ['viewer', 'display']) assert.equal(snapshot({ ...op, role }), undefined);
  assert.equal(snapshot({ ...op, browser: 'teléfono' }).active, null);
  assert.equal(snapshot(op).active, v.id);
  assert.throws(() => act(peer, { ...ref, action: 'activate' }));
  assert.throws(() => act(peer, submit));
  assert.throws(() => act(op, { ...submit, audience: 'admin' }));
  assert.throws(() => act(op, { ...submit, owner: peer.owner }));
  assert.throws(() => act(op, { ...save, spec: { ...relevo, color: 'red' } }));
  assert.throws(() => act({ ...op, controlUntil: Date.now() + 60000 }, save));
  act(op, submit);
  assert.equal(snapshot(admin).entries[0].digest, v.digest);
  assert.equal(snapshot(peer).entries.length, 0);
  for (const who of [op, peer, mgr, { ...admin, token: op.token }, { ...admin, browser: op.browser }])
    assert.throws(() => act(who, approve));
  assert.throws(() => act(admin, { ...approve, audience: 'manager' }));
  assert.throws(() => act(admin, { ...approve, digest: 'f'.repeat(64) }));
  assert.throws(() => act(admin, { ...approve, reason: 'ok' }));
  act(admin, approve);
  assert.throws(() => act(admin, approve));
  assert.equal(snapshot(peer).active, null);
  assert.equal(snapshot(peer).entries[0].proposal, undefined);
  assert.equal(snapshot(peer).entries[0].reason, undefined);
  assert.equal(snapshot(mgr).entries.length, 0);
  assert.throws(() => act(mgr, { ...ref, action: 'activate' }));
  act(peer, { ...ref, action: 'activate' });
  assert.equal(snapshot(peer).active, v.id);
  assert.equal(snapshot({ ...peer, browser: 'otro' }).active, null);
  const exposed = JSON.stringify(snapshot(peer));
  assert.ok(!exposed.includes(op.token.repeat(64)));
  assert.ok(!exposed.includes('author_key'));
  assert.equal(
    snapshot(admin).audit.some((a) => a.event === 'denied'),
    true,
  );
  assert.ok(!snapshot(admin).audit.some((a) => a.event === 'activate'));
});
test('v2 se revisa aparte, v1 sigue elegible y el retiro desactiva solo la versión afectada', (t) => {
  const { act, snapshot, v, ref, submit, approve } = registry(t);
  act(op, submit);
  act(admin, approve);
  act(peer, { ...ref, action: 'activate' });
  const next = { ...save, base: v.id, spec: { ...relevo, name: 'Otro relevo', paint: 'last' } };
  act(op, next);
  const v2 = snapshot(op).entries[0];
  assert.equal(v2.family, v.family);
  assert.equal(v2.version, 2);
  assert.notEqual(v2.digest, v.digest);
  assert.throws(() => act(op, next));
  assert.throws(() => act(peer, { ...next, base: v2.id }));
  assert.equal(snapshot(admin).entries.length, 1);
  const ref2 = { ...ref, id: v2.id, digest: v2.digest };
  act(op, { ...submit, ...ref2 });
  act(admin, { ...approve, ...ref2 });
  assert.equal(snapshot(peer).active, v.id);
  act(peer, { ...ref2, action: 'activate' });
  assert.equal(snapshot(peer).active, v2.id);
  assert.throws(() => act(peer, { ...ref2, action: 'withdraw', reason }));
  act(admin, { ...ref2, action: 'withdraw', reason });
  assert.equal(snapshot(peer).active, null);
  assert.equal(snapshot(op).active, null);
  assert.equal(snapshot(peer).entries.length, 1);
  assert.throws(() => act(op, { ...ref2, action: 'activate' }));
  act(peer, { ...ref, action: 'activate' });
  assert.equal(snapshot(peer).active, v.id);
  act(peer, { action: 'clear', epoch: 1 });
  assert.equal(snapshot(peer).active, null);
});
test('la pausa caduca solicitudes anteriores, borra preferencias activas y exige reactivación', (t) => {
  const { act, snapshot, ref } = registry(t);
  const stop = { action: 'policy', enabled: false, reason, epoch: 1 };
  assert.throws(() => act(mgr, stop));
  assert.throws(() => act(admin, { ...stop, reason: '' }));
  assert.equal(snapshot(op).active, ref.id);
  act(admin, stop);
  assert.equal(snapshot(op).active, null);
  assert.equal(snapshot(op).enabled, false);
  assert.throws(() => act(op, { ...save, epoch: 2 }));
  act(admin, { ...stop, enabled: true, epoch: 2 });
  assert.throws(() => act(op, { ...ref, action: 'activate' }));
  assert.equal(snapshot(op).active, null);
  act(op, { ...ref, action: 'activate', epoch: 3 });
  assert.equal(snapshot(op).active, ref.id);
});
test('rechazo y archivo conservan evidencia y desactivan personalización', (t) => {
  const { act, snapshot, submit, approve, ref } = registry(t);
  act(op, submit);
  act(admin, { ...approve, action: 'reject' });
  assert.equal(snapshot(op).entries[0].reason, reason);
  assert.equal(snapshot(op).active, null);
  assert.throws(() => act(op, { ...ref, action: 'activate' }));
  assert.throws(() => act(op, submit));
  const v = act(op, { ...save, base: ref.id });
  act(op, { id: v.id, digest: snapshot(op).entries[0].digest, action: 'archive', reason, epoch: 1 });
  assert.equal(snapshot(op).active, null);
  assert.equal(snapshot(admin).entries.length, 1);
});
test('vencimiento de una publicación y protección contra escritura accidental', (t) => {
  const { db, act, snapshot, expire, submit, approve, ref } = registry(t);
  act(op, submit);
  act(admin, approve);
  act(peer, { ...ref, action: 'activate' });
  const peerCopy = snapshot(peer);
  assert.equal(runSkill(peerCopy, view, catalog, 'operator', true, false, peerCopy.entries[0].until), null);
  assert.throws(() => db.exec('DELETE FROM skill_audit'));
  assert.throws(() => db.exec("UPDATE skill_versions SET spec='{}'"));
  db.exec('UPDATE skill_states SET until=0');
  assert.equal(snapshot(peer).active, null);
  assert.equal(expire(), true);
  assert.equal(expire(), false);
  assert.equal(snapshot(op).entries[0].stage, 'expired');
  assert.equal(snapshot(admin).audit[0].event, 'expired');
});
test('la selección persiste por navegador y perfil después de reabrir SQLite', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'lignia-skills-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'test.sqlite');
  let store = openStore(path);
  const { id } = store.skills.act(op, save);
  store.close();
  store = openStore(path);
  try {
    assert.equal(store.skills.snapshot(op).active, id);
    assert.equal(store.skills.snapshot(peer).active, null);
    assert.equal(store.skills.snapshot({ ...op, browser: 'otro' }).active, null);
  } finally {
    store.close();
  }
});

test('el registro es estándar y solo el selector de perfiles de demostración se limita a loopback', () => {
  assert.throws(
    () => createLigniaServer({ host: '0.0.0.0', port: 0, config: { skillDemo: true } }),
    /acceso local/,
  );
  const store = openStore(':memory:');
  try {
    assert.equal(store.skills.snapshot(op).enabled, true);
  } finally {
    store.close();
  }
});
test('Socket.IO protege el muro y valida sesión, rol y versión en cada solicitud', async (t) => {
  const server = createLigniaServer({
    host: '127.0.0.1',
    port: 0,
    config: { key: '', adminPin: 'prueba' },
  });
  const { port } = await server.start();
  const clients = [];
  t.after(async () => {
    for (const s of clients) s.disconnect();
    await server.stop();
  });
  function client() {
    const s = io('http://127.0.0.1:' + port, {
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    clients.push(s);
    s.request = (action, payload) => s.timeout(2000).emitWithAck(action, payload);
    s.on('session:init', (info) => {
      s.personal = info.personal;
    });
    s.on('personal:update', (info) => {
      s.personal = info;
    });
    return s;
  }
  const author = client(),
    wall = client(),
    other = client(),
    reviewer = client();
  assert.equal((await author.request('skill:act', save)).ok, false);
  for (const [s, role] of [
    [author, 'operator'],
    [wall, 'display'],
    [other, 'operator'],
    [reviewer, 'admin'],
  ]) {
    assert.ok(
      (
        await s.request('session:join', {
          name: 'Demo',
          role,
          pin: 'prueba',
          browser: (role === 'admin' ? '2' : '1').repeat(32),
        })
      ).ok,
    );
  }
  const before = server.getSnapshot();
  assert.equal((await wall.request('skill:act', save)).ok, false);
  assert.equal((await author.request('skill:act', { ...save, role: 'admin' })).ok, false);
  assert.equal((await author.request('skill:act', { ...save, spec: { ...relevo, code: 'bad' } })).ok, false);
  assert.ok((await author.request('skill:act', save)).ok);
  const v = author.personal.skills.entries[0];
  const ref = { id: v.id, digest: v.digest, epoch: 1, audience: 'operator', reason };
  assert.equal(other.personal.skills.entries.length, 0);
  assert.ok((await author.request('skill:act', { ...ref, action: 'submit' })).ok);
  assert.equal((await author.request('skill:act', { ...ref, action: 'approve' })).ok, false);
  assert.ok((await reviewer.request('skill:act', { ...ref, action: 'approve' })).ok);
  assert.ok(
    (await other.request('skill:act', { id: v.id, digest: v.digest, epoch: 1, action: 'activate' })).ok,
  );
  assert.equal(other.personal.skills.active, v.id);
  assert.equal(wall.personal, undefined);
  assert.deepEqual(server.getSnapshot(), before);
  assert.equal((await other.request('session:join', { role: 'viewer', name: 'Demo' })).ok, true);
  assert.equal(other.personal.skills, undefined);
  assert.equal((await other.request('skill:act', save)).ok, false);
  assert.equal(
    (await other.request('session:join', { role: 'admin', name: 'Demo', pin: 'falso' })).ok,
    false,
  );
  assert.equal(
    (await other.request('skill:act', { action: 'policy', enabled: false, epoch: 1, reason })).ok,
    false,
  );
});

test('el alcance gráfico por rol se aplica a nuevas versiones, revisiones, perfiles y dispositivos', (t) => {
  const { act, snapshot, submit, approve, ref } = registry(t);
  const textOnly = { ...save, spec: { ...relevo, paint: 'off' } };
  const textUser = { ...op, browser: 'teléfono' };
  const textPin = act(textUser, textOnly).id;
  const mgrPin = act(mgr, save).id;
  act(op, submit);
  const block = { action: 'charts', audience: 'operator', enabled: false, epoch: 1, reason };
  assert.throws(() => act(op, block));
  assert.throws(() => act(admin, { ...block, audience: 'display' }));
  act(admin, block);
  assert.equal(snapshot(op).active, null);
  assert.equal(snapshot(textUser).active, textPin);
  assert.equal(snapshot(mgr).active, mgrPin);
  assert.equal(snapshot(admin).audit[0].event, 'blockCharts');
  assert.equal(snapshot(op).audit[0].epoch, 2);
  assert.equal(snapshot(op).audit[0].event, 'blockCharts');
  assert.ok(snapshot(mgr).audit.every((e) => e.event !== 'blockCharts'));
  assert.throws(() => act(admin, approve), /política cambió/);
  assert.throws(() => act(admin, { ...approve, epoch: 2 }), /solo se permiten/);
  assert.throws(() => act(op, { ...save, epoch: 2 }));
  assert.throws(() => act(op, { ...ref, epoch: 2, action: 'activate' }));
  assert.equal(runSkill({ ...snapshot(op), active: ref.id }, view, catalog, 'operator', true, false), null);
  const text = runSkill(snapshot(textUser), view, catalog, 'operator', true, false);
  assert.ok(text.reading.matched);
  assert.equal(text.reading.marks, 0);
  act(admin, { ...block, enabled: true, epoch: 2 });
  assert.equal(snapshot(op).active, null);
  act(admin, { ...approve, epoch: 3 });
  act(peer, { ...ref, action: 'activate', epoch: 3 });
  assert.equal(snapshot(peer).active, ref.id);
  act(admin, { ...block, epoch: 3 });
  assert.equal(snapshot(peer).active, null);
  assert.equal(snapshot(textUser).active, textPin);
});
test('si un subgerente comparte con operarios, el permiso sigue al usuario de cada navegador', (t) => {
  const { act, snapshot } = registry(t);
  const { id } = act(mgr, save);
  const spec = snapshot(mgr).entries[0];
  const command = { id, digest: spec.digest, epoch: 1, audience: 'operator', reason };
  act(mgr, { ...command, action: 'submit' });
  act(admin, { ...command, action: 'approve' });
  act(peer, { id, digest: spec.digest, epoch: 1, action: 'activate' });
  act(admin, { action: 'charts', audience: 'manager', enabled: false, epoch: 1, reason });
  assert.equal(snapshot(mgr).active, null);
  assert.equal(snapshot(peer).active, id);
});

test('las skills de sensor comparan solo horas observadas y respetan el sensor y la visibilidad', () => {
  const paired = { ...monitorSkill, paint: 'pair' };
  const s = structuredClone(initialState);
  const source = visibleInput(s, catalog, paired, 'operator');
  assert.deepEqual(source.points.slice(-2), [
    { label: '23:00', value: 79.7 },
    { label: '00:00', value: 80.9 },
  ]);
  assert.equal(source.points.length, 6);
  const result = interpret(paired, source);
  assert.equal(result.matched, true);
  assert.equal(result.marks, 2);
  assert.match(result.text, /simulación/);
  assert.match(result.text, /\+1,2 puntos/);
  assert.doesNotMatch(result.text, /01:50|85 puntos/);
  assert.deepEqual(
    visibleInput({ ...s, scenario: 'later', horizon: 12 }, catalog, paired, 'operator'),
    source,
  );
  assert.equal(interpret({ ...paired, threshold: 80.9 }, source).matched, false);
  assert.equal(interpret({ ...paired, threshold: 80.8, paint: 'off' }, source).marks, 0);
  assert.equal(interpret({ ...paired, when: 'rise', threshold: null }, source).matched, true);
  for (const patch of [{ sensor: 'S30' }, { view: 'consumo' }, { widgets: ['metrics'] }]) {
    assert.equal(visibleInput({ ...s, ...patch }, catalog, paired, 'admin'), null);
  }
  for (const role of ['viewer', 'display']) assert.equal(visibleInput(s, catalog, paired, role), null);
  for (const patch of [
    { series: 'S00' },
    { series: 'S49' },
    { series: 'S1' },
    { series: 'line2' },
    { source: 'consumo' },
    { threshold: 100.1 },
    { threshold: -1 },
    { threshold: 80.91 },
    { threshold: Infinity },
    { threshold: NaN },
    { threshold: '80' },
    { paint: 'red' },
    { prediction: true },
  ]) {
    assert.equal(parseSpec({ ...paired, ...patch }), null);
  }
  assert.equal(visibleInput(view, catalog, monitorSkill, 'manager'), null);
  assert.ok(visibleInput({ ...view, ...skillView(monitorSkill, view) }, catalog, monitorSkill, 'manager'));
  assert.equal(skillView(relevo, { ...s, lines: ['line1'] }).lines[0], 'line2');
  assert.deepEqual(s, initialState);
});
test('el enrutador separa la lectura local, la creación y la navegación por voz', () => {
  for (const q of [
    'Crea una skill para S31',
    'Dot personaliza mi Dot',
    'Crea una habilidad para el vapor',
    'Si la línea dos supera mil cien, pinta el último valor',
    'Cuando suba, destaca la comparación',
  ]) {
    assert.equal(isSkillRequest(q), true, q);
  }
  for (const q of [
    'Amplía el gráfico',
    'Muéstrame la línea 2',
    'Avísame si S31 supera 85',
    'Dame mi lectura',
    'Si hacemos zoom, ¿qué se ve?',
  ]) {
    assert.equal(isSkillRequest(q), false, q);
  }
  assert.ok(isReadingRequest('Dot, dame mi lectura.'));
});
test('un administrador crea en privado y no se autorrevisa ni presenta su skill en una pantalla compartida', (t) => {
  const { act, snapshot } = registry(t);
  act(admin, { ...save, spec: monitorSkill });
  const book = snapshot(admin),
    v = book.entries[0];
  assert.equal(v.origin, 'manual');
  assert.equal(v.stage, 'private');
  assert.equal(book.entries.length, 1);
  assert.equal(runSkill(book, initialState, catalog, 'admin', true, true), null);
  assert.ok(runSkill(book, initialState, catalog, 'admin', true, false).reading.matched);
  assert.equal(runSkill(book, initialState, catalog, 'operator', true, false), null);
  const reviewer = { ...admin, owner: 'review', browser: 'second', token: 'other' };
  assert.equal(snapshot(reviewer).entries.length, 0);
  const data = { id: v.id, digest: v.digest, epoch: 1, audience: 'operator', reason };
  act(admin, { action: 'submit', ...data });
  assert.equal(snapshot(admin).entries[0].canReview, false);
  assert.throws(() => act(admin, { action: 'approve', ...data }));
  assert.throws(() => act({ ...reviewer, browser: admin.browser }, { action: 'approve', ...data }));
  assert.equal(snapshot(reviewer).entries[0].canReview, true);
  act(reviewer, { action: 'approve', ...data });
  assert.ok(snapshot(peer).entries.some((e) => e.id === v.id));
  assert.equal(snapshot(peer).active, null);
});
test('un borrador exige referencia y época válidas y se identifica cuando el autor lo edita', (t) => {
  const { act, snapshot } = registry(t);
  const proposal = { id: 'draft', spec: monitorSkill, expiresAt: Date.now() + 900000, epoch: 1 };
  const cmd = { ...save, proposal: 'draft', spec: monitorSkill };
  for (const other of [
    undefined,
    { ...proposal, expiresAt: 0 },
    { ...proposal, epoch: 2 },
    { ...proposal, id: 'old' },
  ])
    assert.throws(() => act({ ...mgr, proposal: other }, cmd));
  act({ ...mgr, proposal }, cmd);
  assert.equal(snapshot(mgr).entries[0].origin, 'openai');
  act({ ...mgr, proposal }, { ...cmd, spec: { ...monitorSkill, paint: 'pair' } });
  assert.equal(snapshot(mgr).entries[0].origin, 'edited');
});
