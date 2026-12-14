import { datasets, sources } from './evidence.mjs';
import {
  makeSpec, renderChart, makeRun, savePersonalSkill, listPersonalSkills,
  removePersonalSkill, activatePersonalSkill,
} from './harness.mjs';
import { mountKnowledge } from './knowledge.mjs';
import { mountLab } from './lab.mjs';

const $ = (id) => document.getElementById(id);
const datasetById = new Map(datasets.map((item) => [item.id, item]));
const sourceById = new Map(sources.map((item) => [item.id, item]));
const people = [
  {id:'marcela', name:'Marcela Arias', role:'Operación de turno', initials:'MA', datasetId:'consumo'},
  {id:'diego', name:'Diego Salas', role:'Operación de turno', initials:'DS', datasetId:'consumo'},
  {id:'ines', name:'Inés Vidal', role:'Mantenimiento', initials:'IV', datasetId:'trampas'},
];
const defaultView = {datasetId:'consumo', mark:'auto', display:'chart', series:'total'};
const seriesNames = {total:'Total', all:'Comparar las dos líneas', line1:'Línea 1', line2:'Línea 2', rate:'Porcentaje por sector'};
const questions = [
  'Compara el consumo de vapor de las dos líneas',
  'Investiga por qué cambió el consumo de vapor',
  '¿Cuántas trampas se clasificaron como deficientes?',
  '¿Qué ahorro real logró la planta?',
];
const personById = new Map(people.map(person => [person.id,person]));
const namespace = 'lignia.workshop.v1.';
const memoryStorage = () => {
  const map = new Map();
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key,value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  };
};
function chooseStorage(property) {
  try {
    const store = window[property];
    const probe = namespace+'probe';
    store.setItem(probe,'1');
    store.removeItem(probe);
    return {store, durable:true};
  } catch { return {store: memoryStorage(), durable:false}; }
}
const persistent = chooseStorage('localStorage');
const session = chooseStorage('sessionStorage');
function read(store, key) {
  try { return JSON.parse(store.getItem(namespace+key)); } catch { return null; }
}
function write(store, key, value) {
  try { store.setItem(namespace+key, JSON.stringify(value)); return true; } catch { return false; }
}
function remove(store, key) {
  try { store.removeItem(namespace+key); } catch { /* El almacenamiento puede estar desactivado. */ }
}
function defaultForPerson(person) {
  return {...defaultView, datasetId:person.datasetId};
}
function allowedSeries(id) {
  if (id==='consumo') return ['total','all','line1','line2'];
  if (id==='trampas') return ['total','rate'];
  return ['total'];
}
function normalize(view, base=defaultView) {
  const candidate = {...base, ...view};
  const datasetId = datasetById.has(candidate.datasetId) ? candidate.datasetId : base.datasetId;
  return {
    datasetId,
    mark:candidate.mark==='line' && datasetId!=='consumo' ? 'point' : ['auto','line','bar','point'].includes(candidate.mark) ? candidate.mark : 'auto',
    display:candidate.display==='table' ? 'table' : 'chart',
    series:allowedSeries(datasetId).includes(candidate.series) ? candidate.series : 'total',
  };
}
function effectiveView(person) {
  const mine = normalize(read(persistent.store, 'prefs.'+person.id), defaultForPerson(person));
  return normalize(read(session.store,'prefs.'+person.id), mine);
}
const params = new URLSearchParams(location.search);
const storedId = read(persistent.store,'person');
const hinted = params.get('perfil');
const initialId = personById.has(storedId) ? storedId
  : personById.has(hinted) ? hinted
  : params.get('rol')==='admin' ? 'ines' : 'marcela';
let person = personById.get(initialId);
let shared = !personById.has(storedId) && (hinted==='equipo' || params.get('rol')==='projection');
let view = shared ? {...defaultView} : effectiveView(person);
let lastPersonal = effectiveView(person);
let undo = null;
let currentSpec = null;
let selectedQuery = null;
let pendingTimer = null;
let runPaused = false;
let noticeTimer = null;
const mounted = new Set();

