// S4 candidate: bind an authenticated owner's order to the verified seller.
// No provider POST, no offer selection, no authorization from client fields.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const seller=x=>typeof x==='string'&&/^[1-9][0-9]{3,19}$/.test(x);
const state=kind=>Object.freeze({kind});
/** @param {{enabled?:boolean,loadOrder:(args:{p_order:string,p_owner:string})=>Promise<any>,verifyAccount:()=>Promise<any>,anchor:(args:{p_order:string,p_owner:string,p_seller:string})=>Promise<any>,loadContext:(args:{p_order:string,p_owner:string})=>Promise<any>}} options */
export function createStudioPremiumAnchorAdapter({enabled=false,loadOrder,verifyAccount,anchor,loadContext}){
 return async ({orderId,ownerId}={})=>{
  if(enabled!==true)return state('disabled');
  if(!uuid(orderId)||!uuid(ownerId))return state('review');
  const args={p_order:orderId,p_owner:ownerId};
  const order=await loadOrder(args);
  if(!order||order.id!==orderId||order.ownerId!==ownerId||order.productKey!=='studio_extra_projects')return state('review');
  const created=Date.parse(order.createdAt),now=Date.now();
  if(!Number.isFinite(created)||created>now)return state('review');
  if(created+86400000<=now+60000)return state('expired');
  const verified=await verifyAccount();
  const id=verified?.account?.sellerId;
  if(verified?.kind!=='verified'||verified.account.verifiedPlatform!==true||!seller(id))return state('review');
  const expected='tamao-studio-premium-'+orderId.replaceAll('-','');
  // Anchor RPC checks owner and database checkout gate independently.
  // A conflicting seller or ambiguous result must stop issuance.
  const reference=await anchor({...args,p_seller:id});
  if(reference!==expected)return state('review');
  const context=await loadContext(args),e=context?.expected;
  if(!e||e.id!==orderId||e.ownerId!==ownerId||e.productKey!==order.productKey||e.sellerId!==id||e.reference!==expected)return state('review');
  return state('ready');
 };
}
