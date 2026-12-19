import assert from 'node:assert/strict';
import {createStudioPremiumAdminHandler} from '../supabase/functions/_shared/studio-premium-admin-api-candidate-v1.mjs';
import {createStudioPremiumCheckoutHandler} from '../supabase/functions/_shared/studio-premium-checkout-api-candidate-v1.mjs';
import {createStudioExtraHandler,studioExtraRpcError} from '../supabase/functions/_shared/studio-extra-api-candidate-v1.mjs';
import {DomainError} from '../supabase/functions/_shared/domain.js';
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002',id='10000000-0000-4000-8000-000000000003',key='10000000-0000-4000-8000-000000000004';
const doc={version:1,theme:'forest',title:'Privado',subtitle:'',blocks:[]};
let calls=[],error=null,quotaError=false,rows=[{id,revision:1,title:doc.title,updatedAt:'2026-11-29T18:00:00Z',owner_id:a,secret:'fixture-secret'}],badResponse=null;
const deps={
 authenticate:async token=>{calls.push(['auth',token]);return token==='a'||token==='b'?{id:token==='a'?a:b,is_anonymous:false,email_confirmed_at:'2026-11-29T00:00:00Z'}:token==='anon'?{id:a,is_anonymous:true,email_confirmed_at:'2026-11-29T00:00:00Z'}:token==='pending'?{id:a,is_anonymous:false,email_confirmed_at:null}:null;},
 quota:async owner=>{if(quotaError)throw new DomainError('RATE_LIMITED','secret',429);calls.push(['quota',owner]);},
 list:async owner=>owner===a?rows:[],
 read:async(owner,project)=>owner===a&&project===id?{id,revision:1,draft:doc,owner_id:a,secret:'fixture-secret'}:null,
 write:async args=>{calls.push(['write',args]);if(error)studioExtraRpcError(error);if(badResponse)return badResponse;return args.p_action==='delete'?null:{id:args.p_id,revision:args.p_action==='create'?1:args.p_expected+1,draft:args.p_document,secret:'fixture-secret'};}
};
// This contract also runs without a database. The real Edge gateway is
// covered in isolated-studio-extra-edge-candidate.mjs.
for(const [factory,origin] of [
 [createStudioExtraHandler,'https://tamao.com.br'],
 [createStudioPremiumAdminHandler,'https://admin.tamao.com.br'],
 [createStudioPremiumCheckoutHandler,'https://tamao.com.br']
]){
 let external=0;
 const unexpected=async()=>{external++;throw Error('unexpected');};
 const closed=factory({enabled:false,readEnabled:false,authenticate:unexpected,quota:unexpected});
 for(const [authorization,expected] of [[null,401],['Basic invalid',401],['Bearer '+('a'.repeat(8193)),401],['Bearer local-gate-fixture',503]]){
  const req=new Request('https://local.example.test/',{method:'POST',headers:{
   Origin:origin,...(authorization?{Authorization:authorization}:{})},body:'{}'});
  const response=await closed(req);
  assert.equal(response.status,expected);
  assert.equal(response.headers.get('access-control-allow-origin'),origin);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(await response.json(),{error:expected===401?'LOGIN_REQUIRED':'UNAVAILABLE'});
  assert.equal(req.bodyUsed,false);
 }
 assert.equal(external,0);
}
console.log('STUDIO_PRIVATE_ROUTING_OK: no auth, quota or body reads while disabled. Missing or malformed sessions return 401.');
const handler=createStudioExtraHandler({...deps,enabled:true}),disabled=createStudioExtraHandler(deps);
async function post(body,{token='a',origin='https://tamao.com.br',method='POST',h=handler}={}){
 const headers={'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;if(origin)headers.Origin=origin;
 const r=await h(new Request('https://tamao.com.br/api/studio-extra',{method,headers,...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})}));
 return {status:r.status,headers:r.headers,data:r.status===204?null:await r.json()};
}
assert.equal((await post({action:'list'},{h:disabled})).status,503);assert.equal(calls.length,0);
for(const token of ['','forged','anon','pending'])assert.equal((await post({action:'list'},{token})).status,401);
for(const origin of ['https://admin.tamao.com.br','https://parceiro.tamao.com.br','https://evil.example'])assert.equal((await post({action:'list'},{origin})).status,403);
assert.equal((await post({},{method:'GET'})).status,405);assert.equal((await post({},{method:'OPTIONS'})).status,204);
const mine=await post({action:'list'});assert.equal(mine.status,200);assert.equal(mine.headers.get('cache-control'),'private, no-store');assert.equal(mine.headers.get('x-robots-tag'),'noindex, nofollow');assert.deepEqual(Object.keys(mine.data.projects[0]).sort(),['id','revision','title','updatedAt'].sort());assert.equal(JSON.stringify(mine.data).includes('fixture-secret'),false);
assert.deepEqual((await post({action:'list'},{token:'b'})).data.projects,[]);
assert.equal((await post({action:'list',ownerId:b})).status,400);
const read={action:'read',projectId:id};assert.equal((await post(read,{token:'b'})).status,404);assert.deepEqual((await post(read)).data.project,{id,revision:1,draft:doc});
const create={action:'create',projectId:id,requestId:key,document:doc};
assert.equal((await post({...create,ownerId:b})).status,400);
assert.equal((await post({...create,document:{...doc,blocks:[{type:'link',label:'x',url:'javascript:alert(1)'}]}})).status,400);
assert.equal((await post(create)).status,200);assert.deepEqual(calls.at(-1),['write',{p_owner:a,p_id:id,p_action:'create',p_key:key,p_expected:null,p_document:doc}]);
const save={action:'save',projectId:id,requestId:key,expectedRevision:1,document:doc};
assert.equal((await post({...save,expectedRevision:0})).status,400);assert.equal((await post(save,{token:'b'})).status,200);assert.equal(calls.at(-1)[1].p_owner,b);
for(const [message,status] of [['STUDIO_EXTRA_ACCESS_REQUIRED',403],['STUDIO_EXTRA_NOT_FOUND',404],['STUDIO_EXTRA_REVISION_CONFLICT',409],['STUDIO_EXTRA_CAPACITY',409],['STUDIO_EXTRA_REPLAY_CONFLICT',409],['private fixture error',503]]){
 error={code:'P0001',message};const r=await post(save);assert.equal(r.status,status);assert.equal(JSON.stringify(r.data).includes('private fixture'),false);
}
error={code:'23505',message:'private unique constraint'};assert.equal((await post(create)).status,409);error=null;
badResponse={id:b,revision:2,draft:doc};assert.equal((await post(save)).status,503);
badResponse={id,revision:99,draft:doc};assert.equal((await post(save)).status,503);badResponse=null;
const del={action:'delete',projectId:id,requestId:key,expectedRevision:2,confirmDelete:true};assert.equal((await post({...del,confirmDelete:false})).status,400);assert.equal((await post(del)).data.project,null);
assert.deepEqual(calls.at(-1),['write',{p_owner:a,p_id:id,p_action:'delete',p_key:key,p_expected:2,p_document:null}]);
for(const action of ['publish','payment','checkout','grant','refund','public','exportPublic'])assert.equal((await post({action})).status,400);
rows=[...rows,...rows];assert.equal((await post({action:'list'})).status,503);
quotaError=true;assert.equal((await post(save)).status,429);quotaError=false;
assert.equal((await post('{"action":"list","extra":"'+'x'.repeat(51000)+'"}')).status,413);
assert.equal((await post('{bad')).status,400);
console.log('STUDIO_EXTRA_API_CANDIDATE_OK: closed gate, verified owner adapter, bounded DTO, strict document and revision, quota, private read/delete, no public or financial actions');


 // Exercise the future customer reader against the actual candidate HTTP
 // handler. No browser build hook or commercial gate is enabled here.
 const {createStudioExtraReadController}=await import('../scripts/studio-extra-read-controller-v1.mjs');
 rows=[{id,revision:1,title:doc.title,updatedAt:'2026-11-29T18:00:00Z'}];
 let account={id:a,verified:true,sessionKey:'local-login-1'},hold=null,bad=false;
 const requests=[];
 const reader=createStudioExtraReadController({currentAccount:()=>account,invoke:async(body,options)=>{
  assert.equal(options.sessionGuard(),true);requests.push(body);
  const deferred=hold;
  const result=await post(body,{token:account.id===a?'a':'b'});
  if(deferred)await deferred;
  if(result.status!==200)throw Object.assign(Error('HTTP'),{status:result.status});
  return bad?{...result.data,ownerId:a}:result.data;
 }});
 assert.equal(await reader.read(id),false);
 assert.equal(await reader.list(),true);
 assert.equal(reader.getState().projects.length,1);
 assert.equal(await reader.read(id),true);
 assert.deepEqual(reader.getState().selected.draft,doc);
 const copy=reader.getState();copy.selected.draft.title='changed';
 assert.equal(reader.getState().selected.draft.title,doc.title);
 bad=true;assert.equal(await reader.list(),false);assert.equal(reader.getState().listed,false);assert.deepEqual(reader.getState().projects,[]);
 bad=false;assert.equal(await reader.list(),true);
 let release;hold=new Promise(resolve=>{release=resolve;});
 const old=reader.read(id);
 account={id:a,verified:true,sessionKey:'local-login-2'};
 assert.equal(reader.getState().selected,null);assert.deepEqual(reader.getState().projects,[]);
 hold=null;assert.equal(await reader.list(),true);
 release();assert.equal(await old,false);assert.equal(reader.getState().selected,null);
 account={id:b,verified:true,sessionKey:'local-login-3'};
 assert.equal(reader.getState().listed,false);
 assert.equal(await reader.list(),true);assert.deepEqual(reader.getState().projects,[]);
 assert.equal(await reader.read(id),false);
 reader.dispose();assert.equal(await reader.list(),false);assert.deepEqual(reader.getState().projects,[]);
 assert.ok(requests.every(r=>['list','read'].includes(r.action)&&!Object.hasOwn(r,'ownerId')));
 console.log('STUDIO_EXTRA_READ_CONTROLLER_OK: authenticated DTO, read-only transport, stale login isolation and defensive copies');
