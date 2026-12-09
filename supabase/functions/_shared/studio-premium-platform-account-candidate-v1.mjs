// Studio uses the canonical platform receiver; never use Ads or merchant credentials.
import {verifyPlatformMercadoPagoReceiver} from './mercadopago.js';
export async function verifyPremiumPlatformAccount(getEnv,{fetchImpl=fetch}={}){
 try{
  if(getEnv('STUDIO_PREMIUM_PROVIDER_READ_ENABLED')!=='true')return Object.freeze({kind:'disabled'});
  return await verifyPlatformMercadoPagoReceiver(getEnv,{fetchImpl});
 }catch{return Object.freeze({kind:'review'});}
}
