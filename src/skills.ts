import type { CanvasState, Catalog, Line, Role } from './types.ts';
import { lines, rowsFor } from './plant.ts';
import { current, reading, hourLabel, sensors } from './data.ts';
export type SkillSeries = Line | `S${string}`;
export type SkillRole = 'operator' | 'manager' | 'admin';

// The only extension format. These are data, never paths, expressions or source code.
export type SkillSpec = {
  schema: 'lignia.skill/1';
  name: string;
  source: 'consumo' | 'forecast';
  series: SkillSeries;
  when: 'visible' | 'above' | 'rise';
  threshold: number | null;
  dot: 'brief' | 'change' | 'review';
  paint: 'last' | 'pair' | 'off';
};
export type SkillProposal = { id: string; spec: SkillSpec; epoch: number; expiresAt: number };
export type Audience = 'operator' | 'manager';
export type SkillStage = 'private' | 'pending' | 'published' | 'rejected' | 'withdrawn' | 'expired';
export type SkillVersion = {
  id: string;
  family: string;
  version: number;
  digest: string;
  spec: SkillSpec;
  mine: boolean;
  stage: SkillStage;
  audience: Audience | null;
  author: string;
  proposal?: string;
  reason?: string;
  until?: number;
  canReview: boolean;
  origin: 'manual' | 'openai' | 'edited';
};
export type SkillAudit = {
  seq: number;
  epoch: number | null;
  at: number;
  actor: string;
  event: string;
  digest?: string;
  version?: number;
  audience?: Audience;
  reason?: string;
};
export type SkillBook = {
  role: SkillRole;
  enabled: boolean;
  epoch: number;
  charts: Record<Audience, boolean>;
  entries: SkillVersion[];
  active: string | null;
  audit: SkillAudit[];
};
export const relevo: SkillSpec = {
  schema: 'lignia.skill/1',
  name: 'Mi relevo',
  source: 'consumo',
  series: 'line2',
  when: 'above',
  threshold: 1100,
  dot: 'change',
  paint: 'pair',
};
export const balance: SkillSpec = {
  ...relevo,
  name: 'Balance de planta',
  series: 'value',
  when: 'rise',
  threshold: null,
  dot: 'review',
  paint: 'last',
};
export const monitorSkill: SkillSpec = {
  ...relevo,
  source: 'forecast',
  series: 'S31',
  threshold: 80,
  name: 'Seguimiento de S31',
  paint: 'last',
};
export const isLine = (series: string): series is Line => Object.hasOwn(lines, series);
export const skillLabel = (spec: SkillSpec) =>
  isLine(spec.series) ? lines[spec.series] : spec.series + ' · Simulación';
export const skillUnit = (spec: SkillSpec) => (spec.source === 'forecast' ? 'puntos' : 'kg/m³');
export const skillView = (spec: SkillSpec, s: CanvasState): Partial<CanvasState> => {
  const zoom = s.zoom || !s.widgets.includes('chart');
  if (isLine(spec.series))
    return {
      view: 'consumo',
      lines: s.lines.includes(spec.series) ? s.lines : [spec.series, ...s.lines],
      zoom,
      table: s.view === 'consumo' && s.table,
    };
  return {
    view: 'forecast',
    sensor: spec.series,
    zoom,
    table: false,
    scenario: s.sensor === spec.series ? s.scenario : 'baseline',
  };
};
export const paints = {
  last: 'Destacar el último dato',
  pair: 'Comparar los dos últimos',
  off: 'Solo lectura de Dot',
};
export const styles = {
  brief: 'Solo el valor',
  change: 'Cambio mensual',
  review: 'Cambio y contexto por rol',
};
export const triggers = {
  visible: 'Siempre que se vea la serie',
  above: 'Si supera mi referencia',
  rise: 'Si sube respecto al mes previo',
};
export const skillLabels = (spec: SkillSpec) =>
  spec.source === 'forecast'
    ? {
        styles: { ...styles, change: 'Cambio en una hora' },
        triggers: { ...triggers, rise: 'Si sube respecto a la hora anterior' },
        paints: { ...paints, pair: 'Comparar con una hora antes' },
      }
    : { styles, triggers, paints };
export const skillDescription = (s: SkillSpec) =>
  skillLabel(s) +
  ' · ' +
  (s.when === 'above'
    ? 'Más de ' + format(s.threshold!) + ' ' + skillUnit(s)
    : skillLabels(s).triggers[s.when]);
