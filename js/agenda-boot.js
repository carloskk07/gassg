/* Minimal, CSP-safe shell for TAMÃO Agenda; no storefront bootstrap needed. */
const BRL=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function route(){return 'agenda';}
function shell(content){return '<main id="tamao-main">'+content+'</main>';}
// Keep the directory in this document when a visitor compares agendas.
// Only the public URL is pushed. Free text and contact fields never enter history.
let agendaListing=null;
function agendaFromResults(){
 return !!agendaListing&&agendaListing.slug===agendaSlug()&&history.state?.agendaResult===agendaListing.slug;
}
function agendaHandleLink(event){
 if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.button>0)return;
 const link=event.target.closest?.('#app a[href]');
 if(!link||link.target||link.hasAttribute('download'))return;
 const s=agendaRuntime;
 if(link.matches('.agenda-directory-card')){
  if(s.busy||s.phase!=='ready'||s.ownerMode||s.page||agendaSlug()||
     !/^\/agenda\/?$/.test(location.pathname)||location.search)return;
  const row=s.directory[Number(link.dataset.agendaIndex)];
  if(!row||link.href!==agendaShareLink(row.slug))return;
  const pos={slug:row.slug,y:window.scrollY};
  try{history.pushState({agendaResult:row.slug},'',new URL(link.href).pathname);}
  catch{return;}
  event.preventDefault();
  agendaListing=pos;
  s.error='';s.notice='';s.rescheduleId='';
  render();
  window.scrollTo(0,0);
  return;
 }
 if(link.matches('.agenda-back-results')&&agendaFromResults()){
  event.preventDefault();
  history.back();
  return;
 }
 // In-page sections must not add intermediate Back stops or reset form fields.
 if(link.closest('.agenda-premium')&&link.getAttribute('href').startsWith('#')){
  const section=document.getElementById(link.hash.slice(1));
  if(!section)return;
  event.preventDefault();
  try{history.replaceState(history.state,'',link.hash);}catch{}
  section.setAttribute('tabindex','-1');
  section.focus({preventScroll:true});
  section.scrollIntoView({block:'start'});
 }
}
function agendaRestoreListing(listing){
 const card=[...document.querySelectorAll('.agenda-directory-card')].find(a=>a.href===agendaShareLink(listing.slug));
 if(!card||agendaSlug())return;
 card.focus({preventScroll:true});
 window.scrollTo(0,listing.y);
 const bounds=card.getBoundingClientRect();
 if(bounds.top<0||bounds.bottom>window.innerHeight)card.scrollIntoView({block:'center'});
}

