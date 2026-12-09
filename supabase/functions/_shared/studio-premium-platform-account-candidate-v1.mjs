// S4 server-only candidate. Retain the independent Studio seller pin and read gate.
// Reuse the shared platform PSP verifier; never substitute an Ads or merchant account.
import {verifyMercadoPagoBrazilianSeller} from './mercadopago.js';
export async function verifyPremiumPlatformAccount(getEnv,{fetchImpl=fetch}={}){
 try{
  if(getEnv('STUDIO_PREMIUM_PROVIDER_READ_ENABLED')!=='true')return Object.freeze({kind:'disabled'});
  return await verifyMercadoPagoBrazilianSeller({
   expectedSellerId:getEnv('STUDIO_PREMIUM_MP_SELLER_ID'),
   accessToken:getEnv('MERCADOPAGO_ACCESS_TOKEN'),
   fetchImpl
  });
 }catch{return Object.freeze({kind:'review'});}
}
