import assert from 'node:assert/strict';
import {createStudioPublicationHandler,studioPublicationRpcError} from '../scripts/studio-publication-api-v1.mjs';
const a='10000000-0000-4000-8000-000000000001',m='10000000-0000-4000-8000-000000000002',id='10000000-0000-4000-8000-000000000003',key='10000000-0000-4000-8000-000000000004';
const slug='minha-criacao',document={version:1,theme:'forest',title:'Página',subtitle:'',blocks:[]};
let calls=[],quotaDenied=false,view={source:'studio_public_v1',slug,revision:1,document,indexable:false};
const actor=(id)=>({id,is_anonymous:false,email_confirmed_at:'2026-11-29T00:00:00Z'});
const row=(status='private',revision=1,snapshotRevision=null)=>({documentId:id,slug,revision,status,snapshotRevision});
const handler=createStudioPublicationHandler({
 authenticate:async t=>t==='owner'?actor(a):t==='admin'?actor(m):t==='anonymous'?{...actor(a),is_anonymous:true}:null,
 quota:async who=>{calls.push(['quota',who]);if(quotaDenied)throw Error('PRIVATE');},
 validPublicKey:k=>k==='publishable',
 publicQuota:async()=>{calls.push(['publicQuota']);if(quotaDenied)throw Error('PRIVATE');},
 reportQuota:async()=>{calls.push(['reportQuota']);},
 report:async(slug,revision,reason)=>{calls.push(['report',slug,revision,reason]);return {source:'studio_report_v1',accepted:true};},
 readReports:async who=>{if(who!==m)studioPublicationRpcError({code:'42501',message:'ADMIN_ACCESS_DENIED'});return [{documentId:id,slug,revision:3,snapshotRevision:1,document,submittedAt:'2026-11-29T00:00:00Z',reasons:['privacy']}];},
 readOwner:async who=>{calls.push(['mine',who]);return row();},
 readPublic:async s=>{calls.push(['view',s]);return view;},
 readQueue:async who=>{calls.push(['queue',who]);if(who!==m)studioPublicationRpcError({code:'42501',message:'ADMIN_ACCESS_DENIED'});return [{documentId:id,slug,revision:2,snapshotRevision:1,document,submittedAt:'2026-11-29T00:00:00Z'}];},
 change:async x=>{calls.push(['change',x]);if(['approve','reject','block','dismiss_reports'].includes(x.p_action)&&x.p_actor!==m)studioPublicationRpcError({code:'42501',message:'ADMIN_ACCESS_DENIED'});return row(x.p_action==='submit'?'pending':['approve','dismiss_reports'].includes(x.p_action)?'approved':x.p_action==='reject'?'rejected':x.p_action==='block'?'blocked':'withdrawn',x.p_expected+1,x.p_action==='submit'?x.p_expected:['approve','dismiss_reports'].includes(x.p_action)?x.p_snapshot_revision:null);}
});
async function post(body,{token='owner',origin='https://tamao.com.br',key='publishable'}={}){
 const headers={'Content-Type':'application/json',apikey:key};if(origin)headers.Origin=origin;if(token)headers.Authorization='Bearer '+token;
 const res=await handler(new Request('https://example.org',{method:'POST',headers,body:JSON.stringify(body)}));
 assert.match(res.headers.get('cache-control'),/no-store/);return {status:res.status,data:await res.json()};
}
assert.equal((await post({action:'mine'})).data.publication.status,'private');
assert.deepEqual(calls.slice(-2),[['quota',a],['mine',a]]);
assert.equal((await post({action:'mine',owner_id:m})).status,400);
assert.equal((await post({action:'mine'},{token:'anonymous'})).status,401);
assert.equal((await post({action:'mine'},{token:'forged'})).status,401);
assert.equal((await post({action:'mine'},{origin:'https://evil.example'})).status,403);
const submit={action:'submit',documentId:id,requestId:key,expectedRevision:1,confirmPublic:true};
assert.equal((await post({...submit,confirmPublic:false})).status,400);
assert.equal((await post({...submit,document})).status,400);
assert.equal((await post(submit)).data.publication.status,'pending');
assert.equal(calls.at(-1)[1].p_actor,a);
assert.equal((await post({action:'queue'})).status,403);
assert.equal((await post({action:'queue'},{origin:'https://admin.tamao.com.br'})).status,403);
assert.equal((await post({action:'queue'},{token:'admin',origin:'https://admin.tamao.com.br'})).data.items.length,1);
const approve={action:'approve',documentId:id,requestId:key,expectedRevision:2,snapshotRevision:1};
assert.equal((await post(approve,{token:'admin',origin:'https://admin.tamao.com.br'})).data.publication.status,'approved');
assert.equal((await post(approve,{token:'admin',origin:''})).status,403);
const publicOptions={token:'',origin:''};
assert.equal((await post({action:'view',slug},publicOptions)).data.document.title,'Página');
assert.deepEqual(calls.slice(-2),[['publicQuota'],['view',slug]]);
// Simulate gateway-synthesized Authorization and prove no private action can use it.
const gatewayOptions={...publicOptions,token:'publishable'};
assert.equal((await post({action:'view',slug},gatewayOptions)).data.document.title,'Página');
assert.deepEqual(calls.slice(-2),[['publicQuota'],['view',slug]]);
assert.equal((await post({action:'mine'},gatewayOptions)).status,400);
assert.equal((await post(submit,gatewayOptions)).status,400);
assert.equal((await post(approve,{...gatewayOptions,origin:'https://admin.tamao.com.br'})).status,400);
assert.equal((await post({action:'view',slug},{...gatewayOptions,key:'bad'})).status,401);
assert.equal((await post({action:'view',slug},{...publicOptions,token:'forged'})).status,401);
assert.equal((await post({action:'view',slug},{...publicOptions,key:'bad'})).status,401);
assert.equal((await post({action:'mine'},publicOptions)).status,400);
assert.equal((await post({action:'view',slug,owner_id:a},publicOptions)).status,400);
view={...view,owner_id:a};assert.equal((await post({action:'view',slug},publicOptions)).status,503);
view=null;assert.equal((await post({action:'view',slug},publicOptions)).status,404);
const reportBody={action:'report',slug,snapshotRevision:1,reason:'privacy'};
assert.deepEqual((await post(reportBody,publicOptions)).data,{source:'studio_report_v1',accepted:true});
assert.deepEqual(calls.slice(-3),[['publicQuota'],['reportQuota'],['report',slug,1,'privacy']]);
assert.equal((await post({...reportBody,reason:'arbitrary text'},publicOptions)).status,400);
assert.equal((await post({...reportBody,email:'private@example.com'},publicOptions)).status,400);
assert.equal((await post({...reportBody,snapshotRevision:0},publicOptions)).status,400);
assert.equal((await post({action:'reports'},publicOptions)).status,400);
assert.equal((await post({action:'reports'},{origin:'https://admin.tamao.com.br'})).status,403);
assert.equal((await post({action:'reports'},{token:'admin',origin:'https://admin.tamao.com.br'})).data.items[0].reasons[0],'privacy');
const dismiss={action:'dismiss_reports',documentId:id,requestId:key,expectedRevision:3,snapshotRevision:1};
assert.equal((await post(dismiss,{origin:'https://admin.tamao.com.br'})).status,403);
assert.equal((await post(dismiss,{token:'admin',origin:'https://admin.tamao.com.br'})).data.publication.status,'approved');
quotaDenied=true;assert.equal((await post({action:'view',slug},publicOptions)).status,503);
assert.equal((await post({action:'mine'})).status,503);
console.log('STUDIO_PUBLICATION_API_OK: owner/auth scope, administrative origin and RPC authority, exact bodies, consent, projection, public quota and failure closed');
