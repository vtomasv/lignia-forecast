import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import Ajv2020 from 'ajv/dist/2020.js';
import { createLigniaServer } from '../server/index.mjs';
import { catalog } from '../server/catalog.mjs';
import { askDot } from '../server/dot.mjs';
import { openStore } from '../server/store.mjs';
import {
  evidence,
  initialState as defaultState,
  summary,
  validPatch,
  related,
  titles,
} from '../src/plant.ts';

const operator = { role: 'operator', name: 'Turno A' };
const admin = { role: 'admin', name: 'Coordinación', pin: 'prueba' };
const initialState = { ...defaultState, view: 'consumo' };
const decision = {
  state: initialState,
  action: 'Contrastar ambos registros',
  outcome: 'Humedad pendiente',
  guidance: 'Confirmar receta y humedad',
  audience: 'operator',
};
const rule = {
  metric: 'line2',
  op: 'gte',
  threshold: 1100,
  action: 'task',
  text: 'Pedir antecedentes al turno',
};
const key = 'token-no-enviar-al-cliente';
async function start(t, options = {}) {
  const config = { key: '', adminPin: admin.pin, managerPin: 'gestión', readerKey: 'lector', ...options };
  const server = createLigniaServer({ host: '127.0.0.1', port: 0, config, staticDir: '/no-static' });
  const { port } = await server.start();
  const url = 'http://127.0.0.1:' + port;
  const sockets = [];
  t.after(async () => {
    for (const s of sockets) s.disconnect();
    await server.stop();
  });
  async function client(p) {
    const s = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(s);
    s.request = (event, payload = {}) => s.timeout(2000).emitWithAck(event, payload);
    s.on('session:init', (data) => {
      s.init = data;
      s.private = data.personal;
    });
    s.on('personal:update', (data) => {
      s.private = data;
    });
    await once(s, 'connect');
    if (p) assert.equal((await s.request('session:join', p)).ok, true);
    return s;
  }
  return { client, url, server };
}
const answer = (text, state = initialState) => askDot({}, operator, { text, state });

test('17 trabajos y 18 archivos, valores publicados y periodos filtrados', () => {
  assert.equal(catalog.papers.length, 17);
  assert.equal(new Set(catalog.papers.flatMap((p) => p.files)).size, 18);
  for (const d of catalog.datasets)
    assert.ok(catalog.papers.find((p) => p.id === d.sourceId) && d.locator && d.limit);
  const full = evidence(initialState, catalog);
  assert.equal(full.totals.weightedKgPerM3, 974);
  assert.deepEqual(
    full.rows.map((r) => r.line2),
    [833, 898, 946, 1074, 1090, 1125],
  );
  assert.match(summary(initialState, catalog), /35,15/);
  const slice = { ...initialState, start: 3, lines: ['line2'] };
  const part = evidence(slice, catalog);
  assert.equal(part.rows.length, 3);
  assert.equal(part.totals, undefined);
  assert.equal(part.rows[0].value, undefined);
  assert.equal(part.rows[0].line1, undefined);
  assert.match(summary(slice, catalog), /4,75/);
  const data = evidence({ ...initialState, view: 'pulse', subset: ['S29', 'S31'] }, catalog);
  assert.equal(data.simulation, true);
  assert.deepEqual(
    data.sensors.map((s) => s.id),
    ['S29', 'S31'],
  );
});