function element(tag, text='', className='') {
  const node=document.createElement(tag);
  if (text!=='') node.textContent=text;
  if (className) node.className=className;
  return node;
}
function setText(id,text) { $(id).textContent=text; }
function addOption(select, value, label) {
  const option = element('option', label);
  option.value=value;
  select.append(option);
}
function format(value, decimals=0) {
  return new Intl.NumberFormat('es-CL',{
    useGrouping:'always', minimumFractionDigits:decimals, maximumFractionDigits:decimals,
  }).format(value);
}
function announce(message) {
  setText('notice',message);
  $('notice').hidden=false;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{$('notice').hidden=true;},3800);
}
function setSourcesSelect(select) {
  select.replaceChildren();
  for (const source of sources) {
    const choices=datasets.filter(d=>d.sourceId===source.id);
    if (!choices.length) continue;
    const group=element('optgroup');
    group.label=source.publisher+' · '+source.year;
    for (const d of choices) addOption(group,d.id,d.title);
    select.append(group);
  }
}
function setSeriesOptions(select, datasetId, value) {
  const options=allowedSeries(datasetId);
  select.replaceChildren();
  for (const key of options) {
    addOption(select,key,key==='total' && datasetId==='trampas' ? 'Recuento por sector' : seriesNames[key]);
  }
  select.value=options.includes(value) ? value : 'total';
  return options.length>1;
}
function infoCards(d, v) {
  if (d.id==='consumo') {
    const first=d.rows[0], last=d.rows[d.rows.length-1];
    if (v.series==='all') return [
      ['Línea 1 · '+last.label,format(last.line1),d.unit,'Último mes publicado'],
      ['Línea 2 · '+last.label,format(last.line2),d.unit,'Mismo período'],
      ['Brecha · '+last.label,format(last.line2-last.line1),d.unit,'Línea 2 menos línea 1'],
    ];
    const key={total:'value',line1:'line1',line2:'line2'}[v.series] || 'value';
    const chosen=seriesNames[v.series] || 'Total';
    const semValue=v.series==='line1'||v.series==='line2' ? d.totals[v.series].weightedKgPerM3 : d.totals.weightedKgPerM3;
    return [
      [last.label+' · '+chosen,format(last[key]),d.unit,'Último mes publicado'],
      [first.label+' · '+chosen,format(first[key]),d.unit,'Primer mes de la serie'],
      ['Semestre · '+chosen,format(semValue),d.unit,'Promedio ponderado'],
    ];
  }
  if (d.id==='trampas') {
    return [['Deficientes',format(d.totals.deficient),'','Catastro histórico'],['Registradas',format(d.totals.registered),'','Todos los sectores'],['Fracción deficiente',format(100*d.totals.deficient/d.totals.registered,1),'%','Del total registrado']];
  }
  if (d.id==='estabilidad') {
    const pressure=d.rows.filter(r=>r.variable==='Presión');
    return [['Presión · L1',format(pressure[0].value,1),'%','Cambio de dispersión'],['Presión · L2',format(pressure[1].value,1),'%','Cambio de dispersión'],['Variables',format(new Set(d.rows.map(r=>r.variable)).size),'','Comparadas por línea']];
  }
  if (d.id==='kappa') return [['Participantes',format(d.totals.participants),'','Estudio sectorial'],['Usaron sensores',format(d.totals.mainlyUsedSensors),'de '+d.totals.participants,'Como vista principal'],['Ítems publicados',format(d.rows.length),'','Sobre el panel de sensores']];
  if (d.id==='potencial') return [['Potencial anual',format(d.totals.publishedSubtotal,2),'t eq.','Subtotal publicado'],['Aislación',format(d.rows[0].value,2),'t eq./año','Cañerías'],['Mantos',format(d.rows[1].value,2),'t eq./año','Válvulas']];
  if (d.id==='forestal') return [['Referencia',format(d.rows[0].value),'','Cambios de medio'],['Escenario con mapa',format(d.rows[1].value),'','Cambios de medio'],['Diferencia',format(d.rows[0].value-d.rows[1].value),'','Cambios de medio en el caso']];
  return [['Registros',format(d.rows.length),'',d.grain]];
}
function drawCards(d,v) {
  const fragments=infoCards(d,v).map(([label,value,unit,caption])=>{
    const block=element('div','','kpi');
    const number=element('div','','kpi-number');
    number.append(element('strong',value));
    if (unit) number.append(element('small',unit));
    block.append(element('div',label,'kpi-label'),number,element('div',caption,'kpi-note'));
    return block;
  });
  $('kpi-grid').replaceChildren(...fragments);
}
function tableParts(d) {
  if(d.id==='consumo') {
    const series=view.series==='all' ? ['line1','line2'] : [{total:'value',line1:'line1',line2:'line2'}[view.series] || 'value'];
    return {heads:['Mes',...series.map(s=>({value:'Total',line1:'Línea 1',line2:'Línea 2'}[s])+' · '+d.unit)], rows:d.rows.map(r=>[r.label,...series.map(k=>format(r[k]))])};
  }
  if(d.id==='trampas') return {heads:['Sector','Deficientes','Registradas','Fracción del sector'],rows:d.rows.map(r=>[r.label,format(r.value),format(r.registered),r.registered ? format(r.value*100/r.registered,1)+' %' : 'Sin denominador'])};
  if(d.id==='estabilidad') return {heads:['Variable y línea','DE anterior','DE posterior','Cambio de DE'],rows:d.rows.map(r=>[r.label,format(r.priorSD,Math.min(4,String(r.priorSD).split('.')[1]?.length||0))+' '+r.sdUnit,format(r.laterSD,Math.min(4,String(r.laterSD).split('.')[1]?.length||0))+' '+r.sdUnit,format(r.value,1)+' %'])};
  if(d.id==='kappa') return {heads:['Ítem','Totalmente de acuerdo','Parcialmente de acuerdo','Personas'],rows:d.rows.map(r=>[r.label,r.value,r.partial,r.respondents])};
  return {heads:['Categoría',d.unit],rows:d.rows.map(r=>[r.label,format(r.value,Number.isInteger(r.value)?0:2)])};
}
function drawTable(d) {
  const {heads,rows}=tableParts(d);
  const table=element('table');
  const header=table.createTHead().insertRow();
  for(const name of heads) {const th=element('th',name);th.scope='col';header.append(th);}
  const body=table.createTBody();
  for(const row of rows) {
    const tr=body.insertRow();
    row.forEach((value,index)=>{
      const cell=element(index===0?'th':'td',String(value));
      if(index===0) cell.scope='row';
      tr.append(cell);
    });
  }
  table.createCaption().textContent=d.title+' · '+d.period;
  $('table-stage').replaceChildren(table);
}
function chartOnly() {
  if(!currentSpec || $('explorar').hidden) return;
  if(view.display==='chart') renderChart($('chart-stage'),currentSpec);
}
function renderView() {
  const d=datasetById.get(view.datasetId);
  const source=sourceById.get(d.sourceId);
  setText('context-plant',d.context.plant);
  setText('hero-context',shared ? 'Vista de referencia del equipo · Solo lectura' : person.name+' · '+person.role+' · Vista personal');
  setText('team-view', shared ? 'Volver a mi vista' : 'Ver vista del equipo');
  setText('profile-tag',person.name);
  setText('avatar',person.initials);
  $('profile-button').setAttribute('aria-label','Personalizar perfil de '+person.name);
  $('dataset-select').value=d.id;
  setText('chart-title',d.title);
  setText('chart-kind',d.kind);
  setText('chart-grain',[d.period,d.grain].join(' · '));
  $('series-control').hidden=!setSeriesOptions($('series-select'),d.id,view.series);
  const showTable=view.display==='table';
  $('chart-stage').hidden=showTable;
  $('table-stage').hidden=!showTable;
  $('graph-view').setAttribute('aria-pressed',String(!showTable));
  $('table-view').setAttribute('aria-pressed',String(showTable));
  $('undo-view').hidden=!undo;
  setText('dataset-context',[d.context.process,d.context.asset].join(' · '));
  const link=$('source-link');
  link.textContent=source.publisher+' · '+source.year+' ↗';
  link.title=source.title;
  link.href=source.pdfUrl && d.pdfPage ? source.pdfUrl+'#page='+d.pdfPage : source.url;
  setText('source-locator',d.locator);
  setText('data-limit',d.limit);
  drawCards(d,view);
  drawTable(d);
  currentSpec=makeSpec(d,{mark:view.mark,series:view.series});
  setText('spec-json',JSON.stringify(currentSpec,null,2));
  chartOnly();
}
function setView(next, remember=true) {
  const safe=normalize(next,view);
  if(remember && Object.keys(safe).some(k=>safe[k]!==view[k])) undo={...view};
  view=safe;
  if(!shared) {
    lastPersonal={...view};
    write(session.store,'prefs.'+person.id,view);
  }
  renderView();
}
function showTeam() {
  stopRun(true);
  if(shared) { shared=false; view={...lastPersonal}; }
  else { lastPersonal={...view}; shared=true; view={...defaultView}; }
  undo=null;
  renderView();
  announce(shared?'Vista de referencia del equipo.':'Tu vista personal está restaurada.');
}


