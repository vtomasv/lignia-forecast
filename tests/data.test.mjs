import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

// Exercise the actual browser data module through TypeScript's own transpiler.
const source = await readFile(new URL('../src/data.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source, {
  compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext},
});
const data = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('history and forecast meet at the displayed current reading', () => {
  for (const sensor of data.sensors) {
    assert.ok(Math.abs(data.reading(sensor, 0) - data.current(sensor)) < 1e-9, sensor);
    assert.ok(Math.abs(data.prediction(sensor, 0) - data.current(sensor)) < 1e-9, sensor);
  }
});

test('time labels carry rounded minutes and wrap around midnight', () => {
  assert.equal(data.hourLabel(1.999), '02:00');
  assert.equal(data.hourLabel(23.999), '00:00');
  assert.equal(data.hourLabel(-0.001), '00:00');
  assert.equal(data.hourLabel(-12), '12:00');
  assert.equal(data.hourLabel(11 / 6), '01:50');
});

test('S31 central forecast agrees with the conclusion and current margin', () => {
  assert.equal(data.current('S31'), 80.9);
  assert.ok(Math.abs(85 - data.current('S31') - 4.1) < 1e-9);
  assert.ok(Math.abs(data.prediction('S31', 11 / 6) - 85) < 1e-9);
  const card = data.cardData('S31');
  assert.equal(card.forecast.crossing.p50, '01:50');
  assert.equal(card.forecast.crossing.before0300, 19);
  assert.equal(card.forecast.crossing.scenarios, 20);
});

test('the two intervention curves agree with their stated peaks', () => {
  const hours = Array.from({length: 1201}, (_, i) => i / 200);
  const maxNow = Math.max(...hours.map(h => data.prediction('S31', h, 'now')));
  const maxLater = Math.max(...hours.map(h => data.prediction('S31', h, 'later')));
  assert.ok(Math.abs(maxNow - 82) < 0.02);
  assert.ok(Math.abs(maxLater - 83.7) < 0.02);
  assert.ok(maxNow < 85);
  assert.ok(maxLater < 85);
});

test('the uncertainty band matches the stated earliest and latest crossing', () => {
  assert.ok(Math.abs(data.forecastQuantile('S31', 7 / 6, .9) - 85) < 1e-9);
  assert.ok(Math.abs(data.forecastQuantile('S31', 17 / 6, .1) - 85) < 1e-9);
  for (let h = 0; h <= 12; h += 0.25) {
    const low = data.forecastQuantile('S31', h, .1);
    const middle = data.forecastQuantile('S31', h, .5);
    const high = data.forecastQuantile('S31', h, .9);
    assert.ok(low <= middle && middle <= high, `quantile order at ${h}`);
    assert.ok(Math.abs(middle - data.prediction('S31', h)) < 1e-9);
  }
});

test('the other 47 sensors stay below the limit and have no crossing alert', () => {
  for (const sensor of data.sensors.filter(s => s !== 'S31')) {
    for (let h = 0; h <= 12; h += 0.25) {
      assert.ok(data.prediction(sensor, h) < 85, `${sensor} at ${h}`);
    }
    const card = data.cardData(sensor);
    assert.equal(card.forecast.crossing, null);
    assert.notEqual(card.model.backtestMAE, 3.7, `${sensor} cannot reuse S31's backtest`);
  }
});
