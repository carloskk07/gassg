// S4 server-only candidate. Explicitly pin the platform's Brazilian seller.
// No merchant OAuth, fallback account, checkout, webhook or hosted deployment.
const sellerId=value=>{
 if(typeof value==='number'&&!Number.isSafeInteger(value))return null;
 if(typeof value!=='number'&&typeof value!=='string')return null;
 const id=String(value);return /^[1-9][0-9]{3,19}$/.test(id)?id:null;
};
const review=()=>Object.freeze({kind:'review'});
export async function verifyPremiumPlatformAccount(getEnv,{fetchImpl=fetch}={}){
 try{
  if(getEnv('STUDIO_PREMIUM_PROVIDER_READ_ENABLED')!=='true')return Object.freeze({kind:'disabled'});
  const expected=getEnv('STUDIO_PREMIUM_MP_SELLER_ID');
  const token=getEnv('MERCADOPAGO_ACCESS_TOKEN');
  if(typeof expected!=='string'||sellerId(expected)!==expected||typeof token!=='string'||!/^APP_USR-\S{20,}$/.test(token))return review();
  const response=await fetchImpl('https://api.mercadolibre.com/users/me',{
   method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},
   signal:AbortSignal.timeout(7000)
  });
  if(!response.ok)return review();
  const raw=await response.text();
  if(typeof raw!=='string'||raw.length>20000)return review();
  const identity=JSON.parse(raw);
  if(sellerId(identity?.id)!==expected||identity?.site_id!=='MLB'||
     !Array.isArray(identity?.tags)||identity.tags.includes('test_user'))return review();
  // Keep token accessible to the server reader, but out of ordinary JSON/spread logs.
  const account={verifiedPlatform:true,sellerId:expected};
  Object.defineProperty(account,'token',{value:token,enumerable:false,writable:false,configurable:false});
  return Object.freeze({kind:'verified',account:Object.freeze(account)});
 }catch{return review();}
}
