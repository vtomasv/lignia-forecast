import { buildResponse, parseExplicitIntent, normalize } from '../src/ai/intents.mjs';
import {
  validPatch,
  steamOutlook,
  months,
  titles,
  summary,
  nextStep,
  simulated,
  dataset,
  measure,
  roles,
} from '../src/plant.ts';
import { num, sensors, prediction, priorS31, reading, forecastQuantile } from '../src/data.ts';
import { resolveSteam } from './steam-selection.mjs';
import { catalog } from './catalog.mjs';

// Resolve explicit spoken filters and watch conditions even without a model.
// A question may consult a different period without changing a shared screen.
const numberWords = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  diez: 10,
  quince: 15,
  veinte: 20,
  treinta: 30,
  cuarenta: 40,
};
const durations = { segundo: 1000, minuto: 60000, hora: 3600000, dia: 86400000 };
const defaultThreshold = { line1: 950, line2: 1100, value: 1000, gap: 100, traps: 10, water: 75, sensor: 85 };

function reminderTime(n) {
  const time = n
    .replace('media hora', '30 minutos')
    .match(/(?:en|dentro de)\s*(\d+|[a-z]+)\s*(segundo|minuto|hora|dia)/);
  if (!time) return 0;
  const amount = Number(time[1]) || numberWords[time[1]];
  return amount ? Date.now() + amount * durations[time[2]] : 0;
}

const operators = [
  ['gte', /mayor (?:o )?igual (?:a )?|al menos |(?:alcanc[ea]|lleg[ae] a|desde) /],
  ['lte', /menor (?:o )?igual (?:a )?|a lo (?:mas|sumo) |como maximo /],
  ['lt', /(?:menor (?:a|que)|baj[ae] de|inferior a|menos de|por debajo de) /],
  ['gt', /(?:super[ae]|mayor (?:a|que)|sobre|pase de|exced[ae]|mas de|superior a|por encima de) /],
];
function numericCondition(n) {
  for (const [op, regex] of operators) {
    const operator = regex.exec(n);
    if (!operator) continue;
    const raw = n.slice(operator.index + operator[0].length).match(/^\s*(?:los |las )?(-?\d+(?:[.,]\d+)*)/);
    if (!raw) continue;
    const threshold = Number(raw[1].replace(/\.(?=\d{3}(?:,|\.|$))/g, '').replace(',', '.'));
    if (Number.isFinite(threshold)) return { op, threshold };
  }
  return null;
}
function viewFor(n) {
  if (/trampa|catastro/.test(n) && !/recambio/.test(n)) return 'trampas';
  if (/estabilidad|dispersion|recambio/.test(n)) return 'estabilidad';
  if (/potencial|aislacion|mantos/.test(n)) return 'potencial';
  if (/formacion|entrenamiento|tpm/.test(n)) return 'formacion';
  if (/vapor|chapa|semestre|trimestre/.test(n)) return 'consumo';
}
function proposedRule(n, state, selection) {
  const due = reminderTime(n);
  const condition = numericCondition(n);
  const view =
    viewFor(n) ||
    (/pronostico/.test(n)
      ? 'forecast'
      : /sensores/.test(n)
        ? 'pulse'
        : /produccion/.test(n)
          ? 'production'
          : /agua/.test(n)
            ? 'water'
            : state.view);
  const showView = !condition && /cuando.*(?:muestre|aparezca|cambie|pantalla|vista|abran)/.test(n);
  const metric = due
    ? 'timer'
    : showView
      ? 'view'
      : /alerta.*s\s*31/.test(n)
        ? 'alert'
        : /brecha|diferencia/.test(n)
          ? 'gap'
          : /trampa/.test(n)
            ? 'traps'
            : /agua/.test(n)
              ? 'water'
              : /\bs\s*31\b/.test(n)
                ? 'sensor'
                : selection?.length === 1
                  ? selection[0]
                  : /linea (?:1|uno)/.test(n)
                    ? 'line1'
                    : /total/.test(n)
                      ? 'value'
                      : /linea (?:2|dos)/.test(n)
                        ? 'line2'
                        : /vapor/.test(n) || (condition && state.view === 'consumo')
                          ? state.lines[0]
                          : 'view';
  const action = /tarea|actividad/.test(n) ? 'task' : /analisis|informe|resumen/.test(n) ? 'brief' : 'notify';
  const target =
    {
      line1: 'Línea 1',
      line2: 'Línea 2',
      gap: 'la brecha entre líneas',
      sensor: 'el pronóstico de S31',
      traps: 'el catastro de trampas',
      water: 'la meta de agua',
      value: 'el consumo total de vapor',
    }[metric] || titles[view].toLowerCase();
  return {
    draft: {
      metric,
      op: condition?.op || 'gte',
      view,
      threshold: condition?.threshold ?? defaultThreshold[metric] ?? 0,
      action,
      text: 'Revisar ' + target + ' con el turno.',
      due,
    },
    exactCondition: !!condition,
    exactAction: action !== 'notify',
  };
}

