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
const functions=vm.runInNewContext(source.slice(capacityStart,commercialEnd)+
 '\n({days:agendaCommercialDays,scan:agendaCommercialScan,results:agendaCommercialResults,query:agendaCommercialQuery,panel:agendaCommercialPanel})',{
 agendaReadSlotDay:read,agendaRuntime:runtime,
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