test('Dot entiende selección, zoom, periodos, escenarios y avisos en español sin conexión externa', async () => {
  const patch = (await answer('Haz zoom, muestra solo la línea dos de abril a junio')).patch;
  assert.deepEqual(patch, { zoom: true, lines: ['line2'], start: 3, end: 5, view: 'consumo' });
  assert.equal((await answer('Salir del zoom')).patch.zoom, false);
  assert.equal((await answer('Mostrar como tabla')).patch.table, true);
  assert.equal((await answer('Muéstrame las trampas en tabla')).patch.view, 'trampas');
  assert.equal((await answer('Compara escenarios de S31')).patch.scenario, 'now');
  assert.deepEqual((await answer('Amplía el gráfico, muestra solo los sensores S29 y S31.')).patch.subset, [
    'S29',
    'S31',
  ]);
  assert.equal((await answer('Muestra S99')).patch, undefined);
  assert.equal((await answer('¿Cuánto ahorro real logró la planta?')).patch, undefined);
  const task = await answer('Avísame con una tarea si la línea 2 supera 1.100 kg/m³');
  assert.equal(task.draft.threshold, 1100);
  assert.equal(task.draft.action, 'task');
  assert.equal(task.patch, undefined);
  const clock = Date.now();
  assert.ok((await answer('Recuérdame en 15 minutos')).draft.due >= clock + 900000);
});

test('OpenAI usa Responses con salida estricta, solo datos pertinentes y guardado desactivado', async () => {
  let modelPatch = { view: 'forecast', subset: ['S29', 'S31'] };
  const config = {
    key,
    model: 'mock',
    fetcher: async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.equal(body.text.format.strict, true);
      assert.ok(
        !body.input.includes(key) &&
          !body.input.includes('Turno A') &&
          !body.input.includes('Mensaje secreto'),
      );
      return Response.json({
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({ answer: 'Interpretación válida', action: 'view', patch: modelPatch }),
              },
            ],
          },
        ],
      });
    },
  };
  const state = { ...initialState, note: 'Mensaje secreto' };
  const result = await askDot(config, operator, {
    text: 'Amplía el gráfico, muestra solo los sensores S29 y S31.',
    state,
  });
  assert.equal(result.engine, 'OpenAI');
  assert.equal(result.patch.view, 'pulse');
  assert.deepEqual(result.patch.subset, ['S29', 'S31']);
  modelPatch = { role: 'admin', heading: 'Texto', note: 'Texto', view: 'inventada', start: -1 };
  const invalid = await askDot(config, operator, { text: '¿Qué recomiendas?', state });
  assert.equal(invalid.engine, 'local');
  assert.equal(invalid.patch, undefined);
  const disconnected = await askDot(
    {
      ...config,
      fetcher: async () => {
        throw new Error(key);
      },
    },
    operator,
    { text: 'Ver solo Línea 1', state },
  );
  assert.equal(disconnected.engine, 'local');
  assert.deepEqual(disconnected.patch.lines, ['line1']);
  assert.ok(!JSON.stringify(disconnected).includes(key));
});

test('permisos, PIN, proyección de solo lectura, control temporal y edición optimista', async (t) => {
  const { client, server } = await start(t);
  const user = await client(operator),
    manager = await client(),
    wall = await client({ role: 'display' });
  for (const role of ['admin', 'manager'])
    assert.equal((await manager.request('session:join', { role })).ok, false);
  assert.equal((await manager.request('session:join', { role: 'manager', pin: 'gestión' })).ok, true);
  assert.equal((await wall.request('dot:ask', { state: initialState, text: 'hola' })).ok, false);
  assert.equal((await wall.request('decision:add', decision)).ok, false);
  const controller = await client(admin);
  assert.equal((await user.request('control:grant', { id: user.id, grant: true })).ok, false);
  assert.equal((await controller.request('control:grant', { id: user.id, grant: true })).ok, true);
  assert.equal((await user.request('state:change', { patch: { note: 'no' } })).ok, false);
  assert.equal((await user.request('state:change', { patch: { zoom: true }, version: 1 })).ok, true);
  assert.equal((await controller.request('state:change', { patch: { zoom: false }, version: 1 })).ok, false);
  assert.equal((await controller.request('control:grant', { id: user.id, grant: false })).ok, true);
  assert.equal((await user.request('state:change', { patch: { zoom: false } })).ok, false);
  for (const patch of [
    { widgets: [] },
    { widgets: ['chart', 'chart'] },
    { start: 5, end: 3 },
    { start: -1 },
    { lines: ['line3'] },
    { subset: ['S99'] },
    { heading: '<script>' },
    { goal: -1 },
    { zoom: 'yes' },
  ]) {
    assert.equal(validPatch(patch), false);
    assert.equal((await controller.request('state:change', { patch })).ok, false);
  }
  assert.equal(server.getSnapshot().state.zoom, true);
});

