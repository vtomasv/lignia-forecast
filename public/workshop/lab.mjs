import { createGovernance, GOVERNANCE_CONTEXT, DEMO_CASES, runIdentityDemo } from './governance.mjs';

const mountedLabs = new WeakMap();
let nextPanel = 0;

const labels = {
  resumen: 'Conocimiento experto', mejora: 'Mejora y versiones', identidad: 'Identidad y permisos',
  investigar: 'Investigar', abstenerse: 'Abstenerse', continuar: 'Continuar',
  candidata: 'Candidata', evaluada: 'Evaluada', aprobada: 'Aprobada', rechazada: 'Rechazada', publicada: 'Publicada'
};
const channels = [
  ['permitida', 'Consulta autorizada'],
  ['denegada', 'Alcance denegado'],
  ['expirada', 'Credencial vencida'],
  ['audiencia', 'Destinatario incorrecto'],
  ['repetida', 'Mensaje repetido']
];
const localCss = `
.lg-lab{--lg-ink:#173b32;--lg-fg:#213c34;--lg-muted:#46615a;--lg-line:#cbd9d3;--lg-paper:#fff;--lg-accent:#126047;--lg-soft:#eef5f0;--lg-warn:#83401d;color:var(--lg-fg);font-family:inherit;line-height:1.48;max-width:1450px;margin:0 auto}
.lg-lab *,.lg-lab *::before,.lg-lab *::after{box-sizing:border-box}
.lg-lab :is(h2,h3,h4,p,ul,ol){margin:0}
.lg-lab h2{font:inherit;font-size:clamp(1.65rem,3.3vw,2.9rem);line-height:1.07;font-weight:720;letter-spacing:-.038em;color:var(--lg-ink)}
.lg-lab h3{font:inherit;font-size:1.19rem;font-weight:720;letter-spacing:-.018em;line-height:1.3;color:var(--lg-ink)}
.lg-lab h4{font:inherit;font-size:.98rem;font-weight:700;color:var(--lg-ink)}
.lg-lab .lg-top{display:grid;gap:.5rem;margin:.3rem 0 1.2rem}
.lg-lab .lg-intro,.lg-lab .lg-help{color:var(--lg-muted);max-width:78ch}
.lg-lab .lg-help{font-size:.88rem}
.lg-lab .lg-tabs,.lg-lab .lg-actions,.lg-lab .lg-wrap,.lg-lab .lg-line{display:flex;gap:.65rem;align-items:center;flex-wrap:wrap}
.lg-lab .lg-tabs{border-bottom:1px solid var(--lg-line);gap:.4rem;margin:0 0 1rem}
.lg-lab .lg-tab{appearance:none;font:inherit;font-weight:640;font-size:.91rem;color:var(--lg-muted);background:transparent;border:0;border-radius:0;border-bottom:3px solid transparent;padding:.75rem .82rem;cursor:pointer}
.lg-lab .lg-tab[aria-selected=true]{color:var(--lg-ink);border-bottom-color:var(--lg-accent)}
.lg-lab :is(button,select,input,textarea,summary):focus-visible{outline:3px solid #d79d36;outline-offset:3px}
.lg-lab .lg-context{font-size:.88rem;color:var(--lg-muted);margin:0 0 .9rem;border-bottom:1px solid var(--lg-line);padding:0 0 .65rem}
.lg-lab summary{cursor:pointer;color:var(--lg-ink);font-weight:650}
.lg-lab .lg-context summary{overflow-wrap:anywhere}
.lg-lab .lg-context form{margin-top:.75rem;max-width:59rem}
.lg-lab .lg-layout{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(235px,1fr);align-items:start;gap:1rem}
.lg-lab .lg-card{min-width:0;border:1px solid var(--lg-line);background:var(--lg-paper);border-radius:13px;padding:clamp(.85rem,1.8vw,1.45rem);display:grid;gap:.85rem}
.lg-lab .lg-stack{display:grid;gap:.9rem;min-width:0}
.lg-lab .lg-card-head{display:grid;gap:.22rem}
.lg-lab .lg-fields{display:grid;gap:.68rem}
.lg-lab .lg-pair,.lg-lab .lg-third{display:grid;gap:.68rem;grid-template-columns:repeat(2,minmax(0,1fr))}
.lg-lab .lg-third{grid-template-columns:repeat(3,minmax(0,1fr))}
.lg-lab .lg-field{display:grid;gap:.25rem;min-width:0;color:var(--lg-fg);font-size:.88rem;font-weight:650}
.lg-lab input,.lg-lab textarea,.lg-lab select{font:inherit;color:var(--lg-fg);background:#fff;border:1px solid #a6bcb1;padding:.53rem .65rem;border-radius:6px;width:100%;min-width:0;font-size:.9rem;font-weight:400}
.lg-lab textarea{resize:vertical;min-height:3.3rem}
.lg-lab textarea::placeholder,.lg-lab input::placeholder{color:#64786f}
.lg-lab .lg-btn{background:#fff;border:1px solid #92aca0;border-radius:7px;padding:.56rem .89rem;color:var(--lg-ink);font:inherit;font-weight:670;font-size:.88rem;cursor:pointer;min-height:39px}
.lg-lab .lg-btn:hover{background:var(--lg-soft)}
.lg-lab .lg-btn.lg-primary{color:#fff;background:var(--lg-accent);border-color:var(--lg-accent)}
.lg-lab .lg-btn.lg-primary:hover{background:#0c4936}
.lg-lab .lg-btn[disabled]{opacity:.55;cursor:default}
.lg-lab .lg-state{display:inline-block;color:#0c513b;font-size:.78rem;line-height:1.4;background:#e4f1e8;padding:.18rem .55rem;border-radius:99px;font-weight:680}
.lg-lab .lg-state.lg-caution{color:#743b18;background:#fbefdf}
.lg-lab .lg-box{padding:.72rem .85rem;border-radius:7px;background:var(--lg-soft);font-size:.91rem;overflow-wrap:anywhere}
.lg-lab .lg-result{margin:.55rem 0;min-height:0}
.lg-lab .lg-result:empty{display:none}
.lg-lab .lg-result:not(:empty){border-left:3px solid var(--lg-accent);background:var(--lg-soft);padding:.58rem .82rem;font-size:.9rem}
.lg-lab .lg-result.lg-error:not(:empty){border-color:#a04b22;background:#fff1e6;color:var(--lg-warn)}
.lg-lab .lg-list{list-style:none;padding:0;display:grid;gap:.4rem}
.lg-lab .lg-list>li{padding:.43rem 0;border-top:1px solid var(--lg-line);overflow-wrap:anywhere}
.lg-lab .lg-list .lg-help{display:block;margin-top:.18rem}
.lg-lab .lg-list p{white-space:pre-line}
.lg-lab .lg-sequence{padding-left:1.25rem;display:grid;gap:.4rem;overflow-wrap:anywhere}
.lg-lab .lg-data{overflow:auto}
.lg-lab .lg-data table{border-collapse:collapse;width:100%;font-size:.84rem;color:var(--lg-fg);line-height:1.35}
.lg-lab .lg-data :is(th,td){text-align:left;vertical-align:top;border-bottom:1px solid var(--lg-line);padding:.48rem .42rem}
.lg-lab .lg-data th{font-weight:700;background:var(--lg-soft);color:var(--lg-ink)}
.lg-lab .lg-facts{margin:0;display:grid;grid-template-columns:auto minmax(0,1fr);gap:.28rem .68rem;font-size:.88rem}
.lg-lab .lg-facts dt{font-weight:650}.lg-lab .lg-facts dd{margin:0;overflow-wrap:anywhere}
.lg-lab .lg-audit{margin-top:1rem}
.lg-lab .lg-audit summary{margin-bottom:.45rem}
.lg-lab .lg-divide{border:0;border-top:1px solid var(--lg-line);width:100%;margin:0}
.lg-lab [hidden]{display:none!important}
@media(max-width:800px){.lg-lab .lg-layout{grid-template-columns:minmax(0,1fr)}.lg-lab .lg-third{grid-template-columns:minmax(0,1fr)}}
@media(max-width:570px){.lg-lab .lg-pair{grid-template-columns:minmax(0,1fr)}.lg-lab .lg-tabs{gap:0}.lg-lab .lg-tab{font-size:.79rem;padding:.58rem .48rem}.lg-lab .lg-card{padding:.85rem}.lg-lab .lg-facts{grid-template-columns:minmax(0,1fr);gap:.15rem}.lg-lab .lg-facts dd{margin:0 0 .3rem}.lg-lab .lg-btn{min-height:42px}}
`;

