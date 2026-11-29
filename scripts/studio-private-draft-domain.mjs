// Candidate domain for authenticated Studio drafts. No I/O, no service secrets.
import {validateDocument} from './studio-document-v1.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED=new Set(['admin','api','login','conta','studio','tamao','privacidade','termos','suporte','configuracoes','novo','editar','assets','index','sitemap','robots','denunciar']);
const clone=d=>validateDocument(d);
function fail(code){throw Object.assign(new Error(code),{code});}
function id(value){if(typeof value!=='string'||!UUID.test(value))fail('INVALID_ID');return value.toLowerCase();}
function actorId(actor){if(!actor||actor.is_anonymous!==false||typeof actor.email_confirmed_at!=='string'||!Number.isFinite(Date.parse(actor.email_confirmed_at)))fail('LOGIN_REQUIRED');return id(actor.id);}
function slug(value){if(typeof value!=='string'||value.length<4||value.length>48||!SLUG.test(value)||RESERVED.has(value))fail('INVALID_SLUG');return value;}
function revision(value){if(!Number.isSafeInteger(value)||value<1||value>=Number.MAX_SAFE_INTEGER)fail('INVALID_REVISION');return value;}
function own(row,actor){if(!row||row.owner_id!==actorId(actor))fail('NOT_FOUND');}
function requireRevision(row,expected){if(row.revision!==revision(expected))fail('REVISION_CONFLICT');}
export function createDraft(actor,request,documentId){
 const owner=id(actorId(actor));const doc=clone(request.document);
 return {id:id(documentId),owner_id:owner,slug:slug(request.slug),revision:1,draft:doc,published:null};
}
export function applyDraftMutation(row,actor,request){
 own(row,actor);requireRevision(row,request.expectedRevision);
 const base={...row,revision:row.revision+1};
 switch(request.action){
  case 'save':return {...base,draft:clone(request.document)};
  case 'publish':
   if(request.confirmPublic!==true)fail('PUBLIC_CONFIRMATION_REQUIRED');
   return {...base,published:{document:clone(row.draft),source_revision:row.revision,indexable:false}};
  case 'unpublish':return {...base,published:null};
  default:fail('INVALID_ACTION');
 }
}
export function ownerView(row,actor){
 own(row,actor);return {id:row.id,slug:row.slug,revision:row.revision,draft:clone(row.draft),isPublished:row.published!==null,publishedRevision:row.published?.source_revision??null};
}
export function publicView(row,requestedSlug){
 if(!row||row.slug!==requestedSlug||!row.published)return null;
 return {slug:row.slug,document:clone(row.published.document),indexable:false};
}
// Database implementation must enforce ownership, uniqueness, quota and CAS
// in a single transaction. Never treat a client-supplied row or actor as trusted.