test('vinculación de uso único por rol y aislamiento entre personas con igual nombre', async (t) => {
  const { client } = await start(t);
  const person = await client(operator),
    stranger = await client(operator);
  const state = { ...initialState, view: 'estabilidad' };
  await person.request('view:save', { name: 'Mi selección', state });
  const id = person.private.views[0].id;
  assert.equal((await stranger.request('view:remove', { id })).ok, false);
  assert.equal(stranger.private.views.length, 0);
  const { code } = await person.request('profile:pair');
  assert.equal(
    (await stranger.request('session:join', { role: 'manager', pin: 'gestión', pair: code })).ok,
    false,
  );
  const other = await client({ ...operator, pair: code });
  assert.deepEqual(other.private.views[0].state, state);
  assert.equal((await stranger.request('session:join', { ...operator, pair: code })).ok, false);
  assert.ok(!JSON.stringify(stranger.init.clients).includes(person.init.device));
  assert.ok(!JSON.stringify(stranger.init.clients).includes(other.init.voice));
});

test('una regla personal se activa al cruzar el umbral, evita duplicados y permite completar y pausar', async (t) => {
  const { client } = await start(t);
  const user = await client(operator),
    second = await client(operator),
    controller = await client(admin);
  const set = (patch) => controller.request('state:change', { patch });
  await set({ view: 'consumo', end: 4 });
  assert.equal((await user.request('rule:add', rule)).ok, true);
  assert.equal(user.private.inbox.length, 0);
  await set({ end: 5 });
  await set({ zoom: true });
  await user.request('session:join', { ...operator, device: user.init.device });
  assert.equal(user.private.inbox.length, 1);
  assert.equal(second.private.inbox.length, 0);
  const message = user.private.inbox[0];
  assert.equal(message.task, true);
  assert.equal((await second.request('mail:read', { id: message.id })).ok, false);
  await user.request('mail:read', { id: message.id, done: true });
  assert.equal(user.private.inbox[0].done, true);
  await set({ end: 4 });
  await set({ end: 5 });
  const id = user.private.rules[0].id;
  await user.request('rule:toggle', { id, enabled: false });
  await set({ end: 3 });
  await set({ end: 5 });
  await user.request('rule:remove', { id });
  assert.equal(user.private.inbox.length, 2);
  assert.equal(user.private.rules.length, 0);
});

test('SQLite restaura muro, decisiones y recordatorio único que venció sin conexión', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dot-prueba-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'data.sqlite');
  let store = openStore(path);
  const state = { ...initialState, view: 'trampas' };
  const due = Date.now() + 60000;
  store.rule('uno', { ...rule, metric: 'timer', due });
  store.persist(state, 5);
  store.addDecision('uno', operator, decision);
  store.close();
  store = openStore(path);
  t.after(() => store.close());
  assert.equal(store.load().version, 5);
  assert.deepEqual(store.load().state, state);
  assert.equal(store.personal('uno', 'operator').decisions.length, 1);
  assert.equal(store.evaluate(state, 'timer', due + 1).length, 1);
  assert.equal(store.evaluate(state, 'timer', due + 200).length, 0);
  assert.equal(store.personal('uno', 'operator').inbox.length, 1);
  assert.equal(store.personal('otro', 'operator').inbox.length, 0);
});

