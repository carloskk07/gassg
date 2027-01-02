import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const src=read('js/admin.js');
const begin=src.indexOf('/* TAMÃO Discovery: one moderation workspace');
const end=src.indexOf('const ADMIN_SECTION_ROLES=',begin);
assert.ok(begin>=0&&end>begin,'single protected admin implementation must exist');
const part=src.slice(begin,end);
assert.doesNotThrow(()=>new vm.Script(part));
const validId='11111111-1111-1111-1111-111111111111';
let role='superadmin',requested=[],rendered=0,notes=[],reason='Documentação conferida para publicação';
const scope={areas:[],review:[]};
const queue=[{
 id:validId,status:'review',vertical:'professionals',
 title:'<script>alert(1)</script>',description:'Prestador no bairro',
 state_code:'RS',city_name:'São Gabriel',photo_urls:[],
 city_vertical_enabled:false,occupation:'Eletricista'
}];
const docKey='00000000-0000-0000-0000-000000000011/'+validId+
 '/22222222-2222-2222-2222-222222222222.pdf';
let documentReads=0,documentSigns=0,unsafeSigned=false,holdQueue=null,holdSign=null,failMatrix=false;
const selections=new Map();
const mark=(name,value,note)=>selections.set(name,{value,dataset:{reason:note||'Revisão administrativa registrada por opção selecionada.'}});
const reports=[{id:17,listing_id:validId,vertical:'professionals',title:'<script>alert(1)</script>',listing_status:'published',reason:'suspected_fraud',details:'<img src=x onerror=alert(1)>',status:'open'}];
const pausedId='22222222-2222-4222-8222-222222222222';
const active=[{id:validId,vertical:'professionals',title:'<script>alert(1)</script>',status:'published',city_name:'São Gabriel',state_code:'RS',city_vertical_enabled:true},
 {id:pausedId,vertical:'stays',title:'Pousada do centro',status:'paused',city_name:'São Gabriel',state_code:'RS',city_vertical_enabled:false}];