export function parseSpec(value: unknown): SkillSpec | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as SkillSpec;
  if (
    Object.keys(v).length !== Object.keys(relevo).length ||
    !Object.keys(relevo).every((k) => Object.hasOwn(v, k))
  )
    return null;
  const { schema, name, source, series, when, threshold, dot, paint } = v;
  if (
    schema !== 'lignia.skill/1' ||
    (source !== 'consumo' && source !== 'forecast') ||
    typeof name !== 'string' ||
    name !== name.trim() ||
    !/^[\p{L}\p{N}][\p{L}\p{N} .,·()\-]{1,47}$/u.test(name) ||
    typeof series !== 'string' ||
    !(source === 'consumo' ? isLine(series) : sensors.includes(series)) ||
    typeof when !== 'string' ||
    !Object.hasOwn(triggers, when) ||
    typeof dot !== 'string' ||
    !Object.hasOwn(styles, dot) ||
    typeof paint !== 'string' ||
    !Object.hasOwn(paints, paint) ||
    (when === 'above'
      ? !(
          typeof threshold === 'number' &&
          (source === 'forecast'
            ? Number.isInteger(threshold * 10) && threshold >= 0 && threshold <= 100
            : Number.isInteger(threshold) && threshold > 0 && threshold <= 5000)
        )
      : threshold !== null)
  )
    return null;
  return { schema, name, source, series, when, threshold, dot, paint };
}
export const format = (n: number) => n.toLocaleString('es-CL', { maximumFractionDigits: 2 });
const signed = (n: number) => (n > 0 ? '+' : '') + format(n);
export type Sample = { label: string; value: number };
export type SkillInput = {
  series: SkillSeries;
  points: Sample[];
  role: SkillRole;
  chart: 'bar' | 'line' | 'none';
};
export type Reading = {
  matched: boolean;
  reason: string;
  text: string;
  marks: number;
  source: string;
  delta?: string;
};
// Projection of a filtered UI selection into a minimal, bounded input. The
// interpreter below receives no app object, DOM handles, network or credentials.
export function visibleSteam(s: CanvasState, c: Catalog, series: Line, role: Role): SkillInput | null {
  if (
    (role !== 'operator' && role !== 'manager' && role !== 'admin') ||
    s.view !== 'consumo' ||
    !s.lines.includes(series) ||
    (!s.zoom && !s.widgets.includes('chart'))
  )
    return null;
  const data = c.datasets.find((d) => d.id === 'consumo');
  if (data?.kind !== 'Observado' || data.unit !== 'kg/m³' || data.sourceId !== 'udec') return null;
  const rows = rowsFor(s, c);
  if (!rows.length || rows.length > 6 || rows.some((r) => !Number.isFinite(r[series]))) return null;
  return {
    series,
    role,
    chart: s.table ? 'none' : s.chartType,
    points: rows.map((r) => ({ label: r.label, value: r[series]! })),
  };
}
export function visibleInput(s: CanvasState, c: Catalog, spec: SkillSpec, role: Role): SkillInput | null {
  if (!parseSpec(spec)) return null;
  if (isLine(spec.series)) return visibleSteam(s, c, spec.series, role);
  if (
    (role !== 'operator' && role !== 'manager' && role !== 'admin') ||
    s.view !== 'forecast' ||
    s.sensor !== spec.series ||
    (!s.zoom && !s.widgets.includes('chart'))
  )
    return null;
  // Only historical samples at whole hours, ending at the displayed current point.
  const points = Array.from({ length: 6 }, (_, i) => ({
    label: hourLabel(i - 5),
    value: Number((i === 5 ? current(s.sensor) : reading(s.sensor, i - 5)).toFixed(1)),
  }));
  return { series: spec.series, points, role, chart: 'line' };
}
export function interpret(spec: SkillSpec, input: SkillInput | null): Reading {
  const skip = (reason: string): Reading => ({ matched: false, reason, text: reason, marks: 0, source: '' });
  if (!parseSpec(spec)) return skip('La definición de esta skill es incompatible.');
  if (!input || input.series !== spec.series || !input.points.length)
    return skip(
      spec.source === 'forecast'
        ? 'Abre Pronóstico con ' + spec.series + ' para ver esta lectura.'
        : 'Abre Consumo de vapor con ' + skillLabel(spec) + ' visible para usar esta lectura.',
    );
  const simulated = spec.source === 'forecast',
    unit = skillUnit(spec);
  const { points, role, chart } = input,
    last = points.at(-1)!,
    prior = points.at(-2);
  const delta = prior ? Number((last.value - prior.value).toFixed(2)) : undefined;
  const observed = simulated
    ? 'En la simulación, ' +
      spec.series +
      ' marcó ' +
      format(last.value) +
      ' puntos a las ' +
      last.label +
      '.'
    : skillLabel(spec) + ' registró ' + format(last.value) + ' kg/m³ en ' + last.label.toLowerCase() + '.';
  if (spec.when === 'above' && last.value <= spec.threshold!)
    return skip(observed + ' No supera tu referencia de ' + format(spec.threshold!) + ' ' + unit + '.');
  if (spec.when === 'rise' && !(delta !== undefined && delta > 0))
    return skip(
      prior
        ? observed + (simulated ? ' No hay aumento en la última hora.' : ' No hay aumento mensual.')
        : 'Elige al menos dos meses para comprobar el aumento.',
    );
  const reason =
    spec.when === 'above'
      ? format(last.value) + ' > ' + format(spec.threshold!) + ' ' + unit + ' · referencia personal'
      : spec.when === 'rise'
        ? 'El último valor supera al anterior.'
        : 'La serie está visible.';
  const change =
    prior && delta !== undefined
      ? signed(delta) +
        ' ' +
        unit +
        (prior.value ? ' (' + signed((delta * 100) / prior.value) + '\u00a0%)' : '') +
        (simulated ? ' frente a las ' : ' frente a ') +
        prior.label.toLowerCase()
      : undefined;
  let text = observed;
  if (spec.dot !== 'brief') text += change ? ' ' + change + '.' : ' Solo hay un mes visible.';
  if (spec.dot === 'review')
    text += simulated
      ? ' Contrasta la historia con el pronóstico y su banda de incertidumbre.'
      : role === 'operator'
        ? ' Para el relevo, contrasta la lectura mensual con la bitácora del turno.'
        : ' Antes de atribuir el cambio a eficiencia, compara el volumen y la mezcla de producción.';
  const marks = chart === 'none' || spec.paint === 'off' ? 0 : spec.paint === 'pair' && prior ? 2 : 1;
  return {
    matched: true,
    reason,
    text,
    marks,
    source: simulated
      ? 'Sensor simulado · Muestra horaria de Lignia'
      : 'Histórico mensual · Fernández Cea, 2026 · Tabla 3.27, PDF 64',
    delta: change,
  };
}
export function allowedStyle(spec: SkillSpec, role: Role, charts: SkillBook['charts']) {
  return (
    role === 'admin' ||
    ((role === 'operator' || role === 'manager') && (spec.paint === 'off' || charts?.[role] === true))
  );
}
export function runSkill(
  book: SkillBook | undefined,
  s: CanvasState,
  c: Catalog,
  role: Role,
  connected: boolean,
  sharing: boolean,
  now = Date.now(),
) {
  if (
    !book?.enabled ||
    book.role !== role ||
    !connected ||
    sharing ||
    (role !== 'operator' && role !== 'manager' && role !== 'admin')
  )
    return null;
  const entry = book.entries.find((v) => v.id === book.active);
  if (
    !entry ||
    !parseSpec(entry.spec) ||
    !allowedStyle(entry.spec, role, book.charts) ||
    !['private', 'pending', 'published'].includes(entry.stage) ||
    (!entry.mine && (entry.stage !== 'published' || entry.audience !== role)) ||
    (entry.stage === 'published' && (!entry.until || entry.until <= now))
  )
    return null;
  const input = visibleInput(s, c, entry.spec, role);
  return { entry, reading: interpret(entry.spec, input) };
}
export const isReadingRequest = (q: string) =>
  /^(?:dot[ ,]+)?(?:(?:lee|dame|muestra|ejecuta) )?mi (?:relevo|lectura|skill)[.!?]*$/i.test(q.trim());

// A request to create a skill must never fall through to a dashboard command.
export function isSkillRequest(q: string) {
  const t = q
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return (
    /\b(?:skills?|esquils?|habilidad(?:es)?|personaliza(?:r)? (?:mi |el )?dot)\b/.test(t) ||
    (/\b(?:cuando|si|cada vez que)\b/.test(t) &&
      /\b(?:destaca\w*|resalta\w*|marca\w*|subraya\w*|pinta\w*|ilumina\w*)\b/.test(t))
  );
}