function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}
function group(cls, ...children) {
  const el = node('div', cls);
  el.append(...children);
  return el;
}
function button(name, callback, primary = false) {
  const b = node('button', 'lg-btn' + (primary ? ' lg-primary' : ''), name);
  b.type = 'button';
  if (callback) b.addEventListener('click', callback);
  return b;
}
function submit(name) {
  const b = button(name, null, true);
  b.type = 'submit';
  return b;
}
function card(title, lead = '') {
  const el = node('section', 'lg-card');
  const head = group('lg-card-head', node('h3', '', title));
  if (lead) head.append(node('p', 'lg-help', lead));
  el.append(head);
  return el;
}
function textField(caption, opts = {}) {
  const el = node('label', 'lg-field', caption);
  const inp = node(opts.multiline ? 'textarea' : 'input');
  if (opts.multiline) inp.rows = opts.rows || 2;
  if (opts.placeholder) inp.placeholder = opts.placeholder;
  if (opts.value) inp.value = opts.value;
  inp.required = opts.required !== false;
  inp.maxLength = opts.max || (opts.multiline ? 500 : 140);
  el.append(inp);
  return {el, inp};
}
function selectField(caption, options, selected) {
  const el = node('label', 'lg-field', caption);
  const inp = node('select');
  for (const [value, title] of options) {
    const opt = node('option', '', title);
    opt.value = value;
    inp.append(opt);
  }
  if (selected !== undefined) inp.value = selected;
  el.append(inp);
  return {el, inp};
}
function facts(pairs) {
  const el = node('dl', 'lg-facts');
  for (const [k, v] of pairs) {
    el.append(node('dt', '', k), node('dd', '', v ?? 'Sin registrar'));
  }
  return el;
}
function badge(text, caution = false) {
  return node('span', 'lg-state' + (caution ? ' lg-caution' : ''), text);
}
function detail(title, content) {
  const el = node('details');
  el.append(node('summary', '', title), content);
  return el;
}
function recent(items, dateKey) {
  return [...(items || [])].reverse().sort((a,b) => String(b[dateKey] ?? '').localeCompare(String(a[dateKey] ?? '')));
}
function timeStamp(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('es-CL', {timeZone:'America/Santiago',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(date);
}
function valueOf(input) {
  return input.value.trim();
}
function readable(v) {
  return labels[v] || String(v ?? '');
}
function drawTable(heads, rows) {
  const el = node('table');
  const head = el.createTHead().insertRow();
  for (const v of heads) {
    const cell = node('th', '', v); cell.scope = 'col'; head.append(cell);
  }
  const body = el.createTBody();
  for (const values of rows) {
    const tr = body.insertRow();
    for (const v of values) tr.append(node('td', '', v));
  }
  return group('lg-data', el);
}

export function mountLab(element) {
  if (!element || !element.ownerDocument) throw new TypeError('Se necesita el contenedor del laboratorio.');
  if (mountedLabs.has(element)) return mountedLabs.get(element);
  let storage;
  try {
    storage = element.ownerDocument.defaultView?.localStorage;
    storage?.getItem('lignia.workshop.governance.v1');
  } catch { storage = undefined; }

  const gov = createGovernance({storage});
  const prefix = 'lg-lab-' + (++nextPanel);
  const root = node('section','lg-lab');
  const style = node('style','',localCss);
  const title = node('h2','','Laboratorio de skills');
  title.id = prefix + '-title'; root.setAttribute('aria-labelledby',title.id);
  const intro = node('p','lg-intro','Del episodio del turno a una regla con responsable, evidencia y versión.');
  const tabs = node('div','lg-tabs'); tabs.setAttribute('role','tablist'); tabs.setAttribute('aria-label','Laboratorio');
  const msg = node('div','lg-result'); msg.setAttribute('role','status'); msg.setAttribute('aria-live','polite'); msg.setAttribute('aria-atomic','true');
  const ctxStrip = node('div');
  const panel = node('div'); panel.id = prefix + '-panel'; panel.setAttribute('role','tabpanel');
  root.append(style,group('lg-top',title,intro),tabs,ctxStrip,msg,panel);
  element.replaceChildren(root);

  const state = {
    tab:'resumen', context:{...GOVERNANCE_CONTEXT}, proposal:null,
    scenario:'permitida', exchange:null, verifying:false, assessment:null,
    caseChoice:'E2'
  };
  function tell(text, bad = false) {
    msg.classList.toggle('lg-error',bad);
    msg.textContent = text;
  }
  function run(fn, onSuccess) {
    try {
      const value = fn();
      if (onSuccess) onSuccess(value);
      return true;
    } catch (err) {
      tell(err instanceof Error ? err.message : 'No se pudo completar la operación.',true);
      return false;
    }
  }
  function activate(tab) {
    state.tab = tab;
    tell('');
    render();
  }
  const order = ['resumen','mejora','identidad'];
  const tabButtons = new Map();
  for (const key of order) {
    const control = node('button','lg-tab',labels[key]);
    control.type = 'button'; control.id = prefix+'-tab-'+key;
    control.setAttribute('role','tab'); control.setAttribute('aria-controls',panel.id);
    control.addEventListener('click',() => activate(key));
    control.addEventListener('keydown',e => {
      const i = order.indexOf(key);
      const next = e.key === 'ArrowLeft' ? (i+order.length-1)%order.length :
        e.key === 'ArrowRight' ? (i+1)%order.length : e.key === 'Home' ? 0 : e.key === 'End' ? order.length-1 : -1;
      if (next >= 0) { e.preventDefault(); activate(order[next]); tabButtons.get(order[next]).focus(); }
    });
    tabButtons.set(key,control); tabs.append(control);
  }

  function practiceContext() {
    return ['plant','process','asset'].every(k=>state.context[k]===GOVERNANCE_CONTEXT[k]);
  }
  function switchContext(c) {
    state.context = c;
    state.proposal = null; state.assessment = null;
    tell('Contexto seleccionado. La memoria y las versiones se muestran para este activo.');
    render();
  }
  function renderContext() {
    ctxStrip.replaceChildren();
    if (state.tab === 'identidad') return;
    const change = node('details','lg-context');
    change.append(node('summary','','Contexto · '+[state.context.plant,state.context.process,state.context.asset].join(' / ')));
    const form = node('form','lg-fields');
    const plant = textField('Planta',{value:state.context.plant,max:160});
    const process = textField('Proceso',{value:state.context.process,max:160});
    const asset = textField('Activo',{value:state.context.asset,max:160});
    form.append(group('lg-third',plant.el,process.el,asset.el),
      group('lg-actions', submit('Usar este contexto'), button('Volver a Plywood',()=>switchContext({...GOVERNANCE_CONTEXT}))));
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const next = {plant:valueOf(plant.inp),process:valueOf(process.inp),asset:valueOf(asset.inp)};
      run(()=>gov.snapshot(next),()=>switchContext(next));
    });
    change.append(form); ctxStrip.append(change);
  }
  function seed() {
    run(()=>gov.seedTraining(state.context), added => {
      tell(added.length ? 'Se agregaron '+added.length+' correcciones de práctica con fuente y contexto.' : 'Los cuatro casos ya tienen correcciones en este contexto.');
      render();
    });
  }
  function seedCard(snap) {
    const box = card('Casos de práctica','Cuatro ejemplos sintéticos de vapor y chapa permiten ensayar el ciclo completo. Cada respuesta experta queda registrada.');
    const cases = node('ul','lg-list');
    for (const c of DEMO_CASES.training) {
      const item = node('li'); item.append(node('strong','',c.id+' · '+c.title));
      const note = [...snap.notes].reverse().find(n=>n.caseId===c.id);
      item.append(node('span','lg-help',note ? 'Criterio registrado · '+readable(note.decision) : 'Sin revisión registrada'));
      cases.append(item);
    }
    const add = button('Cargar cuatro casos de práctica',seed);
    add.disabled = !practiceContext();
    box.append(cases, group('lg-actions',add));
    if (add.disabled) box.append(node('p','lg-help','El banco de práctica corresponde al sistema de vapor de Plywood. Puedes registrar observaciones propias en este contexto.'));
    return box;
  }
  function notesCard(snap) {
    const box = card('Memoria del activo', snap.notes.length+' registros en el contexto seleccionado. '+ (storage ? 'Se guardan en este navegador.' : 'Se conservan durante esta sesión.'));
    if (!snap.notes.length) return box;
    const list = node('ul','lg-list');
    for (const n of recent(snap.notes,'createdAt')) {
      const item = node('li');
      const kind = node('span','lg-help',n.kind);
      const observation = node('p','',n.observation);
      const meta = node('p','lg-help',n.expert+' · '+timeStamp(n.createdAt));
      const d = detail((n.caseId ? n.caseId+' · ' : '') + (n.source || 'Fuente registrada'),group('lg-stack',observation,kind,meta));
      item.append(d); list.append(item);
    }
    box.append(list);
    return box;
  }
  function capture(snap) {
    const box = card('Registrar episodio','Reconstruye qué se esperaba, qué se observó y qué evidencia hizo cambiar la decisión. Una nota de terreno queda pendiente de validación.');
    const form = node('form','lg-fields');
    const who = textField('Experto o alias',{placeholder:'Nombre o alias de taller',max:120});
    const source = textField('Fuente y referencia',{placeholder:'Documento, tabla o registro con fecha',max:500});
    const when = textField('Fecha y hora del episodio en Chile (opcional)',{required:false});
    when.inp.type = 'datetime-local';
    const discrepancy = selectField('Tipo de discrepancia',[
      ['','Por determinar'],['Unidad o definición','Unidad o definición'],['Período o filtro','Período o filtro'],
      ['Dato ausente o atrasado','Dato ausente o atrasado'],['Respuesta sin respaldo','Respuesta sin respaldo'],
      ['Permiso de acceso','Permiso de acceso'],['Otra','Otra']
    ]);
    const expect = textField('Resultado esperado',{multiline:true,placeholder:'Indicador, unidad, ventana y referencia esperados.'});
    const actual = textField('Resultado observado',{multiline:true,placeholder:'Qué apareció y en qué momento.'});
    const rationale = textField('Criterio experto',{multiline:true,placeholder:'Qué señal revisaste y cómo cambió tu decisión.'});
    const testCase = selectField('Vincular con un caso de práctica', [['','Observación de terreno'],...DEMO_CASES.training.map(c=>[c.id,c.id+' · '+c.title])]);
    const decision = selectField('Decisión que habría tomado', [['','Selecciona la decisión'],...['investigar','abstenerse','continuar'].map(x=>[x,readable(x)])]);
    testCase.inp.disabled = !practiceContext();
    decision.el.hidden = true;
    testCase.inp.addEventListener('change',()=>{ decision.el.hidden=!testCase.inp.value; decision.inp.required=!!testCase.inp.value; });
    form.append(group('lg-pair',who.el,source.el),group('lg-pair',when.el,discrepancy.el),expect.el,actual.el,rationale.el,
      group('lg-pair',testCase.el,decision.el),group('lg-actions',submit('Guardar episodio')));
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const caseId = testCase.inp.value;
      const observation = [when.inp.value && 'Fecha local de Chile · '+when.inp.value.replace('T',' '),
        discrepancy.inp.value && 'Discrepancia · '+discrepancy.inp.value,'Esperado · '+valueOf(expect.inp),
        'Observado · '+valueOf(actual.inp),'Criterio · '+valueOf(rationale.inp)].filter(Boolean).join('\n');
      if (![expect.inp,actual.inp,rationale.inp].every(i=>valueOf(i))) { tell('Ingresa un resultado esperado, un resultado observado y el criterio experto.',true); return; }
      run(()=>gov.captureNote({context:state.context,expert:valueOf(who.inp),source:valueOf(source.inp),observation,
        caseId:caseId || null,decision:caseId ? decision.inp.value : null}),n=>{
        tell(n.caseId ? 'Corrección registrada para '+n.caseId+'. Queda disponible para evaluar una nueva regla.' : 'Episodio guardado con su fuente. Queda pendiente de validación por el equipo.');
        render();
      });
    });
    box.append(form);
    const next = button('Abrir mejora y versiones',()=>activate('mejora'));
    const aside = group('lg-stack',seedCard(snap),notesCard(snap),group('lg-actions',next));
    return group('lg-layout',box,aside);
  }

  function ruleCard(snap) {
    const box = card('Skill vigente', 'Esta versión se ejecuta en el contexto seleccionado. Publicar o revertir modifica la decisión que devuelve.');
    box.append(group('lg-line',badge(snap.active.tag),node('strong','',snap.active.title)),
      node('p','lg-box',snap.active.rule));
    const m = snap.active.manifest;
    box.append(detail('Contrato de la capacidad',facts([
      ['Responsable',m.owner],['Entrada',m.input],['Decisiones',m.output.map(readable).join(' · ')],
      ['Alcance',m.scopes.join(', ')],['Efecto',m.effect],['Banco de pruebas',m.testSuite],['Límites',m.limits]
    ])));
    if (practiceContext()) {
      const exercise = selectField('Ejecutar un caso con la versión vigente',DEMO_CASES.heldout.map(c=>[c.id,c.id+' · '+c.title]),state.caseChoice);
      const assessment = group('lg-fields');
      const result = node('div'); result.setAttribute('role','status');
      const show = () => {
        const r = state.assessment; result.replaceChildren();
        if (r && r.id===state.caseChoice && r.answer.versionId===snap.active.id) {
          const c = DEMO_CASES.heldout.find(c=>c.id===r.id);
          result.append(group('lg-box',node('strong','',r.answer.tag+' · '+readable(r.answer.decision)),
            node('p','',r.answer.reason),node('p','lg-help','Decisión de referencia del caso sintético · '+readable(c.decision))));
        }
      };
      exercise.inp.addEventListener('change',()=>{ state.caseChoice=exercise.inp.value; state.assessment=null; show(); });
      const doAssess = button('Probar regla vigente',()=>{
        const c = DEMO_CASES.heldout.find(c=>c.id===exercise.inp.value);
        run(()=>gov.assess(c.features,state.context), answer => {
          state.assessment = {id:c.id,answer}; show();
        });
      });
      assessment.append(exercise.el,group('lg-actions',doAssess),result); show(); box.append(assessment);
    }
    if (snap.previous) {
      const form = node('form','lg-fields');
      const reviewer = textField('Responsable de la reversión',{max:120});
      const reason = textField('Por qué volver a '+snap.previous.tag,{multiline:true,max:400});
      form.append(reviewer.el,reason.el,group('lg-actions',submit('Volver a la versión anterior')));
      form.addEventListener('submit', e=>{
        e.preventDefault();
        run(()=>gov.rollback({context:state.context,reviewer:valueOf(reviewer.inp),reason:valueOf(reason.inp)}),v=>{
          state.assessment=null;
          tell('Reversión registrada. '+v.tag+' vuelve a decidir en este activo.');
          render();
        });
      });
      box.append(detail('Revertir a '+snap.previous.tag,form));
    }
    return box;
  }
  function evaluationCard(ev) {
    const section = group('lg-fields');
    section.append(group('lg-line',badge(ev.passed ? 'Prueba superada' : 'Revisar resultados',!ev.passed),
      node('strong','',ev.correct+' de '+ev.total+' casos correctos')),
      node('p','lg-help','Versión base · '+ev.baselineCorrect+' de '+ev.total+' correctos. Regresiones · '+ev.regressions+'.'),
      node('p','lg-help',ev.reason));
    const table = drawTable(['Caso reservado','Esperado','Versión base','Candidata'],
      ev.results.map(r=>[r.caseId+' · '+r.title,readable(r.expected),readable(r.baseline),readable(r.actual)]));
    section.append(detail('Comparar los '+ev.total+' casos reservados',table));
    return section;
  }
  function versionsCard(snap) {
    const box = card('Historial de versiones');
    const list = node('ul','lg-list');
    for (const v of [...snap.versions].reverse()) {
      const li = node('li');
      const line = group('lg-line',node('strong','',v.tag+' · '+v.title));
      if (v.id === snap.active.id) line.append(badge('Vigente'));
      li.append(line,node('p','lg-help',v.owner+(v.publishedAt?' · '+timeStamp(v.publishedAt):' · Versión inicial del ejercicio')));
      list.append(li);
    }
    box.append(list); return box;
  }
  function auditCard(snap) {
    const box = node('details','lg-audit');
    box.append(node('summary','','Registro de actividad · '+snap.audit.length+' eventos'));
    if (!snap.audit.length) { box.append(node('p','lg-help','Los registros de captura, evaluación, revisión y publicación aparecerán aquí.')); return box; }
    box.append(drawTable(['Hora en Chile','Acción','Responsable','Registro'],
      recent(snap.audit,'at').map(a=>[timeStamp(a.at),a.action,a.actor,a.detail])));
    return box;
  }
  function reviewArea(p) {
    const form = node('form','lg-fields');
    const who = textField('Revisor o revisora',{placeholder:'Una segunda persona distinta del autor',max:120});
    const why = textField('Motivo de la decisión',{multiline:true,placeholder:'Qué evidencia justifica aprobar o rechazar.',max:500});
    const approve = submit('Aprobar'); approve.name='outcome'; approve.value='aprobar'; approve.disabled=!p.evaluation?.passed;
    const deny = button('Rechazar'); deny.type='submit'; deny.name='outcome'; deny.value='rechazar';
    form.append(node('h4','','Revisión humana'),who.el,why.el,group('lg-actions',approve,deny));
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const approveChoice=e.submitter?.value==='aprobar';
      run(()=>gov.review(p.id,{reviewer:valueOf(who.inp),reason:valueOf(why.inp),approve:approveChoice}),v=>{
        tell(v.status==='aprobada' ? 'La revisión quedó aprobada. La publicación requiere una acción independiente.' : 'La propuesta quedó rechazada y la versión vigente se conserva.');
        render();
      });
    });
    return form;
  }
  function proposalArea(snap) {
    const box = card('Regla candidata','Se elige la regla más sencilla que mejor reproduce las correcciones de práctica entre tres reglas predefinidas. El banco reservado se usa después, durante la evaluación.');
    const author = textField('Autor de la propuesta',{placeholder:'Nombre o alias',max:120});
    const form = node('form','lg-fields');
    const cnt=new Set(snap.notes.map(n=>n.caseId).filter(Boolean)).size;
    const distill=submit('Destilar regla candidata');
    distill.disabled=cnt<2 || !practiceContext();
    form.append(node('p','lg-help',cnt+' de 4 casos con decisiones etiquetadas. Se necesitan al menos dos casos distintos.'),
      author.el,group('lg-actions',distill));
    if (cnt<2 && practiceContext()) form.append(group('lg-actions',button('Cargar cuatro casos de práctica',seed)));
    form.addEventListener('submit',e=>{
      e.preventDefault();
      run(()=>gov.distill({context:state.context,author:valueOf(author.inp)}),v=>{
        state.proposal=v.id; tell('Regla candidata creada. La versión vigente sigue disponible.'); render();
      });
    });
    box.append(form);
    if (!snap.proposals.length) return box;
    const ordered=recent(snap.proposals,'createdAt');
    const p=ordered.find(x=>x.id===state.proposal) || ordered[0]; state.proposal=p.id;
    box.append(node('hr','lg-divide'));
    if (ordered.length>1) {
      const proposals=selectField('Propuesta que se está revisando',ordered.map(x=>[x.id,x.title+' · '+readable(x.status)+' · '+x.author+' · '+timeStamp(x.createdAt)]),p.id);
      proposals.inp.addEventListener('change',()=>{state.proposal=proposals.inp.value;tell('');render();});
      box.append(proposals.el);
    }
    box.append(group('lg-line',badge(readable(p.status),p.status==='rechazada'),node('h4','',p.title)),node('p','lg-box',p.rule));
    const base=snap.versions.find(v=>v.id===p.baseVersionId);
    box.append(node('p','lg-help','Autor · '+p.author+'  /  Base · '+(base?.tag || p.baseVersionId)+'  /  Ajuste a práctica · '+p.training.correct+' de '+p.training.total+'.'));
    const refs=node('ul','lg-list');
    for (const id of p.sourceIds) {
      const n=snap.notes.find(x=>x.id===id);
      if (n) {
        const li=node('li'); li.append(node('strong','',n.source+' · '+readable(n.decision)),node('p','lg-help',n.expert+' · '+n.kind),node('p','',n.observation));
        refs.append(li);
      }
    }
    box.append(detail('Rastrear las '+p.sourceIds.length+' correcciones de origen',refs));
    if (!p.evaluation) {
      box.append(group('lg-actions',button('Evaluar en casos reservados',()=>run(()=>gov.evaluate(p.id),ev=>{
        tell(ev.passed ? 'Evaluación superada. Corresponde la revisión de otra persona.' : 'La evaluación requiere cambios. Revisa el resultado de cada caso.');
        render();
      }),true)));
    } else {
      box.append(evaluationCard(p.evaluation));
      if (p.status==='evaluada') box.append(reviewArea(p));
      if (p.review) box.append(facts([['Revisión',p.review.reviewer],['Motivo',p.review.reason]]));
      if (p.status==='aprobada') box.append(group('lg-actions',button('Publicar en el laboratorio',()=>run(()=>gov.promote(p.id),v=>{
        state.assessment=null; tell(v.tag+' está vigente en este contexto. Ejecuta el caso E2 para ver el efecto.');render();
      }),true)));
    }
    return box;
  }
  function improve(snap) {
    const coverage=node('p','lg-help','El umbral del 5 % y los siete casos reservados son didácticos. El ciclo de RSI publica una regla local tras evaluar y obtener una aprobación humana. La destilación de un modelo exigiría además entrenar y validar un modelo estudiante.');
    return group('lg-stack',coverage,group('lg-layout',proposalArea(snap),group('lg-stack',ruleCard(snap),versionsCard(snap))),auditCard(snap));
  }

  function identity() {
    const left=card('Intercambio entre dos agentes','El agente de turno pide al agente de evidencia una ficha pública de Plywood. Una autoridad de ejercicio delega lectura durante 60 segundos.');
    const scenario=selectField('Escenario del intercambio',channels,state.scenario);
    scenario.inp.disabled=state.verifying;
    scenario.inp.addEventListener('change',()=>{state.scenario=scenario.inp.value;state.exchange=null;tell('');render();});
    const verify=button(state.verifying?'Verificando…':'Verificar intercambio',async()=>{
      if (state.verifying) return;
      state.verifying=true; state.exchange=null; tell('Generando identidades temporales y verificando el intercambio.');
      render();
      try {
        state.exchange=await runIdentityDemo(state.scenario);
        if (state.tab==='identidad') tell(state.exchange.reason,!state.exchange.ok);
      } catch (err) {
        if (state.tab==='identidad') tell(err instanceof Error?err.message:'No se pudo verificar el intercambio.',true);
      } finally {
        state.verifying=false;
        if (state.tab==='identidad') render();
      }
    },true);
    verify.disabled=state.verifying;
    left.append(scenario.el,group('lg-actions',verify));
    const result=state.exchange;
    if (result) {
      const denied=!result.ok && Boolean(result.signatureAlgorithm);
      const status=result.ok ? 'Acceso concedido' : denied ? 'Acceso denegado' : 'Verificación no disponible';
      const ul=node('ol','lg-sequence');
      for (const item of result.trace || []) ul.append(node('li','',item));
      left.append(group('lg-line',badge(status,!result.ok)),node('p','',result.reason));
      if (ul.children.length) left.append(ul);
      if (result.receipt) left.append(node('p','lg-box',result.receipt.result+' · '+result.receipt.source));
      const envelope=detail('Inspeccionar alcance, destinatario y vigencia',facts([
        ['Emisor',result.from],['Receptor esperado',result.to],['Destinatario indicado',result.requestAudience || result.to],
        ['Alcance concedido',result.grantedScope || 'evidencia:leer'],['Alcance solicitado',result.scope],
        ['Planta',result.plant],['Firma',result.signatureAlgorithm],['Emitido',result.issuedAt],
        ['Vence',result.expiresAt],['Hora de verificación',result.checkedAt],['ID de uso único',result.nonce],
        ['ID de correlación',result.correlationId]
      ]));
      if (result.signatureAlgorithm) left.append(envelope);
    }
    const right=card('Qué comprueba el receptor');
    right.append(facts([['Identidad','La autoridad y los agentes firman con tres claves efímeras diferentes.'],
      ['Permiso','La autorización vincula rol, alcance de lectura, destinatario, recurso y planta.'],
      ['Vigencia','El receptor contrasta la hora de verificación con la ventana delegada.'],
      ['Repetición','El identificador de un solo uso se registra al aceptar el mensaje.'],
      ['Respuesta','El emisor comprueba la firma del acuse y el ID de correlación.']]),
      node('p','lg-help','WebCrypto ejecuta las firmas en este navegador. Las identidades y el canal viven en memoria. Un despliegue corporativo necesita IAM, custodia de claves, transporte autenticado y permisos verificados por el servidor.'));
    return group('lg-layout',left,right);
  }
  function render() {
    for (const [key,buttonEl] of tabButtons) {
      buttonEl.setAttribute('aria-selected',String(state.tab===key));
      buttonEl.tabIndex=state.tab===key ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby',tabButtons.get(state.tab).id);
    renderContext();
    if (state.tab==='identidad') {
      panel.replaceChildren(identity()); return;
    }
    try {
      const snap=gov.snapshot(state.context);
      panel.replaceChildren(state.tab==='resumen' ? capture(snap) : improve(snap));
    } catch (err) {
      panel.replaceChildren(node('p','lg-box','No se pudo abrir el registro de este contexto.'));
      tell(err instanceof Error?err.message:'No se pudo cargar la memoria local.',true);
    }
  }
  const api={refresh:render};
  mountedLabs.set(element,api);
  render();
  return api;
}
