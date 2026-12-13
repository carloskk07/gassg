// Candidate controller. No official route, offer configuration, PSP or grants.
// Consent must bind the exact displayed offer and an explicit terms presenter.
// Keep ambiguous intents replayable with the identical request ID.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const version=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const fault=code=>Object.assign(Error(code),{code});
const source='studio_premium_catalog_candidate_v1';
function parseOffer(o,productKey){
 if(!exact(o,['id','productKey','policyVersion','termsVersion','grossCents','durationDays','currency'])||!uuid(o.id)||o.productKey!==productKey||!version(o.policyVersion)||!version(o.termsVersion)||!Number.isSafeInteger(o.grossCents)||o.grossCents<1||o.grossCents>1_000_000_000||!Number.isSafeInteger(o.durationDays)||o.durationDays<1||o.durationDays>366||o.currency!=='BRL')throw fault('UNAVAILABLE');
 return {...o};
}
export function createStudioPremiumCatalogClient({enabled=false,currentAccount,invoke,requestId,onChange=()=>{},productKey='studio_extra_projects',sectorCommerce=false}={}){
 const expectedSource=sectorCommerce===true?'studio_sector_commerce_v1':source;
 if(sectorCommerce!==true&&productKey!=='studio_extra_projects'||sectorCommerce===true&&!/^studio_(suite|planner|micro)_[a-z0-9_]+$/.test(productKey))throw fault('INVALID_PRODUCT');
 let disposed=false,scope='',actor=null,epoch=0,busy=false,offer=null,terms=null,intentAvailable=false,state='idle',pending=null,orderId=null;
 const identity=()=>{const a=!disposed&&enabled===true?currentAccount?.():null;return a?.verified===true&&uuid(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey.length>0?{id:a.id,scope:JSON.stringify([a.id,a.sessionKey])}:null;};
 const snapshot=()=>({actor,busy,offer:offer?{...offer}:null,terms:terms?{...terms}:null,intentAvailable,state,hasRetry:pending!==null,orderId});
 const emit=()=>{if(!disposed)onChange(snapshot());};
 function sync(){const a=identity(),next=a?.scope||'';if(scope!==next){scope=next;actor=a?.id||null;epoch++;busy=false;offer=null;terms=null;intentAvailable=false;state='idle';pending=null;orderId=null;emit();}return actor;}
 async function run(body,accept){
  if(!sync())throw fault('LOGIN_REQUIRED');
  if(busy)throw fault('BUSY');
  const owner=actor,lease=epoch,savedScope=scope;
  const current=()=>!disposed&&lease===epoch&&scope===savedScope&&identity()?.scope===savedScope;
  busy=true;emit();
  try{
   if(!current())throw fault('ACCOUNT_CHANGED');
   const reply=await invoke({...body},owner,{sessionGuard:current});
   if(!current())throw fault('ACCOUNT_CHANGED');
   accept(reply);return snapshot();
  }catch(e){
   if(!current()){sync();throw fault('ACCOUNT_CHANGED');}
   if(body.action==='intent'){
    if(['OFFER_CHANGED','SECTOR_OFFER_CHANGED'].includes(e?.code)){pending=null;offer=null;terms=null;intentAvailable=false;state='offer_changed';}
    else if(['ORDER_EXISTS','SECTOR_ORDER_EXISTS'].includes(e?.code)){pending=null;offer=null;terms=null;intentAvailable=false;state='order_exists';}
    else state='intent_unconfirmed';
   }else{offer=null;terms=null;intentAvailable=false;state='unavailable';}
   throw e;
  }finally{if(current()){busy=false;emit();}}
 }
 async function submit(){
  if(!pending)throw fault('NO_RETRY');
  const body={...pending};
  await run(body,r=>{
   if(!exact(r,['source','state','orderId'])||r.source!==expectedSource||r.state!=='intent_created'||!uuid(r.orderId))throw fault('UNAVAILABLE');
   orderId=r.orderId;pending=null;intentAvailable=false;state='intent_created';
  });
  return snapshot();
 }
 return Object.freeze({
  getState(){sync();return snapshot();},
  async load(){
   if(!sync())throw fault('LOGIN_REQUIRED');if(busy)throw fault('BUSY');
   if(pending||orderId)throw fault('RECOVER_ONLY');
   offer=null;terms=null;intentAvailable=false;state='loading';
   await run(sectorCommerce===true?{action:'catalog',productKey}:{action:'catalog'},r=>{
    if(!exact(r,sectorCommerce===true?['source','productKey','offer','terms','intentAvailable']:['source','offer','intentAvailable'])||(sectorCommerce===true&&r.productKey!==productKey)||r.source!==expectedSource||typeof r.intentAvailable!=='boolean'||(r.offer===null&&r.intentAvailable))throw fault('UNAVAILABLE');
    offer=r.offer===null?null:parseOffer(r.offer,productKey);
    if(sectorCommerce===true){
     if(!offer){if(r.terms!==null)throw fault('UNAVAILABLE');}
     else if(!exact(r.terms,['version','text','sha256'])||r.terms.version!==offer.termsVersion||typeof r.terms.text!=='string'||!r.terms.text.trim()||r.terms.text.length>40000||typeof r.terms.sha256!=='string'||!/^[a-f0-9]{64}$/.test(r.terms.sha256))throw fault('UNAVAILABLE');
     else terms=Object.freeze({...r.terms});
    }
    intentAvailable=r.intentAvailable;state=offer?'offer':'empty';
   });
   return snapshot();
  },
  async begin({displayedOffer,termsAccepted=false,approvalSha256}={}){
   if(!sync())throw fault('LOGIN_REQUIRED');if(busy)throw fault('BUSY');
   if(pending||orderId)throw fault('RECOVER_ONLY');
   if(!offer||!intentAvailable)throw fault('UNAVAILABLE');
   if(termsAccepted!==true)throw fault('CONFIRM_REQUIRED');
   const shown=parseOffer(displayedOffer,productKey);
   if(Object.keys(offer).some(k=>offer[k]!==shown[k]))throw fault('OFFER_CHANGED');
   if(sectorCommerce===true&&(!terms||typeof approvalSha256!=='string'||approvalSha256!==terms.sha256))throw fault('CONFIRM_REQUIRED');
   const id=requestId();if(!uuid(id))throw fault('INVALID_REQUEST');
   pending={action:'intent',...(sectorCommerce===true?{productKey,grossCents:offer.grossCents,durationDays:offer.durationDays,approvalSha256}:{}),offerId:offer.id,policyVersion:offer.policyVersion,termsVersion:offer.termsVersion,requestId:id,termsAccepted:true};state='intent_unconfirmed';
   return submit();
  },
  async retry(){if(!sync())throw fault('LOGIN_REQUIRED');if(busy)throw fault('BUSY');return submit();},
  dispose(){disposed=true;epoch++;scope='';actor=null;busy=false;offer=null;terms=null;intentAvailable=false;pending=null;orderId=null;state='idle';}
 });
}