const namedPapers = [
  ['pacifico', /pacifico|aspen|dmc3/],
  ['capacity', /capacity|aserrio|remanufactura/],
  ['santafe', /nanofibr|santa fe/],
  ['zhang', /kappa|zhang/],
  ['lignina', /lignina|hubtec|fenolica/],
  ['arauco', /arauco|cerrado brasil/],
  ['retail', /prophet|xgboost|lstm|minorista/],
  ['formin', /formin|transporte forestal/],
  ['atzl', /atzl|cadena forestal/],
  ['tolvanen', /savonlinna|taller papelero/],
  ['textil', /textil/],
  ['bi', /industria 4\.0|bordeleau/],
  ['operaciones', /akter|kudapa|ia integrada/],
  ['retos', /bibliometric|mishra/],
  ['ciclo', /ciclo de vida|mecanizado/],
];
const words = (text) =>
  new Set(
    normalize(text)
      .split(/[^a-z0-9]/)
      .filter(
        (word) =>
          word.length > 3 &&
          !/^\d+$/.test(word) &&
          ![
            'para',
            'sobre',
            'que',
            'datos',
            'cmpc',
            'entre',
            'planta',
            'estudio',
            'tesis',
            'dice',
            'paper',
            'fuente',
            'caso',
            'resultados',
            'esta',
            'tiene',
            'cual',
            'como',
            'quien',
          ].includes(word),
      ),
  );
const index = catalog.papers.map((p) => ({
  paper: p,
  by: words(p.author),
  terms: words(p.title + ' ' + p.finding),
}));
function publication(n) {
  const named = namedPapers.find(([, regex]) => regex.test(n));
  if (named) return catalog.papers.find((p) => p.id === named[0]);
  const query = words(n);
  const cite =
    /fuente|tesis|paper|autor|estudio|evidencia|investigacion|trabajo|publicacion|documento|memoria|informe/.test(
      n,
    );
  let best = 0,
    match;
  for (const { paper, by, terms } of index) {
    let score = 0;
    for (const term of query) score += by.has(term) ? 5 : cite && terms.has(term) ? 1 : 0;
    if (score > best) {
      best = score;
      match = paper;
    }
  }
  return best >= 2 ? match : undefined;
}

const projectionWords =
  /proyec|pronostico|pronostica|proximo mes|mes siguiente|(?:que pasaria en|escenario (?:de|para)) (?:julio|vapor)/;
const previousForecast =
  /(?:pronostico|prevision|proyeccion|estimacion) (?:anterior|previa|previo|de las 20)|error (?:del|de la) (?:modelo|pronostico|prevision)/;
