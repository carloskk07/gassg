import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {createStudioPrivateHandler,studioRpcError} from '../scripts/studio-private-api-v1.mjs';
import {DomainError} from '../supabase/functions/_shared/domain.js';
// Actual local Auth and PostgREST RPC, candidate HTTP handler in Node, no Edge deploy.
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_STUDIO_CANDIDATE,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
const vars=Object.fromEntries(execFileSync('supabase',['status','-o','env'],{encoding:'utf8',timeout:30000}).split('\n').map(l=>{const m=l.match(/^([A-Z_]+)=(.*)$/);return m?[m[1],m[2].replace(/^["']|["']$/g,'')]:null}).filter(Boolean));
const base=(vars.API_URL||vars.SUPABASE_URL||'').replace(/\/$/,'');
const anon=vars.ANON_KEY||vars.SUPABASE_ANON_KEY||'',service=vars.SERVICE_ROLE_KEY||vars.SUPABASE_SERVICE_ROLE_KEY||'';
assert.match(base,/^http:\/\/(?:127\.0\.0\.1|localhost):54321$/);assert.ok(anon.length>25&&service.length>25);
const psql=args=>execFileSync('psql',['--host=127.0.0.1','--port=54322','--username=postgres','--dbname=postgres','--no-psqlrc','--set=ON_ERROR_STOP=1','--tuples-only','--no-align','--quiet',...args],{encoding:'utf8',env:{...process.env,PGPASSWORD:'postgres'},timeout:45000}).trim();
const sql=s=>psql(['--command='+s]);
const q=s=>"'"+String(s).replaceAll("'","''")+"'";
const identities=[];
async function http(path,{key=anon,token,body,method='POST'}={}){
 const headers={apikey:key,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const res=await fetch(base+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(30000)});
 return {status:res.status,data:await res.json().catch(()=>null)};
}
async function rpc(name,args){const r=await http('/rest/v1/rpc/'+name,{key:service,token:service,body:args});if(r.status!==200)studioRpcError(r.data);return r.data;}
async function actor(){
 const email='studio-private-ci-'+randomUUID()+'@example.org',password='Local!'+randomUUID();
 const created=await http('/auth/v1/admin/users',{key:service,token:service,body:{email,password,email_confirm:true}});
 assert.ok([200,201].includes(created.status),'create disposable identity');identities.push(created.data.id);
 const login=await http('/auth/v1/token?grant_type=password',{body:{email,password}});assert.equal(login.status,200);
 return {id:created.data.id,token:login.data.access_token,session:login.data};
}
const doc={version:1,theme:'forest',title:'Criação privada CI',subtitle:'',blocks:[]};
try{
 assert.equal(sql("select to_regclass('public.studio_personal_drafts_v1') is not null"),'t');
 assert.equal(sql('select count(*) from public.studio_personal_drafts_v1'),'0');
 const a=await actor(),b=await actor();
 let cacheReady=false;
 for(let i=0;i<20;i++){
  const r=await http('/rest/v1/rpc/studio_draft_owner_v1',{key:service,token:service,body:{p_owner:a.id}});
  if(r.status===200){cacheReady=true;break;}await new Promise(ok=>setTimeout(ok,300));
 }
 assert.ok(cacheReady,'PostgREST candidate schema unavailable');
 const handler=createStudioPrivateHandler({
  authenticate:async token=>{const r=await http('/auth/v1/user',{method:'GET',token});return r.status===200?r.data:null;},
  quota:async owner=>{const r=await rpc('consume_api_quota',{p_user_id:owner,p_action_name:'studio-private-candidate-ci',p_limit:60,p_window_seconds:60});if(r?.allowed!==true)throw new DomainError('RATE_LIMITED','quota',429);},
  read:owner=>rpc('studio_draft_owner_v1',{p_owner:owner}),
  write:args=>rpc(args.p_action==='create'?'studio_draft_write_v1':'studio_draft_change_v1',args)
 });
 async function post(actor,body){const headers={'Content-Type':'application/json',Origin:'https://tamao.com.br'};if(actor)headers.Authorization='Bearer '+actor.token;const res=await handler(new Request('https://tamao.com.br/api/studio',{method:'POST',headers,body:JSON.stringify(body)}));return {status:res.status,data:await res.json()};}
 assert.equal((await post(null,{action:'mine'})).status,401);
 assert.equal((await post({token:'invalid-token'},{action:'mine'})).status,401);
 assert.equal((await post(a,{action:'mine'})).data.page,null);
 const create={action:'create',requestId:randomUUID(),slug:'studio-ci-'+randomUUID().slice(0,12),document:doc};
 const first=await post(a,create);assert.equal(first.status,200,JSON.stringify(first.data));assert.equal(first.data.page.revision,1);
 assert.deepEqual(await post(a,create),first,'lost ACK replay');
 assert.equal((await post(b,{action:'mine'})).data.page,null);
 assert.equal((await post(b,{action:'mine',owner_id:a.id})).status,400);
 assert.equal((await post(b,{...create,requestId:randomUUID()})).status,409);
 assert.equal((await post(a,{action:'publish',confirmPublic:true})).status,400);
 const race=await Promise.all(['A','B'].map(title=>post(a,{action:'save',requestId:randomUUID(),documentId:first.data.page.id,expectedRevision:1,document:{...doc,title}})));
 assert.deepEqual(race.map(x=>x.status).sort((x,y)=>x-y),[200,409]);
 const saved=await post(a,{action:'mine'});assert.equal(saved.data.page.revision,2);assert.equal(saved.data.page.isPublished,false);
 assert.equal(Object.hasOwn(saved.data.page,'owner_id'),false);
 const unauthorized=await http('/rest/v1/rpc/studio_draft_owner_v1',{token:b.token,body:{p_owner:a.id}});
 assert.ok([401,403,404].includes(unauthorized.status),'browser RPC grant unexpectedly available');
 assert.equal(sql("select count(*) from public.studio_personal_drafts_v1 where published_document is not null"),'0');
 // Same actors and canonical SQL candidate; this time traverse the real Edge gateway.
 if(process.env.TAMAO_DISPOSABLE_STUDIO_EDGE==='1'){
  async function edge(actor,body,origin='https://tamao.com.br'){
   const headers={apikey:anon,'Content-Type':'application/json',Origin:origin};
   if(actor)headers.Authorization='Bearer '+actor.token;
   const res=await fetch(base+'/functions/v1/studio-private',{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
   return {status:res.status,data:await res.json().catch(()=>null),cache:res.headers.get('cache-control')};
  }
  assert.equal((await edge(null,{action:'mine'})).status,401);
  assert.equal((await edge({token:'invalid-token'},{action:'mine'})).status,401);
  assert.equal((await edge(a,{action:'mine'},'https://evil.example')).status,403);
  const loaded=await edge(a,{action:'mine'});
  assert.equal(loaded.status,200,JSON.stringify(loaded.data));
  assert.equal(loaded.cache,'private, no-store');
  assert.equal(loaded.data.page.revision,2);
  assert.equal((await edge(b,{action:'mine'})).data.page,null);
  assert.equal((await edge(b,{action:'mine',owner_id:a.id})).status,400);
  const change={action:'save',requestId:randomUUID(),documentId:first.data.page.id,expectedRevision:2,document:{...doc,title:'Edge CI'}};
  const written=await edge(a,change);assert.equal(written.status,200,JSON.stringify(written.data));assert.equal(written.data.page.revision,3);
  assert.deepEqual(await edge(a,change),written);
  assert.equal((await edge(a,{...change,requestId:randomUUID()})).status,409);
  assert.equal((await edge(a,{action:'publish',confirmPublic:true})).status,400);
  assert.equal((await edge(a,{action:'view',slug:create.slug})).status,400);
  assert.equal((await edge(b,{action:'save',requestId:randomUUID(),documentId:first.data.page.id,expectedRevision:3,document:doc})).status,404);
  assert.equal(sql("select count(*) from public.studio_personal_drafts_v1 where published_document is not null"),'0');
  console.log('STUDIO_PRIVATE_EDGE_OK: real gateway, verified Auth, saved draft, replay, revision conflict, owner isolation, no public routes');
  // Keep the browser's expanded journey under its own real per-account
  // quota, rather than resetting counters or relaxing the production limit.
  const browserOwner=await actor();
  const browserDraft=await edge(browserOwner,{...create,requestId:randomUUID(),
   slug:'studio-browser-ci-'+randomUUID().slice(0,12),document:{...doc,title:'Edge CI'}});
  assert.equal(browserDraft.status,200,JSON.stringify(browserDraft.data));
  const {testStudioBrowser}=await import('./isolated-studio-browser-candidate.mjs');
  await testStudioBrowser({base,anon,a:browserOwner,b,sql,q});
  // Explicitly demonstrate that the exercised browser account still has a
  // real request ceiling. The API account below must remain independent.
  let quotaReached=false;
  for(let i=0;i<31;i++){
   const limited=await edge(browserOwner,{action:'mine'});
   if(limited.status===429){quotaReached=true;break;}
   assert.equal(limited.status,200);
  }
  assert.equal(quotaReached,true,'real Studio per-account quota must reject excess requests');
  const current=await edge(a,{action:'mine'});
  const del={action:'delete',requestId:randomUUID(),documentId:current.data.page.id,expectedRevision:current.data.page.revision,confirmDelete:true};
  assert.equal((await edge(a,{...del,confirmDelete:false})).status,400);
  assert.equal((await edge(b,{...del,requestId:randomUUID()})).status,200);
  assert.notEqual((await edge(a,{action:'mine'})).data.page,null);
  assert.deepEqual((await edge(a,del)).data.page,null);
  assert.deepEqual((await edge(a,del)).data.page,null);
  const replacement=await edge(a,{...create,requestId:randomUUID()});
  assert.equal(replacement.status,200);
  assert.notEqual(replacement.data.page.id,first.data.page.id);
  assert.equal((await edge(a,{...del,expectedRevision:1})).status,409);
  assert.equal((await edge(a,{...change,expectedRevision:1,requestId:randomUUID()})).status,409);
  assert.equal((await edge(a,{action:'mine'})).data.page.id,replacement.data.page.id);
  console.log('STUDIO_PRIVATE_DELETE_OK: explicit confirmation, owner isolation, replay, stale document rejection');
 }

 console.log('STUDIO_PRIVATE_AUTH_RPC_OK: actual disposable Auth, PostgREST, quota, concurrent revision, lost ACK, owner isolation, no published content');
}finally{
 for(const id of identities)sql('delete from auth.users where id='+q(id)+'::uuid');
}
