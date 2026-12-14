import { neighborsOf } from '../data.ts';

/** Supported canvas operations. Text is treated as a request, never executable code. */
export const COMMAND_EXAMPLES = [
  { intent: 'neighbors', text: 'Agrega los sensores vecinos para compararlos en la misma escala' },
  { intent: 'neighbors', text: 'Quiero ver que pasa alrededor de este sensor' },
  { intent: 'hide_neighbors', text: 'Oculta los sensores vecinos y deja solo el principal' },
  { intent: 'pulse', text: 'Muestra todos los sensores de la planta en una vista general' },
  { intent: 'pulse', text: 'Donde esta la anomalia entre las 48 señales de la operacion' },
  { intent: 'pulse', text: 'Enseñame el panorama completo de instrumentacion' },
  { intent: 'forecast', text: 'Regresa al pronostico del sensor y su incertidumbre' },
  { intent: 'scenarios', text: 'Compara que ocurriria si intervenimos ahora o esperamos una hora' },
  { intent: 'now', text: 'Simula una intervencion inmediata para detener la deriva' },
  { intent: 'now', text: 'Frenemos el incremento de esta variable cuanto antes' },
  { intent: 'later', text: 'Que pasaria si esperamos hasta la una para actuar' },
  { intent: 'later', text: 'Podemos aplazar la correccion sesenta minutos' },
  { intent: 'baseline', text: 'Volvamos al futuro sin intervenir y mantener la operacion igual' },
  { intent: 'baseline', text: 'Quiero mantener las condiciones actuales sin tomar medidas' },
  { intent: 'explain', text: 'Por que esta subiendo S31 y que evidencia tenemos' },
  { intent: 'uncertainty', text: 'Que significa la banda verde y que tan seguros estamos' },
  { intent: 'record', text: 'Cuanto se equivoco el pronostico anterior y puedo confiar en el modelo' },
  { intent: 'water', text: 'Quiero explorar las palancas para reducir el consumo de agua' },
  { intent: 'production', text: 'Por que el turno de noche produjo menos en la linea dos' },
  { intent: 'alert', text: 'Simula que llega una alerta de riesgo a mi celular' },
  { intent: 'help', text: 'Que puedes hacer y como funciona esta demostracion' },
  { intent: 'privacy', text: 'Quien puede ver mis cambios y cuales son los permisos de mi perfil' },
];

