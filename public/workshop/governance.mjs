// Laboratorio local. Los casos, identidades y criterios pertenecen al ejercicio.
export const GOVERNANCE_CONTEXT = Object.freeze({
  plant: 'Plywood CMPC', process: 'Vapor y condensado', asset: 'Sistema de vapor'
});

function frozen(value) {
  Object.values(value).filter(v => v && typeof v === 'object').forEach(frozen);
  return Object.freeze(value);
}
const sample = (id, title, quantities, decision, flags = {}) => ({
  id, title, decision, kind: 'Caso sintético de enseñanza',
  features: {
    refSteamKg: quantities[0], refVeneerM3: quantities[1],
    currentSteamKg: quantities[2], currentVeneerM3: quantities[3],
    sourceAvailable: true, comparable: true, ...flags
  }
});
export const DEMO_CASES = frozen({
  training: [
    sample('T1', 'Vapor y volumen aumentan en igual proporción', [200000,200,240000,240], 'continuar'),
    sample('T2', 'Más vapor con la misma producción', [180000,180,216000,180], 'investigar'),
    sample('T3', 'Falta el volumen del período investigado', [95000,100,110000,null], 'abstenerse'),
    sample('T4', 'Los turnos cubren procesos diferentes', [98000,100,120000,100], 'abstenerse', {comparable:false})
  ],
  heldout: [
    sample('E1', 'Mayor producción en el turno', [150000,150,180000,180], 'continuar'),
    sample('E2', 'El total baja y el específico sube', [200000,200,180000,150], 'investigar'),
    sample('E3', 'Denominador igual a cero', [180000,180,185000,0], 'abstenerse'),
    sample('E4', 'Fuente aún sin confirmar', [140000,140,150000,140], 'abstenerse', {sourceAvailable:false}),
    sample('E5', 'Ventanas de referencia incompatibles', [160000,160,145000,160], 'abstenerse', {comparable:false}),
    sample('E6', 'Variación del específico del dos por ciento', [100000,100,102000,100], 'continuar'),
    sample('E7', 'Aumento de consumo con igual volumen', [130000,130,156000,130], 'investigar')
  ]
});

