import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExplicitIntent, buildResponse } from '../src/ai/intents.mjs';

const context = { sensor: 'S31', view: 'forecast', scenario: 'baseline' };
test('Spanish canvas requests preserve the intended action and valid sensor', () => {
  assert.deepEqual(parseExplicitIntent('Agrega los sensores vecinos del S31'), { intent: 'neighbors', sensor: 'S31' });
  assert.deepEqual(parseExplicitIntent('Oculta los vecinos'), { intent: 'hide_neighbors', sensor: undefined });
  assert.deepEqual(parseExplicitIntent('Muestra S07'), { intent: 'forecast', sensor: 'S07' });
  assert.equal(parseExplicitIntent('Muestra S49').sensor, undefined);
  assert.equal(parseExplicitIntent('Muéstrame los 48 sensores').intent, 'pulse');
  assert.equal(parseExplicitIntent('Ver sensores').intent, 'pulse');
  assert.equal(parseExplicitIntent('No agregues vecinos').intent, 'hide_neighbors');
});
test('intervention comparison, immediate, delayed and baseline stay distinct', () => {
  assert.equal(parseExplicitIntent('Compara intervenir ahora vs a la 01:00').intent, 'scenarios');
  assert.equal(parseExplicitIntent('Intervenir ahora').intent, 'now');
  assert.equal(parseExplicitIntent('Intervenir a la 01:00').intent, 'later');
  assert.equal(parseExplicitIntent('¿Y si esperamos una hora?').intent, 'later');
  assert.equal(parseExplicitIntent('Seguir así sin intervenir').intent, 'baseline');
  assert.equal(buildResponse(parseExplicitIntent('Ver escenarios'), context).patch.scenario, 'now');
});
test('model explanations do not invent plant causes', () => {
  const result = buildResponse({ intent: 'explain' }, context);
  assert.match(result.text, /no prueban una causa física/);
  assert.equal(result.patch, undefined);
  const record = buildResponse(parseExplicitIntent('¿Cuánto se equivocó el modelo?'), context);
  assert.equal(record.patch.showTrackRecord, true);
  assert.match(record.text, /3,7/);
  assert.doesNotMatch(result.text, /recalcula cada/);
});
test('stable sensors do not inherit intervention values or error from S31', () => {
  const stable = { ...context, sensor: 'S07' };
  for (const intent of ['scenarios', 'now', 'later', 'baseline']) {
    const response = buildResponse({ intent }, stable);
    assert.equal(response.patch, undefined);
    assert.match(response.text, /S07 se mantiene estable/);
    assert.doesNotMatch(response.text, /82,0|83,7|01:50/);
  }
  const record = buildResponse({ intent: 'record' }, stable);
  assert.match(record.text, /0,4/);
  assert.doesNotMatch(record.text, /3,7/);
});
test('water targets clamp to supported demo bounds and time filters remain bounded', () => {
  assert.equal(parseExplicitIntent('Meta de agua en 72,5').waterTarget, 72.5);
  assert.equal(parseExplicitIntent('Meta de agua 99').waterTarget, 82);
  assert.equal(parseExplicitIntent('Meta de agua 60').waterTarget, 70);
  assert.equal(parseExplicitIntent('Próximas 12 h').horizon, 12);
  assert.equal(parseExplicitIntent('Últimas 24 h').history, 24);
});
test('unknown requests produce no patch; generated code is never evaluated', () => {
  const unknown = buildResponse(parseExplicitIntent('Borra los archivos del equipo; fetch(secret)'), context);
  assert.equal(unknown.intent, 'unknown');
  assert.equal(unknown.patch, undefined);
  assert.equal(parseExplicitIntent('Cambia todo a una tortuga naranja'), null);
});
test('permission and alert requests never mutate shared data by themselves', () => {
  assert.equal(buildResponse(parseExplicitIntent('¿Quién puede ver mis cambios?'), context).patch, undefined);
  const alert = buildResponse(parseExplicitIntent('Simula que llega una alerta a mi celular'), context);
  assert.equal(alert.intent, 'alert');
  assert.equal(alert.patch, undefined);
});