function clockFilters(n) {
  const normalized = n.replace(
    /\b(tres|seis|doce|veinticuatro)\b/g,
    (w) => ({ tres: '3', seis: '6', doce: '12', veinticuatro: '24' })[w],
  );
  const history =
    normalized.match(/(?:ultimas|historia(?: de)?|historial(?: de)?)\s*(6|12|24)\b/) ||
    normalized.match(/\b(6|12|24)\s*(?:h(?:oras?)? )?de histo/);
  const horizon =
    normalized.match(/(?:proximas|horizonte(?: de| a)?|pronostico a)\s*(3|6|12)\b/) ||
    normalized.match(/\b(3|6|12)\s*(?:h(?:oras?)? )?de (?:pronostico|horizonte)/);
  return {
    ...(history ? { history: Number(history[1]) } : {}),
    ...(horizon ? { horizon: Number(horizon[1]) } : {}),
  };
}
function recommendation(state, role, n) {
  const data = dataset(state, catalog);
  if (state.view === 'forecast' && previousForecast.test(n)) {
    if (state.sensor !== 'S31')
      return (
        'El historial de ' +
        state.sensor +
        ' tiene un error medio de 0,4 puntos en la simulación. La curva anterior solo está disponible para S31.'
      );
    return 'El modelo de las 20:00 sobreestimó la subida en 3,7 puntos. Pronosticó 84,6 y se observaron 80,9 en la simulación.';
  }
  if (state.view === 'consumo') {
    const rows = data.rows;
    if (previousForecast.test(n)) {
      const result = steamOutlook(state, catalog)?.backtest;
      return result
        ? 'Al reservar ' +
            result.month.toLowerCase() +
            ' para comprobar la proyección, el cálculo dio ' +
            num(result.estimate) +
            ' kg/m³ frente a ' +
            num(result.actual, 0) +
            ' observados. El error absoluto fue de ' +
            num(result.absoluteError) +
            ' kg/m³ en esa única prueba.'
        : 'La prueba retrospectiva necesita cuatro meses visibles o más.';
    }
    if (projectionWords.test(n) && state.showProjection) {
      const outlook = steamOutlook(state, catalog);
      if (!outlook)
        return 'Para proyectar un mes elige al menos tres meses de historia. Hay datos de enero a junio de 2026.';
      return (
        outlook.name +
        ' podría llegar a ' +
        num(outlook.central, Number.isInteger(outlook.central) ? 0 : 1) +
        ' kg/m³ en ' +
        outlook.targetMonth.toLowerCase() +
        ' si se repite el cambio mensual mediano. El rango ilustrativo es de ' +
        num(outlook.low, 0) +
        ' a ' +
        num(outlook.high, 0) +
        ' kg/m³. Es un escenario sin probabilidad asignada, no una medición.'
      );
    }
    if (/brecha|diferencia entre (?:las )?(?:dos )?lineas/.test(n)) {
      const gap = measure(state, catalog, 'gap');
      return (
        'En ' +
        rows[state.end].label.toLowerCase() +
        ', Línea 2 menos Línea 1 fue ' +
        num(gap, 0) +
        ' kg/m³. El cálculo usa las cifras mensuales redondeadas de la tabla 3.27.'
      );
    }
    if (/promedio|ponderad|acumulad|volumen|cuanta chapa/.test(n)) {
      if (state.start !== 0 || state.end !== 5)
        return 'La tabla 3.28 solo aporta acumulados de enero a junio. Para ponderar este intervalo faltan los volúmenes mensuales.';
      const key = state.lines.length === 1 ? state.lines[0] : 'value';
      const record = key === 'value' ? data.totals : data.totals[key];
      const locus = key === 'value' ? 'la planta' : key === 'line1' ? 'Línea 1' : 'Línea 2';
      return (
        'En el semestre, ' +
        locus +
        ' registró ' +
        num(record.steamTonnes) +
        ' t de vapor y ' +
        num(record.volumeM3) +
        ' m³ de chapa. El consumo ponderado fue ' +
        num(record.weightedKgPerM3, 0) +
        ' kg/m³.'
      );
    }
  }
  const fact = summary(state, catalog);
  if (/origen|de donde|fuente|referencia|respalda/.test(n))
    return data
      ? fact + ' ' + data.locator + ' ' + data.limit
      : 'Son datos sintéticos de Lignia. El reloj y el comportamiento de las señales son ilustrativos.';
  if (/causa|por que|motivo/.test(n) && !simulated(state.view))
    return fact + ' La evidencia disponible no determina la causa. ' + nextStep(state, role);
  return (
    fact +
    (state.proactivity !== 'low' || /recom|revis|accion|priori/.test(n) ? ' ' + nextStep(state, role) : '')
  );
}