test('precedente aprobado solo en contexto y audiencia correctos, revocación y API privada', async (t) => {
  const { client, url } = await start(t);
  const user = await client(operator),
    controller = await client(admin),
    other = await client(operator);
  const ask = () => other.request('dot:ask', { state: initialState, text: '¿Qué debo hacer?' });
  const review = (id, status) => controller.request('decision:review', { id, status });
  await user.request('decision:add', decision);
  const { id } = user.private.decisions[0];
  assert.equal((await ask()).reply.precedent, undefined);
  assert.equal((await user.request('decision:review', { id, status: 'approved' })).ok, false);
  await review(id, 'approved');
  const ref = (await ask()).reply.precedent;
  assert.equal(ref.id, id);
  assert.equal(related(user.private.decisions[0], { ...initialState, end: 2 }, 'operator'), false);
  assert.equal(related(user.private.decisions[0], initialState, 'manager'), false);
  await review(id, 'rejected');
  assert.equal((await ask()).reply.precedent, undefined);
  const api = url + '/api/v1/decisions';
  assert.equal((await fetch(api)).status, 403);
  const read = async () => await (await fetch(api, { headers: { authorization: 'Bearer lector' } })).json();
  assert.deepEqual((await read()).decisions, []);
  await user.request('decision:add', { ...decision, audience: 'all' });
  await review(user.private.decisions[0].id, 'approved');
  const result = await read();
  assert.equal(result.decisions[0].guidance, decision.guidance);
  assert.ok(!JSON.stringify(result).includes(operator.name));
  assert.ok(!JSON.stringify(result).includes(decision.outcome));
});

test('API de solo lectura, datos visibles y transcripción ligada a sesión activa', async (t) => {
  const { client, url } = await start(t, {
    key,
    fetcher: async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
      assert.equal(options.body.get('language'), 'es');
      assert.ok(options.body.get('file').name.endsWith('.wav'));
      return Response.json({ text: 'Ampliar gráfico' });
    },
  });
  const user = await client(operator),
    controller = await client(admin);
  await controller.request('state:change', {
    patch: { view: 'consumo', lines: ['line1'], end: 2, note: 'Mensaje interno' },
  });
  const api = await (await fetch(url + '/api/v1/dashboard')).json();
  assert.equal(api.data.rows.length, 3);
  assert.equal(api.data.rows[0].line2, undefined);
  assert.equal(api.simulated, false);
  assert.ok(!JSON.stringify(api).includes('Mensaje interno'));
  for (const path of [
    '/api/openapi.json',
    '/api/v1/papers',
    '/api/v1/evidence',
    '/api/v1/sensors',
    '/api/access',
  ]) {
    const response = await fetch(url + path);
    assert.equal(response.status, 200);
    assert.ok(!(await response.text()).includes(key));
  }
  assert.equal((await fetch(url + '/api/v1/dashboard', { method: 'POST' })).status, 404);
  const voice = (token) =>
    fetch(url + '/api/dot/voice', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'audio/wav' },
      body: 'sample',
    });
  assert.equal((await voice('invalid')).status, 403);
  const token = user.init.voice;
  assert.equal((await (await voice(token)).json()).text, 'Ampliar gráfico');
  await user.request('session:join', { role: 'display' });
  assert.equal((await voice(token)).status, 403);
});
test('indicadores personalizados solo aparecen con sus dos series visibles', () => {
  const indicator = { label: 'Brecha', left: 'line2', right: 'line1', formula: 'gap' };
  const state = { ...initialState, indicator };
  assert.equal(validPatch(state), true);
  const data = evidence(state, catalog);
  assert.equal(data.calculated.values.at(-1).value, 168);
  assert.equal(data.series[0].changePercent, 35.15);
  assert.equal(evidence({ ...state, lines: ['line2'] }, catalog).calculated, undefined);
  assert.equal(validPatch({ indicator: { ...indicator, formula: 'script' } }), false);
  assert.equal(validPatch({ indicator: { ...indicator, right: 'line2' } }), false);
  assert.equal(validPatch({ indicator: { ...indicator, code: 'malformed' } }), false);
});

