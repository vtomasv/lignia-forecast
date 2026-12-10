import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGovernance, DEMO_CASES, GOVERNANCE_CONTEXT, runIdentityDemo } from '../public/workshop/governance.mjs';
const actor={author:'Equipo de datos'}, review={reviewer:'Encargada de turno',approve:true,reason:'Verifiqué las siete fichas reservadas.'};
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
test('enseñanza separada, revisión independiente, publicación, persistencia y reversión',()=>{
  const storage=memory(), g=createGovernance({storage});
  assert.equal(g.snapshot().active.tag,'v1');
  assert.throws(()=>g.distill(actor),/dos casos/);
  assert.equal(g.seedTraining().length,4);
  assert.equal(g.seedTraining().length,0);
  const note=g.captureNote({expert:'Turno A',observation:'El dato llegó al cierre del turno.',source:'Acta de ejemplo'});
  assert.equal(note.caseId,null);
  const p=g.distill(actor), q=g.distill({author:'Otra persona'});
  assert.equal(p.sourceIds.length,4);assert.equal(p.training.correct,4);assert.equal(p.ruleId,'verified');
  assert.throws(()=>g.promote(p.id),/requieren/);
  assert.throws(()=>g.review(p.id,review),/evaluada/);
  const ev=g.evaluate(p.id);
  assert.deepEqual([ev.correct,ev.total,ev.baselineCorrect,ev.regressions,ev.passed],[7,7,2,0,true]);
  assert.ok(ev.results.every(x=>!DEMO_CASES.training.some(t=>t.id===x.caseId)));
  assert.throws(()=>g.review(p.id,{...review,reviewer:'EQUIPO DE DATOS'}),/distinta/);
  g.review(p.id,review);g.evaluate(q.id);g.review(q.id,review);
  const hard=DEMO_CASES.heldout[1].features;
  assert.equal(g.assess(hard).decision,'continuar');
  assert.equal(g.promote(p.id).tag,'v2');
  assert.equal(g.promote(p.id).tag,'v2');
  assert.throws(()=>g.promote(q.id),/base cambió/);
  const second=createGovernance({storage});
  assert.equal(second.assess(hard).decision,'investigar');
  assert.equal(second.snapshot().previous.tag,'v1');
  const again=second.distill(actor);
  assert.equal(second.evaluate(again.id).passed,false);
  assert.throws(()=>second.review(again.id,review),/superar/);
  const refused=second.review(again.id,{...review,approve:false,reason:'Iguala a la base.'});
  assert.equal(refused.status,'rechazada');
  assert.throws(()=>g.rollback({...review,reason:''}),/motivo/);
  assert.equal(second.rollback(review).tag,'v1');
  assert.equal(g.assess(hard).decision,'continuar');
  assert.throws(()=>g.rollback(review),/anterior/);
  assert.ok(g.snapshot().audit.some(e=>e.action==='reversión'));
  assert.equal(g.snapshot().versions.length,2);
});
test('memoria por contexto, nota libre y controles de procedencia',()=>{
  const g=createGovernance(), other={...GOVERNANCE_CONTEXT,plant:'Otra planta'};
  const n=g.captureNote({context:other,expert:'Persona de prueba',source:'Bitácora ficticia',observation:'Registro tardío.'});
  assert.equal(n.context.plant,'Otra planta');
  assert.equal(g.snapshot(other).notes.length,1);assert.equal(g.snapshot().notes.length,0);
  assert.throws(()=>g.seedTraining(other),/Plywood/);
  assert.throws(()=>g.captureNote({expert:'x',source:'x',observation:'x',caseId:'E3',decision:'continuar'}),/práctica/);
  assert.equal(g.snapshot().notes.length,0);
});
test('errores y datos de enseñanza incompletos bloquean promoción',()=>{
  const g=createGovernance();
  for(const c of DEMO_CASES.training.slice(0,2))
    g.captureNote({expert:'x',source:'ficha',observation:c.title,caseId:c.id,decision:'investigar'});
  const p=g.distill(actor),e=g.evaluate(p.id);
  assert.equal(p.ruleId,'total');assert.equal(e.passed,false);
  assert.throws(()=>g.review(p.id,review),/superar/);
  assert.equal(g.snapshot().active.tag,'v1');
});
test('intercambio firmado, permiso mínimo, fecha, audiencia y uso único',async()=>{
  for (const [mode,ok,reason] of [
    ['permitida',true,/autorizada/],['denegada',false,/solo permite/],
    ['expirada',false,/vencida/],['repetida',false,/repetida/],['audiencia',false,/audiencia/]
  ]){
    const r=await runIdentityDemo(mode);
    assert.equal(r.ok,ok);assert.match(r.reason,reason);
    assert.ok(r.nonce&&r.correlationId&&r.trace.length>=3);
    assert.ok(ok?r.receipt.correlationId===r.correlationId:!r.receipt);
  }
});
