export const sensors=Array.from({length:48},(_,i)=>`S${String(i+1).padStart(2,'0')}`);
export const num=(value:number,digits=1)=>new Intl.NumberFormat('es-CL',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);
export function reading(sensor:string,hour:number):number {
  const id=Number(sensor.slice(1));
  if(id===31){const drift=Math.max(0,hour+29/3)*(10.82/(29/3));return 70.08+drift+Math.sin(hour*9.2)*.16+Math.sin(hour*21)*.1;}
  const base=68+((id*17)%140)/10;
  return base+Math.sin(hour*.52+id)*.4+Math.sin(hour*6.4+id*2)*.16+Math.sin(hour*14+id)*.09;
}
export const current=(sensor:string)=>sensor==='S31'?80.9:reading(sensor,0);
export function prediction(sensor:string,hour:number,scenario='baseline'){
  const now=current(sensor);
  if(sensor!=='S31')return now+Math.sin(hour*.4)*.3;
  if(scenario==='now')return hour<.5?now+hour*2.2:82-(1-Math.exp(-(hour-.5)*.55))*6;
  if(scenario==='later')return hour<1.25?now+hour*2.24:83.7-(1-Math.exp(-(hour-1.25)*.5))*7;
  return now+hour*(4.1/(11/6));
}
export const hourLabel=(h:number)=>{const minutes=((Math.round(h*60)%1440)+1440)%1440;return `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;};
export function forecastQuantile(sensor:string,hour:number,quantile:number){if(sensor!=='S31')return prediction(sensor,hour)+(quantile-.5)*hour*.625;const slope=quantile===.1?4.1/(17/6):quantile===.9?4.1/(7/6):4.1/(11/6);return current(sensor)+hour*slope;}
export const series=(sensor:string,history=12,step=.1)=>Array.from({length:Math.round(history/step)+1},(_,i)=>({hour:-history+i*step,value:reading(sensor,-history+i*step)}));
export function cardData(sensor='S31',horizon=6,scenario='baseline',view='forecast') {const risk=sensor==='S31';return {card:`forecast.${sensor}`,simulation:true,view,selectedScenario:scenario,unit:'índice operacional',now:{time:'00:00',value:current(sensor)},limit:85,forecast:{horizonHours:horizon,p10:forecastQuantile(sensor,horizon,.1),p50:forecastQuantile(sensor,horizon,.5),p90:forecastQuantile(sensor,horizon,.9),coverage:.8,crossing:risk?{p10:'01:10',p50:'01:50',p90:'02:50',before0300:19,scenarios:20}:null},model:risk?{name:'Deriva v1',fitSince:'14:20',backtestMAE:3.7}:{name:'Estabilidad v1',fitSince:'12:00',backtestMAE:.4},scenarios:risk?{now:{max:82,margin:3},later:{max:83.7,margin:1.3}}:null,source:'Datos sintéticos para la charla CMPC · no corresponden a operación real'};}

export function canvasData(state:{view:string;sensor:string;horizon:number;history:number;scenario:string;waterTarget:number;pulseMode:string}) {
  if(state.view==='water')return {card:'water.line2',simulation:true,baseline:100,current:82.5,target:state.waterTarget,originalTarget:75,originalGoalProgress:0.7,levers:[{action:'Recircular agua de proceso',effect:-3.2,cost:'bajo'},{action:'Detectar fugas',effect:-2.5,cost:'medio'},{action:'Optimizar lavado',effect:-1.8,cost:'medio'}],effectUncertainty:.8};
  if(state.view==='pulse')return {card:'pulse.line2',simulation:true,historyHours:12,mode:state.pulseMode,sensors:sensors.map(id=>({id,current:current(id),status:id==='S31'?'drift':'stable',since:id==='S31'?'14:20':null}))};
  if(state.view==='production')return {card:'production.line2',simulation:true,shift:'noche',productionImpactPercent:-6.4,equipment:['Bomba 1','Bomba 2','Bomba 3','Secador'].map(name=>({name,availability:name==='Bomba 3'?.889:1,stop:name==='Bomba 3'?{start:'03:10',end:'03:50',minutes:40}:null}))};
  return cardData(state.sensor,state.horizon,state.scenario,state.view);
}