test('proponer una pauta con OpenAI no la guarda ni envía mensajes personales', async (t) => {
  let payload;
  const { client } = await start(t, {
    key,
    model: 'mock',
    fetcher: async (_, request) => {
      payload = JSON.parse(request.body);
      return Response.json({
        output: [
          {
            content: [
              { type: 'output_text', text: JSON.stringify({ answer: 'Comprueba el volumen con el turno.' }) },
            ],
          },
        ],
      });
    },
  });
  const user = await client(operator);
  const response = await user.request('decision:distill', {
    ...decision,
    state: { ...initialState, note: 'privado' },
  });
  assert.equal(response.guidance, 'Comprueba el volumen con el turno.');
  assert.equal(user.private.decisions.length, 0);
  assert.equal(payload.store, false);
  assert.ok(!payload.input.includes(operator.name) && !payload.input.includes('privado'));
  assert.equal((await user.request('profile:admin-code')).ok, false);
  assert.equal((await (await client(admin)).request('profile:admin-code')).ok, false);
});

test('otra IA puede recorrer la serie exacta de la simulación seleccionada', async (t) => {
  const { client, url } = await start(t);
  const controller = await client(admin);
  await controller.request('state:change', {
    patch: { view: 'forecast', horizon: 3, history: 6, scenario: 'now' },
  });
  const board = await (await fetch(url + '/api/v1/dashboard')).json();
  const points = await (await fetch(url + board.seriesUrl)).json();
  assert.equal(points.simulated, true);
  assert.equal(points.history[0].hour, -6);
  assert.equal(points.history[0].previous, undefined);
  const prior = points.history.filter((p) => p.hour > -4);
  assert.equal(prior.length, 24);
  assert.equal(prior.at(-1).previous, 84.6);
  const mae = prior.reduce((sum, p) => sum + Math.abs(p.previous - p.value), 0) / prior.length;
  assert.equal(+mae.toFixed(1), board.data.model.backtestMAE);
  const stable = await (await fetch(url + '/api/v1/series/S07')).json();
  assert.ok(stable.history.every((p) => !('previous' in p)));
  assert.equal(points.forecast.at(-1).hour, 3);
  assert.equal(points.forecast[10].selected, 82);
  assert.equal(points.forecast[10].time, '00:30');
  assert.equal((await fetch(url + '/api/v1/series/S01?scenario=later')).status, 400);
  assert.equal((await fetch(url + '/api/v1/series/S99')).status, 404);
  assert.equal((await fetch(url + '/api/v1/series/S31?history=44')).status, 400);
});

test('rechaza meses no disponibles y solicitudes negadas, sin aplicar un cambio del modelo', async () => {
  const config = {
    key,
    fetcher: () => {
      throw new Error('No debería invocar OpenAI');
    },
  };
  for (const text of ['Consumo de vapor de septiembre', 'No muestres la línea 2', 'Muestra S999']) {
    const reply = await askDot(config, operator, { state: initialState, text });
    assert.equal(reply.patch, undefined);
    assert.equal(reply.reason, undefined);
  }
});

test('contrato OpenAPI válido para las nueve vistas y todas las operaciones de lectura', async (t) => {
  const { url, client } = await start(t);
  const controller = await client(admin);
  const contract = await (await fetch(url + '/api/openapi.json')).json();
  const ajv = new Ajv2020({ strict: true, validateFormats: false });
  ajv.addKeyword('components');
  const validators = new Map();
  async function read(path, expected = 200, params = '') {
    const operation = contract.paths[path].get;
    const endpoint = path.replace('{sensor}', expected === 404 ? 'S99' : 'S31');
    const response = await fetch(url + endpoint + params, {
      headers: expected === 403 ? {} : { authorization: 'Bearer lector' },
    });
    assert.equal(response.status, expected);
    const body = await response.json();
    const ref = operation.responses[expected].content['application/json'].schema;
    if (!validators.has(ref.$ref))
      validators.set(ref.$ref, ajv.compile({ ...ref, components: contract.components }));
    const validate = validators.get(ref.$ref);
    assert.ok(validate(body), path + ' ' + ajv.errorsText(validate.errors));
    return body;
  }
  assert.equal(contract.openapi, '3.1.0');
  for (const [path, verbs] of Object.entries(contract.paths)) {
    assert.deepEqual(Object.keys(verbs), ['get']);
    await read(path);
  }
  await read('/api/v1/series/{sensor}', 400, '?history=2');
  await read('/api/v1/series/{sensor}', 404);
  const route = '/api/v1/decisions';
  await read(route, 403);
  await read(route, 400, '?current=ayer');
  const state = { ...initialState, note: 'Mensaje privado', heading: 'Sesión privada' };
  await controller.request('decision:add', { ...decision, state, audience: 'all' });
  await controller.request('decision:review', { id: controller.private.decisions[0].id, status: 'approved' });
  for (const view of Object.keys(titles)) {
    assert.ok((await controller.request('state:change', { patch: { ...state, view } })).ok);
    const board = await read('/api/v1/dashboard');
    assert.equal(board.live, false);
    assert.equal(board.selection.view, view);
    assert.equal(
      board.sourceType,
      board.simulated ? 'simulation' : view === 'potencial' ? 'estimate' : 'observation',
    );
    const relevant = await read(route, 200, '?current=true');
    assert.equal(relevant.decisions.length, view === 'consumo' ? 1 : 0);
    assert.doesNotMatch(JSON.stringify({ board, relevant }), /Mensaje privado|Sesión privada|Coordinación/);
  }
  assert.equal((await read(route)).decisions.length, 1);
});