// Preserve only unsubmitted text on the same public profile and account.
// Wait-list contact details are separate and consent always needs a new check.
let agendaDraft=null;
function agendaFormFields(app,visit){
 const root=app.querySelector('.agenda-premium-book');
 if(!root)return;
 for(const input of root.querySelectorAll('input[name="email"],input[name="name"],input[name="phone"]')){
  const form=input.closest('.agenda-login')?'login':input.closest('.agenda-waitlist')?'waiting':'booking';
  visit(input,form+'-'+input.name);
 }
}
function agendaSaveFields(app,s){
 const profile=s.publicProfile,user=s.user?.id;
 if(!profile||!agendaSlug()||profile.slug!==agendaSlug()||s.rescheduleId||
    agendaDraft?.profile!==profile||agendaDraft.user!==user||s.notice&&s.notice!==agendaDraft.notice){
  agendaDraft=profile&&profile.slug===agendaSlug()&&!s.rescheduleId?{profile,user,notice:s.notice,fields:new Map()}:null;
  return;
 }
 agendaDraft.notice=s.notice;
 agendaFormFields(app,(input,key)=>agendaDraft.fields.set(key,input.value));
}
// Place a response next to the form that produced it, including after the
// confirmed appointment replaces the form with a refreshed calendar.
let agendaSubmission=null;
window.addEventListener('submit',event=>{
 const form=event.target,s=agendaRuntime;
 agendaSubmission=form.closest?.('.agenda-slot-picker')?{
  profile:s.publicProfile,user:s.user?.id,
  selector:form.matches('.agenda-login')?'.agenda-login':form.matches('.agenda-book-form')?'.agenda-book-form':'.agenda-waitlist form'
 }:null;
},true);
function agendaShowFeedback(app,s){
 const posted=agendaSubmission;
 if(!posted)return;
 if(posted.profile!==s.publicProfile||posted.user!==s.user?.id||!agendaSlug()){
  agendaSubmission=null;
  return;
 }
 const box=app.querySelector('.agenda-slot-picker');
 const note=app.querySelector('.agenda-standalone-profile > .agenda-error')||
  app.querySelector('.agenda-standalone-profile > .agenda-note');
 if(!box||!note)return;
 if(posted.message&&posted.message!==note.textContent){agendaSubmission=null;return;}
 const submit=box.querySelector(posted.selector+' button[type=submit]');
 if(submit)submit.before(note);
 else box.querySelector('.agenda-slot-grid').after(note);
 if(!posted.message){
  posted.message=note.textContent;
  note.scrollIntoView({block:'nearest'});
 }
}
function render(event){
 const app=document.getElementById('app');
 if(!app||typeof agendaPage!=='function')return;
 const s=agendaRuntime,slug=agendaSlug();
 const returning=event?.type==='popstate'&&!slug&&s.slug&&agendaListing?.slug===s.slug;
 if(returning||event?.type==='popstate'&&slug!==s.slug){
  s.error='';s.notice='';s.rescheduleId='';
 }
 const focused=app.contains(document.activeElement)?document.activeElement?.dataset?.agendaFocus:null;
 agendaSaveFields(app,s);
 app.innerHTML=agendaPage();
 if(agendaDraft)agendaFormFields(app,(input,key)=>{
  if(agendaDraft.fields.has(key))input.value=agendaDraft.fields.get(key);
 });
 agendaShowFeedback(app,s);
 if(focused){
  const control=[...app.querySelectorAll('[data-agenda-focus]')].find(el=>el.dataset.agendaFocus===focused);
  control?.focus({preventScroll:true});
 }
 agendaAfterRender();
 if(returning)requestAnimationFrame(()=>agendaRestoreListing(agendaListing));
}
window.addEventListener('click',agendaHandleLink);
// Cloudflare serves verified deep links through /agenda/?profissional=slug.
// Restore the professional's permanent short address in the current history
// entry without making a second request or changing booking ownership.
function agendaRestorePublishedVanity(){
 try{
  if(location.pathname!=='/agenda/')return false;
  const slug=String(new URLSearchParams(location.search).get('profissional')||'');
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>60)return false;
  const url=new URL(location.href);
  url.pathname='/agenda/'+slug+'/';url.searchParams.delete('profissional');
  history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  return true;
 }catch{return false}
}
agendaRestorePublishedVanity();
// The TAMÃO network stores first-touch hints in the same origin for 30 days.
// An Agenda appointment is not itself a paid referral event.
function agendaCaptureFirstTouchInvitation(){
 try{
  const code=String(new URLSearchParams(location.search).get('ref')||'').trim().toUpperCase();
  if(!/^[A-Z0-9]{5,40}$/.test(code))return false;
  const key='tamao-growth-first-ref-v1-226';
  const old=JSON.parse(localStorage.getItem(key)||'null');
  const active=String(old?.code||'').toUpperCase();
  if(/^[A-Z0-9]{5,40}$/.test(active)&&Number(old?.expiresAt)>Date.now())return false;
  localStorage.setItem(key,JSON.stringify({code,expiresAt:Date.now()+30*24*60*60*1000}));
  return true;
 }catch{return false}
}
agendaCaptureFirstTouchInvitation();
window.addEventListener('hashchange',render);
window.addEventListener('popstate',render);
// The standalone Agenda already owns this route; do not append #agenda to
// clean /agenda/estabelecimento URLs. Legacy #agenda links remain supported.
window.addEventListener('DOMContentLoaded',render);
