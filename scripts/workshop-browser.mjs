import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, relative, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const mime = {'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'};
const chrome = process.env.CHROME_BIN || ['/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
assert(chrome && existsSync(chrome), 'Instala Chromium o indica el ejecutable en CHROME_BIN.');
await Promise.all(['index.html','LignIA_Taller_CMPC.html'].map(f => readFile(join(dist,f))));
const profile = await mkdtemp(join(tmpdir(),'lignia-chrome-'));
const server = createServer(async (req,res) => {
  try {
    const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file = resolve(dist,'.'+path+(path.endsWith('/')?'index.html':''));
    if (relative(dist,file).startsWith('..')) { res.writeHead(403); res.end(); return; }
    const data = await readFile(file); res.writeHead(200,{'Content-Type':mime[extname(file)] || 'application/octet-stream'}); res.end(data);
  } catch { res.writeHead(404); res.end(); }
});

// Null-delimited CDP pipe. Chrome never exposes a debug port to the network.
function devtools(proc,onEvent) {
  let seq=0,buffer=''; const pending=new Map();
  function close(error) { for(const p of pending.values()){clearTimeout(p.timer);p.reject(error);} pending.clear(); }
  proc.once('error',close); proc.once('exit',(code,signal)=>close(new Error('Chromium terminó: '+(signal || code))));
  proc.stdio[3].on('error',close); proc.stdio[4].on('error',close); proc.stdio[4].setEncoding('utf8');
  proc.stdio[4].on('data',chunk=>{
    buffer+=chunk; let split;
    while((split=buffer.indexOf('\0'))!==-1) {
      const packet=JSON.parse(buffer.slice(0,split)); buffer=buffer.slice(split+1);
      if(!packet.id) {onEvent(packet);continue;}
      const p=pending.get(packet.id); if(!p) continue;
      clearTimeout(p.timer); pending.delete(packet.id);
      if(packet.error) p.reject(new Error(packet.error.message)); else p.resolve(packet.result);
    }
  });
  return (method,params={},sessionId)=>new Promise((resolve,reject)=>{
    const id=++seq;
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error('Tiempo agotado en '+method));},30000);
    pending.set(id,{resolve,reject,timer}); proc.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}

// Runs inside Chromium, using the same controls that a participant uses.
async function exercise(phase) {
  const q=s=>document.querySelector(s), click=s=>q(s).click();
  const check=(condition,why)=>{if(!condition) throw new Error(why);};
  const change=(selector,value)=>{const el=q(selector);el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));};
  const wait=async fn=>{for(let i=0;i<150;i++){if(fn())return;await new Promise(r=>setTimeout(r,100));}throw new Error('No llegó el estado: '+String(fn));};
  if(phase==='charts') {
    const ids=Array.from(q('#dataset-select').options,o=>o.value);
    check(['consumo','trampas','estabilidad','kappa','potencial','forestal'].every(id=>ids.includes(id)),'Falta un indicador publicado');
    for(const id of ids) {
      change('#dataset-select',id); click('#graph-view');
      await wait(()=>q('#chart-stage svg .role-mark')?.childElementCount>0);
      const spec=JSON.parse(q('#spec-json').textContent);
      check(spec.usermeta.evidenceId===id && spec.data.values.length>0 && q('#source-locator').textContent.trim(),'Gráfico sin fuente o datos de '+id);
      click('#table-view'); check(!q('#table-stage').hidden && q('#table-stage tbody').rows.length>0,'Tabla vacía de '+id);
    }
    click('#profile-button'); change('#persona-select','marcela'); change('#pref-dataset','estabilidad'); change('#pref-display','chart');
    q('.personal-skills').open=true; q('#skill-name').value='Revisión de prueba'; click('#save-skill'); click('#save-profile');
    check(q('#dataset-select').value==='estabilidad','La preferencia no se aplicó');
    return;
  }
  if(phase==='profiles') {
    check(q('#dataset-select').value==='estabilidad','La preferencia no persistió al recargar');
    click('#profile-button'); q('.personal-skills').open=true;
    check(q('#skill-list').textContent.includes('Revisión de prueba'),'El skill no persistió');
    change('#persona-select','diego');
    check(!q('#skill-list').textContent.includes('Revisión de prueba') && q('#pref-dataset').value==='consumo','Se mezclaron perfiles del mismo rol');
    change('#persona-select','marcela'); click('#skill-list button');
    check(q('#dataset-select').value==='estabilidad' && !q('#prefs-dialog').open,'No se ejecutó el skill');
    change('#mode-select','agent');
    for(const [question,label] of [['Investiga por qué cambió el consumo de vapor','Resultado'],['¿Qué ahorro real logró la planta?','Evidencia insuficiente']]) {
      q('#question-input').value=question; q('#request-form').requestSubmit();
      await wait(()=>q('#run-state').textContent==='Completada');
      check(q('#answer-label').textContent===label && q('#run-trace').children.length>1 && q('#answer-sources a'),'Resultado del agente: '+question);
    }
    click('[data-nav="conocimiento"]'); click('.kb-mode button:last-child'); click('.kb-examples button:nth-child(2)');
    check(q('.kb-status').textContent.includes('Grafo') && q('.kb-path') && q('.kb-cite a'),'El grafo no recuperó evidencia citada');
    click('[data-nav="laboratorio"]');
    const byText=s=>Array.from(q('#laboratorio').querySelectorAll('button')).find(b=>b.textContent===s);
    byText('Cargar cuatro casos de práctica').click(); byText('Mejora y versiones').click();
    check(!byText('Destilar regla candidata').disabled,'No se cargaron los casos en el laboratorio');
    byText('Identidad y permisos').click(); byText('Verificar intercambio').click();
    await wait(()=>q('#laboratorio .lg-state')?.textContent==='Acceso concedido');
  }
}

