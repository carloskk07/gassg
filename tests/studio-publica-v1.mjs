import assert from 'node:assert/strict';
import {PUBLICA_TOOLS,PUBLICA_MAX_BYTES,publicationDocument,publicationJpeg,renderPublica,publicationSizingDraft,publicationStorageBytes} from '../scripts/studio-publica-document-v1.mjs';
import {PUBLICA_PLANS,publicaSlug,publicaAddress,submitPublica,reviewPublica,setPublicaVisibility,deliverPublicaTerm,projectPublica,hostedPublica} from '../scripts/studio-publica-hosting-v1.mjs';
const jpeg='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAcFBQYFBAcGBgYIBwcICxILCwoKCxYPEA0SGhYbGhkWGRgcICgiHB4mHhgZIzAkJiorLS4tGyIyNTEsNSgsLSz/2wBDAQcICAsJCxULCxUsHRkdLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCz/wAARCAADAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCYAHqc/9k=';
const basic={version:1,theme:'midnight',title:'Minha página',subtitle:'Título',blocks:[{type:'text',heading:'Sobre',body:'<script>alert(1)</script>'},{type:'link',label:'Site',url:'https://tamao.com.br/'}]};
const make=slug=>{
 const event=slug==='criar-pagina-evento',priced=['criar-cardapio','criar-vitrine','criar-catalogo'].includes(slug),photo=priced||['criar-portfolio','criar-pagina-comercial'].includes(slug);
 return {kind:'tamao.studio.photos',version:1,slug,page:{title:'Minha página <script>',intro:'Bem-vindo & conheça',theme:'wine',layout:'list',contact:'https://wa.me/555500001111',...(event?{date:'2028-02-29',place:'Centro'}:{})},
 items:Array.from({length:12},(_,i)=>({name:'Item '+(i+1),body:'Texto com <img onerror=x> & descrição',picture:photo?jpeg:'',...(priced?{cat:i<6?'A':'B',price:'2.349,90'}:event?{hour:'18:35'}:{link:'https://tamao.com.br/'} )}))};
};
assert.equal(PUBLICA_TOOLS.length,9);
assert.equal(publicationDocument(basic).content.theme,'midnight');
assert.match(renderPublica(basic),/&lt;script&gt;/);
assert.doesNotMatch(renderPublica(basic),/<script>/);
for(const slug of PUBLICA_TOOLS.slice(1)){
 const source=make(slug),d=publicationDocument(source),html=renderPublica(d,{hosted:true});
 assert.deepEqual(publicationDocument(d),d);
 assert.equal(d.content.items.length,12);
 assert.equal((html.match(/<article>/g)||[]).length,12,slug);
 assert.equal((html.match(/<img alt=/g)||[]).length,source.items[0].picture?12:0);
 assert.match(html,/Item 12/);assert.match(html,/studio-page-list/);assert.match(html,/Criado com TAMÃO Studio/);
 assert.match(html,/wa\.me/);assert.doesNotMatch(html,/<script>|<img onerror/);assert.match(html,/&lt;script&gt;/);
 if(source.items[0].price)assert.match(html,/2\.349,90/);
 if(source.items[0].hour){assert.match(html,/29\/02\/2028/);assert.match(html,/18:35/);}
}
const candidate=make('criar-cardapio');
for(const alter of [
 d=>{d.items.push(d.items[0]);},d=>{d.page.title='';},d=>{d.page.contact='javascript:alert(1)';},d=>{d.page.contact='https://127.0.0.1';},d=>{d.page.theme='bad';},
 d=>{d.items[0].picture='data:image/svg+xml;base64,'+btoa('<svg/>');},d=>{d.items[0].price='-1';},d=>{d.page.ownerId='spoof';},d=>{d.items[0].name='\u202Eabc';},d=>{d.items[0].html='<script/>';},
 d=>{d.items[0].picture='a'.repeat(PUBLICA_MAX_BYTES+1);}
]){const d=structuredClone(candidate);alter(d);assert.throws(()=>publicationDocument(d));assert.throws(()=>publicationSizingDraft(d));}
const sample={title:'São Gabriel, RS: almoço',pictures:['X:Y',{},[]]};
assert.equal(publicationStorageBytes(sample),Buffer.byteLength('{"title": "São Gabriel, RS: almoço", "pictures": ["X:Y", {}, []]}'));
assert.deepEqual(publicationSizingDraft(candidate),publicationDocument(candidate));
assert.equal(publicationJpeg(jpeg),jpeg);
const bytes=atob(jpeg.split(',')[1]),encoded=b=>'data:image/jpeg;base64,'+btoa(b);
const comment='\xff\xfe\x00\x06GPS!';
assert.equal(publicationJpeg(encoded(bytes.slice(0,2)+comment+bytes.slice(2))),jpeg,'metadata removed');
for(const b of [bytes.slice(0,-2),bytes+'x',bytes.replace('\xff\xc0\x00\x11\x08\x00\x03','\xff\xc0\x00\x11\x08\x04\x00'),'\xff\xd8\xff\xd9'])assert.throws(()=>publicationJpeg(encoded(b)));

