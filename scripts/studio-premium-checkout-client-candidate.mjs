// Private checkout controller candidate. No public route or token persistence.
// invoke(body, actor) must use the current verified session. Never sends
// seller, amount, owner or provider payment IDs in the request body.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const fault=code=>Object.assign(Error(code),{code});
const known=new Set(['disabled','review','recover','expired','not_payable','payment_confirmed','access_active','access_expired','held','reversed']);
export function createPremiumCheckoutClient({enabled=false,currentAccount,invoke,orderId,onChange=()=>{},now=Date.now,sectorCommerce=false,expectedGrossCents=null}={}){
 let actor=null,sessionScope='',epoch=0,busy=false,disposed=false,attempted=false,state='idle',pix=null;
 const snapshot=()=>({actor,orderId,busy,attempted,state,pix:pix?{...pix}:null});
 const emit=()=>{if(!disposed)onChange(snapshot());};
 function identity(){
  const a=enabled===true&&!disposed?currentAccount?.():null;
  return a?.verified===true&&uuid(a.id)&&uuid(orderId)&&typeof a.sessionKey==='string'&&a.sessionKey.length>0?{id:a.id,scope:JSON.stringify([a.id,a.sessionKey])}:null;
 }
 function sync(){
  const next=identity(),scope=next?.scope||'';
  if(scope!==sessionScope){sessionScope=scope;actor=next?.id||null;epoch++;busy=false;attempted=false;state='idle';pix=null;emit();}
  if(pix&&Date.parse(pix.expiresAt)<=now()){pix=null;state='expired';emit();}
  return actor;
 }
 function accept(result,action){
  if(result?.source!==(sectorCommerce===true?'studio_sector_commerce_v1':'studio_premium_checkout_candidate_v1'))throw fault('UNAVAILABLE');
  if(known.has(result.state)){state=result.state;pix=null;return;}
  const p=result.pix;
  if(action!=='recover'||result.state!=='payable'||!p||typeof p.copyPaste!=='string'||p.copyPaste.length<30||p.copyPaste.length>1024||!/^000201[ -~]+6304[0-9A-F]{4}$/.test(p.copyPaste)||!Number.isSafeInteger(p.grossCents)||p.grossCents<1||p.grossCents>1_000_000_000||(sectorCommerce===true&&(!Number.isSafeInteger(expectedGrossCents)||p.grossCents!==expectedGrossCents))||typeof p.expiresAt!=='string'||!Number.isFinite(Date.parse(p.expiresAt)))throw fault('UNAVAILABLE');
  if(Date.parse(p.expiresAt)<=now()){state='expired';pix=null;return;}
  state='payable';pix={copyPaste:p.copyPaste,expiresAt:p.expiresAt,grossCents:p.grossCents};attempted=true;
 }
 async function run(action){
  if(!sync())throw fault('LOGIN_REQUIRED');
  if(busy)throw fault('BUSY');
  const owner=actor,lease=epoch,scope=sessionScope;
  const current=()=>!disposed&&epoch===lease&&sessionScope===scope&&identity()?.scope===scope;
  if(action==='request'){if(attempted||pix||['not_payable','expired','review','recover','payment_confirmed','access_active','access_expired','held','reversed'].includes(state))throw fault('RECOVER_ONLY');attempted=true;}
  busy=true;pix=null;state='loading';emit();
  try{
   if(!current())throw fault('ACCOUNT_CHANGED');
   const result=await invoke({action,orderId},owner,{sessionGuard:current});
   if(!current())throw fault('ACCOUNT_CHANGED');
   accept(result,action);
   return snapshot();
  }catch(error){
   if(!current()){sync();throw fault('ACCOUNT_CHANGED');}
   state='review';pix=null;attempted=true;
   throw error;
  }finally{if(current()){busy=false;emit();}}
 }
 return {
  getState(){sync();return snapshot();},
  async request({confirmed=false}={}){if(confirmed!==true)throw fault('CONFIRM_REQUIRED');const owner=sync(),lease=epoch;await run('request');if(sync()!==owner||epoch!==lease)throw fault('ACCOUNT_CHANGED');if(state==='recover')return run('recover');return snapshot();},
  recover:()=>run('recover'),
  dispose(){disposed=true;epoch++;actor=null;sessionScope='';pix=null;busy=false;attempted=false;state='idle';}
 };
}