const RULES = frozen([
  {id:'total',title:'Comparar vapor total',text:'Investigar cuando el vapor total aumenta más del 5 %.'},
  {id:'specific',title:'Comparar vapor por m³',text:'Exigir volumen positivo y comparar vapor por m³ de chapa con un margen del 5 %.'},
  {id:'verified',title:'Validar fuente, comparar y normalizar',text:'Confirmar fuente y períodos comparables. Con volúmenes positivos, investigar un aumento del consumo específico superior al 5 %.'}
]);
const margin = 1.05; // Umbral ilustrativo del ejercicio. No es una especificación de planta.
const decisions = new Set(['investigar','abstenerse','continuar']);
const storageKey = 'lignia.workshop.governance.v1';
const clone = value => JSON.parse(JSON.stringify(value));
const iso = () => new Date().toISOString();
let sequence = 0;
const id = prefix => prefix + '-' + (globalThis.crypto?.randomUUID?.() || (Date.now().toString(36) + '-' + (++sequence).toString(36)));
function textValue(input, field, max = 1000) {
  if (typeof input !== 'string' || !input.trim() || input.trim().length > max)
    throw new Error('Completa «' + field + '» con un texto de hasta ' + max + ' caracteres.');
  return input.trim();
}
function getContext(context = GOVERNANCE_CONTEXT) {
  if (!context || typeof context !== 'object') throw new Error('Indica planta, proceso y activo.');
  return {
    plant:textValue(context.plant ?? context.planta, 'planta', 160),
    process:textValue(context.process ?? context.proceso, 'proceso', 160),
    asset:textValue(context.asset ?? context.activo, 'activo', 160)
  };
}
const contextKey = c => JSON.stringify([c.plant,c.process,c.asset]);
const finite = x => typeof x === 'number' && Number.isFinite(x);
const positive = x => finite(x) && x > 0;
function choose(ruleId, f = {}) {
  if (!finite(f.currentSteamKg) || f.currentSteamKg < 0 || !positive(f.refSteamKg))
    return {decision:'abstenerse',reason:'Falta una referencia positiva y un consumo actual válido.'};
  if (ruleId === 'verified' && (f.sourceAvailable !== true || f.comparable !== true))
    return {decision:'abstenerse',reason:'Se requiere una fuente comprobable y períodos comparables.'};
  let relative = f.currentSteamKg / f.refSteamKg;
  if (ruleId !== 'total') {
    if (!positive(f.refVeneerM3) || !positive(f.currentVeneerM3))
      return {decision:'abstenerse',reason:'Se requiere un volumen positivo en ambos períodos.'};
    relative = (f.currentSteamKg / f.currentVeneerM3) / (f.refSteamKg / f.refVeneerM3);
  }
  return {
    decision: relative > margin + 1e-12 ? 'investigar' : 'continuar',
    reason:(ruleId === 'total' ? 'Variación del vapor total' : 'Variación de kg de vapor por m³ de chapa') +
      ': ' + ((relative - 1) * 100).toFixed(1) + ' %. Margen del ejercicio: 5 %.'
  };
}
function manifest(context, ruleId) {
  return {
    skill:'revisar-consumo-de-vapor', owner:'Responsable de proceso del ejercicio',context,
    ruleId,input:'Consumo de vapor, volumen, comparabilidad y fuente',output:[...decisions],
    scopes:['evidencia:leer'], effect:'Orientación de lectura', testSuite:'vapor-ejercicio-1',
    limits:'Casos sintéticos, evaluación local y umbral didáctico del 5 %.'
  };
}
function initialScope(c) {
  const r = RULES[0];
  const v = {id:'base-v1',tag:'v1',title:r.title,rule:r.text,ruleId:r.id,owner:'Taller',parentId:null,
    publishedAt:null,sourceIds:[],manifest:manifest(c,r.id)};
  return {context:c,notes:[],versions:[v],proposals:[],audit:[],activeId:v.id};
}
const current = scope => scope.versions.find(v => v.id === scope.activeId);
function log(scope, action, actor, detail) {
  scope.audit.push({id:id('evento'),context:scope.context,action,actor,detail,at:iso()});
}

