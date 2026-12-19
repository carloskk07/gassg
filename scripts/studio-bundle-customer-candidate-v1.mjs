// Browser-side candidate. No credentials, persistent storage, provider calls,
// automatic payment creation, or public entitlement. Session-scoped requests.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const key=x=>typeof x==='string'&&/^studio_(micro|planner|suite)_[a-z0-9_]{1,90}$/.test(x);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),b=>b.toString(16).padStart(2,'0')).join('');
const fault=code=>Object.assign(Error(code),{code});
const states=new Set(['review','disabled','recover','expired','not_payable','awaiting_payment','payment_confirmed','held','blocked','unavailable','conflict','consent_required','preparation_required']);
export function createStudioBundleCustomer({enabled=false,currentAccount,liveInvoke,index=[],requestId=()=>crypto.randomUUID(),now=Date.now,onChange=()=>{}}={}){
 const approved=new Map(index.map(x=>[x.key,x]));
 let scope='',epoch=0,closed=false,busy=false,phase='idle',selection=[],quote=null,terms=[],reservationId=null,attempted=false,pix=null,products=[];
 const identity=()=>{const a=enabled===true&&!closed?currentAccount?.():null;return a?.verified===true&&uuid(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey?JSON.stringify([a.id,a.sessionKey]):'';};
 const snapshot=()=>structuredClone({phase,busy,selection,quote,terms,reservationId,attempted,pix,products});
 const emit=()=>{if(!closed)onChange(snapshot());};
 function clear(){epoch++;busy=false;phase='idle';selection=[];quote=null;terms=[];reservationId=null;attempted=false;pix=null;products=[];}
 function sync(){const next=identity();if(next!==scope){clear();scope=next;emit();}if(pix&&Date.parse(pix.expiresAt)<=now()){pix=null;phase='expired';emit();}return scope;}
 function select(keys){
  if(!sync())throw fault('LOGIN_REQUIRED');
  if(busy||reservationId)throw fault('RESERVATION_EXISTS');
  if(!Array.isArray(keys)||keys.length<2||keys.length>20||new Set(keys).size!==keys.length||keys.some(k=>!key(k)||!approved.has(k)))throw fault('INVALID_SELECTION');
  selection=[...keys].sort();quote=null;terms=[];phase='selected';emit();return snapshot();
 }
 async function checkQuote(r){
  const q=r.quote,t=r.terms;
  if(q?.currency!=='BRL'||!hex(q.quoteSha256)||!int(q.subtotal)||!int(q.discount)||!int(q.total)||q.total<1||q.total>11800||q.subtotal-q.discount!==q.total||!Array.isArray(q.lines)||!same(q.lines.map(x=>x.productKey),selection)||!Array.isArray(t)||t.length!==selection.length)throw fault('QUOTE_INVALID');
  const bt=q.bundleTerms;
  if(bt?.version!=='studio-bundle-20261215-v1'||typeof bt.text!=='string'||!bt.text.trim()||bt.text.length>4000||!hex(bt.sha256)||await digest(bt.text)!==bt.sha256)throw fault('QUOTE_INVALID');
  let total=0,subtotal=0,discount=0;
  for(const l of q.lines){
   const a=approved.get(l.productKey),proof=t.find(x=>x.productKey===l.productKey);
   if(!a||l.offerId!==a.id||l.listCents!==a.cents||l.durationDays!==a.days||l.approvalSha256!==a.digest||!int(l.grossCents)||l.grossCents<1||!int(l.discountCents)||l.listCents-l.discountCents!==l.grossCents||proof?.version!==l.termsVersion||proof.sha256!==l.approvalSha256||typeof proof.text!=='string'||proof.text.length>40000||await digest(proof.text)!==proof.sha256)throw fault('QUOTE_INVALID');
   total+=l.grossCents;subtotal+=l.listCents;discount+=l.discountCents;
  }
  if(total!==q.total||subtotal!==q.subtotal||discount!==q.discount)throw fault('QUOTE_INVALID');
  return {quote:structuredClone(q),terms:structuredClone(t)};
 }
 async function run(body,consume){
  if(!sync())throw fault('LOGIN_REQUIRED');
  if(busy)throw fault('BUSY');
  const lease=epoch,initial=scope;
  const current=()=>!closed&&epoch===lease&&identity()===initial&&scope===initial;
  busy=true;emit();
  try{
   const r=await liveInvoke('studio-bundle-commerce',structuredClone(body),{sessionGuard:current});
   if(!current())throw fault('ACCOUNT_CHANGED');
   if(r?.source!=='studio_bundle_commerce_v1')throw fault('UNAVAILABLE');
   const value=await consume(r,current);
   if(!current())throw fault('ACCOUNT_CHANGED');
   return value??snapshot();
  }catch(e){if(!current()){sync();throw fault('ACCOUNT_CHANGED');}pix=null;phase='review';throw e;}
  finally{if(current()){busy=false;emit();}}
 }
 const requireState=(allowed)=>{sync();if(!allowed.includes(phase))throw fault('INVALID_STATE');};
 const acceptState=(r)=>{if(!states.has(r.state))throw fault('UNAVAILABLE');phase=r.state;pix=null;};
 async function payment(action){
  if(!reservationId)throw fault('RESERVATION_REQUIRED');
  return run({action,reservationId},r=>{
   if(r.reservationId!==undefined&&r.reservationId!==reservationId)throw fault('RESERVATION_CHANGED');
   if(r.state==='payable'){
    if(r.reservationId!==reservationId||r.grossCents!==quote.total||typeof r.copyPaste!=='string'||r.copyPaste.length>1024||!/^000201[ -~]+6304[0-9A-F]{4}$/.test(r.copyPaste)||!Number.isFinite(Date.parse(r.expiresAt))||Date.parse(r.expiresAt)<=now())throw fault('PIX_INVALID');
    pix={copyPaste:r.copyPaste,grossCents:r.grossCents,expiresAt:r.expiresAt};phase='payable';attempted=true;return;
   }
   acceptState(r);
  });
 }
 return Object.freeze({
  select,getState(){sync();return snapshot();},
  history(cursor=null){return run({action:'history',cursor},r=>{
   if(r.state!=='history'||!Array.isArray(r.orders)||r.orders.length>10||r.orders.some(x=>!uuid(x.reservationId)||!Number.isFinite(Date.parse(x.createdAt))||!int(x.grossCents)||x.grossCents<1||!Array.isArray(x.productKeys)||x.productKeys.length<2||x.productKeys.length>20||x.productKeys.some(k=>!key(k))))throw fault('UNAVAILABLE');
   return structuredClone({orders:r.orders,cursor:r.cursor});
  });},
  resume(id){sync();if(!uuid(id)||reservationId||busy)throw fault('INVALID_STATE');
   return run({action:'resume',reservationId:id},r=>{
    const o=r.order;
    if(r.state!=='resumed'||o?.reservationId!==id||!int(o.grossCents)||o.grossCents<1||o.grossCents>11800||!Array.isArray(o.productKeys)||o.productKeys.length<2||o.productKeys.length>20||new Set(o.productKeys).size!==o.productKeys.length||o.productKeys.some(k=>!key(k))||!Array.isArray(o.products)||!['reserved','accepted','awaiting_payment','observed','delivered','held','expired'].includes(o.status))throw fault('UNAVAILABLE');
    if(o.status==='delivered'&&(!same(o.products.map(x=>x.productKey).sort(),[...o.productKeys].sort())||o.products.some(x=>!hex(x.sha256))))throw fault('UNAVAILABLE');
    if(o.status!=='delivered'&&o.products.length)throw fault('UNAVAILABLE');
    reservationId=id;selection=[...o.productKeys].sort();quote={total:o.grossCents,currency:'BRL'};terms=[];
    // Historical DB state is not a fresh payment confirmation. Never issue
    // a new charge from a resumed reservation. Downloads still recheck Pix.
    attempted=true;pix=null;products=structuredClone(o.products);
    phase=o.status==='delivered'?'delivered':o.status==='held'?'held':o.status==='expired'?'expired':'recover';
   });},

  quote(){requireState(['selected','quoted']);return run({action:'quote',productKeys:selection},async(r,current)=>{if(r.state!=='quoted'){acceptState(r);return;}const checked=await checkQuote(r);if(!current())throw fault('ACCOUNT_CHANGED');({quote,terms}=checked);phase='quoted';});},
  reserve({confirmed=false}={}){requireState(['quoted']);if(confirmed!==true)throw fault('CONFIRM_REQUIRED');const id=requestId();if(!uuid(id))throw fault('INVALID_REQUEST');const expected=quote.quoteSha256;return run({action:'reserve',requestId:id,productKeys:selection},async(r,current)=>{if(r.state!=='reserved'){acceptState(r);return;}if(!uuid(r.reservationId))throw fault('UNAVAILABLE');const checked=await checkQuote(r);if(!current())throw fault('ACCOUNT_CHANGED');reservationId=r.reservationId;({quote,terms}=checked);phase=quote.quoteSha256===expected?'reserved':'quote_changed';});},
  accept({confirmed=false}={}){requireState(['reserved','quote_changed']);if(confirmed!==true)throw fault('CONFIRM_REQUIRED');return run({action:'accept',reservationId,quoteSha256:quote.quoteSha256,accepted:true},r=>{if(r.state!=='accepted'){acceptState(r);return;}if(r.reservationId!==reservationId||!Number.isFinite(Date.parse(r.acceptedAt)))throw fault('UNAVAILABLE');phase='accepted';});},
  prepare(inputs,{consent=false}={}){requireState(['accepted']);if(consent!==true)throw fault('CONSENT_REQUIRED');if(!Array.isArray(inputs)||!same(inputs.map(x=>x.productKey).sort(),selection))throw fault('INVALID_INPUT');return run({action:'prepare',reservationId,inputs,consent:true},r=>{if(r.state!=='prepared'){acceptState(r);return;}if(r.reservationId!==reservationId)throw fault('UNAVAILABLE');phase='prepared';});},
  request({confirmed=false}={}){requireState(['prepared']);if(confirmed!==true)throw fault('CONFIRM_REQUIRED');if(attempted)throw fault('RECOVER_ONLY');attempted=true;return payment('request');},
  recover(){sync();if(!reservationId||!attempted)throw fault('RESERVATION_REQUIRED');return payment('recover');},
  deliver(){requireState(['payment_confirmed']);return run({action:'deliver',reservationId},r=>{if(!['delivered','replayed'].includes(r.state)){acceptState(r);return;}if(r.reservationId!==reservationId||!Array.isArray(r.products)||!same(r.products.map(x=>x.productKey).sort(),selection)||r.products.some(x=>!hex(x.sha256)))throw fault('UNAVAILABLE');products=structuredClone(r.products);phase='delivered';pix=null;});},
  download(productKey){requireState(['delivered']);if(!products.some(x=>x.productKey===productKey))throw fault('INVALID_SELECTION');return run({action:'download',reservationId,productKey},r=>{if(r.state!=='recovered'){acceptState(r);return;}if(r.reservationId!==reservationId||r.productKey!==productKey||r.sha256!==products.find(x=>x.productKey===productKey).sha256||!Array.isArray(r.files)||r.files.length!==(productKey.startsWith('studio_suite_')?5:1))throw fault('UNAVAILABLE');let total=0;for(const f of r.files){if(typeof f.name!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(f.name)||!['application/zip','text/html;charset=utf-8'].includes(f.mime)||typeof f.base64!=='string'||! /^[A-Za-z0-9+/]+={0,2}$/.test(f.base64)||f.base64.length>1398104)throw fault('UNAVAILABLE');total+=atob(f.base64).length;}if(total>1048576)throw fault('UNAVAILABLE');return structuredClone(r.files);});},
  dispose(){closed=true;clear();scope='';}
 });
}