test('el servidor no degrada silenciosamente una configuración TLS incompleta', () => {
  for (const config of [{ cert: 'ruta.pem' }, { tlsKey: 'ruta.key' }]) {
    assert.throws(() => createLigniaServer({ port: 0, config }), /LIGNIA_TLS_CERT/);
  }
});

test('preguntar por otro mes conserva el panel incluso si el modelo propone cambiarlo', async () => {
  const question = '¿Cuánto registró Línea 1 en marzo?';
  const response = await answer(question);
  assert.equal(response.patch, undefined);
  assert.match(response.text, /939 kg\/m³/);
  assert.deepEqual((await answer('Muestra Línea 1 en marzo')).patch, {
    view: 'consumo',
    start: 2,
    end: 2,
    lines: ['line1'],
  });
  assert.equal((await answer('¿Qué impacto tuvo la producción?')).patch, undefined);
  assert.match((await answer('¿Cuál es la brecha en junio?')).text, /168 kg\/m³/);
  assert.match((await answer('¿Cuál es el consumo ponderado de la planta?')).text, /974 kg\/m³/);
  assert.match(
    (await answer('¿Cuál es el promedio ponderado de abril a junio?')).text,
    /faltan los volúmenes/,
  );
  assert.ok(!(await answer('Muestra el consumo de 2025')).patch);
  const config = {
    key,
    fetcher: async (_url, options) => {
      const input = JSON.parse(JSON.parse(options.body).input);
      assert.ok(input.readOnly);
      assert.deepEqual(input.context.requested.facts.rows, [
        { month: '2026-03', label: 'Marzo', line1: 939 },
      ]);
      return Response.json({
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({
                  answer: 'En marzo se registraron 939 kg/m³.',
                  action: 'view',
                  patch: { view: 'consumo', start: 2, end: 2 },
                }),
              },
            ],
          },
        ],
      });
    },
  };
  const reply = await askDot(config, operator, { text: question, state: initialState });
  assert.equal(reply.engine, 'OpenAI');
  assert.equal(reply.patch, undefined);
});

test('los 17 trabajos se pueden consultar por autor en Dot sin salir de la vista', async () => {
  for (const paper of catalog.papers) {
    const named = await answer('¿Qué dice el estudio de ' + paper.author.split(' · ')[0] + '?');
    assert.equal(named.source, paper.id, paper.title);
    assert.equal(named.text, paper.finding);
    assert.equal(named.patch, undefined);
  }
});

