// Geometric regression tests on the rendered charts and the private preview.
// No remote model, external network or production database is used.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { io } from 'socket.io-client';
import { createLigniaServer, DEFAULT_STATE } from '../server/index.mjs';

const executablePath =
  process.env.CHROME_BIN ||
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find(existsSync);
const server = createLigniaServer({
  port: 0,
  host: '127.0.0.1',
  config: {},
  staticDir: process.env.LIGNIA_TEST_DIST,
});
const { port } = await server.start();
const origin = 'http://127.0.0.1:' + port;
const controller = io(origin);
const browser = await chromium.launch({ executablePath, headless: true });
const steam = { view: 'consumo' };
const errors = [];
const issues = [];
let count = 0;
async function open(path = '/', width = 1366, height = 768) {
  const p = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(6000);
  await p.goto(origin + path);
  await p.locator('.shell').waitFor();
  await p.evaluate(() => document.fonts.ready);
  return p;
}
async function change(page, patch = {}) {
  const result = await controller.emitWithAck('state:change', { patch: { ...DEFAULT_STATE, ...patch } });
  assert.ok(result.ok, result.error);
  await page.locator('.shell[data-version="' + result.version + '"]').waitFor();
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
}
function inspect() {
  const findings = [];
  const q = (s) => document.querySelector(s);
  const all = (s) => [...document.querySelectorAll(s)];
  const rect = (e) => e.getBoundingClientRect();
  const visible = (e) => rect(e).width > 0 && rect(e).height > 0;
  const collide = (a, b, px = 1) =>
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > px &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > px;
  if (document.documentElement.scrollWidth > innerWidth + 1) findings.push('ancho de página');
  for (const selector of [
    '.views',
    '.dashboard',
    '.chart-card',
    '.forecast-tools',
    '.metric',
    '.chart-heading',
    '.filter-row',
    '.agent-team',
    '.pocket',
    '.bar-row',
    '.sensor-tile',
    '.subbar>.container',
    '.top',
  ]) {
    if (all(selector).some((el) => visible(el) && el.scrollWidth > el.clientWidth + 2))
      findings.push('desborde ' + selector);
  }
  for (const k of all('.metric')) {
    const val = k.querySelector('strong');
    const ill = k.querySelector('.sparkline,.micro,.gauge,.tally,.metric-clock');
    if (val && ill && visible(ill) && collide(rect(val), rect(ill))) findings.push('KPI ' + val.innerText);
  }
  const svg = q('.plot>svg,.water-chart>svg');
  if (q('.wall') && innerWidth >= 1280 && innerHeight >= 720) {
    for (const selector of ['.plot', '.neighbors', '.wall-qr img', '.chart-card', '.widget']) {
      for (const block of all(selector))
        if (visible(block) && rect(block).bottom > innerHeight + 1)
          findings.push(
            'recorte en proyección ' +
              block.className +
              ' ' +
              Math.ceil(rect(block).bottom - innerHeight) +
              'px',
          );
    }
    const legend = q('.main-chart .legend');
    if (legend && collide(rect(legend), rect(q('.main-chart .chart-heading>div'))))
      findings.push('leyenda sobre el título');
    const panel = q('.model-rail');
    if (panel.scrollHeight > panel.clientHeight + 1)
      findings.push('ficha excede por ' + (panel.scrollHeight - panel.clientHeight) + 'px');
    const table = q('.table-scroll');
    if (table && table.scrollHeight > table.clientHeight + 1)
      findings.push('desplazamiento en la tabla de planta');
  }
  if (!svg || !visible(svg)) return findings;
  if (q('.timeline .outlook')) {
    const observed = all('.timeline .month-tick').map((label) => Number(label.getAttribute('x')));
    const projected = Number(q('.outlook circle').getAttribute('cx'));
    const step = observed[1] - observed[0];
    if (Math.abs(projected - observed.at(-1) - step) > 0.1) findings.push('escala mensual irregular');
  }
  const bounds = rect(svg);
  const labels = [...svg.querySelectorAll('text')].filter(visible);
  for (let i = 0; i < labels.length; i++) {
    const a = labels[i],
      ra = rect(a);
    if (
      ra.left < bounds.left - 4 ||
      ra.right > bounds.right + 4 ||
      ra.top < bounds.top - 3 ||
      ra.bottom > bounds.bottom + 2
    )
      findings.push('fuera ' + a.textContent);
    for (let j = i + 1; j < labels.length; j++) {
      const b = labels[j];
      if (collide(ra, rect(b), 2)) findings.push(a.textContent + ' / ' + b.textContent);
    }
  }
  return [...new Set(findings)];
}
async function verify(page, patch, wall = false) {
  await change(page, patch);
  const checks = await page.evaluate(inspect);
  const width = page.viewportSize().width;
  if (checks.length) issues.push({ width, wall, ...patch, checks });
  count++;
}
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
try {
  assert.ok((await controller.emitWithAck('session:join', { role: 'admin', name: 'QA' })).ok);
  const canvas = await open();
  const plot = canvas.locator('.forecast-viz svg');
  await plot.focus();
  await plot.press('ArrowRight');
  assert.match(await plot.getAttribute('aria-valuetext'), /00:10/);
  await canvas.locator('.chart-footnote .link').click();
  await canvas.locator('.bubble:not(.mine)').filter({ hasText: '00:10' }).waitFor();
  await plot.press('Escape');
  await canvas.locator('.probe-card').waitFor({ state: 'hidden' });
  await plot.press('Enter');
  await canvas.locator('.previous-reading').filter({ hasText: '84,6 · +3,7 pts' }).waitFor();
  assert.ok(
    await canvas.evaluate(() => {
      const tip = document.querySelector('.probe-card').getBoundingClientRect();
      const pivot = document.querySelector('.pivot rect').getBoundingClientRect();
      return tip.right < pivot.left || tip.left > pivot.right || tip.top > pivot.bottom;
    }),
    'La ficha deja libre la marca de la hora de corte',
  );
  await plot.press('Escape');
  await click(canvas, 'Sensores vecinos');
  await canvas.locator('.neighbors .panel').last().waitFor();
  assert.ok(
    await canvas.locator('.neighbors').evaluate((node) => node.getBoundingClientRect().bottom <= innerHeight),
  );
  await click(canvas, 'Sensores vecinos');
  await click(canvas, 'Marcar hallazgo de S31 como revisado');
  await click(canvas, 'Pronosticador');
  await canvas.locator('.team-info').waitFor();
  await click(canvas, 'Pronosticador');
  await canvas.getByLabel('Pronóstico anterior', { exact: true }).click();
  await canvas.locator('.previous-line').waitFor({ state: 'detached' });
  assert.equal(await canvas.getByLabel('Pronóstico anterior', { exact: true }).isChecked(), false);
  await canvas.locator('.backtest').filter({ hasText: '3,7' }).waitFor();
  await change(canvas, steam);
  await click(canvas, 'Proyección');
  await canvas.locator('.outlook').waitFor({ state: 'detached' });
  await click(canvas, 'Proyección');
  await canvas.locator('.outlook').waitFor();
  const timeline = canvas.locator('.timeline svg');
  await timeline.press('End');
  await canvas.locator('.probe-card').filter({ hasText: '1.173' }).waitFor();
  await timeline.press('Escape');
  await click(canvas, 'Gráfico de barras');
  await canvas.locator('.timeline [data-line="line2"] rect').first().waitFor();
  assert.equal(await canvas.locator('.outlook').count(), 0);
  await change(canvas, { view: 'trampas' });
  await click(canvas, 'Proporción');
  await canvas.locator('.bars.rates').waitFor();
  assert.match(await canvas.locator('.bar-row.exception').innerText(), /2\/2/);
  assert.equal(server.getSnapshot().state.showRates, true);
  await change(canvas, { view: 'estabilidad' });
  assert.equal(await canvas.locator('.bars-estabilidad .exception').count(), 2);
  await change(canvas, { view: 'water' });
  await canvas.locator('input[type=range]').press('ArrowLeft');
  await canvas.locator('h1').filter({ hasText: '74,9' }).waitFor();
  await change(canvas, { view: 'water', waterTarget: 72.5 });
  assert.match(await canvas.locator('h1').innerText(), /72,5/);
  assert.equal(await canvas.locator('input[type=range]').inputValue(), '72.5');
  await canvas.locator('.water-chart text').filter({ hasText: 'Meta 72,5' }).waitFor();
  const saved = server.getSnapshot().version;
  const preview = await open('/?preview=forecast', 390, 844);
  await click(preview, 'Escenarios');
  await preview.locator('[data-scenario="now"]').waitFor();
  await preview.locator('.forecast-viz svg').press('End');
  await preview.locator('.probe-inline').waitFor();
  await preview.locator('.forecast-viz svg').press('Escape');
  await preview.goto(origin + '/?preview=consumo');
  await preview.locator('.timeline svg').press('End');
  await preview.locator('.probe-inline').filter({ hasText: '1.173' }).waitFor();
  await preview.locator('.timeline svg').press('Escape');
  assert.equal(server.getSnapshot().version, saved);
  assert.equal(server.getSnapshot().state.view, 'water');
  assert.equal(await preview.evaluate(() => localStorage.getItem('lignia.profile')), null);
  await preview.close();
  console.log(
    '✓ Lectura por teclado, consulta del punto con Dot, comparación anterior, barras y vista privada.',
  );
  // Re-enter to avoid retaining any ephemeral controls from the interaction tests.
  await canvas.reload();
  await canvas.locator('.shell').waitFor();
  const full = process.env.LIGNIA_MATRIX === '1';
  const viewports = full
    ? [
        [320, 680],
        [360, 800],
        [390, 844],
        [430, 932],
        [550, 740],
        [640, 800],
        [750, 870],
        [768, 1024],
        [901, 760],
        [1024, 768],
        [1101, 740],
        [1191, 745],
        [1280, 720],
        [1366, 768],
        [1440, 900],
        [1600, 900],
        [1920, 1080],
      ]
    : [
        [320, 680],
        [390, 844],
        [1024, 768],
        [1280, 720],
        [1440, 900],
      ];
  const intervals = full
    ? [6, 12, 24].flatMap((history) =>
        [3, 6, 12].flatMap((horizon) =>
          ['baseline', 'now', 'later'].map((scenario) => ({ history, horizon, scenario })),
        ),
      )
    : [{}, { scenario: 'now' }, { history: 24, horizon: 3 }, { history: 6, horizon: 12, scenario: 'later' }];
  const datasets = [
    steam,
    { ...steam, lines: ['line1'] },
    { ...steam, start: 3, lines: ['line2'] },
    { ...steam, start: 4, goal: 1050 },
    { ...steam, start: 5 },
    { ...steam, chartType: 'bar' },
    { view: 'pulse' },
    { view: 'production' },
    { view: 'water' },
    { view: 'trampas' },
    { view: 'estabilidad' },
    { view: 'potencial' },
    { view: 'formacion' },
  ];
  if (full)
    datasets.push(
      ...['value', 'line1', 'line2'].flatMap((line) =>
        [0, 1, 2, 3].map((start) => ({ ...steam, start, lines: [line], goal: 1100 })),
      ),
      { ...steam, zoom: true },
      { ...steam, table: true },
      { ...steam, showTrackRecord: false, lines: ['line1'] },
      { ...steam, end: 4, lines: ['value'] },
      { ...steam, end: 2, lines: ['line2'] },
    );
  for (const [width, height] of process.env.LIGNIA_WALL ? [] : viewports) {
    await canvas.setViewportSize({ width, height });
    for (const patch of [
      ...intervals,
      { sensor: 'S07' },
      { zoom: true },
      { showNeighbors: true, scenario: 'later' },
      { view: 'trampas', showRates: true },
      ...datasets,
    ])
      await verify(canvas, patch);
  }
  const wall = await open('/?role=display');
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    await wall.setViewportSize({ width, height });
    for (const patch of [
      ...intervals,
      steam,
      { showNeighbors: true },
      { showNeighbors: true, scenario: 'now' },
      { ...steam, start: 3, lines: ['line2'] },
      { ...steam, zoom: true },
      { ...steam, chartType: 'bar' },
      { ...steam, start: 5 },
      { view: 'pulse' },
      { view: 'water' },
      { view: 'production' },
      { view: 'trampas', showRates: true },
      { view: 'pulse', subset: Array.from({ length: 20 }, (_, i) => 'S' + (i + 10)) },
      ...['consumo', 'trampas', 'estabilidad', 'potencial', 'formacion'].flatMap((view) => [
        { view },
        { view, table: true },
      ]),
      { ...steam, widgets: ['metrics', 'chart', 'insight', 'comparison'] },
      {
        ...steam,
        indicator: { left: 'line2', right: 'line1', formula: 'gap', label: 'Diferencia entre líneas' },
      },
      { ...steam, note: 'Contrastar el consumo con la producción y los cambios de turno.' },
      { note: 'Revisar las observaciones y registrar las decisiones.' },
      { view: 'pulse', note: 'Contrastar señales con las del turno anterior.' },
      { view: 'trampas', note: 'Revisar los equipos y comparar el catastro con el turno anterior.' },
      ...[true, false].map((table) => ({
        ...steam,
        table,
        widgets: ['metrics', 'chart', 'insight', 'comparison'],
        indicator: { left: 'line2', right: 'line1', formula: 'gap', label: 'Diferencia entre líneas' },
        heading: 'Resumen de vapor del turno',
        note: 'Contrastar el consumo con la producción y los cambios de turno.',
      })),
    ])
      await verify(wall, patch, true);
  }
  console.log('Combinaciones revisadas', count, 'con observaciones', issues.length);
  for (const issue of issues) console.log(JSON.stringify(issue));
  assert.equal(issues.length, 0, 'Verificar etiquetas, indicadores y bordes del canvas');
  assert.deepEqual(errors, []);
} finally {
  controller.disconnect();
  await browser.close();
  await server.stop();
}