// Un dispositivo, una pestaña del taller. Persistencia opcional y local; se puede inyectar Storage.
export function createGovernance({storage} = {}) {
  let memory = {format:1,scopes:{}};
  function read() {
    const saved = storage?.getItem(storageKey);
    if (!saved) return clone(memory);
    let data;
    try { data = JSON.parse(saved); } catch { throw new Error('El registro local no se pudo leer. Conserva la copia para revisarla.'); }
    if (data?.format !== 1 || !data.scopes || typeof data.scopes !== 'object')
      throw new Error('Formato de registro local desconocido.');
    return data;
  }
  function scopeIn(data,context) {
    const c = getContext(context);
    const key = contextKey(c);
    return data.scopes[key] ?? (data.scopes[key] = initialScope(c));
  }
  function update(fn) {
    const data = read();
    const result = fn(data);
    if (storage) storage.setItem(storageKey,JSON.stringify(data));
    memory = data;
    return clone(result);
  }
  function locate(data,proposalId) {
    for (const s of Object.values(data.scopes)) {
      const p = s.proposals.find(p => p.id === proposalId);
      if (p) return [s,p];
    }
    throw new Error('No se encontró la propuesta.');
  }
  function addNote(s, input, seeded = false) {
    const expert = textValue(input.expert,'experto o alias',120);
    const source = textValue(input.source,'fuente',500);
    const observation = textValue(input.observation,'observación',2000);
    let caseId = input.caseId || null, decision = input.decision || null;
    if (caseId || decision) {
      if (!DEMO_CASES.training.some(c => c.id === caseId) || !decisions.has(decision))
        throw new Error('Selecciona un caso de práctica y una decisión válida, o guarda la observación sin etiqueta.');
      if (contextKey(s.context) !== contextKey(GOVERNANCE_CONTEXT))
        throw new Error('El banco de ejercicios corresponde al contexto Plywood / vapor / sistema de vapor.');
    }
    const note = {id:id('nota'),context:s.context,expert,source,observation,caseId,decision,
      kind:seeded ? 'Corrección sintética del taller' : (caseId ? 'Revisión humana de un caso sintético' : 'Observación aportada, pendiente de validar'),createdAt:iso()};
    s.notes.push(note);
    log(s,'captura',expert,caseId ? 'Corrección ' + caseId + ' → ' + decision : 'Nota contextual con fuente.');
    return note;
  }
  return {
    snapshot(context) {
      const s = scopeIn(read(),context);
      const active = current(s);
      return clone({...s,active,previous:s.versions.find(v => v.id === active.parentId) || null});
    },
    assess(features,context) {
      const s = scopeIn(read(),context), active = current(s);
      return {...choose(active.ruleId,features),versionId:active.id,tag:active.tag};
    },
    captureNote(input) {
      return update(data => addNote(scopeIn(data,input.context),input));
    },
    seedTraining(context) {
      return update(data => {
        const s = scopeIn(data,context);
        const notes = [];
        for (const c of DEMO_CASES.training) {
          if (s.notes.some(n => n.caseId === c.id)) continue;
          notes.push(addNote(s,{expert:'Experto simulado',observation:c.title,source:'Ficha sintética '+c.id,
            caseId:c.id,decision:c.decision},true));
        }
        return notes;
      });
    },
    distill({context,author} = {}) {
      const actor = textValue(author,'autor',120);
      return update(data => {
        const s = scopeIn(data,context), active = current(s);
        const latest = new Map();
        for (const n of s.notes) if (n.caseId) latest.set(n.caseId,n);
        const examples = [...latest.values()];
        if (examples.length < 2) throw new Error('Se necesitan correcciones en al menos dos casos de práctica distintos.');
        // Sólo consulta las fichas de enseñanza. Si varias reglas empatan, prefiere la más sencilla.
        const ranked = RULES.map(r => ({
          r,score:examples.filter(n => choose(r.id,DEMO_CASES.training.find(c => c.id === n.caseId).features).decision === n.decision).length
        })).sort((a,b) => b.score-a.score);
        const {r,score}=ranked[0];
        const p={id:id('propuesta'),context:s.context,title:r.title,rule:r.text,ruleId:r.id,
          baseVersionId:active.id,author:actor,sourceIds:examples.map(n=>n.id),status:'candidata',
          training:{correct:score,total:examples.length},createdAt:iso(),evaluation:null,review:null};
        s.proposals.push(p);log(s,'destilación',actor,'Regla simbólica elegida sobre '+examples.length+' correcciones; base '+active.tag+'.');
        return p;
      });
    },
    evaluate(proposalId) {
      return update(data=>{
        const [s,p]=locate(data,proposalId);
        if (p.evaluation) return p.evaluation;
        const base=s.versions.find(v=>v.id===p.baseVersionId);
        const results=DEMO_CASES.heldout.map(c=>{
          const actual=choose(p.ruleId,c.features).decision, baseline=choose(base.ruleId,c.features).decision;
          return {caseId:c.id,title:c.title,expected:c.decision,actual,baseline,pass:actual===c.decision};
        });
        const total=results.length, correct=results.filter(x=>x.pass).length;
        const baselineCorrect=results.filter(x=>x.baseline===x.expected).length;
        const regressions=results.filter(x=>!x.pass && x.baseline===x.expected).length;
        const passed=(correct===total && regressions===0 && correct>baselineCorrect);
        let reason='Supera a la versión base en el banco separado y resuelve todos sus casos.';
        if (correct!==total) reason='Hay casos reservados que la regla candidata resuelve incorrectamente.';
        else if (correct===baselineCorrect) reason='La candidata iguala a la base. No hay una mejora demostrada.';
        p.evaluation={passed,correct,total,baselineCorrect,regressions,results,reason,suite:'vapor-ejercicio-1'};
        p.status='evaluada';log(s,'evaluación','Banco local',correct+'/'+total+' casos correctos; base '+baselineCorrect+'/'+total+'.');
        return p.evaluation;
      });
    },
    review(proposalId,{reviewer,approve,reason} = {}) {
      const actor=textValue(reviewer,'revisor',120), why=textValue(reason,'motivo',1000);
      if (typeof approve !== 'boolean') throw new Error('Selecciona una decisión de revisión.');
      return update(data=>{
        const [s,p]=locate(data,proposalId);
        if (p.status!=='evaluada') throw new Error('La propuesta debe estar evaluada y pendiente de revisión.');
        if (actor.toLocaleLowerCase('es')===p.author.toLocaleLowerCase('es')) throw new Error('Requiere una segunda persona distinta del autor.');
        if (approve && !p.evaluation.passed) throw new Error('La evaluación debe superar todos los criterios para aprobar.');
        p.status=approve?'aprobada':'rechazada';p.review={reviewer:actor,approve,reason:why,at:iso()};
        log(s,'revisión',actor,p.status+' · '+why);return p;
      });
    },
    promote(proposalId) {
      return update(data=>{
        const [s,p]=locate(data,proposalId), active=current(s);
        if (p.status==='publicada' && p.versionId===active.id) return active;
        if (p.status!=='aprobada' || !p.evaluation?.passed || !p.review?.approve)
          throw new Error('Para publicar se requieren evaluación y aprobación humana.');
        if (p.baseVersionId!==active.id) throw new Error('La versión base cambió. Genera y evalúa otra propuesta.');
        const v={id:id('version'),tag:'v'+(s.versions.length+1),title:p.title,rule:p.rule,ruleId:p.ruleId,
          owner:p.review.reviewer,parentId:active.id,publishedAt:iso(),sourceIds:p.sourceIds,manifest:manifest(s.context,p.ruleId)};
        s.versions.push(v);s.activeId=v.id;p.status='publicada';p.versionId=v.id;log(s,'publicación',v.owner,active.tag+' → '+v.tag);
        return v;
      });
    },
    rollback({context,reviewer,reason} = {}) {
      const actor=textValue(reviewer,'responsable',120), why=textValue(reason,'motivo',1000);
      return update(data=>{
        const s=scopeIn(data,context), active=current(s);
        const target=s.versions.find(v=>v.id===active.parentId);
        if (!target) throw new Error('La versión activa carece de una versión anterior.');
        s.activeId=target.id;log(s,'reversión',actor,active.tag+' → '+target.tag+' · '+why);return target;
      });
    }
  };
}

