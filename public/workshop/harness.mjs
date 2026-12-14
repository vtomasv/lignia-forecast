import { datasets, sources } from './evidence.mjs';

const byId = new Map(datasets.map(item => [item.id, item]));
const normalize = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const number = (value, digits = 0) => new Intl.NumberFormat('es-CL', { maximumFractionDigits: digits }).format(value);
const marks = new Set(['auto', 'line', 'bar', 'point']);
const seriesNames = { total: 'Total', line1: 'Línea 1', line2: 'Línea 2' };
const currentChart = new WeakMap();

function validSeries(id, value) {
  const choices = id === 'consumo' ? ['total','line1','line2','all'] : id === 'trampas' ? ['total','rate'] : ['total'];
  return choices.includes(value) ? value : 'total';
}

export function makeSpec(dataset, options = {}) {
  if (!dataset || !byId.has(dataset.id)) throw new Error('Indicador fuera del catálogo de lectura.');
  const temporal = dataset.id === 'consumo';
  const mark = marks.has(options.mark) && options.mark !== 'auto' ? options.mark : temporal ? 'line' : 'bar';
  const selectedMark = !temporal && mark === 'line' ? 'point' : mark;
  const series = validSeries(dataset.id, options.series);
  const rate = dataset.id === 'trampas' && series === 'rate';
  const unit = rate ? '% del sector' : dataset.unit;
  const values = temporal ? dataset.rows.flatMap(row => {
    const keys = series === 'all' ? ['line1','line2'] : [series];
    return keys.map(key => ({ etiqueta:row.label, fecha:row.month + '-01', serie:seriesNames[key], valor:key === 'total' ? row.value : row[key] }));
  }) : dataset.rows.map(row => ({
    etiqueta:row.label, valor:rate ? 100 * row.value / row.registered : row.value,
    ...(row.registered ? { deficientes:row.value, inspeccionadas:row.registered } : {}),
  }));
  const numeric = {field:'valor', type:'quantitative', title:unit, scale:{zero:!temporal || selectedMark === 'bar', ...(rate ? {domain:[0,100]} : {})}, axis:{grid:true,tickCount:5}};
  const category = {field:'etiqueta', type:'nominal', sort:dataset.rows.map(row=>row.label), title:null, axis:{labelAngle:0,labelLimit:temporal ? 70 : 220}};
  const encoding = temporal ? { x:category, y:numeric } : { y:category, x:numeric };
  if (temporal) {
    encoding.color = {field:'serie',type:'nominal',title:null,scale:{domain:['Total','Línea 1','Línea 2'],range:['#187454','#197455','#ae5527']},legend:series === 'all' ? {orient:'top',values:['Línea 1','Línea 2'],direction:'horizontal'} : null};
    if (selectedMark === 'bar' && series === 'all') encoding.xOffset = {field:'serie'};
    if (selectedMark === 'line') encoding.order = {field:'fecha',type:'temporal'};
  }
  encoding.tooltip = [
    {field:'etiqueta',type:'nominal',title:temporal?'Mes':'Categoría'},
    ...(temporal ? [{field:'serie',type:'nominal',title:'Serie'}] : []),
    {field:'valor',type:'quantitative',title:unit,format:rate?'.1f':',.2~f'},
    ...(dataset.id==='trampas' ? [{field:'deficientes',type:'quantitative',title:'Deficientes'},{field:'inspeccionadas',type:'quantitative',title:'Registradas'}] : []),
  ];
  return {
    $schema:'https://vega.github.io/schema/vega-lite/v5.json',
    description:dataset.title + '. ' + dataset.period + '. ' + dataset.locator,
    width:'container',height:temporal?230:Math.max(160,values.length*28),
    autosize:{type:'fit-x',contains:'padding'},padding:8,
    data:{values},mark:{type:selectedMark,color:'#187454',tooltip:true, ...(selectedMark==='line'?{point:{filled:true,size:68},strokeWidth:3}:selectedMark==='point'?{filled:true,size:85}:{cornerRadiusEnd:3})},
    encoding,config:{locale:{number:{decimal:',',thousands:'.',grouping:[3],currency:['$','']}},view:{stroke:null},background:'transparent',font:'Arial, sans-serif',axis:{domain:false,ticks:false,labelPadding:8,labelColor:'#42564c',titleColor:'#43594e',titleFontWeight:'normal',gridColor:'#dce7df'},legend:{labelColor:'#344a3d'}},
    usermeta:{evidenceId:dataset.id,source: sources.find(s=>s.id===dataset.sourceId)?.url,locator:dataset.locator,kind:dataset.kind,series}
  };
}

