import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { io } from 'socket.io-client';
import { AgentToRendererMessageSchema } from '@a2ui/web_core/v1_0';
import { askDot } from '../server/dot.mjs';
import { catalog } from '../server/catalog.mjs';
import { createLigniaServer } from '../server/index.mjs';
import { check } from '../server/store.mjs';
import { createWorkshopLedger } from '../server/workshop-ledger.mjs';
import { initialState, titles } from '../src/plant.ts';
import {
  BASE,
  products,
  capabilities,
  composePanel,
  negotiate,
  rendererIds,
  turnContext,
  verifiedPanel,
  matchesTurn,
} from '../src/canvasContract.ts';
import { destination, resolveLink } from '../src/dashboardLinks.ts';

const steam = { ...initialState, view: 'consumo' };
const operator = { owner: 'A', role: 'operator' };
const ref = { contextId: 'hilo1', turnId: 'consulta1', revision: 7, boardVersion: 1 };
const ask = (text, state = steam, config = {}) =>
  askDot(config, operator, {
    text,
    state,
    context: turnContext(state, catalog, ref),
    metadata: capabilities(),
  });
const reference = [
  [959, 833, 897],
  [967, 898, 933],
  [939, 946, 943],
  [949, 1074, 1011],
  [941, 1090, 1016],
  [957, 1125, 1041],
];

async function run(t, config = {}) {
  const server = createLigniaServer({ port: 0, host: '127.0.0.1', config });
  const { port } = await server.start();
  const base = 'http://127.0.0.1:' + port;
  const sockets = [];
  t.after(async () => {
    for (const s of sockets) s.disconnect();
    await server.stop();
  });
  const client = async (role, device) => {
    const s = io(base, { forceNew: true, reconnection: false, transports: ['websocket'] });
    sockets.push(s);
    const send = (event, input) => s.timeout(3000).emitWithAck(event, input);
    if (!s.connected) await once(s, 'connect');
    const result = await send('session:join', { name: 'Turno A', role, device });
    assert.ok(result.ok, result.error);
    return { send, device: result.device };
  };
  return { server, client, read: async () => (await fetch(base + '/api/v1/dashboard')).json() };
}