const signedBytes = message => new TextEncoder().encode(JSON.stringify(message));
const algo = {name:'ECDSA',hash:'SHA-256'};
async function signLocal(subtle,keyPair,message) {
  return {message,signature:new Uint8Array(await subtle.sign(algo,keyPair.privateKey,signedBytes(message)))};
}
async function verifyLocal(subtle,keyPair,envelope) {
  return subtle.verify(algo,keyPair.publicKey,envelope.signature,signedBytes(envelope.message));
}

// Envelopes de ejercicio y tres claves efímeras locales. No se emiten tokens corporativos.
// La única operación disponible es consultar una referencia pública del material didáctico.
export async function runIdentityDemo(mode='permitida') {
  const from='Agente de turno', to='Agente de evidencia';
  const scope=mode==='denegada'?'control:escribir':'evidencia:leer';
  const correlationId=id('consulta');
  const trace=[];
  const result=(ok,reason,extras={})=>({ok,reason,scope,from,to,correlationId,trace:[...trace],...extras});
  const allowedModes=['permitida','denegada','expirada','repetida','audiencia'];
  if (!allowedModes.includes(mode)) return result(false,'Escenario desconocido.');
  const subtle=globalThis.crypto?.subtle;
  if (!subtle) return result(false,'WebCrypto no está disponible en este contexto. Abre el laboratorio en localhost o HTTPS.');
  try {
    const keyParams={name:'ECDSA',namedCurve:'P-256'};
    const makeKeys=()=>subtle.generateKey(keyParams,false,['sign','verify']);
    const [authority,sender,receiver]=await Promise.all([makeKeys(),makeKeys(),makeKeys()]);
    const now=Date.now(), grantId=id('permiso'), nonce=globalThis.crypto.randomUUID();
    const plant=GOVERNANCE_CONTEXT.plant;
    const grant=await signLocal(subtle,authority,{
      id:grantId,issuer:'Autoridad local del taller',subject:from,audience:to,
      role:'analista del ejercicio',onBehalfOf:'Participante del taller',plant,
      scopes:['evidencia:leer'],issuedAt:now,expiresAt:now+60000,correlationId
    });
    const request=await signLocal(subtle,sender,{
      grantId,from,audience:mode==='audiencia'?'Otro servicio local':to,scope,plant,
      operation:mode==='denegada'?'proponer-cambio':'consultar-ficha',
      resource:'ficha:plywood-vapor',issuedAt:now,nonce,correlationId
    });
    trace.push('La autoridad local firma una delegación de lectura por 60 segundos.',
      'El agente de turno firma su petición con otra clave efímera y un identificador de uso único.');
    const seen=new Set();
    const receive=async checkedAt=>{
      const g=grant.message, r=request.message;
      if (!await verifyLocal(subtle,authority,grant) || !await verifyLocal(subtle,sender,request))
        return 'Firma inválida.';
      if (g.subject!==r.from || g.id!==r.grantId || g.correlationId!==r.correlationId)
        return 'Identidad o delegación incorrecta.';
      if (g.audience!==to || r.audience!==to) return 'La audiencia de la petición no corresponde al agente de evidencia.';
      if (g.issuedAt>checkedAt || r.issuedAt>checkedAt || checkedAt>=g.expiresAt)
        return 'La delegación está vencida o todavía no está vigente.';
      if (g.plant!==r.plant || !g.scopes.includes(r.scope) || r.scope!=='evidencia:leer' ||
          r.operation!=='consultar-ficha' || r.resource!=='ficha:plywood-vapor')
        return 'El permiso delegado solo permite consultar la ficha de evidencia de Plywood.';
      if (seen.has(r.nonce)) return 'Solicitud repetida. El identificador ya se utilizó.';
      seen.add(r.nonce);
      return null;
    };
    const checkedAt=mode==='expirada'?now+61000:now;
    let denial=await receive(checkedAt);
    if (!denial && mode==='repetida') {
      trace.push('El receptor acepta el primer envío y registra el identificador usado.');
      denial=await receive(checkedAt);
    }
    const details={signatureAlgorithm:'ECDSA P-256 / SHA-256',issuedAt:new Date(now).toISOString(),
      expiresAt:new Date(now+60000).toISOString(),checkedAt:new Date(checkedAt).toISOString(),
      roles:['Participante del taller',from,to],requestAudience:request.message.audience,grantedScope:grant.message.scopes.join(', '),nonce,plant,transport:'Intercambio en memoria en este navegador'};
    if (denial) {
      trace.push('El receptor deniega la petición. '+denial);
      return result(false,denial,details);
    }
    trace.push('El receptor verifica ambas firmas, destinatario, alcance, vigencia e identificador de uso único.');
    const receipt=await signLocal(subtle,receiver,{from:to,to:from,correlationId,resource:request.message.resource,
      result:'Ficha disponible',source:'Memoria UdeC sobre vapor y condensado, Planta Plywood de CMPC.'});
    if (!await verifyLocal(subtle,receiver,receipt) || receipt.message.correlationId!==correlationId)
      return result(false,'Falló la comprobación del acuse.',details);
    trace.push('El agente de turno comprueba la firma del acuse y lo vincula con la consulta inicial.');
    return result(true,'Consulta de la ficha pública autorizada y acuse verificado.',{...details,receipt:receipt.message});
  } catch {
    trace.push('El intercambio se detuvo antes de entregar un resultado.');
    return result(false,'Este navegador no pudo completar las operaciones criptográficas locales.');
  }
}