export function renderChart(element, spec) {
  const {vega,vegaLite} = globalThis;
  if (!vega || !vegaLite) throw new Error('No se cargó el motor local Vega-Lite.');
  currentChart.get(element)?.finalize();
  element.replaceChildren();
  const width = Math.max(200, Math.floor(element.getBoundingClientRect().width || 600) - 4);
  const local = {...spec,width};
  if (width < 450 && spec.encoding.y?.field === 'etiqueta') {
    local.encoding={...spec.encoding,y:{...spec.encoding.y,axis:{...spec.encoding.y.axis,labelLimit:105}}};
  }
  const compiled = vegaLite.compile(local).spec;
  const view = new vega.View(vega.parse(compiled),{renderer:'svg',hover:true});
  view.initialize(element).run();
  currentChart.set(element,view);
  return view;
}

const skillKey = profile => 'lignia:workshop:personal-skills:v1:' + encodeURIComponent(profile);
function ownerId(profile) {
  if (typeof profile!=='string' || !profile.trim() || profile==='equipo') throw new Error('Selecciona un perfil personal para esta acción.');
  return profile;
}
const safeManifest = (p, item) => item && item.owner===p && typeof item.id==='string' && typeof item.name==='string' && byId.has(item.datasetId) && marks.has(item.mark) && item.scopes?.length===1 && item.scopes[0]==='evidence:read' && Number.isInteger(item.version);
export function listPersonalSkills(profile,storage=globalThis.localStorage) {
  if (!profile || profile==='equipo') return [];
  try {
    const rows=JSON.parse(storage.getItem(skillKey(ownerId(profile))) || '[]');
    return Array.isArray(rows) ? rows.filter(item => safeManifest(profile,item)) : [];
  } catch { return []; }
}
export function savePersonalSkill(profile,input,storage=globalThis.localStorage) {
  ownerId(profile);
  const name=String(input.name??'').trim().slice(0,70);
  if (!name || !byId.has(input.datasetId) || !marks.has(input.mark??'auto')) throw new Error('El skill requiere nombre, indicador y representación válidos.');
  const skills=listPersonalSkills(profile,storage);
  const previous=skills.find(s=>normalize(s.name)===normalize(name));
  if (!previous && skills.length>=16) throw new Error('Se alcanzó el límite de 16 skills de este perfil.');
  const skill={id:previous?.id || (globalThis.crypto?.randomUUID?.() || 'vista-'+globalThis.crypto.getRandomValues(new Uint32Array(4)).join('-')),owner:profile,name,version:(previous?.version??0)+1,datasetId:input.datasetId,mark:input.mark??'auto',series:validSeries(input.datasetId,input.series),scopes:['evidence:read']};
  storage.setItem(skillKey(profile),JSON.stringify([...skills.filter(s=>s.id!==skill.id),skill]));
  return skill;
}
export function removePersonalSkill(profile,id,storage=globalThis.localStorage) {
  ownerId(profile);
  storage.setItem(skillKey(profile),JSON.stringify(listPersonalSkills(profile,storage).filter(s=>s.id!==id)));
}
export function activatePersonalSkill(profile,id,storage=globalThis.localStorage) {
  const skill=listPersonalSkills(ownerId(profile),storage).find(s=>s.id===id);
  if (!skill) throw new Error('Este perfil no tiene ese skill.');
  return {...skill};
}