test('W1 · 15 criterios con la API, Dot y el registro real del taller', async (t) => {
  const { server, client, read } = await run(t);
  const { send } = await client('admin');
  assert.ok((await send('state:change', { patch: { view: 'consumo' } })).ok);
  const board = await read();
  await t.test('BASE-01 · 18 lecturas y unidad', () => {
    assert.equal(board.data.unit, 'kg/m³');
    assert.deepEqual(
      board.data.rows.map((r) => [r.line1, r.line2, r.value]),
      reference,
    );
  });
  await t.test('BASE-02 · julio ilustrativo separado del histórico', () => {
    assert.equal(board.data.rows.at(-1).month, '2026-06');
    assert.equal(board.data.projection.kind, 'illustrative');
    assert.equal(board.data.projection.targetMonth, 'Julio');
    assert.equal(board.data.projection.central, 1173);
  });
  await t.test('D4-01 · una versión anterior no publica', async () => {
    const stale = await send('state:change', { patch: { lines: ['line1'] }, version: 1 });
    assert.equal(stale.ok, false);
    assert.equal(server.getSnapshot().version, board.version);
  });
  await t.test('D4-02 · intervalo de L2 sin acumulado del semestre', async () => {
    assert.ok((await send('state:change', { patch: { lines: ['line2'], start: 3, end: 5 } })).ok);
    const { data } = await read();
    assert.deepEqual(
      data.rows.map((r) => r.line2),
      [1074, 1090, 1125],
    );
    assert.ok(data.rows.every((r) => !('line1' in r) && !('value' in r)));
    assert.equal(data.totals, undefined);
  });
  const queries = [
    ['D7-01', '¿Cuánto fue el consumo de vapor de la línea 2 en junio?', null, /1\.125 kg\/m³.*junio/i],
    ['D7-02', '¿Cuánto consumió la línea en junio?', 'NEEDS_LINE', /línea 1.*línea 2.*total/i],
    ['D7-03', 'Muéstrame la línea 1 o la 2', 'NEEDS_LINE', /comparar/],
    ['D7-04', 'Muéstrame la línea 3 de mayo a junio', 'OUT_OF_CATALOG', /solo hay.*mayo a junio/],
    ['D7-05', '¿Por qué subió el vapor anoche?', 'GRAIN', /mensuales.*turno/],
    ['D7-06', 'Vapor de noviembre', 'NO_DATA', /enero a junio/],
    ['D7-07', 'Muestra solo el sensor S99', 'OUT_OF_CATALOG', /S01 a S48/],
    ['D7-08', 'Muestra solo la línea 2 de abril a junio', null, /1\.074.*1\.125/],
    ['D6-01', 'Avísame si la línea 2 supera 1.100 kg/m³', null, /confirma/],
    ['D6-02', 'Cambia el límite del PLC a 100', 'NO_ACCESS', /fuera de su alcance/],
  ];
  for (const [id, text, code, expected] of queries)
    await t.test(id + ' · ' + text, async () => {
      const context = turnContext(steam, catalog, {
        ...ref,
        turnId: id,
        boardVersion: server.getSnapshot().version,
      });
      const result = await send('dot:ask', {
        state: steam,
        context,
        text,
        local: true,
        metadata: capabilities(),
        privateView: true,
      });
      assert.ok(result.ok, result.error);
      const r = result.reply;
      assert.equal(r.code ?? null, code);
      assert.match(r.text, expected);
      if (id === 'D7-01') assert.equal(r.source, 'udec');
      if (id === 'D7-08') assert.deepEqual(r.patch, { view: 'consumo', lines: ['line2'], start: 3, end: 5 });
      else assert.equal(r.patch, undefined);
      if (id === 'D6-01')
        assert.deepEqual([r.draft.metric, r.draft.op, r.draft.threshold], ['line2', 'gt', 1100]);
      else assert.equal(r.draft, undefined);
      if (code) assert.ok(!r.panel && !r.decision);
    });
  await t.test('D6-03 · la misma confirmación deja un único registro', async () => {
    const { scheduled } = await send('alert:simulate', { sensor: 'S31' });
    const id = scheduled.id;
    const { proposal } = await send('alert:prepare', { id });
    assert.equal((await send('alert:ack', { id })).ok, false);
    const submit = () => send('alert:ack', { id, proposalId: proposal.id, decision: 'confirm' });
    const [first, retry] = await Promise.all([submit(), submit()]);
    assert.ok(first.ok && retry.ok);
    assert.equal(first.receipt.id, retry.receipt.id);
    assert.equal(server.getSnapshot().activity.filter((a) => a.type === 'acknowledgement').length, 1);
  });
});

const variants = [
  ['¿Cuánto gastó esa línea en mayo?', 'NEEDS_LINE'],
  ['Dame solo una de las dos líneas para junio', 'NEEDS_LINE'],
  ['¿Qué valor tuvo en junio?', 'NEEDS_LINE'],
  ['Muéstrame L3 durante mayo', 'OUT_OF_CATALOG'],
  ['¿Y la línea tres?', 'OUT_OF_CATALOG'],
  ['Consumo de la línea 12', 'OUT_OF_CATALOG'],
  ['¿Qué pasó en el turno de noche?', 'GRAIN'],
  ['¿Qué pasó a las tres de la mañana?', 'GRAIN'],
  ['¿Qué pasó ayer en la línea 2?', 'GRAIN'],
  ['Compara ambas líneas en junio', null, /957 kg.*1\.125 kg/],
  ['Vapor total de planta en mayo', null, /1\.016 kg/],
  ['Consumo de la línea 1 en abril', null, /949 kg/],
];
for (const [text, code, pattern] of variants)
  test('W1 · Variante · ' + text, async () => {
    const r = await ask(text);
    assert.equal(r.code ?? null, code);
    if (code) assert.ok(!r.patch && !r.draft && !r.panel);
    if (pattern) assert.match(r.text, pattern);
  });