function openDialog() {
  fillPreferences();
  if (typeof $('prefs-dialog').showModal==='function') $('prefs-dialog').showModal();
  else $('prefs-dialog').setAttribute('open','');
}
function closeDialog() {
  const dialog=$('prefs-dialog');
  if (typeof dialog.close==='function') dialog.close();
  else dialog.removeAttribute('open');
}
function refreshPrefSeries(suggested) {
  const datasetId=$('pref-dataset').value;
  $('pref-series-field').hidden=!setSeriesOptions($('pref-series'),datasetId,suggested);
  const lineOption=$('pref-mark').querySelector('option[value="line"]');
  lineOption.disabled=datasetId!=='consumo';
  if(lineOption.disabled && $('pref-mark').value==='line') $('pref-mark').value='point';
}
function fillPreferences() {
  $('persona-select').value=person.id;
  setText('persona-role',person.role+' · Identidad de demostración en este navegador');
  $('pref-dataset').value=view.datasetId;
  $('pref-display').value=view.display;
  $('pref-mark').value=view.mark;
  refreshPrefSeries(view.series);
  const durable=persistent.durable && session.durable;
  setText('pref-scope',!durable ? 'El navegador limita el almacenamiento. Los cambios se pueden usar mientras esta página esté abierta.'
    : shared ? 'Estás viendo la referencia del equipo. Aplicar preferencias te devuelve a tu vista personal.'
    : 'Tu perfil se conserva en este navegador. Las preferencias de sesión pertenecen a esta pestaña.');
  $('skill-name').value='';
  setText('skill-feedback','');
  drawSkills();
}
function prefDraft() {
  return normalize({datasetId:$('pref-dataset').value, display:$('pref-display').value, mark:$('pref-mark').value, series:$('pref-series').value});
}
function pickPerson(id) {
  if(!personById.has(id)) return;
  stopRun(true);
  person=personById.get(id);
  write(persistent.store,'person',id);
  shared=false;
  view=effectiveView(person);
  lastPersonal={...view};
  undo=null;
  fillPreferences();
  renderView();
  announce('Perfil activo: '+person.name+'.');
}
function savePrefs(scope) {
  const prefs=prefDraft();
  stopRun(true);
  shared=false;
  undo=null;
  let saved;
  if(scope==='saved') {
    saved=write(persistent.store,'prefs.'+person.id,prefs);
    if(saved) remove(session.store,'prefs.'+person.id);
  } else saved=write(session.store,'prefs.'+person.id,prefs);
  write(persistent.store,'person',person.id);
  view=prefs;
  lastPersonal={...prefs};
  renderView();
  closeDialog();
  announce(!saved ? 'Preferencias aplicadas en la vista. El navegador impidió guardarlas.'
    : !persistent.durable ? 'Preferencias aplicadas mientras esta página esté abierta.'
    : scope==='saved' ? 'Preferencias guardadas para '+person.name+'.'
    : 'Preferencias aplicadas a esta sesión de '+person.name+'.');
}
function resetPrefs() {
  stopRun(true);
  remove(session.store,'prefs.'+person.id);
  remove(persistent.store,'prefs.'+person.id);
  view=defaultForPerson(person);
  lastPersonal={...view};
  shared=false;
  undo=null;
  fillPreferences();
  renderView();
  announce('Se restauraron las preferencias iniciales de '+person.name+'.');
}
function drawSkills() {
  const list=$('skill-list');
  list.replaceChildren();
  $('save-skill').disabled=shared;
  $('skill-name').disabled=shared;
  if(shared) {
    setText('skill-feedback','Vuelve a tu vista personal para crear o ejecutar un skill.');
    return;
  }
  const skills=listPersonalSkills(person.id,persistent.store);
  if(!skills.length) {
    list.append(element('li','Aún no hay skills guardados para esta persona.'));
    return;
  }
  for(const skill of skills) {
    const row=element('li');
    const title=element('span',skill.name+' · v'+skill.version);
    title.title=datasetById.get(skill.datasetId)?.title || skill.datasetId;
    const run=element('button','Ejecutar','subtle-button');
    run.type='button';
    run.setAttribute('aria-label','Ejecutar skill '+skill.name);
    run.addEventListener('click',()=>{
      try {
        const active=activatePersonalSkill(person.id,skill.id,persistent.store);
        stopRun(true);
        shared=false;
        setView({datasetId:active.datasetId,series:active.series,mark:active.mark,display:'chart'});
        fillPreferences();
        closeDialog();
        navigate('explorar',true);
        announce('Skill aplicado: '+active.name+' · v'+active.version+'.');
      } catch(error) {setText('skill-feedback',error.message);}
    });
    const removeBtn=element('button','Eliminar','link-button');
    removeBtn.type='button';
    removeBtn.setAttribute('aria-label','Eliminar skill '+skill.name);
    removeBtn.addEventListener('click',()=>{
      try{
        removePersonalSkill(person.id,skill.id,persistent.store);
        drawSkills();
        setText('skill-feedback','Se eliminó el skill '+skill.name+' de este perfil.');
      }catch(error){setText('skill-feedback',error.message);}
    });
    row.append(title,run,removeBtn);
    list.append(row);
  }
}
function createSkill() {
  const name=$('skill-name').value.trim();
  if(!name) {setText('skill-feedback','Escribe un nombre para el skill.');$('skill-name').focus();return;}
  try {
    const skill=savePersonalSkill(person.id,{...prefDraft(),name},persistent.store);
    drawSkills();
    setText('skill-feedback','Guardado: '+skill.name+' · versión '+skill.version+'.');
    $('skill-name').value='';
  } catch(error) {setText('skill-feedback',error.message);}
}
function showMode() {
  setText('mode-description',$('mode-select').value==='agent'
    ? 'Elige la siguiente consulta según la evidencia encontrada. Puedes pausar y revisar cada paso.'
    : 'Responde con una consulta directa al catálogo de evidencia.');
}
function stopRun(clear=false) {
  clearTimeout(pendingTimer);
  pendingTimer=null;
  selectedQuery=null;
  runPaused=false;
  $('submit-query').disabled=false;
  if(clear) {
    $('run-panel').hidden=true;
    $('answer-panel').hidden=true;
    $('run-trace').replaceChildren();
    setText('run-state','');
  } else if(!$('run-panel').hidden) {
    setText('run-state','Detenida');
    $('pause-run').hidden=true;
    $('cancel-run').hidden=true;
  }
}
function displayAnswer(result) {
  $('answer-panel').hidden=false;
  setText('answer-label',({ok:'Resultado',abstain:'Evidencia insuficiente',clarify:'Aclaración necesaria'})[result.status] || 'Resultado');
  setText('answer-text',result.answer || '');
  const refs=$('answer-sources');
  refs.replaceChildren();
  for(const ref of [...new Set(result.citations || [])]) {
    const cited=datasetById.get(ref);
    const source=cited ? sourceById.get(cited.sourceId) : sourceById.get(ref);
    if(source) {
      const a=element('a',cited ? cited.title+' · '+cited.locator+' ↗' : source.publisher+' · '+source.year+' ↗');
      a.href=cited?.pdfPage && source.pdfUrl ? source.pdfUrl+'#page='+cited.pdfPage : source.url;
      a.target='_blank';a.rel='noopener noreferrer';
      refs.append(a);
    } else refs.append(element('span',String(ref)));
  }
  if(result.status==='ok' && datasetById.has(result.datasetId)) {
    const next={datasetId:result.datasetId,mark:result.mark||view.mark,display:result.display==='table'||result.view==='table'?'table': 'chart',series:result.series || (result.datasetId===view.datasetId ? view.series : 'total')};
    setView(next);
  }
  if(result.status==='ok' || result.status==='abstain' || result.status==='clarify') {
    const focus=element('button',result.status==='ok' ? 'Revisar el indicador' : 'Ver fuente de la vista actual','link-button');
    focus.type='button';
    focus.addEventListener('click',()=>{$('chart-source').scrollIntoView({block:'center'});$('chart-source').focus({preventScroll:true});});
    refs.append(focus);
  }
}
function step() {
  if(!selectedQuery || runPaused) return;
  let record;
  try {
    record=selectedQuery.next();
    if(!record) { stopRun(false); return; }
    const li=element('li');
    li.append(element('b',record.step));
    if(record.detail && record.detail!==record.result?.answer) li.append(element('span',record.detail));
    $('run-trace').append(li);
    if(record.result) displayAnswer(record.result);
    if(record.done || selectedQuery.done) {
      selectedQuery=null;
      setText('run-state','Completada');
      $('submit-query').disabled=false;
      $('pause-run').hidden=true;
      $('cancel-run').hidden=true;
      return;
    }
    pendingTimer=setTimeout(step,1000);
  } catch(error) {
    stopRun(false);
    setText('run-state','Error');
    displayAnswer({status:'abstain',answer:error.message || 'La consulta no pudo completarse. Puedes comprobar la fuente y volver a intentar.'});
  }
}
function submitQuestion(e) {
  e?.preventDefault();
  const query=$('question-input').value.trim();
  if(!query) { $('question-input').focus(); return; }
  stopRun(true);
  try {
    selectedQuery=makeRun({query,mode:$('mode-select').value,datasetId:view.datasetId,profile:shared?'equipo':person.id,mark:view.mark,series:view.series});
    $('run-panel').hidden=false;
    $('pause-run').hidden=false;
    $('cancel-run').hidden=false;
    $('submit-query').disabled=true;
    setText('pause-run','Pausar');
    setText('run-state','En curso');
    step();
  } catch(error) {
    $('run-panel').hidden=false;stopRun(false);
    setText('run-state','Error');
    displayAnswer({status:'abstain',answer:error.message || 'No se pudo iniciar esta consulta.'});
  }
}
function togglePause() {
  if(!selectedQuery) return;
  runPaused=!runPaused;
  clearTimeout(pendingTimer);
  setText('pause-run',runPaused?'Reanudar':'Pausar');
  setText('run-state',runPaused?'En pausa':'En curso');
  if(!runPaused) step();
}
function navigate(id, updateHash=false) {
  if(!['explorar','conocimiento','laboratorio'].includes(id)) id='explorar';
  if(updateHash && location.hash!=='#'+id) {
    try { history.pushState({ligniaWorkshop:true},'','#'+id); }
    catch { location.hash=id; }
  }
  if(id!=='explorar' && selectedQuery && !runPaused) togglePause();
  for(const item of ['explorar','conocimiento','laboratorio']) $(item).hidden=item!==id;
  document.querySelectorAll('[data-nav]').forEach(a=>{
    if(a.dataset.nav===id) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  if(id==='explorar') chartOnly();
  if(!mounted.has(id)) {
    if(id==='conocimiento') mountKnowledge($(id));
    if(id==='laboratorio') mountLab($(id));
    mounted.add(id);
  }
}
function downloadSpec() {
  if(!currentSpec) return;
  const data=new Blob([JSON.stringify(currentSpec,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(data);
  const link=element('a');
  link.href=url;link.download='lignia-'+view.datasetId+'-vega-lite.json';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
setSourcesSelect($('dataset-select'));
setSourcesSelect($('pref-dataset'));
for(const p of people) addOption($('persona-select'),p.id,p.name);
for(const question of questions) {
  const button=element('button',question);
  button.type='button';
  button.addEventListener('click',()=>{$('question-input').value=question;submitQuestion();});
  $('quick-questions').append(button);
}
if(location.protocol!=='file:' && params.get('desde')==='forecast' && /\/workshop\/?/.test(location.pathname)) {
  const back=$('return-app');
  back.hidden=false;
  back.href=new URL('../',location.href).href;
  let sameOriginReferrer=false;
  try {sameOriginReferrer=Boolean(document.referrer) && new URL(document.referrer).origin===location.origin;} catch {}
  if(sameOriginReferrer && history.length>1) {
    // Retoma la URL exacta de Forecast incluso tras usar las anclas internas del taller.
    back.href=document.referrer;
    back.addEventListener('click',event=>{
      if(history.state?.ligniaWorkshop || !document.referrer) return;
      event.preventDefault();
      history.back();
    });
  }
}
$('team-view').addEventListener('click',showTeam);
$('profile-button').addEventListener('click',openDialog);
$('close-prefs').addEventListener('click',closeDialog);
$('persona-select').addEventListener('change',e=>pickPerson(e.target.value));
$('pref-dataset').addEventListener('change',()=>refreshPrefSeries('total'));
$('save-profile').addEventListener('click',()=>savePrefs('saved'));
$('save-session').addEventListener('click',()=>savePrefs('session'));
$('reset-profile').addEventListener('click',resetPrefs);
$('save-skill').addEventListener('click',createSkill);
$('dataset-select').addEventListener('change',e=>{stopRun(true);setView({datasetId:e.target.value,series:'total',mark:'auto'});});
$('series-select').addEventListener('change',e=>{stopRun(true);setView({series:e.target.value});});
$('graph-view').addEventListener('click',()=>setView({display:'chart'}));
$('table-view').addEventListener('click',()=>setView({display:'table'}));
$('undo-view').addEventListener('click',()=>{
  if(!undo) return;
  const previous=undo;
  undo=null;
  setView(previous,false);
  announce('Vista anterior recuperada.');
});
$('download-spec').addEventListener('click',downloadSpec);
$('mode-select').addEventListener('change',()=>{stopRun(true);showMode();});
$('request-form').addEventListener('submit',submitQuestion);
$('question-input').addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter')submitQuestion(e);});
$('pause-run').addEventListener('click',togglePause);
$('cancel-run').addEventListener('click',()=>stopRun(false));
document.querySelectorAll('[data-nav]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();navigate(a.dataset.nav,true);}));
window.addEventListener('hashchange',()=>navigate(location.hash.slice(1)));
window.addEventListener('popstate',()=>navigate(location.hash.slice(1)));
let lastWidth=0;
if('ResizeObserver' in window) {
  const resize=new ResizeObserver(entries=>{
    const width=Math.floor(entries[0].contentRect.width);
    if(width<=0 || width===lastWidth) return;
    lastWidth=width;
    requestAnimationFrame(chartOnly);
  });
  resize.observe($('chart-stage'));
}
showMode();
renderView();
navigate(location.hash.slice(1));