test('Dot distingue umbrales estrictos, notación chilena, plazos y cambios de vista', async () => {
  for (const [phrase, op, value] of [
    ['supera 1.125', 'gt', 1125],
    ['es >= 1.125', 'gte', 1125],
    ['es menor que 945,7', 'lt', 945.7],
    ['es ≤950', 'lte', 950],
  ]) {
    const draft = (await answer('Avísame si la línea 2 ' + phrase)).draft;
    assert.deepEqual([draft.metric, draft.op, draft.threshold], ['line2', op, value]);
  }
  const now = Date.now();
  assert.ok((await answer('Recuérdame en cinco minutos')).draft.due >= now + 300000);
  assert.ok((await answer('Recuérdame en media hora')).draft.due >= now + 1800000);
  const change = (await answer('Avísame cuando se muestre la vista de formación TPM')).draft;
  assert.equal(change.view, 'formacion');
  assert.equal(change.metric, 'view');
  const store = openStore(':memory:');
  try {
    for (const op of ['gt', 'gte', 'lt', 'lte']) store.rule('yo', { ...rule, threshold: 1125, op, text: op });
    assert.deepEqual(
      store
        .evaluate(initialState)
        .map((m) => m.item.body)
        .sort(),
      ['gte', 'lte'],
    );
    assert.deepEqual(
      store.evaluate({ ...initialState, end: 4 }).map((m) => m.item.body),
      ['lt'],
    );
  } finally {
    store.close();
  }
});

test('una pauta reutilizable exige comprobar la condición original, aprobación, señal y rol', async (t) => {
  const { client, url } = await start(t);
  const user = await client(operator),
    controller = await client(admin),
    other = await client(operator);
  const trigger = { metric: 'line2', op: 'gt', threshold: 1080 };
  const state = {
    ...initialState,
    end: 4,
    heading: 'Nombre privado',
    note: 'Texto interno',
    indicator: { label: 'Cálculo privado', left: 'line2', right: 'line1', formula: 'gap' },
  };
  const submit = (p) => user.request('decision:add', { ...decision, state, trigger, ...p });
  assert.equal((await submit({ trigger: { ...trigger, threshold: 1090 } })).ok, false);
  assert.equal((await submit({ trigger: { ...trigger, op: 'neq' } })).ok, false);
  assert.equal((await submit({ state: { ...state, lines: ['line1'] } })).ok, false);
  assert.ok((await submit({})).ok);
  const id = user.private.decisions[0].id;
  const lookup = async (patch) =>
    (await other.request('dot:ask', { text: '¿Qué debo revisar?', state: { ...initialState, ...patch } }))
      .reply.precedent;
  assert.equal(await lookup({}), undefined);
  await controller.request('decision:review', { id, status: 'approved' });
  const match = await lookup({});
  assert.deepEqual(other.private.decisions[0].trigger, trigger);
  assert.equal(match.id, id);
  assert.doesNotMatch(
    JSON.stringify(other.private.decisions[0]),
    /Nombre privado|Texto interno|Cálculo privado/,
  );
  assert.equal(await lookup({ end: 3 }), undefined);
  assert.equal(await lookup({ lines: ['line1'] }), undefined);
  assert.equal(related(other.private.decisions[0], initialState, 'manager', catalog), false);
  await controller.request('decision:review', { id, status: 'rejected' });
  assert.equal(await lookup({}), undefined);
  await submit({ audience: 'all' });
  await controller.request('decision:review', { id: user.private.decisions[0].id, status: 'approved' });
  await controller.request('state:change', { patch: { view: 'consumo' } });
  const response = await fetch(url + '/api/v1/decisions?current=true', {
    headers: { authorization: 'Bearer lector' },
  });
  assert.deepEqual((await response.json()).decisions[0].trigger, trigger);
});

test('la vista de inicio es única, privada, sincronizada y no cambia el panel de planta', async (t) => {
  const { client, server } = await start(t);
  const first = await client(operator),
    other = await client(operator),
    controller = await client(admin);
  const partner = await client({ ...operator, pair: (await first.request('profile:pair')).code });
  const create = (name) => first.request('view:save', { name, state: { ...initialState, heading: name } });
  await create('Uno');
  const id = first.private.views[0].id;
  assert.ok(!(await other.request('view:home', { id })).ok);
  assert.ok(!(await controller.request('view:home', { id })).ok);
  assert.ok((await first.request('view:home', { id })).ok);
  await create('Uno');
  assert.ok(first.private.views[0].home);
  await create('Dos');
  const id2 = first.private.views[0].id;
  assert.ok((await first.request('view:home', { id: id2 })).ok);
  await partner.request('session:join', { ...operator, device: partner.init.device });
  assert.deepEqual(
    partner.private.views.filter((v) => v.home).map((v) => v.id),
    [id2],
  );
  await first.request('view:home', { id: id2 });
  assert.equal(
    first.private.views.some((v) => v.home),
    false,
  );
  assert.equal(other.private.views.length, 0);
  assert.equal(server.getSnapshot().state.heading, '');
});

