import { capabilities, products, sameData, validSteamSource, type TurnContext } from '../canvasContract.ts';
import { destination, canAcknowledge } from '../dashboardLinks.ts';
import { initialState, period, rowsFor, dataset, validPatch } from '../plant.ts';
import { cardData } from '../data.ts';
import type { CanvasState, Catalog, Line, Role, AlertProposal } from '../types.ts';

export const BASE = 'urn:lignia:workshop:base:v2';
export const PLY = 'urn:lignia:workshop:plywood:v2';
export const FORE = 'urn:lignia:workshop:forecast:v2';
export const productRegistry = {
  consumo: { ...products.consumo, extension: PLY, query: 'vapor.mensual', packageVersion: '2.0.0' },
  forecast: { ...products.forecast, extension: FORE, query: 'sensor.cruce', packageVersion: '2.0.0' },
} as const;
export type ProductView = keyof typeof productRegistry;
export type Mode = 'full' | 'base' | 'none' | 'previous';
export const modes = {
  full: 'Base y extensión',
  base: 'Solo base',
  previous: 'Extensión anterior',
  none: 'Sin oferta',
};
export const series: Line[] = ['line1', 'line2', 'value'];
export const initialCanvas: CanvasState = {
  ...initialState,
  view: 'consumo',
  lines: series,
  showProjection: false,
  showTrackRecord: false,
};
export const isView = (v: string): v is ProductView => Object.hasOwn(productRegistry, v);
export function studioState(state: CanvasState): CanvasState {
  // Exigir una vista registrada. Cada producto tiene un límite de lectura fijo.
  if (!validPatch(state) || !isView(state.view)) throw Error('Vista sin paquete');
  if (state.view === 'consumo')
    return { ...initialCanvas, start: state.start, end: state.end, lines: state.lines, table: state.table };
  if (state.sensor !== 'S31' || state.scenario !== 'baseline' || state.horizon !== 6)
    throw Error('Sensor o escenario no admitido');
  return { ...initialCanvas, view: 'forecast' };
}
export function offer(mode: Mode, view: ProductView) {
  const prod = productRegistry[view];
  return mode === 'none'
    ? {}
    : capabilities(
        mode === 'previous' ? [BASE, prod.catalog] : mode === 'full' ? [BASE, prod.extension] : [BASE],
      );
}
export function compatible(meta: unknown, view: ProductView) {
  const ids = (meta as ReturnType<typeof capabilities>)?.a2uiRendererCapabilities?.['1.0']
    ?.supportedCatalogIds;
  const ext = productRegistry[view].extension;
  if (!Array.isArray(ids) || !ids.includes(BASE) || ids.some((k) => typeof k !== 'string')) return [];
  return ids.includes(ext) ? [BASE, ext] : [BASE];
}
export function readFacts(s: CanvasState, c: Catalog) {
  if (s.view === 'consumo' && validSteamSource(s, c)) {
    const d = dataset(s, c)!;
    return {
      product: 'plywood' as const,
      period: period(s),
      source: 'Fernández Cea, UdeC (2026) · Tabla 3.27',
      unit: d.unit,
      rows: rowsFor(s, c).map((r) => ({
        label: r.label,
        month: r.month!,
        ...(Object.fromEntries(s.lines.map((line) => [line, r[line]!])) as Partial<Record<Line, number>>),
      })),
      notice: 'Datos mensuales. Para explicar un turno faltan lecturas horarias.',
    };
  }
  if (s.view === 'forecast' && s.sensor === 'S31' && s.scenario === 'baseline' && s.horizon === 6) {
    const model = cardData('S31', 6, 'baseline'),
      crossing = model.forecast.crossing!;
    return {
      product: 'forecast' as const,
      period: '06 horas',
      source: 'Simulador de Lignia · S31',
      unit: model.unit,
      now: model.now.value,
      limit: model.limit,
      p10: crossing.p10,
      p50: crossing.p50,
      p90: crossing.p90,
      notice: 'Escenario simulado. La hora de cruce puede cambiar y no representa una alarma de planta.',
    };
  }
  throw Error('Fuente incompatible');
}
export type Facts = ReturnType<typeof readFacts>;
export type Scenario = { alertId: string; observed: string; receiptId?: string; proposal?: AlertProposal };
const bind = (key: string) => ({ '@path': '/' + key });
const action = (name: string) => ({ event: { name, context: { proposalId: bind('proposalId') } } });
export function present(
  s: CanvasState,
  facts: Facts,
  ids: string[],
  turn: string,
  role: Role,
  incident?: Scenario,
) {
  if (!ids.includes(BASE)) return [];
  const surfaceId = 'canvas-' + turn;
  const active = facts.product === 'plywood';
  const target = destination(active ? { ...initialCanvas, view: 'forecast' } : initialCanvas);
  const proposal = incident?.proposal;
  const data: Record<string, unknown> = {
    ...facts,
    target,
    proposalId: 'none',
    nav: active ? 'Ver pronóstico de S31' : 'Volver a Plywood',
  };
  const parts: Record<string, unknown>[] = [];
  function add(component: string, fields: Record<string, unknown>, ext?: string) {
    parts.push({ id: 'item' + parts.length, component, ...(ext ? { '@catalogId': ext } : {}), ...fields });
  }
  if (active) {
    const refs = facts.rows.map((_, i) =>
      Object.fromEntries(['label', ...s.lines].map((k) => [k, bind('rows/' + i + '/' + k)])),
    );
    if (ids.includes(PLY) && !s.table) add('SteamTrend', { rows: refs }, PLY);
    add('DataTable', { rows: refs, unit: bind('unit') });
  } else {
    add('Reading', { time: bind('p50'), now: bind('now'), limit: bind('limit') });
    if (ids.includes(FORE))
      add('Crossing', { before: bind('p10'), center: bind('p50'), after: bind('p90') }, FORE);
    if (canAcknowledge(role) && incident && !incident.receiptId) {
      data.action = 'Revisar alerta simulada';
      add('ActionButton', { text: bind('action'), action: action('propose') });
      if (proposal && proposal.alertId === incident.alertId) {
        data.proposalId = proposal.id;
        data.effect =
          'Registrar una lectura de la alerta de ' +
          proposal.sensor +
          ' · revisión ' +
          proposal.revision +
          '.';
        add('ConfirmationCard', { effect: bind('effect'), yes: action('yes'), no: action('no') });
      }
    }
  }
  add('Alert', { message: bind('notice') });
  if (role !== 'display') add('DashboardLink', { title: bind('nav'), action: action('navigate') });
  const root = { component: 'Panel', id: 'root', children: parts.map((c) => c.id) };
  return [
    { version: '1.0', createSurface: { surfaceId, catalogId: BASE, sendDataModel: false } },
    { version: '1.0', updateComponents: { surfaceId, components: [root, ...parts] } },
    { version: '1.0', updateDataModel: { surfaceId, path: '/', value: data } },
  ];
}
export type Frame = {
  facts: Facts;
  messages: ReturnType<typeof present>;
  context: TurnContext;
  ids: string[];
  trace: {
    status: 'hit' | 'joined' | 'miss';
    lookupMs: number;
    product: string;
    version: string;
    context: string;
    turn: string;
    bytes: number;
    elapsedMs: number;
    calls: number;
  };
  incident?: Scenario;
};
export function verifiedFrame(
  frame: Frame,
  s: CanvasState,
  c: Catalog,
  context: TurnContext,
  meta: unknown,
  role: Role,
  incident?: Scenario,
) {
  if (!isView(s.view) || !sameData(frame.context, context) || !sameData(frame.incident, incident))
    return false;
  const facts = readFacts(s, c),
    ids = compatible(meta, s.view);
  return (
    sameData(facts, frame.facts) &&
    sameData(ids, frame.ids) &&
    sameData(frame.messages, present(s, facts, ids, context.turnId, role, incident))
  );
}
