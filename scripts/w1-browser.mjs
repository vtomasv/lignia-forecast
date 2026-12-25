// End-to-end checks on the compiled dashboard. The provider, alerts and DB
// are isolated. No saved profiles, plant endpoints or API keys are required.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { io } from 'socket.io-client';
import { once } from 'node:events';
import { createLigniaServer } from '../server/index.mjs';

const executablePath =
  process.env.CHROME_BIN ||
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find(existsSync);
let waiting;
const config = {
  key: 'local-fixture',
  model: 'fixture',
  fetcher: async (_, options) => {
    const { question } = JSON.parse(JSON.parse(options.body).input);
    if (question.includes('demora')) {
      const hold = Promise.withResolvers();
      waiting = hold;
      options.signal.addEventListener(
        'abort',
        () => hold.reject(new DOMException('Cancelada', 'AbortError')),
        { once: true },
      );
      await hold.promise;
    }
    if (question.includes('indisponible')) return new Response('', { status: 503 });
    const answer = question.includes('incorrecto')
      ? 'Se registraron 9.123 kg/m³.'
      : 'La lectura corresponde a tu consulta.';
    return Response.json({
      output: [
        { content: [{ type: 'output_text', text: JSON.stringify({ answer, action: 'read', patch: {} }) }] },
      ],
    });
  },
};
const server = createLigniaServer({ host: '127.0.0.1', port: 0, config });
const { port } = await server.start();
const base = 'http://127.0.0.1:' + port;
const admin = io(base, { transports: ['websocket'], reconnection: false });
const errors = [];
const click = (p, name) => p.getByRole('button', { name, exact: true }).first().click();
const button = (p, name) => p.getByRole('button', { name, exact: true }).first();
const answer = (p) => p.locator('.bubble:not(.mine)').last();
const send = async (p, text) => {
  await p.getByLabel('Mensaje para Dot').fill(text);
  await click(p, 'Enviar a Dot');
};
async function ask(p, text) {
  const n = await p.locator('.bubble:not(.mine)').count();
  await send(p, text);
  await p.locator('.bubble:not(.mine)').nth(n).waitFor();
  return answer(p).innerText();
}
const wait = async (condition, message) => {
  for (let i = 0; i < 100; i++) {
    if (condition()) return;
    await new Promise((r) => setTimeout(r, 40));
  }
  assert.fail(message);
};
const receipts = () => server.getSnapshot().activity.filter((a) => a.type === 'acknowledgement');
let browser;
const shot = async (page, name) => {
  if (!process.env.LIGNIA_W1_SHOTS) return;
  mkdirSync('output/playwright', { recursive: true });
  await page.screenshot({ path: 'output/playwright/w1-' + name + '.png', animations: 'disabled' });
};
async function open(path, width = 1512, height = 930) {
  const page = await browser.newPage({
    viewport: { width, height },
    locale: 'es-CL',
    reducedMotion: 'reduce',
    isMobile: width < 600,
  });
  page.setDefaultTimeout(6500);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === base ? route.continue() : route.abort(),
  );
  await page.goto(base + path);
  await page.locator('.shell').waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page;
}
try {
  if (!admin.connected) await once(admin, 'connect');
  const request = (event, data) => admin.timeout(2000).emitWithAck(event, data);
  assert.ok((await request('session:join', { role: 'admin', name: 'Prueba W1' })).ok);
  browser = await chromium.launch({ executablePath, headless: true });
  const wall = await open('/?role=display', 1366, 768);
  const p = await open('/?preview=consumo');
  await button(p, 'Consultar consumo en junio').waitFor();
  assert.match(await ask(p, '¿Cuánto consumió la línea en junio?'), /línea 1.*línea 2/i);
  assert.equal(await p.locator('.turn-options button').count(), 3);
  await shot(p, 'consulta');
  await click(answer(p), 'Línea 1');
  await p.locator('.bubble:not(.mine)').filter({ hasText: '957 kg/m³' }).waitFor();
  const result = answer(p);
  assert.equal(await p.locator('.monthly-metrics button.metric').count(), 3);
  assert.match(await result.innerText(), /Plywood.*Línea 1.*Junio/i);
  await click(result, 'Respuesta poco útil');
  await result.getByLabel('Motivo opcional').selectOption('clarity');
  await click(result, 'Respuesta útil');
  await result.locator('[aria-label="Respuesta útil"][aria-pressed="true"]').waitFor();
  await click(result, 'Abrir en mi panel');
  await p.waitForURL(/from=2026-06/);
  await p.waitForFunction(() => document.querySelectorAll('.monthly-metrics button.metric').length === 1);
  assert.match(await p.locator('h1').innerText(), /957/);
  await p.goBack();
  await p.waitForFunction(() => document.querySelectorAll('.monthly-metrics button.metric').length === 3);
  await p.goForward();
  await p.waitForFunction(() => document.querySelectorAll('.monthly-metrics button.metric').length === 1);
  await p.reload();
  await p.locator('.bubble:not(.mine)').nth(1).waitFor();
  assert.equal(await p.locator('.bubble').count(), 4);
  assert.equal(await result.locator('[aria-label="Respuesta útil"]').getAttribute('aria-pressed'), 'true');
  assert.match(await ask(p, '¿Cuánto consumió la línea en junio?'), /957 kg/);
  await p.goBack();
  await p.waitForFunction(() => document.querySelectorAll('.monthly-metrics button.metric').length === 3);
  assert.match(await ask(p, 'Muéstrame L3 de mayo a junio'), /solo hay líneas/);
  assert.match(await ask(p, 'La 2'), /1\.090.*1\.125/);
  assert.match(await ask(p, 'Muéstralo como tabla'), /1\.090/);
  await p.locator('.table-scroll').first().waitFor();
  assert.equal(await p.locator('.table-scroll tbody tr').count(), 2);
  await click(p, 'Ordenar por Línea 2');
  await click(p, 'Ordenar por Línea 2');
  assert.equal(await p.locator('.table-scroll tbody tr th').first().innerText(), 'Junio');
  await click(p, 'Ordenar por Mes');
  assert.equal(await p.locator('.table-scroll tbody tr th').first().innerText(), 'Mayo');
  assert.equal(server.getSnapshot().version, 1);
  assert.equal(await wall.locator('.dot-dialog,.private-queue,.rating').count(), 0);
  await shot(p, 'seleccion');
  await p.reload();
  await p.locator('.table-scroll').first().waitFor();
  assert.equal(await p.locator('.table-scroll tbody tr').count(), 2);
  assert.equal(await p.locator('.monthly-metrics button.metric').count(), 1);
  assert.equal(await p.locator('.bubble').count(), 12);
  console.log(
    '✓ Aclaración, respuesta escrita, valoración corregida, enlace privado, atrás, adelante, recarga y muro.',
  );

  for (const [i, question] of [
    '¿Cuánto fue el consumo de vapor de la línea 2 en junio? con demora',
    'Muestra la línea 1 de abril a junio con demora',
  ].entries()) {
    waiting = undefined;
    await send(p, question);
    await wait(() => waiting, 'No se inició la consulta diferida');
    await p.getByRole('timer').waitFor();
    await click(p, 'Forecast');
    await p.locator('.forecast-viz svg').first().waitFor();
    waiting.resolve();
    await p.locator('.bubble').filter({ hasText: 'Vista anterior' }).nth(i).waitFor();
    assert.doesNotMatch(await answer(p).innerText(), /1\.125|1\.074|957 kg/);
    assert.match(await p.locator('h1').innerText(), /S31/);
    await shot(p, 'anterior');
    await click(answer(p), 'Volver al origen');
    await p.locator('.table-scroll').first().waitFor();
  }
  waiting = undefined;
  await send(p, 'Muestra la línea 1 de abril a junio con demora');
  await wait(() => waiting, 'No se inició la consulta cancelable');
  await click(p, 'Cancelar consulta');
  await p.getByText('Consulta cancelada.', { exact: false }).waitFor();
  assert.equal(await p.locator('.table-scroll tbody tr').count(), 2);
  assert.match(
    await ask(p, '¿Cuánto fue el consumo de la línea 2 en junio? servicio indisponible'),
    /no está disponible/,
  );
  const fallback = await ask(p, '¿Cuánto fue el consumo de la línea 2 en junio? dato incorrecto');
  assert.match(fallback, /1\.125 kg/);
  assert.doesNotMatch(fallback, /9\.123/);
  assert.match(fallback, /verificar/);
  await click(p, 'Opciones de Dot');
  await click(p, 'Borrar conversación');
  await p.reload();
  await p.locator('.dot-dialog').waitFor();
  assert.equal(await p.locator('.bubble').count(), 0);
  await p.goto(base + '/?preview=consumo&lines=line3&start=3&end=5&table=true');
  await p.locator('.link-warning').waitFor();
  await p.locator('.table-scroll').first().waitFor();
  assert.equal(await p.locator('.table-scroll tbody tr').count(), 2);
  assert.doesNotMatch(await p.locator('.table-scroll').first().innerText(), /Abril/);
  await click(p, 'Ver todas las series de Plywood');
  await p.locator('.timeline svg').first().waitFor();
  assert.equal(await p.locator('.link-warning').count(), 0);
  console.log('✓ Lectura y edición tardías, cancelación, caídas, número falso, borrado y enlace inválido.');

  const mobile = await open('/?preview=consumo', 390, 844);
  await click(mobile, 'Dot');
  assert.match(await ask(mobile, 'Muéstrame la línea 1 o la 2'), /comparar/i);
  await shot(mobile, 'movil');
  await click(answer(mobile), 'Comparar ambas');
  await mobile.locator('.changed').first().waitFor();
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await mobile.locator('.changed').first().click();
  assert.equal(await mobile.locator('.monthly-metrics button.metric').count(), 2);
  const desk = await open('/');
  assert.ok((await request('alert:simulate', { sensor: 'S31' })).ok);
  await desk.locator('.toast.alert').waitFor();
  await click(desk.locator('.toast.alert'), 'Ver pronóstico');
  await desk.locator('.toast.alert').waitFor({ state: 'hidden' });
  assert.equal(receipts().length, 0);
  assert.equal(await button(mobile, 'Revisar alerta').count(), 0);
  assert.equal(await wall.locator('.private-queue,.review-actions').count(), 0);
  await click(desk, 'Abrir mis avisos');
  await click(desk, 'Revisar alerta');
  await shot(desk, 'confirmacion');
  await click(desk, 'Cancelar');
  await desk.getByRole('dialog', { name: 'Confirmar revisión' }).waitFor({ state: 'hidden' });
  assert.equal(receipts().length, 0);
  await click(desk, 'Revisar alerta');
  assert.ok((await request('state:change', { patch: { horizon: 3 } })).ok);
  await desk.getByText('La pantalla cambió.', { exact: false }).waitFor();
  assert.ok(await button(desk, 'Confirmar revisión').isDisabled());
  await click(desk, 'Cancelar');
  await click(desk, 'Revisar alerta');
  await click(desk, 'Confirmar revisión');
  await desk.locator('.receipt-list .entry').waitFor();
  assert.equal(receipts().length, 1);
  await shot(desk, 'recibo');
  await desk.reload();
  await click(desk, 'Abrir mis avisos');
  await desk.locator('.receipt-list .entry').waitFor();
  assert.equal(receipts().length, 1);
  const operator = await open('/?join=1', 390, 844);
  await operator.getByPlaceholder('Tu nombre').fill('Operación W1');
  await operator.locator('.options button').filter({ hasText: 'Operario' }).click();
  await click(operator, 'Entrar como operario');
  await operator.locator('dialog').waitFor({ state: 'hidden' });
  await click(operator, 'Volver al panel');
  await click(operator, 'Avisos');
  await click(operator, 'Turno');
  assert.equal(await operator.locator('.receipt-list').count(), 0);
  await click(operator, 'Revisar alerta');
  await operator.getByRole('dialog', { name: 'Confirmar revisión' }).waitFor();
  await shot(operator, 'confirmacion-movil');
  await click(operator, 'Confirmar revisión');
  await operator.locator('.receipt-list .entry').waitFor();
  assert.equal(receipts().length, 2);
  const operatorReceipt = await operator.locator('.receipt-list small').innerText();
  assert.notEqual(operatorReceipt, await desk.locator('.receipt-list small').innerText());
  assert.equal(await wall.locator('.receipt-list,.private-queue,.review-actions,.bubble').count(), 0);
  assert.equal(await operator.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  console.log(
    '✓ En 390 px las opciones caben. Abrir, cancelar y cambiar revisión dejan cero acuses. Cada perfil autorizado conserva un único recibo privado.',
  );
} finally {
  waiting?.resolve();
  admin.disconnect();
  await browser?.close();
  await server.stop();
}