const cities=[
 {vertical:'professionals',state_code:'RS',city_key:'sao-gabriel',city_name:'São Gabriel',enabled:true},
 {vertical:'rides',state_code:'RS',city_key:'bage',city_name:'Bagé',enabled:false}
];
const inputs={
 'admin-discovery-city-kind':{value:'stays'},
 'admin-discovery-city-state':{value:'RS'},
 'admin-discovery-city-name':{value:'São Gabriel'},
 'admin-discovery-city-reason':{value:'Ativação manual conferida'},
 'admin-discovery-city-actions':{focus(){this.focused=true;}},
 ['admin-discovery-proof-'+validId]:{checked:false}
};
const client={
 from(name){assert.equal(name,'discovery_documents');return{
  select(){return {eq(_column,_id){assert.equal(_id,validId);return {
   limit:async()=>{documentReads++;return {data:[{id:validId,kind:'supporting',object_path:docKey}],error:null};}
  };}};}
 };},
 storage:{from(bucket){assert.equal(bucket,'tamao-discovery-documents');return{
  createSignedUrl:async(key,seconds,options)=>{assert.equal(key,docKey);assert.equal(seconds,90);assert.equal(options?.download,true);documentSigns++;
   if(holdSign)await holdSign;
   return {data:{signedUrl:unsafeSigned?'https://evil.test/steal':
     'https://project.supabase.co/storage/v1/object/sign/tamao-discovery-documents/'+key+'?token=temporary'},error:null};}
 };}},
 rpc:async(name,args)=>{
 requested.push([name,args]);
 if(name==='discovery_admin_review_queue')return holdQueue?await holdQueue:{data:queue,error:null};
 if(name==='discovery_admin_report_queue')return {data:reports,error:null};
 if(name==='discovery_admin_listing_overview')return {data:active,error:null};
 if(name==='mobility_city_admin_v1'){
  if(args.p_action==='view')return {data:scope};
  if(args.p_action==='set')return {data:{enabled:args.p_args.enabled}};
  if(args.p_action==='approve')return {data:{status:'published'}};
 }
 if(name==='discovery_admin_city_matrix')return failMatrix?{data:null,error:Error('unavailable')}:{data:cities,error:null};
 if(name==='discovery_admin_readiness')return {data:{
  source:'discovery_admin_readiness_v1',infrastructureReady:true,
  rlsTables:10,expectedRlsTables:10,publicPhotoBucketReady:true,
  privateDocumentBucketReady:true,enabledCityVerticals:0,
  totalListings:0,reviewQueueCount:0,otpAndUploadE2eVerified:false
 },error:null};
 if(name==='discovery_review_report'){reports.length=0;return {data:args.p_status,error:null};}
 if(name==='discovery_transition_listing')return {data:args.p_next_status,error:null};
 if(name==='discovery_set_vertical_city')return {data:null,error:null};
 throw Error('Unexpected RPC');
}};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[c]);
const ctx={
 CHAMA_BACKEND:{url:'https://project.supabase.co'},
 adminRuntime:{client,section:'discovery'},
 adminReady:()=>true,adminCurrentRole:()=>role,
 esc,render:()=>{rendered++;},toast:s=>notes.push(s),
 document:{
  getElementById:id=>id.startsWith('admin-discovery-report-custom-')||
   id.startsWith('admin-discovery-live-custom-')?{value:''}:inputs[id]||{value:reason},
  querySelector:selector=>{
   const group=/^input\[name="([^"]+)"\]:checked$/.exec(selector)?.[1];
   return group?selections.get(group)||null:null;
  }
 }
};ctx.globalThis=ctx;
vm.runInNewContext(part,ctx,{filename:'admin/discovery-workspace'});
let html=ctx.adminDiscoveryView();
assert.match(html,/Revisão de anúncios/);
assert.match(html,/Denúncias abertas<\/span><strong>—/);
assert.match(html,/Fila ainda não confirmada/);
assert.match(html,/<details class="card flat"><summary>Diagnóstico técnico e infraestrutura/);
await ctx.adminDiscoveryLoad();
assert.equal(rendered,2,'render loading immediately, then confirmed snapshot');
html=ctx.adminDiscoveryView();
assert.match(html,/&lt;script&gt;/);
assert.doesNotMatch(html,/<script>alert/);
assert.match(html,/Aprovar anúncio<\/label>/);
assert.match(html,/Conferir comprovantes privados/);
assert.match(html,/Denúncias de anúncios/);
assert.match(html,/Publicações e pausas/);
assert.match(html,/Diagnóstico da expansão/);
assert.match(html,/Verificar infraestrutura/);
assert.match(html,/Denúncias abertas<\/span><strong>1/);
assert.match(html,/Aguardando revisão<\/span><strong>1/);
assert.match(html,/Publicados ou pausados<\/span><strong>2/);
assert.ok(html.indexOf('<h3>Denúncias de anúncios</h3>')<html.indexOf('<h3>Anúncios aguardando revisão</h3>'));
assert.ok(html.indexOf('<h3>Anúncios aguardando revisão</h3>')<html.indexOf('<summary>Configuração de cidades e modalidades</summary>'));
assert.ok(html.indexOf('<summary>Configuração de cidades e modalidades</summary>')<html.indexOf('<summary>Diagnóstico técnico e infraestrutura</summary>'));
await ctx.adminDiscoveryReadiness();
assert.match(ctx.adminDiscoveryView(),/Estrutura técnica disponível/);
assert.match(ctx.adminDiscoveryView(),/não comprova login por e-mail/);
assert.equal(requested.filter(r=>r[0]==='discovery_admin_readiness').length,1);
assert.match(html,/São Gabriel \/ RS/);
assert.match(html,/Bagé \/ RS/);
assert.match(html,/Suspensa/);
ctx.adminDiscoveryPrefillCity(1);
assert.equal(inputs['admin-discovery-city-kind'].value,'rides');
assert.equal(inputs['admin-discovery-city-name'].value,'Bagé');
assert.equal(inputs['admin-discovery-city-actions'].focused,true);
ctx.adminDiscoveryPrefillCity(0);
inputs['admin-discovery-city-kind'].value='stays';
inputs['admin-discovery-city-name'].value='São Gabriel';
assert.match(html,/Pausar publicação/);
assert.match(html,/disabled>Reativar anúncio/);
assert.match(html,/Possível fraude/);
assert.match(html,/&lt;img src=x onerror=/);
assert.doesNotMatch(html,/<img src=x onerror=/);
await ctx.adminDiscoveryDocuments(validId);
assert.equal(documentReads,1);
assert.equal(documentSigns,1);
assert.match(ctx.adminDiscoveryView(),/link temporário/);
assert.match(ctx.adminDiscoveryView(),/tamao-discovery-documents/);
unsafeSigned=true;
await ctx.adminDiscoveryDocuments(validId);
assert.equal(documentReads,2);
assert.doesNotMatch(ctx.adminDiscoveryView(),/link temporário/);
assert.ok(notes.some(x=>x.includes('Não foi possível abrir')));
unsafeSigned=false;
assert.match(html,/disabled>\s*Aprovar anúncio<\/label>/,'disabled city must block approval');
await ctx.adminDiscoveryDecision(validId,'published');
assert.equal(requested.filter(r=>r[0]==='discovery_transition_listing').length,0);
queue[0].city_vertical_enabled=true;
reason='curto';
await ctx.adminDiscoveryDecision(validId,'published');
assert.equal(requested.filter(r=>r[0]==='discovery_transition_listing').length,0);
reason='Conferência de anúncio concluída';
mark('admin-discovery-decision-'+validId,'published',
 'Conteúdo, requisitos e documentação aplicável revisados para publicação.');
