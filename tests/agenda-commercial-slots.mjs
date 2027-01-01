import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../js/agenda.js',import.meta.url),'utf8');
const start=source.indexOf('async function agendaReadSlotDay(');
const end=source.indexOf('async function agendaLoadSlots(',start);
assert.ok(start>=0&&end>start);
const read=vm.runInNewContext(source.slice(start,end)+'\nagendaReadSlotDay',{agendaRuntime:{},agendaCanMoveTime:()=>false});
const slots=Array.from({length:48},(_,i)=>({starts_at:new Date(Date.UTC(2027,0,1,0,i*30)).toISOString(),label:String(Math.floor(i/2)).padStart(2,'0')+':'+(i%2?'30':'00')}));
const client=(closed=false,rows=slots,error=null)=>({rpc:async name=>name==='agenda_day_is_closed'?{data:closed}:{data:rows,error}});
assert.equal((await read(client(),'service','2027-01-01','',false)).slots.length,36);
assert.equal((await read(client(),'service','2027-01-01','',false,true)).slots.length,48);
assert.equal((await read(client(true),'service','2027-01-01','',false,true)).slots.length,0);
assert.equal((await read(client(),'service','2027-01-01','',true,true)).slots.length,0);
await assert.rejects(()=>read(client(false,[{label:'invalid'}]),'service','2027-01-01','',false,true));
await assert.rejects(()=>read(client(false,[],new Error('offline')),'service','2027-01-01','',false,true));
console.log('Disponibilidade comercial: OK');

const capacityStart=source.indexOf('function agendaCommercialCapacity(');
const capacityEnd=source.indexOf('function agendaCommercialPanel(',capacityStart);
assert.ok(capacityStart>=0&&capacityEnd>capacityStart);
const capacity=vm.runInNewContext(source.slice(capacityStart,capacityEnd)+'\nagendaCommercialCapacity');
const at=m=>({starts_at:new Date(Date.UTC(2027,0,1,9,m)).toISOString()});
const options=[at(60),at(0),at(15),at(30),at(0),at(90)];
assert.equal(capacity(options,60,5000).count,2);
assert.equal(capacity(options,60,5000).gross,10000);
assert.equal(capacity(options,30,5000).count,4);
assert.equal(capacity([],30,5000).gross,0);
assert.equal(capacity(options,0,5000),null);
assert.equal(capacity(options,30,-1),null);
assert.equal(capacity([{starts_at:'invalid'}],30,5000),null);
assert.equal(capacity(options,30,Number.MAX_SAFE_INTEGER),null);
console.log('Capacidade comercial sem sobreposição: OK');

const commercialEnd=source.indexOf('function agendaOwnerEditor(',capacityStart);
const runtime={
 client:null,user:{id:'owner'},page:{id:'page',published:true},epoch:1,
 services:[{id:'service',active:true,duration_min:60,price_cents:5000}],
 staff:[{id:'staff',active:true}]
};
const campaignLinkStart=source.indexOf('function agendaQueueInvitation(');
const campaignLinkEnd=source.indexOf('function agendaQueueChoice(',campaignLinkStart);
const campaignLink=vm.runInNewContext(source.slice(campaignLinkStart,campaignLinkEnd)+'\nagendaQueueInvitation',{URL,URLSearchParams});
let copied=[],clipboardMode='success',clipboardFinish;
const navigatorMock={clipboard:{writeText:async value=>{copied.push(value);if(clipboardMode==='blocked')throw Error('clipboard unavailable');if(clipboardMode==='pending')await new Promise(resolve=>clipboardFinish=resolve);}}};
const visitDates=source.slice(source.indexOf('function agendaVisitTime('),source.indexOf('function agendaVisitHeading('));
const functions=vm.runInNewContext(visitDates+source.slice(capacityStart,commercialEnd)+
 '\n({days:agendaCommercialDays,scan:agendaCommercialScan,results:agendaCommercialResults,query:agendaCommercialQuery,panel:agendaCommercialPanel,eligible:agendaCommercialCampaignEligible,message:agendaCommercialCampaignMessage,prepare:agendaCommercialPrepare,copy:agendaCommercialCopy})',{
 agendaReadSlotDay:read,agendaRuntime:runtime,navigator:navigatorMock,
 agendaSlugPattern:/^[a-z0-9]+(?:-[a-z0-9]+)*$/,agendaUuid:/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
 agendaQueueInvitation:campaignLink,agendaQueueDate:day=>day>='2026-12-31'&&day<='2027-01-30',agendaDateOnly:day=>day.split('-').reverse().join('/'),
 agendaToday:offset=>offset?'2027-01-30':'2026-12-31',
 agendaVisitHeading:x=>x,agendaMoney:x=>'R$ '+(x/100).toFixed(2),
 esc:x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),
 FormData:class{constructor(form){this.data=form.data;}get(name){return this.data[name]??null;}}
 });
