import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=read('js/agenda.js');
const css=read('css/agenda.css');
const ctx=vm.createContext({
 location:{pathname:'/agenda/',hash:'',origin:'https://tamao.com.br',search:''},
 URL,URLSearchParams,
 CHAMA_BACKEND:{url:'https://example.supabase.co',publishableKey:'public'},
 BRL:new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}),
 shell:html=>html,route:()=> 'agenda',esc:value=>String(value??''),
 crypto:{randomUUID:()=> '11111111-1111-4111-8111-111111111111'}
});
vm.runInContext(source,ctx);
const setup=data=>vm.runInContext('Object.assign(agendaRuntime,'+JSON.stringify(data)+')',ctx);
const render=()=>vm.runInContext('agendaPage()',ctx);
setup({phase:'ready',user:null,ownerMode:false,page:null,publicProfile:null,slug:'',mine:[],myWaiting:[],
 directory:[{slug:'barbearia-da-praca',title:'Barbearia da Praça',city:'São Gabriel',photo_path:''}]});
const listed=render();
assert.ok(listed.indexOf('id="agenda-directory"')>=0);
assert.ok(listed.indexOf('id="agenda-directory"')<listed.indexOf('class="agenda-intro"'),
 'Real published agendas should be shown before inviting an anonymous visitor to create a page');
assert.match(listed,/Encontre seu próximo horário no TAMÃO/);
assert.match(listed,/href="#agenda-directory"/);
assert.match(listed,/Barbearia da Praça/);
assert.doesNotMatch(listed,/simula[cç][aã]o|reserva confirmada sem vaga/i);

setup({directory:[]});
const empty=render();
assert.ok(empty.indexOf('class="agenda-intro"')<empty.indexOf('id="agenda-directory"'),
 'When no published agendas exist, help professionals onboard first');
assert.match(empty,/Sua agenda organizada/);
assert.match(empty,/href="\/#professionals"/);
assert.match(empty,/As páginas dos profissionais aparecerão aqui/);
assert.equal((empty.match(/id="agenda-directory"/g)||[]).length,1);

setup({ownerMode:true});
const auth=render();
assert.match(auth,/Primeiro, confirme seu e-mail/);
assert.doesNotMatch(auth,/id="agenda-directory"/,'Owner login stays focused until authentication');
ctx.location.pathname='/agenda/barbearia-da-praca';
setup({ownerMode:false,slug:'barbearia-da-praca'});
const direct=render();
assert.match(direct,/href="\/agenda\/"/,'Professional page should let visitors discover other schedules');
assert.doesNotMatch(direct,/href="#agenda-directory"/,
 'Do not link to the directory anchor from a standalone professional page');

for(const name of ['.agenda-directory{scroll-margin-top:94px}',
 '.agenda-directory .agenda-list a:focus-visible','@media(prefers-reduced-motion:reduce)']){
 assert.ok(css.includes(name),'Responsive and keyboard-safe listing: '+name);
}
console.log('V1.1063 PASS: real calendars first, empty directory owner-first, profile links and accessible cards.');

// One tab, two independent classic-script environments (storefront and Agenda).
const memory=new Map();
const sessionStorage={
 getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)
};
const storefront=vm.createContext({sessionStorage,URL,URLSearchParams,route:()=> 'professionals',
 location:{pathname:'/',hash:'#professionals',search:'?servico=barbeiro'}});
