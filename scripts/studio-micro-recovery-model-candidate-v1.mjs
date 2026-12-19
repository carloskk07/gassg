// Synthetic recovery decision model only. Never treat a browser report as trusted proof or mutate a real grant.
export function assessMicroRecovery(snapshot,at){
 const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
 const time=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v?Date.parse(v):NaN;
 const hex=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
 const reply=(state,action='none')=>Object.freeze({state,action,requiresAtomicRecheck:action!=='none'});
 const now=time(at);
 if(!Number.isFinite(now)||!exact(snapshot,['grantId','requestId','version','units','state','leaseUntil','workerFence','receiptState','delivery'])||!uuid(snapshot.grantId)||!uuid(snapshot.requestId)||!Number.isSafeInteger(snapshot.version)||snapshot.version<0||!Number.isSafeInteger(snapshot.units)||snapshot.units<1||snapshot.units>100||!['reserved','completed','released'].includes(snapshot.state)||!Number.isSafeInteger(snapshot.workerFence)||snapshot.workerFence<1||!Number.isFinite(time(snapshot.leaseUntil))||!['eligible','held','reversed','unknown'].includes(snapshot.receiptState))return reply('review_required');
 const s=snapshot;
 if(s.state==='completed'||s.state==='released')return reply('terminal');
 if(now<time(s.leaseUntil))return reply('lease_active');
 const d=s.delivery;
 // Absence of a delivery record alone is NOT proof nothing was delivered.
 if(!exact(d,['grantId','requestId','workerFence','status','digest','verified','workerStopped'])||d.grantId!==s.grantId||d.requestId!==s.requestId||d.workerFence!==s.workerFence||d.verified!==true||d.workerStopped!==true||!['not_delivered','delivered','unknown'].includes(d.status))return reply('review_required');
 if(d.status==='unknown')return reply('review_required');
 if(d.status==='delivered'){
  if(!hex(d.digest))return reply('review_required');
  if(s.receiptState!=='eligible')return reply('review_required');
  return reply('completion_candidate','complete');
 }
 if(d.digest!==null)return reply('review_required');
 // A verified fenced stop with no delivery may restore units; this is NOT a refund or permission to reuse a held grant.
 return reply('release_candidate','release');
}