const days=(day,period)=>Array.from(functions.days(day,period,'2026-12-31','2027-01-30'));
assert.deepEqual(days('2026-12-31',3),['2026-12-31','2027-01-01','2027-01-02']);
assert.deepEqual(days('2027-01-29',7),['2027-01-29','2027-01-30']);
assert.equal(days('2027-01-01',7).length,7);
for(const [date,period] of [['2026-12-30',1],['2027-01-31',1],['2027-02-30',1],['2027-1-01',1],['2027-01-01',8],['2027-01-01',0]])assert.equal(days(date,period).length,0);
const calls=[],progress=[];
const reader={rpc:async(name,args)=>{
 calls.push({name,args});
 return name==='agenda_day_is_closed'?{data:args.p_day==='2027-01-02'}:{data:[at(0),at(30),at(60)].map((x,i)=>({...x,label:['09:00','09:30','10:00'][i]}))};
}};
const queried=['2027-01-01','2027-01-02','2027-01-03'];
const results=await functions.scan(reader,'service','staff',queried,()=>true,(...args)=>progress.push(args));
assert.equal(calls.length,6);
assert.deepEqual(progress,[[1,3],[2,3],[3,3]]);
assert.deepEqual(calls.filter(x=>x.name==='agenda_available_staff_slots').map(x=>x.args.p_day),queried);
assert.ok(calls.filter(x=>x.name==='agenda_available_staff_slots').every(x=>x.args.p_staff_id==='staff'));
assert.equal(results[1].slots.length,0);
const html=functions.results(results,runtime.services[0]);
assert.match(html,/2 de 3 dias consultados com horários livres/);
assert.match(html,/Sem atendimento nesta data/);
assert.match(html,/3 opções de início disponíveis/);
assert.match(html,/2 atendimentos possíveis/);
assert.match(html,/Até R\$ 100\.00 brutos/);
assert.match(html,/Não representa faturamento recebido/);
const empty=functions.results([{day:'2027-01-01',closed:false,slots:[]}],runtime.services[0]);
assert.match(empty,/0 de 1 dia consultado/);
assert.doesNotMatch(empty,/Até R\$/);
const duplicate=functions.results([{day:'2027-01-01',closed:false,slots:[results[0].slots[0],results[0].slots[0]]}],runtime.services[0]);
assert.match(duplicate,/1 opção de início disponível/);
assert.match(duplicate,/1 atendimento possível/);
let stillCurrent=true;
let stoppedCalls=0;
const stops={rpc:async(name)=>{
 stoppedCalls++;
 stillCurrent=false;
 return name==='agenda_day_is_closed'?{data:false}:{data:[]};
}};
assert.equal(await functions.scan(stops,'service','',queried,()=>stillCurrent,()=>{}),null);
assert.equal(stoppedCalls,2);
let failedCalls=0;
const fails={rpc:async(name,args)=>{
 failedCalls++;
 return args.p_day==='2027-01-02'?{error:Error('offline')}:
 name==='agenda_day_is_closed'?{data:false}:{data:[]};
}};
await assert.rejects(()=>functions.scan(fails,'service','',queried,()=>true,()=>{}));
assert.equal(failedCalls,4);
const panel=functions.panel();
assert.match(panel,/name="staff"/);
assert.match(panel,/name="period"/);
assert.match(panel,/value="7">7 dias/);
runtime.page.published=false;
assert.equal(functions.panel(),'');
runtime.page.published=true;
function event(data){
 const controls=[{disabled:false},{disabled:false},{disabled:false}];
 const output={textContent:'',innerHTML:''};
 const form={data,isConnected:true,parentElement:{querySelector:()=>output},querySelectorAll:()=>controls};
 return {output,controls,ev:{preventDefault(){},currentTarget:form}};
}
runtime.client=reader;
const good=event({service:'service',staff:'staff',day:'2027-01-01',period:'3'});
const before=calls.length;
const request=functions.query(good.ev);
assert.ok(good.controls.every(x=>x.disabled));
await functions.query(good.ev);
await request;
assert.equal(calls.length-before,6);
assert.ok(good.controls.every(x=>!x.disabled));
assert.match(good.output.innerHTML,/2 de 3 dias/);
const wrong=event({service:'service',staff:'other',day:'2027-01-01',period:'3'});
await functions.query(wrong.ev);
assert.match(wrong.output.textContent,/Confira/);
runtime.client=fails;
const trouble=event({service:'service',staff:'',day:'2027-01-01',period:'3'});
await functions.query(trouble.ev);
assert.match(trouble.output.textContent,/Nenhum resultado parcial/);
assert.equal(trouble.output.innerHTML,'');
assert.ok(trouble.controls.every(x=>!x.disabled));
let switched=0;
runtime.client={rpc:async name=>{
 switched++;runtime.user={id:'other'};
 return name==='agenda_day_is_closed'?{data:false}:{data:[]};
}};
const stale=event({service:'service',staff:'',day:'2027-01-01',period:'7'});
await functions.query(stale.ev);
assert.equal(switched,2);
assert.equal(stale.output.innerHTML,'');
assert.equal(stale.output.textContent,'');
assert.ok(stale.controls.every(x=>!x.disabled));
console.log('Comparação comercial de 1, 3 e 7 dias, equipe, falhas e troca de conta: OK');

