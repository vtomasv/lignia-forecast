import { cardData } from './data.ts';
import { dataset, lines, months, period, rowsFor, simulated, titles, validPatch } from './plant.ts';
import { calendarMonth, destination } from './dashboardLinks.ts';
import type { CanvasState, Catalog, View } from './types.ts';

// Workshop contracts, separate from the private CMPC catalog and Phi.
export const BASE = 'urn:lignia:workshop:base:v1';
export const products = {
  consumo: {
    id: 'plywood',
    catalog: 'urn:lignia:workshop:plywood:v1',
    component: 'SteamTrend',
    version: 'udec-3.27-v1',
  },
  forecast: {
    id: 'forecast',
    catalog: 'urn:lignia:workshop:forecast:v1',
    component: 'Crossing',
    version: 'forecast-v1',
  },
};
export const rendererIds = [BASE, ...Object.values(products).map((p) => p.catalog)];
export const capabilities = (ids = rendererIds) => ({
  a2uiRendererCapabilities: { '1.0': { supportedCatalogIds: ids } },
});
export function negotiate(metadata: unknown): string[] {
  const offer = (metadata as ReturnType<typeof capabilities>)?.a2uiRendererCapabilities?.['1.0']
    ?.supportedCatalogIds;
  if (!Array.isArray(offer) || !offer.includes(BASE) || offer.some((id) => typeof id !== 'string')) return [];
  return rendererIds.filter((id) => offer.includes(id));
}

export const productFor = (view: View) => (view === 'consumo' || view === 'forecast' ? products[view] : null);
const entityId = { line1: 'plywood/l1', line2: 'plywood/l2', value: 'plywood/total' };
export function originLabel(s: CanvasState) {
  if (s.view === 'consumo')
    return (
      'Plywood · ' +
      (s.lines.length === 3 ? 'Todas las series' : s.lines.map((id) => lines[id]).join(' y ')) +
      ' · ' +
      period(s)
    );
  if (s.view === 'forecast') return 'Forecast · ' + s.sensor + ' · ' + s.horizon + ' h';
  return titles[s.view];
}

export type TurnRef = { contextId: string; turnId: string; revision: number; boardVersion: number };
export function turnContext(s: CanvasState, catalog: Catalog, ref: TurnRef) {
  const d = dataset(s, catalog);
  const ids = s.view === 'consumo' || s.view === 'estabilidad' ? s.lines.map((id) => entityId[id]) : [];
  return {
    version: '1.0',
    contextId: ref.contextId,
    turnId: ref.turnId,
    revision: ref.revision,
    boardVersion: ref.boardVersion,
    app: productFor(s.view)?.id ?? 'lignia',
    view: s.view,
    filters: {
      plant: d?.context.plant ?? 'Simulador',
      area: d?.context.asset ?? titles[s.view],
      process: d?.context.process ?? 'Simulación',
      lines: ids,
    },
    entity: ids.length === 1 ? ids[0] : s.view === 'forecast' ? s.sensor : null,
    period:
      s.view === 'consumo'
        ? {
            start: calendarMonth(s.start),
            end: calendarMonth(s.end),
            grain: 'month',
            zone: 'America/Santiago',
          }
        : s.view === 'forecast'
          ? { start: -s.history, end: s.horizon, grain: 'hour', zone: 'simulated' }
          : {
              label: d?.period ?? 'Simulación',
              grain: d?.grain ?? 'simulated',
              zone: simulated(s.view) ? 'simulated' : 'America/Santiago',
            },
    locale: 'es-CL',
    selection: destination(s),
  };
}
export type TurnContext = ReturnType<typeof turnContext>;
export function matchesTurn(turn: TurnContext, state: CanvasState, catalog: Catalog) {
  return (
    !!turn &&
    [turn.turnId, turn.contextId].every((id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id)) &&
    [turn.revision, turn.boardVersion].every((v) => Number.isSafeInteger(v) && v > 0) &&
    sameData(turn, turnContext(state, catalog, turn))
  );
}

// Compare the full immutable template, including paths, sequence, surface,
// units and values. Object property order is not part of a JSON contract.
export function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
    return false;
  const right = b as Record<string, unknown>;
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([k, value]) => Object.hasOwn(right, k) && sameData(value, right[k]))
  );
}

