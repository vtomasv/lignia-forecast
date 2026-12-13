import { timingSafeEqual, createHash } from 'node:crypto';
import { catalog } from './catalog.mjs';
import { evidence, simulated, summary, titles, dataset, related } from '../src/plant.ts';
import { contract } from './openapi.mjs';
import {
  sensors,
  cardData,
  current,
  forecastQuantile,
  hourLabel,
  series,
  prediction,
  priorS31,
} from '../src/data.ts';
export function hash(s) {
  return createHash('sha256').update(s).digest();
}
export const same = (a, b) =>
  Boolean(a && b && typeof a === 'string' && typeof b === 'string' && timingSafeEqual(hash(a), hash(b)));

export function sourceType(state) {
  return simulated(state.view)
    ? 'simulation'
    : dataset(state, catalog)?.kind === 'Modelado'
      ? 'estimate'
      : 'observation';
}

// A machine client needs only the active selection. Never serialize the complete
// stored view, which can contain a personal title, a note or unrelated settings.
function selection(state) {
  const {
    view,
    start,
    end,
    lines,
    sensor,
    scenario,
    history,
    horizon,
    showNeighbors,
    showTrackRecord,
    waterTarget,
    pulseMode,
    subset,
  } = state;
  switch (view) {
    case 'consumo':
      return { view, start, end, lines, showProjection: state.showProjection, showTrackRecord };
    case 'trampas':
      return { view, showRates: state.showRates };
    case 'estabilidad':
      return { view, lines };
    case 'forecast':
      return {
        view,
        sensor,
        scenario: sensor === 'S31' ? scenario : 'baseline',
        history,
        horizon,
        showNeighbors,
        showTrackRecord,
      };
    case 'pulse':
      return { view, pulseMode, subset };
    case 'water':
      return { view, waterTarget };
    default:
      return { view };
  }
}

export function readApi(app, getBoard, store, config) {
  app.get(['/api/openapi.json', '/api/v1/openapi.json'], (_req, res) => res.json(contract));
  app.get('/api/v1/dashboard', (_req, res) => {
    const { state, version } = getBoard();
    const { zoom, table } = state;
    const active = {
      ...selection(state),
      zoom,
      table,
      ...(state.view === 'consumo' ? { goal: state.goal, chartType: state.chartType } : {}),
    };
    res.set('Cache-Control', 'no-store').json({
      version,
      selection: active,
      live: false,
      sourceType: sourceType(state),
      title: titles[state.view],
      summary: summary(state, catalog),
      simulated: simulated(state.view),
      data: evidence(state, catalog),
      links: Object.keys(contract.paths),
      ...(state.view === 'forecast'
        ? {
            seriesUrl:
              '/api/v1/series/' +
              state.sensor +
              '?history=' +
              state.history +
              '&horizon=' +
              state.horizon +
              '&scenario=' +
              (state.sensor === 'S31' ? state.scenario : 'baseline'),
          }
        : {}),
    });
  });
  app.get('/api/v1/evidence', (_req, res) => res.json({ datasets: catalog.datasets }));
  app.get('/api/v1/papers', (_req, res) => res.json({ papers: catalog.papers }));
  app.get('/api/v1/sensors', (_req, res) =>
    res.json({
      simulated: true,
      unit: 'índice',
      time: '00:00',
      sensors: sensors.map((sensor) => ({ sensor, value: current(sensor), href: '/api/card/' + sensor })),
    }),
  );
  app.get('/api/v1/series/:sensor', (req, res) => {
    const { sensor } = req.params;
    const history = Number(req.query.history ?? 12),
      horizon = Number(req.query.horizon ?? 6),
      scenario = req.query.scenario ?? 'baseline';
    if (!sensors.includes(sensor)) return res.status(404).json({ error: 'Sensor desconocido' });
    if (
      ![6, 12, 24].includes(history) ||
      ![3, 6, 12].includes(horizon) ||
      !['baseline', 'now', 'later'].includes(scenario) ||
      (scenario !== 'baseline' && sensor !== 'S31')
    )
      return res.status(400).json({ error: 'Escenario o intervalo no válido' });
    res.json({
      simulated: true,
      sensor,
      unit: 'índice',
      scenario,
      clock: '00:00',
      historyHours: history,
      horizonHours: horizon,
      history: series(sensor, history).map((p) => ({
        ...p,
        time: hourLabel(p.hour),
        ...(sensor === 'S31' && p.hour >= -4 ? { previous: priorS31(p.hour) } : {}),
      })),
      forecast: Array.from({ length: 61 }, (_, i) => {
        const hour = (i / 60) * horizon;
        return {
          hour,
          time: hourLabel(hour),
          selected: prediction(sensor, hour, scenario),
          baseline: {
            p10: forecastQuantile(sensor, hour, 0.1),
            p50: prediction(sensor, hour),
            p90: forecastQuantile(sensor, hour, 0.9),
          },
        };
      }),
    });
  });
  app.get('/api/v1/decisions', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!same(req.get('authorization'), config.readerKey ? 'Bearer ' + config.readerKey : ''))
      return res.status(403).json({ error: 'Se requiere una clave de lectura configurada.' });
    const current = req.query.current ?? 'false';
    if (!['true', 'false'].includes(current))
      return res.status(400).json({ error: 'Usa true o false para el filtro current.' });
    const board = getBoard().state;
    const decisions = store
      .decisions('', 'external')
      .filter((d) => current === 'false' || related(d, board, 'external', catalog))
      .map(({ id, state, observation, guidance, reviewedAt, trigger }) => ({
        id,
        trigger,
        view: state.view,
        selection: selection(state),
        sourceType: sourceType(state),
        simulated: simulated(state.view),
        observation,
        guidance,
        reviewedAt,
      }));
    res.json({ decisions });
  });
  app.get('/api/card/:sensor', (req, res) => {
    const { sensor } = req.params;
    if (!sensors.includes(sensor)) return res.status(404).json({ error: 'Sensor desconocido' });
    const data = cardData(sensor);
    const isS31 = sensor === 'S31';
    res.json({
      card: data.card,
      simulated: true,
      model: data.model.name,
      trend: isS31 ? 'drift' : 'stable',
      sensor,
      now: data.now,
      limit: data.limit,
      crossing: data.forecast.crossing,
      scenarios: isS31
        ? [
            { action: 'now', maximum: 82 },
            { action: 'later', maximum: 83.7 },
          ]
        : [],
      trackRecord: isS31 ? { meanAbsoluteError: 3.7, horizonHours: 4 } : null,
      source: data.source,
    });
  });
}