const serviceId='11111111-1111-1111-1111-111111111111',staffId='22222222-2222-2222-2222-222222222222';
runtime.user={id:'owner'};
runtime.page={id:'page',slug:'barbearia-do-teste',title:'Barbearia de teste',published:true};
runtime.services=[{id:serviceId,active:true,title:'Corte & barba',duration_min:60,price_cents:5000}];
runtime.staff=[{id:staffId,active:true,name:'Profissional teste'}];
assert.ok(functions.eligible(runtime,serviceId,staffId));
assert.equal(functions.eligible(runtime,serviceId,''),false);
assert.equal(functions.eligible(runtime,'other',staffId),false);
runtime.staff[0].active=false;
assert.ok(functions.eligible(runtime,serviceId,''));
assert.equal(functions.eligible(runtime,serviceId,staffId),false);
runtime.staff[0].active=true;
const invite=functions.message(runtime.page,runtime.services[0],runtime.staff[0],'2027-01-01');
const url=new URL(invite.link),params=new URLSearchParams(url.hash.slice(1));
assert.equal(url.origin,'https://tamao.com.br');
assert.equal(url.searchParams.get('profissional'),runtime.page.slug);
assert.equal(params.get('vaga'),serviceId);
assert.equal(params.get('equipe'),staffId);
assert.equal(params.get('dia'),'2027-01-01');
assert.match(invite.text,/01\/01\/2027/);
assert.match(invite.text,/Confira os horários atualizados/);
assert.doesNotMatch(invite.text,/R\$|09:00|owner/);
assert.match(functions.results(results,runtime.services[0],true),/data-commercial-prepare/);
assert.doesNotMatch(functions.results([results[1]],runtime.services[0],true),/data-commercial-prepare/);
assert.doesNotMatch(functions.results(results,runtime.services[0],false,true),/data-commercial-prepare/);
assert.match(functions.results(results,runtime.services[0],false,true),/selecione um profissional/);
const campaignTarget={textContent:'',innerHTML:''};
runtime.client=reader;
const marketing=event({service:serviceId,staff:staffId,day:'2027-01-01',period:'3'});
marketing.output.isConnected=true;
await functions.query(marketing.ev);
assert.match(marketing.output.innerHTML,/Preparar divulgação/);
const button={dataset:{day:'2027-01-01'},isConnected:true,disabled:false,closest:selector=>
 selector==='[data-commercial-result]'?marketing.output:{querySelector:()=>campaignTarget}};