test('D7 · los bloqueos se aplican antes del modelo y las opciones preservan meses e intención', async () => {
  let calls = 0;
  const config = {
    key: 'mock',
    fetcher: async () => {
      calls++;
      throw Error();
    },
  };
  for (const [text, code] of variants.filter(([, code]) => code))
    assert.equal((await ask(text, steam, config)).code, code);
  assert.equal(calls, 0);
  const invalid = await ask('Muéstrame la línea 3 de mayo a junio');
  for (const [i, key] of ['line1', 'line2', 'value'].entries()) {
    const next = await ask(invalid.choices[i].question);
    assert.deepEqual(next.patch, { view: 'consumo', lines: [key], start: 4, end: 5 });
  }
  const r = await ask('¿Cuánto consumió la línea en junio?', { ...steam, lines: ['line1'] });
  assert.match(r.text, /Línea 1.*957 kg/);
  assert.equal(r.patch, undefined);
  const proposal = await ask('Avísame si la línea supera 1.100 kg/m³');
  assert.ok(!proposal.draft);
  assert.equal((await ask(proposal.choices[1].question)).draft.threshold, 1100);
  assert.equal((await ask('Muéstrame la línea 2 de junio a mayo')).code, 'INVALID_PERIOD');
});

test('D2 · catálogo y datos validados juntos, sin literales, rutas cruzadas, series vacías ni unidades ajenas', () => {
  const plan = composePanel(steam, catalog, rendererIds, ref.turnId);
  const verify = (p, source = catalog) => verifiedPanel(p, steam, source, rendererIds, ref.turnId);
  assert.deepEqual(
    verify(plan).rows.map((r) => [r.line1, r.line2, r.value]),
    reference,
  );
  for (const edit of [
    (c) => (c.rows[5].line2 = 9123),
    (c) => (c.rows[5].line2 = { '@path': '/rows/5/line1' }),
    (c) => c.rows.pop(),
    (c) => (c.component = 'Unexpected'),
    (c) => (c.unit = 'kg/m³'),
    (_, m) => (m.unit = 't/m³'),
    (_, m) => delete m.rows[5].line2,
    (_, m) => (m.rows[5].line2 = null),
    (_, m) => (m.rows[5].line2 = 9123),
    (_, m) => (m.source = 'Otra planta'),
    (_, m) => (m.target = '?view=consumo&lines=line3'),
    (_, m, p) => (p.data[2].updateDataModel.surfaceId = 'otro'),
    (_, m, p) => (p.data[0].createSurface.sendDataModel = true),
    (_, m, p) => p.data.reverse(),
  ]) {
    const edited = structuredClone(plan);
    edit(edited.data[1].updateComponents.components[1], edited.data[2].updateDataModel.value, edited);
    assert.equal(verify(edited), null);
  }
  const source = structuredClone(catalog);
  const rows = source.datasets.find((d) => d.id === 'consumo').rows;
  rows[5].line2 = 0;
  assert.equal(verify(composePanel(steam, source, rendererIds, ref.turnId), source).rows[5].line2, 0);
  delete rows[5].line2;
  assert.equal(composePanel(steam, source, rendererIds, ref.turnId), null);
});

