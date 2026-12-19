import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../js/welcome-bonus.js',import.meta.url),'utf8');
new vm.Script(src);
let clock=100000, profileReadbacks=0,resolveA=null;
const A='11111111-1111-4111-8111-111111111111';
const B='22222222-2222-4222-8222-222222222222';
const user=id=>({id,email:'confirmed@example.invalid',email_confirmed_at:'2026-11-11T12:00:00Z'});
let claimResult={granted:false,reason:'ineligible'};
const client={rpc:async name=>{
 assert.equal(name,'claim_welcome_bonus_v1_815');
 if(ctx.liveRuntime.session.user.id===A)
  return new Promise(resolve=>resolveA=resolve);
 return {data:claimResult,error:null};
}};
const session=id=>({access_token:'token-'+id,user:user(id)});
const ctx=vm.createContext({
 document:{
  readyState:'loading',addEventListener:()=>{},
  querySelectorAll:()=>[],getElementById:()=>null
 },
 liveRuntime:{client,status:'ready',session:session(A)},
 liveSyncFinancialProfile:async()=>{profileReadbacks++},
 CHAMA_BACKEND:{url:'https://api.example.invalid',publishableKey:'anon-public'},
 fetch:async(_url,init)=>{
  assert.equal(init.method,'POST');
  return {ok:true,json:async()=>({active:true,remaining:100,awardCents:100})};
 },
 Date:class FakeDate extends Date{static now(){return clock}},
 String,Number,Intl,URL,Map,Set,Promise,console
});
vm.runInContext(src+'\nthis.api={claim:tamaoWelcomeClaimVerifiedUser,state:()=>tamaoWelcomeBonus};',ctx);
const {claim,state}=ctx.api;
vm.runInContext('tamaoWelcomeBonus.status={active:true,remaining:100,awardCents:100}',ctx);
const pending=claim();
assert.ok(resolveA,'first user request pending');
ctx.liveRuntime.session=session(B);
resolveA({data:{granted:true,alreadyGranted:false},error:null});
await pending;
assert.equal(state().lastUser,null,'old session must not contaminate new account');
assert.equal(profileReadbacks,0,'late old response cannot trigger new wallet readback');
clock+=61000;
await claim();
assert.equal(state().lastUser,null,'ineligible reply cannot mark account as awarded');
claimResult={granted:true,alreadyGranted:false};
clock+=61000;
await claim();
assert.equal(state().lastUser,B);
assert.equal(profileReadbacks,1);
await claim();
assert.equal(profileReadbacks,1,'granted account is not credited again');
console.log('V1.948 PASS: stale session ignored, ineligible claim retryable, successful award exact account only.');

