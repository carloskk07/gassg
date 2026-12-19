// Pure state-machine model for isolated tests; NOT a database transaction, financial operation, authorization or actual delivery.
export function planMicroReservationTransition(state,command){
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
 const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const hash=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
 const fields=['requestId','units','state','digest'];
 if(!exact(state,['grantId','limit','version','entries'])||!uuid(state.grantId)||!integer(state.limit,1,100)||!integer(state.version,0,1000000)||!Array.isArray(state.entries)||state.entries.length>1000)throw Error('INVALID_STATE');
 const seen=new Set();let reserved=0,consumed=0;
 for(const e of state.entries){
  if(!exact(e,fields)||!uuid(e.requestId)||seen.has(e.requestId)||!integer(e.units,1,state.limit)||!['reserved','completed','released'].includes(e.state)||(e.state==='completed'?!hash(e.digest):e.digest!==null))throw Error('INVALID_ENTRY');
  seen.add(e.requestId);if(e.state==='reserved')reserved+=e.units;if(e.state==='completed')consumed+=e.units;
 }
 if(reserved+consumed>state.limit)throw Error('INVALID_BALANCE');
 const copy=entries=>Object.freeze(entries.map(e=>Object.freeze({...e})));
 const result=(status,entries=state.entries,changed=false)=>{const next=Object.freeze({grantId:state.grantId,limit:state.limit,version:state.version+(changed?1:0),entries:copy(entries)});return Object.freeze({status,changed,next,remaining:next.limit-next.entries.filter(e=>e.state!=='released').reduce((n,e)=>n+e.units,0)});};
 if(!exact(command,['action','grantId','requestId','units','expectedVersion','evidence','digest'])||!['reserve','complete','release'].includes(command.action)||command.grantId!==state.grantId||!uuid(command.requestId)||!integer(command.units,1,state.limit)||!integer(command.expectedVersion,0,1000000)||!['eligible','denied','internal_release'].includes(command.evidence)||(command.action==='complete'?!hash(command.digest):command.digest!==null))return result('invalid_command');
 // Evidence is a synthetic fixture input, not a permission token. Production must recheck trusted evidence atomically.
 if(command.action==='release'?command.evidence!=='internal_release':command.evidence!=='eligible')return result('denied');
 const old=state.entries.find(e=>e.requestId===command.requestId);
 if(old&&old.units!==command.units)return result('idempotency_conflict');
 if(old&&command.action==='reserve')return result(old.state==='reserved'?'already_reserved':old.state==='completed'?'already_completed':'already_released');
 if(old&&command.action==='complete'&&old.state==='completed')return result(old.digest===command.digest?'already_completed':'idempotency_conflict');
 if(old&&command.action==='release'&&old.state==='released')return result('already_released');
 if(command.expectedVersion!==state.version)return result('stale_version');
 if(state.version===1000000)return result('version_limit');
 if(command.action==='reserve'){
  if(old)return result('invalid_transition');
  if(state.entries.length>=1000)return result('history_limit');
  if(command.units>state.limit-consumed-reserved)return result('insufficient_units');
  return result('reserved',[...state.entries,{requestId:command.requestId,units:command.units,state:'reserved',digest:null}],true);
 }
 if(!old||old.state!=='reserved')return result('invalid_transition');
 const terminal=command.action==='complete'?'completed':'released';
 return result(terminal,state.entries.map(e=>e.requestId===old.requestId?{...e,state:terminal,digest:command.digest}:e),true);
}
