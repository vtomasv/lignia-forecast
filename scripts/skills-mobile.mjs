// Exercise the actual app without skillDemo, an external database or a public port.
// CI uses a deterministic OpenAI double. Live mode accepts only the synthetic S31 test fixture.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { createLigniaServer } from '../server/index.mjs';
import { configuration } from '../server/config.mjs';

const executablePath =
  process.env.CHROME_BIN ||
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find(existsSync);
const capture = process.env.SKILLS_CAPTURE === '1';
if (capture) mkdirSync('tmp', { recursive: true });
const syntheticAudio = process.env.LIGNIA_LIVE_SKILL_AUDIO;
const live = !!syntheticAudio;
const transcript =
  'Para el sensor S31, si supera los 80 puntos destaca el último valor y dime el cambio horario.';
const calls = [];
const { key, model, transcription } = live
  ? configuration()
  : { key: 'test', model: 'fixture', transcription: 'fixture' };
assert.ok(key, 'Se requiere OpenAI para la prueba en vivo.');
const config = {
  key,
  model,
  transcription,
  adminPin: String(randomInt(100000, 1000000)),
  fetcher: async (url, request) => {
    if (url.endsWith('/transcriptions')) {
      calls.push('voice');
      assert.equal(request.body.get('language'), 'es');
      assert.ok(request.body.get('file').size > 0);
      if (live) return fetch(url, request);
      return Response.json({ text: transcript });
    }
    const body = JSON.parse(request.body);
    calls.push(body.text.format.name);
    assert.equal(body.text.format.name, 'dot_skill');
    assert.equal(body.store, false);
    const payload = JSON.parse(body.input);
    assert.deepEqual(Object.keys(payload).sort(), ['charts', 'focus', 'request']);
    if (live) return fetch(url, request);
    const steam = payload.request.includes('Línea 2');
    const draft = steam
      ? {
          source: 'consumo',
          name: 'Cambio de vapor',
          series: 'line2',
          when: 'above',
          threshold: 1100,
          dot: 'change',
          paint: 'pair',
        }
      : {
          source: 'forecast',
          name: 'Seguimiento de S31',
          series: 'S31',
          when: 'above',
          threshold: 80,
          dot: 'change',
          paint: 'last',
        };
    return Response.json({
      status: 'completed',
      output: [{ content: [{ type: 'output_text', text: JSON.stringify({ status: 'draft', draft }) }] }],
    });
  },
};
const server = createLigniaServer({
  port: 0,
  host: '127.0.0.1',
  config,
  staticDir: process.env.LIGNIA_TEST_DIST,
});
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const errors = [],
  pages = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => btn(page, name).click();
