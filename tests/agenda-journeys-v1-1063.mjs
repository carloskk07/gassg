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