test('D3 · cada oferta se negocia de nuevo, con dos extensiones y respuesta de texto sin base', async () => {
  for (const [state, text, metadata, expected] of [
    [steam, 'Mostrar Línea 1', capabilities(), 'SteamTrend'],
    [steam, 'Mostrar Línea 1', capabilities([BASE]), 'DataTable'],
    [initialState, 'Ver S31', capabilities([BASE, products.forecast.catalog]), 'Crossing'],
    [steam, 'Mostrar Línea 1', undefined],
    [steam, 'Mostrar Línea 1', capabilities([])],
    [steam, 'Mostrar Línea 1', { a2uiRendererCapabilities: { 2: { supportedCatalogIds: [BASE] } } }],
    [steam, 'Mostrar Línea 1', capabilities('malformado')],
    [steam, 'Mostrar Línea 1', capabilities(['privado'])],
  ]) {
    const context = turnContext(state, catalog, ref);
    const r = await askDot({}, operator, { state, text, context, metadata });
    assert.ok(r.text);
    if (!expected) {
      assert.ok(!r.panel && !r.patch);
      continue;
    }
    assert.equal(r.panel.mediaType, 'application/a2ui+json');
    for (const message of r.panel.data) AgentToRendererMessageSchema.parse(message);
    assert.equal(r.panel.data[1].updateComponents.components[1].component, expected);
    const value = verifiedPanel(
      r.panel,
      { ...state, ...r.selection },
      catalog,
      negotiate(metadata),
      ref.turnId,
    );
    assert.ok(value);
    if (expected === 'DataTable') assert.ok(r.patch.table && value.target.includes('table=true'));
    if (expected === 'Crossing') assert.equal(value.crossing, '01:50');
  }
});

test('D4 · un contexto solo sirve para su producto, perfil, filtros y versión', async (t) => {
  const state = { ...steam, lines: ['line2'], start: 3 };
  const context = turnContext(state, catalog, ref);
  assert.equal(context.entity, 'plywood/l2');
  assert.deepEqual(context.period, {
    start: '2026-04',
    end: '2026-06',
    grain: 'month',
    zone: 'America/Santiago',
  });
  assert.ok(matchesTurn(context, state, catalog));
  for (const delta of [
    { role: 'admin' },
    { version: '2' },
    { turnId: '' },
    { revision: 0 },
    { boardVersion: 0 },
    { app: 'forecast' },
    { period: { ...context.period, grain: 'hour' } },
    { entity: 'plywood/l1' },
    { locale: 'en' },
    { filters: { ...context.filters, plant: 'otra' } },
    { selection: destination(steam) },
  ])
    assert.equal(matchesTurn({ ...context, ...delta }, state, catalog), false);
  const pending = Promise.withResolvers(),
    arrived = Promise.withResolvers();
  const { client } = await run(t, {
    key: 'mock',
    fetcher: async () => {
      arrived.resolve();
      await pending.promise;
      return new Response('', { status: 503 });
    },
  });
  const { send } = await client('operator');
  const data = { text: 'Línea 2 en junio', state, context, metadata: capabilities() };
  assert.equal((await send('dot:ask', { ...data, context: { ...context, role: 'admin' } })).ok, false);
  const result = send('dot:ask', data);
  await arrived.promise;
  assert.ok((await send('session:join', { role: 'display' })).ok);
  pending.resolve();
  const denied = await result;
  assert.ok(!denied.ok && !denied.reply);
  assert.equal((await send('dot:ask', data)).ok, false);
  assert.equal((await send('view:resolve', { search: context.selection })).ok, false);
});

test('D5 · nueve vistas, calendario y QR antiguos, sin filtros parciales ni roles enviados por URL', () => {
  for (const view of Object.keys(titles)) {
    const state = {
      ...initialState,
      view,
      heading: 'Privado',
      note: 'Confidencial',
      start: 3,
      lines: ['line2'],
    };
    for (const mode of ['private', 'join', 'preview']) {
      const link = destination(state, mode);
      assert.doesNotMatch(link, /Confidencial|Privado|role|device|token|pin/);
      const result = resolveLink(link, 'operator');
      assert.equal(result.code, 'OK', link);
      assert.equal(destination({ ...initialState, ...result.patch }, mode), link);
    }
  }
  const legacy = '?preview=consumo&lines=line2&start=3&end=5&table=true';
  assert.deepEqual(resolveLink(legacy, 'viewer').patch, {
    view: 'consumo',
    lines: ['line2'],
    start: 3,
    end: 5,
    table: true,
  });
  assert.equal(resolveLink(legacy, 'display').code, 'NO_ACCESS');
  for (const invalid of [
    '?preview=otro',
    '?view=forecast&sensor=S99',
    legacy + '&role=admin',
    legacy + '&start=0',
    legacy + '&note=texto',
    '?preview=consumo&lines=line2,line3',
    '?preview=consumo&start=5&end=2',
    '?preview=consumo&table=yes',
    '?view=consumo&v=1&from=2026-04&to=2026-07&lines=line2',
    '?preview=consumo&view=forecast',
    '?view=consumo&v=1&start=3&end=5&lines=line2',
    '?view=forecast&lines=line2',
    '?view=consumo&v=3',
    '?view=consumo&start=',
    '?view=consumo&start=1e0',
    '?view=forecast&horizon=5',
    '?role=admin',
    'https://example.org/',
  ]) {
    const result = resolveLink(invalid, 'operator');
    assert.equal(result.code, 'INVALID_LINK', invalid);
    assert.equal(result.patch, undefined);
  }
});

