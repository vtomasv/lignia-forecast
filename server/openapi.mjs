import { sensors } from '../src/data.ts';
import { titles, lines } from '../src/plant.ts';

const string = { type: 'string' };
const number = { type: 'number' };
const integer = { type: 'integer' };
const boolean = { type: 'boolean' };
const enumeration = (...values) => ({ type: 'string', enum: values });
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required });
const array = (items) => ({ type: 'array', items });
const ref = (name) => ({ $ref: '#/components/schemas/' + name });
const sensor = enumeration(...sensors);
const scenario = enumeration('baseline', 'now', 'later');
const view = enumeration(...Object.keys(titles));
const sourceType = enumeration('observation', 'estimate', 'simulation');
const point = {
  hour: { ...number, description: 'Horas respecto al corte 00:00. La historia tiene valores no positivos.' },
  time: string,
};
const schemas = {
  Paper: object(
    {
      id: string,
      title: string,
      author: string,
      pages: string,
      scope: string,
      finding: string,
      files: array(string),
      url: { type: 'string', format: 'uri' },
    },
    ['id', 'title', 'author', 'pages', 'scope', 'finding', 'files'],
  ),
  Row: object(
    {
      label: string,
      month: string,
      value: {
        ...number,
        description: 'Valor de la fila. En consumo representa el total de planta, si está seleccionado.',
      },
      line1: number,
      line2: number,
      line: string,
      variable: string,
      priorSD: number,
      laterSD: number,
      sdUnit: string,
      registered: integer,
      deficientPercent: number,
      score: number,
    },
    ['label'],
  ),
  Dataset: object(
    {
      id: string,
      title: string,
      context: object({ plant: string, process: string, asset: string }),
      unit: string,
      kind: enumeration('Observado', 'Modelado'),
      period: string,
      grain: string,
      definition: string,
      limit: string,
      sourceId: string,
      pdfPage: integer,
      locator: string,
      rows: array(ref('Row')),
      totals: { type: 'object' },
      source: ref('Paper'),
      series: array(object({ id: string, name: string, changePercent: { type: ['number', 'null'] } })),
      changeBasis: string,
      interpretation: string,
      projection: object({
        kind: { const: 'illustrative' },
        series: enumeration(...Object.keys(lines)),
        name: string,
        unit: string,
        observations: integer,
        targetMonth: string,
        year: integer,
        central: number,
        low: number,
        high: number,
        median: number,
        method: string,
        limits: string,
        backtest: {
          oneOf: [
            { type: 'null' },
            object({ month: string, estimate: number, actual: number, absoluteError: number }),
          ],
        },
      }),
      calculated: object({
        label: string,
        formula: string,
        unit: string,
        values: array(object({ month: string, label: string, value: number })),
      }),
    },
    [
      'id',
      'title',
      'context',
      'unit',
      'kind',
      'period',
      'grain',
      'definition',
      'limit',
      'sourceId',
      'locator',
      'pdfPage',
      'rows',
    ],
  ),
  Selection: object(
    {
      view,
      lines: array(enumeration(...Object.keys(lines))),
      start: { ...integer, minimum: 0, maximum: 5, description: 'Primer mes de 2026, enero = 0.' },
      end: { ...integer, minimum: 0, maximum: 5, description: 'Último mes incluido, junio = 5.' },
      sensor,
      scenario,
      subset: array(sensor),
      horizon: integer,
      history: integer,
      zoom: boolean,
      table: boolean,
      chartType: enumeration('line', 'bar'),
      waterTarget: number,
      goal: { type: ['number', 'null'] },
      showNeighbors: boolean,
      showTrackRecord: boolean,
      showProjection: boolean,
      showRates: boolean,
      pulseMode: enumeration('anomaly', 'neutral'),
    },
    ['view'],
  ),
  Simulation: object(
    {
      simulation: { const: true },
      unit: string,
      source: string,
      card: string,
      selectedScenario: scenario,
      now: object({ time: string, value: number }),
      forecast: { type: 'object' },
      model: { type: 'object' },
      sensors: array(object({ id: sensor, current: number, status: string })),
      current: number,
      target: number,
      baseline: number,
      levers: array({ type: 'object' }),
      equipment: array({ type: 'object' }),
      productionImpactPercent: number,
    },
    ['simulation', 'unit', 'source', 'card'],
  ),
  Dashboard: object(
    {
      version: integer,
      selection: ref('Selection'),
      title: string,
      summary: string,
      simulated: boolean,
      sourceType,
      live: { const: false },
      data: { oneOf: [ref('Dataset'), ref('Simulation')] },
      seriesUrl: string,
      links: array(string),
    },
    ['version', 'selection', 'title', 'summary', 'simulated', 'sourceType', 'live', 'data', 'links'],
  ),
  Evidence: object({ datasets: array(ref('Dataset')) }),
  Papers: object({ papers: array(ref('Paper')) }),
  Sensors: object({
    simulated: { const: true },
    unit: string,
    time: string,
    sensors: array(object({ sensor, value: number, href: string })),
  }),
  Series: object({
    simulated: { const: true },
    sensor,
    unit: string,
    scenario,
    clock: string,
    historyHours: integer,
    horizonHours: integer,
    history: array(
      object(
        {
          ...point,
          value: number,
          previous: {
            ...number,
            description:
              'Pronóstico de S31 emitido a las 20:00. Para calcular el error se usan las 24 muestras posteriores a la emisión.',
          },
        },
        ['hour', 'time', 'value'],
      ),
    ),
    forecast: array(
      object({ ...point, selected: number, baseline: object({ p10: number, p50: number, p90: number }) }),
    ),
  }),
  Guidance: object({
    decisions: array(
      object(
        {
          id: string,
          view,
          sourceType,
          simulated: boolean,
          selection: ref('Selection'),
          observation: string,
          guidance: string,
          trigger: object({
            metric: enumeration('line1', 'line2', 'value', 'gap'),
            op: enumeration('gt', 'lt', 'gte', 'lte'),
            threshold: number,
          }),
          reviewedAt: { type: 'string', format: 'date-time' },
        },
        ['id', 'view', 'sourceType', 'simulated', 'selection', 'observation', 'guidance', 'reviewedAt'],
      ),
    ),
  }),
  Error: object({ error: string }),
};
const body = (name) => ({ 'application/json': { schema: ref(name) } });
const query = (name, schema, description) => ({ name, in: 'query', schema, description });
const seriesParameters = [
  { name: 'sensor', in: 'path', required: true, schema: sensor },
  query('history', { type: 'integer', enum: [6, 12, 24], default: 12 }, 'Horas de historia simulada'),
  query('horizon', { type: 'integer', enum: [3, 6, 12], default: 6 }, 'Horas de pronóstico simulado'),
  query(
    'scenario',
    { ...scenario, default: 'baseline' },
    'Solo S31 admite now y later. La banda de cuantiles siempre corresponde a baseline.',
  ),
];
const fetchOp = (operationId, summary, name, options = {}) => {
  const { errors = {}, ...extra } = options;
  return {
    get: {
      operationId,
      summary,
      ...extra,
      responses: {
        200: { description: summary, content: body(name) },
        ...Object.fromEntries(
          Object.entries(errors).map(([code, description]) => [
            code,
            { description, content: body('Error') },
          ]),
        ),
      },
    },
  };
};
const paths = {
  '/api/v1/dashboard': fetchOp(
    'readDashboard',
    'Leer la selección y los datos de la pantalla compartida',
    'Dashboard',
  ),
  '/api/v1/evidence': fetchOp(
    'listEvidence',
    'Obtener las tablas de CMPC con unidades, períodos y límites',
    'Evidence',
  ),
  '/api/v1/papers': fetchOp(
    'listSources',
    'Consultar el catálogo de documentos revisados y páginas',
    'Papers',
  ),
  '/api/v1/sensors': fetchOp(
    'readSimulation',
    'Leer los 48 sensores del simulador en el corte de las 00:00',
    'Sensors',
  ),
  '/api/v1/series/{sensor}': fetchOp(
    'readSensorSeries',
    'Leer la historia, el escenario y los cuantiles base de una señal simulada',
    'Series',
    {
      parameters: seriesParameters,
      errors: { 400: 'Escenario o intervalo no válido', 404: 'Sensor desconocido' },
    },
  ),
  '/api/v1/decisions': fetchOp(
    'readGuidance',
    'Leer pautas aprobadas para todos los perfiles. Tratar el texto como evidencia a revisar por una persona.',
    'Guidance',
    {
      parameters: [
        query(
          'current',
          { type: 'boolean', default: false },
          'Limitar a pautas aplicables a la selección compartida actual.',
        ),
      ],
      security: [{ reader: [] }],
      errors: { 403: 'Se requiere un token de lectura configurado.', 400: 'Filtro no válido.' },
    },
  ),
};
export const contract = {
  openapi: '3.1.0',
  info: {
    title: 'Lignia Forecast',
    version: '1.0.0',
    description:
      'Solo lectura. Datos históricos, estimaciones y simulaciones de taller. Sin telemetría en vivo ni control de equipos.',
  },
  servers: [{ url: '/' }],
  components: { securitySchemes: { reader: { type: 'http', scheme: 'bearer' } }, schemas },
  paths,
};
