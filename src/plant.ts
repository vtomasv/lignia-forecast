import { canvasData, current, exact, num, sensors, prediction } from './data.ts';
import type {
  CanvasState,
  Catalog,
  Line,
  Role,
  View,
  Widget,
  Decision,
  Comparison,
  Trigger,
} from './types.ts';

export const titles: Record<View, string> = {
  consumo: 'Consumo de vapor',
  trampas: 'Trampas de vapor',
  estabilidad: 'Estabilidad',
  potencial: 'Potencial térmico',
  formacion: 'Formación TPM',
  forecast: 'Pronóstico',
  pulse: 'Sensores',
  water: 'Meta de agua',
  production: 'Producción',
};
export const roles: Record<Role, string> = {
  operator: 'Operario',
  manager: 'Subgerente',
  admin: 'Administrador',
  display: 'Pantalla de planta',
  viewer: 'Visualizador',
};
export const lines: Record<Line, string> = { line2: 'Línea 2', line1: 'Línea 1', value: 'Total planta' };
export const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio'];
export const widgets: Record<Widget, string> = {
  metrics: 'Indicadores',
  chart: 'Gráfico principal',
  insight: 'Lectura del turno',
  records: 'Decisiones relacionadas',
  comparison: 'Comparación de acumulados',
};
export const simulated = (view: View) => ['forecast', 'pulse', 'water', 'production'].includes(view);
export const initialState: CanvasState = {
  sensor: 'S31',
  view: 'forecast',
  scenario: 'baseline',
  showNeighbors: false,
  showTrackRecord: true,
  showProjection: true,
  showRates: false,
  horizon: 6,
  history: 12,
  waterTarget: 75,
  pulseMode: 'anomaly',
  proactivity: 'medium',
  start: 0,
  end: 5,
  lines: ['line2', 'line1', 'value'],
  zoom: false,
  table: false,
  subset: [],
  widgets: ['metrics', 'chart', 'insight', 'records'],
  heading: '',
  note: '',
  chartType: 'line',
  goal: null,
  indicator: null,
};
export const dataset = (state: CanvasState, catalog: Catalog) =>
  catalog.datasets.find((d) => d.id === state.view);
export function rowsFor(state: CanvasState, catalog: Catalog) {
  const rows = dataset(state, catalog)?.rows || [];
  if (state.view === 'consumo') return rows.slice(state.start, state.end + 1);
  if (state.view === 'estabilidad' && state.lines.length === 1 && state.lines[0] !== 'value')
    return rows.filter((r) => r.line === lines[state.lines[0]]);
  return rows;
}
export function period(s: CanvasState) {
  if (s.start === s.end) return months[s.start] + ' 2026';
  return months[s.start].slice(0, 3) + ' – ' + months[s.end].slice(0, 3) + ' 2026';
}
// Table 3.27 rounds monthly ratios. The study computed the full-period
// comparison from unrounded observations (p. 48). Keep those figures intact.
export function changePercent(state: CanvasState, rows: import('./types.ts').Row[], key: Line) {
  if (state.start === 0 && state.end === 5) return { line2: 35.15, line1: -0.24, value: 16.01 }[key];
  return (rows[rows.length - 1][key]! / rows[0][key]! - 1) * 100;
}
// A transparent one-step scenario. Its range is a replay of observed monthly
// changes, not a confidence interval. Never use a month beyond the filter.
function projectNext(values: number[]) {
  const last = values.at(-1)!;
  const deltas = values
    .slice(1)
    .map((value, i) => value - values[i])
    .sort((a, b) => a - b);
  const mid = Math.floor(deltas.length / 2);
  const median = deltas.length % 2 ? deltas[mid] : (deltas[mid - 1] + deltas[mid]) / 2;
  return { central: last + median, low: last + deltas[0], high: last + deltas.at(-1)!, median };
}