const registry = [
  {id:'consumo',aliases:/consum|vapor|chapa|lineas?|kg.?m/},
  {id:'trampas',aliases:/trampa|deficient|catastro|drenaje|averia/},
  {id:'estabilidad',aliases:/dispers|desviacion|desvio estandar|recambio|temperatura|presion|estabilidad/},
  {id:'potencial',aliases:/aisla|ahorr|mantos|potencial|recuperabl/},
  {id:'kappa',aliases:/kappa|deslignif|sensor|encuesta|operador/},
  {id:'forestal',aliases:/transporte|camion|patio|forestal|mapa|medio/},
];
export const publishedSkills = registry.map(({id}) => ({
  id:'consultar.'+id,version:'1.0',datasetId:id,scope:'evidence:read',
  owner:'Catálogo del taller',sourceId:byId.get(id).sourceId,
}));

function parseRequest(raw,current,initialMark,initialSeries) {
  const text=normalize(raw);
  const mark=/barra/.test(text)?'bar':/puntos?/.test(text)?'point':/curva|grafico de lineas|serie temporal/.test(text)?'line':marks.has(initialMark)?initialMark:'auto';
  const relative=/grafi|barra|puntos|curva|tabla|proporcion|porcentaje|esta vista|esta metrica|este indicador/.test(text);
  let topic=[...registry].reverse().find(s=>s.aliases.test(text))?.id || (relative?current:null);
  if (/trampa/.test(text) && /porcentaje|proporcion|cuantas|sector/.test(text) && !/recambio|dispersion/.test(text)) topic='trampas';
  if (/vapor|consumo/.test(text) && /compar.*lineas|lineas.*compar|especifico|chapa/.test(text) && !/dispersion|recambio/.test(text)) topic='consumo';
  const series=/proporcion|tasa|porcentaje/.test(text)&&topic==='trampas'?'rate':/dos lineas|ambas|entre lineas|lineas 1 y 2|compara.*lineas/.test(text)?'all':/linea (?:1|uno)/.test(text)?'line1':/linea (?:2|dos)/.test(text)?'line2':/total/.test(text)?'total':initialSeries;
  return {text,id:topic,mark,display:/\btabla\b/.test(text)?'table':'chart',series:validSeries(topic,series),why:/por que|investig|diagnost|causa|explica/.test(text),realSaving:/ahorr|beneficio/.test(text)&&/real|logr|obten|efectiv|medid|consigu|verific|cuanto ahorro\b/.test(text),operating:/\b(?:ejecuta|abre la valvula|cierra la valvula|deten la linea|ajusta la presion|cambia el setpoint|envia la orden|ordena el recambio|reprograma el camion)\b/.test(text),live:/en vivo|en tiempo real|ayer|ultimo turno|anoche|ahora mismo|hoy/.test(text),forecast:/pronostica|predice|valor de kappa|pronostico de (?:vapor|consumo)|cuanto (?:sera|consumiremos)|preve/.test(text)};
}

const message=(step,detail)=>({step,detail,done:false});
function finish(status,answer,dataset=null,extra={}) {
  return {step:status==='ok'?'Respuesta con evidencia':status==='clarify'?'Aclaración necesaria':'Límite de la evidencia',
    detail:answer,done:true,result:{datasetId:dataset?.id??null,status,answer,citations:dataset?[dataset.id]:[],...extra}};
}