export function validSteamSource(s: CanvasState, catalog: Catalog) {
  const d = dataset(s, catalog);
  if (s.view !== 'consumo' || !d || d.unit !== 'kg/m³' || d.sourceId !== 'udec' || !d.locator) return false;
  const rows = rowsFor(s, catalog);
  return (
    rows.length === s.end - s.start + 1 &&
    rows.every(
      (r, i) =>
        r.month === calendarMonth(s.start + i) &&
        r.label === months[s.start + i] &&
        s.lines.every((key) => Number.isFinite(r[key])),
    )
  );
}

const bind = (key: string) => ({ '@path': '/' + key });
const rowBindings = (keys: string[], i: number) =>
  Object.fromEntries(keys.map((key) => [key, bind('rows/' + i + '/' + key)]));
function steamModel(s: CanvasState, catalog: Catalog, chart: boolean) {
  if (!validSteamSource(s, catalog)) return null;
  const d = dataset(s, catalog)!;
  const keys = ['label', 'month', ...s.lines] as const;
  const rows = rowsFor(s, catalog).map((r) => Object.fromEntries(keys.map((key) => [key, r[key]])));
  const refs = rows.map((_, i) => rowBindings([...keys], i));
  const data = { rows: refs, unit: bind('unit') };
  return {
    value: {
      rows,
      unit: d.unit,
      source: d.locator,
      period: period(s),
      note: 'Histórico mensual de Plywood. No permite atribuir causas por turno.',
    },
    components: [
      ...(chart
        ? [
            {
              id: 'trend',
              component: products.consumo.component,
              '@catalogId': products.consumo.catalog,
              ...data,
            },
          ]
        : []),
      { id: 'data', component: 'DataTable', ...data },
    ],
  };
}
function forecastModel(s: CanvasState, chart: boolean) {
  const model = cardData(s.sensor, s.horizon, s.scenario);
  return {
    value: {
      now: model.now.value,
      unit: model.unit,
      limit: model.limit,
      crossing: s.scenario === 'baseline' ? (model.forecast.crossing?.p50 ?? null) : null,
      period: s.horizon + ' h',
      source: model.source,
      note: 'Escenario simulado sin conexión a equipos.',
    },
    components: [
      {
        id: 'data',
        ...(chart
          ? { component: products.forecast.component, '@catalogId': products.forecast.catalog }
          : { component: 'Reading' }),
        now: bind('now'),
        limit: bind('limit'),
        crossing: bind('crossing'),
        unit: bind('unit'),
      },
    ],
  };
}
export function composePanel(s: CanvasState, catalog: Catalog, ids: string[], turnId: string) {
  const product = productFor(s.view);
  if (!product || !ids.includes(BASE) || !validPatch(s)) return null;
  const chart = ids.includes(product.catalog) && (s.view !== 'consumo' || !s.table);
  const data = s.view === 'consumo' ? steamModel(s, catalog, chart) : forecastModel(s, chart);
  if (!data) return null;
  const surfaceId = 'answer-' + turnId;
  const target = destination(s.view === 'consumo' && !chart ? { ...s, table: true } : s);
  const value = { title: originLabel(s), ...data.value, target };
  const blocks = [
    ...data.components,
    { id: 'scope', component: 'Alert', message: bind('note') },
    { id: 'open', component: 'DashboardLink', target: bind('target') },
  ];
  const root = {
    id: 'root',
    component: 'Panel',
    title: bind('title'),
    source: bind('source'),
    period: bind('period'),
    children: blocks.map((item) => item.id),
  };
  return {
    mediaType: 'application/a2ui+json',
    data: [
      { version: '1.0', createSurface: { surfaceId, catalogId: BASE, sendDataModel: false } },
      { version: '1.0', updateComponents: { surfaceId, components: [root, ...blocks] } },
      { version: '1.0', updateDataModel: { surfaceId, path: '/', value } },
    ],
  };
}
export type Panel = NonNullable<ReturnType<typeof composePanel>>;
export function verifiedPanel(
  panel: unknown,
  state: CanvasState,
  catalog: Catalog,
  ids: string[],
  turnId: string,
) {
  const expected = composePanel(state, catalog, ids, turnId);
  if (!expected || !sameData(panel, expected)) return null;
  return expected.data[2].updateDataModel!.value;
}