for(const path of ['scripts/home-navigation.js','js/discovery.js'])vm.runInContext(read(path),storefront,{filename:path});
const filters=storefront.discoveryState('professionals');
Object.assign(filters,{city:'São Gabriel',state:'RS',occupation:'Barbeiro',postalCode:'97300000'});
ctx.sessionStorage=sessionStorage;
ctx.location.pathname='/agenda/';
const state=vm.runInContext('agendaRuntime',ctx);
Object.assign(state,{slug:'',ownerMode:false,searchOrigin:undefined,directory:[]});
storefront.discoveryPlanAgenda({ctrlKey:true});
assert.equal(memory.size,0);
storefront.discoveryPlanAgenda({});
assert.doesNotMatch([...memory.values()].join(''),/97300000/);
const intent=render();
assert.equal(memory.size,0);
assert.match(intent,/value="Barbeiro São Gabriel"/);
assert.ok(intent.indexOf('id="agenda-directory"')<intent.indexOf('class="agenda-intro"'));
assert.match(intent,/\/\?servico=barbeiro#professionals/);
assert.match(intent,/Só a cidade/);
assert.match(intent,/Só o serviço/);
assert.equal(ctx.agendaDirectoryMatches({title:'Barbearia do Lago',city:'Sao Gabriel'},ctx.agendaDirectoryTerms()),true);
assert.equal(ctx.agendaDirectoryMatches({title:'Barbeiro',city:'Porto Alegre'},ctx.agendaDirectoryTerms()),false);
ctx.history={state:{existing:true},replaceState(entry){this.state=entry;}};
ctx.agendaRememberDirectory({});
assert.equal(ctx.history.state.existing,true);
assert.equal(ctx.agendaReadSearch(),null,'A new visit does not use history state');
ctx.performance={getEntriesByType:()=>[{type:'back_forward'}]};
assert.equal(ctx.agendaReadSearch().key,'barbeiro');
state.directoryQuery='texto particular';
ctx.agendaRememberDirectory({});
assert.doesNotMatch(JSON.stringify(ctx.history.state),/particular/);
assert.equal(ctx.agendaReadSearch().name,'');
ctx.history.state.tamaoDirectory.at=Date.now()-31*60*1000;
assert.equal(ctx.agendaReadSearch(),null);
delete ctx.performance;
state.directoryQuery='Barbeiro São Gabriel';
ctx.agendaReturnSearch({});
const area=storefront.discoveryAgendaRegion();
assert.equal(area.city,'São Gabriel');
assert.equal(area.state,'RS');
assert.equal(storefront.discoveryAgendaRegion(),undefined);
ctx.agendaDirectoryExpand(0);
assert.equal(state.directoryQuery,'São Gabriel');
assert.doesNotMatch(render(),/\?servico=barbeiro/);
state.directoryQuery='Barbeiro São Gabriel';
ctx.agendaDirectoryExpand(1);
assert.equal(state.directoryQuery,'Barbeiro');
ctx.agendaReturnSearch({});
assert.equal(storefront.discoveryAgendaRegion().state,'');
ctx.agendaDirectoryClearSearch();
assert.equal(ctx.agendaDirectoryTerms(),'');
assert.doesNotMatch(render(),/Só a cidade/);
state.ownerMode=true;
assert.match(render(),/Primeiro, confirme seu e-mail/);
assert.doesNotMatch(render(),/id="agenda-directory"/);
state.ownerMode=false;
filters.city='97300-000';filters.occupation='contato@example.invalid';
storefront.discoveryPlanAgenda({});
assert.doesNotMatch([...memory.values()].join(''),/97300|contato/);
const id='tamao-agenda-search-v1';
const safe=JSON.parse(memory.get(id));
memory.set(id,JSON.stringify({...safe,at:Date.now()-120000}));
assert.equal(ctx.agendaReadSearch(),null);
memory.set(id,JSON.stringify({...safe,city:'<img src=x>'}));
assert.equal(ctx.agendaReadSearch(),null);
filters.city='Santa Maria';
for(const trade of storefront.tamaoLocalTrades){
 filters.occupation=trade.name;
 storefront.discoveryPlanAgenda({});
 assert.equal(ctx.agendaReadSearch()?.key,trade.key);
}
storefront.discoveryPlanAgenda({});
ctx.location.search='?agenda=1&criar=1';
assert.equal(ctx.agendaReadSearch(),null);
ctx.location.search='';
ctx.location.pathname='/agenda/barbearia';
assert.equal(ctx.agendaReadSearch(),null);
console.log('Agenda local PASS — intent, public terms, broader searches, return trip and isolation.');

// Provider entry stays separate from the public booking directory.
ctx.location.pathname='/agenda/';
ctx.location.search='';
state.user={id:'first-owner'};
state.ownerMode=true;
state.searchOrigin=null;
state.page=null;
ctx.FormData=class{constructor(form){this.form=form}get(key){return this.form[key]??null}};
assert.match(render(),/Crie sua agenda grátis/);
assert.doesNotMatch(render(),/value="São Gabriel"|Explorar profissionais/);
assert.equal(ctx.agendaServiceCents('35,50'),3550);
assert.equal(ctx.agendaServiceCents('35.50'),3550);
assert.equal(ctx.agendaServiceCents('0'),0);
assert.equal(ctx.agendaServiceCents('20000,00'),2000000);
for(const invalid of ['35,555','-1','20000,01','1e2','1.200,00',''])assert.equal(ctx.agendaServiceCents(invalid),null);
assert.equal(ctx.agendaQuickSlug('Exemplo'),'exemplo-agenda');
const draft={
 business:'Barbearia Central',city:'Porto Alegre',price:'35,50',duration:'45',service:'Corte e barba',
 schedule:'weekdays',querySelector(){return null}
};
ctx.agendaQuickUpdate(draft);
assert.match(render(),/tamao\.com\.br\/agenda\/barbearia-central/);
assert.match(render(),/45 min · R\$\s*35,50/);
assert.match(render(),/Porto Alegre/);
state.user={id:'second-owner'};
assert.doesNotMatch(render(),/Porto Alegre|barbearia-central/);
state.page={id:'test',title:'Estúdio',city:'Santa Maria',published:true,slug:'estudio'};
state.services=[{id:'cut',title:'Corte',price_cents:3500,duration_min:30,active:true}];
state.hours=[{weekday:1,opens_min:540,closes_min:1080}];
const dashboard=render();
assert.match(dashboard,/1<\/strong> serviço ativo/);
for(const action of ['agendaCopyLink','agendaSharePublicLink','agendaToggleQr']){
 assert.equal(dashboard.split('onclick="'+action+'()"').length,2);
}
state.hours=[];
assert.doesNotMatch(render(),/onclick="agenda(?:CopyLink|SharePublicLink|ToggleQr)\(\)"/);
console.log('Agenda professional PASS — blank city, draft scope, decimal prices, link and single share panel.');

// Public searches only read availability, never reserve a slot. The next free
// day must follow both the service calendar and the selected staff member.
const browse=vm.createContext({
 location:{pathname:'/agenda/barbearia-central',search:'',hash:''},
 render(){},route:()=> 'agenda',shell:html=>html,esc:value=>String(value??''),
 URL,URLSearchParams,BRL:new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'})
});
vm.runInContext(source,browse,{filename:'js/agenda.js'});
const visit=vm.runInContext('agendaRuntime',browse);
const day=i=>browse.agendaToday(i);
const visitProfile={id:'page',slug:'barbearia-central',title:'Barbearia Central',
 services:[{id:'cut',title:'Corte',price_cents:3500,duration_min:30}],
 staff:[{id:'one',name:'Ana'}]};
const calls=[];
let free=3,failOn='',holdReply;
const slotsClient={
 async rpc(name,args){
  calls.push([name,args]);
  const date=args.p_day;
  if(name==='agenda_day_is_closed')return {data:date===day(1)};
  if(name!=='agenda_available_staff_slots')throw Error('Unexpected RPC '+name);
  if(failOn===date)return {error:{message:'disconnected'}};
  if(holdReply)await new Promise(resolve=>{holdReply=resolve;});
  return {data:date===day(1)||date===day(free)?[{starts_at:date+'T13:00:00Z',label:'10:00'}]:[]};
 }
};
const resetVisit=(n=0)=>{
 calls.length=0;
 Object.assign(visit,{phase:'ready',client:slotsClient,slug:visitProfile.slug,
  publicProfile:visitProfile,serviceId:'cut',staffId:'one',slots:[],slotBusy:false,
  selectedStart:'',requestKey:'',day:day(n),dayClosed:false,slotError:''});
};
resetVisit();
assert.match(browse.agendaPublicView(),/Buscar próxima vaga/);
await browse.agendaLoadSlots(true);
assert.equal(visit.day,day(3),'Closed day with stray slots must be skipped');
assert.equal(visit.slots[0].label,'10:00');
assert.equal(visit.selectedStart,'');
assert.equal(visit.requestKey,'');
assert.equal(calls.length,6);
assert.ok(calls.every(([rpc,params])=>params.p_service_id==='cut'&&
 (rpc==='agenda_day_is_closed'||rpc==='agenda_available_staff_slots'&&params.p_staff_id==='one')));
assert.doesNotMatch(browse.agendaPublicView(),/Buscar próxima vaga/);
free=14;
resetVisit();
await browse.agendaLoadSlots(true);
assert.equal(visit.day,day(0));assert.equal(calls.length,14);
assert.match(visit.slotSearchNote,/Nenhum horário livre/);
resetVisit(28);
await browse.agendaLoadSlots(true);
assert.equal(calls.length,4);
assert.ok(calls.every(([,params])=>params.p_day<=day(30)));
resetVisit(30);
assert.doesNotMatch(browse.agendaPublicView(),/Buscar próxima vaga/);
await browse.agendaLoadSlots(true);
assert.equal(calls.length,0);
resetVisit();failOn=day(2);
await browse.agendaLoadSlots(true);
assert.equal(visit.day,day(0));assert.equal(calls.length,4);
assert.match(visit.slotSearchNote,/Não foi possível/);
assert.doesNotMatch(visit.slotSearchNote,/Nenhum horário livre/);
failOn='';
resetVisit();holdReply=true;
const old=browse.agendaLoadSlots(true);
const finishOld=holdReply;holdReply=null;
visit.day=day(14);
await browse.agendaLoadSlots();
finishOld();await old;
assert.equal(visit.day,day(14));
assert.equal(visit.slots[0].starts_at,day(14)+'T13:00:00Z');
assert.equal(visit.slotSearchNote,'');
assert.equal(calls.length,4,'Do not continue a superseded search');

// A late design response must not undo a return to the results.
let releaseDesign;
browse.agendaDesignLoadPublic=()=>new Promise(resolve=>{releaseDesign=resolve;});
visit.client={rpc:async name=>{assert.equal(name,'agenda_public_page');return {data:visitProfile};}};
const slow=browse.agendaRefreshPublic();
await new Promise(resolve=>setImmediate(resolve));
browse.location.pathname='/agenda/';
await browse.agendaRefreshPublic();
releaseDesign();await slow;
assert.equal(visit.publicProfile,null);
assert.equal(visit.serviceId,'');
assert.equal(visit.slots.length,0);
assert.equal(visit.profileLoading,false);
browse.location.pathname='/agenda/outro';
await browse.agendaRefreshPublic();
assert.equal(visit.publicProfile,null);
assert.match(browse.agendaPublicView(),/Tentar novamente/);
visit.client={rpc:async()=>({data:null})};
await browse.agendaRefreshPublic();
assert.match(browse.agendaPublicView(),/Página não disponível/);
console.log('Agenda PASS — bounded vacancy search, no automatic selection, late responses and retries.');

// Exercise the actual standalone renderer across the intermediate loading
// state, profile changes and session changes. No browser storage for contacts.
const fields=[],hook={};
const app={
 contains:()=>false,querySelector:selector=>selector==='.agenda-premium-book'?app:null,
 querySelectorAll:()=>fields,
 set innerHTML(html){
  fields.length=0;
  if(html==='email')fields.push({name:'email',value:'',closest:selector=>selector==='.agenda-login'});
 }
};
const isolated=vm.createContext({
 URL,URLSearchParams,location:{pathname:'/agenda/barbearia-central',search:'',hash:''},
 window:{addEventListener:(name,fn)=>{hook[name]=fn;}},
 document:{getElementById:()=>app},history:{state:null},
 agendaRuntime:{user:null,publicProfile:visitProfile,notice:'',slug:visitProfile.slug},
 agendaSlug:()=>isolated.agendaRuntime.slug,agendaPage:()=>isolated.screen,
 agendaAfterRender(){},screen:'email'
});
vm.runInContext(read('js/agenda-boot.js'),isolated);
isolated.render();
fields[0].value='client@example.invalid';
isolated.screen='loading';isolated.render();
isolated.screen='email';isolated.render();
assert.equal(fields[0].value,'client@example.invalid');
// The standalone heading can be several screens away from the login action.
const failure={textContent:'Falha no acesso',scrollIntoView(){this.visible=true;}};
const submit={before(el){this.sibling=el;}};
const picker={querySelector(selector){
 assert.equal(selector,'.agenda-login button[type=submit]');
 return submit;
}};
const find=app.querySelector;
app.querySelector=selector=>selector==='.agenda-slot-picker'?picker:
 selector.endsWith(' > .agenda-error')?failure:find(selector);
hook.submit({target:{closest:selector=>selector==='.agenda-slot-picker',matches:selector=>selector==='.agenda-login'}});
isolated.render();
assert.equal(submit.sibling,failure);assert.equal(failure.visible,true);
assert.equal(fields[0].value,'client@example.invalid');
app.querySelector=find;
isolated.agendaRuntime.user={id:'different-user'};
isolated.render();assert.equal(fields[0].value,'');
fields[0].value='new@example.invalid';
isolated.agendaRuntime.publicProfile={...visitProfile,slug:'outro'};
isolated.agendaRuntime.slug='outro';
isolated.render();assert.equal(fields[0].value,'');
assert.equal(isolated.history.state,null);
console.log('Agenda PASS — contact draft stays in the same open profile and account.');

// First-time providers must confirm the schedule, price and release mode.
// A draft may survive a reload of this tab, never a change of account.
Object.assign(state,{page:null,user:{id:'draft-owner'},ownerMode:true,quickDraft:null});
const draftKey='tamao-agenda-setup-v1';
const setupFields={business:'Estúdio Central',city:'São Gabriel',service:'Corte',price:'45,50',duration:30,schedule:'weekdays',slug:''};
assert.equal(ctx.agendaSetupIssue(setupFields),null);
for(const schedule of ['weekdays','week_sat','all_week']){
 const d={...setupFields,schedule};
 assert.equal(ctx.agendaSetupIssue(d),null);
 const count=(ctx.agendaQuickPreview(d).match(/class="on"/g)||[]).length;
 assert.equal(count,{weekdays:5,week_sat:6,all_week:7}[schedule]);
}
for(const schedule of ['','constructor','unknown']){
 assert.equal(ctx.agendaSetupIssue({...setupFields,schedule})[0],'schedule');
}
assert.equal(ctx.agendaSetupIssue({...setupFields,price:'20000,01'})[0],'price');
assert.equal(ctx.agendaSetupIssue({...setupFields,schedule:'private',price:'',service:''}),null);
assert.equal(ctx.agendaSetupIssue({...setupFields,schedule:'private',slug:'exemplo'})[0],'slug');
ctx.agendaKeepSetup(setupFields);
state.quickDraft=null;
assert.match(render(),/Rascunho recuperado/);
assert.match(render(),/Estúdio Central/);
state.user={id:'next-owner'};
assert.doesNotMatch(render(),/Estúdio Central/);
assert.equal(memory.has(draftKey),false);
ctx.agendaKeepSetup(setupFields);state.quickDraft=null;
memory.set(draftKey,JSON.stringify({...JSON.parse(memory.get(draftKey)),at:Date.now()-7200001}));
assert.equal(ctx.agendaReadSetup(),null);
assert.equal(memory.has(draftKey),false);
ctx.agendaKeepSetup(setupFields);
state.quickDraft.at=Date.now()-7200001;
assert.equal(ctx.agendaReadSetup(),null);
assert.equal(memory.has(draftKey),false);
console.log('Agenda PASS — explicit schedules, blank private service, draft expiry and isolation.');
// Editor state is deliberately memory-only. A late response from an older
// page or a subsequent session must never restore another owner's edits.
Object.assign(state,{ownerMode:true,user:{id:'a'},page:{id:'p',published:false},services:[],hours:[]});
const drafts=ctx.agendaOwnerEdits();
drafts.set('hours',{open_2:true,start_2:'08:30'});
assert.equal(ctx.agendaOwnerEdits().get('hours').start_2,'08:30');
state.page={id:'q',published:false};
assert.equal(ctx.agendaOwnerEdits().size,0);
ctx.agendaOwnerEdits().set('service-new',{title:'Corte'});
state.user={id:'b'};
assert.equal(ctx.agendaOwnerEdits().size,0);
ctx.agendaOwnerEdits().set('profile',{city:'São Gabriel'});
ctx.agendaClearSetup();
assert.equal(ctx.agendaOwnerEdits().size,0);
assert.equal(memory.has(draftKey),false);
assert.equal(ctx.agendaTimeLabel(0),'00:00');
assert.equal(ctx.agendaTimeLabel(570),'09:30');
assert.equal(ctx.agendaTimeLabel(1440),'24:00');
const svc=[{id:'s',active:true,title:'Corte',duration_min:45,price_cents:3550}];
const shortDay={weekday:3,opens_min:600,closes_min:630};
assert.equal(ctx.agendaScheduleFits(svc,[shortDay]),false);
assert.equal(ctx.agendaScheduleFits(svc,[{...shortDay,closes_min:660}]),true);
assert.equal(ctx.agendaScheduleFits([{...svc[0],active:false}],[{...shortDay,closes_min:660}]),false);
Object.assign(state,{services:svc,hours:[shortDay],page:{id:'q',title:'Centro',slug:'centro',published:true}});
assert.doesNotMatch(render(),/Recebendo reservas|onclick="agendaSharePublicLink/);
console.log('Agenda PASS — editor draft scope, boundaries and compatible service before sharing.');

{
 // A late response must not replace newer results or expose a previous owner's list.
 const clock=Date.parse('2027-01-01T01:00:00Z');
 assert.equal(ctx.agendaVisitDay(clock),'2026-12-31');
 assert.equal(ctx.agendaVisitTime(clock),'22:00');
 assert.equal(ctx.agendaVisitDay(clock+7200000),'2027-01-01');
 const visit={starts_at:new Date(clock).toISOString(),ends_at:new Date(clock+1800000).toISOString(),status:'confirmed'};
 assert.equal(ctx.agendaVisitKind(visit,clock-1),'next');
 assert.equal(ctx.agendaVisitKind(visit,clock),'now');
 assert.equal(ctx.agendaVisitKind(visit,clock+1800000),'due');
 assert.equal(ctx.agendaVisitKind({...visit,status:'cancelled'},clock),'');
 assert.equal(ctx.agendaVisitPhone('(55) 99999-0000'),'5555999990000');
 assert.equal(ctx.agendaVisitPhone('+55 55 99999-0000'),'5555999990000');
 assert.equal(ctx.agendaVisitPhone('55 99999-0000?texto'),'');
 assert.equal(ctx.agendaVisitPhone('1234'),'');
 const visitPage=ctx.agendaVisitPage;
 Object.assign(state,{client:{},user:{id:'owner'},page:{id:'studio'},bookings:[]});
 let release;
 const pendingPage=()=>new Promise(resolve=>{release=resolve;});
 const pageResult=(kind,id)=>({kind,total:id?1:0,start:0,rows:id?[{id}]:[]});
 const view=ctx.agendaVisitState();
 ctx.agendaVisitPage=pendingPage;
 const slow=ctx.agendaReadVisits(view,'next');
 ctx.agendaVisitPage=async(v,kind)=>pageResult(kind,kind==='next'?'latest':null);
 assert.equal(await ctx.agendaReadVisits(view),true);
 release(pageResult('next','old'));assert.equal(await slow,false);
 assert.equal(state.bookings[0].id,'latest');
 ctx.agendaVisitPage=async(v,kind)=>pageResult(kind,'duplicate');
 assert.equal(await ctx.agendaReadVisits(view),false);
 assert.match(view.error,/última consulta/);
 assert.equal(state.bookings[0].id,'latest');
 ctx.agendaVisitPage=pendingPage;
 const changing=ctx.agendaReadVisits(view,'next');
 state.user={id:'another'};state.page={id:'different'};
 const another=ctx.agendaVisitState();
 release(pageResult('next','owner-data'));assert.equal(await changing,false);
 assert.equal(state.bookings.length,0);assert.equal(another.asOf,0);
 ctx.agendaVisitPage=visitPage;
 assert.equal(await ctx.agendaReadVisits(another),false);
 assert.match(ctx.agendaVisitBody(),/Não foi possível consultar/);
 assert.doesNotMatch(ctx.agendaUpcomingLabel(),/0 próximas/);
 const testTime=Date.parse('2026-12-01T10:00:00Z');
 vm.runInContext('Date.now=()=>'+testTime,ctx);
 const slotClient={rpc:async name=>({error:null,data:name==='agenda_day_is_closed'?false:[
  {label:'08:00',starts_at:'2026-12-01T11:00:00Z'},
  {label:'08:15',starts_at:'2026-12-01T11:15:00Z'}
 ]})};
 state.rescheduleId='active';
 const moves=await ctx.agendaReadSlotDay(slotClient,'service','2026-12-01',null);
 assert.equal(moves.slots.length,1);assert.equal(moves.slots[0].label,'08:15');
 state.rescheduleId='';
 assert.equal((await ctx.agendaReadSlotDay(slotClient,'service','2026-12-01',null)).slots.length,2);
 console.log('Agenda PASS — isolated owner pages, failed refresh, Brasília boundaries and reschedule lead time.');
}

// A vacancy link is only a shortcut to a public choice. It cannot identify the
// requesting customer, preselect an instant or confirm an appointment.
{
 const ids=i=>'45000000-0000-4000-8000-'+String(i).padStart(12,'0');
 const row={owner_id:ids(1),page_id:ids(2),service_id:ids(3),staff_id:ids(4),id:ids(5),
  day:ctx.agendaToday(1),customer_name:'Pessoa Teste',customer_phone:'55999995555',status:'waiting',
  created_at:'2026-12-01T08:00:00Z'};
 const profile={id:row.page_id,slug:'atelie-sg',services:[{id:ids(6)},{id:row.service_id}],staff:[{id:ids(7)},{id:row.staff_id}]};
 const link=new URL(ctx.agendaQueueInvitation(row,profile.slug));
 assert.equal(link.origin,'https://tamao.com.br');assert.equal(link.searchParams.get('profissional'),profile.slug);
 for(const privateValue of [row.id,row.owner_id,row.page_id,row.customer_name,row.customer_phone])assert.ok(!link.href.includes(privateValue));
 ctx.location.hash=link.hash;
 const selection=ctx.agendaQueueChoice(profile);
 assert.equal(selection.day,row.day);assert.equal(selection.staffId,row.staff_id);assert.equal(selection.serviceId,row.service_id);
 assert.equal(selection.instant,undefined);
 for(const modified of [link.hash.replace(row.staff_id,ids(8)),link.hash.replace(row.service_id,ids(9)),
  link.hash.replace(row.day,ctx.agendaToday(31)),link.hash.replace(row.day,'2026-02-31')]){
  ctx.location.hash=modified;
  assert.equal(ctx.agendaQueueChoice(profile).expired,true);
 }
 ctx.location.hash='';
 assert.equal(ctx.agendaQueueChoice(profile),null);
 let payload,delay,release,requested=[];
 const client={from(name){
  assert.equal(name,'agenda_waitlist');
  const filters={},order=[];
  const query={select(fields,options){assert.equal(options.count,'exact');assert.ok(!fields.includes('customer_phone'));return query;},
   eq(k,v){filters[k]=v;return query;},gte(k,v){filters[k]=v;return query;},order(k){order.push(k);return query;},
   async range(from,to){
    requested.push([from,to]);
    assert.equal(filters.owner_id,row.owner_id);assert.equal(filters.page_id,row.page_id);
    assert.equal(filters.status,'waiting');assert.equal(order.join(),'day,created_at,id');assert.equal(to-from,7);
    if(delay)await new Promise(resolve=>{release=resolve;});
    if(from===8)return {error:{code:'PGRST103'}};
    return payload;
   }};
  return query;
 }};
 Object.assign(state,{user:{id:row.owner_id},client,page:profile,waiting:[]});
 const scope=ctx.agendaVisitState();
 payload={data:[row],count:1};
 assert.equal(await ctx.agendaReadQueue(scope,{},8),true);
 assert.equal(ctx.agendaQueueState().offset,0);
 assert.deepEqual(requested,[[8,15],[0,7]]);
 for(const mismatch of [{owner_id:ids(8)},{page_id:ids(8)},{status:'withdrawn'},{day:ctx.agendaToday(-1)}]){
  payload={data:[{...row,...mismatch}],count:1};
  assert.equal(await ctx.agendaReadQueue(scope),false);
  assert.equal(state.waiting[0],row);
 }
 payload={data:[row,row],count:2};
 assert.equal(await ctx.agendaReadQueue(scope),false);
 payload={data:[row],count:1};delay=true;
 const late=ctx.agendaReadQueue(scope);
 state.user={id:ids(9)};state.page={id:ids(10)};
 ctx.agendaVisitState();release();
 assert.equal(await late,false);assert.equal(state.waiting.length,0);
 assert.equal(ctx.agendaQueueState().total,null);
 console.log('Agenda PASS — filtered waiting page, account switch, last page removal and public vacancy links.');
}

// The Linux audit runner provides Chrome. Developers can run the browser
// suite directly with CHROME_PATH on a computer with Chromium installed.
if(process.env.GITHUB_ACTIONS==='true'&&process.platform==='linux')await import('./agenda-owner-setup-browser.mjs');
