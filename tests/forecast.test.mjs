import test from 'node:test';
import assert from 'node:assert/strict';
import { current, forecastQuantile, prediction, series, hourLabel } from '../src/data.ts';
import { initialState, evidence, steamOutlook, validPatch, measure } from '../src/plant.ts';
import { catalog } from '../server/catalog.mjs';
import { askDot } from '../server/dot.mjs';
import { command } from '../server/requests.mjs';

const steam = { ...initialState, view: 'consumo' };
const user = { role: 'operator', name: 'Turno' };
test('el canvas original parte en S31, con el presente y el cruce alineados a las curvas', () => {
  const s = initialState;
  assert.equal(s.view, 'forecast');
  assert.equal(s.sensor, 'S31');
  assert.equal(s.history, 12);
  assert.equal(s.horizon, 6);
  assert.equal(s.showTrackRecord, true);
  const point = evidence(s, catalog);
  assert.equal(point.simulation, true);
  assert.equal(point.now.value, 80.9);
  assert.equal(point.model.backtestMAE, 3.7);
  for (const h of [6, 12, 24]) {
    const data = series(s.sensor, h);
    assert.equal(data.length, h * 6 + 1);
    assert.equal(data.at(-1).value, current(s.sensor));
    assert.equal(data.at(-1).hour, 0);
    assert.equal(hourLabel(data[1].hour), hourLabel(-h + 1 / 6));
  }
  for (const [h, q, k] of [
    [7 / 6, 0.9, 'p10'],
    [11 / 6, 0.5, 'p50'],
    [17 / 6, 0.1, 'p90'],
  ]) {
    assert.equal(forecastQuantile('S31', h, q), 85);
    assert.equal(hourLabel(h), point.forecast.crossing[k]);
  }
  assert.equal(prediction('S31', 0.5, 'now'), 82);
  assert.equal(prediction('S31', 1.25, 'later'), 83.7);
  for (let i = 0; i <= 144; i++) {
    const h = i / 12;
    assert.ok(forecastQuantile('S31', h, 0.1) <= prediction('S31', h) + 1e-9);
    assert.ok(forecastQuantile('S31', h, 0.9) >= prediction('S31', h) - 1e-9);
    assert.ok(prediction('S31', h, 'now') <= 82 + 1e-9);
    assert.ok(prediction('S31', h, 'later') <= 83.7 + 1e-9);
  }
});

test('el escenario de julio se calcula aparte, sin contaminar filas, alertas ni acumulados', () => {
  const d = evidence(steam, catalog);
  assert.equal(d.simulation, false);
  assert.equal(d.rows.length, 6);
  assert.equal(d.rows.at(-1).label, 'Junio');
  assert.equal(d.totals.weightedKgPerM3, 974);
  assert.equal(measure(steam, catalog, 'line2'), 1125);
  const o = d.projection;
  assert.equal(o.series, 'line2');
  assert.equal(o.targetMonth, 'Julio');
  assert.equal(o.kind, 'illustrative');
  assert.deepEqual([o.low, o.central, o.high, o.median], [1141, 1173, 1253, 48]);
  assert.deepEqual(o.backtest, { month: 'Junio', estimate: 1146.5, actual: 1125, absoluteError: 21.5 });
  assert.equal(steamOutlook({ ...steam, lines: ['line1', 'line2'] }, catalog).central, 965);
  assert.ok(!validPatch({ showProjection: 'true' }));
  for (const patch of [
    { showProjection: false },
    { chartType: 'bar' },
    { table: true },
    { start: 4 },
    { view: 'trampas' },
    { view: 'forecast' },
  ]) {
    assert.ok(!('projection' in evidence({ ...steam, ...patch }, catalog)));
  }
});
test('los límites de la vista definen la muestra y la prueba reserva el último mes', () => {
  const subset = { ...steam, start: 3, lines: ['line2'] };
  const d = evidence(subset, catalog);
  assert.deepEqual([d.projection.low, d.projection.central, d.projection.high], [1141, 1150.5, 1160]);
  assert.equal(d.projection.backtest, null);
  assert.equal(steamOutlook({ ...subset, start: 4 }, catalog), null);
  assert.equal(d.rows[0].line1, undefined);
  const short = { ...steam, start: 1, end: 4 };
  const check = steamOutlook(short, catalog);
  assert.equal(check.targetMonth, 'Junio');
  const clone = structuredClone(catalog),
    rows = clone.datasets.find((v) => v.id === 'consumo').rows;
  rows[0].line2 = 9999;
  rows[5].line2 = 0;
  assert.deepEqual(steamOutlook(short, clone), check);
  rows[4].line2 = 1200;
  const changed = steamOutlook(short, clone);
  assert.equal(changed.backtest.estimate, check.backtest.estimate);
  assert.notEqual(changed.central, check.central);
});

