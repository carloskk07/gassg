// Private, non-production cart reference model. Inject quotePremiumBundle from the adjacent module.
function createCartSimulation({quoteBundle, loadCommercialContext, clock, nextId}={}) {
  // Isolated, single-process reference model. Not a durable database or auth layer.
  if (![quoteBundle,loadCommercialContext,clock,nextId].every(x=>typeof x==="function")) throw Error("ADAPTER_REQUIRED");
  const quotes=new Map(), intents=new Map(), requests=new Map(), quoteRequests=new Map();
  const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
  const key=x=>typeof x==="string"&&/^[a-z][a-z0-9_]{1,79}$/.test(x);
  const version=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,80}$/.test(x);
  const cents=x=>Number.isSafeInteger(x)&&x>=0&&x<=100000;
  const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
  const gates={checkoutAuthorized:false,grantAuthorized:false,collectiveFundAuthorized:false};
  const result=(status,extra={})=>({...extra,status,...gates});
  const clone=x=>JSON.parse(JSON.stringify(x));
  const verified=a=>a?.authenticated===true&&a?.confirmed===true&&a?.anonymous===false&&id(a.ownerId);
  const now=()=>{const t=clock();if(!Number.isSafeInteger(t)||t<0||t>Number.MAX_SAFE_INTEGER-900000)throw Error("INVALID_CLOCK");return t;};
  const newId=()=>{const x=nextId();if(!id(x)||quotes.has(x)||intents.has(x))throw Error("ID_COLLISION");return x;};
  const selectionValid=s=>Array.isArray(s)&&s.length>=1&&s.length<=10&&s.every(key)&&new Set(s).size===s.length;
  function snapshot(selection){
    const c=loadCommercialContext();
    if(!c||c.mode!=="simulation"||!version(c.termsVersion))return null;
    const q=quoteBundle({catalog:c.catalog,policy:c.policy,selection:[...selection]});
    if(q?.status!=="simulation_only"||q.currency!=="BRL"||q.checkoutAuthorized!==false||q.grantAuthorized!==false||q.collectiveFundAuthorized!==false||
      !version(q.policyVersion)||!version(q.costEvidenceVersion)||!cents(q.grossCents)||q.grossCents===0||!cents(q.standaloneCents)||!cents(q.discountCents)||
      q.grossCents+q.discountCents!==q.standaloneCents||!Array.isArray(q.items)||q.items.length!==selection.length)return null;
    const items=q.items.map(x=>({key:x.key,offerVersion:x.offerVersion,priceCents:x.priceCents,durationDays:x.durationDays})).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
    if(items.some((x,i)=>x.key!==selection[i]||!version(x.offerVersion)||!cents(x.priceCents)||x.priceCents===0||!Number.isSafeInteger(x.durationDays)||x.durationDays<1||x.durationDays>366)||
      items.reduce((s,x)=>s+x.priceCents,0)!==q.standaloneCents)return null;
    return {currency:"BRL",termsVersion:c.termsVersion,policyVersion:q.policyVersion,costEvidenceVersion:q.costEvidenceVersion,
      items,standaloneCents:q.standaloneCents,discountCents:q.discountCents,grossCents:q.grossCents};
  }
  function createQuote(actor,body){
    if(!verified(actor))return result("login_required");
    if(!exact(body,["requestId","selection"])||!id(body.requestId)||!selectionValid(body.selection))return result("invalid_request");
    const selection=[...body.selection].sort(), k=JSON.stringify([actor.ownerId,body.requestId]), t=now();
    const old=quoteRequests.get(k);
    if(old){
      if(JSON.stringify(old.selection)!==JSON.stringify(selection))return result("request_conflict");
      const q=quotes.get(old.quoteId);
      return t>=q.expiresAt?result("quote_expired"):result("quoted",clone(q.publicQuote));
    }
    const s=snapshot(selection);
    if(!s)return result("quote_unavailable");
    const quoteId=newId(), expiresAt=t+900000;
    const publicQuote={quoteId,createdAt:t,expiresAt,...s};
    quotes.set(quoteId,{ownerId:actor.ownerId,selection,expiresAt,publicQuote,intentId:null});
    quoteRequests.set(k,{selection,quoteId});
    return result("quoted",clone(publicQuote));
  }
  function confirm(actor,body){
    if(!verified(actor))return result("login_required");
    if(!exact(body,["requestId","quoteId","termsVersion","termsAccepted","acceptedGrossCents"])||
       !id(body.requestId)||!id(body.quoteId)||!version(body.termsVersion)||body.termsAccepted!==true||
       !cents(body.acceptedGrossCents))return result("invalid_request");
    const q=quotes.get(body.quoteId);
    if(!q||q.ownerId!==actor.ownerId)return result("not_found");
    const k=JSON.stringify([actor.ownerId,body.requestId]), fingerprint=JSON.stringify([body.quoteId,body.termsVersion,body.acceptedGrossCents]);
    const old=requests.get(k);
    if(old)return old.fingerprint===fingerprint?result("intent_exists",clone(intents.get(old.intentId).publicIntent)):result("request_conflict");
    if(body.termsVersion!==q.publicQuote.termsVersion||body.acceptedGrossCents!==q.publicQuote.grossCents)return result("consent_mismatch");
    if(q.intentId){
      const previous=intents.get(q.intentId);
      if(previous.publicIntent.state!=="cancelled"){
        requests.set(k,{fingerprint,intentId:q.intentId});
        return result("intent_exists",clone(previous.publicIntent));
      }
      return result("quote_consumed");
    }
    const t=now();
    if(t<q.publicQuote.createdAt||t>=q.expiresAt)return result("quote_expired");
    const {quoteId,createdAt,expiresAt,...original}=q.publicQuote;
    const fresh=snapshot(q.selection);
    if(!fresh||JSON.stringify(fresh)!==JSON.stringify(original))return result("offer_changed");
    for(const i of intents.values()){
      if(i.ownerId===actor.ownerId&&i.publicIntent.state==="intent_only"&&i.selection.some(x=>q.selection.includes(x)))
        return result("overlapping_intent",{existingIntentId:i.publicIntent.intentId});
    }
    const intentId=newId();
    const publicIntent={intentId,quoteId,createdAt:t,state:"intent_only",...clone(original)};
    intents.set(intentId,{ownerId:actor.ownerId,selection:[...q.selection],publicIntent});
    q.intentId=intentId;requests.set(k,{fingerprint,intentId});
    return result("intent_created",clone(publicIntent));
  }
  function recover(actor,body){
    if(!verified(actor))return result("login_required");
    if(!exact(body,["intentId"])||!id(body.intentId))return result("invalid_request");
    const i=intents.get(body.intentId);
    return !i||i.ownerId!==actor.ownerId?result("not_found"):result("recovered",clone(i.publicIntent));
  }
  function cancel(actor,body){
    if(!verified(actor))return result("login_required");
    if(!exact(body,["intentId"])||!id(body.intentId))return result("invalid_request");
    const i=intents.get(body.intentId);
    if(!i||i.ownerId!==actor.ownerId)return result("not_found");
    // No money exists in this model; real cancellation requires PSP evidence.
    i.publicIntent.state="cancelled";
    return result("cancelled",clone(i.publicIntent));
  }
  return Object.freeze({createQuote,confirm,recover,cancel});
}