const DAY=86400000,now=Date.UTC(2027,0,1);
const owner='01e00000-0000-4000-8000-000000000001',admin='01e00000-0000-4000-8000-000000000002',id='01e00000-0000-4000-8000-000000000003';
let page={id,ownerId:owner,slug:'cardapio-local',revision:1,status:'active',approved:null,pending:null};
assert.deepEqual(PUBLICA_PLANS.map(p=>[p.days,p.cents]),[[30,290],[90,690],[365,2490]]);
assert.equal(publicaAddress(page.slug),'https://tamao.com.br/publica/cardapio-local/');
for(const slug of ['admin','tamao','foo--bar','foo/bar','a','Éclair','checkout'])assert.equal(publicaSlug(slug),false);
assert.throws(()=>submitPublica(page,{actor:admin,expectedRevision:1,document:candidate,confirmPublic:true}));
assert.throws(()=>submitPublica(page,{actor:owner,expectedRevision:1,document:candidate,confirmPublic:false}));
page=submitPublica(page,{actor:owner,expectedRevision:1,document:candidate,confirmPublic:true});
assert.equal(projectPublica(page,[],now),null);
assert.throws(()=>reviewPublica(page,{actor:owner,adminAuthorized:true,expectedRevision:2,snapshotRevision:2,decision:'approve',now}));
assert.throws(()=>reviewPublica(page,{actor:admin,adminAuthorized:false,expectedRevision:2,snapshotRevision:2,decision:'approve',now}));
assert.throws(()=>reviewPublica(page,{actor:admin,adminAuthorized:true,expectedRevision:2,snapshotRevision:1,decision:'approve',now}));
page=reviewPublica(page,{actor:admin,adminAuthorized:true,expectedRevision:2,snapshotRevision:2,decision:'approve',now});
const bind=(n,plan,at)=>({orderId:'01e00000-0000-4000-8000-'+String(n).padStart(12,'0'),pageId:id,ownerId:owner,productKey:plan.key,cents:plan.cents,days:plan.days,approvedRevision:page.approved.revision,createdAt:at});
const receipt=(binding,at)=>({orderId:binding.orderId,ownerId:owner,productKey:binding.productKey,priceCents:binding.cents,durationDays:binding.days,providerPaymentId:binding.orderId.slice(-10),state:'confirmed',reversedCents:0,confirmedAt:at});
assert.equal(projectPublica(page,[],now),null,'no payment, no page');
let binding=bind(11,PUBLICA_PLANS[0],now),paid=receipt(binding,now);
for(const patch of [{state:'pending'},{state:'held'},{state:'revoked'},{reversedCents:1},{priceCents:289},{ownerId:admin},{productKey:'studio_extra_projects'}])
 assert.throws(()=>deliverPublicaTerm(page,binding,{...paid,...patch},[],now));