const hide = (el) => el.waitFor({ state: 'hidden' });
const close = async (page) => {
  await click(page, 'Cerrar ventana');
  await hide(page.locator('dialog'));
};
const version = () => server.getSnapshot().version;
const wallState = () => server.getSnapshot().state;
async function open(path, width = 390, height = 844, upload = false) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    isMobile: width < 600,
    hasTouch: width < 600,
    reducedMotion: 'reduce',
  });
  if (upload)
    await ctx.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }));
  const page = await ctx.newPage();
  pages.push(page);
  page.setDefaultTimeout(7000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text());
  });
  await page.goto(path);
  await page.locator('.shell').waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function shot(page, name) {
  const problems = await page.evaluate(() => {
    const els = [
      document.documentElement,
      ...document.querySelectorAll(
        'dialog,.sk-body,.dot-remote,.agent-rail,.dot-dialog,.composer,.skill-shortcuts,.pocket,.sk-grid,.skill-launch',
      ),
    ];
    return els
      .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2)
      .map((e) => e.className + ':' + e.scrollWidth + '/' + e.clientWidth);
  });
  assert.deepEqual(problems, [], name);
  if (capture) await page.screenshot({ path: 'tmp/' + name + '.png' });
}
async function scan(page, selector) {
  const { data, width, height } = PNG.sync.read(await page.locator(selector).screenshot());
  const code = jsQR(new Uint8ClampedArray(data), width, height);
  assert.ok(code?.data, 'QR ilegible en ' + selector);
  return code.data;
}
async function enter(page, role, name) {
  await page.getByPlaceholder('Tu nombre').fill(name);
  await page.locator('.options button').filter({ hasText: role }).click();
  if (role === 'Administrador') {
    await page.locator('[type=password]').fill('incorrecto');
    await click(page, 'Entrar como administrador');
    await page.getByText(/PIN incorrecto/).waitFor();
    await page.locator('[type=password]').fill(config.adminPin);
  }
  await click(page, 'Entrar como ' + role.toLowerCase());
  await hide(page.locator('dialog'));
  await page.locator('.dot-remote').waitFor();
}
async function why(page, label) {
  await page.getByLabel('Motivo para el registro').fill('Revisión de la señal para el turno.');
  await click(page, label);
  await hide(page.getByLabel('Motivo para el registro'));
}
async function choose(page, view) {
  await page.getByLabel('Vista desde el móvil').selectOption(view);
  await page.waitForFunction((v) => document.querySelector('.dot-remote select')?.value === v, view);
}
try {
  const { port } = await server.start();
  const base = (config.publicUrl = 'http://127.0.0.1:' + port);
  const access = await fetch(base + '/api/access').then((r) => r.json());
  assert.equal(access.skillDemo, undefined);
  assert.equal(access.localAdmin, false);
  const wall = await open(base + '/?role=display', 1366, 768);
  const desk = await open(base, 1440, 900);
  const qr = await scan(wall, '.wall-qr img');
  assert.equal(qr, base + '/?join=1');
  assert.equal(await scan(desk, '.pocket img'), qr);
  await shot(wall, 'planta-qr');
  await shot(desk, 'lignia-panel');
  await click(desk, 'Ampliar gráfico');
  assert.equal(await scan(desk, '.zoom-qr img'), qr);
  await click(desk, 'Salir del zoom');
  const admin = await open(qr, 390, 844);
  await shot(admin, 'perfil-qr');
  await enter(admin, 'Administrador', 'Coordinación');
  const op = await open(qr, 375, 812, live);
  await enter(op, 'Operario', 'Turno A');
  await shot(op, 'operario-movil');
  await shot(admin, 'administrador-movil');
  assert.equal(await wall.locator('.skill-launch,.dot-panel').count(), 0);
  console.log(
    '✓ QR integrado en pantalla, escritorio y zoom. El acceso remoto de administración exige un PIN válido.',
  );
  const original = version();
  await op.getByLabel('Sensor desde el móvil').selectOption('S30');
  assert.equal(wallState().sensor, 'S31');
  await click(op, 'Seguir la planta');
  await op.waitForFunction(
    () => document.querySelector('.dot-remote select[aria-label^="Sensor"]').value === 'S31',
  );
  await click(op, 'Crear skill con la voz');
  if (live) {
    await btn(op, 'Adjuntar audio').waitFor();
    await op.getByLabel('Adjuntar nota de voz').setInputFiles(syntheticAudio);
  } else {
    await btn(op, 'Detener y transcribir').waitFor();
    await op.waitForTimeout(650);
    await click(op, 'Detener y transcribir');
  }
  await op.waitForFunction(
    () => /sensor|31/i.test(document.querySelector('.composer textarea').value),
    undefined,
    { timeout: 32000 },
  );
  assert.deepEqual(calls, ['voice']);
  await shot(op, 'dictado-movil');
  await click(op, 'Enviar a Dot');
  await op.getByText('Borrador de OpenAI', { exact: true }).waitFor({ timeout: 26000 });
  assert.equal(await op.getByLabel('Señal y fuente').inputValue(), 'S31');
  assert.equal(await op.getByLabel('Referencia personal en puntos').inputValue(), '80');
  assert.equal(await op.locator('[data-skill]').count(), 0);
  await shot(op, 'borrador-movil');
  await op.getByLabel('Nombre de la skill').fill('Mi turno en S31');
  await op.getByLabel('Cómo se dibuja el gráfico').selectOption('pair');
  await shot(op, 'skill-editada');
  await click(op, 'Guardar y activar');
  await op.locator('[data-hour="-1"]').waitFor();
  assert.equal(await op.locator('[data-skill] [data-hour]').count(), 2);
  assert.equal(await wall.locator('[data-skill]').count(), 0);
  await shot(op, 'skill-activa');
  await click(op, 'Dot');
  await op
    .locator('.skill-dot')
    .getByText(/80,9 puntos/)
    .waitFor();
  await click(op, 'Mi lectura');
  await op
    .locator('.bubble')
    .filter({ hasText: /80,9 puntos/ })
    .waitFor();
  assert.deepEqual(calls, ['voice', 'dot_skill']);
  assert.equal(version(), original);
  console.log(
    '✓ Voz ' +
      (live ? 'sintética con OpenAI' : 'simulada') +
      ', transcripción editable, borrador, confirmación privada y dos marcas históricas. Mi lectura se resuelve en el navegador.',
  );
  await click(admin, 'Gobierno de skills');
  await admin.getByText('Sin propuestas pendientes').waitFor();
  await click(op, 'Mis skills');
  await click(op, 'Ver detalle');
  await op.getByText(/OpenAI y edición personal/).waitFor();
  await click(op, 'Proponer al equipo');
  await why(op, 'Proponer al equipo');
  await close(op);
  await click(admin, 'Revisar publicación');
  await admin.getByText(/OpenAI y edición personal/).waitFor();
  await shot(admin, 'revision-movil');
  await why(admin, 'Aprobar y publicar');
  await btn(admin, 'Retirar versión').waitFor();
  await close(admin);
  await click(desk, 'Mis skills');
  await click(desk, 'Equipo · 1');
  assert.equal(await desk.locator('[data-skill]').count(), 0);
  await click(desk, 'Activar v1');
  await desk.locator('[data-hour="-1"]').waitFor();
  await shot(desk, 'sensor-personalizado');
  assert.equal(version(), original);
  console.log(
    '✓ Revisión independiente desde el móvil. Publicar no activa la versión en otro perfil hasta que este la elige.',
  );
  await click(admin, 'Ampliar desde el móvil');
  await wall.locator('.shell.zoomed').waitFor();
  assert.equal(await scan(wall, '.wall-qr img'), qr);
  await choose(admin, 'consumo');
  await wall.locator('.timeline').waitFor();
  await admin.getByLabel('Serie de vapor desde el móvil').selectOption('line2');
  await wall.waitForFunction(() => document.querySelectorAll('.monthly-metrics button.metric').length === 1);
  assert.deepEqual(wallState().lines, ['line2']);
  const sharedVersion = version();
  assert.equal(wallState().view, 'consumo');
  await admin
    .getByLabel('Mensaje para Dot')
    .fill('Crea una skill para Línea 2. Si supera 1.100 marca los dos últimos meses.');
  await click(admin, 'Enviar a Dot');
  await admin.getByText('Borrador de OpenAI', { exact: true }).waitFor();
  await click(admin, 'Activar en mi vista privada');
  await admin.locator('.admin-private').waitFor();
  await admin.locator('[data-skill] [data-month]').first().waitFor();
  await click(admin, 'Dot');
  await choose(admin, 'forecast');
  assert.equal(version(), sharedVersion);
  await click(op, 'Ver controles');
  await click(op, 'Pedir control');
  await click(op, 'Solicitar control de planta');
  const member = admin.locator('dialog .item').filter({ hasText: 'Turno A' });
  await member.getByText('Dar control', { exact: true }).click();
  await close(admin);
  await op.locator('.dot-remote time').waitFor();
  await admin.locator('.remote-delegate').filter({ hasText: 'Turno A' }).waitFor();
  assert.equal(await op.locator('.skill-dot,.skill-voice,[data-skill]').count(), 0);
  await shot(op, 'control-concedido');
  await choose(op, 'trampas');
  await wall.locator('.bars').waitFor();
  assert.equal(wallState().view, 'trampas');
  assert.equal(await admin.getByLabel('Vista desde el móvil').inputValue(), 'forecast');
  await click(op, 'Devolver control');
  await hide(op.locator('.dot-remote time'));
  await hide(admin.locator('.remote-delegate'));
  await op.locator('.skill-dot').waitFor();
  assert.equal(await op.getByLabel('Vista desde el móvil').inputValue(), 'forecast');
  await click(admin, 'Dirigir la planta');
  await admin.waitForFunction(() => document.querySelector('.dot-remote select').value === 'trampas');
  await choose(op, 'consumo');
  assert.equal(wallState().view, 'trampas');
  console.log(
    '✓ Zoom y cambio de vista desde el móvil. El control temporal suspende skills. La devolución restaura la selección privada y el administrador recupera el muro actual.',
  );
  await click(admin, 'Gobierno de skills');
  await click(admin, 'Publicadas · 1');
  await click(admin, 'Retirar versión');
  await why(admin, 'Retirar versión');
  await hide(desk.locator('[data-skill]'));
  await hide(op.locator('.skill-dot'));
  await click(admin, 'Gobierno');
  await shot(admin, 'gobierno-movil');
  await click(admin, 'Pausar todas las skills');
  await why(admin, 'Pausar todas las skills');
  await hide(op.locator('.skill-voice'));
  assert.equal(await wall.locator('[data-skill]').count(), 0);
  assert.equal(wallState().view, 'trampas');
  assert.deepEqual(errors, []);
  console.log('✓ Retiro en vivo, pausa general y control del muro independientes. Sin errores de navegador.');
} catch (error) {
  if (capture)
    for (const [i, p] of pages.entries())
      if (!p.isClosed()) await p.screenshot({ path: 'tmp/control-error-' + i + '.png' }).catch(() => {});
  throw error;
} finally {
  await browser.close();
  await server.stop();
}