function* execute({query,mode,datasetId,mark,series}) {
  const intent=parseRequest(query,byId.has(datasetId)?datasetId:'consumo',mark,series);
  yield message('Interpretar la petición',mode==='bot'?'El bot admite consultas directas al catálogo.':'El agente de lectura puede consultar una ficha, comparar filas y contrastar antecedentes.');
  if(intent.operating) return finish('abstain','El taller permite consultar evidencia y cambiar una vista. Una intervención requiere el sistema industrial y el responsable autorizado.');
  if(intent.realSaving) {
    const potential=byId.get('potencial');
    yield message('Comprobar el tipo de evidencia',potential.kind+' · '+potential.locator);
    return finish('abstain','El estudio publica '+number(potential.totals.publishedSubtotal,2)+' t equivalentes/año de potencial modelado bajo sus supuestos. Para afirmar ahorro realizado hace falta medición posterior comparable de consumo y producción.',potential);
  }
  if(intent.live || intent.forecast) {
    const ds=byId.get(intent.id);
    if(ds) yield message('Comprobar cobertura',ds.period+' · '+ds.grain);
    return finish('abstain','Este catálogo ofrece resultados históricos y escenarios publicados. Para esta pregunta se necesitan datos de la fecha solicitada y, para una predicción, un modelo validado para ese horizonte.',ds);
  }
  const ds=byId.get(intent.id);
  if(!ds) return finish('clarify','Elige qué quieres explorar: consumo de vapor, trampas, dispersión, potencial térmico, uso de sensores kappa o coordinación forestal.');
  yield message('Consultar '+ds.title,ds.kind+' · '+ds.locator);
  const display={mark:intent.mark,series:intent.series,display:intent.display};
  if (mode==='bot') return finish('ok','Según la ficha «'+ds.title+'», '+ds.interpretation.charAt(0).toLowerCase()+ds.interpretation.slice(1),ds,display);
  if(ds.id==='consumo') {
    const first=ds.rows[0], last=ds.rows.at(-1);
    const changes=['line1','line2'].map(key=>({key,diff:last[key]-first[key]})).sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff));
    const driver=changes[0];
    yield message('Comparar los extremos de la serie',changes.map(({key,diff})=>seriesNames[key]+' '+(diff>=0?'+':'')+number(diff)+' kg/m³').join(' · ')+'. Enero frente a junio.');
    if(intent.why && Math.abs(driver.diff)>0) {
      const labels={line1:'Línea 1',line2:'Línea 2'};
      const other=byId.get('estabilidad');
      const rows=other.rows.filter(row=>row.line===labels[driver.key]);
      yield message('Contrastar el antecedente de '+labels[driver.key],other.period+'. '+other.locator);
      return finish('ok',labels[driver.key]+' concentra el mayor cambio ('+number(first[driver.key])+' → '+number(last[driver.key])+' kg/m³). El recambio documentado ocurrió después de junio. Para probar una causa faltan carga, humedad, receta y detenciones comparables. El anexo también registra '+number(rows.find(r=>r.variable==='Consumo').value,1)+' % de cambio en la dispersión del consumo de esa línea, en otro período.',ds,{...display,series:'all',citations:[ds.id,other.id]});
    }
    const selection=seriesNames[intent.series];
    if(selection && ['line1','line2'].includes(intent.series)) {
      const key=intent.series;
      return finish('ok',selection+' pasó de '+number(first[key])+' a '+number(last[key])+' kg/m³ de chapa entre enero y junio. La tabla permite consultar los meses intermedios.',ds,display);
    }
    return finish('ok',ds.interpretation,ds,{...display,series:/compar|lineas/.test(intent.text)?'all':intent.series});
  }
  if(ds.id==='trampas') {
    const tier=[...ds.rows].sort((a,b)=>intent.series==='rate'?b.value/b.registered-a.value/a.registered:b.value-a.value)[0];
    yield message(intent.series==='rate'?'Calcular la proporción dentro de cada sector':'Contar unidades clasificadas por sector',ds.rows.length+' sectores · '+ds.totals.registered+' trampas registradas.');
    return finish('ok','El catastro registra '+ds.totals.deficient+' deficientes entre '+ds.totals.registered+'. '+tier.label+' encabeza la comparación por '+(intent.series==='rate'?'proporción':'cantidad')+' con '+tier.value+' de '+tier.registered+' ('+number(100*tier.value/tier.registered,1)+' % del sector). La clasificación corresponde al catastro publicado.',ds,display);
  }
  if(ds.id==='estabilidad') {
    const fell=ds.rows.filter(r=>r.value<0), rose=ds.rows.filter(r=>r.value>0);
    yield message('Comparar la dirección de los cambios',fell.length+' reducciones y '+rose.length+' aumentos de dispersión en las seis combinaciones de variable y línea.');
  } else {
    yield message('Verificar el alcance de la respuesta',ds.grain+' · '+ds.period+' · '+ds.kind+'.');
  }
  return finish('ok',ds.interpretation,ds,display);
}

export function makeRun(input) {
  const iterator=execute({...input,mode:input.mode==='bot'?'bot':'agent'});
  let complete=false;
  return {
    next() {
      if(complete) return null;
      const value=iterator.next(); complete=value.done;
      return value.value;
    },
    get done(){return complete;}
  };
}