test('Dot prepara análisis automáticos en el servidor con la fuente y la recomendación de cada rol', async (t) => {
  const draft = (await answer('Envíame un análisis si la Línea 2 supera 1.100 kg/m³')).draft;
  assert.equal(draft.action, 'brief');
  assert.equal(draft.op, 'gt');
  const timed = (await answer('Prepara un resumen en 15 minutos')).draft;
  assert.equal(timed.action, 'brief');
  assert.equal(timed.metric, 'timer');
  const { client } = await start(t);
  const author = await client(operator),
    manager = await client({ role: 'manager', name: 'Comité', pin: 'gestión' }),
    controller = await client(admin);
  const expert = {
    signal: 'Humedad inicial disponible',
    alternative: 'Distinta mezcla de recetas',
    verification: 'Registro local del volumen',
    ignored: 'descartar',
  };
  await author.request('decision:add', { ...decision, expert });
  const entry = author.private.decisions[0];
  assert.equal(entry.expert.signal, expert.signal);
  assert.equal(entry.expert.ignored, undefined);
  await controller.request('decision:review', { id: entry.id, status: 'approved' });
  await controller.request('state:change', { patch: { view: 'consumo', end: 4 } });
  for (const person of [author, manager]) {
    assert.ok((await person.request('rule:add', { ...draft, role: 'admin' })).ok);
    assert.equal(person.private.inbox.length, 0);
  }
  const device = author.init.device;
  author.disconnect();
  await controller.request('state:change', { patch: { end: 5 } });
  const returned = await client({ ...operator, device });
  const report = returned.private.inbox[0].brief;
  assert.equal(report.decisionId, entry.id);
  assert.match(report.observation, /1.125 kg/);
  assert.match(report.source, /tabla 3.27/i);
  const executive = manager.private.inbox[0].brief;
  assert.equal(executive.decisionId, undefined);
  assert.match(executive.observation, /974 kg/);
  assert.notEqual(executive.advice, report.advice);
  assert.ok(!JSON.stringify(manager.private).includes(expert.signal));
});

test('la pauta externa y el chat excluyen los detalles de la entrevista a un experto', async (t) => {
  const { client, url } = await start(t);
  const author = await client(operator),
    controller = await client(admin);
  const expert = {
    signal: 'Lectura de referencia local',
    alternative: 'Alternativa confidencial',
    verification: 'Registro de contraste',
  };
  const note = { ...decision, expert, audience: 'all' };
  assert.equal(
    (await author.request('decision:add', { ...note, expert: { signal: 'x'.repeat(281) } })).ok,
    false,
  );
  const received = once(controller, 'personal:update', { signal: AbortSignal.timeout(2000) });
  assert.ok((await author.request('decision:add', note)).ok);
  await received;
  const id = author.private.decisions[0].id;
  assert.equal(controller.private.decisions[0].expert.alternative, expert.alternative);
  await controller.request('decision:review', { id, status: 'approved' });
  const result = await (
    await fetch(url + '/api/v1/decisions', { headers: { authorization: 'Bearer lector' } })
  ).json();
  assert.equal(result.decisions[0].guidance, note.guidance);
  const chat = await author.request('dot:ask', { text: '¿Qué debería revisar?', state: initialState });
  assert.deepEqual(chat.reply.precedent, { id, guidance: note.guidance });
  for (const entry of Object.values(expert)) assert.ok(!JSON.stringify({ result, chat }).includes(entry));
});