function runCartSelfTests(){
  const tests=[];const check=(n,v)=>{if(!v)throw Error(n);tests.push(n);};
  let t=1000000,n=0,price=299,terms="terms-v1",offer="offer-v1",policyVersion="policy-v1",costVersion="cost-v1",available=true;
  // Adapter fixture: tests cart integrity, not the separate pricing engine.
  const model=createCartSimulation({clock:()=>t,nextId:()=>"id_"+(++n),
    loadCommercialContext:()=>available?{mode:"simulation",termsVersion:terms,catalog:[],policy:{}}:null,
    quoteBundle:({selection})=>{const items=selection.map(key=>({key,offerVersion:offer,priceCents:price,durationDays:30}));const total=items.length*price;return {status:"simulation_only",currency:"BRL",items,policyVersion,costEvidenceVersion:costVersion,standaloneCents:total,grossCents:total-10*(items.length-1),discountCents:10*(items.length-1),checkoutAuthorized:false,grantAuthorized:false,collectiveFundAuthorized:false};}});
  const A={ownerId:"alice",authenticated:true,confirmed:true,anonymous:false},B={...A,ownerId:"bob"},anon={...A,anonymous:true};
  const make=(a,r,s=["advanced_design","extra_projects"])=>model.createQuote(a,{requestId:r,selection:s});
  const accept=(a,q,r,extra={})=>model.confirm(a,{requestId:r,quoteId:q.quoteId,termsVersion:q.termsVersion,termsAccepted:true,acceptedGrossCents:q.grossCents,...extra});
  const q=make(A,"q1");
  check("quote total and fifteen minute expiry",q.status==="quoted"&&q.grossCents===588&&q.expiresAt-t===900000);
  check("anonymous blocked",make(anon,"q1").status==="login_required");
  check("unconfirmed blocked",make({...A,confirmed:false},"q1").status==="login_required");
  check("duplicate items blocked",make(A,"dup",["extra_projects","extra_projects"]).status==="invalid_request");
  check("browser price injection blocked",model.createQuote(A,{requestId:"inject",selection:["extra_projects"],priceCents:1}).status==="invalid_request");
  check("browser owner injection blocked",model.createQuote(A,{requestId:"inject",selection:["extra_projects"],ownerId:"bob"}).status==="invalid_request");
  check("quote replay stable even reordered",make(A,"q1",["extra_projects","advanced_design"]).quoteId===q.quoteId);
  check("quote key conflict",make(A,"q1",["extra_projects"]).status==="request_conflict");
  check("other account quote key isolated",make(B,"q1").quoteId!==q.quoteId);
  check("cross-account quote hidden",accept(B,q,"x").status==="not_found");
  check("wrong accepted amount",accept(A,q,"x",{acceptedGrossCents:1}).status==="consent_mismatch");
  check("missing consent",accept(A,q,"x",{termsAccepted:false}).status==="invalid_request");
  check("wrong terms",accept(A,q,"x",{termsVersion:"wrong"}).status==="consent_mismatch");
  q.items[0].priceCents=1;
  check("client mutation does not change stored quote",make(A,"q1").items[0].priceCents===299);
  price=399;check("price change forces requote",accept(A,q,"x").status==="offer_changed");price=299;
  offer="offer-v2";check("offer version change",accept(A,q,"x").status==="offer_changed");offer="offer-v1";
  terms="terms-v2";check("terms change",accept(A,q,"x").status==="offer_changed");terms="terms-v1";
  policyVersion="policy-v2";check("policy change",accept(A,q,"x").status==="offer_changed");policyVersion="policy-v1";
  costVersion="cost-v2";check("cost evidence change",accept(A,q,"x").status==="offer_changed");costVersion="cost-v1";
  available=false;check("unavailable commercial context blocks",accept(A,q,"x").status==="offer_changed");available=true;
  const i=accept(A,q,"i1");
  check("single intent created",i.status==="intent_created"&&i.state==="intent_only"&&i.grossCents===588);
  check("all authorization flags closed",[q,i].every(x=>!x.checkoutAuthorized&&!x.grantAuthorized&&!x.collectiveFundAuthorized));
  check("same request replay",accept(A,q,"i1").intentId===i.intentId);
  check("different request same quote no duplicate",accept(A,q,"i2").intentId===i.intentId);
  const q2=make(A,"q2",["extra_projects","batch_exports"]);
  check("same request different quote conflict",accept(A,q2,"i1").status==="request_conflict");
  check("overlap blocked across different quotes",accept(A,q2,"i3").status==="overlapping_intent");
  check("cross-account recovery denied",model.recover(B,{intentId:i.intentId}).status==="not_found");
  check("cross-account cancellation denied",model.cancel(B,{intentId:i.intentId}).status==="not_found");
  check("account recovery same reference",model.recover(A,{intentId:i.intentId}).grossCents===588);
  i.items[0].priceCents=1;
  check("intent response mutation isolated",model.recover(A,{intentId:i.intentId}).items[0].priceCents===299);
  const b=accept(B,make(B,"q1"),"i1");
  check("different account can choose same items",b.status==="intent_created");
  check("cancel only unpaid simulated intent",model.cancel(A,{intentId:i.intentId}).state==="cancelled");
  check("repeated cancel safe",model.cancel(A,{intentId:i.intentId}).state==="cancelled");
  check("cancelled quote cannot recreate",accept(A,q,"i4").status==="quote_consumed");
  check("old request returns cancelled state",accept(A,q,"i1").state==="cancelled");
  check("new quote works after cancellation",accept(A,q2,"i3").status==="intent_created");
  const exp=make(A,"exp",["page_insights"]);t=exp.expiresAt;
  check("exact expiry boundary",accept(A,exp,"i5").status==="quote_expired");
  check("expired quote replay rejected",make(A,"exp",["page_insights"]).status==="quote_expired");
  check("expired quote does not prevent prior intent recovery",model.recover(B,{intentId:b.intentId}).status==="recovered");
  const skew=make(B,"skew",["page_insights"]);t--;
  check("backwards clock blocks confirmation",accept(B,skew,"skew").status==="quote_expired");
  const disjoint=make(B,"different",["batch_exports"]);
  check("disjoint intent allowed",accept(B,disjoint,"different").status==="intent_created");
  check("invalid selection key blocked",make(A,"bad",["__proto__"]).status==="invalid_request");
  return {passed:tests.length,tests,scope:"single-process synthetic adapter; no browser, authentication, durable persistence, provider or production"};
}

export {createCartSimulation,runCartSelfTests};
