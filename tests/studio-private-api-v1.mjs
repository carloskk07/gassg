import assert from 'node:assert/strict';
import {createStudioPrivateHandler,studioRpcError} from '../scripts/studio-private-api-v1.mjs';
import {DomainError} from '../supabase/functions/_shared/domain.js';
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002',key='10000000-0000-4000-8000-000000000003';
const doc={version:1,theme:'forest',title:'Privado',subtitle:'',blocks:[]};
const row={id:key,slug:'minha-pagina',revision:1,draft:doc,isPublished:false,publishedRevision:null,owner_id:a,last_request:'sensitive'};
const calls=[];
let quotaError=false,writeError=null;
const handler=createStudioPrivateHandler({
 authenticate:async token=>token==='a'?{id:a,is_anonymous:false,email_confirmed_at:'2026-11-29T00:00:00Z'}:token==='b'?{id:b,is_anonymous:false,email_confirmed_at:'2026-11-29T00:00:00Z'}:token==='anonymous'?{id:a,is_anonymous:true,email_confirmed_at:'2026-11-29T00:00:00Z'}:token==='pending'?{id:a,is_anonymous:false,email_confirmed_at:null}:null,
 quota:async owner=>{if(quotaError)throw new DomainError('RATE_LIMITED','secret',429);calls.push(['quota',owner]);},
 read:async owner=>owner===a?row:null,
 write:async args=>{calls.push(['write',args]);if(writeError)studioRpcError(writeError);return args.p_action==='delete'?null:row;}
});
async function post(body,{token='a',origin='https://tamao.com.br',method='POST'}={}){
 const h={'Content-Type':'application/json'};if(token)h.Authorization='Bearer '+token;if(origin)h.Origin=origin;
 const req=new Request('https://tamao.com.br/api/studio',{method,headers:h,...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});
 const res=await handler(req);
 return {status:res.status,headers:res.headers,data:res.status===204?null:await res.json()};
}
for(const token of ['', 'forged','anonymous','pending'])assert.equal((await post({action:'mine'},{token})).status,401);
assert.equal((await post({action:'mine'},{origin:'https://evil.example'})).status,403);
assert.equal((await post({action:'mine'},{origin:'https://admin.tamao.com.br'})).status,403);
assert.equal((await post({}, {method:'GET'})).status,405);
assert.equal((await post({}, {method:'OPTIONS'})).status,204);
const mine=await post({action:'mine'});
assert.equal(mine.status,200);assert.equal(mine.headers.get('cache-control'),'private, no-store');assert.equal(mine.headers.get('x-robots-tag'),'noindex, nofollow');
assert.deepEqual(Object.keys(mine.data.page).sort(),['draft','id','isPublished','publishedRevision','revision','slug'].sort());
assert.equal((await post({action:'mine'},{token:'b'})).data.page,null);
assert.equal((await post({action:'mine',owner_id:b})).status,400);
assert.equal((await post({action:'publish',confirmPublic:true})).status,400);
assert.equal((await post({action:'view',slug:'minha-pagina'})).status,400);
const create={action:'create',requestId:key,slug:'minha-pagina',document:doc};
assert.equal((await post({...create,owner_id:b})).status,400);
assert.equal((await post({...create,slug:'admin'})).status,400);
assert.equal((await post({...create,document:{...doc,blocks:[{type:'link',label:'x',url:'javascript:alert(1)'}]}})).status,400);
assert.equal((await post(create)).status,200);
assert.deepEqual(calls.at(-1),['write',{p_owner:a,p_action:'create',p_key:key,p_expected:null,p_slug:'minha-pagina',p_document:doc,p_confirm:null}]);
const save={action:'save',requestId:key,documentId:key,expectedRevision:1,document:doc};
assert.equal((await post({...save,expectedRevision:0})).status,400);
assert.equal((await post(save,{token:'b'})).status,200);assert.equal(calls.at(-1)[1].p_owner,b);
for(const [error,status] of [[{code:'40001',message:'REVISION_CONFLICT'},409],[{code:'22023',message:'IDEMPOTENCY_CONFLICT'},409],[{code:'23505',message:'SLUG_UNAVAILABLE'},409],[{code:'P0002',message:'NOT_FOUND'},404],[{code:'XX000',message:'secret database message'},503]]){
 writeError=error;const res=await post(save);assert.equal(res.status,status);assert.ok(!JSON.stringify(res.data).includes('secret'));
}
writeError=null;
const del={action:'delete',requestId:key,documentId:key,expectedRevision:1,confirmDelete:true};
assert.equal((await post({...del,confirmDelete:false})).status,400);
assert.equal((await post({...del,owner_id:b})).status,400);
assert.equal((await post(del)).data.page,null);
assert.deepEqual(calls.at(-1),['write',{p_owner:a,p_action:'delete',p_key:key,p_expected:1,p_id:key,p_document:null}]);
quotaError=true;assert.equal((await post(save)).status,429);quotaError=false;
assert.equal((await post('{"action":"mine","extra":"'+ 'x'.repeat(51000)+'"}')).status,413);
assert.equal((await post('{bad')).status,400);
console.log('STUDIO_PRIVATE_API_OK: authenticated owner derivation, strict fields, private DTO, CORS, no-store, validation, quota, errors, publication disabled');
