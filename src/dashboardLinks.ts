import { initialState, titles, validPatch } from './plant.ts';
import type { CanvasState, Role, View } from './types.ts';

// Only public, portable filters. A URL never grants a role or writes to the wall.
const fields: Record<View, (keyof CanvasState)[]> = {
  consumo: ['start', 'end', 'lines', 'table', 'chartType', 'showProjection', 'showTrackRecord'],
  forecast: ['sensor', 'scenario', 'history', 'horizon', 'showTrackRecord', 'showNeighbors'],
  pulse: ['pulseMode', 'subset'],
  water: ['waterTarget'],
  production: [],
  trampas: ['showRates', 'table'],
  estabilidad: ['lines', 'table'],
  potencial: ['table'],
  formacion: ['table'],
};
export const calendarMonth = (index: number) => '2026-0' + (index + 1);
export const canExplore = (role: Role) => ['admin', 'manager', 'operator', 'viewer'].includes(role);
export const canAcknowledge = (role: Role) => ['admin', 'manager', 'operator'].includes(role);

export function destination(state: CanvasState, mode: 'join' | 'preview' | 'private' = 'private') {
  const query = new URLSearchParams();
  if (mode === 'join') query.set('join', '1');
  query.set(mode === 'preview' ? 'preview' : 'view', state.view);
  query.set('v', '1');
  query.set('zoom', String(state.zoom));
  for (const key of fields[state.view]) {
    if (key === 'start' || key === 'end')
      query.set(key === 'start' ? 'from' : 'to', calendarMonth(state[key]));
    else query.set(key, String(state[key]));
  }
  return '?' + query;
}

export type LinkResult =
  | { code: 'OK'; patch: Partial<CanvasState> }
  | { code: 'INVALID_LINK' | 'NO_ACCESS'; error: string };

export function resolveLink(search: string, role: Role, demo = false): LinkResult {
  const invalid = (key = ''): LinkResult => ({
    code: 'INVALID_LINK',
    error:
      key === 'lines'
        ? 'La línea del enlace no existe en Plywood. Elige Línea 1, Línea 2 o Total planta.'
        : ['from', 'to', 'start', 'end'].includes(key)
          ? 'El período del enlace debe estar entre enero y junio de 2026, en ese orden.'
          : 'El destino o los filtros del enlace no son válidos. Revisa la selección antes de continuar.',
  });
  if (!canExplore(role)) return { code: 'NO_ACCESS', error: 'Este perfil no puede abrir vistas personales.' };
  if (typeof search !== 'string' || search.length > 1600 || !search.startsWith('?')) return invalid();
  const p = new URLSearchParams(search);
  if ([...p.keys()].some((key) => p.getAll(key).length !== 1)) return invalid();
  const view = (p.get('preview') ?? p.get('view')) as View;
  if (
    !view ||
    !Object.hasOwn(titles, view) ||
    (p.has('preview') && (p.has('view') || p.has('join'))) ||
    (p.has('join') && p.get('join') !== '1') ||
    (p.has('v') && p.get('v') !== '1')
  )
    return invalid();
  const allowed = new Set<string>(['zoom', ...fields[view]]);
  const patch: Record<string, unknown> = { view };
  const dates = p.get('v') === '1';
  if (view === 'consumo' && dates && (!p.has('from') || !p.has('to') || !p.has('lines')))
    return invalid('from');
  for (const [key, val] of p) {
    if (['join', 'preview', 'view', 'v'].includes(key)) continue;
    if (demo && ['skills', 'tab'].includes(key)) continue;
    if (dates && view === 'consumo' && (key === 'from' || key === 'to')) {
      if (!/^2026-0[1-6]$/.test(val)) return invalid(key);
      patch[key === 'from' ? 'start' : 'end'] = Number(val.slice(-1)) - 1;
      continue;
    }
    if (!allowed.has(key) || (dates && ['start', 'end'].includes(key))) return invalid(key);
    const sample = initialState[key as keyof CanvasState];
    if (Array.isArray(sample)) patch[key] = val ? val.split(',') : [];
    else if (typeof sample === 'boolean') {
      if (val !== 'true' && val !== 'false') return invalid(key);
      patch[key] = val === 'true';
    } else if (typeof sample === 'number') {
      if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(val)) return invalid(key);
      patch[key] = Number(val);
    } else patch[key] = val;
    if (!validPatch({ [key]: patch[key] })) return invalid(key);
  }
  if (!validPatch(patch)) return invalid('from');
  return { code: 'OK', patch: patch as Partial<CanvasState> };
}
