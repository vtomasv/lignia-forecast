// Todas las tarifas se expresan en USD. Los tokens son medias por llamada, incluidos tokens de razonamiento facturables.
export const defaults = {
  people: 500,
  turns: 20,
  days: 20,
  modelShare: 40,
  calls: 1,
  input: 3000,
  prefix: 1800,
  readPct: (100 * 5) / 6,
  output: 500,
  normal: 0.1,
  read: 0.01,
  write: 0.125,
  gen: 0.5,
  gpu: 1.99,
  hours: 730,
  replicas: 1,
  infra: 370,
  ops: 2,
  rate: 550,
  active: 300,
  interval: 30,
  mean: 4,
  slots: 4,
  context: 4096,
};
export const effort = [
  ['D1', 'Producto y frontend', 'Espacios por rol, privacidad del muro y foco', 3, 5],
  ['D2', 'Diseño y frontend', 'Tabla, alerta y enlace con fichas y accesibilidad', 5, 8],
  ['D3', 'Arquitectura y Phi', 'Manifiesto, adaptadores, negociación y segundo producto', 6, 10],
  ['D4', 'API y datos', 'Contexto canónico, identidad de lectura y concurrencia', 5, 8],
  ['D5', 'Frontend y API', 'Enlaces seguros, reanudación e historia privada', 4, 7],
  ['D7', 'UX y calidad', 'Aclaración, errores, espera, evaluación y feedback', 5, 8],
  ['Común', 'Plataforma', 'Coordinador, cuotas y caché exacta por usuario', 8, 13],
  ['Común', 'SRE y calidad', 'Trazas, carga, controles de acceso y reversión', 5, 8],
  ['D2', 'Frontend', 'Botón y tarjeta tras verificar identidad en W4', 3, 5],
  ['D6', 'Seguridad y Phi', 'Acuse transaccional, deduplicación y recuperación', 6, 10],
];
export function costs(override = {}) {
  const x = { ...defaults, ...override };
  const prefix = Math.min(x.input, x.prefix),
    hit = (prefix * x.readPct) / 100,
    write = prefix - hit;
  const total = x.people * x.turns * x.days,
    ext = ((total * x.modelShare) / 100) * x.calls;
  const fullUnit = (x.normal * x.input + x.gen * x.output) / 1e6;
  const unit = ((x.input - prefix) * x.normal + hit * x.read + write * x.write + x.output * x.gen) / 1e6;
  const infer = ext * unit,
    gpu = x.gpu * x.hours * x.replicas,
    common = x.infra + x.ops * x.rate;
  const spend = common + infer,
    gpuTotal = common + gpu + x.rate;
  const rate = x.active / x.interval,
    means = rate * x.mean;
  const bytes = 2 * 36 * 8 * 128 * 2;
  const days = (ar, j) => ar.reduce((s, r) => s + r[j], 0),
    first = effort.slice(0, 8);
  const min = days(effort, 3),
    max = days(effort, 4);
  return {
    total,
    ext,
    hit,
    write,
    unit,
    fullUnit,
    all: total * fullUnit,
    routed: ext * fullUnit,
    infer,
    gpu,
    common,
    spend,
    gpuTotal,
    per1000: total ? (1000 * spend) / total : 0,
    breakEven: unit > 0 ? gpu / unit : null,
    gpuFullBreakEven: unit > 0 ? (gpu + x.rate) / unit : null,
    rate,
    means,
    modelRate: ((rate * x.modelShare) / 100) * x.calls,
    kvMiB: (bytes * x.context) / 2 ** 20,
    kvGiB32: (bytes * x.context * 32) / 2 ** 30,
    readDays: [days(first, 3), days(first, 4)],
    days: [min, max],
    build: [min * x.rate, max * x.rate],
    year: [min * x.rate + spend * 12, max * x.rate + spend * 12],
  };
}
// Modelo de admisión no expropiativo. El servicio fijo representa un turno de aplicación, no una GPU.
export function admission(fair = false, slots = 4, aCount = 24, bCount = 12) {
  const jobs = [
    ...Array.from({ length: aCount }, (_, id) => ({ team: 'A', at: 0, service: 2000, id })),
    ...Array.from({ length: bCount }, (_, id) => ({ team: 'B', at: 100, service: 400, id })),
  ];
  const free = Array(slots).fill(0),
    done = [];
  let next = 'A';
  while (jobs.length) {
    const i = free.indexOf(Math.min(...free));
    const now = Math.max(free[i], jobs[0].at);
    let j = fair ? jobs.findIndex((job) => job.at <= now && job.team === next) : 0;
    const job = jobs.splice(j === -1 ? 0 : j, 1)[0];
    next = job.team === 'A' ? 'B' : 'A';
    free[i] = now + job.service;
    done.push({ ...job, lane: i, start: now, end: free[i], wait: now - job.at });
  }
  const pct = (team) => {
    const q = done
      .filter((j) => j.team === team)
      .map((j) => j.wait)
      .sort((a, b) => a - b);
    return q[Math.ceil(0.95 * q.length) - 1];
  };
  return { jobs: done, a95: pct('A'), b95: pct('B'), end: Math.max(...free) };
}
