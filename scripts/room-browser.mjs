// Compiled dashboard, separate Chrome context and SQLite in memory. No real model traffic.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createLigniaServer } from '../server/index.mjs';
const executablePath =
  process.env.CHROME_BIN ||
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find(existsSync);
let browser,
  apiCalls = 0,
  lastPage;
const config = {
  key: 'fixture',
  model: 'fixture',
  fetcher: async () => {
    apiCalls++;
    return new Response('', { status: 503 });
  },
};
const server = createLigniaServer({ host: '127.0.0.1', port: 0, staticDir: process.env.LIGNIA_TEST_DIST, config });
const { port } = await server.start();
const base = 'http://127.0.0.1:' + port;
const errors = [],
  external = [];
const folder = 'output/playwright/canvas';
mkdirSync(folder, { recursive: true });
const button = (p, name) => p.getByRole('button', { name, exact: true }).first();
const action = (p, name) => button(p, name).click();
const field = (p, name, value) => p.getByRole('combobox', { name, exact: true }).selectOption(value);
const exercise = (p, k) => field(p, 'Ensayar', k);
const role = (p, k) => field(p, 'Perfil de demostración', k);
const mode = (p, k) => field(p, 'Oferta A2UI', k);
const wait = (p, rx) => p.getByText(rx).first().waitFor({ state: 'visible' });
const panel = (p) => p.locator('.workarea');
const chart = (p) => p.locator('.workarea .cv-chart svg').first();
async function shot(p, name) {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: folder + '/' + name + '.png', fullPage: true, animations: 'disabled' });
}
async function fits(p) {
  const dims = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(dims[0] <= dims[1], 'Desborde ' + dims.join(' / '));
}
async function page(path, width = 1440, height = 900) {
  const p = await browser.newPage({ viewport: { width, height }, locale: 'es-CL', reducedMotion: 'reduce' });
  p.setDefaultTimeout(6500);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 180));
  });
  p.on('request', (r) => {
    if (r.url().startsWith('http') && !r.url().startsWith(base + '/')) external.push(new URL(r.url()).origin);
  });
  await p.goto(base + path);
  return p;
}
try {
  browser = await chromium.launch({ executablePath, headless: true });
  const wall = await page('/?role=display');
  const snap = server.getSnapshot();
  const p = await page('/canvas');
  lastPage = p;
  await chart(p).waitFor();
  await fits(p);
  assert.match(await panel(p).innerText(), /1\.125/);
  await wait(p, /Supera tu referencia en 25/);
  await shot(p, 'plywood');
  await p.getByLabel('Referencia personal').fill('1050');
  await wait(p, /Supera tu referencia en 75/);
  await exercise(p, 'clarify');
  await action(p, 'Línea 2');
  await wait(p, /Línea 2 registró 1\.125|Línea 2: 1\.125/i);
  await button(p, 'Abrir en mi panel').waitFor();
  await button(p, 'Me sirvió').last().click();
  await wait(p, 'Guardado');
  await button(p, 'No me sirvió').last().click();
  await field(p, 'Motivo de la evaluación', 'clarity');
  await role(p, 'manager');
  await wait(p, 'Hola, Luis.');
  assert.equal(await p.locator('.messages .utterance').count(), 0);
  await role(p, 'display');
  await p.locator('.stage.wall .cv-chart svg').first().waitFor();
  assert.equal(await p.locator('.talk,.rail,.cv-receipt,.cv-skill,.cv-meta').count(), 0);
  assert.doesNotMatch(await panel(p).innerText(), /referencia|Abrir S31|Ver pronóstico/i);
  await role(p, 'operator');
  await wait(p, /Supera tu referencia en 75/);
  await button(p, 'Abrir en mi panel').waitFor();
  console.log('✓ Espacios privados, regreso al hilo, preferencia y evaluación corregida.');
  await action(p, 'Abrir en mi panel');
  await wait(p, /Junio 2026/i);
  assert.equal(await p.locator('.numbers tbody tr').count(), 1);
  assert.doesNotMatch(await panel(p).innerText(), /Línea 1/);
  await action(p, 'Ver semestre');
  await chart(p).waitFor();
  await mode(p, 'base');
  await wait(p, /Solo se muestran/);
  assert.equal(await chart(p).count(), 0);
  assert.equal(await p.locator('.numbers tbody tr').count(), 6);
  await mode(p, 'previous');
  await wait(p, /extensión anterior es incompatible/);
  assert.equal(await chart(p).count(), 0);
  await mode(p, 'none');
  await wait(p, /Texto verificado/i);
  assert.equal(await p.locator('.numbers,.surface').count(), 0);
  await mode(p, 'full');
  await chart(p).waitFor();
  await action(p, 'Repetir lectura');
  await wait(p, /Acierto privado/);
  await action(p, 'Inspector');
  await wait(p, /Sin lectura adicional/);
  await action(p, 'Mensajes');
  await wait(p, /SteamTrend/);
  await action(p, 'Contexto');
  await wait(p, /America\/Santiago/);
  await action(p, 'Cerrar');
  console.log('✓ Tabla, texto, oferta anterior, datos de origen y mensajes A2UI reales en el inspector.');
  await exercise(p, 'late');
  await wait(p, /Descarté la respuesta anterior/);
  await wait(p, /Pronóstico del sensor/);
  await action(p, 'Volver al origen');
  await chart(p).waitFor();
  await exercise(p, 'bad');
  await wait(p, /La línea del enlace no existe/);
  await action(p, 'Cerrar aviso de enlace');
  await action(p, 'Ver pronóstico de S31');
  await wait(p, /Pronóstico del sensor/);
  await p.goBack();
  await chart(p).waitFor();
  await p.reload();
  await chart(p).waitFor();
  await button(p, 'Volver al origen').waitFor();
  console.log('✓ Respuesta tardía descartada, enlace rechazado, Atrás y recarga del hilo.');
  await role(p, 'viewer');
  await wait(p, /acceso de lectura/);
  await action(p, 'Forecast');
  await wait(p, /Pronóstico del sensor/);
  assert.equal(await button(p, 'Revisar alerta simulada').count(), 0);
  await role(p, 'operator');
  await chart(p).waitFor();
  await action(p, 'Forecast');
  await button(p, 'Revisar alerta simulada').waitFor();
  await exercise(p, 'expired');
  await action(p, 'Confirmar acuse');
  await wait(p, /propuesta venció/);
  assert.equal(await p.locator('.cv-receipt').count(), 0);
  await action(p, 'Revisar alerta simulada');
  await action(p, 'Cancelar');
  await wait(p, /Revisión cancelada/);
  await action(p, 'Revisar alerta simulada');
  await button(p, 'Confirmar acuse').waitFor();
  await shot(p, 'confirmacion');
  await action(p, 'Confirmar acuse');
  await wait(p, /Acuse registrado/);
  const id = await p.locator('.cv-receipt code').innerText();
  await action(p, 'Consultar comprobante');
  await wait(p, /Comprobante verificado/);
  await p.reload();
  assert.equal(await p.locator('.cv-receipt code').innerText(), id);
  await action(p, 'Nueva ocurrencia');
  await button(p, 'Revisar alerta simulada').waitFor();
  assert.equal(await p.locator('.cv-receipt').count(), 0);
  console.log('✓ Visita en lectura, vigencia, cancelación, confirmación, consulta y nueva ocurrencia.');
  await action(p, 'Plywood');
  await chart(p).waitFor();
  await exercise(p, 'grain');
  await wait(p, /mensuales.*turno/i);
  await exercise(p, 'missing');
  await wait(p, /solo hay/i);
  await exercise(p, 'down');
  await wait(p, /producto de prueba no respondió/);
  await action(p, 'Reintentar');
  await wait(p, /1\.074.*1\.125/);
  assert.equal(apiCalls, 0);
  await action(p, 'Usar OpenAI');
  await action(p, 'Activar en este perfil');
  await p.getByLabel('Preguntar a Dot').fill('¿Cuánto consumió la Línea 2 en junio?');
  await action(p, 'Enviar consulta');
  await wait(p, /OpenAI no está disponible/);
  assert.equal(apiCalls, 1);
  await action(p, 'Usar local');
  await action(p, 'Reiniciar mi ejemplo');
  await action(p, 'Reiniciar perfil');
  await wait(p, /Panel restablecido/);
  await wait(p, /Supera tu referencia en 25/);
  assert.equal(await p.locator('.messages .utterance').count(), 0);
  console.log(
    '✓ Aclaración, fuente mensual, error recuperable, proveedor simulado caído y reinicio privado.',
  );
  await action(p, 'Inferencia');
  await field(p, 'Tráfico observado en el ensayo', 'unique');
  await wait(p, /desaparece la reutilización/);
  await action(p, 'Costos');
  await wait(p, /33,80/);
  await p.getByLabel('Turnos que usan modelo').fill('0');
  await wait(p, /US\$0,00/);
  await action(p, 'Guía');
  await action(p, 'D6 Acciones');
  await wait(p, /comprobante recuperable/i);
  await action(p, 'Referencias');
  await p.getByLabel('Buscar fuente').fill('PagedAttention');
  await p.locator('.ref').first().waitFor();
  await action(p, 'Acta');
  await p.getByLabel('Responsable').first().fill('=1+1');
  const file = p.waitForEvent('download');
  await action(p, 'Descargar CSV');
  const data = readFileSync(await (await file).path(), 'utf8');
  assert.equal(data.split('\r\n').length, 8);
  assert.ok(data.includes("'=1+1"));
  await action(p, 'Canvas');
  await chart(p).waitFor();
  for (const [width, height] of [
    [1366, 768],
    [1280, 800],
    [1024, 768],
    [820, 1180],
    [390, 844],
    [360, 740],
    [320, 640],
  ]) {
    await p.setViewportSize({ width, height });
    await fits(p);
    if (width < 780) {
      await action(p, 'Dot');
      await wait(p, /Hola, Ana/);
      await action(p, 'Seguimiento');
      await wait(p, /Supera tu referencia en 25/);
      await action(p, 'Panel');
      await chart(p).waitFor();
      if (width === 390) await shot(p, 'mobile');
    }
    for (const tab of ['Guía', 'Inferencia', 'Costos', 'Referencias', 'Acta', 'Canvas']) {
      await action(p, tab);
      await fits(p);
    }
  }
  const invalid = await page('/canvas?view=forecast&sensor=S15', 390, 844);
  await wait(invalid, /Este Canvas admite Plywood/);
  await chart(invalid).waitFor();
  const end = server.getSnapshot();
  assert.equal(end.version, snap.version);
  assert.deepEqual(end.state, snap.state);
  assert.deepEqual(end.activity, snap.activity);
  assert.equal(await wall.locator('.talk,.cv-receipt,.cv-skill,.bubble,.room-entry').count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    '✓ Laboratorios, guía, referencias, acta CSV y tamaños de 320 a 1440 px. Cero cambios de planta y cero solicitudes externas.',
  );
} catch (error) {
  if (lastPage) {
    console.error((await lastPage.locator('.messages').allInnerTexts()).join('').slice(-560));
    console.error((await lastPage.locator('.workarea').allInnerTexts()).join('').slice(0, 360));
    await shot(lastPage, 'error');
  }
  console.error(errors);
  throw error;
} finally {
  await browser?.close();
  await server.stop();
}