marketing.output.querySelectorAll=()=>[button];
const previousCalls=calls.length;
const prepare=functions.prepare(button);
assert.equal(button.disabled,true);
await functions.prepare(button);
await prepare;
assert.equal(calls.length-previousCalls,2);
assert.equal(button.disabled,false);
assert.match(campaignTarget.innerHTML,/Copiar mensagem/);
assert.match(campaignTarget.innerHTML,/https:\/\/wa\.me\/\?text=/);
assert.match(campaignTarget.innerHTML,/Corte &amp; barba/);
assert.doesNotMatch(campaignTarget.innerHTML,/09:00|R\$ 100/);
const copyState={textContent:''};
let focused=0,selectedText=0;
const field={value:invite.text,focus(){focused++;},select(){selectedText++;}};
const copyTarget={querySelector:selector=>selector==='textarea'?field:copyState};
const copyButton={isConnected:true,closest:selector=>selector==='[data-commercial-result]'?marketing.output:copyTarget};
await functions.copy(copyButton);
assert.equal(copied[0],invite.text);
assert.equal(copyState.textContent,'Mensagem copiada.');
clipboardMode='blocked';
await functions.copy(copyButton);
assert.equal(focused,1);
assert.equal(selectedText,1);
assert.match(copyState.textContent,/Copie pelo menu/);
clipboardMode='pending';
copyState.textContent='';
const copying=functions.copy(copyButton);
runtime.user={id:'another'};
clipboardFinish();
await copying;
assert.equal(copyState.textContent,''); // no success message from the prior account
const beforeCopy=copied.length;
await functions.copy(copyButton);
assert.equal(copied.length,beforeCopy);
runtime.user={id:'owner'};
clipboardMode='success';

button.dataset.day='2027-01-02';
await functions.prepare(button);
assert.equal(calls.length-previousCalls,2); // closed day never receives a campaign action
button.dataset.day='2027-01-01';
let availability=false;
runtime.client={rpc:async(name)=>name==='agenda_day_is_closed'?{data:false}:{data:availability?[{...at(0),label:'09:00'}]:[]}};
availability=true;
const changes=event({service:serviceId,staff:staffId,day:'2027-01-01',period:'1'});
changes.output.isConnected=true;
await functions.query(changes.ev);
const changedTarget={textContent:'',innerHTML:''};
const changedButton={dataset:{day:'2027-01-01'},disabled:false,isConnected:true,closest:selector=>
 selector==='[data-commercial-result]'?changes.output:{querySelector:()=>changedTarget}};
changes.output.querySelectorAll=()=>[changedButton];
availability=false;
await functions.prepare(changedButton);
assert.match(changedTarget.textContent,/Não há horários livres agora/);
assert.equal(changedTarget.innerHTML,'');
runtime.user={id:'another'};
await functions.prepare(changedButton);
assert.equal(changedTarget.innerHTML,'');
console.log('Divulgação manual: links restritos, vaga reconferida e troca de conta: OK');

// agenda_available_staff_slots returns no rows for null when a page has active staff.
runtime.user={id:'owner'};
const colleague='33333333-3333-3333-3333-333333333333';
const team=[{id:staffId,name:'Ana <teste>',active:true},{id:'inactive',active:false},
 {id:colleague,name:'Bruno',active:true}];
runtime.staff=team;
const range={service:serviceId,staff:'',day:'2027-01-01',period:'3'};
const teamCalls=[];
const teamClient={rpc:async(name,args)=>{
 assert.equal(args.p_service_id,serviceId);
 teamCalls.push([name,args.p_day,args.p_staff_id]);
 if(name==='agenda_day_is_closed')return {data:args.p_day==='2027-01-02'};
 assert.equal(name,'agenda_available_staff_slots');
 const date=args.p_day+'T';
 if(!args.p_staff_id&&runtime.staff.some(x=>x.active))return {data:[]};
 return {data:args.p_staff_id===colleague?[
  {starts_at:date+'10:00:00-03:00',label:'10:00'},
  {starts_at:date+'12:00:00Z',label:'09:00'}
 ]:[
  {starts_at:date+'09:30:00-03:00',label:'09:30'},
  {starts_at:date+'09:00:00-03:00',label:'09:00'}
 ]};
}};
runtime.client=teamClient;
const whole=event(range);
assert.match(functions.panel(),/Toda a equipe/);
await functions.query(whole.ev);
assert.match(whole.output.innerHTML,/2 de 3 dias consultados com horários livres/);
assert.deepEqual(teamCalls.filter(x=>x[0]==='agenda_day_is_closed').map(x=>x[1]),queried);
assert.deepEqual(teamCalls.filter(x=>x[0]==='agenda_available_staff_slots').map(x=>x.slice(1)),
 [queried[0],queried[2]].flatMap(day=>[[day,staffId],[day,colleague]]));