const first={binding,receipt:paid,term:deliverPublicaTerm(page,binding,paid,[],now)};
assert.equal(first.term.expiresAt-now,30*DAY);
assert.deepEqual(deliverPublicaTerm(page,binding,paid,[first],now+DAY),first.term);
assert.equal(projectPublica(page,[first],now).revision,2);
assert.equal(projectPublica(page,[first],now+30*DAY),null);
assert.equal(projectPublica(page,[{...first,receipt:{...paid,state:'held'}}],now),null);
assert.equal(projectPublica(page,[{...first,receipt:{...paid,reversedCents:100}}],now),null);
assert.equal(projectPublica({...page,id:admin},[first],now),null);
const another={...candidate,page:{...candidate.page,title:'Novo preço'}};
page=submitPublica(page,{actor:owner,expectedRevision:3,document:another,confirmPublic:true});
assert.equal(projectPublica(page,[first],now).document.content.page.title,candidate.page.title);
page=reviewPublica(page,{actor:admin,adminAuthorized:true,expectedRevision:4,snapshotRevision:4,decision:'reject',now:now+1000});
assert.equal(projectPublica(page,[first],now).revision,2);
page=submitPublica(page,{actor:owner,expectedRevision:5,document:another,confirmPublic:true});
page=reviewPublica(page,{actor:admin,adminAuthorized:true,expectedRevision:6,snapshotRevision:6,decision:'approve',now:now+2000});
assert.equal(projectPublica(page,[first],now+3000).document.content.page.title,'Novo preço');
binding=bind(12,PUBLICA_PLANS[1],now+10*DAY);paid=receipt(binding,now+10*DAY);
const renewal={binding,receipt:paid,term:deliverPublicaTerm(page,binding,paid,[first],now+10*DAY)};
assert.equal(renewal.term.startsAt,now+30*DAY);assert.equal(renewal.term.expiresAt,now+120*DAY);
assert.ok(projectPublica(page,[first,renewal],now+30*DAY));
assert.equal(projectPublica(page,[first,renewal],now+120*DAY),null);
binding=bind(13,PUBLICA_PLANS[2],now+122*DAY);paid=receipt(binding,now+122*DAY);
const annual={binding,receipt:paid,term:deliverPublicaTerm(page,binding,paid,[first,renewal],now+122*DAY)};
assert.equal(annual.term.startsAt,now+122*DAY);assert.equal(annual.term.expiresAt,now+487*DAY);
assert.equal(projectPublica(page,[annual],now+121*DAY),null);
const hidden=setPublicaVisibility(page,{actor:owner,expectedRevision:7,action:'withdraw'});
assert.equal(projectPublica(hidden,[first],now+3000),null);
assert.ok(projectPublica(setPublicaVisibility(hidden,{actor:owner,expectedRevision:8,action:'resume'}),[first],now+3000));
const blocked=setPublicaVisibility(page,{actor:admin,adminAuthorized:true,expectedRevision:7,action:'block'});
assert.equal(projectPublica(blocked,[first],now+3000),null);
assert.throws(()=>setPublicaVisibility(blocked,{actor:owner,expectedRevision:8,action:'resume'}));
const readApproved=async()=>projectPublica(page,[first],now+3000);
const request=(path='/publica/cardapio-local/',method='GET')=>new Request('https://tamao.com.br'+path,{method});
const res=await hostedPublica(request(),{readApproved});
assert.equal(res.status,200);assert.match(res.headers.get('cache-control'),/no-store/);assert.match(res.headers.get('content-security-policy'),/default-src 'none'/);assert.match(await res.text(),/Novo preço/);
assert.equal((await hostedPublica(request(undefined,'HEAD'),{readApproved})).body,null);
assert.equal((await hostedPublica(request(undefined,'POST'),{readApproved})).status,405);
assert.equal((await hostedPublica(request('/publica/admin/'),{readApproved})).status,404);
assert.equal((await hostedPublica(request(),{readApproved:async()=>null})).status,404);
assert.equal((await hostedPublica(request(),{readApproved:async()=>{throw Error('SECRET')}})).status,503);
assert.equal((await hostedPublica(request(),{readApproved:async()=>({...await readApproved(),ownerId:owner})})).status,503);
console.log('STUDIO_PUBLICA_OK: 9 tools, 12 items, JPEG data and metadata, 3 durations, approval, reversals, renewal, expiry, withdrawal and bounded public projection.');