inputs['admin-discovery-proof-'+validId].checked=true;
await ctx.adminDiscoveryDecision(validId,'published');
const published=requested.filter(r=>r[0]==='discovery_transition_listing');
assert.equal(published.length,1);
assert.equal(published[0][1].p_next_status,'published');
assert.equal(published[0][1].p_reason,reason);
assert.equal(ctx.adminDiscoveryCitySlug('São Gabriel'),'sao-gabriel');
mark('admin-discovery-city-action','enable');
await ctx.adminDiscoverySetCity(true);
const cityAction=requested.find(r=>r[0]==='discovery_set_vertical_city');
assert.equal(cityAction[1].p_vertical,'stays');
assert.equal(cityAction[1].p_city_key,'sao-gabriel');
assert.equal(cityAction[1].p_enabled,true);
role='operations';
await ctx.adminDiscoveryReviewReport(17,'resolved');
assert.equal(requested.filter(r=>r[0]==='discovery_review_report').length,0);
await ctx.adminDiscoveryDocuments(validId);
assert.equal(documentReads,2,'non-admin must not fetch private evidence');
await ctx.adminDiscoveryLoad();
assert.equal(requested.filter(r=>r[0]==='discovery_admin_review_queue').length,3);
assert.equal(requested.filter(r=>r[0]==='discovery_admin_report_queue').length,3);
assert.equal(requested.filter(r=>r[0]==='discovery_admin_listing_overview').length,3);
assert.equal(requested.filter(r=>r[0]==='discovery_admin_city_matrix').length,3);
await ctx.adminDiscoveryDecision(validId,'rejected');
assert.equal(requested.filter(r=>r[0]==='discovery_transition_listing').length,1);
assert.equal(ctx.adminDiscoveryView(),'');
role='superadmin';
assert.match(ctx.adminDiscoveryView(),/Suspender anúncio/);
mark('admin-discovery-report-action-17','paused','Anúncio suspenso até verificação da denúncia');
await ctx.adminDiscoverySuspendReportedListing(validId);
const suspension=requested.filter(x=>x[0]==='discovery_transition_listing'&&x[1].p_next_status==='paused');
assert.equal(suspension.length,1,'a suspensão é ação do superadmin via RPC existente');
assert.equal(suspension[0][1].p_reason,'Anúncio suspenso até verificação da denúncia');
mark('admin-discovery-report-action-17','resolved','Análise e providências registradas');
await ctx.adminDiscoveryReviewReport(17,'resolved');
const reviewed=requested.filter(r=>r[0]==='discovery_review_report');
assert.equal(reviewed.length,1);
assert.equal(reviewed[0][1].p_status,'resolved');
assert.equal(reviewed[0][1].p_report_id,17);
assert.doesNotMatch(ctx.adminDiscoveryView(),/<img src=x onerror=/);
mark('admin-discovery-live-reason-'+pausedId,'published',
 'Revisão de publicação após checagem de contatos');
await ctx.adminDiscoveryChangeLive(pausedId,'published');
assert.equal(requested.filter(x=>x[0]==='discovery_transition_listing'&&
  x[1].p_listing_id===pausedId).length,0,'disabled city prevents reinstatement');
