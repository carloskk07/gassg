import assert from 'node:assert/strict';
import {createPremiumCheckoutClient} from '../scripts/studio-premium-checkout-client-candidate.mjs';
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002',orderId='10000000-0000-4000-8000-000000000003';
let account={id:a,verified:true,sessionKey:'generation-1'},clock=Date.now(),calls=[],mode='normal',release;
const pix={copyPaste:'0002010102122600000000000000000053039865802BR6304ABCD',grossCents:1990,expiresAt:new Date(clock+60000).toISOString()};
const reply=(state,extra={})=>({source:'studio_premium_checkout_candidate_v1',state,...extra});
const deps={currentAccount:()=>account,orderId,now:()=>clock,invoke:async(body,owner,options)=>{
 assert.equal(options.sessionGuard(),true);calls.push([body,owner]);
 if(mode==='delay')await new Promise(ok=>release=ok);
 if(mode==='lost')throw Error('timeout');
 if(mode==='invalid')return reply('payable',{pix:{...pix,grossCents:-1}});
 if(mode==='paid')return reply('not_payable');
 if(['payment_confirmed','access_active','access_expired','held','reversed'].includes(mode))return reply(mode);
 return body.action==='request'?reply('recover'):reply('payable',{pix});
}};
const disabled=createPremiumCheckoutClient(deps);await assert.rejects(disabled.recover(),{code:'LOGIN_REQUIRED'});assert.equal(calls.length,0);
const c=createPremiumCheckoutClient({...deps,enabled:true});
await assert.rejects(c.request(),{code:'CONFIRM_REQUIRED'});assert.equal(calls.length,0);
await c.request({confirmed:true});assert.deepEqual(calls,[[{action:'request',orderId},a],[{action:'recover',orderId},a]]);
assert.deepEqual(c.getState().pix,pix);assert.equal(c.getState().attempted,true);
await assert.rejects(c.request({confirmed:true}),{code:'RECOVER_ONLY'});
clock+=60001;assert.equal(c.getState().pix,null);assert.equal(c.getState().state,'expired');
clock-=60001;mode='paid';await c.recover();assert.equal(c.getState().state,'not_payable');assert.equal(c.getState().pix,null);
for(const next of ['payment_confirmed','access_active','access_expired','held','reversed']){
 mode=next;await c.recover();assert.equal(c.getState().state,next);assert.equal(c.getState().pix,null);await assert.rejects(c.request({confirmed:true}),{code:'RECOVER_ONLY'});
}
mode='invalid';await assert.rejects(c.recover(),{code:'UNAVAILABLE'});assert.equal(c.getState().pix,null);
mode='normal';await c.recover();assert.ok(c.getState().pix);
mode='delay';const oldLogin=c.recover();account={id:a,verified:true,sessionKey:'generation-2'};
assert.equal(c.getState().pix,null);release();await assert.rejects(oldLogin,{code:'ACCOUNT_CHANGED'});assert.equal(c.getState().state,'idle');
account={id:a,verified:true};await assert.rejects(c.recover(),{code:'LOGIN_REQUIRED'});
account={id:a,verified:true,sessionKey:'generation-3'};
mode='delay';const inFlight=c.recover();account={id:b,verified:true,sessionKey:'generation-b'};c.getState();release();await assert.rejects(inFlight,{code:'ACCOUNT_CHANGED'});assert.equal(c.getState().actor,b);assert.equal(c.getState().pix,null);
mode='lost';await assert.rejects(c.request({confirmed:true}));assert.equal(c.getState().attempted,true);await assert.rejects(c.request({confirmed:true}),{code:'RECOVER_ONLY'});
mode='normal';await c.recover();assert.ok(c.getState().pix);c.dispose();assert.equal(c.getState().pix,null);await assert.rejects(c.recover(),{code:'LOGIN_REQUIRED'});
console.log('STUDIO_PREMIUM_CHECKOUT_CLIENT_OK: explicit confirmation, single issuance attempt, recovery only, expiry, session fence, invalid DTO and disposal');


 // The future customer transport must never turn recovery into issuance.
 const {createStudioCheckoutTransport}=await import('../scripts/studio-premium-checkout-transport-v1.mjs');
 let login={id:a,verified:true,sessionKey:'generation-1'},available=true,guard=true,hold=false,unblock;
 const sent=[];
 const transportDeps={orderId,available:()=>available,currentAccount:()=>login,liveInvoke:async(name,body,options)=>{
  assert.equal(name,'studio-premium-checkout');
  if(hold)await new Promise(ok=>unblock=ok);
  if(!options.sessionGuard())throw Error('stale before dispatch');
  sent.push(body);return reply('not_payable');
 }};
 const closed=createStudioCheckoutTransport(transportDeps);
 assert.equal(closed.currentAccount(),null);
 await assert.rejects(closed.invoke({action:'recover',orderId},a,{sessionGuard:()=>true}),{code:'ACCOUNT_CHANGED'});
 const transport=createStudioCheckoutTransport({...transportDeps,enabled:true});
 const options={sessionGuard:()=>guard};
 await assert.rejects(transport.invoke({action:'request',orderId},a,options),{code:'ISSUANCE_DISABLED'});
 await assert.rejects(transport.invoke({action:'recover',orderId:b},a,options),{code:'INVALID_REQUEST'});
 await assert.rejects(transport.invoke({action:'recover',orderId,amount:1},a,options),{code:'INVALID_REQUEST'});
 await assert.rejects(transport.invoke({action:'recover',orderId},b,options),{code:'ACCOUNT_CHANGED'});
 assert.equal(sent.length,0);
 assert.deepEqual(await transport.invoke({action:'recover',orderId},a,options),reply('not_payable'));
 hold=true;const delayed=transport.invoke({action:'recover',orderId},a,options);
 login={...login,sessionKey:'generation-2'};unblock();await assert.rejects(delayed,{code:'ACCOUNT_CHANGED'});
 assert.equal(sent.length,1);
 hold=false;
 const issuance=createStudioCheckoutTransport({...transportDeps,enabled:true,issuanceEnabled:true});
 await issuance.invoke({action:'request',orderId},a,options);assert.equal(sent.at(-1).action,'request');
 available=false;assert.equal(issuance.currentAccount(),null);available=true;
 transport.dispose();assert.equal(transport.currentAccount(),null);
 issuance.dispose();
 console.log('STUDIO_PREMIUM_CHECKOUT_TRANSPORT_OK: closed default, recovery-only, fixed order, pre-send guard and explicit issuance opt-in');


 // Candidate server catalog/intent: only a trusted approved offer, explicit
 // consent and the owner from Auth. The fixture cannot reach a PSP.
 {
 const {createStudioPremiumCatalogHandler}=await import('../supabase/functions/_shared/studio-premium-catalog-api-candidate-v1.mjs');
 const approved={id:'10000000-0000-4000-8000-000000000004',product_key:'studio_extra_projects',policy_version:'fixture-v1',terms_version:'fixture-terms',price_cents:1990,duration_days:30};
 const requestId='10000000-0000-4000-8000-000000000005';
 let row=null,invocations=[];
 const options={authenticate:async token=>token==='a'?{id:a,is_anonymous:false,email:'owner@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z'}:null,quota:async owner=>assert.equal(owner,a),loadApprovedOffer:async()=>row,createIntent:async args=>{invocations.push(args);return orderId;}};
 const post=async(handler,body,token='a',origin='https://tamao.com.br')=>{
  const res=await handler(new Request('https://fixture.invalid/catalog',{method:'POST',headers:{Authorization:'Bearer '+token,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}));
  assert.equal(res.headers.get('cache-control'),'private, no-store');
  return {status:res.status,data:await res.json()};
 };
 const closed=createStudioPremiumCatalogHandler(options);
 assert.equal((await post(closed,{action:'catalog'})).status,503);
 const reader=createStudioPremiumCatalogHandler({...options,enabled:true});
 assert.deepEqual((await post(reader,{action:'catalog'})).data,{source:'studio_premium_catalog_candidate_v1',offer:null,intentAvailable:false});
 row=approved;
 const catalog=(await post(reader,{action:'catalog'})).data;
 assert.deepEqual(catalog,{source:'studio_premium_catalog_candidate_v1',offer:{id:approved.id,productKey:'studio_extra_projects',policyVersion:'fixture-v1',termsVersion:'fixture-terms',grossCents:1990,durationDays:30,currency:'BRL'},intentAvailable:false});
 const intent={action:'intent',offerId:approved.id,policyVersion:approved.policy_version,termsVersion:approved.terms_version,requestId,termsAccepted:true};
 assert.equal((await post(reader,intent)).status,503);
 const writer=createStudioPremiumCatalogHandler({...options,enabled:true,intentEnabled:true});
 assert.equal((await post(writer,intent,'bad')).status,401);
 assert.equal((await post(writer,intent,'a','https://evil.invalid')).status,403);
 assert.equal((await post(writer,{...intent,ownerId:b})).status,400);
 assert.equal((await post(writer,{...intent,priceCents:1})).status,400);
 assert.equal((await post(writer,{...intent,termsAccepted:false})).status,400);
 assert.equal((await post(writer,{...intent,termsVersion:'old'})).status,409);
 row={...approved,product_key:'studio_page_insights'};
 assert.equal((await post(writer,{action:'catalog'})).status,503);
 assert.equal(invocations.length,0);
 row=approved;
 assert.equal((await post(writer,{action:'catalog'})).data.intentAvailable,true);
 for(let i=0;i<2;i++)assert.deepEqual((await post(writer,intent)).data,{source:'studio_premium_catalog_candidate_v1',state:'intent_created',orderId});
 assert.deepEqual(invocations,[{p_owner:a,p_key:requestId,p_offer:approved.id,p_terms:approved.terms_version},{p_owner:a,p_key:requestId,p_offer:approved.id,p_terms:approved.terms_version}]);
 console.log('STUDIO_PREMIUM_CATALOG_INTENT_OK: closed default, approved offer only, authenticated ownership, explicit versioned consent, exact replay arguments, no Pix or entitlement');
 }


 {
 const {createStudioPremiumCatalogClient}=await import('../scripts/studio-premium-catalog-client-v1.mjs');
 const offer={id:'10000000-0000-4000-8000-000000000004',productKey:'studio_extra_projects',policyVersion:'fixture-v1',termsVersion:'fixture-terms',grossCents:1990,durationDays:30,currency:'BRL'};
 const source='studio_premium_catalog_candidate_v1',key='10000000-0000-4000-8000-000000000005';
 let login={id:a,verified:true,sessionKey:'1'},mode='normal',release,requests=[],keys=0;
 const deps={currentAccount:()=>login,requestId:()=>{keys++;return key;},invoke:async(body,owner,options)=>{
  assert.equal(options.sessionGuard(),true);requests.push([body,owner]);
  if(mode==='delay')await new Promise(ok=>release=ok);
  if(body.action==='catalog')return {source,offer:mode==='empty'?null:mode==='invalid'?{...offer,grossCents:-1}:offer,intentAvailable:mode!=='empty'};
  if(mode==='changed')throw Object.assign(Error('changed'),{code:'OFFER_CHANGED'});
  if(mode==='exists')throw Object.assign(Error('exists'),{code:'ORDER_EXISTS'});
  if(mode==='lost')throw Error('lost acknowledgement');
  return {source,state:'intent_created',orderId};
 }};
 const off=createStudioPremiumCatalogClient(deps);await assert.rejects(off.load(),{code:'LOGIN_REQUIRED'});assert.equal(requests.length,0);
 const client=createStudioPremiumCatalogClient({...deps,enabled:true});
 mode='empty';await client.load();assert.equal(client.getState().state,'empty');
 mode='invalid';await assert.rejects(client.load(),{code:'UNAVAILABLE'});assert.equal(client.getState().offer,null);
 mode='normal';await client.load();assert.deepEqual(client.getState().offer,offer);
 await assert.rejects(client.begin({displayedOffer:offer}),{code:'CONFIRM_REQUIRED'});
 await assert.rejects(client.begin({displayedOffer:{...offer,grossCents:1},termsAccepted:true}),{code:'OFFER_CHANGED'});
 assert.equal(keys,0);
 mode='lost';await assert.rejects(client.begin({displayedOffer:offer,termsAccepted:true}));assert.equal(client.getState().hasRetry,true);
 await assert.rejects(client.load(),{code:'RECOVER_ONLY'});
 await assert.rejects(client.begin({displayedOffer:offer,termsAccepted:true}),{code:'RECOVER_ONLY'});
 const original=requests.at(-1);mode='normal';await client.retry();assert.deepEqual(requests.at(-1),original);assert.equal(keys,1);
 assert.equal(client.getState().orderId,orderId);assert.equal(client.getState().intentAvailable,false);
 await assert.rejects(client.begin({displayedOffer:offer,termsAccepted:true}),{code:'RECOVER_ONLY'});
 login={...login,sessionKey:'2'};assert.equal(client.getState().orderId,null);await client.load();
 mode='changed';await assert.rejects(client.begin({displayedOffer:offer,termsAccepted:true}),{code:'OFFER_CHANGED'});
 assert.equal(client.getState().hasRetry,false);assert.equal(client.getState().offer,null);
 mode='normal';await client.load();mode='exists';await assert.rejects(client.begin({displayedOffer:offer,termsAccepted:true}),{code:'ORDER_EXISTS'});
 assert.equal(client.getState().state,'order_exists');assert.equal(client.getState().hasRetry,false);assert.equal(client.getState().offer,null);
 mode='normal';await client.load();mode='delay';const old=client.begin({displayedOffer:offer,termsAccepted:true});
 login={...login,sessionKey:'3'};assert.equal(client.getState().hasRetry,false);release();await assert.rejects(old,{code:'ACCOUNT_CHANGED'});
 assert.equal(client.getState().orderId,null);assert.equal(client.getState().offer,null);
 client.dispose();await assert.rejects(client.load(),{code:'LOGIN_REQUIRED'});
 console.log('STUDIO_PREMIUM_CATALOG_CLIENT_OK: exact displayed offer, explicit consent, identical retry, no duplicate intent, changed offer and stale session');
 }


 {
 const {createStudioPremiumCatalogHandler}=await import('../supabase/functions/_shared/studio-premium-catalog-api-candidate-v1.mjs');
 const rows=Array.from({length:11},(_,i)=>({id:'10000000-0000-4000-8000-'+String(20-i).padStart(12,'0'),createdAt:'2026-01-01T00:00:00.123'+String(999-i).padStart(3,'0')+'Z',productKey:'studio_extra_projects',grossCents:1990,durationDays:30,state:'awaiting_payment',ownerId:a}));
 let result=rows,readCount=0;
 const deps={enabled:true,authenticate:async()=>({id:a,is_anonymous:false,email:'owner@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z'}),quota:async()=>{},loadHistory:async(owner,cursor,limit)=>{assert.equal(owner,a);assert.equal(limit,11);readCount++;return result;}};
 const send=async(handler,body)=>{const res=await handler(new Request('https://fixture.invalid/catalog',{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:res.status,data:await res.json()};};
 const closed=createStudioPremiumCatalogHandler(deps),reader=createStudioPremiumCatalogHandler({...deps,historyEnabled:true});
 assert.equal((await send(closed,{action:'history',cursor:null})).status,503);assert.equal(readCount,0);
 const first=await send(reader,{action:'history',cursor:null});assert.equal(first.status,200);assert.equal(first.data.orders.length,10);
 assert.equal(first.data.nextCursor.createdAt,rows[9].createdAt);assert.equal(first.data.nextCursor.id,rows[9].id);
 assert.ok(first.data.orders.every(r=>!Object.hasOwn(r,'ownerId')));
 result=[rows[10]];const next=await send(reader,{action:'history',cursor:first.data.nextCursor});assert.equal(next.status,200);assert.equal(next.data.orders.length,1);assert.equal(next.data.nextCursor,null);
 result=[rows[9]];assert.equal((await send(reader,{action:'history',cursor:first.data.nextCursor})).status,503);
 result=[rows[0],rows[0]];assert.equal((await send(reader,{action:'history',cursor:null})).status,503);
 result=[{...rows[0],state:'paid'}];assert.equal((await send(reader,{action:'history',cursor:null})).status,503);
 console.log('STUDIO_PREMIUM_HISTORY_PAGE_OK: separate gate, bounded pages, exact microsecond cursor, no internal owner fields or invalid states');
 }

{
 const {createStudioPremiumTermsResolver}=await import('../scripts/studio-premium-terms-resolver-v1.mjs');
 const offer={id:'10000000-0000-4000-8000-000000000004',productKey:'studio_extra_projects',policyVersion:'fixture-policy',termsVersion:'fixture-terms',grossCents:490,durationDays:30,currency:'BRL'};
 const text='Condições exclusivamente de teste — não constituem oferta.';
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
 const closed=createStudioPremiumTermsResolver();assert.equal(await closed(offer.termsVersion,offer),null);
 const approval={offer:{...offer},text,sha256};
 const resolve=createStudioPremiumTermsResolver({approval});
 assert.deepEqual(await resolve(offer.termsVersion,offer),{version:offer.termsVersion,text});
 for(const change of [{grossCents:491},{durationDays:31},{policyVersion:'other'},{termsVersion:'other'},{id:'10000000-0000-4000-8000-000000000005'},{currency:'USD'},{extra:true}])assert.equal(await resolve(offer.termsVersion,{...offer,...change}),null);
 assert.equal(await resolve('other',offer),null);
 assert.equal(await createStudioPremiumTermsResolver({approval:{...approval,text:text+' alterado'}})(offer.termsVersion,offer),null);
 assert.throws(()=>createStudioPremiumTermsResolver({approval:{...approval,sha256:'invalid'}}),/INVALID/);
 approval.offer.grossCents=1;approval.text='changed';
 assert.deepEqual(await resolve(offer.termsVersion,offer),{version:offer.termsVersion,text});
 console.log('STUDIO_PREMIUM_TERMS_RESOLVER_OK: closed default, exact commercial binding, SHA-256 and immutable approval snapshot');
}

{
 const {assessStudioPilotEconomics}=await import('../scripts/studio-premium-pilot-economics-v1.mjs');
 const sample={grossCents:490,realizedNetCents:485,taxReserveCents:30,variableCostCents:50,refundReserveCents:20,inviterBps:500,minContributionCents:300};
 const result=assessStudioPilotEconomics(sample);
 assert.equal(result.valid,true);assert.equal(result.poolMicrocents,48500000);assert.equal(result.directCents,24);assert.equal(result.reserveCents,100);assert.equal(result.contributionMicrocents,312500000);assert.equal(result.economicPass,true);assert.equal(result.activationAuthorized,false);
 assert.equal(assessStudioPilotEconomics({...sample,minContributionCents:313}).economicPass,false);
 assert.equal(assessStudioPilotEconomics({...sample,variableCostCents:500}).economicPass,false);
 assert.equal(assessStudioPilotEconomics({...sample,inviterBps:0}).directCents,0);
 for(const patch of [{realizedNetCents:491},{taxReserveCents:undefined},{refundReserveCents:-1},{variableCostCents:1.5},{inviterBps:501},{minContributionCents:0}])assert.equal(assessStudioPilotEconomics({...sample,...patch}).valid,false);
 assert.equal(assessStudioPilotEconomics().economicPass,false);
 console.log('STUDIO_PREMIUM_ECONOMICS_OK: explicit reserves, pool in microcents, rounded direct award, margin threshold, no activation');
}