let proc, send, logs='';
try {
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port, standalone=origin+'/LignIA_Taller_CMPC.html';
  proc=spawn(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],
    {stdio:['ignore','ignore','pipe','pipe','pipe']});
  proc.stderr.setEncoding('utf8').on('data',s=>{logs=(logs+s).slice(-1500);});
  let standLoader; const external=[];
  send=devtools(proc,event=>{
    if(event.method!=='Network.requestWillBeSent')return;
    const p=event.params;
    if(p.type==='Document' && p.request.url===standalone)standLoader=p.loaderId;
    if(standLoader && p.loaderId===standLoader && ['Script','Stylesheet'].includes(p.type))external.push(p.request.url);
  });
  let sessionId;
  const command=(method,params={})=>send(method,params,sessionId);
  async function openTab() {
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    ({sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}));
    await Promise.all([command('Page.enable'),command('Runtime.enable'),command('Network.enable')]);
    await command('Network.setCacheDisabled',{cacheDisabled:true}); return targetId;
  }
  const evaluate=async expression=>{
    const r=await command('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  async function ready(expression) {
    for(let i=0;i<140;i++){
      try {if(await evaluate(expression))return;}catch(e){if(!/execution context|Cannot find context/i.test(e.message))throw e;}
      await delay(100);
    }
    throw new Error('No se ha cargado '+expression);
  }
  const chartReady="document.querySelector('#chart-stage svg .role-mark')?.childElementCount > 0";
  const firstTab=await openTab();
  await command('Page.navigate',{url:origin+'/'});
  await ready("document.querySelector('a.workshop-entry')?.textContent.includes('Taller CMPC')");
  await evaluate("setTimeout(()=>document.querySelector('a.workshop-entry').click(),0); true");
  await ready("location.pathname==='/workshop/' && "+chartReady);
  await evaluate('('+exercise.toString()+')("charts")');
  // A new tab shares localStorage without inheriting sessionStorage or live DOM.
  const integrated=await evaluate('location.href');
  await openTab(); await send('Target.closeTarget',{targetId:firstTab});
  await command('Page.navigate',{url:integrated});await ready(chartReady);
  await evaluate('('+exercise.toString()+')("profiles")');
  await command('Page.navigate',{url:standalone});await ready("location.pathname==='/LignIA_Taller_CMPC.html' && "+chartReady);
  assert(standLoader,'La demo autónoma no se navegó');assert.deepEqual(external,[],'El HTML autónomo solicitó JavaScript o CSS');
  console.log('OK · Forecast → taller, seis gráficos y tablas, dos perfiles, skills, agente, grafo, laboratorio y HTML autónomo.');
} catch(e) { if(logs)console.error(logs);throw e; }
finally {
  if(proc?.pid && proc.exitCode===null && proc.signalCode===null){
    const done=once(proc,'exit').catch(()=>{});
    send?.('Browser.close').catch(()=>{});await Promise.race([done,delay(1500,undefined,{ref:false})]);
    if(proc.exitCode===null && proc.signalCode===null)proc.kill('SIGKILL'); await done;
  }
  server.closeAllConnections(); if(server.listening)await new Promise(resolve=>server.close(resolve));
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