active[1].city_vertical_enabled=true;
await ctx.adminDiscoveryChangeLive(pausedId,'published');
const resume=requested.filter(x=>x[0]==='discovery_transition_listing'&&
  x[1].p_listing_id===pausedId);
assert.equal(resume.length,1,'resumption must use existing audited RPC');
assert.equal(resume[0][1].p_next_status,'published');
role='operations';
await ctx.adminDiscoveryChangeLive(validId,'paused');
assert.equal(requested.filter(x=>x[0]==='discovery_transition_listing'&&
  x[1].p_listing_id===validId&&x[1].p_reason==='Revisão de publicação após checagem de contatos').length,0);
role='superadmin';
// Revoking a session removes the mounted evidence and prevents old responses
// from issuing further requests or restoring documents in a replacement desk.
let releaseQueue;
holdQueue=new Promise(resolve=>{releaseQueue=resolve});
const oldQueue=ctx.adminDiscoveryLoad();
const loadingHtml=ctx.adminDiscoveryView();
assert.match(loadingHtml,/Decisões indisponíveis até a confirmação da fila/);
assert.match(loadingHtml,/Denúncias abertas<\/span><strong>—/);
assert.doesNotMatch(loadingHtml,/Conferir comprovantes privados|Confirmar modalidade marcada|Bagé \/ RS|link temporário/);
const beforeLoadingActions=requested.length,beforeLoadingDocs=documentReads;
await ctx.adminDiscoveryDocuments(validId);
await ctx.adminDiscoverySetCity(true);
await ctx.adminDiscoveryDecision(validId,'published');
await ctx.adminDiscoveryChangeLive(pausedId,'published');
await ctx.adminDiscoveryReviewReport(17,'resolved');
assert.equal(requested.length,beforeLoadingActions,'loading snapshot must block all mutations');
assert.equal(documentReads,beforeLoadingDocs,'loading snapshot must block old private document read');
ctx.adminDiscoveryForget();
holdQueue=null;
await ctx.adminDiscoveryLoad();
const callsBeforeOld=requested.length;
releaseQueue({data:queue,error:null});
await oldQueue;
assert.equal(requested.length,callsBeforeOld,'revoked queue cannot start further RPCs');
assert.match(ctx.adminDiscoveryView(),/Aguardando revisão<\/span><strong>1/);
let releaseSign;
holdSign=new Promise(resolve=>{releaseSign=resolve});
const oldDocs=ctx.adminDiscoveryDocuments(validId);
while(documentSigns<3)await Promise.resolve();
ctx.adminDiscoveryForget();
holdSign=null;
await ctx.adminDiscoveryLoad();
releaseSign();
await oldDocs;
assert.doesNotMatch(ctx.adminDiscoveryView(),/link temporário/);
await ctx.adminDiscoveryDocuments(validId);
assert.match(ctx.adminDiscoveryView(),/link temporário/);
failMatrix=true;
await ctx.adminDiscoveryLoad();
assert.match(ctx.adminDiscoveryView(),/Não foi possível consultar a fila/);
assert.doesNotMatch(ctx.adminDiscoveryView(),/link temporário|Bagé \/ RS|Confirmar modalidade marcada/);
const failedCalls=requested.length;
await ctx.adminDiscoverySetCity(true);
assert.equal(requested.length,failedCalls,'failed snapshot must not authorize a city action');
failMatrix=false;
await ctx.adminDiscoveryLoad();
assert.match(ctx.adminDiscoveryView(),/Bagé \/ RS/);
reports.push(
 {id:31,listing_id:validId,vertical:'professionals',title:'Informação a revisar',listing_status:'published',reason:'incorrect_information',details:'',status:'open'},
 {id:32,listing_id:pausedId,vertical:'stays',title:'Segurança em anúncio pausado',listing_status:'paused',reason:'unsafe_content',details:'',status:'open'},
 {id:33,listing_id:validId,vertical:'professionals',title:'Segurança em anúncio publicado',listing_status:'published',reason:'unsafe_content',details:'',status:'open'},
 {id:34,listing_id:validId,vertical:'professionals',title:'Fraude em anúncio publicado',listing_status:'published',reason:'suspected_fraud',details:'',status:'open'}
);
await ctx.adminDiscoveryLoad();
const triage=ctx.adminDiscoveryView();
assert.match(triage,/Denúncias abertas<\/span><strong>4/);
assert.match(triage,/2 denúncia\(s\) prioritária\(s\) entre os registros consultados/);
assert.equal((triage.match(/Prioridade de análise/g)||[]).length,2);
assert.ok(triage.indexOf('Segurança em anúncio publicado')<triage.indexOf('Fraude em anúncio publicado'));
assert.ok(triage.indexOf('Fraude em anúncio publicado')<triage.indexOf('Segurança em anúncio pausado'));
assert.ok(triage.indexOf('Segurança em anúncio pausado')<triage.indexOf('Informação a revisar'));
assert.deepEqual(reports.map(x=>x.id),[31,32,33,34],'display priority must not mutate original queue');
ctx.adminDiscoveryForget();
assert.match(ctx.adminDiscoveryView(),/Fila ainda não confirmada/);
assert.doesNotMatch(ctx.adminDiscoveryView(),/link temporário|Bagé \/ RS/);
assert.ok(src.includes("if(typeof adminDiscoveryForget==='function')adminDiscoveryForget();"));
assert.ok(src.includes("discovery:new Set(['superadmin'])"));
assert.ok(src.includes("adminMenuButton('discovery','Moderação de anúncios'"));
assert.ok(src.includes("adminPanel('discovery'"));
assert.ok(src.includes("if(next==='discovery')adminDiscoveryLoad()"));
assert.ok(src.includes('adminDiscoverySubmitCity()'));
const sql=read('supabase/migrations/20261018131000_discovery_shared_verticals.sql');
assert.ok(sql.includes('create function public.discovery_admin_review_queue'));
assert.ok(sql.includes("a.admin_role='superadmin'"));
assert.match(sql,/create table public.discovery_listing_reports/);
assert.match(sql,/create function public.discovery_admin_report_queue/);
assert.match(sql,/create function public.discovery_review_report/);
assert.match(sql,/create function public.discovery_admin_listing_overview/);
const citySql=read('supabase/migrations/20261020181500_discovery_city_control_inventory.sql');
assert.match(citySql,/create function public.discovery_admin_city_matrix/);
assert.match(citySql,/revoke all on function public.discovery_admin_city_matrix/);
assert.match(sql,/UNRESOLVED_REPORT_BLOCKS_REACTIVATION/);
const readinessSql=read('supabase/migrations/20261020192500_discovery_admin_readiness.sql');
assert.match(readinessSql,/create function public.discovery_admin_readiness/);
assert.match(readinessSql,/canDeclareCommercialReadiness',false/);
assert.match(readinessSql,/revoke all on function public.discovery_admin_readiness/);
console.log('PASS: admin-only queue, safe markup, city gate, reason gate, RPC action, existing panel integration.');

// Only a verified new city gets the explicit transport approval path.
Object.assign(queue[0],{state_code:'BA',city_key:'sao-gabriel',occupation:'Mototáxi',city_vertical_enabled:false});
scope.review=[{id:validId,opens:true,allowed:true}];
await ctx.adminDiscoveryLoad();
assert.match(ctx.adminDiscoveryView(),/primeiro motorista/);
mark('admin-discovery-decision-'+validId,'published');
inputs['admin-discovery-proof-'+validId].checked=true;
await ctx.adminDiscoveryDecision(validId,'published');
assert.equal(requested.filter(([n,a])=>n==='mobility_city_admin_v1'&&a.p_action==='approve').length,1);
scope.review=[{id:validId,opens:false,allowed:false}];
scope.areas=['BA/sao-gabriel'];
cities.push({vertical:'professionals',state_code:'BA',city_name:'São Gabriel',city_key:'sao-gabriel',enabled:false});
await ctx.adminDiscoveryLoad();
assert.match(ctx.adminDiscoveryView(),/Somente Moto e Carro/);
ctx.adminDiscoveryPrefillCity(2);
assert.equal(inputs['admin-discovery-city-kind'].value,'mobility');
await ctx.adminDiscoveryDecision(validId,'published');
assert.equal(requested.filter(([n,a])=>n==='mobility_city_admin_v1'&&a.p_action==='approve').length,1);