export function steamOutlook(state: CanvasState, catalog: Catalog) {
  if (state.view !== 'consumo') return null;
  const selected = rowsFor(state, catalog);
  if (selected.length < 3) return null;
  const key = state.lines[0];
  const values = selected.map((row) => row[key]!);
  const actual = values.at(-1)!;
  const previous = values.length >= 4 ? projectNext(values.slice(0, -1)) : null;
  return {
    kind: 'illustrative' as const,
    series: key,
    name: lines[key],
    unit: 'kg/m³',
    observations: values.length,
    targetMonth: months[state.end + 1] || 'Julio',
    year: 2026,
    ...projectNext(values),
    backtest: previous
      ? {
          month: months[state.end],
          estimate: previous.central,
          actual,
          absoluteError: Math.abs(actual - previous.central),
        }
      : null,
    method: 'Último dato más la mediana de los cambios mensuales del período visible.',
    limits:
      'Rango de cambios mínimo y máximo observados. Escenario ilustrativo sin probabilidad asignada. No es una medición de CMPC.',
  };
}
export const showOutlook = (s: CanvasState) =>
  s.view === 'consumo' && s.showProjection && !s.table && s.chartType === 'line';
export function calculated(s: CanvasState, catalog: Catalog) {
  const k = s.indicator;
  if (s.view !== 'consumo' || !k || !s.lines.includes(k.left) || !s.lines.includes(k.right)) return null;
  const percent = k.formula === 'percent';
  return {
    label: k.label,
    formula: percent
      ? '100 × (' + lines[k.left] + ' / ' + lines[k.right] + ' − 1)'
      : lines[k.left] + ' − ' + lines[k.right],
    unit: percent ? '%' : 'kg/m³',
    values: rowsFor(s, catalog).map((row) => ({
      month: row.month,
      label: row.label,
      value: percent ? 100 * (row[k.left]! / row[k.right]! - 1) : row[k.left]! - row[k.right]!,
    })),
  };
}
export function evidence(state: CanvasState, catalog: Catalog) {
  const d = dataset(state, catalog);
  if (!d) {
    const model = canvasData(state);
    if (state.view === 'pulse' && 'sensors' in model && model.sensors && state.subset.length)
      model.sensors = model.sensors.filter((row) => state.subset.includes(row.id));
    return {
      ...model,
      simulation: true,
      source: 'Simulador Lignia · sin conexión a planta',
      unit: state.view === 'production' ? 'fracción de disponibilidad' : 'índice',
    };
  }
  const { rows, interpretation, totals, ...meta } = d;
  const visible = rowsFor(state, catalog);
  const filtered =
    state.view === 'consumo'
      ? visible.map((r) => ({
          label: r.label,
          month: r.month,
          ...Object.fromEntries(state.lines.map((l) => [l, r[l]])),
        }))
      : visible;
  const calculatedMetric = calculated(state, catalog);
  const complete = state.start === 0 && state.end === 5;
  const scope =
    state.view === 'consumo'
      ? {
          period: period(state),
          series: state.lines.map((id) => ({
            id,
            name: lines[id],
            changePercent: visible.length > 1 ? changePercent(state, visible, id) : null,
          })),
          changeBasis: complete
            ? 'Variación publicada a partir de cocientes sin redondear. PDF 65.'
            : 'Variación entre meses con valores redondeados de la tabla 3.27.',
          ...(complete && state.lines.length === 3 ? { totals } : {}),
          ...(calculatedMetric ? { calculated: calculatedMetric } : {}),
          ...(showOutlook(state) && visible.length >= 3 ? { projection: steamOutlook(state, catalog) } : {}),
        }
      : { totals };
  return {
    ...meta,
    simulation: false,
    rows:
      state.view === 'trampas' && state.showRates
        ? visible.map((r) => ({ ...r, deficientPercent: (r.value / r.registered!) * 100 }))
        : filtered,
    ...scope,
    source: catalog.papers.find((p) => p.id === d.sourceId),
  };
}
export function summary(state: CanvasState, catalog: Catalog) {
  const rows = rowsFor(state, catalog);
  if (state.view === 'consumo' && rows.length) {
    const key = state.lines[0],
      first = rows[0],
      last = rows[rows.length - 1];
    const name = lines[key],
      a = first[key]!,
      b = last[key]!;
    if (first === last)
      return name + ' registró ' + num(b, 0) + ' kg/m³ en ' + last.label.toLowerCase() + '.';
    const pct = changePercent(state, rows, key);
    return (
      name +
      ' ' +
      (b >= a ? 'subió' : 'bajó') +
      ' un ' +
      num(Math.abs(pct), 2) +
      ' % entre ' +
      first.label.toLowerCase() +
      ' y ' +
      last.label.toLowerCase() +
      ', de ' +
      num(a, 0) +
      ' a ' +
      num(b, 0) +
      ' kg/m³.'
    );
  }
  if (state.view === 'trampas' && state.showRates)
    return 'En el drenaje del secador AK1, las dos trampas registradas eran deficientes. En el costado izquierdo de AK2 eran 5 de 10.';
  if (state.view === 'estabilidad' && rows.length === 3)
    return (
      'En ' +
      rows[0].line +
      ' la dispersión de presión cayó un ' +
      num(-rows[0].value) +
      ' % y la de consumo subió un ' +
      num(rows[2].value) +
      ' %.'
    );
  if (state.view === 'forecast') {
    if (state.sensor !== 'S31')
      return state.sensor + ' está estable en la simulación con ' + num(current(state.sensor)) + ' puntos.';
    return state.scenario === 'baseline'
      ? 'S31 marca 80,9 puntos. El escenario central simulado cruza 85 a la 01:50.'
      : state.scenario === 'now'
        ? 'La intervención inmediata simulada deja 3,0 puntos de margen.'
        : 'Esperar hasta la 01:00 en la simulación deja 1,3 puntos de margen.';
  }
  if (state.view === 'pulse')
    return state.subset.length && !state.subset.includes('S31')
      ? 'Las señales seleccionadas están estables en la simulación.'
      : 'Solo S31 presenta deriva sostenida desde las 14:20 en la simulación.';
  if (state.view === 'water')
    return 'El índice simulado es 82,5 frente a una meta de ' + exact(state.waterTarget) + '.';
  if (state.view === 'production') return 'La bomba 3 registra 40 minutos de detención en el turno simulado.';
  return {
    trampas:
      'El catastro registró 11 trampas deficientes de 128. Cinco estaban en el costado izquierdo de AK2.',
    estabilidad:
      'Tras el recambio bajó la dispersión de presión y temperatura en ambas líneas. Subió la de consumo.',
    potencial:
      'El modelo estima 3.649,22 t equivalentes al año entre aislación y mantos. Falta medir el ahorro.',
    formacion: 'El plan de entrenamiento logró 87,5 % en Cordillera y 75 % en las otras cuatro plantas.',
    consumo: '',
  }[state.view];
}
export function roleSummary(state: CanvasState, catalog: Catalog, role: Role) {
  const fact = summary(state, catalog);
  if (
    role !== 'manager' ||
    state.view !== 'consumo' ||
    state.start !== 0 ||
    state.end !== 5 ||
    state.lines.length !== 3
  )
    return fact;
  const total = dataset(state, catalog)?.totals?.weightedKgPerM3;
  if (typeof total !== 'number') return fact;
  return 'El semestre cerró con ' + num(total, 0) + ' kg/m³ ponderados por volumen de chapa. ' + fact;
}
const guidance: Record<View, string[]> = {
  consumo: [
    'Contrasta producción, humedad y detenciones del mismo período antes de atribuir una causa.',
    'Pide una comparación por receta y volumen antes de asignar recursos.',
    'Solicita al turno revisar producción, humedad y detenciones antes de explicar el cambio.',
  ],
  trampas: [
    'Confirma la fecha y el sector del último catastro con mantenimiento.',
    'Distingue cantidad de fallas y proporción por sector al priorizar la revisión.',
    'Coordina con mantenimiento la validación del catastro por sector.',
  ],
  estabilidad: [
    'Verifica si ambos períodos tienen carga y receta similares.',
    'Pide consumo por m³ comparable antes de reconocer ahorros.',
    'Muestra las ventanas y tamaños de muestra junto al cambio de dispersión.',
  ],
  potencial: [
    'Confirma con el equipo si hay una medición posterior comparable.',
    'Separa el potencial modelado del ahorro verificado al evaluar la inversión.',
    'Identifica esta estimación como modelo de 8.400 h/año al compartirla.',
  ],
  formacion: [
    'Consulta la evidencia de tu planta y la fecha de auditoría.',
    'Revisa la escala de logro antes de comparar centros.',
    'Valida la fecha y la evidencia de la evaluación por planta.',
  ],
  forecast: [
    'Contrasta la señal con sus vecinos y consulta al responsable de turno.',
    'Compara márgenes y error del pronóstico antes de priorizar.',
    'Revisa el error anterior y comparte el rango de incertidumbre.',
  ],
  pulse: [
    'Abre la señal y contrasta sus vecinos.',
    'Compara el patrón con la línea completa.',
    'Destaca la deriva y comparte la escala común.',
  ],
  water: [
    'Contrasta consumo y producción del mismo período.',
    'Compara el esfuerzo y el efecto de cada alternativa.',
    'Aclara la línea base y la meta del ejercicio.',
  ],
  production: [
    'Revisa los registros del turno antes de atribuir una causa.',
    'Contrasta la disponibilidad de los equipos y el impacto del turno.',
    'Comparte la ventana de detención y pide verificar la bitácora.',
  ],
};
export function nextStep(state: CanvasState, role: Role) {
  return guidance[state.view][role === 'manager' ? 1 : role === 'admin' ? 2 : 0];
}
export const comparisons: Record<Comparison, { label: string; symbol: string }> = {
  gte: { label: 'Mayor o igual a', symbol: '≥' },
  gt: { label: 'Mayor que', symbol: '>' },
  lte: { label: 'Menor o igual a', symbol: '≤' },
  lt: { label: 'Menor que', symbol: '<' },
};
export const steamSignals = ['line2', 'line1', 'value', 'gap'];
export function validTrigger(t: Trigger) {
  return (
    !!t &&
    typeof t.metric === 'string' &&
    Object.hasOwn(metricNames, t.metric) &&
    !['timer', 'view', 'alert'].includes(t.metric) &&
    typeof t.op === 'string' &&
    Object.hasOwn(comparisons, t.op) &&
    Number.isFinite(t.threshold) &&
    Math.abs(t.threshold) <= 100000
  );
}
export function matches(value: number, condition: Trigger) {
  const { op, threshold } = condition;
  return op === 'gte'
    ? value >= threshold
    : op === 'lte'
      ? value <= threshold
      : op === 'gt'
        ? value > threshold
        : op === 'lt' && value < threshold;
}
// The same measurement drives personal alerts and optional recurring guidance.
export function measure(s: CanvasState, catalog: Catalog, metric: string) {
  if (s.view === 'consumo' && steamSignals.includes(metric)) {
    const row = dataset(s, catalog)?.rows[s.end];
    if (!row) return;
    return metric === 'gap' ? row.line2! - row.line1! : row[metric as Line];
  }
  if (metric === 'sensor' && s.view === 'forecast' && s.sensor === 'S31')
    return prediction(s.sensor, s.horizon, s.scenario);
  if (metric === 'water' && s.view === 'water') return s.waterTarget;
  if (metric === 'traps' && s.view === 'trampas') return Number(dataset(s, catalog)?.totals?.deficient);
}
export function triggerVisible(t: Trigger, s: CanvasState) {
  return (
    s.view === 'consumo' &&
    steamSignals.includes(t.metric) &&
    (t.metric === 'gap'
      ? s.lines.includes('line1') && s.lines.includes('line2')
      : s.lines.includes(t.metric as Line))
  );
}
export function describeTrigger(t: Trigger) {
  return (
    metricNames[t.metric] +
    ' ' +
    comparisons[t.op].symbol +
    ' ' +
    num(t.threshold, Number.isInteger(t.threshold) ? 0 : 2)
  );
}
export function related(d: Decision, s: CanvasState, role: Role, catalog?: Catalog) {
  if (d.state.view !== s.view || d.status !== 'approved' || (d.audience !== 'all' && d.audience !== role))
    return false;
  if (d.trigger) {
    if (!catalog || !triggerVisible(d.trigger, s)) return false;
    const value = measure(s, catalog, d.trigger.metric);
    return value !== undefined && matches(value, d.trigger);
  }
  if (s.view === 'forecast')
    return s.sensor === d.state.sensor && s.scenario === d.state.scenario && s.horizon === d.state.horizon;
  if (s.view === 'estabilidad') return s.lines.join() === d.state.lines.join();
  if (s.view === 'consumo')
    return s.lines.join() === d.state.lines.join() && s.start === d.state.start && s.end === d.state.end;
  if (s.view === 'water') return s.waterTarget === d.state.waterTarget;
  if (s.view === 'pulse') return [...s.subset].sort().join() === [...d.state.subset].sort().join();
  return true;
}
const bool = (v: unknown) => typeof v === 'boolean';
const list =
  (items: unknown[], min = 1) =>
  (v: unknown) =>
    Array.isArray(v) &&
    v.length >= min &&
    v.length <= items.length &&
    new Set(v).size === v.length &&
    v.every((x) => items.includes(x));