assert.match(whole.output.innerHTML,/3 opções de início disponíveis/);
assert.match(whole.output.innerHTML,/09:00 · 09:30 · 10:00/);
assert.match(whole.output.innerHTML,/2 atendimentos possíveis/);
assert.match(whole.output.innerHTML,/Até R\$ 100\.00 brutos/);
assert.match(whole.output.innerHTML,/Sem atendimento nesta data/);
assert.match(whole.output.innerHTML,/Horários por profissional/);
assert.match(whole.output.innerHTML,/Ana &lt;teste&gt;<\/strong>[^<]*09:00 · 09:30/);
assert.match(whole.output.innerHTML,/Bruno<\/strong>[^<]*09:00 · 10:00/);
assert.doesNotMatch(whole.output.innerHTML,/Ana <teste>|inactive|data-commercial-prepare/);
assert.match(whole.output.innerHTML,/selecione um profissional/);

for(const [members,choice,expected] of [[team,colleague,colleague],[team.slice(0,2),'',staffId],[[team[1]],'',null]]){
 runtime.staff=members;
 teamCalls.length=0;
 if(members!==team)assert.doesNotMatch(functions.panel(),/Toda a equipe/);
 const single=event({...range,staff:choice,period:'1'});
 await functions.query(single.ev);
 assert.deepEqual(teamCalls.filter(x=>x[0]==='agenda_available_staff_slots').map(x=>x[2]),[expected]);
 assert.match(single.output.innerHTML,/data-commercial-prepare/);
 assert.doesNotMatch(single.output.innerHTML,/Horários por profissional/);
}
console.log('Disponibilidade de toda a equipe, profissional único e página sem equipe: OK');

runtime.staff=team;
for(const invalid of [{error:Error('offline')},{data:[{label:'09:00',starts_at:'2027-01-02T12:00:00Z'}]},
 {data:[{label:'09:00',starts_at:'2027-01-01T13:00:00Z'}]}]){
 runtime.client={rpc:(name,args)=>args.p_staff_id===colleague?invalid:teamClient.rpc(name,args)};
 const incomplete=event(range);
 await functions.query(incomplete.ev);
 assert.match(incomplete.output.textContent,/Nenhum resultado parcial/);
 assert.equal(incomplete.output.innerHTML,'');
 assert.ok(incomplete.controls.every(x=>!x.disabled));
}
const largeTeam=Array.from({length:12},(_,i)=>({id:'staff-'+i,active:true,name:'Profissional '+i}));
teamCalls.length=0;
runtime.client={rpc:(name,args)=>args.p_day===queried[1]?{data:null}:teamClient.rpc(name,args)};
const badClosure=event(range);
await functions.query(badClosure.ev);
assert.match(badClosure.output.textContent,/Nenhum resultado parcial/);
assert.equal(badClosure.output.innerHTML,'');
assert.ok(teamCalls.every(x=>x[1]===queried[0]));
runtime.staff=largeTeam;
let pending=0,peak=0,requests=0,changeTeam=false;
runtime.client={rpc:async(name,args)=>{
 if(name==='agenda_day_is_closed')return {data:false};
 assert.ok(args.p_staff_id);
 requests++;
 peak=Math.max(peak,++pending);
 await Promise.resolve();
 pending--;
 if(changeTeam)runtime.staff=team;
 return {data:[]};
}};
const week=event({...range,period:'7'});
await functions.query(week.ev);
assert.equal(requests,7*12);
assert.ok(peak<=3);
assert.match(week.output.innerHTML,/0 de 7 dias/);
changeTeam=true;
requests=0;
const outdated=event(range);
await functions.query(outdated.ev);
assert.ok(requests>0&&requests<=3);
assert.equal(outdated.output.innerHTML,'');
assert.equal(outdated.output.textContent,'');
assert.ok(outdated.controls.every(x=>!x.disabled));
console.log('Consulta em lotes, cancelamento por mudança de equipe e rejeição de dados inválidos: OK');
