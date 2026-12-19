// Server-side candidate only: no route, RPC write, order, charge or entitlement.
// Use a trusted server policy and the canonical approved-catalog adapter.
// This is a bounded economic review, not a binding quote or authorization.
import {studioBundleTerms} from './studio-bundle-commercial-policy-v1.mjs';
import {quoteBundle} from '../../../scripts/studio-money-v1.mjs';
import {studioSectorDeliverySpec} from './studio-sector-delivery-registry-candidate-v1.mjs';

export const STUDIO_BUNDLE_MAX_LINES=20;
const fault=code=>Object.assign(Error(code),{code});
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const version=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(x);
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));

export async function inspectStudioBundle(request,{catalog,ready,policy}={}){
 if(!exact(request,['productKeys'])||!Array.isArray(request.productKeys)||
    request.productKeys.length<2||request.productKeys.length>STUDIO_BUNDLE_MAX_LINES||
    new Set(request.productKeys).size!==request.productKeys.length||
    request.productKeys.some(k=>typeof k!=='string'||!/^studio_(micro|planner|suite)_[a-z0-9_]+$/.test(k)||!studioSectorDeliverySpec(k)))throw fault('BUNDLE_INVALID_SELECTION');
 if(typeof catalog?.loadApprovedPresentation!=='function'||typeof ready!=='function'||
    !exact(policy,['version','costs','overrides','tiers'])||!version(policy.version))throw fault('BUNDLE_POLICY_UNAVAILABLE');
 // Snapshot configuration before awaiting catalog reads.
 const trusted=structuredClone(policy);
 const keys=[...request.productKeys].sort(),products=[],proofs=new Map(),ids=new Set();
 for(const key of keys){
  const spec=studioSectorDeliverySpec(key);
  if(await ready(key)!==true)throw fault('BUNDLE_OFFER_UNAVAILABLE');
  const presentation=await catalog.loadApprovedPresentation(key);
  const o=presentation?.offer,t=presentation?.terms;
  const priceOk=spec.kind==='extra'?[190,290,390,490].includes(o?.grossCents):o?.grossCents===(spec.kind==='suite'?590:290);
  if(!o||!t||o.productKey!==key||!uuid(o.id)||ids.has(o.id)||o.currency!=='BRL'||o.durationDays!==30||
     !version(o.policyVersion)||!version(o.termsVersion)||t.version!==o.termsVersion||!hex(t.sha256)||!priceOk)throw fault('BUNDLE_OFFER_UNAVAILABLE');
  ids.add(o.id);
  products.push({key,kind:spec.kind,cents:o.grossCents});
  proofs.set(key,Object.freeze({offerId:o.id,policyVersion:o.policyVersion,termsVersion:o.termsVersion,approvalSha256:t.sha256,durationDays:o.durationDays}));
 }
 // A discount is modeled only from trusted policy; no discount comes from
 // request fields. Even a passing study never enables money movement.
 const q=quoteBundle(products,keys,trusted.costs,trusted.overrides,trusted.tiers);
 const lines=q.lines.map(line=>Object.freeze({...line,...proofs.get(line.key)}));
 return Object.freeze({...q,lines:Object.freeze(lines),policyVersion:trusted.version,bundleTerms:await studioBundleTerms(),currency:'BRL',chargeAllowed:false,activationAuthorized:false});
}