const one =
  (...items: unknown[]) =>
  (v: unknown) =>
    items.includes(v);
const label = (limit: number) => (v: unknown) =>
  typeof v === 'string' && v.length <= limit && !/[<>\x00-\x1f]/.test(v);
const checks: Record<keyof CanvasState, (v: any) => boolean> = {
  sensor: one(...sensors),
  view: one(...Object.keys(titles)),
  scenario: one('baseline', 'now', 'later'),
  showNeighbors: bool,
  showTrackRecord: bool,
  showProjection: bool,
  showRates: bool,
  horizon: one(3, 6, 12),
  history: one(6, 12, 24),
  waterTarget: (v) => Number.isFinite(v) && v >= 70 && v <= 82,
  pulseMode: one('anomaly', 'neutral'),
  proactivity: one('low', 'medium', 'high'),
  start: one(0, 1, 2, 3, 4, 5),
  end: one(0, 1, 2, 3, 4, 5),
  lines: list(Object.keys(lines)),
  zoom: bool,
  table: bool,
  subset: list(sensors, 0),
  indicator: (v) =>
    v === null ||
    (typeof v === 'object' &&
      !Array.isArray(v) &&
      Object.keys(v).length === 4 &&
      label(48)(v.label) &&
      v.label.trim().length > 0 &&
      one(...Object.keys(lines))(v.left) &&
      one(...Object.keys(lines))(v.right) &&
      v.left !== v.right &&
      one('gap', 'percent')(v.formula)),
  widgets: (v) => list(Object.keys(widgets))(v) && v.includes('chart'),
  heading: label(60),
  note: label(180),
  chartType: one('line', 'bar'),
  goal: (v) => v === null || (Number.isFinite(v) && v >= 1 && v <= 5000),
};
export function validPatch(patch: any, state: CanvasState = initialState) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch) || !Object.keys(patch).length) return false;
  if (!Object.entries(patch).every(([k, v]) => Object.hasOwn(checks, k) && checks[k as keyof CanvasState](v)))
    return false;
  return (patch.start ?? state.start) <= (patch.end ?? state.end);
}
export const metricNames: Record<string, string> = {
  line2: 'Vapor L2 · kg/m³',
  line1: 'Vapor L1 · kg/m³',
  value: 'Vapor total · kg/m³',
  gap: 'Brecha L2 − L1 · kg/m³',
  traps: 'Trampas deficientes',
  water: 'Meta de agua simulada',
  sensor: 'Pronóstico S31 · puntos',
  alert: 'Alerta de S31',
  view: 'Cambio a una vista',
  timer: 'Recordatorio',
};