test('Dot consulta puntos sin mover la pantalla y separa las solicitudes de medición y proyección', async () => {
  const ask = (text, state = steam) => askDot({}, user, { state, text });
  const point = await ask('Explica el punto de S31 a las 01:50 en proyección', initialState);
  assert.match(point.text, /85,0/);
  assert.match(point.text, /80 %/);
  assert.equal(point.patch, undefined);
  const historical = await ask('Explica el punto de S31 a las 20:00 en historia', initialState);
  assert.match(historical.text, /historial simulado/);
  assert.match(historical.text, /80,1/);
  const current = await ask('Explica el punto de S31 a las 00:00 en proyección', initialState);
  assert.match(current.text, /84,6/);
  assert.match(current.text, /3,7/);
  assert.match(current.text, /última lectura/);
  const hidden = await ask('Explica el punto de S31 a las 22:00 en historia', {
    ...initialState,
    showTrackRecord: false,
  });
  assert.doesNotMatch(hidden.text, /20:00/);
  assert.equal(historical.patch, undefined);
  const july = await ask('¿Cuál es la proyección de julio de consumo de vapor?');
  assert.match(july.text, /1\.173/);
  assert.match(july.text, /escenario/i);
  assert.equal(july.patch, undefined);
  assert.equal((await ask('Oculta la proyección')).patch.showProjection, false);
  assert.equal((await ask('Proyecta el consumo de vapor de julio', initialState)).patch.showProjection, true);
  assert.match(
    (await ask('Explica la proyección del mes siguiente', { ...steam, start: 5 })).text,
    /tres meses/,
  );
  for (const q of ['¿Cuál fue el consumo de julio?', 'Muéstrame agosto', 'Proyecta septiembre de 2026']) {
    assert.equal(command(q, steam, 'manager').blocked, true);
    assert.equal((await ask(q)).patch, undefined);
  }
});

test('controles de voz aceptan historia y horizonte juntos, comparación previa y tasas por sector', async () => {
  const ask = (text, state = initialState) => askDot({}, user, { text, state });
  const clock = await ask('Muestra S31 con las últimas seis horas y un horizonte de tres horas');
  assert.equal(clock.patch.history, 6);
  assert.equal(clock.patch.horizon, 3);
  assert.equal(clock.patch.view, 'forecast');
  const previous = await ask('Oculta el pronóstico anterior');
  assert.equal(previous.patch.showTrackRecord, false);
  assert.match(previous.text, /3,7/);
  const estimate = await ask('¿Cuál fue el error del modelo?', steam);
  assert.equal(estimate.patch, undefined);
  assert.match(estimate.text, /21,5/);
  const rates = await ask('Muestra las trampas en proporción por sector');
  assert.equal(rates.patch.showRates, true);
  const data = evidence({ ...initialState, ...rates.patch }, catalog);
  assert.equal(data.rows.find((r) => r.label === 'Costado izquierdo AK2').deficientPercent, 50);
  assert.equal(data.rows.find((r) => r.label === 'Drenaje secador AK1').registered, 2);
  const water = await ask('Meta de agua en 72,5');
  assert.equal(water.patch.waterTarget, 72.5);
  assert.match(water.text, /72,5/);
  const neighbors = await ask('Agregar sensores vecinos', { ...initialState, zoom: true });
  assert.equal(neighbors.patch.showNeighbors, true);
  assert.equal(neighbors.patch.zoom, false);
  const why = await ask('¿Por qué sube S31?');
  assert.match(why.text, /14:20/);
  assert.equal(why.patch, undefined);
});
