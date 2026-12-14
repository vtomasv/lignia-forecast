export const sensors = Array.from({ length: 48 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`);
export function neighborsOf(sensor: string) {
  const distance = (id: string) => Math.abs(Number(id.slice(1)) - Number(sensor.slice(1)));
  return sensors
    .filter((id) => id !== sensor)
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, 3)
    .sort();
}
export const num = (value: number, digits = 1) =>
  new Intl.NumberFormat('es-CL', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(
    value,
  );
export const exact = (n: number) => num(n, Number.isInteger(n) ? 0 : 1);
export function reading(sensor: string, hour: number): number {
  const id = Number(sensor.slice(1));
  if (id === 31) {
    const drift = Math.max(0, hour + 29 / 3) * (10.82 / (29 / 3));
    return 70.08 + drift + Math.sin(hour * 9.2) * 0.16 + Math.sin(hour * 21) * 0.1;
  }
  const base = 68 + ((id * 17) % 140) / 10;
  return (
    base +
    Math.sin(hour * 0.52 + id) * 0.4 +
    Math.sin(hour * 6.4 + id * 2) * 0.16 +
    Math.sin(hour * 14 + id) * 0.09
  );
}
export const current = (sensor: string) => (sensor === 'S31' ? 80.9 : reading(sensor, 0));
export function prediction(sensor: string, hour: number, scenario = 'baseline') {
  const now = current(sensor);
  if (sensor !== 'S31') return now + Math.sin(hour * 0.4) * 0.3;
  if (scenario === 'now')
    return hour < 0.5 ? now + hour * 2.2 : 82 - (1 - Math.exp(-(hour - 0.5) * 0.55)) * 6;
  if (scenario === 'later')
    return hour < 1.25 ? now + hour * 2.24 : 83.7 - (1 - Math.exp(-(hour - 1.25) * 0.5)) * 7;
  return now + hour * (4.1 / (11 / 6));
}
export const hourLabel = (h: number) => {
  const minutes = ((Math.round(h * 60) % 1440) + 1440) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};
export function forecastQuantile(sensor: string, hour: number, quantile: number) {
  if (sensor !== 'S31') return prediction(sensor, hour) + (quantile - 0.5) * hour * 0.625;
  const slope = quantile === 0.1 ? 4.1 / (17 / 6) : quantile === 0.9 ? 4.1 / (7 / 6) : 4.1 / (11 / 6);
  return current(sensor) + hour * slope;
}
export const series = (sensor: string, history = 12, step = 1 / 6) =>
  Array.from({ length: Math.round(history / step) + 1 }, (_, i) => ({
    hour: -history + i * step,
    value: reading(sensor, -history + i * step),
  }));
// Fixed earlier simulation, anchored at its forecast of 84.6 at midnight.
// The 20:00 issue is evaluated against the 24 subsequent ten-minute readings.
export const priorS31 = (hour: number) => 84.6 + 1.12 * hour;
const previousSamples = series('S31', 4).slice(1);
export const priorCheck = {
  issuedAt: '20:00',
  samples: previousSamples.length,
  sampleMinutes: 10,
  estimate: priorS31(0),
  actual: current('S31'),
  mae: Number(
    (
      previousSamples.reduce((sum, { hour, value }) => sum + Math.abs(priorS31(hour) - value), 0) /
      previousSamples.length
    ).toFixed(1),
  ),
};
export function cardData(sensor = 'S31', horizon = 6, scenario = 'baseline', view = 'forecast') {
  const risk = sensor === 'S31';
  return {
    card: `forecast.${sensor}`,
    simulation: true,
    view,
    selectedScenario: scenario,
    unit: 'índice operacional',
    now: { time: '00:00', value: current(sensor) },
    limit: 85,
    forecast: {
      horizonHours: horizon,
      p10: forecastQuantile(sensor, horizon, 0.1),
      p50: forecastQuantile(sensor, horizon, 0.5),
      p90: forecastQuantile(sensor, horizon, 0.9),
      coverage: 0.8,
      crossing: risk ? { p10: '01:10', p50: '01:50', p90: '02:50', before0300: 19, scenarios: 20 } : null,
    },
    model: risk
      ? { name: 'Deriva v1', fitSince: '14:20', backtestMAE: priorCheck.mae, previous: priorCheck }
      : { name: 'Estabilidad v1', fitSince: '12:00', backtestMAE: 0.4 },
    scenarios: risk ? { now: { max: 82, margin: 3 }, later: { max: 83.7, margin: 1.3 } } : null,
    source: 'Datos sintéticos para la charla CMPC · no corresponden a operación real',
  };
}

export function canvasData(state: {
  view: string;
  sensor: string;
  horizon: number;
  history: number;
  scenario: string;
  waterTarget: number;
  pulseMode: string;
}) {
  if (state.view === 'water')
    return {
      card: 'water.line2',
      simulation: true,
      baseline: 100,
      current: 82.5,
      target: state.waterTarget,
      originalTarget: 75,
      originalGoalProgress: 0.7,
      levers: [
        { action: 'Recircular agua de proceso', effect: -3.2, cost: 'bajo' },
        { action: 'Detectar fugas', effect: -2.5, cost: 'medio' },
        { action: 'Optimizar lavado', effect: -1.8, cost: 'medio' },
      ],
      effectUncertainty: 0.8,
    };
  if (state.view === 'pulse')
    return {
      card: 'pulse.line2',
      simulation: true,
      historyHours: 12,
      mode: state.pulseMode,
      sensors: sensors.map((id) => ({
        id,
        current: current(id),
        status: id === 'S31' ? 'drift' : 'stable',
        since: id === 'S31' ? '14:20' : null,
      })),
    };
  if (state.view === 'production')
    return {
      card: 'production.line2',
      simulation: true,
      shift: 'noche',
      productionImpactPercent: -6.4,
      equipment: ['Bomba 1', 'Bomba 2', 'Bomba 3', 'Secador'].map((name) => ({
        name,
        availability: name === 'Bomba 3' ? 0.889 : 1,
        stop: name === 'Bomba 3' ? { start: '03:10', end: '03:50', minutes: 40 } : null,
      })),
    };
  return cardData(state.sensor, state.horizon, state.scenario, state.view);
}