export function normalize(text) {
  return String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function parseExplicitIntent(text, context = {}) {
  const n = normalize(text);
  if (!n) return { intent: 'help' };
  const sensorMatch = n.match(/\bs\s*0?([1-9]|[1-3]\d|4[0-8])\b/);
  const sensor = sensorMatch ? `S${String(Number(sensorMatch[1])).padStart(2, '0')}` : undefined;
  if (/\b(alerta|alertame|notificacion|notificame|avisame)\b/.test(n) && /simul|envi|lleg|recib|crea|prob|activa/.test(n)) return { intent: 'alert', sensor };
  if (/permiso|privacidad|quien.*(ve|ver)|administrador|visualizador|mi perfil|compartid/.test(n)) return { intent: 'privacy' };
  if (/\b(vecino|vecinos)\b/.test(n)) return { intent: /ocult|quit|sac|elimin|sin |remov|no (agreg|mostr|muest)/.test(n) ? 'hide_neighbors' : 'neighbors', sensor };
  if (/track.?record|historial|error.*(modelo|pronostico)|equivoc|aciert|confi(ar|anza|able)|sobreestim/.test(n)) return { intent: 'record', sensor };
  if (/incertidumbre|banda|p10|p50|p90|rango.*80|seguros|probabilidad/.test(n)) return { intent: 'uncertainty', sensor };
  if (/agua|hidric|meta.*(75|consumo|redu)|palanca/.test(n)) {
    const target = n.match(/(?:meta|objetivo|indice)(?:\s+de\s+agua)?\s*(?:de|en|a|=|:)?\s*(\d{2}(?:[.,]\d)?)/);
    return { intent: 'water', ...(target ? { waterTarget: Math.max(70, Math.min(82, Number(target[1].replace(',', '.')))) } : {}) };
  }
  if (/produccion|produjo|producir|bomba\s*3|menos.*turno|turno.*menos/.test(n)) return { intent: 'production' };
  if (/todos.*sensor|48.*sensor|sensor.*48|(?:ver|muestra|mostrar)\s+(?:los\s+)?sensores|pulso|vista general|anomali|matriz/.test(n)) return { intent: 'pulse', sensor };
  if (/horizonte|proximas?\s*(3|6|12)\s*h/.test(n)) {
    const h = n.match(/\b(3|6|12)\b/);
    if (h) return { intent: 'horizon', horizon: Number(h[1]), sensor };
  }
  if (/historia|ultimas?\s*(6|12|24)\s*h/.test(n)) {
    const h = n.match(/\b(6|12|24)\b/);
    if (h) return { intent: 'history', history: Number(h[1]), sensor };
  }
  if (/proactiv/.test(n)) {
    const level = /baja|bajo|poco/.test(n) ? 'low' : /alta|alto|mucho/.test(n) ? 'high' : 'medium';
    return { intent: 'proactivity', proactivity: level };
  }
  if (/sin interven|seguir (asi|igual)|no (interven|actu)|restaur.*(base|original)|escenario base/.test(n)) return { intent: 'baseline', sensor };
  if (/compar|escenarios|tres futuros|alternativas|\bvs\b|versus/.test(n)) return { intent: 'scenarios', sensor };
  if (/esper.*(una hora|1\s*h|01[:.]?00|la una)|pospon.*interven/.test(n)) return { intent: 'later', sensor };
  if (/interven|actuar|actuamos|detener.*deriva|parar.*subida/.test(n)) {
    if (/01[:.]?00|la una|una hora|mas tarde|despues|esper/.test(n)) return { intent: 'later', sensor };
    if (/ahora|inmedi|ya|de una/.test(n)) return { intent: 'now', sensor };
    return { intent: 'scenarios', sensor };
  }
  if (/por que|explic|evidencia|deriva|que paso|que ocurre|que esta pasando/.test(n)) return { intent: 'explain', sensor };
  if (/pronostico|forecast|futuro|grafico|muestra.*s\s*\d|ver.*s\s*\d/.test(n) || sensor) return { intent: 'forecast', sensor };
  if (/hola|ayuda|que (puedes|sabes)|como funciona|comandos/.test(n)) return { intent: 'help' };
  if (/^(si|dale|hazlo|adelante|vamos|ok|bueno)[.! ]*$/.test(n)) {
    if (context.view === 'water') return { intent: 'water' };
    return { intent: 'scenarios', sensor: context.sensor };
  }
  return null;
}

export function buildResponse(command, context = {}, engine = 'rules') {
  const intent = command?.intent ?? 'unknown';
  const sensor = command?.sensor ?? context.sensor ?? 'S31';
  const changingSensor = command?.sensor ? { sensor: command.sensor } : {};
  const base = { intent, engine, agent: 'Diseñador' };
  if (sensor !== 'S31' && ['scenarios', 'now', 'later', 'baseline'].includes(intent)) {
    return { ...base, agent: 'Pronosticador', text: `${sensor} se mantiene estable en esta simulación y no proyecta un cruce del límite. No hay una intervención modelada para este sensor. La comparación de intervenciones está preparada para la deriva de S31.`, suggestion: 'Mostrar pronóstico S31' };
  }
  switch (intent) {
    case 'neighbors': {
      const [a,b,c] = neighborsOf(sensor);
      return {
        ...base,
        text: `Agregué ${a}, ${b} y ${c} debajo de ${sensor}. Las tres señales usan la misma escala.`,
        patch: { ...changingSensor, view: 'forecast', showNeighbors: true, ...(context.zoom ? {zoom:false} : {}) }
      };
    }
    case 'hide_neighbors': return { ...base, text: 'Dejé el canvas concentrado en el sensor principal. Puedes volver a agregar sus vecinos cuando quieras.', patch: { showNeighbors: false } };
    case 'pulse': return { ...base, agent: 'Vigía', text: 'Aquí están los 48 sensores. S31 concentra la deriva sostenida; los demás mantienen su patrón habitual. Un solo acento destaca lo que necesita atención.', patch: { view: 'pulse', pulseMode: 'anomaly' } };
    case 'forecast': return { ...base, agent: 'Pronosticador', text: sensor === 'S31' ? 'Volvemos a S31: 80,9 ahora, con límite ilustrativo en 85. El escenario central cruza a la 01:50; la banda muestra el 80% central de los futuros simulados.' : `${sensor} se mantiene estable en los datos simulados. Dejé su historia y pronóstico en la misma escala para compararlo con S31.`, patch: { ...changingSensor, view: 'forecast' } };
    case 'scenarios': return { ...base, agent: 'Pronosticador', text: 'Comparemos tres futuros simulados: seguir así cruza el límite; intervenir a la 01:00 deja 1,3 puntos de margen; intervenir ahora deja 3,0. Dejé seleccionada la intervención inmediata, junto a las otras dos alternativas.', patch: { ...changingSensor, view: 'forecast', scenario: 'now' }, suggestion: 'Intervenir ahora' };
    case 'now': return { ...base, agent: 'Pronosticador', text: 'Simulación lista: intervenir ahora detiene la deriva y limita el máximo a 82,0. Quedan 3,0 puntos de margen. Es un escenario ilustrativo; no ejecuta ninguna acción en planta.', patch: { ...changingSensor, view: 'forecast', scenario: 'now' } };
    case 'later': return { ...base, agent: 'Pronosticador', text: 'Simulación: esperar hasta la 01:00 eleva el máximo a 83,7 y reduce el margen a 1,3 puntos. Cada hora de espera consume capacidad de reacción.', patch: { ...changingSensor, view: 'forecast', scenario: 'later' } };
    case 'baseline': return { ...base, agent: 'Pronosticador', text: 'Restauré el escenario sin intervención: S31 continúa subiendo y cruza el límite 85 en torno a la 01:50. Rango probable de cruce: 01:10–02:50.', patch: { ...changingSensor, view: 'forecast', scenario: 'baseline' } };
    case 'explain': return { ...base, agent: 'Explicador', text: sensor === 'S31' ? 'S31 presenta una deriva sostenida desde las 14:20 y termina unos 11 puntos sobre su nivel normal. Sus vecinos siguen estables. Esto identifica una anomalía, pero los datos simulados no prueban una causa física. La demo muestra un corte fijo a las 00:00 y una proyección ilustrativa de la tendencia.' : `${sensor} no muestra una deriva sostenida en esta simulación. S31 es el sensor que se aparta del patrón desde las 14:20. Podemos compararlos en el pulso de planta.`, suggestion: 'Agrega los sensores vecinos' };
    case 'uncertainty': return { ...base, agent: 'Explicador', text: 'La banda verde contiene el 80 % central de los escenarios simulados, de p10 a p90. La línea central es p50. ' + (sensor==='S31'?'En el caso base de S31, 19 de 20 escenarios cruzan antes de las 03:00.':sensor+' se mantiene estable en esta simulación.') };
    case 'record': return { ...base, agent: 'Explicador', text: sensor === 'S31' ? 'El pronóstico emitido a las 20:00 sobreestimó la subida en 3,7 puntos durante las siguientes 4 horas. Dejé visible ese pronóstico azul: el historial ayuda a calibrar la confianza, incluso cuando el modelo se equivoca.' : `El historial simulado de ${sensor} muestra un error medio de 0,4 puntos. La señal se mantiene estable. La curva del pronóstico anterior está disponible para S31.`, patch: { ...changingSensor, showTrackRecord: true, view: 'forecast' } };
    case 'horizon': return { ...base, agent: 'Pronosticador', text: `Ajusté el horizonte a las próximas ${command.horizon} horas. La banda se amplía a medida que miramos más lejos.`, patch: { horizon: command.horizon, ...changingSensor, view: 'forecast' } };
    case 'history': return { ...base, text: `Ahora comparamos las últimas ${command.history} horas con el futuro en un mismo eje.`, patch: { history: command.history, ...changingSensor, view: 'forecast' } };
    case 'water': return { ...base, agent: 'Pronosticador', text: `Abrí la meta de agua${command.waterTarget ? ` en índice ${String(command.waterTarget).replace('.', ',')}` : ''}. Hoy, el índice simulado es 82,5 frente a una base de 100. Mueve la meta para explorar recirculación, detección de fugas y optimización del lavado; las trayectorias y costos son ilustrativos.`, patch: { view: 'water', ...(command.waterTarget ? { waterTarget: command.waterTarget } : {}) } };
    case 'production': return { ...base, agent: 'Explicador', text: 'En este caso simulado, la bomba 3 se detuvo 40 minutos a las 03:10. Los pequeños múltiplos dejan ver dónde cayó la producción del turno noche. La comparación muestra el evento ilustrativo, no una investigación causal real.', patch: { view: 'production' } };
    case 'alert': return { ...base, agent: 'Vigía', text: 'Puedes probar una alerta desde “Control de demo”. Al abrirla, el celular lleva directamente al gráfico del sensor correspondiente. La alerta vive en esta demo mientras la página está abierta.' };
    case 'proactivity': return { ...base, agent: 'Vigía', text: `Ajusté la proactividad a ${command.proactivity === 'low' ? 'baja' : command.proactivity === 'high' ? 'alta' : 'media'}. Mis sugerencias se muestran aparte del gráfico; tú decides si aplicarlas.`, patch: { proactivity: command.proactivity } };
    case 'privacy': return { ...base, agent: 'Guardián', text: 'Administrador cambia el canvas compartido y la pantalla proyectada. Visualizador explora una copia personal: sus cambios solo se ven en su dispositivo. Los perfiles son simulados y no equivalen a una autenticación de producción.' };
    case 'help': return { ...base, agent: 'Guardián', text: 'Puedo agregar vecinos, cambiar de sensor, mostrar los 48 sensores, comparar intervenciones, explicar incertidumbre y errores, explorar agua o producción. Prueba: “Agrega los sensores vecinos” o “¿Qué pasa si intervenimos ahora?”.', suggestion: 'Agrega los sensores vecinos' };
    default: return { ...base, agent: 'Guardián', text: 'Todavía no identifico un cambio seguro para ese pedido. Esta demo trabaja con un conjunto de acciones preparado: vecinos, pronóstico, escenarios, pulso, agua y producción. Prueba “Compara intervenir ahora y a la 01:00”.', suggestion: 'Comparar escenarios' };
  }
}
