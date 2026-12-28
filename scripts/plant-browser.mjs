// Real Chromium, isolated SQLite and private browser contexts. The API double
// only supplies a transcript, so view changes still cross Socket.IO and the server.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { createLigniaServer } from '../server/index.mjs';
const executablePath =
  process.env.CHROME_BIN ||
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find(existsSync);
const config = {
  key: 'test',
  adminPin: '617022',
  fetcher: async (url) => {
    if (url.endsWith('/transcriptions'))
      return Response.json({ text: 'Amplía solo la línea 2 de abril a junio' });
    return Response.json({ error: { code: 'offline' } }, { status: 503 });
  },
};
const server = createLigniaServer({
  host: '127.0.0.1',
  port: 0,
  config,
  staticDir: process.env.LIGNIA_TEST_DIST,
});
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const errors = [];
try {
  const { port } = await server.start();
  const base = 'http://127.0.0.1:' + port;
  config.publicUrl = base;
  async function windowFor(path, width = 1280, height = 800) {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: width < 600,
      hasTouch: width < 600,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text());
    });
    await page.goto(path);
    await page.waitForSelector('.shell');
    await page.evaluate(() => document.fonts.ready);
    return page;
  }
  async function scan(page, selector) {
    const image = page.locator(selector);
    await image.waitFor();
    const { data, width, height } = PNG.sync.read(await image.screenshot());
    const code = jsQR(new Uint8ClampedArray(data), width, height);
    assert.ok(code?.data, 'El QR no se pudo leer');
    return code.data;
  }
  const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
  const assertText = (page, text) => page.getByText(text, { exact: true }).first().waitFor();
  async function profile(page, role, name) {
    await page.locator('dialog').waitFor();
    await page.getByPlaceholder('Tu nombre').fill(name);
    await page.locator('.options button').filter({ hasText: role }).click();
    if (role === 'Administrador') await page.locator('[type=password]').fill(config.adminPin);
    await click(page, 'Entrar como ' + role.toLowerCase());
    await page.locator('dialog').waitFor({ state: 'hidden' });
  }
  const wall = await windowFor(base + '/?role=display', 1366, 768);
  const qr = await scan(wall, '.wall-qr img');
  assert.equal(qr, base + '/?join=1');
  const admin = await windowFor(qr, 390, 844);
  await profile(admin, 'Administrador', 'Directora');
  // The first canvas is the reference S31 forecast. Exercise it from the
  // controller before moving to the historical CMPC study.
  assert.equal(server.getSnapshot().state.view, 'forecast');
  await assertText(wall, 'Si seguimos así, S31 cruza el límite a la 01:50.');
  await wall.locator('.forecast-band').waitFor();
  await admin.locator('.mobile-preview .mini-preview').waitFor();
  await click(admin, 'Volver al panel');
  await admin.locator('.forecast-viz svg').tap();
  await admin.locator('.probe-inline').waitFor();
  assert.ok(
    await admin.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect();
      return (
        rect('.probe-inline').top > rect('.forecast-viz').bottom &&
        rect('.chart-footnote .link').bottom <= rect('.bottom-nav').top
      );
    }),
    'La ficha táctil deja la curva y la acción de Dot visibles',
  );
  await click(admin, 'Quitar selección');
  await click(admin, 'Escenarios');
  await wall.locator('[data-scenario="now"] .chosen-line').waitFor();
  await admin.getByRole('button', { name: /Esperar a la 01:00/ }).click();
  await wall.locator('[data-scenario="later"] .chosen-line').waitFor();
  await assertText(wall, 'Esperar hasta la 01:00 deja 1,3 puntos de margen.');
  await click(admin, 'Pronóstico');
  await click(admin, 'Sensores vecinos');
  await wall.locator('.neighbors').waitFor();
  assert.equal(await wall.locator('.neighbors .sparkline').count(), 3);
  await click(admin, 'Sensores vecinos');
  await click(admin, 'Consumo de vapor');
  await wall.locator('.outlook').waitFor();
  await click(admin, 'Dot');
  assert.equal(server.getSnapshot().state.view, 'consumo');
  console.log('✓ Pronóstico y tres trayectorias de S31, vecinos y proyección de Plywood en el muro.');
  const operator = await windowFor(qr, 375, 812);
  await profile(operator, 'Operario', 'Turno');
  await assertText(operator, 'Prioridad del turno');
  await operator.locator('.scope.following').waitFor();
  const preview = operator.locator('.mobile-preview');
  await preview.filter({ hasText: 'Escenario ilustrativo' }).waitFor();
  assert.match(await preview.innerText(), /Julio · 1\.173/);
  assert.equal(Number(await preview.locator('.current-point').getAttribute('cx')), 251);
  const desk = await windowFor(qr);
  await profile(desk, 'Subgerente', 'Gestión');
  await assertText(desk, 'Resumen ejecutivo');
  assert.equal(await scan(desk, '.pocket img'), qr);
  await click(desk, 'Personalizar');
  await desk.getByLabel('Añadir indicador calculado').check();
  await click(desk, 'Aplicar cambios');
  await assertText(desk, '168 kg/m³');
  assert.equal(await wall.locator('.calculated').count(), 0);
  console.log('✓ QR decodificado en planta y escritorio. Tres perfiles en sesiones independientes.');
  await click(operator, 'Mostrar solo Línea 2');
  await operator.locator('.changed').first().click();
  await operator.waitForFunction(
    () => document.querySelectorAll('.monthly-metrics button.metric').length === 1,
  );
  assert.equal(await wall.locator('.monthly-metrics button.metric').count(), 3);
  assert.equal(await wall.locator('.monthly-metrics .projected').count(), 1);
  await assertText(wall, 'Julio · Escenario');
  assert.match(await wall.locator('.projected').innerText(), /1\.173/);
  await click(operator, 'Personalizar');
  await operator.getByPlaceholder('Nombre opcional, p. ej. Revisión semanal').fill('Foco de turno');
  await click(operator, 'Guardar y aplicar');
  await operator.locator('dialog').waitFor({ state: 'hidden' });
  await click(operator, 'Personalizar');
  await assertText(operator, 'Foco de turno');
  await click(operator, 'Usar al inicio Foco de turno');
  await operator.getByRole('button', { name: 'Quitar de inicio Foco de turno' }).waitFor();
  await click(operator, 'Cerrar ventana');
  const secondPage = await operator.context().newPage();
  await secondPage.goto(base);
  await secondPage.locator('.monthly-metrics button.metric').first().waitFor();
  assert.equal(await secondPage.locator('.monthly-metrics button.metric').count(), 1);
  await secondPage.close();
  console.log('✓ Un filtro y una vista guardada del operario no alteran el muro.');
  const follower = await operator.context().newPage();
  await follower.goto(qr);
  await profile(follower, 'Operario', 'Turno');
  await click(follower, 'Volver al panel');
  assert.equal(await follower.locator('.monthly-metrics button.metric').count(), 3);
  await click(admin, 'Hablar con Dot');
  await admin.waitForTimeout(650);
  await click(admin, 'Detener y transcribir');
  await admin.waitForFunction(() => document.querySelector('.composer textarea').value.includes('abril'));
  await click(admin, 'Enviar a Dot');
  await wall.waitForSelector('.zoomed');
  await wall.waitForFunction(() => document.querySelectorAll('.timeline .month-tick').length === 3);
  assert.deepEqual(server.getSnapshot().state.lines, ['line2']);
  assert.equal(server.getSnapshot().state.start, 3);
  assert.equal(await desk.locator('.monthly-metrics button.metric').count(), 3);
  await admin.locator('.changed').first().click();
  await click(admin, 'Salir del zoom');
  await wall.waitForSelector('.monthly-metrics button.metric');
  await click(admin, 'Ver tabla');
  await wall.locator('tbody tr').first().waitFor();
  assert.equal(await wall.locator('tbody tr').count(), 3);
  await follower.locator('tbody tr').first().waitFor();
  assert.equal(await follower.locator('tbody tr').count(), 3);
  assert.equal(await operator.locator('tbody tr').count(), 0);
  await follower.close();
  console.log('✓ Vista personal de inicio, seguimiento tras escanear y separación al explorar.');
  await click(admin, 'Mostrar QR');
  await click(admin, 'Esta vista');
  await admin.waitForFunction(() => document.querySelector('#share-url').value.includes('from=2026-04'));
  await admin.waitForTimeout(220);
  const snapshot = await scan(admin, '.qr-stage img');
  assert.ok(snapshot.includes('lines=line2'));
  assert.ok(snapshot.includes('to=2026-06') && snapshot.includes('v=1'));
  await click(admin, 'Cerrar ventana');
  const linkUser = await windowFor(snapshot, 390, 844);
  await profile(linkUser, 'Operario', 'Otra visita');
  await click(linkUser, 'Volver al panel');
  assert.equal(await linkUser.locator('tbody tr').count(), 3);
  assert.equal(await linkUser.locator('.monthly-metrics button.metric').count(), 1);
  await linkUser.context().close();
  console.log(
    '✓ Micrófono sintético, dictado editable, zoom, rango mensual y tabla reflejados en el muro. QR de la selección legible.',
  );
  await click(operator, 'Control de planta');
  await click(operator, 'Solicitar control de planta');
  await admin.locator('dialog').waitFor();
  const participant = admin.locator('.item').filter({ hasText: 'Turno' });
  await participant.getByText('Dar control', { exact: true }).click();
  await operator.locator('.connection').filter({ hasText: 'Control activo' }).waitFor();
  await click(operator, 'Trampas');
  await wall.locator('.bars').waitFor();
  await participant.getByText('Retirar', { exact: true }).click();
  await operator.locator('.connection').filter({ hasText: 'Vista personal' }).waitFor();
  await click(admin, 'Cerrar ventana');
  await click(operator, 'Consumo de vapor');
  assert.equal(server.getSnapshot().state.view, 'trampas');
  console.log('✓ Delegación limitada y revocación de control.');
  await click(operator, 'Avisos');
  await operator.locator('dialog').getByRole('button', { name: 'Crear aviso' }).click();
  await operator.getByLabel('Qué debe vigilar Dot').selectOption('line2');
  await operator.getByLabel('Umbral').fill('1100');
  await operator.getByLabel('Acción de Dot').selectOption('task');
  await operator.getByLabel('Mensaje o actividad').fill('Revisar receta y volumen');
  await click(operator, 'Activar aviso');
  await assertText(operator, 'Sin mensajes');
  await click(admin, 'Consumo de vapor');
  await assertText(operator, 'Revisar receta y volumen');
  await click(operator, 'Completar');
  await operator
    .locator('dialog')
    .getByText(/Tarea completada/)
    .waitFor();
  assert.equal(await desk.locator('.top-nav i').count(), 0);
  await click(operator, 'Cerrar ventana');
  console.log('✓ Regla condicionada al cambio del muro con tarea privada que se puede completar.');
  await click(operator, 'Bitácora');
  await operator.locator('dialog').getByRole('button', { name: 'Registrar decisión' }).click();
  await operator.getByLabel('Decisión tomada').fill('Solicitar desglose del turno');
  await operator.getByLabel('Resultado observado').fill('Falta la humedad inicial');
  await operator.getByText('Registrar el criterio del experto').click();
  await operator
    .getByLabel('Señal que cambió la interpretación')
    .fill('Recetas distintas en meses consecutivos');
  await operator.getByLabel('Explicación alternativa').fill('Cambió el volumen producido');
  await operator.getByLabel('Pauta para el próximo turno').fill('Confirmar humedad por receta');
  await operator.getByLabel('Reutilizar en otros meses', { exact: false }).check();
  await operator.getByRole('combobox', { name: 'Condición' }).selectOption('gt');
  await operator.getByLabel('Umbral').fill('1125');
  assert.ok(await operator.getByRole('button', { name: 'Guardar para revisión' }).isDisabled());
  await operator.getByLabel('Umbral').fill('1080');
  await click(operator, 'Guardar para revisión');
  await assertText(operator, 'Pendiente de revisión');
  await click(operator, 'Cerrar ventana');
  await click(admin, 'Bitácora');
  await admin.getByText('Criterio del experto', { exact: true }).click();
  await assertText(admin, 'Recetas distintas en meses consecutivos');
  await click(admin, 'Aprobar pauta');
  await assertText(admin, 'Aprobada');
  await click(admin, 'Cerrar ventana');
  await click(operator, 'Dot');
  await operator
    .locator('.brief')
    .getByText(/Confirmar humedad por receta/)
    .waitFor();
  assert.equal(await desk.getByText('Confirmar humedad por receta').count(), 0);
  await click(operator, 'Volver al panel');
  for (const [month, match] of [
    [3, false],
    [4, true],
  ]) {
    await operator.locator('.period').click();
    await operator.getByRole('combobox', { name: 'Hasta' }).selectOption(String(month));
    await click(operator, 'Aplicar período');
    await operator.locator('dialog').waitFor({ state: 'hidden' });
    await click(operator, 'Dot');
    const current = operator.locator('.brief').getByText(/Confirmar humedad por receta/);
    if (match) await current.waitFor();
    else assert.equal(await current.count(), 0);
    await click(operator, 'Volver al panel');
  }
  await click(operator, 'Avisos');
  await assertText(operator, 'Revisar receta y volumen');
  await operator.locator('dialog').getByRole('button', { name: 'Crear aviso' }).click();
  await operator.getByLabel('Qué debe vigilar Dot').selectOption('line2');
  await operator.getByLabel('Acción de Dot').selectOption('brief');
  await operator.getByLabel('Mensaje o actividad').fill('Resumen para la reunión');
  await click(operator, 'Activar aviso');
  await operator
    .locator('dialog .reference')
    .getByText(/Confirmar humedad por receta/)
    .waitFor();
  await operator
    .locator('dialog .reference')
    .getByText(/Tabla 3.27/)
    .waitFor();
  await click(operator, 'Cerrar ventana');
  await click(desk, 'Fuentes');
  await desk.getByRole('searchbox').fill('Pacífico');
  await desk.getByText(/tabla 2 proyecta/i).waitFor();
  await click(desk, 'Cerrar ventana');
  console.log('✓ Aprendizaje revisado por administración y recuperado por Dot según rol y contexto.');
  for (const page of [operator, wall, admin, desk]) {
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      'Desborde horizontal',
    );
  }
  assert.deepEqual(errors, []);
  console.log('✓ Sin errores de JavaScript ni desbordes en los cuatro dispositivos.');
} finally {
  await browser.close();
  await server.stop();
}
