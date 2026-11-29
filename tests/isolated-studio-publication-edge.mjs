import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
assert.equal(process.env.CI,'true');
assert.equal(process.env.TAMAO_DISPOSABLE_STUDIO_EDGE,'1');
assert.equal(process.env.SUPABASE_ACCESS_TOKEN||'','');
assert.equal(process.env.SUPABASE_DB_PASSWORD||'','');
const vars=Object.fromEntries(execFileSync('supabase',['status','-o','env'],{encoding:'utf8',timeout:30000}).split('\n').map(l=>{const m=l.match(/^([A-Z_]+)=(.*)$/);return m?[m[1],m[2].replace(/^["']|["']$/g,'')]:null;}).filter(Boolean));
const base=(vars.API_URL||vars.SUPABASE_URL||'').replace(/\/$/,'');
const anon=vars.ANON_KEY||vars.SUPABASE_ANON_KEY||'',service=vars.SERVICE_ROLE_KEY||vars.SUPABASE_SERVICE_ROLE_KEY||'';
assert.match(base,/^http:\/\/(?:127\.0\.0\.1|localhost):54321$/);assert.ok(anon.length>25&&service.length>25);
const sql=s=>execFileSync('psql',['--host=127.0.0.1','--port=54322','--username=postgres','--dbname=postgres','--no-psqlrc','--set=ON_ERROR_STOP=1','--tuples-only','--no-align','--quiet','--command='+s],{encoding:'utf8',env:{...process.env,PGPASSWORD:'postgres'},timeout:45000}).trim();
const ids=[];
async function post(path,body,{token,key=anon,origin='https://tamao.com.br'}={}){
 const headers={apikey:key,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;if(origin)headers.Origin=origin;
 const res=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 return {status:res.status,data:await res.json().catch(()=>null),cache:res.headers.get('cache-control')};
}
async function actor(){
 const email='studio-publication-ci-'+randomUUID()+'@example.org',password='Local!'+randomUUID();
 const created=await post('/auth/v1/admin/users',{email,password,email_confirm:true},{key:service,token:service});
 assert.ok([200,201].includes(created.status));ids.push(created.data.id);
 const login=await post('/auth/v1/token?grant_type=password',{email,password});assert.equal(login.status,200);
 return {id:created.data.id,token:login.data.access_token};
}
const privateApi=(actor,body)=>post('/functions/v1/studio-private',body,{token:actor.token});
const publication=(actor,body,origin='https://tamao.com.br')=>post('/functions/v1/studio-publication',body,{token:actor?.token,origin});
const slug='studio-hosted-ci-'+randomUUID().slice(0,8),document={version:1,theme:'forest',title:'Publicação CI',subtitle:'',blocks:[]};
try{
 const a=await actor(),b=await actor(),m=await actor();
 sql("insert into public.platform_admins(user_id,active,admin_role) values('"+m.id+"'::uuid,true,'superadmin')");
 const created=await privateApi(a,{action:'create',requestId:randomUUID(),slug,document});assert.equal(created.status,200,JSON.stringify(created.data));
 const id=created.data.page.id;
 const view=()=>publication(null,{action:'view',slug},'');
 const mine=()=>publication(a,{action:'mine'});
 const admin=(who,body)=>publication(who,body,'https://admin.tamao.com.br');
 assert.equal((await view()).status,404);assert.equal((await mine()).data.publication.status,'private');
 assert.equal((await publication(b,{action:'mine'})).data.publication,null);
 const submit={action:'submit',documentId:id,requestId:randomUUID(),expectedRevision:1,confirmPublic:true};
 assert.equal((await publication(b,submit)).status,404);
 assert.equal((await publication(a,{...submit,confirmPublic:false})).status,400);
 const pending=await publication(a,submit);assert.equal(pending.status,200,JSON.stringify(pending.data));assert.equal(pending.data.publication.status,'pending');
 assert.deepEqual(await publication(a,submit),pending);
 assert.equal((await view()).status,404);
 assert.equal((await admin(b,{action:'queue'})).status,403);
 const queue=await admin(m,{action:'queue'});assert.equal(queue.status,200,JSON.stringify(queue.data));assert.ok(queue.data.items.some(x=>x.documentId===id&&x.snapshotRevision===1));
 const approve={action:'approve',documentId:id,requestId:randomUUID(),expectedRevision:2,snapshotRevision:1};
 assert.equal((await admin(b,approve)).status,403);
 assert.equal((await admin(m,{...approve,snapshotRevision:2})).status,409);
 const approved=await admin(m,approve);assert.equal(approved.status,200,JSON.stringify(approved.data));
 const visible=await view();assert.equal(visible.status,200,JSON.stringify(visible.data));assert.deepEqual(visible.data.document,document);assert.equal(visible.cache,'private, no-store');
 assert.deepEqual(Object.keys(visible.data).sort(),['source','slug','revision','document','indexable'].sort());
 const saved=await privateApi(a,{action:'save',requestId:randomUUID(),documentId:id,expectedRevision:3,document:{...document,title:'Privado CI'}});assert.equal(saved.status,200,JSON.stringify(saved.data));
 assert.equal((await view()).data.document.title,document.title);
 const withdraw=await publication(a,{action:'withdraw',documentId:id,requestId:randomUUID(),expectedRevision:4});
 assert.equal(withdraw.status,200,JSON.stringify(withdraw.data));assert.equal((await view()).status,404);
 const removed=await privateApi(a,{action:'delete',requestId:randomUUID(),documentId:id,expectedRevision:5,confirmDelete:true});assert.equal(removed.status,200,JSON.stringify(removed.data));
 const collision=await privateApi(b,{action:'create',requestId:randomUUID(),slug,document});
 assert.equal(collision.status,409,JSON.stringify(collision.data));assert.equal(collision.data.error,'SLUG_UNAVAILABLE');assert.equal((await view()).status,404);
 const denied=await post('/rest/v1/rpc/studio_publication_view_v1',{p_slug:slug},{token:b.token});assert.ok([401,403,404].includes(denied.status));
 console.log('STUDIO_PUBLICATION_EDGE_OK: actual Auth, gateway, owner scope, superadmin, queue, snapshot, withdrawal, public quota, direct RPC denied');
}finally{for(const id of ids)sql("delete from auth.users where id='"+id+"'::uuid");}