export function command(text, state, role) {
  const n = normalize(text)
    .replace(/\bese (?=\d)/g, 's')
    .replace(/\s+/g, ' ');
  const keepView = /\b(no cambies|sin cambiar)\b/.test(n);
  if (/^(?:no |nunca )/.test(n)) return { text: recommendation(state, role, n), blocked: true };
  if (
    /\b(?:plc|dcs|apc|setpoint|consigna|deten|enciend\w*|apaga\w*|abre la valvula|ajusta la presion|activa la bomba)\b/.test(
      n,
    )
  )
    return {
      blocked: true,
      code: 'NO_ACCESS',
      text: 'Dot puede explorar el panel y preparar avisos. Las maniobras de planta están fuera de su alcance.',
    };
  const steam = resolveSteam(n, state, projectionWords.test(n) || previousForecast.test(n));
  if (steam.stop) return steam.stop;
  if (
    /avisame|notificame|programa|alertame|recuerdame|crea.*(aviso|alerta|tarea)/.test(n) ||
    (/(?:prepara|envia|crea|manda).*?(?:analisis|informe|resumen)/.test(n) &&
      (/\b(?:si|cuando)\b/.test(n) || reminderTime(n)))
  )
    return {
      text: 'Preparé un aviso personal. Revisa la condición y confirma para activarlo.',
      ...proposedRule(n, state, steam.selected),
    };
  if (/registr|anot|guardar/.test(n) && /decision|bitacora|accion/.test(n))
    return {
      text: 'Abre la bitácora para completar la acción, su resultado y la pauta para el próximo turno.',
      decision: true,
    };
  if (/ahorr.*(real|logr|obten|efectiv)|cuanto.*ahorr/.test(n))
    return {
      text: 'Estas fuentes no acreditan ahorro realizado. La tabla 3.29 estima un potencial térmico. Se necesitan mediciones posteriores comparables por volumen y receta.',
      source: 'udec',
      blocked: true,
    };
  const external = publication(n);
  if (external) return { text: external.finding, source: external.id, readOnly: true };
  if (/que puedo hacer|ayuda|que puedes hacer/.test(n))
    return {
      text: 'Puedo analizar los datos, filtrar el panel, hacer zoom, preparar avisos y recuperar pautas revisadas. Prueba «Amplía Línea 2 de abril a junio».',
      readOnly: true,
    };
  if (/permiso|privacidad|quien.*(ve|ver).*cambio|mi perfil/.test(n))
    return {
      text:
        'Tu perfil es ' +
        roles[role] +
        '. Administración dirige la pantalla de planta. Los operarios y subgerentes exploran en privado y pueden solicitar control por cinco minutos.',
      blocked: true,
    };
  const point = n.match(/^explica el punto de (s\d\d) a las (\d\d):(\d\d) en (historia|proyeccion)/);
  if (point && state.view === 'forecast' && state.sensor === point[1].toUpperCase()) {
    const hour = Number(point[2]) + Number(point[3]) / 60 - (point[4] === 'historia' ? 24 : 0);
    if (hour >= -state.history && hour <= state.horizon && Number(point[3]) < 60 && Number(point[2]) < 24) {
      const target = state.sensor;
      const value = hour < 0 ? reading(target, hour) : prediction(target, hour, state.scenario);
      const prior =
        target === 'S31' && state.showTrackRecord && hour >= -4 && hour <= 0
          ? ' El pronóstico de las 20:00 indicaba ' +
            num(priorS31(hour)) +
            ', ' +
            num(priorS31(hour) - value) +
            ' puntos por encima de la lectura.'
          : '';
      const info =
        hour <= 0
          ? (hour === 0 ? 'Es la última lectura simulada.' : 'Es un dato del historial simulado.') + prior
          : state.scenario === 'baseline'
            ? 'El 80 % central de escenarios va de ' +
              num(forecastQuantile(target, hour, 0.1)) +
              ' a ' +
              num(forecastQuantile(target, hour, 0.9)) +
              ' puntos.'
            : 'Es un escenario simulado de intervención ' +
              (state.scenario === 'now' ? 'inmediata.' : 'a la 01:00.');
      return {
        text:
          target +
          ' a las ' +
          point[2] +
          ':' +
          point[3] +
          ' marca ' +
          num(value) +
          ' puntos en la simulación. ' +
          info,
        readOnly: true,
        analysis: { view: 'forecast' },
      };
    }
  }
  const historic =
    !!steam.selected || /consumo|chapa|vapor|linea|semestre/.test(n) || state.view === 'consumo';
  const clocks = clockFilters(n);
  const signalQuery =
    /sensor|\bs\s*\d{1,2}\b|deriva|vecinos|horizonte/.test(n) || Object.keys(clocks).length > 0;
  const projection =
    historic && !signalQuery && !/agua|hora/.test(n) && projectionWords.test(n) && !previousForecast.test(n);
  const hideProjection = /ocult|sin proyec|quita|solo (?:el )?historico/.test(n);
  const july = projection && !hideProjection && /julio/.test(n);
  if (
    historic &&
    ((!july && /julio/.test(n)) ||
      /(?:agosto|septiembre|octubre|noviembre|diciembre|\b20(?!26)\d{2}\b)/.test(n)) &&
    !/recambio|tpm|formacion/.test(n)
  )
    return {
      code: 'NO_DATA',
      text: 'Solo hay consumos mensuales publicados de enero a junio de 2026.',
      source: 'udec',
      blocked: true,
    };
  const patch = {};
  const found = months.flatMap((name, i) =>
    new RegExp('\\b' + name.toLowerCase() + '\\b').test(n) ? [i] : [],
  );
  const visual =
    /zoom|amplia|agranda|acerca|pantalla completa|aleja|restaur|reduce el grafico|vista normal/.test(n);
  if (visual) patch.zoom = !/quita|salir|sal de|aleja|restaura|reduce|vista normal|sin zoom|deshaz/.test(n);
  if (/tabla|grafico|barras|curva/.test(n)) patch.table = /tabla/.test(n) && !/sin tabla/.test(n);
  if (/barras|curva|grafico de lineas/.test(n)) patch.chartType = /barras/.test(n) ? 'bar' : 'line';
  if (steam.selected) patch.lines = steam.selected;
  else if (/semestre completo|restaurar vista|todas las lineas/.test(n))
    patch.lines = ['line2', 'line1', 'value'];
  const view = viewFor(n);
  if (view) patch.view = view;
  else if (found.length || patch.lines)
    patch.view = state.view === 'estabilidad' && !found.length ? 'estabilidad' : 'consumo';
  if (found.length) {
    patch.start = found[0];
    patch.end = found.at(-1);
  } else if (/trimestre|ultimos 3 meses|ultimos tres meses/.test(n)) {
    patch.start = /primer/.test(n) ? 0 : 3;
    patch.end = patch.start + 2;
  } else if (/semestre|todos los meses|restaurar vista/.test(n)) {
    patch.start = 0;
    patch.end = 5;
  }
  if (
    (patch.view || state.view) === 'trampas' &&
    /proporcion|porcentaje|cantidad|tasas? por sector/.test(n)
  ) {
    Object.assign(patch, { view: 'trampas', showRates: !/cantidad/.test(n), table: false });
  }
  if (projection || (historic && /solo (?:el )?historico/.test(n))) {
    Object.assign(patch, {
      view: 'consumo',
      showProjection: !hideProjection,
      table: false,
      chartType: 'line',
    });
    if (july && (patch.end ?? state.end) !== 5)
      return {
        text: 'Para simular julio, selecciona un período que termine en junio y abarque al menos tres meses.',
        blocked: true,
      };
  }
  const ids = [
    ...new Set([...n.matchAll(/\b(?:s|sensor)\s*(\d{1,2})\b/g)].map((m) => 'S' + m[1].padStart(2, '0'))),
  ];
  if (/\b(?:s|sensor)\s*\d{3,}\b/.test(n) || ids.some((id) => !sensors.includes(id)))
    return {
      blocked: true,
      code: 'OUT_OF_CATALOG',
      source: 'simulator',
      text: 'El simulador incluye las señales S01 a S48.',
    };
  const explicit =
    /\b(muestr\w*|mostra\w*|ver|visualiz\w*|abre|abrir|filtra\w*|enfoca\w*|cambia\w*|quita\w*|selecciona\w*|dibuja\w*|pon|vuelve|compara|agrega\w*|oculta\w*|simula\w*|proyecta\w*|pronostica\w*)\b/.test(
      n,
    ) && !/\bque (?:muestra|muestran|indica)\b/.test(n);
  const readOnly =
    keepView ||
    (!visual &&
      !explicit &&
      !/^(?:tabla|grafico|barras|curva|zoom|solo)\b/.test(n) &&
      (/^(?:vapor|consumo|valor|linea |l\d|total|en )/.test(n) ||
        /(?:\?|¿|\b(?:como|que|por que|cuando|dime|analiza\w*|explica\w*|cuant\w*|recomienda\w*|resume\w*|resumen|estado|prioridad|informa\w*|cual\w*)\b)/.test(
          n,
        )));
  if (signalQuery && !view && !found.length && patch.lines) {
    delete patch.view;
    delete patch.lines;
  }
  let explanation;
  const simulation =
    signalQuery ||
    /sensor|\bs\s*\d|vecino|escenario|pronostico|agua|bomba|pulso|horizonte|historial/.test(n) ||
    (/produccion|interven/.test(n) && (!readOnly || /simul/.test(n)));
  if (ids.length > 1) {
    patch.view = 'pulse';
    patch.subset = ids;
  } else if (!patch.view && (simulation || (simulated(state.view) && !visual))) {
    const cmd = parseExplicitIntent(n, state);
    if (cmd) {
      if (ids[0] && ['explain', 'record', 'uncertainty'].includes(cmd.intent))
        Object.assign(patch, { view: 'forecast', sensor: ids[0] });
      if (ids[0]) cmd.sensor = ids[0];
      const reply = buildResponse(cmd, state);
      if (reply.patch) Object.assign(patch, reply.patch);
      if (['explain', 'uncertainty'].includes(cmd.intent) && !previousForecast.test(n))
        explanation = reply.text;
      if (['scenarios', 'later', 'now', 'baseline'].includes(cmd.intent) && !reply.patch)
        return { text: reply.text, readOnly: true };
      if (cmd.intent === 'pulse') patch.subset = [];
      if (
        !Object.keys(patch).length &&
        !reply.patch &&
        ['uncertainty', 'record', 'explain', 'privacy'].includes(cmd.intent)
      )
        return { text: reply.text, readOnly: true };
    } else if (ids.length === 1) {
      patch.view = 'forecast';
      patch.sensor = ids[0];
    }
  }
  if (Object.keys(clocks).length && ids.length < 2 && !view)
    Object.assign(patch, { view: 'forecast', ...clocks });
  if (patch.sensor && patch.sensor !== state.sensor && !patch.scenario) patch.scenario = 'baseline';
  if (previousForecast.test(n) && !view?.match(/trampas|estabilidad|potencial|formacion/)) {
    const monthly = !signalQuery && (state.view === 'consumo' || view === 'consumo');
    const showTrackRecord =
      !/ocult|quita|esconde|desactiv|sin (?:el |la )?(?:pronostico|prevision|proyeccion)/.test(n);
    Object.assign(patch, { view: monthly ? 'consumo' : 'forecast', showTrackRecord });
    if (monthly) Object.assign(patch, { table: false, chartType: 'line', showProjection: true });
  }
  if (Object.keys(patch).length && validPatch(patch, state)) {
    const target = { ...state, ...patch };
    return {
      text:
        steam.compare && target.view === 'consumo' && !/brecha|diferencia/.test(n)
          ? target.lines.map((key) => summary({ ...target, lines: [key] }, catalog)).join(' ')
          : explanation || recommendation(target, role, n),
      ...(readOnly ? { readOnly: true, analysis: patch } : { patch }),
    };
  }
  return {
    text: recommendation(state, role, n),
    readOnly,
    unknown: !readOnly && !/(analiz|que |estado|hola|priori|recom|decisi|accion|resum|explica)/.test(n),
  };
}