// Drive the real campaign entry point without connecting to a backend.
function startup({observer=true,test=false}={}){
 let now=1_000_000,interval=null,onDOM,onViewport,banner={},observed=null;
 const events={},requests=[],awards=[],deferred=[];
 const card=()=>({hidden:true,querySelector:()=>null});
 const offer=card(),price=card();
 const app={querySelector:selector=>selector==='.tamao-coupon-banner'?banner:null};
 const listen=(event,fn)=>{events[event]=fn;};
 const document={
  readyState:'complete',visibilityState:'visible',addEventListener:listen,
  getElementById:id=>id==='app'?app:null,
  querySelectorAll:s=>banner?[s==='.tamao-welcome-offer'?offer:price]:[]
 };
 const box=vm.createContext({
  document,navigator:{onLine:true},__CHAMA_TEST__:test,addEventListener:listen,
  Date:class extends Date{static now(){return now}},
  setInterval(fn,ms){assert.equal(ms,2500);assert.equal(interval,null);interval=fn;return 1;},
  clearInterval(id){assert.equal(id,1);interval=null;},
  MutationObserver:class{constructor(fn){onDOM=fn}observe(target,opts){
   assert.equal(target,app);assert.equal(opts.childList,true);assert.ok(!opts.subtree);
  }},
  IntersectionObserver:observer?class{constructor(fn){onViewport=fn}
   observe(node){observed=node}unobserve(node){assert.equal(node,observed);observed=null}
  }:undefined,
  CHAMA_BACKEND:{url:'https://example.invalid',publishableKey:'test'},
  AbortSignal:{timeout:ms=>({ms})},
  fetch:(url,init)=>{
   requests.push([url.split('/').at(-1),init]);
   return new Promise(resolve=>deferred.push(ok=>resolve({ok,json:async()=>url.includes('welcome_bonus')
    ?{active:true,remaining:7,awardCents:100}
    :{source:'clube_coupon_home_prices_v1_820',packages:[{key:'all_products_3x5_sponsor',
      priceCents:890,faceCents:500,couponCount:3,minOrderCents:5000,validDays:180}]}})));
  }
 });
 vm.runInContext(src,box);
 return {box,price,offer,requests,awards,
  viewport(value,target=observed){onViewport([{target,isIntersecting:value}])},
  visibility(value){document.visibilityState=value;events.visibilitychange()},
  online(value){box.navigator.onLine=value;events[value?'online':'offline']()},
  replace(node){const old=banner;banner=node;onDOM();return old},
  advance(ms){now+=ms;interval?.()},
  active:()=>interval!==null,
  interact(name,isTrusted=true){events[name]({isTrusted})},
  render(){onDOM()},
  async answer(ok=true){deferred.splice(0).forEach(send=>send(ok));await new Promise(r=>setImmediate(r))},
  login(){box.liveRuntime={status:'ready',session:session(B),client:{rpc:async name=>{
   awards.push(name);return {data:{granted:true,alreadyGranted:true},error:null};
  }}}}
 };
}
const shop=startup();
shop.advance(60000);
assert.equal(shop.requests.length,0,'do not poll a distant banner');
shop.viewport(true);
shop.viewport(true);shop.advance(2500);
assert.equal(shop.requests.length,2,'coalesce reads during re-render');
for(const [,init] of shop.requests){
 assert.equal(init.method,'POST');assert.equal(init.cache,'no-store');
 assert.equal(init.signal.ms,10000);
}
await shop.answer();
assert.ok(!shop.offer.hidden&&!shop.price.hidden);
shop.visibility('hidden');assert.equal(shop.active(),false);
for(let i=0;i<60;i++)shop.advance(60000);
assert.equal(shop.requests.length,2,'no new requests during an hour hidden');
shop.visibility('visible');shop.visibility('visible');
assert.equal(shop.requests.length,4,'resume just once');
assert.ok(shop.offer.hidden&&shop.price.hidden,'discard stale offers before revalidation');
await shop.answer(false);shop.advance(2500);
assert.ok(shop.offer.hidden&&shop.price.hidden);
assert.equal(shop.requests.length,4,'no tight retry loop after failure');
shop.advance(60000);await shop.answer();assert.equal(shop.requests.length,6);
assert.ok(!shop.offer.hidden&&!shop.price.hidden);
shop.online(false);shop.advance(60000);
assert.equal(shop.requests.length,6);shop.online(true);await shop.answer();
assert.equal(shop.requests.length,8);
shop.viewport(false);shop.advance(60000);
const former=shop.replace(null);
shop.viewport(true,former);shop.advance(60000);
assert.equal(shop.requests.length,8,'detached banners cannot restart reads');
shop.login();shop.advance(2500);await shop.answer();
assert.equal(shop.requests.at(-1)[0],'welcome_bonus_status_v1_815');
shop.advance(2500);await shop.answer();await shop.answer();
assert.deepEqual(shop.awards,['claim_welcome_bonus_v1_815'],'restored accounts remain eligible off Home');
assert.equal(shop.requests.filter(([k])=>k.startsWith('clube_')).length,4);
const count=shop.requests.length;shop.advance(60000);
assert.equal(shop.requests.length,count,'no more status polling off Home after grant');
shop.replace({});shop.viewport(true);await shop.answer();
assert.equal(shop.requests.length,count+2,'rebind on return');
const simple=startup({observer:false});
assert.equal(simple.requests.length,2,'without IntersectionObserver use the actual banner');
await simple.answer();
assert.equal(startup({test:true,observer:false}).requests.length,0,'simulation stays local');
console.log('Campaign polling PASS: viewport, visibility, offline, timeout, stale responses, reconnect and account recovery.');

for(const event of ['pointerdown','keydown','wheel','touchstart','scroll','focusin','focus']){
 const idle=startup();
 idle.viewport(true);await idle.answer();
 idle.advance(62500);await idle.answer();
 assert.equal(idle.requests.length,4);
 idle.advance(57500);
 assert.equal(idle.active(),false,'suspend the interval while idle');
 assert.equal(idle.requests.length,4,'no reads starting at the idle deadline');
 assert.ok(idle.offer.hidden&&idle.price.hidden);
 idle.viewport(true);idle.replace({});idle.viewport(true);idle.advance(3600000);
 assert.equal(idle.active(),false,'autonomous redraws do not resume idle work');
 idle.interact(event,false);assert.equal(idle.active(),false);
 idle.interact(event);idle.interact(event);
 assert.equal(idle.requests.length,6,'one fresh pair after '+event);
 await idle.answer();
 assert.ok(!idle.offer.hidden&&!idle.price.hidden);
 idle.visibility('hidden');idle.interact(event);
 assert.equal(idle.active(),false,'background input cannot reactivate a timer');
}
const restored=startup();
restored.box.liveRuntime={status:'guest'};
restored.replace(null);restored.advance(120000);
assert.equal(restored.active(),false);
restored.login();restored.render();await restored.answer();
restored.advance(2500);await restored.answer();await restored.answer();
assert.deepEqual(restored.awards,['claim_welcome_bonus_v1_815'],'recover an account restored during idle on a different route');
assert.equal(restored.requests.filter(([k])=>k.startsWith('clube_')).length,0);
console.log('CAMPAIGN_IDLE_OK: idle shutdown, no reload on redraw, seven wake events, one pair, restored account.');