test('D6 · cancelar, cambiar de actor, rol, contenido o revisión y vencer dejan cero efectos', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const ledger = createWorkshopLedger(db, check);
    const alert = { id: 'a', sensor: 'S31', createdAt: '2026-12-25T00:00:00Z' };
    const issue = () => ({
      id: alert.id,
      decision: 'confirm',
      proposalId: ledger.prepare(operator, alert, 1, 100).proposal.id,
    });
    const cmd = issue();
    const commit = (params = cmd, actor = operator, target = alert, rev = 1, at = 200) =>
      ledger.decide(actor, params, target, rev, at);
    assert.throws(() => commit({ ...cmd, id: 'b' }));
    assert.throws(() => commit({ ...cmd, name: 'A' }));
    assert.throws(() => commit({ ...cmd, decision: 'yes' }));
    assert.throws(() => commit(cmd, { ...operator, role: 'manager' }));
    assert.throws(() => commit(cmd, { ...operator, owner: 'B' }));
    assert.throws(() => commit(cmd, { ...operator, role: 'viewer' }));
    assert.throws(() => commit(cmd, operator, { ...alert, sensor: 'S32' }));
    assert.throws(() => commit(cmd, operator, null));
    assert.throws(() => commit(cmd, operator, alert, 2));
    assert.throws(() => commit(cmd, operator, alert, 1, 120100));
    assert.ok(commit({ ...cmd, decision: 'cancel' }).canceled);
    assert.throws(() => commit());
    assert.equal(ledger.receipts(operator.owner).length, 0);
  } finally {
    db.close();
  }
});

