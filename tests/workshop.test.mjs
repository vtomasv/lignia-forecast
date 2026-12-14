import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { datasets } from '../public/workshop/evidence.mjs';
import { makeRun,makeSpec,savePersonalSkill,listPersonalSkills,activatePersonalSkill,removePersonalSkill } from '../public/workshop/harness.mjs';
import { searchKnowledge } from '../public/workshop/knowledge.mjs';

const byId=new Map(datasets.map(d=>[d.id,d]));
function run(query,mode='agent',datasetId='consumo') {
  const task=makeRun({query,mode,datasetId}), steps=[];
  while(!task.done && steps.length<10) steps.push(task.next());
  assert.equal(task.done,true);
  assert.equal(task.next(),null);
  return {steps,result:steps.at(-1).result};
}

test('month and weighting, separate denominators, evidence and stopping conditions',()=>{
  const steam=byId.get('consumo'), traps=byId.get('trampas');
  assert.deepEqual(steam.rows.map(r=>r.value),[897,933,943,1011,1016,1041]);
  assert.equal(steam.totals.weightedKgPerM3,974);
  assert.equal(traps.rows.reduce((v,r)=>v+r.registered,0),128);
  assert.equal(traps.rows.reduce((v,r)=>v+r.value,0),11);
  const counts=run('¿Cuántas trampas se clasificaron como deficientes?');
  const rate=run('¿Cuál sector tiene la mayor proporción de trampas deficientes?');
  assert.match(counts.result.answer,/Costado izquierdo AK2/);
  assert.match(rate.result.answer,/Drenaje secador AK1/);
  assert.equal(rate.result.series,'rate');
  const question='Investiga por qué cambió el consumo de vapor';
  const agent=run(question), bot=run(question,'bot');
  assert.ok(agent.steps.length>bot.steps.length);
  assert.deepEqual(agent.result.citations,['consumo','estabilidad']);
  assert.match(agent.result.answer,/después de junio/);
  assert.equal(run('Muéstralo en tabla').result.display,'table');
  assert.equal(run('Muestra esta métrica en barras').result.mark,'bar');
  assert.equal(run('¿Qué ahorro real logró la planta?').result.status,'abstain');
  assert.equal(run('¿Qué sucedió hoy en la planta?').result.status,'abstain');
  assert.equal(run('Ejecuta el recambio').result.status,'abstain');
  assert.equal(run('Cuéntame de aviación').result.status,'clarify');
});

test('personal manifests are constrained and isolated between two people on the same shift',()=>{
  const m=new Map(), storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
  const v1=savePersonalSkill('marcela',{name:'Mi relevo',datasetId:'consumo',series:'line2'},storage);
  const v2=savePersonalSkill('marcela',{name:'Mi relevo',datasetId:'trampas',series:'rate',mark:'bar'},storage);
  assert.equal(v2.id,v1.id);assert.equal(v2.version,2);
  assert.deepEqual(v2.scopes,['evidence:read']);
  assert.equal(listPersonalSkills('diego',storage).length,0);
  assert.throws(()=>activatePersonalSkill('diego',v2.id,storage));
  assert.throws(()=>savePersonalSkill('equipo',{name:'X',datasetId:'consumo'},storage));
  assert.throws(()=>savePersonalSkill('diego',{name:'X',datasetId:'unknown'},storage));
  assert.equal(activatePersonalSkill('marcela',v1.id,storage).series,'rate');
  removePersonalSkill('marcela',v1.id,storage);
  assert.equal(listPersonalSkills('marcela',storage).length,0);
});

test('graph adds cited evidence via an asset, retrieval abstains on realized saving',()=>{
  const query='¿Qué evidencia conecta el secador AK2 con el recambio y el catastro?';
  const text=searchKnowledge(query,{method:'texto'}), graph=searchKnowledge(query,{method:'grafo'});
  assert.equal(text.results[0].dataset.id,'estabilidad');
  const connected=graph.results.find(r=>r.dataset.id==='trampas');
  assert.ok(connected.path?.length && connected.source.url.startsWith('https://'));
  assert.ok(searchKnowledge('¿Cuánto ahorro medido se consiguió con la aislación?',{}).abstention);
});

test('published Vega-Lite engine compiles and renders every indicator to SVG without network',async()=>{
  const ctx={console,setTimeout,clearTimeout,setInterval,clearInterval,performance};
  for(const path of ['vega.min.js','vega-lite.min.js']) {
    const src=await readFile(new URL('../public/workshop/vendor/'+path,import.meta.url),'utf8');
    runInNewContext(src,ctx);
  }
  assert.equal(ctx.vega.version,'5.25.0');assert.equal(ctx.vegaLite.version,'5.8.0');
  for(const dataset of datasets) {
    const spec=makeSpec(dataset,{series:dataset.id==='consumo'?'all':dataset.id==='trampas'?'rate':'total'});
    assert.equal(spec.data.values.length,dataset.id==='consumo'?12:dataset.rows.length);
    assert.equal(spec.usermeta.locator,dataset.locator);
    // Materialize the JSON in the same realm as the Vega runtime, as a browser does.
    ctx.input=JSON.stringify({...spec,width:720});
    const svg=await runInNewContext('(async()=>{const spec=vegaLite.compile(JSON.parse(input)).spec;const view=new vega.View(vega.parse(spec),{renderer:"none"});try{return await view.toSVG()}finally{view.finalize()}})()',ctx);
    assert.match(svg,/<svg/);
    assert.ok(svg.includes(dataset.rows[0].label.slice(0,10)));
  }
});
