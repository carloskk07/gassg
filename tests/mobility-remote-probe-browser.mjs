import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {once} from 'node:events';

// Disposable loopback only. Chrome injects an event into the real worker.
// No push provider, subscription, credentials, database or production account.
assert.equal(process.env.CI,'true');
const debug='http://127.0.0.1:9230';
const file=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><script>function esc(x){return String(x)} function route(){return "mobility"}</script><script src="./js/mobility.js"></script><body><section class="mobility-driver-inbox"></section></body></html>';
const ownerHtml='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<style>*{box-sizing:border-box}</style><link rel="stylesheet" href="./css/discovery.css">'+
 '<script>function esc(x){return String(x)} function route(){return location.hash.slice(1)} function shell(x){return x}</script>'+
 '<script src="./js/discovery-owner.js"></script><script src="./js/mobility.js"></script><body><main></main></body></html>';
const server=http.createServer((req,res)=>{
 const path=req.url.split('?')[0].slice(1);
 if(['sw.js','js/mobility.js','css/mobility.css','css/discovery.css','js/discovery-owner.js'].includes(path)){
  res.setHeader('Content-Type',path.endsWith('.css')?'text/css':'text/javascript');
  res.end(file(path));return;
 }
 res.setHeader('Content-Type','text/html');res.end(path==='owner.html'?ownerHtml:html);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const tab=await (await fetch(debug+'/json/new?about:blank',{method:'PUT'})).json();
const ws=new WebSocket(tab.webSocketDebuggerUrl);
await once(ws,'open');
const pending=new Map();
let seq=0,registrationId='';
ws.addEventListener('message',({data})=>{
 const msg=JSON.parse(data);
 if(msg.method==='ServiceWorker.workerRegistrationUpdated'){
  for(const entry of msg.params.registrations){
   if(entry.scopeURL===origin+'/'&&!entry.isDeleted)registrationId=entry.registrationId;
  }
 }
 const cb=pending.get(msg.id);
 if(!cb)return;
 clearTimeout(cb.timer);pending.delete(msg.id);
 if(msg.error)cb.reject(Error(msg.error.message));else cb.resolve(msg.result);
});
function send(method,params={}){
 return new Promise((resolve,reject)=>{
  const id=++seq;
  const timer=setTimeout(()=>reject(Error('Timeout '+method)),18000);
  pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
 });
}
async function evaluate(expression){
 const response=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
 if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);
 return response.result?.value;
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function poll(check,title){
 for(let i=0;i<60;i++){
  try{if(await check())return;}catch{}
  await sleep(180);
 }
 throw Error(title);
}
async function open(){
 await send('Page.navigate',{url:origin+'/#mobility'});
 await poll(()=>evaluate("location.origin==="+JSON.stringify(origin)+"&&document.readyState==='complete'&&typeof mobilityProbeExchange==='function'"),'page');
 await evaluate("(async()=>{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;return true})()");
 await poll(()=>registrationId&&evaluate('!!navigator.serviceWorker.controller'),'worker');
}
const read='(async()=>mobilityProbeExchange(await navigator.serviceWorker.ready))()';
// Drive the actual forms and click handlers from both Home entry URLs.
// This client lives only in the loopback page. Its RPCs cannot reach Supabase.
async function rideInChrome(mode,scenario){
 history.replaceState(null,'','/?modalidade='+mode+'#mobility');
 const root=document.querySelector('.mobility-driver-inbox');
 const s=mobilityRuntime,city={city:'sao-gabriel',name:'São Gabriel',uf:'RS'};
 const rider=crypto.randomUUID(),listing=crypto.randomUUID(),revision=crypto.randomUUID();
 const id=crypto.randomUUID(),events=[],other=crypto.randomUUID(),otherRevision=crypto.randomUUID();
 let tries=0,firstTicket='',secondTicket='',checks=0,replaced=false;
 const untilSettled=async()=>{
  for(let i=0;i<80&&(mobilityDesk.busy||mobilityDesk.pendingCall?.checking);i++)await new Promise(f=>setTimeout(f,15));
 };
 let online=false,record=null;
 const expires=()=>new Date(Date.now()+60000).toISOString();
 const client={async rpc(name,args){
  if(name==='mobility_my_requests')return {data:record?[record]:[]};
  if(name==='mobility_snapshot')return {data:args.p_request_id===id?record:null};
  if(name!=='mobility_dispatch_v1')throw Error('unexpected RPC');
  const action=args.p_action,a=args.p_args;
  events.push(action);
  if(action==='state')return {data:{cities:[city],listings:[],push:true,available:online?[{...city,mode}]:[]}};
  if(action==='preview'&&a.mode===mode){
   if(!online)return {data:{available:false}};
   if(replaced)return {data:{listing:other,revision:otherRevision,available:true,title:'Outro profissional',until:expires(),speed:25,base:500,km:200}};
   return {data:{listing,revision,available:true,title:'Condutor de teste',until:expires(),speed:25,base:300,km:150}};
  }
  if(action==='lookup'&&scenario==='lost'&&a.ticket===firstTicket&&a.listing===listing&&a.mode===mode&&
     Object.keys(a).sort().join(',')==='listing,mode,ticket'){
   if(++checks===1)throw Error('still offline');
   return {data:{found:true,id}};
  }
  if(action==='call'&&a.listing===(replaced?other:listing)&&a.revision===(replaced?otherRevision:revision)&&a.mode===mode&&a.ticket&&a.origin==='Centro'&&a.destination==='Vila Sul'){
   if(++tries===1)firstTicket=a.ticket;else secondTicket=a.ticket;
   if(tries===1&&scenario==='replacement'){replaced=true;return {data:{available:false}};}
   if(tries===1&&scenario==='empty'){online=false;return {data:{available:false}};}
   record={role:'rider',service:a.mode,id,origin:a.origin,destination:a.destination,status:'requested',expires_at:expires()};
   if(scenario==='lost')throw Error('response lost after commit');
   return {data:{id}};
  }
  throw Error('invalid parameters');
 }};
 Object.assign(s,{client,phase:'ready',user:{id:rider},items:[],detail:null,id:'',busy:false});
 mobilityDesk=mobilityNewDispatch();
 globalThis.BRL=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
 globalThis.render=()=>{root.innerHTML=mobilityDispatchPanel(s.items.some(mobilityActiveRequest),null)};
 const d=mobilityDesk;
 await mobilityLoadDispatch();
 const form=root.querySelector('[data-dispatch="rider"]');
 const fields=form.querySelector('[data-dispatch-route]');
 const initial=fields.hidden&&fields.disabled&&new FormData(form).get('mode')===mode;
 online=true;
 await mobilityWatchAvailability();
 const throttled=events.length===1;
 d.nextAvailability=0;
 await Promise.all([mobilityWatchAvailability(),mobilityWatchAvailability()]);
 const ready=!fields.hidden&&!fields.disabled&&form.querySelector('[data-dispatch-watch]').textContent.includes('online');
 form.elements.origin.value='Centro';
 form.elements.destination.value='Vila Sul';
 form.elements.distance.value='3,5';
 form.requestSubmit();
 await untilSettled();
 const choice=root.querySelector('.mobility-dispatch-choice');
 const preview=!record&&choice?.textContent.includes('8,25')&&choice.textContent.includes('Enviar pedido de '+mode);
 const submit=choice?.querySelector('button');
 submit?.click();submit?.click();
 await untilSettled();
 let guarded=true;
 if(scenario==='lost'){
  const check=root.querySelector('.mobility-check-call button');
  guarded=!!check&&!check.disabled&&!root.querySelector('[data-dispatch="rider"]')&&
   !root.innerHTML.includes(firstTicket)&&!root.textContent.includes('Vila Sul')&&tries===1&&checks===1;
  check?.click();check?.click();await untilSettled();
  guarded=guarded&&checks===2&&tries===1&&!d.pendingCall;
 }
 if(scenario==='replacement'){
  const next=root.querySelector('.mobility-dispatch-choice');
  submit?.click();await untilSettled();
  guarded=!!next&&!record&&tries===1&&next.textContent.includes('Outro profissional')&&
   next.textContent.includes('12,00')&&next.textContent.includes('Nenhum pedido foi enviado')&&
   next.textContent.includes('Centro')&&next.textContent.includes('Vila Sul');
  next?.querySelector('button')?.click();await untilSettled();
  guarded=guarded&&!!secondTicket&&firstTicket!==secondTicket&&tries===2;
 }
 if(scenario==='empty'){
  const waiting=root.querySelector('[data-dispatch="rider"]');
  guarded=!!waiting&&waiting.querySelector('[data-dispatch-route]').disabled&&
   !waiting.querySelector('[data-dispatch-empty]').hidden&&!root.querySelector('.mobility-dispatch-choice');
  online=true;d.nextAvailability=0;await mobilityWatchAvailability();
  const preserved=waiting?.elements.origin.value==='Centro'&&waiting?.elements.destination.value==='Vila Sul'&&
   !waiting?.querySelector('[data-dispatch-route]').disabled;
  return {initial,throttled,ready,preview,guarded,confirmed:!record&&tries===1&&preserved,events};
 }
 const confirmed=s.detail?.id===id&&s.detail.service===mode&&d.message.includes('Solicitação localizada');
 return {initial,throttled,ready,preview,guarded,confirmed,events};
}
// Exercise a direct listing and the normal rider entry. All calls stay in
// this page, including the server readback after the confirmation click.
async function alternativeInChrome(mode,direct){
 history.replaceState(null,'','/?modalidade='+mode+(direct?'&corrida='+crypto.randomUUID():'')+'#mobility');
 const root=document.querySelector('.mobility-driver-inbox');
 const s=mobilityRuntime,events=[];
 const expires=()=>new Date(Date.now()+60000).toISOString();
 const original={role:'rider',service:mode,id:crypto.randomUUID(),status:mode==='moto'?'rejected':'expired',
  origin:'Centro',destination:'Bairro '+('X'.repeat(105)),expires_at:expires()};
 const offer={listing:crypto.randomUUID(),revision:crypto.randomUUID(),mode,title:'Outro profissional',
  city:'sao-gabriel',cityName:'São Gabriel',uf:'RS',available:true,until:expires(),base:700,km:175};
 let created=null,priceChanged=false,online=false,staleTicket=null;
 const client={async rpc(name,args){
  if(name==='mobility_my_requests')return {data:created?[created,original]:[original]};
  if(name==='mobility_snapshot')return {data:created?.id===args.p_request_id?created:original};
  const a=args.p_args,action=args.p_action;
  events.push(action);
  if(name!=='mobility_dispatch_v1'||a.request!==original.id)throw Error('invalid original');
  if(action==='next_preview'&&Object.keys(a).join()==='request')return {data:online?offer:{available:false}};
  if(action==='next_call'&&a.mode===mode&&a.listing===offer.listing&&a.revision===offer.revision&&a.ticket&&
   a.city===offer.city&&a.uf===offer.uf&&Object.keys(a).sort().join()==='city,listing,mode,request,revision,ticket,uf'){
   if(!priceChanged){
    priceChanged=true;staleTicket=a.ticket;offer.revision=crypto.randomUUID();offer.base=850;
    return {data:{available:false}};
   }
   if(a.ticket===staleTicket)throw Error('stale ticket');
   created={...original,id:crypto.randomUUID(),status:'requested'};return {data:{id:created.id}};
  }
  throw Error('invalid request');
 }};
 Object.assign(s,{client,user:{id:crypto.randomUUID()},phase:'ready',items:[original],detail:original,id:original.id,busy:false});
 mobilityDesk=mobilityNewDispatch();
 const d=mobilityDesk;
 Object.assign(d,{phase:'ready',info:{cities:[],listings:[],available:[]},loaded:mobilityDeskKey()});
 globalThis.shell=content=>content;
 globalThis.render=()=>{
  const page=document.createElement('template');page.innerHTML=mobilityPage();
  const panel=page.content.querySelector('[data-alternative]');
  root.replaceChildren(...(panel?[panel]:[]));
  if(panel?.querySelector('[data-alternative-confirm]')&&page.content.querySelector('[data-direct-ride],[data-dispatch="rider"]'))
   throw Error('multiple booking forms');
 };
 const fits=()=>document.documentElement.scrollWidth<=innerWidth+1&&
  [...root.querySelectorAll('button')].every(el=>el.getBoundingClientRect().height>=44);
 const click=async key=>{
  const el=root.querySelector('[data-alternative-'+key+']');
  if(!el)throw Error('missing '+key+' for '+mode+': '+root.textContent.slice(-175));
  el.click();el.click();
  for(let i=0;i<80&&d.busy;i++)await new Promise(f=>setTimeout(f,15));
 };
 render();
 const initial=fits()&&root.textContent.includes(mode==='moto'?'RECUSADO':'EXPIRADO');
 await click('preview');
 const empty=fits()&&!created&&root.textContent.includes('Nenhum pedido foi enviado');
 online=true;await click('preview');
 const first=fits()&&!created&&root.textContent.includes('7,00')&&root.textContent.includes('1,75')&&
  root.textContent.includes('São Gabriel / RS')&&root.textContent.includes('Enviar pedido de '+mode);
 await click('confirm');
 const stale=fits()&&!created&&root.textContent.includes('preço mudou')&&!root.querySelector('[data-alternative-confirm]');
 await click('preview');
 const updated=fits()&&!created&&root.textContent.includes('8,50')&&root.textContent.includes(original.destination);
 await click('close');
 const dismissed=!created&&!root.querySelector('[data-alternative-confirm]');
 await click('preview');await click('confirm');
 const sent=!!created&&s.detail?.id===created.id&&!d.pendingCall&&!d.alternative&&!root.children.length;
 return {initial,empty,first,stale,updated,dismissed,sent,events};
}
// In-memory city responses are deliberately identical in name, never in UF.
async function brazilInChrome(mode){
 history.replaceState(null,'','/?modalidade='+mode+'#mobility');
 const root=document.querySelector('.mobility-driver-inbox'),s=mobilityRuntime;
 const logs=[],events=[];
 const towns={BA:[['2929255','São Gabriel','sao-gabriel']],RS:[['4318309','São Gabriel','sao-gabriel']]};
 const client={async rpc(name,args){
  logs.push(name);
  if(name==='mobility_public_coverage_v1')return {data:{uf:args.p_uf,rows:towns[args.p_uf],ads:{}}};
  if(name==='mobility_brazil_v1')return {data:towns[args.p_uf]};
  if(name==='mobility_listed_v1')return {data:args.p_uf==='RS'&&args.p_city==='sao-gabriel'&&args.p_mode===mode};
  if(name!=='mobility_dispatch_v1'||args.p_action!=='state')throw Error('write');
  const area=args.p_args.area;events.push(area);
  return {data:{national:true,listings:[],cities:area?[{uf:area.slice(0,2),city:'sao-gabriel',name:'São Gabriel'}]:[],
   available:area.startsWith('RS/')?[{city:'sao-gabriel',uf:'RS',mode}]:[]}};
 }};
 Object.assign(s,{client,phase:'ready',user:null,items:[],id:'',detail:null,busy:false});
 mobilityDesk=mobilityNewDispatch();
 const d=mobilityDesk;
 globalThis.render=()=>{root.innerHTML=s.user?mobilityDispatchPanel(false,null):mobilityGuestEntry();};
 const pick=async(name,value)=>{
  const field=root.querySelector('select[name="'+name+'"]');
  if(!field||field.disabled)throw Error('missing '+name);
  field.value=value;
  field.dispatchEvent(new Event('input',{bubbles:true}));
  field.dispatchEvent(new Event('change',{bubbles:true}));
  for(let i=0;i<60&&(d.publicStatus==='loading'||d.phase==='loading');i++)await new Promise(r=>setTimeout(r,10));
 };
 const fits=()=>document.documentElement.scrollWidth<=innerWidth+1&&
  [...root.querySelectorAll('select[name="uf"],select[name="city"]')].every(el=>el.getBoundingClientRect().height>=44);
 await mobilityPublicAvailability();render();
 const blank=fits()&&logs.length===0&&root.querySelector('[name=uf]').options.length===28;
 await pick('uf','BA');await pick('city','BA/sao-gabriel');
 const guest=fits()&&new URL(location.href).searchParams.get('municipio')==='sao-gabriel'&&
  new URL(location.href).searchParams.get('uf')==='BA'&&root.querySelector('a')?.href.includes('uf=BA&municipio=sao-gabriel')&&
  root.textContent.includes('Nenhum');
 s.user={id:crypto.randomUUID()};await mobilityLoadDispatch();
 const empty=fits()&&root.querySelector('[data-dispatch-route]').disabled&&root.querySelector('[data-road]').hidden;
 await pick('uf','RS');
 const reset=!d.rider.city&&root.querySelector('[data-dispatch-route]').disabled;
 await pick('city','RS/sao-gabriel');
 const live=fits()&&!root.querySelector('[data-dispatch-route]').disabled&&!root.querySelector('[data-road]').hidden&&
  root.querySelector('.mobility-dispatch-link').href.includes('uf=RS&municipio=sao-gabriel');
 const form=root.querySelector('form[data-dispatch=rider]');
 form.elements.origin.value='Centro';
 form.elements.origin.dispatchEvent(new Event('input',{bubbles:true}));
 if(d.rider.origin!=='Centro')throw Error('draft lost');
 await pick('uf','BA');await pick('city','BA/sao-gabriel');
 const cleared=!d.rider.origin&&root.querySelector('[data-dispatch-route]').disabled&&root.querySelector('[data-road]').hidden;
 return {blank,guest,empty,reset,live,cleared,events,reads:logs.length};
}
// Exercise the real guest and authenticated controls. Intercept the detached
// anchor at the last step so no map, navigation or production request runs.
async function planningInChrome(mode){
 history.replaceState(null,'','/?modalidade='+mode+'&uf=BA&municipio=sao-gabriel#mobility');
 const root=document.querySelector('.mobility-driver-inbox'),s=mobilityRuntime,events=[],opened=[];
 const other=mode==='moto'?'carro':'moto';
 const city={city:'sao-gabriel',name:'São Gabriel',uf:'BA'};
 let online='',lookups=0,published=true;
 const client={async rpc(name,args){
  if(name==='mobility_public_coverage_v1'){
   lookups++;
   return {data:{uf:args.p_uf,rows:[['2929255','São Gabriel','sao-gabriel'],['2927408','Salvador','salvador']],
    ads:published?{'sao-gabriel':{[mode]:false,[other]:true}}:{}}};
  }
  if(name==='mobility_brazil_v1')return {data:[['2929255','São Gabriel','sao-gabriel']]};
  if(name==='mobility_listed_v1')return {data:false};
  const action=args.p_action;
  events.push(action);
  if(action==='state'&&online==='error')throw Error('temporary interruption');
  if(action==='state')return {data:{national:true,listings:[],cities:[city],
    available:online?[{...city,mode:online}]:[{...city,uf:'RS',mode:other}]}};
  if(action==='preview'&&Object.keys(args.p_args).sort().join(',')==='city,mode,uf'&&
     args.p_args.mode===other&&args.p_args.uf==='BA'&&args.p_args.city===city.city){
   return {data:{available:true,listing:crypto.randomUUID(),revision:crypto.randomUUID(),title:'Profissional',
    base:500,km:200,speed:20,until:new Date(Date.now()+60000).toISOString()}};
  }
  throw Error('bad preview or unexpected write');
 }};
 Object.assign(s,{client,phase:'ready',user:null,items:[],id:'',detail:null,busy:false});
 mobilityDesk=mobilityNewDispatch();
 const d=mobilityDesk;
 globalThis.render=()=>{root.innerHTML=s.user?mobilityDispatchPanel(false,null):mobilityGuestEntry()+
  '<div class="mobility-access-panel"><input name="email" type="email" style="max-width:100%"></div>';};
 const one=selector=>root.querySelector(selector);
 const fits=()=>document.documentElement.scrollWidth<=innerWidth+1&&
  [...root.querySelectorAll('[data-br-trip] input,[data-trip-open],[data-other-mode]')].every(el=>{
   const rect=el.getBoundingClientRect();return rect.height>=44&&rect.right<=innerWidth+1;
  });
 const edit=(key,value)=>{
  const el=one('[data-br-trip] [name='+key+']');
  el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));
 };
 const original=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){
  const url=new URL(this.href);
  opened.push({ok:this.rel==='noopener noreferrer'&&this.target==='_blank'&&this.referrerPolicy==='no-referrer'&&
    url.origin+url.pathname==='https://www.google.com/maps/dir/'&&url.searchParams.get('api')==='1'&&
    url.searchParams.get('origin')==='Praça & Jardim, São Gabriel - BA, Brasil'&&
    url.searchParams.get('destination')==='Rodoviária, São Gabriel - BA, Brasil'&&url.searchParams.size===4,
   vehicle:url.searchParams.get('travelmode')});
 };
 try{
  await mobilityPublicAvailability();render();
  one('.mobility-trip-guest summary').click();
  one('[data-trip-open]').click();
  const blocked=one('[data-trip-note]').textContent.includes('duas referências')&&!opened.length;
  edit('origin','Praça & Jardim');edit('destination','Rodoviária');edit('distance','12 min (4,2 km)');
  const guest=fits()&&!opened.length&&!d.rider.origin&&one('[data-trip-summary]').textContent.includes('12 min informados');
  one('[data-trip-open]').click();
  const modal=key=>one('[data-guest-mode="'+key+'"]');
  const waitGuest=async()=>{for(let i=0;i<60&&d.publicStatus==='loading';i++)await new Promise(r=>setTimeout(r,10));};
  const expected=key=>'/?servico='+key+'&uf=BA&municipio=sao-gabriel&cidade=S%C3%A3o%20Gabriel#professionals';
  const suggested=one('.mobility-guest-alternative a')?.getAttribute('href')===expected(other)&&
   one('optgroup')?.label==='Com anúncios em BA'&&modal(mode).getAttribute('aria-pressed')==='true'&&
   one('[name=city]').value==='BA/sao-gabriel'&&!one('[data-other-mode]');
  one('[data-invite] summary').click();
  const publicLink=one('[data-invite] input');
  const invite=publicLink.readOnly&&publicLink.value==='https://tamao.com.br/?anunciar='+mode+'&uf=BA&municipio=sao-gabriel#advertise'&&
   fits()&&one('[data-invite] button').getBoundingClientRect().height>=44&&modal(other).getBoundingClientRect().height>=44;
  one('[name=email]').value='visitor@example.invalid';
  modal(other).click();await waitGuest();
  const region=new URL(location.href);
  const changed=fits()&&one('.mobility-guest-listings').getAttribute('href')===expected(other)&&
   !one('[data-invite]')&&d.rider.mode===other&&d.publicStatus==='published'&&
   region.searchParams.get('modalidade')===other&&region.searchParams.get('municipio')==='sao-gabriel'&&
   !region.searchParams.has('origin')&&!region.searchParams.has('email')&&one('[name=email]').value==='visitor@example.invalid'&&
   one('[name=origin]').value==='Praça & Jardim'&&!one('[name=distance]').value&&one('[data-trip-mode]').textContent===other;
  modal(mode).click();await waitGuest();
  const reused=lookups===1&&d.publicStatus==='empty'&&one('[name=destination]').value==='Rodoviária';
  published=false;
  one('[data-update-ads]').click();await waitGuest();
  const refreshed=lookups===2&&!one('.mobility-guest-alternative')&&!one('.mobility-guest-listings')&&
    one('[name=origin]').value==='Praça & Jardim'&&!events.length;
  s.user={id:crypto.randomUUID()};await mobilityLoadDispatch();
  const isolated=!one('[name=origin]').value&&!one('[name=distance]').value&&!one('[data-other-mode]');
  edit('origin','Praça & Jardim');edit('destination','Rodoviária');edit('distance','600 m');
  online=other;d.nextAvailability=0;await mobilityWatchAvailability();
  const waiting=fits()&&one('[data-dispatch-route]').disabled&&one('[data-other-mode]')?.dataset.otherMode===other&&
   d.rider.mode===mode&&one('[data-trip-summary]').textContent.includes('0,6 km');
  online='';d.nextAvailability=0;await mobilityWatchAvailability();
  const expired=!one('[data-other-mode]')&&one('[data-dispatch-route]').disabled;
  online=other;d.nextAvailability=0;await mobilityWatchAvailability();
  const stale=one('[data-other-mode]');
  online='error';d.nextAvailability=0;await mobilityWatchAvailability();
  stale.click();
  const failedSafe=!one('[data-other-mode]')&&d.rider.mode===mode&&one('[name=distance]').value==='600 m';
  online=other;d.nextAvailability=0;await mobilityWatchAvailability();
  const btn=one('[data-other-mode]');
  btn.click();btn.click();
  const switched=fits()&&d.rider.mode===other&&!one('[data-dispatch-route]').disabled&&!one('[data-other-mode]')&&
    !one('[name=distance]').value&&!one('[data-trip-summary]').textContent&&one('[data-trip-mode]').textContent===other&&
    one('[name=origin]').value==='Praça & Jardim'&&one('[name=destination]').value==='Rodoviária'&&!d.offer;
  one('[data-trip-open]').click();
  edit('distance','12 min (4,2 km)');
  one('form[data-dispatch=rider]').requestSubmit();
  for(let i=0;i<60&&d.busy;i++)await new Promise(r=>setTimeout(r,10));
  const price=one('.mobility-dispatch-choice')?.textContent||'';
  const quote=fits()&&price.includes('13,40')&&price.includes('12 min informados')&&price.includes('Enviar pedido de '+other);
  edit('destination','Estação Sul');
  const cleared=!one('[name=distance]').value&&!one('.mobility-dispatch-choice')&&!d.offer;
  return {suggested,invite,changed,reused,refreshed,blocked,guest,isolated,waiting,expired,failedSafe,switched,quote,cleared,opened,events};
 }finally{HTMLAnchorElement.prototype.click=original;}
}
async function invitationInChrome(mode,uf){
 history.replaceState(null,'','/?anunciar='+mode+'&uf='+uf+'&municipio=sao-gabriel&cidade=Errada#advertise');
 let finish;
 discoveryOwnerCityCache.clear();
 discoveryOwner.phase='ready';
 discoveryOwner.serviceIntent=discoveryOwnerSignupIntent();
 discoveryOwner.client={rpc(name,args){
  if(name!=='mobility_brazil_v1'||args.p_uf!==uf)throw Error('unexpected request');
  return new Promise(resolve=>{finish=resolve});
 }};
 document.querySelector('main').innerHTML=discoveryOwnerPage();
 discoveryOwnerAfterRender();
 const email=document.querySelector('#owner-login input'),link=document.getElementById('owner-local-search');
 const pending=!link.hasAttribute('href');
 email.focus();email.value='driver@example.invalid';
 finish({data:[[uf==='RS'?'4318309':'2929255','São Gabriel','sao-gabriel']]});
 await new Promise(resolve=>setTimeout(resolve,0));
 return {pending,focused:document.activeElement===email&&email.value==='driver@example.invalid',
  fits:document.documentElement.scrollWidth<=innerWidth+1&&link.getBoundingClientRect().height>=44,
  local:document.getElementById('owner-local-area').textContent.includes('São Gabriel/'+uf),
  url:link.getAttribute('href')};
}
// The actual owner cards and the shift form share a disposable origin.
// There is no production account, GPS, notification, payment or rider here.
async function driverInChrome(mode){
 const root=document.querySelector('main'),one=selector=>root.querySelector(selector);
 const uid=crypto.randomUUID(),id=crypto.randomUUID(),other=crypto.randomUUID();
 const uf=mode==='moto'?'BA':'RS',second=uf==='BA'?'RS':'BA';
 const records=[
  {id:other,mode:mode==='moto'?'carro':'moto',city:'São Gabriel',uf:second,title:'Outro município'},
  {id,mode,city:'São Gabriel',uf,title:'Um anúncio local com nome comprido para celulares e telas menores'}
 ];
 const owner=discoveryOwner,s=mobilityRuntime,events=[];
 let shift=null,approved=false,request=null;
 const fits=()=>document.documentElement.scrollWidth<=innerWidth+1;
 history.replaceState(null,'','/?anunciar=meus-anuncios#advertise');
 Object.assign(owner,{phase:'ready',kind:'professionals',serviceIntent:'meus-anuncios',user:{id:uid},
  items:records.map(x=>({...x,status:'published',driverMode:x.mode,vertical:'professionals',city_name:x.city,state_code:x.uf}))});
 root.innerHTML=discoveryOwnerPage();
 const target=one('#owner-card-'+id+' a[href*="atender="]'),href=target.getAttribute('href');
 const link=href==='/?atender='+id+'#mobility'&&target.textContent.includes(mode)&&target.getBoundingClientRect().height>=44&&fits();
 owner.items[1].status='paused';
 root.innerHTML=discoveryOwnerPage();
 const paused=!one('#owner-card-'+id+' a[href*="atender="]');
 history.replaceState(null,'',href);
 const client={async rpc(name,{p_action:action,p_args:args,p_request_id:requestId}={}){
  if(name==='mobility_my_requests')return {data:request?[{...request}]:[]};
  if(name==='mobility_snapshot')return {data:request&&request.id===requestId?{...request}:null};
  if(name==='mobility_transition'){
   events.push(action);
   if(!request||request.id!==requestId||request.status!=='requested'||!['accept','reject'].includes(action))throw Error('invalid response');
   request.status=action==='accept'?'accepted':'rejected';
   return {data:true};
  }
  if(name!=='mobility_dispatch_v1')throw Error('unexpected request');
  events.push(action);
  if(action==='state')return {data:{cities:[],listings:approved?records:[],shift,push:true,national:true}};
  if(action==='online'&&args.listing===id&&args.mode===mode&&args.base===null&&args.km===null&&!('lat' in args)&&!('lon' in args)){
   shift={...args,until:new Date(Date.now()+900000).toISOString(),seenUntil:new Date(Date.now()+90000).toISOString()};
   return {data:{online:true}};
  }
  if(action==='offline'){shift=null;return {data:{online:false}}}
  throw Error('unexpected action');
 }};
 Object.assign(s,{client,user:null,phase:'ready',items:[],detail:null,id:'',busy:false,notice:'',error:''});
 mobilityDesk=mobilityNewDispatch();
 globalThis.render=()=>{root.innerHTML=mobilityPage()};
 render();
 const guest=fits()&&!!one('input[name=email]')&&!one('[data-dispatch]')&&!root.textContent.includes('São Gabriel')&&!events.length;
 s.user={id:uid,email:'motorista-com-email-longo-para-teste@example.invalid'};
 await mobilityLoadDispatch();
 const off=fits()&&!one('[data-dispatch]')&&root.textContent.includes('Verificar aprovação');
 approved=true;
 one('.mobility-dispatch-search button').click();
 for(let i=0;i<40&&!one('form[data-dispatch=driver]');i++)await new Promise(resolve=>setTimeout(resolve,10));
 const form=one('form[data-dispatch=driver]'),select=form.elements.listing;
 const chosen=fits()&&select.value===id&&one('[data-driver-profile]').textContent.includes('São Gabriel / '+uf)&&
  !one('[data-dispatch=rider]')&&!one('.is-online')&&form.querySelector('button').getBoundingClientRect().height>=44;
 const pick=value=>{select.value=value;select.dispatchEvent(new Event('input',{bubbles:true}))};
 form.elements.base.value='9,99';form.elements.km.value='3,50';form.elements.locate.checked=true;
 pick(other);
 const clear=!form.elements.base.value&&!form.elements.km.value&&!form.elements.locate.checked&&
  one('[data-driver-profile]').textContent.includes('São Gabriel / '+second);
 pick(id);
 const settle=async()=>{for(let i=0;i<60&&mobilityDesk.busy;i++)await new Promise(resolve=>setTimeout(resolve,10))};
 const enter=form.querySelector('button[type=submit]');
 enter.click();enter.click();await settle();
 const live=fits()&&!!one('.is-online')&&one('[data-driver-profile]').textContent.includes('São Gabriel / '+uf)&&
  one('select[name=listing]').options.length===1;
 request={id:crypto.randomUUID(),service:mode,role:'driver',status:'requested',listing_title:records[1].title,
  origin:'Estação',destination:'Praça',expires_at:new Date(Date.now()+60000).toISOString()};
 mobilityDesk.inboxFocus=true;await mobilityDriverRefresh('push');
 const answer=one('[data-request].primary');
 const received=fits()&&answer?.dataset.request===request.id&&answer.getBoundingClientRect().height>=44&&
  document.activeElement===one('.mobility-active');
 window.dispatchEvent(new Event('offline'));
 answer.click();
 const blocked=fits()&&!one('.is-online')&&!one('[data-request]')&&root.textContent.includes('Disponibilidade a confirmar');
 window.dispatchEvent(new Event('online'));
 for(let i=0;i<60&&mobilityDesk.driverChecking;i++)await new Promise(resolve=>setTimeout(resolve,10));
 answer.click();
 const resumed=fits()&&!!one('.is-online')&&!!one('[data-request]')&&request.status==='requested';
 one('.mobility-shift button.secondary').click();await settle();
 const ended=fits()&&!one('.is-online')&&root.textContent.includes('Offline para a busca automática');
 s.detail.expires_at=new Date(0).toISOString();
 one('[data-request].secondary').click();
 const expired=fits()&&!one('[data-request]')&&root.textContent.includes('prazo de resposta terminou');
 await mobilityDriverRefresh();
 const accept=innerWidth===320||innerWidth===768;
 const reply=one(accept?'[data-request].primary':'[data-request].secondary');
 reply.click();reply.click();
 for(let i=0;i<60&&s.busy;i++)await new Promise(resolve=>setTimeout(resolve,10));
 const confirmed=s.detail?.status===(accept?'accepted':'rejected')&&!one('[data-request]')&&
  root.textContent.includes('Situação confirmada no servidor');
 request=null;mobilityDesk.inboxFocus=true;await mobilityDriverRefresh('push');
 const removed=fits()&&document.activeElement===one('[data-inbox-empty]')&&!one('[data-request]');
 return {link,paused,guest,off,chosen,clear,live,ended,received,blocked,resumed,expired,confirmed,removed,events};
}
const proof=crypto.randomUUID();
try{
 await send('Page.enable');await send('Runtime.enable');await send('ServiceWorker.enable');
 await send('Browser.grantPermissions',{origin,permissions:['notifications']});
 await open();
 assert.deepEqual(await evaluate(read),{ready:true,receipt:null});
 for(const width of [320,390,768,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
  const fits=await evaluate(`(()=>{
   const root=document.querySelector('.mobility-driver-inbox');
   mobilityRuntime.probe={state:'received',context:'no_window',requestedAt:new Date().toISOString()};
   root.innerHTML=mobilityRemoteProbePanel();
   return document.documentElement.scrollWidth<=innerWidth+1&&root.textContent.includes('sem janela')&&
    [...root.querySelectorAll('button')].every(el=>el.getBoundingClientRect().height>=44);
  })()`);
  assert.ok(fits,'probe panel at '+width);
 }
 await send('Page.navigate',{url:'about:blank'});
 await poll(()=>evaluate("location.href==='about:blank'&&document.readyState==='complete'"),'window close');
 await sleep(500);
 await send('ServiceWorker.deliverPushMessage',{origin,registrationId,data:JSON.stringify({kind:'mobility_probe',proof})});
 // A ride notification must be distinct from the self-test, with no
 // private data or caller-controlled navigation in the closed-window case.
 for(let i=0;i<2;i++){
  await send('ServiceWorker.deliverPushMessage',{origin,registrationId,data:JSON.stringify({
   kind:'mobility_request',request_id:proof,body:'PRIVATE',url:'https://invalid.example/',origin:'PRIVATE'
  })});
 }
 await sleep(1500);
 await open();
 const rides=await evaluate(`(async()=>{
  const reg=await navigator.serviceWorker.ready;
  const notices=await reg.getNotifications({tag:'tamao-mobility-pending'});
  const out=notices.map(n=>({title:n.title,body:n.body,data:n.data}));
  for(const n of notices)n.close();
  return out;
 })()`);
 assert.deepEqual(rides,[{title:'Nova solicitação no TAMÃO',body:'Abra seus atendimentos para consultar uma nova chamada.',data:{url:'./?mobility=1#mobility'}}]);
 const saved=await evaluate(read);
 assert.equal(saved?.receipt?.context,'no_window','Chrome must observe no open TAMÃO page');
 assert.equal(saved.receipt.proof,proof);
 assert.deepEqual(Object.keys(saved.receipt).sort(),['at','context','proof']);
 const details=await evaluate(`(async()=>{
  const reg=await navigator.serviceWorker.ready;
  const notices=await reg.getNotifications({tag:'tamao-mobility-probe'});
  const result=notices.map(x=>({title:x.title,url:x.data?.url,private:JSON.stringify(x.data).includes('proof')}));
  for(const notice of notices)notice.close();
  await mobilityProbeExchange(reg,${JSON.stringify(proof)});
  return result;
 })()`);
 assert.deepEqual(details,[{title:'TAMÃO · Teste de mobilidade',url:'./?mobility=1#mobility',private:false}]);
 assert.deepEqual(await evaluate(read),{ready:true,receipt:null});
 for(const mode of ['moto','carro']){
  for(const [scenario,extra] of Object.entries({
   normal:[],lost:['lookup','lookup'],replacement:['preview','call'],empty:['preview','state']
  })){
   const journey=await evaluate('('+rideInChrome.toString()+')('+JSON.stringify(mode)+','+JSON.stringify(scenario)+')');
   assert.deepEqual(journey,{initial:true,throttled:true,ready:true,preview:true,guarded:true,confirmed:true,
    events:['state','state','preview','call',...extra]},mode+' '+scenario+' '+JSON.stringify(journey));
  }
 }
 for(const width of [320,390,768,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
  for(const mode of ['moto','carro']){
   const local=await evaluate('('+brazilInChrome.toString()+')('+JSON.stringify(mode)+')');
   assert.deepEqual(local,{blank:true,guest:true,empty:true,reset:true,live:true,cleared:true,
    events:['BA/sao-gabriel','','RS/sao-gabriel','','BA/sao-gabriel'],reads:8},mode+' '+width+' '+JSON.stringify(local));
   const plan=await evaluate('('+planningInChrome.toString()+')('+JSON.stringify(mode)+')');
   assert.deepEqual(plan,{suggested:true,invite:true,changed:true,reused:true,refreshed:true,blocked:true,guest:true,isolated:true,waiting:true,expired:true,failedSafe:true,switched:true,quote:true,cleared:true,
    opened:[{ok:true,vehicle:mode==='moto'?'two-wheeler':'driving'},{ok:true,vehicle:mode==='moto'?'driving':'two-wheeler'}],
    events:['state','state','state','state','state','state','preview']},mode+' '+width+' '+JSON.stringify(plan));
   const result=await evaluate('('+alternativeInChrome.toString()+')('+JSON.stringify(mode)+','+(width===390||width===1440)+')');
   assert.deepEqual(result,{initial:true,empty:true,first:true,stale:true,updated:true,dismissed:true,sent:true,
    events:['next_preview','next_preview','next_call','next_preview','next_preview','next_call']},mode+' '+width+' '+JSON.stringify(result));
  }
 }
 await send('Page.navigate',{url:origin+'/owner.html#advertise'});
 await poll(()=>evaluate("document.readyState==='complete'&&typeof discoveryOwnerPage==='function'"),'invite');
 for(const width of [320,390,768,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
  for(const mode of ['moto','carro'])for(const uf of ['BA','RS']){
   const check=await evaluate('('+invitationInChrome.toString()+')('+JSON.stringify(mode)+','+JSON.stringify(uf)+')');
   assert.deepEqual(check,{pending:true,focused:true,fits:true,local:true,
    url:'/?servico='+mode+'&uf='+uf+'&municipio=sao-gabriel&cidade=S%C3%A3o%20Gabriel#professionals'},
    mode+' '+uf+' '+width+' '+JSON.stringify(check));
  }
 }
 for(const width of [320,390,768,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
  for(const mode of ['moto','carro']){
   const check=await evaluate('('+driverInChrome.toString()+')('+JSON.stringify(mode)+')');
   assert.deepEqual(check,{link:true,paused:true,guest:true,off:true,chosen:true,clear:true,live:true,ended:true,
    received:true,blocked:true,resumed:true,expired:true,confirmed:true,removed:true,
    events:['state','state','online','state','state','state','offline','state','state',
     width===320||width===768?'accept':'reject','state']},mode+' '+width+' '+JSON.stringify(check));
  }
 }
 await send('Page.navigate',{url:origin+'/?atender=1#mobility'});
 await poll(()=>evaluate("location.search==='?atender=1'&&document.readyState==='complete'&&!!navigator.serviceWorker.controller"),'driver page');
 await evaluate(`(()=>{
  globalThis.received=[];globalThis.render=()=>{};
  mobilityRuntime.user={id:crypto.randomUUID()};
  mobilityRuntime.client={async rpc(name,args){
   received.push(args?.p_action||name);
   return {data:name==='mobility_my_requests'?[]:{cities:[],listings:[],shift:null,national:true}};
  }};
  return true;
 })()`);
 await send('ServiceWorker.deliverPushMessage',{origin,registrationId,data:JSON.stringify({kind:'mobility_request',origin:'PRIVATE'})});
 await poll(()=>evaluate('received.length>=2'),'visible driver received push');
 assert.deepEqual(await evaluate('received'),['mobility_my_requests','state']);
 await evaluate("(async()=>{for(const n of await (await navigator.serviceWorker.ready).getNotifications())n.close()})()");
 // A local guest check has its own tag and record. Exercise the real Android
 // panel, worker timer, IndexedDB and remote receipt side by side in Chrome.
 await send('Page.navigate',{url:origin+'/?atender=1&teste=aviso#mobility'});
 await poll(()=>evaluate("location.search.includes('teste=aviso')&&document.readyState==='complete'&&!!navigator.serviceWorker.controller"),'local check page');
 await evaluate(`(()=>{
  globalThis.shell=x=>x;mobilityRuntime.phase='ready';document.body.style.margin='0';
  document.body.innerHTML=mobilityPage();
  document.querySelector('input[name=email]').value='draft@example.invalid';
  return true;
 })()`);
 await poll(()=>evaluate("mobilityHandset.checked&&!mobilityHandset.busy&&!mobilityHandset.message"),'local state available');
 for(const width of [320,390,768,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
  assert.ok(await evaluate(`(()=>{
   const box=document.querySelector('[data-handset]');
   return box.open&&box.scrollWidth<=box.clientWidth+1&&
    [...box.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44);
  })()`),'local notification controls at '+width);
 }
 const press=async()=>{
  const result=await send('Runtime.evaluate',{userGesture:true,expression:'document.querySelector("[data-handset-action]").click()'});
  assert.ok(!result.exceptionDetails);
 };
 await press();
 await poll(()=>evaluate('mobilityHandset.row?.state==="waiting"&&!mobilityHandset.busy'),'guest local test');
 const first=await evaluate('mobilityHandset.row.at');
 assert.equal(await evaluate("(async()=>{const r=await mobilityHandsetExchange(navigator.serviceWorker.controller,'start');return r.changed})()"),false);
 await press();
 await poll(()=>evaluate('mobilityHandset.row?.state==="cancelled"&&!mobilityHandset.busy'),'cancelled before timer');
 await press();
 await poll(()=>evaluate('mobilityHandset.row?.state==="waiting"&&mobilityHandset.row.at>'+first),'fresh local test');
 const repeat=await evaluate('mobilityHandset.row.at'),otherProof=crypto.randomUUID();
 await send('ServiceWorker.deliverPushMessage',{origin,registrationId,data:JSON.stringify({kind:'mobility_probe',proof:otherProof})});
 await sleep(13100);
 await poll(()=>evaluate('mobilityHandset.row?.state==="posted"&&!mobilityHandset.busy'),'local notification accepted');
 const check=await evaluate(`(async()=>{
  const reg=await navigator.serviceWorker.ready,notices=await reg.getNotifications({tag:'tamao-mobility-handset'});
  return {notices:notices.map(n=>n.data),subscription:!!await reg.pushManager.getSubscription(),user:!!mobilityRuntime.user,
   email:document.querySelector('input[name=email]').value,opened:document.querySelector('[data-handset-state]').textContent.includes('Toque confirmado')};
 })()`);
 assert.deepEqual(check,{notices:[{url:'./?atender=1&teste=aviso#mobility',at:repeat}],subscription:false,user:false,
  email:'draft@example.invalid',opened:false});
 assert.equal((await evaluate(read)).receipt.proof,otherProof);
 await evaluate("(async()=>{for(const n of await (await navigator.serviceWorker.ready).getNotifications())n.close()})()");
 console.log('Chrome: no-account device test, cancellation, retry, permissions, local and remote receipt separation passed.');
 console.log('Chrome: visible worker push prompted authenticated reads only. 8 driver journeys passed with reconnect, expiry, focus, single response and removal.');
 console.log('Chrome: 16 invitation screens retained email focus and the correct local search URL in RS and BA.');
 console.log('Chrome: public coverage, guest switch, isolated city signup link, email, refresh and no implicit request passed at all four widths.');
 console.log('Chrome: opt-in maps, stale shifts, vehicle switch and local km/time quotes passed for both services at four widths.');
 console.log('Chrome: Brazil city selection, guest sign-up links, offline, online, draft and map isolation across RS and BA passed on four widths for both services.');
 console.log('Chrome: alternative ride after rejection or expiry passed for both services at 320, 390, 768 and 1440 px, including empty, price change, dismissal and double click.');
 console.log('Chrome: moto + car passed all 8 flows, single submit, lost response, explicit replacement and waiting with route preserved.');
 console.log('Chrome: closed-window synthetic push, deduplicated ride and independent probe notifications, receipt after reopening, cleanup and 4 layouts passed.');
}finally{
 await send('Browser.resetPermissions').catch(()=>{});
 ws.close();await fetch(debug+'/json/close/'+tab.id).catch(()=>{});
 server.closeAllConnections();server.close();
}
