// Pure moderation contract for future transactional RPCs. Not an authority
// or persistence layer: the server must independently verify identity/role,
// take a row lock and enforce exact revision before any transition.
import {validateDocument} from './studio-document-v1.mjs';
import {publicSlug,projectApprovedSnapshot} from './studio-hosted-public-v1.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fail=code=>{throw Object.assign(Error(code),{code});};
const id=x=>typeof x==='string'&&UUID.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=1&&x<Number.MAX_SAFE_INTEGER;
const verified=a=>id(a?.id)&&a.is_anonymous===false&&typeof a.email_confirmed_at==='string'&&Number.isFinite(Date.parse(a.email_confirmed_at));
function owned(row,actor,expectedRevision){
 if(!verified(actor))fail('LOGIN_REQUIRED');
 if(!row||!id(row.id)||row.owner_id!==actor.id)fail('NOT_FOUND');
 if(!rev(expectedRevision)||row.revision!==expectedRevision)fail('REVISION_CONFLICT');
}
export function submitForReview(row,actor,{expectedRevision,confirmPublic}){
 owned(row,actor,expectedRevision);
 if(confirmPublic!==true)fail('PUBLIC_CONFIRMATION_REQUIRED');
 if(!publicSlug(row.slug))fail('INVALID_SLUG');
 if(row.moderation?.status==='blocked')fail('PUBLICATION_BLOCKED');
 const snapshot=validateDocument(row.draft);
 // Withdraw earlier approval when replacing it. No unreviewed updates are visible.
 return {...row,revision:row.revision+1,moderation:{status:'pending',publishedRevision:expectedRevision,approvedRevision:null,publishedDocument:snapshot,withdrawn:false}};
}
export function moderateSnapshot(row,authority,{documentId,expectedRevision,snapshotRevision,decision}){
 if(authority?.canModerateStudio!==true||!id(authority.id))fail('ADMIN_ACCESS_DENIED');
 if(!row||row.id!==documentId)fail('NOT_FOUND');
 if(row.owner_id===authority.id)fail('SELF_APPROVAL_DENIED');
 if(!rev(expectedRevision)||row.revision!==expectedRevision)fail('REVISION_CONFLICT');
 const m=row.moderation;
 if(!m||m.status!=='pending'||m.withdrawn!==false||m.publishedRevision!==snapshotRevision)fail('REVIEW_STALE');
 if(!['approve','reject'].includes(decision))fail('INVALID_DECISION');
 return {...row,revision:row.revision+1,moderation:{...m,status:decision==='approve'?'approved':'rejected',approvedRevision:decision==='approve'?snapshotRevision:null}};
}
export function withdrawPublication(row,actor,{expectedRevision}){
 owned(row,actor,expectedRevision);
 if(row.moderation?.status==='blocked')return {...row,revision:row.revision+1,moderation:{status:'blocked',publishedRevision:null,approvedRevision:null,publishedDocument:null,withdrawn:true}};
 return {...row,revision:row.revision+1,moderation:{status:'withdrawn',publishedRevision:null,approvedRevision:null,publishedDocument:null,withdrawn:true}};
}
export function blockPublication(row,authority,{documentId,expectedRevision}){
 if(authority?.canModerateStudio!==true||!id(authority.id))fail('ADMIN_ACCESS_DENIED');
 if(!row||row.id!==documentId)fail('NOT_FOUND');
 if(!rev(expectedRevision)||row.revision!==expectedRevision)fail('REVISION_CONFLICT');
 return {...row,revision:row.revision+1,moderation:{status:'blocked',publishedRevision:null,approvedRevision:null,publishedDocument:null,withdrawn:true}};
}
export function publicFromModeratedRow(row,slug){return row?.moderation?projectApprovedSnapshot({slug:row.slug,...row.moderation},slug):null;}