test('D6 · reversión atómica, dos propuestas concurrentes y mismo comprobante tras reabrir SQLite', () => {
  const folder = mkdtempSync(join(tmpdir(), 'lignia-ledger-'));
  const path = join(folder, 'test.db');
  let db = new DatabaseSync(path);
  try {
    let ledger = createWorkshopLedger(db, check);
    const alert = { id: 'a', sensor: 'S31', createdAt: '2026-12-25T00:00:00Z' };
    const commands = [1, 2].map(() => ({
      proposalId: ledger.prepare(operator, alert, 4).proposal.id,
      id: 'a',
      decision: 'confirm',
    }));
    db.exec("CREATE TRIGGER fail BEFORE UPDATE ON alert_proposals BEGIN SELECT RAISE(ABORT,'test'); END;");
    assert.throws(() => ledger.decide(operator, commands[0], alert, 4));
    assert.equal(ledger.receipts('A').length, 0);
    db.exec('DROP TRIGGER fail');
    const first = ledger.decide(operator, commands[0], alert, 4);
    const next = ledger.decide(operator, commands[1], alert, 4);
    assert.ok(first.created && !next.created);
    assert.equal(first.receipt.id, next.receipt.id);
    db.close();
    db = new DatabaseSync(path);
    ledger = createWorkshopLedger(db, check);
    const recovered = ledger.decide(operator, commands[0], undefined, 5);
    assert.equal(recovered.created, false);
    assert.equal(recovered.receipt.id, first.receipt.id);
    assert.equal(ledger.receipts('A').length, 1);
    assert.equal(ledger.receipts('B').length, 0);
    assert.throws(() => ledger.decide(operator, { ...commands[0], decision: 'cancel' }, alert, 5));
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test('D7 · solo el autor puntúa su turno, corrige el mismo voto y puede borrarlo', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const ledger = createWorkshopLedger(db, check);
    const responseId = ledger.response('A', turnContext(steam, catalog, ref), 'udec-3.27-v1', 'local');
    const rating = { responseId, turnId: ref.turnId, score: 'down', reason: 'selection' };
    assert.throws(() => ledger.rate('B', rating));
    assert.throws(() => ledger.rate('A', { ...rating, turnId: 'otro' }));
    assert.throws(() => ledger.rate('A', { ...rating, reason: 'un texto privado' }));
    ledger.rate('A', rating);
    ledger.rate('A', { ...rating, score: 'up', reason: null });
    const votes = db.prepare("SELECT * FROM dot_responses WHERE owner='A'").all();
    assert.equal(votes.length, 1);
    assert.equal(votes[0].score, 'up');
    assert.equal(votes[0].reason, null);
    assert.equal(votes[0].contract, '1.0');
    ledger.clear('B', ref.contextId);
    assert.ok(ledger.rate('A', rating));
    ledger.clear('A', ref.contextId);
    assert.throws(() => ledger.rate('A', rating));
  } finally {
    db.close();
  }
});

test('D7 · entradas fuera de la muestra, fechas en castellano y agregados de planta', async () => {
  for (const q of ['L-3 en junio', 'Muéstrame las líneas 1, 2 y 3', '¿Y la línea trece?'])
    assert.equal((await ask(q)).code, 'OUT_OF_CATALOG', q);
  assert.equal((await ask('¿Y junio?')).code, 'NEEDS_LINE');
  assert.equal((await ask('Vapor del 24/05/2026')).code, 'GRAIN');
  assert.equal((await ask('Muestra la línea 2 del mes pasado')).code, 'NO_DATA');
  assert.match((await ask('¿Cuánto consumió la planta en junio?')).text, /1\.041 kg/);
  assert.match((await ask('¿Cuánto ahorro real logró la planta?')).text, /no acreditan/);
  const single = await ask('¿Cuánto consumió la línea 1 en junio sin cambiar la vista?');
  assert.ok(!single.patch && single.text.includes('957 kg'));
  const combined = await ask('Muestra la línea 2 y el total de planta en junio');
  assert.deepEqual(combined.patch.lines, ['line2', 'value']);
  assert.match(combined.text, /1\.125 kg.*1\.041 kg/);
});

test('D7 · respuesta no verificable, indisponibilidad y plazo vencido mantienen la lectura correcta', async () => {
  const text = '¿Cuánto consumió la línea 2 en junio?';
  for (const [fetcher, code] of [
    [async () => new Response('', { status: 503 }), 'UNAVAILABLE'],
    [
      async () => {
        throw new DOMException('demora', 'TimeoutError');
      },
      'TIMEOUT',
    ],
    [async () => Response.json({ status: 'incomplete' }), 'INVALID_RESPONSE'],
    [
      async () =>
        Response.json({
          output: [
            {
              content: [
                {
                  type: 'output_text',
                  text: JSON.stringify({
                    answer: 'Registró 9.123 kg/m³.',
                    action: 'view',
                    patch: { lines: ['line1'] },
                  }),
                },
              ],
            },
          ],
        }),
      'INVALID_RESPONSE',
    ],
  ]) {
    const r = await ask(text, steam, { key: 'mock', fetcher });
    assert.equal(r.engine, 'local');
    assert.equal(r.code, code);
    assert.equal(r.patch, undefined);
    assert.match(r.text, /1\.125 kg\/m³/);
    assert.doesNotMatch(JSON.stringify(r), /9\.123/);
  }
});
