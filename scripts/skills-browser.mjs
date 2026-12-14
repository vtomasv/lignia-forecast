// Real browser and an isolated in-memory registry. No plant, credentials or model.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createLigniaServer } from '../server/index.mjs';
const executablePath =
  process.env.CHROME_BIN ||
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find(existsSync);
const demo = createLigniaServer({
  host: '127.0.0.1',
  port: 0,
  staticDir: process.env.LIGNIA_TEST_DIST,
  config: { key: '', skillDemo: true },
});
const browser = await chromium.launch({ executablePath, headless: true });
const errors = [],
  pages = [],
  messages = [];
const screenshots = process.env.SKILLS_CAPTURE === '1';
if (screenshots) mkdirSync('tmp', { recursive: true });
async function shot(page, name) {
  if (!screenshots) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'tmp/' + name + '.png' });
}
const button = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click();
const hidden = (el) => el.waitFor({ state: 'hidden' });
const mark = (page) => page.locator('[data-skill]');
const skill = (page) => page.locator('.sk-body');
const active = async (page, n = 2) => {
  await hidden(skill(page));
  await mark(page).waitFor();
  await page.waitForFunction(
    (count) => document.querySelectorAll('[data-skill] [data-month]').length === count,
    n,
  );
  assert.equal(await page.locator('[data-month]').count(), n);
};
const why = async (page, action, reason) => {
  await page.getByLabel('Motivo para el registro').fill(reason);
  await click(page, action);
  await hidden(page.getByLabel('Motivo para el registro'));
};
const noClip = async (page) => {
  const dims = await page.evaluate(() => {
    const d = document.querySelector('dialog') || document.documentElement;
    return [d.scrollWidth, d.clientWidth];
  });
  assert.ok(dims[0] <= dims[1] + 1, 'Desborde de ' + dims.join('/'));
};
try {
  const { port } = await demo.start();
  const base = 'http://127.0.0.1:' + port;
  async function open(query, width = 1440, height = 960) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: width < 620,
      isMobile: width < 620,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    pages.push(page);
    page.setDefaultTimeout(6000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('websocket', (w) =>
      w.on('framesent', ({ payload }) => {
        if (typeof payload === 'string' && payload.includes('"dot:ask"')) messages.push(payload);
      }),
    );
    await page.goto(base + '/?' + query);
    await page.locator('.shell').waitFor();
    await page.evaluate(() => document.fonts.ready);
    await noClip(page);
    return page;
  }
  const op = await open('view=consumo&skills=operator');
  const wall = await open('role=display', 1280, 810);
  const admin = await open('skills=review');
  const peer = await open('view=consumo&skills=operator', 390, 844);
  const mgr = await open('view=consumo&skills=manager', 1280, 820);
  const before = demo.getSnapshot();
  assert.equal(await wall.locator('.skill-launch,.skill-dot,.skill-caption,[data-skill]').count(), 0);
  const forecast = () => op.locator('.timeline .outlook').evaluate((el) => el.innerHTML);
  const original = await forecast();
  assert.match(await op.locator('.sk-example').innerText(), /1\.125/);
  await shot(op, '01-editor');
  const check = op.getByLabel('Probar sin el último mes');
  await check.check();
  assert.match(await op.locator('.sk-example').innerText(), /1\.090/);
  assert.doesNotMatch(await op.locator('.sk-example').innerText(), /1\.125/);
  await check.uncheck();
  await op.getByLabel('Referencia personal en kg/m³').fill('1125');
  assert.equal(await op.locator('.sk-preview .sk-tag').innerText(), 'Sin efecto');
  await op.getByLabel('Referencia personal en kg/m³').fill('1100');
  await op.getByLabel('Cómo se dibuja el gráfico').selectOption('last');
  assert.equal(await op.locator('.sk-mini circle[fill="none"]').count(), 1);
  await op.getByLabel('Cómo se dibuja el gráfico').selectOption('pair');
  await click(op, 'Guardar y activar');
  await active(op);
  assert.equal(await forecast(), original);
  assert.deepEqual(await op.locator('[data-month]').evaluateAll((els) => els.map((e) => e.dataset.month)), [
    'Mayo',
    'Junio',
  ]);
  await click(op, 'Cerrar mensaje');
  await shot(op, '02-lectura');
  await click(op, 'Mi lectura');
  await op.locator('.bubble').filter({ hasText: 'Skill local' }).waitFor();
  assert.equal(messages.length, 0);
  await op.locator('.composer textarea').fill('Mostrar solo Línea 2');
  await op.locator('.composer textarea').press('Enter');
  await op.locator('.bubble .changed').waitFor();
  assert.equal(messages.length, 1);
  assert.doesNotMatch(messages[0], /Mi lectura|\+35 kg|referencia personal/);
  await click(op, 'Gráfico de barras');
  await op.locator('.timeline g[data-line] rect').first().waitFor();
  await active(op);
  await click(op, 'Ver tabla');
  await hidden(mark(op));
  await click(op, 'Gráfico de líneas');
  await active(op);
  await click(op, 'Mis skills');
  await click(op, 'Proponer al equipo');
  assert.equal(await admin.locator('.sk-item').count(), 0);
  await why(op, 'Proponer al equipo', 'Contrastar el último cambio mensual antes de entregar el turno.');
  await admin.locator('.sk-item').waitFor();
  await click(admin, 'Revisar publicación');
  await admin
    .getByLabel('Motivo para el registro')
    .fill('Validé ambos meses, la unidad, el origen y la audiencia de operación.');
  await noClip(admin);
  await shot(admin, '03-revision');
  await click(admin, 'Aprobar y publicar');
  await button(admin, 'Retirar versión').waitFor();
  await button(peer, 'Equipo · 1').waitFor();
  assert.equal(await mgr.getByRole('button', { name: 'Equipo · 0' }).count(), 1);
  await hidden(mark(peer));
  await click(peer, 'Equipo · 1');
  await click(peer, 'Activar v1');
  await active(peer);
  await noClip(peer);
  await click(peer, 'Cerrar mensaje');
  await peer.locator('.main-chart').scrollIntoViewIfNeeded();
  await peer.locator('.main-chart').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(peer, '04-movil');
  await click(peer, 'Dot');
  await peer.locator('.skill-dot').waitFor();
  await shot(peer, '05-dot-movil');
  await click(peer, 'Mi lectura');
  await peer.locator('.bubble').filter({ hasText: 'Skill local' }).waitFor();
  await click(peer, 'Volver al panel');
  await click(op, 'Nueva versión');
  await op.getByLabel('Cómo se dibuja el gráfico').selectOption('last');
  await click(op, 'Guardar y activar');
  await active(op, 1);
  await active(peer, 2);
  await click(admin, 'Retirar versión');
  await why(admin, 'Retirar versión', 'Se retira la primera edición del ejercicio.');
  await hidden(mark(peer));
  await active(op, 1);
  await click(admin, 'Gobierno');
  await shot(admin, '06-gobierno');
  await click(admin, 'Restringir a solo Dot · Operario');
  await why(admin, 'Restringir a solo Dot', 'Ensayo por rol sin marcas personales.');
  await hidden(mark(op));
  await click(op, 'Mis skills');
  assert.equal(await button(op, 'Activar v2').isDisabled(), true);
  await click(op, 'Crear');
  await op.getByLabel('Cómo se dibuja el gráfico').selectOption('off');
  await op.getByLabel('Nombre de la skill').fill('Mi resumen');
  await click(op, 'Guardar y activar');
  await hidden(skill(op));
  await op.locator('.skill-dot').filter({ hasText: 'Mi resumen' }).waitFor();
  await hidden(mark(op));
  await click(admin, 'Habilitar marcas · Operario');
  await why(admin, 'Habilitar marcas', 'Fin de prueba por rol.');
  await hidden(mark(op));
  await click(op, 'Mis skills');
  await click(op, 'Activar v2');
  await active(op, 1);
  await click(admin, 'Pausar todas las skills');
  await why(admin, 'Pausar todas las skills', 'Ensayo de recuperación de la vista base.');
  await hidden(mark(op));
  await click(admin, 'Habilitar skills');
  await why(admin, 'Habilitar skills', 'Fin de la prueba de continuidad.');
  await click(admin, 'Registro');
  await admin.locator('.sk-log').getByText('Habilitó las skills').waitFor();
  await shot(admin, '07-registro');
  await hidden(mark(op));
  await click(op, 'Mis skills');
  await click(op, 'Activar v2');
  await active(op, 1);
  assert.deepEqual(demo.getSnapshot(), before);
  const member = demo.getSnapshot().clients.find((c) => c.role === 'operator' && c.name === 'Operación demo');
  assert.ok(member);
  demo.io.sockets.sockets.get(member.id).disconnect(true);
  await hidden(mark(op));
  await op.reload();
  await op.locator('.sk-body').waitFor();
  await click(op, 'Cerrar ventana');
  await active(op, 1);
  await noClip(op);
  assert.equal(await wall.locator('.skill-launch,.skill-dot,.skill-caption,[data-skill]').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'OK · 5 sesiones, previsualización, Dot local e historial, líneas, barras y tabla, publicación, alta móvil, aislamiento por rol, permiso y versión, retiro, pausa y reactivación.',
  );
} catch (e) {
  if (screenshots) for (const [i, p] of pages.entries()) if (!p.isClosed()) await shot(p, 'error-' + i);
  throw e;
} finally {
  await browser.close();
  await demo.stop();
}
