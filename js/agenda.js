/* TAMÃO Agenda: optional professional booking module; no payment processing. */
const agendaRuntime={
 phase:'idle',client:null,user:null,page:null,services:[],staff:[],depositSettings:[],hours:[],bookings:[],visits:null,mine:[],waiting:[],myWaiting:[],blocks:[],closedDays:[],dayClosed:false,
 slug:'',publicProfile:null,directory:[],directoryQuery:'',directoryTotal:0,directoryMode:'idle',directoryLoading:false,directoryLoadingMore:false,directoryError:'',directoryRequest:0,directoryTimer:null,ownerMode:false,accountMode:false,serviceId:'',staffId:'',rescheduleId:'',day:'',slots:[],paymentQuote:null,selectedStart:'',
 notice:'',error:'',busy:false,slotBusy:false,slotError:'',slotRequest:0,requestKey:'',epoch:0,authReady:false,qrOpen:false,qrBusy:false,advancedOpen:false,hoursOpen:false
};
const agendaUuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const agendaSlugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const agendaDays=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
function agendaRoute(){return route()==='agenda'&&!globalThis.adminPortalRequested?.()&&!globalThis.merchantPortalRequested?.();}
// Path URLs are canonical; legacy query/hash links continue resolving.
function agendaSlug(){
 const path=String(location.pathname||'');
 const match=/^\/agenda\/([a-z0-9-]+)\/?$/.exec(path);
 if(match)return agendaSlugPattern.test(match[1])&&match[1].length<=60?match[1]:'';
 const x=String(location.hash||'').split('?')[1]||'';
 try{
  const value=new URLSearchParams(x).get('profissional')||
   new URLSearchParams(location.search).get('profissional')||'';
  return agendaSlugPattern.test(value)&&value.length<=60?value:'';
 }catch{return '';}
}
function agendaShareLink(slug){
 if(!agendaSlugPattern.test(String(slug||''))||slug.length>60)return '';
 return 'https://tamao.com.br/agenda/'+encodeURIComponent(slug);
}
function agendaMoney(cents){return BRL.format(Math.max(0,Number(cents)||0)/100);}
function agendaPhotoUrl(path){
 if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(String(path||'')))return '';
 return CHAMA_BACKEND.url+'/storage/v1/object/public/tamao-discovery-photos/'+
  String(path).split('/').map(encodeURIComponent).join('/');
}
function agendaSafeSlug(str){
 return String(str||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().replace(/[^a-z0-9 -]/g,'').trim().replace(/\s+/g,'-')
  .replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,60);
}
function agendaToday(offset=0){
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
 const parts=Object.fromEntries(fmt.formatToParts(new Date(Date.now()+offset*86400000)).map(x=>[x.type,x.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
function agendaNextDay(day){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(day||''))||day>=agendaToday(30))return '';
 const next=new Date(day+'T12:00:00Z');
 if(!Number.isFinite(next.getTime()))return '';
 next.setUTCDate(next.getUTCDate()+1);
 const result=next.toISOString().slice(0,10);
 return result<=agendaToday(30)?result:'';
}
// Only the selected public slot is retained for email-link login; no contacts or tokens.
const agendaPendingKey='tamao-agenda-pending-v1';
function agendaClearPendingChoice(){
 try{localStorage.removeItem(agendaPendingKey);}catch(_){}
}
function agendaRememberPendingChoice(){
 const s=agendaRuntime,slug=agendaSlug();
 if(s.user||!slug||!s.selectedStart)return;
 try{localStorage.setItem(agendaPendingKey,JSON.stringify({
  slug,serviceId:s.serviceId,staffId:s.staffId,day:s.day,instant:s.selectedStart,
  createdAt:Date.now()
 }));}catch(_){}
}
function agendaReadPendingChoice(slug){
 try{
  const saved=JSON.parse(localStorage.getItem(agendaPendingKey)||'null');
  if(!saved)return null;
  if(saved.slug!==slug||!agendaSlugPattern.test(saved.slug)||
   !agendaUuid.test(saved.serviceId)||
   (saved.staffId&&!agendaUuid.test(saved.staffId))||
   !/^\d{4}-\d{2}-\d{2}$/.test(String(saved.day||''))||
   saved.day<agendaToday()||saved.day>agendaToday(30)||
   !Number.isFinite(Date.parse(saved.instant))||
   !Number.isFinite(saved.createdAt)||
   saved.createdAt>Date.now()+60000||Date.now()-saved.createdAt>3600000){
   agendaClearPendingChoice();return null;
  }
  return saved;
 }catch(_){agendaClearPendingChoice();return null;}
}
// Store only opaque IDs and the chosen instant, scoped to the signed-in account.
const agendaAttemptStorage='tamao-agenda-attempts-v1:';
function agendaReadAttempts(userId){
 if(!agendaUuid.test(userId||''))return [];
 try{
  const rows=JSON.parse(localStorage.getItem(agendaAttemptStorage+userId)||'[]');
  if(!Array.isArray(rows))return [];
  return rows.filter(x=>x&&[x.request,x.page,x.service].every(v=>agendaUuid.test(v||''))&&
   (!x.staff||agendaUuid.test(x.staff))&&Number.isFinite(Date.parse(x.instant))&&
   Date.parse(x.instant)>Date.now()&&Date.parse(x.instant)<Date.now()+32*86400000).slice(0,12);
 }catch(_){return [];}
}
function agendaSaveAttempts(userId,rows){
 try{if(rows.length)localStorage.setItem(agendaAttemptStorage+userId,JSON.stringify(rows));
  else localStorage.removeItem(agendaAttemptStorage+userId);}catch(_){}
}
function agendaSameAttempt(a,b){
 return a.page===b.page&&a.service===b.service&&(a.staff||null)===(b.staff||null)&&
  Date.parse(a.instant)===Date.parse(b.instant);
}
function agendaKeepAttempt(userId,choice,request){
 const rows=agendaReadAttempts(userId),old=rows.find(x=>agendaSameAttempt(x,choice));
 if(old)return old.request;
 if(rows.length<12)agendaSaveAttempts(userId,[...rows,{...choice,request}]);
 return request;
}
function agendaForgetAttempt(userId,request){
 agendaSaveAttempts(userId,agendaReadAttempts(userId).filter(x=>x.request!==request));
}
async function agendaRecoverAttempt(request){
 const s=agendaRuntime;if(!s.user||!s.client||s.busy||!agendaUuid.test(request||''))return;
 const userId=s.user.id,client=s.client,epoch=s.epoch,attempt=agendaReadAttempts(userId).find(x=>x.request===request);
 if(!attempt)return;
 const current=()=>s.user?.id===userId&&s.client===client&&s.epoch===epoch;
 s.busy=true;s.error='';s.notice='';render();
 try{
  const check=await client.from('agenda_appointments')
   .select('id,status,starts_at,ends_at,request_id,customer_id,service_id,staff_id,page_id,reschedule_count')
   .eq('request_id',request).eq('customer_id',userId).eq('page_id',attempt.page).maybeSingle();
  if(!current())return;
  const row=check.data;
  if(check.error)throw check.error;
  if(!row){s.error='Ainda não encontramos essa reserva. Nenhum novo pedido foi enviado. Confira novamente ou escolha o mesmo horário, se disponível.';return;}
  if(!agendaUuid.test(row.id||'')||row.request_id!==request||row.customer_id!==userId||
   row.page_id!==attempt.page||row.service_id!==attempt.service||
   (row.staff_id||null)!==(attempt.staff||null))throw Error('scope mismatch');
  if(row.status==='cancelled'||row.status==='completed'||row.status==='no_show'){
   agendaForgetAttempt(userId,request);s.notice='A tentativa corresponde a um atendimento já encerrado. Nenhuma nova reserva foi feita.';
   return;
  }
  if(row.status!=='confirmed'||!Number.isFinite(Date.parse(row.starts_at))||
   Date.parse(row.ends_at)<=Date.parse(row.starts_at)||!Number.isFinite(Date.parse(row.ends_at))||
   !Number.isSafeInteger(row.reschedule_count)||row.reschedule_count<0||
   (Date.parse(row.starts_at)!==Date.parse(attempt.instant)&&row.reschedule_count===0))throw Error('invalid receipt');
  const profile=s.publicProfile?.id===row.page_id?s.publicProfile:null;
  const receipt={id:row.id,status:row.status,page_id:row.page_id,service_id:row.service_id,staff_id:row.staff_id,
   starts_at:row.starts_at,ends_at:row.ends_at,reschedule_count:row.reschedule_count,customer_id:userId,
   page_title:profile?.title||'Atendimento no TAMÃO',service_title:profile?.services?.find(x=>x.id===row.service_id)?.title,
   staff_title:profile?.staff?.find(x=>x.id===row.staff_id)?.name,slug:profile?.slug};
  if(!s.mine.some(x=>x.id===row.id))s.mine=[receipt,...s.mine].sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
  agendaForgetAttempt(userId,request);
  s.notice='Reserva localizada para '+agendaDateTime(row.starts_at)+'. Nenhuma nova reserva foi criada.';
  try{await agendaRefreshOwner();}catch(_){}
 }catch(_){if(current())s.error='Não foi possível conferir a tentativa. Nenhuma nova reserva foi enviada.';}
 finally{if(current()){s.busy=false;if(agendaRoute())render();}}
}
function agendaAttemptRecoveryView(){
 const s=agendaRuntime,rows=agendaReadAttempts(s.user?.id);
 if(!rows.length)return '';
 return '<section class="agenda-panel"><h2>Confira suas tentativas de reserva</h2>'+
  '<p>Se a conexão falhou, consulte o resultado antes de tentar reservar novamente. A consulta não cria reservas.</p>'+
  rows.map(x=>'<article class="agenda-booking"><strong>'+esc(agendaDateTime(x.instant))+'</strong>'+
   '<button type="button" class="secondary" data-id="'+esc(x.request)+'" onclick="agendaRecoverAttempt(this.dataset.id)"'+
   (s.busy?' disabled':'')+'>Conferir tentativa</button></article>').join('')+'</section>';
}
function agendaSuggestedName(user){
 const name=String(user?.user_metadata?.full_name||user?.user_metadata?.name||'').trim();
 return name.length>=2&&name.length<=90?name:'';
}
function agendaSuggestedPhone(user){
 const phone=String(user?.phone||'').trim();
 return /^\+?[0-9 ()-]{8,25}$/.test(phone)?phone:'';
}
function agendaNote(){
 const s=agendaRuntime;
 return (s.notice?'<p class="agenda-note" role="status">'+esc(s.notice)+'</p>':'')+
 (s.error?'<p class="agenda-error" role="alert">'+esc(s.error)+'</p>':'');
}
function agendaPhotoStrip(paths){
 const images=(Array.isArray(paths)?paths:[]).slice(0,6).map(path=>{
  const src=agendaPhotoUrl(path);
  return src?'<img loading="lazy" src="'+esc(src)+'" alt="Foto enviada pelo profissional">':'';
 }).filter(Boolean).join('');
 return images?'<div class="agenda-photo-strip">'+images+'</div>':'';
}
function agendaLoginForm(owner=false){
 const s=agendaRuntime;
 return '<form class="agenda-login" onsubmit="return agendaLogin(event)">'+
  '<label>E-mail para acessar<input type="email" name="email" maxlength="254" required autocomplete="email" placeholder="voce@exemplo.com"'+(owner?' value="'+esc(s.ownerEmail||'')+'"':'')+'></label>'+
  (owner?agendaNote():'')+
  '<button type="submit" class="primary"'+(s.busy?' disabled':'')+'>Receber link de acesso</button>'+
  '<p class="tiny muted">Você recebe um link por e-mail. Não precisa criar uma senha.</p></form>';
}
const agendaQuickSchedules={
 week_sat:'Seg–sex 9h–18h, sáb 9h–13h',weekdays:'Seg–sex 9h–18h',all_week:'Todos os dias 9h–18h'
};
const agendaQuickDurations=[15,30,45,60,75,90,120,150,180,240];
function agendaQuickSlug(title){
 const base=agendaSafeSlug(title).slice(0,60).replace(/-$/,'')||'meu-negocio';
 return base.length<4||base==='exemplo'?base+'-agenda':base;
}
function agendaServiceCents(raw){
 if(!/^\d+(?:[.,]\d{1,2})?$/.test(raw))return null;
 const [whole,fraction='']=raw.split(/[.,]/);
 const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 return Number.isSafeInteger(cents)&&cents<=2000000?cents:null;
}
const agendaQuickKey='tamao-agenda-setup-v1';
function agendaClearSetup(){
 const s=agendaRuntime;
 s.quickDraft=null;s.review=null;s.resumeSetup=false;s.serviceDraft=null;
 s.edits=null;s.reviewOpen=false;s.appearanceOpen=false;
 try{sessionStorage.removeItem(agendaQuickKey);}catch{}
}
function agendaReadSetup(){
 const s=agendaRuntime;
 if(!s.user?.id||s.page)return null;
 if(s.quickDraft){
  const {owner,at,fields}=s.quickDraft;
  if(owner===s.user.id&&at<=Date.now()&&Date.now()-at<=7200000)return fields;
  agendaClearSetup();return null;
 }
 try{
  const raw=sessionStorage.getItem(agendaQuickKey);
  if(!raw)return null;
  const {owner,at,fields}=JSON.parse(raw);
  if(owner!==s.user.id||!Number.isFinite(at)||at>Date.now()||Date.now()-at>7200000||
    !fields||['business','city','service','price','schedule','slug'].some(k=>typeof fields[k]!=='string'||fields[k].length>100)||
    !agendaQuickDurations.includes(fields.duration)||!agendaSetupOptions.has(fields.schedule)){
   agendaClearSetup();return null;
  }
  s.resumeSetup=true;s.quickDraft={owner,at,fields};
  return fields;
 }catch{return null;}
}
function agendaKeepSetup(fields){
 const s=agendaRuntime;
 if(!s.user?.id||s.page)return;
 s.quickDraft={owner:s.user.id,at:Date.now(),fields};s.resumeSetup=false;
 try{
  sessionStorage.setItem(agendaQuickKey,JSON.stringify(s.quickDraft));
  return true;
 }catch{return false;}
}
function agendaResetSetup(){
 const s=agendaRuntime;
 if(s.busy||s.page||!s.user||!confirm('Apagar os dados desta prévia e começar de novo?'))return;
 agendaClearSetup();s.notice='';s.error='';render();
 document.querySelector('#agenda-quick-form [name=business]')?.focus();
}
const agendaSetupOptions=new Set(['',...Object.keys(agendaQuickSchedules),'private']);
function agendaQuickData(form){
 const data=new FormData(form);
 const read=name=>String(data.get(name)??'').trim();
 return {business:read('business'),city:read('city'),service:read('service'),price:read('price'),
  duration:Number(data.get('duration')),schedule:read('schedule'),slug:read('slug')};
}
function agendaQuickPreview(d){
 const cents=agendaServiceCents(d.price),privatePage=d.schedule==='private';
 const slug=(privatePage&&d.slug)||(d.business.length>=3?agendaQuickSlug(d.business):'');
 const price=cents!==null?agendaMoney(cents):d.price?'Confira o preço':'Preço a definir';
 const theme=typeof agendaDesignSuggestedTheme==='function'?agendaDesignSuggestedTheme({title:d.business}):'clean';
 const week=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
 const days={weekdays:5,week_sat:6,all_week:7}[d.schedule]||0;
 return '<div class="agenda-setup-sample sample-'+theme+'">'+
  '<span class="agenda-preview-caption">Prévia · ainda não publicada</span>'+
  '<div class="agenda-preview-identity"><strong>'+esc(d.business||'Nome do negócio')+'</strong><span>'+esc(d.city||'Sua cidade')+'</span></div>'+
  (privatePage?'<p>Configuração privada<small>Adicione o serviço e defina seus dias e horários no painel. Você decide quando publicar.</small></p>':
   '<div class="agenda-preview-service"><strong>'+esc(d.service||'Primeiro serviço')+'</strong><span>'+esc(d.duration)+' min · '+esc(price)+'</span></div>'+
   (days?'<div class="agenda-preview-days" aria-hidden="true">'+week.map((day,i)=>
    '<span'+(i<days?' class="on"':'')+'>'+day+'</span>').join('')+'</div>':'')+
   '<p>'+esc(days?agendaQuickSchedules[d.schedule]:'Escolha quando atende')+
   (days?'<small>Horário de Brasília</small>':'')+'</p>')+
  '<div class="agenda-preview-address"><small>'+(privatePage?'Link após a publicação':'Endereço sugerido')+'</small><strong>'+
   (slug?'tamao.com.br/agenda/'+esc(slug):'Preencha o nome do negócio')+'</strong>'+
   (slug&&!privatePage?'<small>Se já estiver em uso, o link receberá um código no final.</small>':'')+'</div></div>';
}
function agendaSetupIssue(d){
 if(d.business.length<3||d.business.length>100)return ['business','Informe o nome do negócio com pelo menos 3 caracteres.'];
 if(d.city.length<2||d.city.length>100)return ['city','Informe a cidade de atendimento.'];
 if(!d.schedule||!agendaSetupOptions.has(d.schedule))return ['schedule','Escolha os dias de atendimento ou configure seus horários no painel.'];
 if(d.schedule==='private'){
  if(d.slug&&(!agendaSlugPattern.test(d.slug)||d.slug.length<4||d.slug.length>60||d.slug==='exemplo'))
   return ['slug','Use de 4 a 60 letras minúsculas, números ou hífens. O nome “exemplo” é reservado.'];
  return null;
 }
 if(d.service.length<3||d.service.length>100)return ['service','Informe o serviço com pelo menos 3 caracteres.'];
 if(agendaServiceCents(d.price)===null)return ['price','Informe um preço de 0,00 a 20000,00, sem ponto de milhar.'];
 if(!agendaQuickDurations.includes(d.duration))return ['duration','Escolha a duração do serviço.'];
 return null;
}
function agendaSetupFeedback(form,issue){
 const alert=form.querySelector('#agenda-setup-error');
 if(!alert)return;
 form.querySelectorAll('[aria-invalid]').forEach(el=>{
  el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');
 });
 alert.hidden=!issue;alert.textContent=issue?.[1]||'';
 if(!issue)return;
 const input=form.querySelector('[name="'+issue[0]+'"]');
 if(!input)return;
 input.closest('.agenda-setup-section').append(alert);
 input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',alert.id);
 input.focus({preventScroll:true});input.scrollIntoView({block:'center'});
}
function agendaQuickUpdate(form){
 const s=agendaRuntime;
 if(!s.user?.id||s.page||s.busy)return;
 const d=agendaQuickData(form),manual=d.schedule==='private';
 const saved=agendaKeepSetup(d);
 const view=form.querySelector('#agenda-quick-preview');
 if(view)view.innerHTML=agendaQuickPreview(d);
 const service=form.querySelector('.agenda-setup-service');
 if(!service)return;
 service.hidden=manual;
 form.querySelector('.agenda-private-slug').hidden=!manual;
 form.querySelector('[name=slug]').placeholder=agendaQuickSlug(d.business);
 form.querySelector('.agenda-review-trigger').textContent=manual?'Revisar página privada':'Revisar minha agenda';
 form.querySelector('.agenda-local-draft').textContent=saved?'Rascunho salvo nesta aba por até 2 horas.':'Mantenha esta tela aberta para preservar o rascunho.';
 const invalid=form.querySelector('[aria-invalid]');
 if(invalid&&agendaSetupIssue(d)?.[0]!==invalid.name)agendaSetupFeedback(form,null);
}
function agendaReviewSetup(ev){
 ev.preventDefault();
 const s=agendaRuntime,form=ev.target;
 if(!s.user?.id||s.busy||s.page)return false;
 const fields=agendaQuickData(form),issue=agendaSetupIssue(fields);
 agendaKeepSetup(fields);agendaSetupFeedback(form,issue);
 if(issue)return false;
 const modal=form.querySelector('dialog'),manual=fields.schedule==='private';
 s.review={owner:s.user.id,fields};
 modal.querySelector('.agenda-confirm-preview').innerHTML=agendaQuickPreview(fields);
 modal.querySelector('.agenda-quick-hint').textContent=manual?
  'Vamos salvar apenas o nome, a cidade e o link. Sua página ficará privada até você configurar o atendimento e publicar.':
  'Ao publicar, estes dados ficam públicos e os horários passam a aceitar reservas. Você poderá editá-los no painel.';
 modal.querySelector('.agenda-confirm-action').textContent=manual?'Criar página privada':'Criar e publicar minha agenda';
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
 return false;
}
async function agendaConfirmSetup(form){
 const s=agendaRuntime,review=s.review;
 if(s.busy||!review||s.page||!s.client||!s.user?.id||review.owner!==s.user.id)return;
 const fields=agendaQuickData(form);
 const dialog=form.querySelector('dialog');
 if(!dialog.open)return;
 dialog.close();s.review=null;
 if(JSON.stringify(fields)!==JSON.stringify(review.fields)||agendaSetupIssue(fields)){
  agendaQuickUpdate(form);
  form.querySelector('.agenda-local-draft').textContent='A prévia mudou. Revise os dados novamente.';
  return;
 }
 if(fields.schedule!=='private'){
  await agendaQuickCreate({target:form,preventDefault(){}});
  return;
 }
 // A separate, explicit private-page request. Never used as a fallback
 // when an atomic publication has an unknown result.
 const privateForm=document.createElement('form');
 for(const [name,value] of Object.entries({title:fields.business,city:fields.city,slug:fields.slug||agendaQuickSlug(fields.business)})){
  const field=document.createElement('input');field.name=name;field.value=value;privateForm.append(field);
 }
 form.setAttribute('aria-busy','true');
 for(const field of form.elements)field.disabled=true;
 await agendaSaveProfile({target:privateForm,preventDefault(){}});
 if(s.user?.id!==review.owner)return;
 if(s.page&&!s.page.published&&s.page.title===fields.business&&s.page.city===fields.city){
  agendaClearSetup();
  s.serviceDraft={owner:s.user.id,page:s.page.id,title:fields.service,price:fields.price,duration:fields.duration};
  render();
 }
 globalThis.document?.querySelector?.('.agenda-error,.agenda-note,.agenda-owner-overview')?.scrollIntoView?.({block:'start'});
}
function agendaQuickStartView(){
 const s=agendaRuntime;
 const d=agendaReadSetup()||{business:'',city:'',service:'',price:'',duration:30,schedule:'',slug:''};
 const manual=d.schedule==='private';
 const option=(key,title,when)=>'<label class="agenda-schedule-choice">'+
  '<input type="radio" name="schedule" value="'+key+'"'+(key===d.schedule?' checked':'')+'>'+
  '<span><strong>'+title+'</strong><small>'+when+'</small></span></label>';
 return '<section class="agenda-panel agenda-quick-start">'+
  '<span class="section-kicker">TAMÃO AGENDA</span>'+
  '<h1>Crie sua agenda grátis</h1>'+
  '<p>Seu cliente escolhe o serviço e o horário pelo seu link. Confira a prévia antes de publicar.</p>'+
  '<form id="agenda-quick-form" novalidate oninput="agendaQuickUpdate(this)" onchange="agendaQuickUpdate(this)" onsubmit="return agendaReviewSetup(event)">'+
   '<div class="agenda-quick-fields">'+
    '<div class="agenda-setup-section"><label>Nome do negócio<input name="business" required minlength="3" maxlength="100" autocomplete="organization" placeholder="Ex.: Estúdio da Praça" value="'+esc(d.business)+'"></label>'+
    '<label>Cidade de atendimento<input name="city" required minlength="2" maxlength="100" placeholder="Informe a cidade" autocomplete="address-level2" value="'+esc(d.city)+'"></label></div>'+
    '<div class="agenda-setup-section"><fieldset class="agenda-schedule"><legend>Quando você atende?</legend>'+
     option('weekdays','Segunda a sexta','Das 9h às 18h')+
     option('week_sat','Segunda a sábado','Seg a sex, 9h às 18h · Sáb, 9h às 13h')+
     option('all_week','Todos os dias','Das 9h às 18h, inclusive domingo')+
     option('private','Meus próprios horários','Crie em privado e escolha cada dia no painel')+
    '</fieldset>'+
    '<label class="agenda-private-slug"'+(manual?'':' hidden')+'>Final do link (opcional)<input name="slug" maxlength="60" autocapitalize="none" spellcheck="false" value="'+esc(d.slug)+'" placeholder="'+esc(agendaQuickSlug(d.business))+'"></label></div>'+
    '<div class="agenda-setup-section agenda-setup-service"'+(manual?' hidden':'')+'>'+
    '<label>Primeiro serviço<input name="service" required minlength="3" maxlength="100" placeholder="Ex.: Corte de cabelo" value="'+esc(d.service)+'"></label>'+
    '<div class="agenda-form-split">'+
     '<label>Preço (R$)<input name="price" required type="text" inputmode="decimal" maxlength="8" placeholder="35,00" value="'+esc(d.price)+'"></label>'+
     '<label>Duração<select name="duration">'+agendaQuickDurations.map(m=>
      '<option value="'+m+'"'+(m===d.duration?' selected':'')+'>'+m+' min</option>').join('')+'</select></label></div></div>'+
    '<p class="agenda-error" id="agenda-setup-error" role="alert" hidden></p></div>'+
   '<div class="agenda-preview-rail"><aside id="agenda-quick-preview" aria-label="Prévia da agenda">'+agendaQuickPreview(d)+'</aside>'+
    '<div class="agenda-quick-confirm">'+
     '<button type="submit" class="primary agenda-review-trigger"'+(s.busy?' disabled':'')+'>'+(manual?'Revisar página privada':'Revisar minha agenda')+'</button>'+
     '<p class="agenda-local-draft" role="status">'+(s.resumeSetup?'Rascunho recuperado nesta aba.':'')+'</p>'+
     '<button type="button" class="agenda-reset-setup" onclick="agendaResetSetup()">Limpar rascunho</button></div></div>'+
   '<dialog class="agenda-setup-review" aria-labelledby="agenda-review-heading" onclose="if(!this.open)agendaRuntime.review=null">'+
    '<h2 id="agenda-review-heading">Confira os dados</h2><div class="agenda-confirm-preview"></div>'+
    '<p class="agenda-quick-hint"></p><div class="agenda-review-actions">'+
    '<button type="button" class="secondary" autofocus onclick="this.closest(\'dialog\').close()">Voltar e editar</button>'+
    '<button type="button" class="primary agenda-confirm-action" onclick="agendaConfirmSetup(this.form)">Criar e publicar minha agenda</button></div>'+
   '</dialog></form></section>';
}
function agendaOwnerEntry(account=false){
 const s=agendaRuntime;
 return '<section class="agenda-panel agenda-fast-entry">'+
  '<div class="agenda-entry-info"><span class="section-kicker">TAMÃO AGENDA</span>'+
   (account?'<h1>Minhas reservas e listas de espera</h1>'+
    '<p>Use o e-mail da reserva ou do pedido de vaga.</p>'+
    '<p>Atende clientes? Use o e-mail da sua agenda para abrir o painel profissional.</p></div>':
   '<h1>Receba reservas pelo seu link</h1>'+
   '<p>Crie sua agenda grátis e compartilhe o link ou o QR Code. Cada cliente escolhe um horário livre pelo celular.</p>'+
   '<a href="/agenda/exemplo/" target="_blank" rel="noopener noreferrer">Ver página de exemplo <span aria-hidden="true">↗</span></a></div>')+
  '<div class="agenda-entry-form">'+
  (s.ownerLinkSent?'<h2>Confira seu e-mail</h2>'+agendaNote()+
   '<p class="agenda-entry-help">Se o link não chegar, confira a pasta de spam e o endereço usado.</p>'+
   '<button type="button" class="secondary" onclick="agendaEditOwnerEmail()">Revisar e-mail</button>':
   (account?'<h2>Entrar na minha conta</h2>':'<h2>Primeiro, confirme seu e-mail</h2><p>Se já tem uma agenda, use o mesmo e-mail para abrir seu painel.</p>')+
   agendaLoginForm(true))+
  '<button type="button" class="agenda-text-action" onclick="agendaStopOwner()">Voltar às agendas</button></div></section>';
}
function agendaEditOwnerEmail(){
 const s=agendaRuntime;
 if(s.user||s.busy||(!s.ownerMode&&!s.accountMode))return;
 s.ownerLinkSent=false;s.error='';s.notice='';render();
 globalThis.document?.querySelector?.('.agenda-fast-entry input')?.focus();
}
// V1.1072 — the standalone Agenda loads the shared native publisher only
// when the actual page owner is editing their established booking business.
let agendaNativePageLoading=false,agendaNativePageFailed=false;
function agendaNativePageOwnerPanel(id){
 if(typeof document==='undefined'||!agendaUuid.test(String(id||'')))return '';
 if(typeof globalThis.tamaoNativePagePanel==='function')
  return globalThis.tamaoNativePagePanel('agenda',id);
 if(agendaNativePageFailed)return '<p class="tiny muted">Não foi possível carregar a página de divulgação.</p>';
 if(!agendaNativePageLoading){
  agendaNativePageLoading=true;
  const s=document.querySelector('script[src*="/js/agenda.js"]')?.src||'';
  const version=s.match(/\?v=[A-Za-z0-9._-]+/)?.[0]||'';
  const tag=document.createElement('script');
  tag.src='/js/participant-native-owner.js'+version;
  tag.onload=()=>{agendaNativePageLoading=false;render();};
  tag.onerror=()=>{agendaNativePageLoading=false;agendaNativePageFailed=true;render();};
  document.head.appendChild(tag);
 }
 return '<section class="agenda-panel"><h2>Minha página TAMÃO</h2><p role="status">Preparando o link da sua página comercial…</p></section>';
}

// Only keep in-progress edits while this owner is editing this page.
// No contact data, file or publish decision goes into browser storage.
function agendaOwnerEdits(){
 const s=agendaRuntime,owner=s.user?.id,page=s.page?.id;
 if(!owner||!page)return null;
 if(s.edits?.page!==page||s.edits.owner!==owner)
  s.edits={page,owner,forms:new Map()};
 return s.edits.forms;
}
function agendaEditBar(){
 return '<div class="agenda-edit-bar" hidden><small>Alterações não salvas</small>'+
  '<button type="button" onclick="agendaUndoEdit(this.form)">Desfazer</button></div>';
}
function agendaSyncEditor(form){
 const name=form.dataset.edit;
 form.querySelector('.agenda-edit-bar').hidden=!agendaOwnerEdits()?.has(name);
 if(name==='hours'){
  const days=form.querySelectorAll('.agenda-day-check input:checked').length;
  form.classList.toggle('agenda-copy-enabled',days>1);
  form.querySelector('.agenda-week-count').textContent=days===1?'1 dia marcado':days+' dias marcados';
 }
 if(name==='profile'){
  const submit=form.querySelector('[type=submit]');
  if(!agendaRuntime.page.published)submit.textContent=form.elements.published.checked?'Publicar minha agenda':'Salvar em privado';
  const identity=form.querySelector('.agenda-review-identity');
  if(identity)identity.textContent=form.elements.namedItem('title').value.trim()+' · '+form.elements.city.value.trim();
  const address=form.querySelector('.agenda-review-link');
  if(address)address.textContent='tamao.com.br/agenda/'+form.elements.slug.value.trim();
 }
}
function agendaEditOwnerField(ev){
 const form=ev.target.form,key=form?.dataset.edit;
 if(!key)return;
 const drafts=agendaOwnerEdits();
 if(!drafts)return;
 if(key!=='profile'&&!agendaRuntime.page.published){
  const profile=document.getElementById('agenda-profile-form');
  if(profile?.elements.published.checked){
   profile.elements.published.checked=false;agendaSyncEditor(profile);
  }
 }
 const values={};
 for(const field of form.elements){
  if(!field.name||field.type==='file'||field.name==='published')continue;
  const check=field.type==='checkbox';
  const current=check?field.checked:field.value;
  const baseline=check?field.defaultChecked:field.tagName==='SELECT'?
   ([...field.options].find(o=>o.defaultSelected)||field.options[0]).value:field.defaultValue;
  if(current!==baseline)values[field.name]=current;
 }
 if(Object.keys(values).length)drafts.set(key,values);else drafts.delete(key);
 form.querySelector('.agenda-edit-message')?.remove();
 form.querySelectorAll('[aria-invalid]').forEach(n=>n.removeAttribute('aria-invalid'));
 agendaSyncEditor(form);
}
function agendaUndoEdit(form){
 if(agendaRuntime.busy)return;
 form.reset();
 agendaEditOwnerField({target:form.elements[0]});
}
function agendaRestoreEditor(){
 if(!agendaRuntime.page?.id||typeof document==='undefined'||!document.querySelectorAll)return;
 const drafts=agendaOwnerEdits();
 if(!drafts)return;
 const forms=[...document.querySelectorAll('.agenda-owner-grid form[data-edit]')];
 if(!forms.length)return;
 for(const key of drafts.keys()){
  if(!forms.some(form=>form.dataset.edit===key))drafts.delete(key);
 }
 for(const form of forms){
  const values=drafts.get(form.dataset.edit);
  if(values){
   for(const [key,value] of Object.entries(values)){
    const field=form.elements.namedItem(key);
    if(!field)continue;
    if(field.type==='checkbox')field.checked=value;else field.value=value;
   }
  }
  agendaSyncEditor(form);
 }
}
function agendaEditorMessage(form,message,field,next,anchor){
 if(!form?.dataset?.edit||!form.isConnected)return;
 const root=form.closest('details');
 if(root)root.open=true;
 form.querySelector('.agenda-edit-message')?.remove();
 const note=document.createElement('div');
 note.className='agenda-edit-message '+(field?'agenda-error':'agenda-note');
 note.setAttribute('role',field?'alert':'status');note.textContent=message;
 if(next){
  const button=document.createElement('button');
  button.type='button';button.className='secondary';button.textContent=next[1];
  button.onclick=()=>agendaGoToSetup(next[0]);note.append(button);
 }
 const input=form.elements.namedItem(field);
 if(input){
  const group=input.closest('details');
  if(group)group.open=true;
  input.setAttribute('aria-invalid','true');
  (input.closest('.agenda-day')||input.closest('label')).after(note);
  input.focus({preventScroll:true});
 }else if(anchor)anchor.after(note);
 else form.append(note);
 note.scrollIntoView({block:anchor?'nearest':'center'});
}
function agendaEditorResult(key,ok){
 const s=agendaRuntime;
 if(!key||typeof document==='undefined'||!s.page?.id)return;
 const form=[...document.querySelectorAll('.agenda-owner-grid form[data-edit]')].find(n=>n.dataset.edit===key);
 if(!form)return;
 const good=ok&&!s.error;
 let next=null;
 if(good&&!s.page.published&&key!=='profile'){
  if(!s.services.some(v=>v.active))next=['agenda-service-setup','Configurar serviço'];
  else if(agendaScheduleFits(s.services,s.hours))next=['agenda-profile-form','Revisar e publicar'];
  else if(key!=='hours')next=['agenda-hours-setup','Definir horários'];
 }
 if(!s.notice&&!s.error)return;
 if(key==='profile'&&good&&s.page.published){
  document.querySelector('.agenda-owner-overview')?.scrollIntoView({block:'start'});return;
 }
 const message=s.error||s.notice;
 document.querySelectorAll('.section.agenda > .agenda-note,.section.agenda > .agenda-error').forEach(n=>n.remove());
 agendaEditorMessage(form,message,good?'':'submit',next);
}
function agendaCopyDay(form,day){
 if(agendaRuntime.busy||!form.elements['open_'+day]?.checked)return;
 const start=form.elements['start_'+day],end=form.elements['end_'+day];
 if(start.value>=end.value){
  agendaEditorMessage(form,'O fim do atendimento deve ser depois do início.',end.name);return;
 }
 let count=0;
 for(let i=0;i<7;i++){
  if(i===day||!form.elements['open_'+i].checked)continue;
  form.elements['start_'+i].value=start.value;form.elements['end_'+i].value=end.value;count++;
 }
 if(!count)return;
 agendaEditOwnerField({target:start});
 agendaEditorMessage(form,'Período de '+start.value+' às '+end.value+' aplicado aos dias marcados. Salve os horários para confirmar.',null,null,start.closest('.agenda-day'));
}
function agendaTimeLabel(n){
 return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
}
function agendaDayFields(label,i){
 const day=agendaRuntime.hours.find(row=>row.weekday===i);
 const choices=(start,end,current)=>{
  let html='';
  for(let n=start;n<=end;n+=30){
   const time=agendaTimeLabel(n);
   html+='<option value="'+time+'"'+(current===n?' selected':'')+'>'+time+'</option>';
  }
  return html;
 };
 return '<div class="agenda-day"><label class="agenda-day-check"><input type="checkbox" name="open_'+i+'"'+(day?' checked':'')+'>'+label+'</label>'+
  '<div class="agenda-day-range"><label>Das<select aria-label="Início '+label+'" name="start_'+i+'">'+choices(0,1380,day?.opens_min??540)+'</select></label>'+
  '<label>Até<select aria-label="Fim '+label+'" name="end_'+i+'">'+choices(30,1440,day?.closes_min??1080)+'</select></label>'+
  '<button type="button" class="agenda-copy-day" onclick="agendaCopyDay(this.form,'+i+')" aria-label="Repetir horário de '+label+' nos outros dias marcados">Repetir nos outros dias marcados</button></div></div>';
}
function agendaScheduleFits(services,hours){
 return services.some(item=>item.active&&hours.some(row=>row.closes_min-row.opens_min>=item.duration_min));
}
function agendaSavedWeek(){
 const s=agendaRuntime,days=new Map();
 for(const i of [1,2,3,4,5,6,0]){
  const row=s.hours.find(h=>h.weekday===i);
  if(!row)continue;
  const range=agendaTimeLabel(row.opens_min)+' às '+agendaTimeLabel(row.closes_min);
  if(!days.has(range))days.set(range,[]);
  days.get(range).push(agendaDays[i].slice(0,3));
 }
 const line=(label,value)=>'<div><strong>'+esc(label)+'</strong><span>'+esc(value)+'</span></div>';
 return '<div class="agenda-saved-week"><h3>Serviços e horários salvos</h3>'+
  s.services.filter(v=>v.active).map(v=>line(v.title,v.duration_min+' min · '+agendaMoney(v.price_cents))).join('')+
  '<h4>Expediente · horário de Brasília</h4>'+
  [...days].map(([range,list])=>line(list.join(', '),range)).join('')+
  '<small>Ao publicar, clientes poderão reservar os horários livres pelo seu link.</small></div>';
}
function agendaOwnerGuide(){
 const s=agendaRuntime,active=s.services.filter(item=>item.active);
 const fits=agendaScheduleFits(active,s.hours);
 const item=(done,target,label)=>'<button type="button" class="agenda-guide-step'+(done?' is-ready':'')+'" onclick="agendaGoToSetup(\''+target+'\')">'+
  '<span>'+label+'</span><strong>'+(done?'Conferir':'Configurar')+' <span aria-hidden="true">→</span></strong></button>';
 return '<div class="agenda-owner-guide"><h2>Prepare sua página privada</h2>'+
  '<p>'+(fits?'Revise o que os clientes poderão reservar.':!active.length?'Comece por um serviço ativo, com duração e preço.':
    !s.hours.length?'Escolha os dias e horários de atendimento.':'Amplie o expediente para caber pelo menos um serviço ativo.')+'</p>'+
  item(active.length,'agenda-service-setup','1. Serviço e preço')+
  item(s.hours.length&&(!active.length||fits),'agenda-hours-setup','2. Dias e horários')+
  (fits?'<button type="button" class="primary" onclick="agendaGoToSetup(\'agenda-profile-form\')">3. Revisar e publicar</button>':'')+'</div>';
}
function agendaGoToSetup(id){
 const panel=document.getElementById(id);
 if(!panel)return;
 const details=panel.closest('details');
 if(details)details.open=true;
 const target=id==='agenda-profile-form'?panel.querySelector('[name="published"]:enabled'):panel.querySelector('input,select');
 target?.focus({preventScroll:true});
 panel.scrollIntoView({block:'start'});
}
// The owner's next bookings must never compete with history for the same limit.
const agendaVisitLabels={next:'Próximos',now:'Em andamento',due:'A finalizar',history:'Histórico'};
const agendaVisitSize=8;
function agendaVisitScope(){
 const s=agendaRuntime,v=s.visits;
 return v&&v.owner===s.user?.id&&v.page===s.page?.id&&v.client===s.client&&v.epoch===s.epoch?v:null;
}
function agendaVisitState(){
 const s=agendaRuntime;
 if(!agendaVisitScope()){
  s.visits={owner:s.user.id,page:s.page.id,client:s.client,epoch:s.epoch,tab:'next',
   sections:{},seq:0,asOf:0,error:'',loading:false,focus:''};
  s.bookings=[];s.waiting=[];
 }
 return s.visits;
}
function agendaCanMoveTime(instant){
 return Date.parse(instant)>Date.now()+3600000;
}
function agendaVisitKind(row,asOf){
 if(row.status==='completed'||row.status==='no_show')return 'history';
 if(row.status!=='confirmed')return '';
 if(Date.parse(row.ends_at)<=asOf)return 'due';
 return Date.parse(row.starts_at)<=asOf?'now':'next';
}
async function agendaVisitPage(v,kind,asOf,start=0){
 const time=new Date(asOf).toISOString(),days=kind==='due'?90:30;
 const q=v.client.from('agenda_appointments')
  .select('id,owner_id,page_id,service_id,staff_id,reschedule_count,customer_name,customer_phone,starts_at,ends_at,status',{count:'exact'})
  .eq('owner_id',v.owner).eq('page_id',v.page);
 if(kind==='history')q.in('status',['completed','no_show']);else q.eq('status','confirmed');
 if(kind==='next')q.gt('starts_at',time);
 else if(kind==='now')q.lte('starts_at',time).gt('ends_at',time);
 else q.gte('ends_at',new Date(asOf-days*86400000).toISOString()).lte('ends_at',time);
 const ascending=kind==='next'||kind==='now';
 const {data,error,count}=await q.order(ascending?'starts_at':'ends_at',{ascending})
  .order('id',{ascending}).range(start,start+agendaVisitSize-1);
 // PostgREST can report a range error when the former last page vanished.
 if(start&&error?.code==='PGRST103')return agendaVisitPage(v,kind,asOf,0);
 if(error||!Array.isArray(data)||!Number.isSafeInteger(count)||count<0||data.length>agendaVisitSize||
    data.some(row=>!agendaUuid.test(row?.id||'')||row.owner_id!==v.owner||row.page_id!==v.page||
     !agendaUuid.test(row.service_id||'')||!(Date.parse(row.ends_at)>Date.parse(row.starts_at))||
     agendaVisitKind(row,asOf)!==kind))throw error||Error('Unconfirmed appointment page');
 if(start&&start>=count)return agendaVisitPage(v,kind,asOf,0);
 if(data.length!==Math.min(agendaVisitSize,count-start))throw Error('Incomplete appointment page');
 return {kind,start,total:count,rows:data};
}
async function agendaReadVisits(v,kind='',start=0){
 const seq=++v.seq,asOf=kind?v.asOf:Date.now();
 const current=()=>v===agendaVisitScope()&&seq===v.seq;
 v.loading=true;v.error='';
 try{
  const keys=kind?[kind]:Object.keys(agendaVisitLabels);
  const pages=await Promise.all(keys.map(k=>agendaVisitPage(v,k,asOf,kind?start:v.sections[k]?.start||0)));
  if(!current())return false;
  const sections={...v.sections};
  for(const page of pages)sections[page.kind]=page;
  const rows=Object.values(sections).flatMap(p=>p.rows);
  if(new Set(rows.map(row=>row.id)).size!==rows.length)throw Error('Appointments changed while reading');
  if(!v.asOf&&!sections.next.total)v.tab=sections.now.total?'now':sections.due.total?'due':'next';
  v.asOf=asOf;v.sections=sections;agendaRuntime.bookings=rows;
  return true;
 }catch(_){
  if(current())v.error=v.asOf?'A atualização falhou. Mantivemos a última consulta. Atualize antes de alterar um atendimento.':
   'Não foi possível consultar os atendimentos. Tente atualizar.';
  return false;
 }finally{if(current())v.loading=false;}
}
function agendaVisitRefreshView(focus=''){
 const node=document.getElementById('agenda-visits');
 if(!node||!agendaVisitScope())return;
 node.innerHTML=agendaVisitBody();
 const count=document.getElementById('agenda-upcoming-count');
 if(count)count.innerHTML=agendaUpcomingLabel();
 if(!focus)return;
 const target=node.querySelector(focus)||node.querySelector('h2');
 target?.focus({preventScroll:true});
 target?.scrollIntoView({block:'nearest'});
}
function agendaVisitTab(key){
 const v=agendaVisitScope();
 if(!v||v.loading||agendaRuntime.busy||!Object.hasOwn(agendaVisitLabels,key))return;
 v.tab=key;v.focus='';
 agendaVisitRefreshView('[data-view="'+key+'"]');
}
async function agendaVisitLoad(direction=0){
 const v=agendaVisitScope(),s=agendaRuntime;
 if(!v||v.loading||s.busy||![-1,0,1].includes(direction))return;
 const page=v.sections[v.tab];
 const start=direction&&page?page.start+direction*agendaVisitSize:0;
 if(direction&&(!page||start<0||start>=page.total||v.error))return;
 v.focus='';
 const promise=agendaReadVisits(v,direction?v.tab:'',start);
 agendaVisitRefreshView();
 await promise;
 if(v!==agendaVisitScope())return;
 agendaVisitRefreshView(v.error?'[data-refresh]':direction?'.agenda-visit summary':'[data-view="'+v.tab+'"]');
}
function agendaUpcomingLabel(){
 const s=agendaRuntime,v=agendaVisitScope();
 if(v&&!v.asOf)return 'Reservas a conferir';
 const n=v?.sections.next?.total??s.bookings.filter(x=>x.status==='confirmed'&&Date.parse(x.starts_at)>Date.now()).length;
 return '<strong>'+n+'</strong> '+(n===1?'próxima reserva':'próximas reservas');
}
function agendaVisitTime(value){
 return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
}
function agendaVisitDay(value){
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
 const parts=Object.fromEntries(fmt.formatToParts(new Date(value)).map(t=>[t.type,t.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
function agendaVisitHeading(day){
 const time=new Date(day+'T12:00:00Z');
 const date=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'short'}).format(time);
 const label=day===agendaToday()?'Hoje':day===agendaToday(1)?'Amanhã':agendaDays[time.getUTCDay()];
 return label+' · '+date+(day.slice(0,4)!==agendaToday().slice(0,4)?' de '+day.slice(0,4):'');
}
function agendaVisitPhone(raw){
 const text=String(raw||'').trim();
 if(!/^\+?[0-9 ()-]+$/.test(text))return '';
 let digits=text.replace(/\D/g,'');
 if(text[0]!=='+'&&[10,11].includes(digits.length))digits='55'+digits;
 return /^[1-9][0-9]{9,14}$/.test(digits)?digits:'';
}
function agendaVisitReminder(link){
 const v=agendaVisitScope();
 if(!v||v.loading||v.error||agendaRuntime.busy||v.tab!=='next')return false;
 const row=v.sections.next.rows.find(x=>x.id===link.closest('[data-visit]')?.dataset.visit);
 if(row&&agendaVisitKind(row,Date.now())==='next')return true;
 agendaVisitLoad();return false;
}
function agendaVisitLine(b,v){
 const s=agendaRuntime,when=agendaVisitKind(b,Date.now());
 const title=s.services.find(item=>item.id===b.service_id)?.title||'Atendimento';
 const staff=s.staff.find(item=>item.id===b.staff_id)?.name;
 const tel=agendaVisitPhone(b.customer_phone);
 const future=when==='next',live=when==='now';
 const status=when==='history'?(b.status==='completed'?'Concluído':'Não compareceu'):
  when==='due'?'A finalizar':live?'Em andamento':'Confirmado';
 const allow=!s.busy&&!v.loading&&!v.error&&when===v.tab;
 const action=(key,label,danger=false)=>'<button type="button" class="secondary'+(danger?' agenda-visit-danger':'')+
  '" data-visit-action="'+key+'" data-id="'+esc(b.id)+'" onclick="agendaVisitAction(this)"'+(!allow?' disabled':'')+'>'+label+'</button>';
 const end=agendaVisitTime(b.ends_at)+(agendaVisitDay(b.starts_at)!==agendaVisitDay(b.ends_at)?' (+1 dia)':'');
 const name=String(b.customer_name||'Cliente').replace(/\s+/g,' ').trim();
 const reminder=tel&&future&&allow?'<a class="agenda-wa" href="https://wa.me/'+tel+
  '?text='+encodeURIComponent('Olá, '+name+'! Este é um lembrete do seu horário em '+agendaDateTime(b.starts_at)+'.')+
  '" onclick="return agendaVisitReminder(this)" target="_blank" rel="noopener noreferrer">Abrir lembrete no WhatsApp</a>':'';
 return '<details class="agenda-visit" data-visit="'+esc(b.id)+'"'+(v.focus===b.id?' open':'')+'>'+
  '<summary><span class="agenda-visit-when"><strong>'+esc(agendaVisitTime(b.starts_at))+'</strong><small>até '+esc(end)+'</small></span>'+
  '<span class="agenda-visit-main"><strong>'+esc(name)+'</strong><small>'+esc([title,staff].filter(Boolean).join(' · '))+'</small>'+
  (!future?'<small class="agenda-visit-state">'+status+'</small>':'')+'</span></summary>'+
  '<div class="agenda-visit-info">'+(future?'<strong>Confirmado</strong>':'')+
  (b.customer_phone?'<span>Contato · '+esc(b.customer_phone)+'</span>':'')+
  (future&&!agendaCanMoveTime(b.starts_at)?'<small>A remarcação exige mais de uma hora de antecedência.</small>':'')+
  '<div class="agenda-visit-actions">'+reminder+
   (future?action('calendar','Adicionar ao calendário'):'')+
   (future&&agendaCanMoveTime(b.starts_at)&&b.reschedule_count<20&&s.page?.published?action('move','Remarcar'):'')+
   (live||future?action('cancel','Cancelar horário',true):'')+
   (when==='due'?action('completed','Marcar como concluído')+action('no_show','Não compareceu',true):'')+
  '</div></div></details>';
}
// Use exact server counts, never the eight visible rows of a paginated list.
function agendaVisitOperationalSummary(v){
 if(!v?.asOf||v.error||v.loading)return '';
 const totals=['next','now','due','history'].map(key=>v.sections?.[key]?.total);
 if(totals.some(n=>!Number.isSafeInteger(n)||n<0))return '';
 const [next,now,due,history]=totals;
 return '<section class="agenda-operational-summary" aria-label="Resumo operacional">'+
  '<h3>Resumo operacional</h3><div class="agenda-overview-stats">'+
  '<span><strong>'+next+'</strong> reservas futuras</span>'+
  '<span><strong>'+now+'</strong> em andamento</span>'+
  '<span><strong>'+due+'</strong> a finalizar (90 dias)</span>'+
  '<span><strong>'+history+'</strong> concluídos ou ausências (30 dias)</span></div>'+
  (due?'<p>Registre a conclusão ou ausência dos atendimentos pendentes para manter o histórico correto.</p>':'<p>Nenhum atendimento pendente de finalização nos últimos 90 dias.</p>')+
  '<small>Contagens da última consulta. Não representam faturamento recebido.</small></section>';
}
function agendaVisitBody(){
 const s=agendaRuntime,v=agendaVisitScope();
 const base='<div class="agenda-visit-top"><div><h2 tabindex="-1">Atendimentos e histórico</h2>'+
  '<small>Horário de Brasília'+(v?.asOf?' · Consulta às '+agendaVisitTime(v.asOf):'')+'</small></div>'+
  '<button type="button" data-refresh class="secondary" onclick="agendaVisitLoad()"'+(v?.loading||s.busy?' disabled':'')+'>'+
  (v?.loading?'Atualizando…':'Atualizar')+'</button></div>';
 if(!v)return base;
 const alert=v.error?'<p class="agenda-error" role="alert">'+esc(v.error)+'</p>':'';
 if(!v.asOf)return base+alert;
 const page=v.sections[v.tab],disabled=v.loading||s.busy?' disabled':'';
 const tabs='<div class="agenda-visit-nav" role="group" aria-label="Filtrar atendimentos">'+
  Object.entries(agendaVisitLabels).map(([key,title])=>'<button type="button" data-view="'+key+'" aria-pressed="'+(v.tab===key)+
   '" onclick="agendaVisitTab(this.dataset.view)"'+disabled+'>'+title+' <span>'+v.sections[key].total+'</span></button>').join('')+'</div>';
 const range=v.tab==='due'?'Atendimentos encerrados nos últimos 90 dias sem registro de conclusão ou ausência.':
  v.tab==='history'?'Atendimentos concluídos e ausências dos últimos 30 dias.':'';
 let day='';
 const list=page.rows.map(saved=>{
  const row=s.bookings.find(b=>b.id===saved.id);
  if(!row||agendaVisitKind(row,v.asOf)!==v.tab)return '';
  const date=agendaVisitDay(row.starts_at);
  const heading=day!==date?'<h3>'+esc(agendaVisitHeading(date))+'</h3>':'';
  day=date;return heading+agendaVisitLine(row,v);
 }).join('');
 const pager=page.total>agendaVisitSize?'<div class="agenda-visit-pager">'+
  '<button type="button" class="secondary" onclick="agendaVisitLoad(-1)"'+(!page.start||v.error?' disabled':disabled)+'>Anterior</button>'+
  '<span>'+(page.start+1)+'–'+(page.start+page.rows.length)+' de '+page.total+'</span>'+
  '<button type="button" class="secondary" onclick="agendaVisitLoad(1)"'+(page.start+page.rows.length>=page.total||v.error?' disabled':disabled)+'>Próxima</button></div>':'';
 const empty={next:'Nenhuma reserva futura confirmada.',now:'Nenhum atendimento em andamento.',due:'Tudo em dia. Nenhum atendimento para finalizar.',history:'Nenhum resultado neste período.'};
 return base+alert+agendaVisitOperationalSummary(v)+tabs+(range?'<p class="agenda-visit-range">'+range+'</p>':'')+
  (list||(!v.error?'<p class="agenda-visit-empty">'+empty[v.tab]+'</p>':''))+pager;
}
function agendaVisitPanel(){
 return '<section class="agenda-panel" id="agenda-visits" aria-label="Atendimentos e histórico">'+agendaVisitBody()+'</section>';
}
function agendaVisitPrompt(booking,question){
 const s=agendaRuntime;
 const service=s.services.find(x=>x.id===booking.service_id)?.title||booking.service_title;
 const colleague=s.staff.find(x=>x.id===booking.staff_id)?.name||booking.staff_title;
 const pieces=[booking.customer_name||booking.page_title,service,colleague,booking.starts_at&&agendaDateTime(booking.starts_at)];
 return [question,...pieces.filter(Boolean).map(p=>String(p).replace(/\s+/g,' ').trim())].join('\n');
}
// Recheck the precise appointment that the owner saw before changing it.
async function agendaVisitStillCurrent(client,userId,booking){
 const {data:r,error}=await client.from('agenda_appointments')
  .select('id,owner_id,page_id,service_id,staff_id,starts_at,ends_at,reschedule_count,status')
  .eq('id',booking.id).eq('owner_id',userId).eq('page_id',booking.page_id).maybeSingle();
 return !error&&r?.id===booking.id&&r.owner_id===userId&&r.page_id===booking.page_id&&
  r.status==='confirmed'&&r.service_id===booking.service_id&&r.staff_id===booking.staff_id&&
  r.reschedule_count===booking.reschedule_count&&Date.parse(r.starts_at)===Date.parse(booking.starts_at)&&
  Date.parse(r.ends_at)===Date.parse(booking.ends_at);
}
async function agendaVisitAction(button){
 const v=agendaVisitScope(),s=agendaRuntime;
 if(!v||s.busy||v.loading||v.error)return;
 const {id,visitAction:action}=button.dataset;
 const b=s.bookings.find(x=>x.id===id&&x.status==='confirmed'&&x.owner_id===v.owner&&x.page_id===v.page);
 if(!b||!agendaUuid.test(id))return;
 const when=agendaVisitKind(b,Date.now());
 if(when!==v.tab||action==='move'&&!agendaCanMoveTime(b.starts_at)){
  await agendaVisitLoad();return;
 }
 if(action==='calendar'){agendaDownloadCalendar(id);return;}
 const previous=document.getElementById('agenda-visits');
 v.focus=id;
 if(action==='move'){
  v.returning=true;agendaBeginReschedule(id);return;
 }
 if(action==='cancel')await agendaCancel(id);
 else if(action==='completed'||action==='no_show')await agendaMarkAttendance(id,action);
 if(v!==agendaVisitScope()||agendaSlug())return;
 const panel=document.getElementById('agenda-visits');
 if(!panel||previous===panel){v.focus='';return;}
 let note=document.querySelector('.section.agenda > .agenda-error,.section.agenda > .agenda-note');
 if(note){
  if(s.error){
   v.error=s.error;note.remove();
   agendaVisitRefreshView();
   note=panel.querySelector('.agenda-error');
  }else panel.querySelector('.agenda-visit-top')?.after(note);
  note.tabIndex=-1;note.focus({preventScroll:true});
  note.scrollIntoView({block:'nearest'});
  s.error='';s.notice='';
 }
}
function agendaRestoreVisit(){
 const v=agendaVisitScope();
 if(!v?.returning||agendaSlug()||agendaRuntime.slug||typeof document==='undefined')return;
 v.returning=false;
 const target=document.querySelector('.agenda-visit[open] summary')||document.querySelector('#agenda-visits h2');
 if(target)requestAnimationFrame(()=>{
  if(v!==agendaVisitScope()||!target.isConnected)return;
  target.focus({preventScroll:true});target.scrollIntoView({block:'center'});
 });
}
// Keep the queue in the same authenticated page scope as the appointment lists.
// Only the selected request needs a phone number, read again at the time of contact.
const agendaQueueSize=8;
function agendaQueueState(){
 const v=agendaVisitScope();
 if(!v)return null;
 if(!v.queue)v.queue={filters:{},total:null,offset:0,seq:0,open:false,busy:false,error:'',notice:'',pick:null};
 return v.queue;
}
function agendaQueueDate(day){
 return /^\d{4}-\d{2}-\d{2}$/.test(day)&&day>=agendaToday()&&day<=agendaToday(30)&&
  Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day;
}
async function agendaQueuePage(v,filters,offset){
 const today=agendaToday();
 const query=v.client.from('agenda_waitlist')
  .select('id,page_id,owner_id,service_id,staff_id,day,customer_name,created_at,status',{count:'exact'})
  .eq('owner_id',v.owner).eq('page_id',v.page).eq('status','waiting').gte('day',today);
 if(filters.day)query.eq('day',filters.day);
 if(filters.service)query.eq('service_id',filters.service);
 if(filters.staff)query.eq('staff_id',filters.staff);
 const {data,error,count}=await query.order('day').order('created_at').order('id').range(offset,offset+agendaQueueSize-1);
 if(offset&&(error?.code==='PGRST103'||(!error&&Number.isSafeInteger(count)&&offset>=count)))
  return agendaQueuePage(v,filters,0);
 if(error||!Array.isArray(data)||!Number.isSafeInteger(count)||count<0||
  data.length!==Math.min(agendaQueueSize,count-offset)||new Set(data.map(x=>x?.id)).size!==data.length||
  data.some(x=>!agendaUuid.test(x?.id||'')||x.page_id!==v.page||x.owner_id!==v.owner||x.status!=='waiting'||
   !agendaQueueDate(x.day)||!agendaUuid.test(x.service_id||'')||x.staff_id!=null&&!agendaUuid.test(x.staff_id)||
   !Number.isFinite(Date.parse(x.created_at))||filters.day&&filters.day!==x.day||
   filters.service&&filters.service!==x.service_id||filters.staff&&filters.staff!==x.staff_id))
  throw error||Error('Invalid list of waiting customers');
 return {data,count,offset};
}
async function agendaReadQueue(v,filters,offset){
 const q=agendaQueueState();
 if(!q||v!==agendaVisitScope())return false;
 const seq=++q.seq,current=()=>v===agendaVisitScope()&&seq===q.seq;
 q.busy=true;q.pick=null;q.notice='';
 try{
  const requested={...(filters||q.filters)};
  if(requested.day&&!agendaQueueDate(requested.day)){requested.day='';offset=0;}
  const page=await agendaQueuePage(v,requested,offset??q.offset);
  if(!current())return false;
  agendaRuntime.waiting=page.data;
  q.total=page.count;q.offset=page.offset;q.filters=requested;q.error='';
  return true;
 }catch(_){
  if(current())q.error=q.total===null?'Não foi possível consultar a lista de espera. Tente atualizar.':
   'Não foi possível atualizar. A lista anterior está visível. Atualize antes de entrar em contato ou encerrar pedidos.';
  return false;
 }finally{if(current())q.busy=false;}
}
function agendaQueueRefresh(focus){
 const box=document.getElementById('agenda-queue');
 if(!box||!agendaQueueState())return;
 box.innerHTML=agendaQueueBody();
 const shortcut=document.getElementById('agenda-queue-link');
 if(shortcut)shortcut.textContent=agendaQueueLabel();
 if(focus){
  const target=box.querySelector(focus)||box.querySelector('summary');
  target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
 }
}
function agendaQueueShow(){
 const box=document.getElementById('agenda-queue');
 if(!box)return;
 box.open=true;
 box.querySelector('summary').focus({preventScroll:true});
 box.scrollIntoView({block:'start'});
}
function agendaQueueToggle(box){
 const q=agendaQueueState();
 if(!q||!box.isConnected)return;
 q.open=box.open;
 if(!box.open&&q.pick){q.pick=null;agendaQueueRefresh();}
}
async function agendaQueueLoad(mode){
 const v=agendaVisitScope(),q=agendaQueueState();
 if(!q||q.busy||agendaRuntime.busy)return;
 let filters=q.filters,offset=q.offset;
 if(mode==='filter'){
  const form=document.getElementById('agenda-queue-filters');
  const {day,service,staff}=form.elements;
  if(day.value&&!agendaQueueDate(day.value)){day.min=agendaToday();day.max=agendaToday(30);day.reportValidity();return;}
  filters={day:day.value,service:service.value,staff:staff?.value||''};offset=0;
 }else if(mode==='reset'){filters={};offset=0;}
 else if(mode===1||mode===-1){
  offset+=mode*agendaQueueSize;
  if(q.error||offset<0||offset>=q.total)return;
 }
 const task=agendaReadQueue(v,filters,offset);
 agendaQueueRefresh();
 await task;
 if(q===agendaQueueState())agendaQueueRefresh(q.error?'[data-queue-refresh]':'.agenda-queue-results');
}
function agendaQueueInvitation(row,slug){
 const link=new URL('https://tamao.com.br/agenda/');
 link.searchParams.set('profissional',slug);
 const options=new URLSearchParams({vaga:row.service_id,dia:row.day});
 if(row.staff_id)options.set('equipe',row.staff_id);
 link.hash=options.toString();
 return link.href;
}
function agendaQueueChoice(profile){
 const hash=String(location.hash||'');
 if(!hash.startsWith('#vaga='))return null;
 const params=new URLSearchParams(hash.slice(1));
 const serviceId=params.get('vaga'),staffId=params.get('equipe')||'',day=params.get('dia');
 const team=profile.staff||[];
 if(!agendaQueueDate(day)||!agendaUuid.test(serviceId||'')||
  !(profile.services||[]).some(x=>x.id===serviceId)||
  (staffId?!team.some(x=>x.id===staffId):team.length>0))return {expired:true};
 return {serviceId,staffId,day};
}
function agendaQueueInfo(row){
 const s=agendaRuntime;
 return [s.services.find(x=>x.id===row.service_id)?.title||'Atendimento',
  s.staff.find(x=>x.id===row.staff_id)?.name].filter(Boolean).join(' · ');
}
async function agendaQueueCheck(id){
 const s=agendaRuntime,v=agendaVisitScope(),q=agendaQueueState();
 if(!v||!q||s.busy||q.busy||q.error||!agendaUuid.test(id))return;
 const row=s.waiting.find(x=>x.id===id&&x.owner_id===v.owner&&x.page_id===v.page);
 if(!row)return;
 const pick=q.pick={id},seq=++q.seq;
 const current=()=>v===agendaVisitScope()&&q.seq===seq&&q.pick===pick;
 q.busy=true;q.notice='';
 agendaQueueRefresh();
 try{
  if(!s.page?.published||!agendaSlugPattern.test(s.page.slug)||!agendaQueueDate(row.day)||
     !s.services.some(x=>x.id===row.service_id&&x.active)||
     (row.staff_id?!s.staff.some(x=>x.id===row.staff_id&&x.active):s.staff.some(x=>x.active))){
   pick.info='A data, o serviço ou a equipe já não estão disponíveis nesta agenda.';return;
  }
  const day=await agendaReadSlotDay(v.client,row.service_id,row.day,row.staff_id,false);
  if(!current())return;
  const slots=day.slots.filter(x=>agendaCanMoveTime(x.starts_at)&&agendaVisitDay(x.starts_at)===row.day&&
   agendaVisitTime(x.starts_at)===x.label);
  if(!slots.length){
   pick.info=day.closed?'Agenda fechada nesta data.':'Sem horários livres para este pedido. A pessoa continua na fila.';return;
  }
  // The requester may have withdrawn consent while we checked availability.
  const {data:r,error}=await v.client.from('agenda_waitlist')
   .select('id,page_id,owner_id,status,service_id,staff_id,day,customer_phone,customer_name')
   .eq('id',id).eq('owner_id',v.owner).eq('page_id',v.page).eq('status','waiting').maybeSingle();
  if(!current())return;
  if(error)throw error;
  if(r?.id!==id||r.owner_id!==v.owner||r.page_id!==v.page||r.status!=='waiting'||r.day!==row.day||
   r.service_id!==row.service_id||r.staff_id!==row.staff_id||r.customer_name!==row.customer_name){
   q.error='Este pedido mudou ou saiu da fila. Atualize a lista para continuar.';q.pick=null;return;
  }
  const digits=agendaVisitPhone(r.customer_phone);
  if(!digits){pick.info='O contato informado não tem um número de WhatsApp válido com DDD.';return;}
  const link=agendaQueueInvitation(row,s.page.slug);
  const message='Olá, '+String(row.customer_name).replace(/\s+/g,' ').trim()+'! Aqui é '+s.page.title+
   '. Na última consulta havia horário livre para '+agendaQueueInfo(row)+' em '+agendaDateOnly(row.day)+
   '. Confira as vagas e confirme o horário que preferir. A mensagem não reserva a vaga. '+link;
  pick.url='https://wa.me/'+digits+'?text='+encodeURIComponent(message);
  pick.times=slots.slice(0,4).map(x=>x.label).join(' · ')+(slots.length>4?' e mais '+(slots.length-4):'');
  pick.until=Math.min(Date.now()+60000,...slots.map(x=>Date.parse(x.starts_at)-3600000));
  // Retire the link without disrupting a filter or another open request.
  setTimeout(()=>{
   if(!current())return;
   q.pick={id,info:'A consulta venceu. Confira as vagas novamente.'};
   const answer=document.querySelector('#agenda-queue [data-request="'+id+'"] [data-queue-feedback]');
   if(answer)answer.textContent=q.pick.info;
  },Math.max(0,pick.until-Date.now()));
 }catch(_){
  if(current())pick.info='Não foi possível conferir as vagas e o contato. Tente novamente.';
 }finally{
  if(v===agendaVisitScope()&&seq===q.seq){
   q.busy=false;
   agendaQueueRefresh(q.error?'[data-queue-refresh]':q.pick?'[data-queue-feedback]':'');
  }
 }
}
function agendaQueueContact(link){
 const q=agendaQueueState();
 if(!q||q.busy||q.error||agendaRuntime.busy||!q.pick||q.pick.url!==link.href)return false;
 if(q.pick.until>Date.now()&&link.closest('[data-request]')?.dataset.request===q.pick.id)return true;
 q.pick={id:q.pick.id,info:'A consulta venceu. Confira as vagas novamente antes de abrir o WhatsApp.'};
 agendaQueueRefresh('[data-queue-feedback]');return false;
}
function agendaQueueLabel(){
 const q=agendaQueueState();
 const filtered=q&&Object.values(q.filters).some(Boolean);
 return 'Lista de espera'+(q?.total!=null?' · '+q.total+(filtered?' no filtro':''):'');
}
function agendaQueueRow(w,q){
 const lock=!q||q.error||q.busy||agendaRuntime.busy?' disabled':'';
 const pick=q?.pick?.id===w.id?q.pick:null;
 const id=esc(w.id);
 const summary='<span><strong>'+esc(w.customer_name||'Cliente')+'</strong><small>'+esc(agendaQueueInfo(w))+
  '</small></span>';
 const show=pick&&!q.busy?'<div class="agenda-queue-answer" tabindex="-1" role="status" data-queue-feedback>'+
  (pick.info?esc(pick.info):'<strong>Horários disponíveis</strong><span>'+esc(pick.times)+'</span>'+
   '<span>A disponibilidade pode mudar. Abrir a conversa não envia a mensagem nem encerra o pedido.</span>'+
   '<a class="agenda-wa" href="'+esc(pick.url)+'" onclick="return agendaQueueContact(this)" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>')+
  '</div>':'';
 return '<details class="agenda-queue-row" data-request="'+id+'"'+(pick?' open':'')+'>'+
  '<summary>'+summary+'</summary><div class="agenda-queue-tools">'+
  '<small>Pedido de '+esc(agendaDateTime(w.created_at))+'</small>'+
  '<button type="button" class="primary" data-check="'+id+'" onclick="agendaQueueCheck(this.dataset.check)"'+lock+'>'+
   (pick&&q.busy?'Conferindo…':pick?'Conferir novamente':'Conferir vagas')+'</button>'+show+
  '<div class="agenda-queue-end">'+
   '<button type="button" class="secondary" data-id="'+id+'" onclick="agendaCloseWaitlist(this.dataset.id,true)"'+lock+'>Marcar como contatado</button>'+
   '<button type="button" class="secondary agenda-queue-remove" data-id="'+id+'" onclick="agendaCloseWaitlist(this.dataset.id,false)"'+lock+'>Remover da fila</button>'+
  '</div></div></details>';
}
function agendaQueueBody(){
 const s=agendaRuntime,q=agendaQueueState(),f=q?.filters||{};
 const disabled=q?.busy||s.busy?' disabled':'';
 const filtered=Object.values(f).some(Boolean);
 const choices=(items,key,title,all)=>'<option value="">'+all+'</option>'+items.map(x=>
  '<option value="'+esc(x.id)+'"'+(f[key]===x.id?' selected':'')+'>'+esc(x[title])+'</option>').join('');
 const filters='<details class="agenda-queue-filterbox"'+(filtered?' open':'')+'>'+
  '<summary>'+(filtered?'Filtros aplicados':'Filtrar por data, serviço ou profissional')+'</summary>'+
  '<form id="agenda-queue-filters" onsubmit="event.preventDefault();agendaQueueLoad(\'filter\')">'+
  '<label>Data desejada<input name="day" type="date" min="'+agendaToday()+'" max="'+agendaToday(30)+'" value="'+esc(f.day||'')+'"'+disabled+'></label>'+
  '<label>Serviço<select name="service"'+disabled+'>'+choices(s.services,'service','title','Todos os serviços')+'</select></label>'+
  (s.staff.length?'<label>Profissional<select name="staff"'+disabled+'>'+choices(s.staff,'staff','name','Toda a equipe')+'</select></label>':'')+
  '<button type="submit" class="primary"'+disabled+'>Filtrar</button>'+
  (filtered?'<button type="button" class="secondary" onclick="agendaQueueLoad(\'reset\')"'+disabled+'>Limpar filtros</button>':'')+'</form></details>';
 let day='';
 const rows=s.waiting.map(w=>{
  const head=day===w.day?'':'<h3>'+esc(agendaVisitHeading(w.day))+'</h3>';
  day=w.day;return head+agendaQueueRow(w,q);
 }).join('');
 const range=q?.total&&s.waiting.length?((q.offset+1)+'–'+(q.offset+s.waiting.length)+' de '+q.total):'';
 const pager=q?.total>agendaQueueSize?'<div class="agenda-visit-pager">'+
  '<button class="secondary" type="button" onclick="agendaQueueLoad(-1)"'+(!q.offset||q.error?' disabled':disabled)+'>Anterior</button>'+
  '<span>'+range+'</span><button class="secondary" type="button" onclick="agendaQueueLoad(1)"'+
  (q.offset+agendaQueueSize>=q.total||q.error?' disabled':disabled)+'>Próxima</button></div>':'';
 return '<summary>'+esc(agendaQueueLabel())+'</summary><div class="agenda-queue-content">'+
  '<div class="agenda-queue-top"><p>Confira as vagas antes de chamar pelo WhatsApp. O contato é manual, sem disparos automáticos.</p>'+
  '<button type="button" class="secondary" data-queue-refresh onclick="agendaQueueLoad()"'+disabled+'>Atualizar</button></div>'+
  (q?.total||filtered?filters:'')+
  (q?.notice?'<p class="agenda-note" tabindex="-1" role="status">'+esc(q.notice)+'</p>':'')+
  (q?.error?'<p class="agenda-error" tabindex="-1" role="alert">'+esc(q.error)+'</p>':'')+
  '<div class="agenda-queue-results" tabindex="-1" role="status">'+
  (q?.busy?'Consultando…':q?.error?'':range?'Em ordem de data e chegada · '+range:
   q?.total===0?(filtered?'Nenhum pedido com esses filtros.':'Nenhum pedido em espera para hoje ou os próximos dias.'):'')+'</div>'+
  rows+pager+'</div>';
}
function agendaQueuePanel(){
 const q=agendaQueueState();
 return '<details id="agenda-queue" class="agenda-panel" ontoggle="agendaQueueToggle(this)"'+
  (q?.open||q?.error?' open':'')+'>'+agendaQueueBody()+'</details>';
}
// Consulta explícita, sem somar horários sobrepostos de serviços diferentes.
function agendaCommercialCapacity(slots,duration,price){
 if(!Number.isSafeInteger(duration)||duration<=0||!Number.isSafeInteger(price)||price<0)return null;
 const starts=[...new Set(slots.map(x=>Date.parse(x.starts_at)))].sort((a,b)=>a-b);
 if(starts.some(x=>!Number.isFinite(x)))return null;
 let count=0,end=-Infinity;
 for(const start of starts){if(start>=end){count++;end=start+duration*60000;}}
 const gross=count*price;
 return Number.isSafeInteger(gross)?{count,gross}:null;
}
// Consultas consecutivas, limitadas à janela pública de reservas.
function agendaCommercialDays(day,period,today,limit){
 if(![1,3,7].includes(period)||!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<today||day>limit)return [];
 const date=new Date(day+'T12:00:00Z');
 if(!Number.isFinite(date.valueOf())||date.toISOString().slice(0,10)!==day)return [];
 const days=[];
 for(let i=0;i<period;i++){
  const candidate=date.toISOString().slice(0,10);
  if(candidate>limit)break;
  days.push(candidate);date.setUTCDate(date.getUTCDate()+1);
 }
 return days;
}
// A página com equipe ativa exige um profissional por consulta. O fechamento é da página inteira.
async function agendaCommercialTeamDay(client,service,day,team,current){
 const closure=await client.rpc('agenda_day_is_closed',{p_service_id:service,p_day:day});
 if(!current())return null;
 if(closure.error||typeof closure.data!=='boolean')throw Error('invalid day closure');
 if(closure.data)return {day,closed:true,slots:[]};
 const starts=new Map(),members=[];
 for(let i=0;i<team.length;i+=3){
  const group=team.slice(i,i+3);
  const rows=await Promise.all(group.map(member=>
   agendaReadSlotDay(client,service,day,member.id,false,true,closure)));
  if(!current())return null;
  rows.forEach(({slots},index)=>{
   const labels=new Set();
   for(const slot of slots){
    const instant=Date.parse(slot.starts_at);
    const previous=starts.get(instant);
    if(previous){
     if(previous.label!==slot.label)throw Error('conflicting staff slot');
    }else{
     if(agendaVisitDay(instant)!==day||agendaVisitTime(instant)!==slot.label)throw Error('inconsistent staff slot');
     starts.set(instant,slot);
    }
    labels.add(slot.label);
   }
   if(labels.size)members.push({name:group[index].name,labels:[...labels].sort()});
  });
 }
 return {day,closed:false,slots:[...starts.values()],members};
}
async function agendaCommercialScan(client,service,staff,days,current,progress,team=[]){
 const results=[];
 for(const day of days){
  if(!current())return null;
  progress(results.length+1,days.length);
  const result=team.length?await agendaCommercialTeamDay(client,service,day,team,current):
   await agendaReadSlotDay(client,service,day,staff,false,true);
  if(!result||!current())return null;
  if(result.day!==day)throw Error('invalid commercial day');
  results.push(result);
 }
 return results;
}
// An invitation contains only public page/service/staff identifiers and a date.
const agendaCommercialScopes=new WeakMap();
function agendaCommercialCampaignEligible(s,service,staff){
 return !!s.user?.id&&!!s.page?.published&&agendaSlugPattern.test(String(s.page.slug||''))&&
  String(s.page.slug).length<=60&&agendaUuid.test(service)&&s.services.some(x=>x.active&&x.id===service)&&
  (staff?agendaUuid.test(staff)&&s.staff.some(x=>x.active&&x.id===staff):!s.staff.some(x=>x.active));
}
function agendaCommercialCampaignMessage(page,service,staff,day){
 const clean=value=>String(value||'').replace(/\s+/g,' ').trim();
 const link=agendaQueueInvitation({service_id:service.id,staff_id:staff?.id||'',day},page.slug);
 const text='Agende '+clean(service.title)+' em '+clean(page.title)+(staff?' com '+clean(staff.name):'')+
  ' para '+agendaDateOnly(day)+'. Confira os horários atualizados e reserve pelo TAMÃO: '+link;
 return {text,link};
}
function agendaCommercialCampaignCurrent(out,scope){
 const s=agendaRuntime;
 return out.isConnected&&agendaCommercialScopes.get(out)===scope&&s.client===scope.client&&
  s.user?.id===scope.owner&&s.page?.id===scope.page&&s.page?.slug===scope.slug&&s.epoch===scope.epoch&&
  agendaCommercialCampaignEligible(s,scope.service,scope.staff);
}
async function agendaCommercialPrepare(button){
 const out=button.closest('[data-commercial-result]'),row=button.closest('.agenda-commercial-day');
 const scope=out&&agendaCommercialScopes.get(out),target=row?.querySelector('[data-commercial-campaign]');
 const day=button.dataset.day;
 if(!scope||!target||scope.busy||button.disabled||!scope.days.has(day)||!agendaQueueDate(day)||
  !agendaCommercialCampaignCurrent(out,scope))return;
 const buttons=[...out.querySelectorAll('[data-commercial-prepare]')];
 scope.busy=true;buttons.forEach(x=>x.disabled=true);
 target.textContent='Conferindo os horários desta data…';
 const current=()=>button.isConnected&&agendaCommercialCampaignCurrent(out,scope)&&agendaQueueDate(day);
 try{
  const result=await agendaReadSlotDay(scope.client,scope.service,day,scope.staff,false,true);
  if(!current())return;
  if(result.closed||!result.slots.length){
   target.textContent='Não há horários livres agora. Atualize a comparação antes de divulgar.';return;
  }
  const s=agendaRuntime,service=s.services.find(x=>x.active&&x.id===scope.service),
   staff=scope.staff?s.staff.find(x=>x.active&&x.id===scope.staff):null;
  const message=agendaCommercialCampaignMessage(s.page,service,staff,day);
  target.innerHTML='<label>Mensagem para divulgar<textarea readonly rows="3">'+esc(message.text)+'</textarea></label>'+
   '<div class="agenda-commercial-actions"><button type="button" class="secondary" onclick="agendaCommercialCopy(this)">Copiar mensagem</button>'+
   '<a class="agenda-action-link" target="_blank" rel="noopener noreferrer" href="'+esc('https://wa.me/?text='+encodeURIComponent(message.text))+'">Abrir WhatsApp</a>'+
   '<a class="agenda-action-link" target="_blank" rel="noopener noreferrer" href="'+esc(message.link)+'">Conferir link</a></div>'+
   '<p class="tiny muted">Envio manual. A pessoa consulta as vagas atuais e escolhe o horário.</p><p role="status" data-commercial-copy-status></p>';
 }catch{if(current())target.textContent='Não foi possível confirmar as vagas. Tente novamente.';}
 finally{
  scope.busy=false;
  if(out.isConnected&&agendaCommercialScopes.get(out)===scope)buttons.forEach(x=>x.disabled=false);
  if(button.isConnected&&!current())target.textContent='';
 }
}
async function agendaCommercialCopy(button){
 const target=button.closest('[data-commercial-campaign]'),out=button.closest('[data-commercial-result]');
 const scope=out&&agendaCommercialScopes.get(out),field=target?.querySelector('textarea'),status=target?.querySelector('[data-commercial-copy-status]');
 if(!field||!status||!scope||!agendaCommercialCampaignCurrent(out,scope))return;
 try{
  await navigator.clipboard.writeText(field.value);
  if(button.isConnected&&agendaCommercialCampaignCurrent(out,scope))status.textContent='Mensagem copiada.';
 }catch{
  if(button.isConnected&&agendaCommercialCampaignCurrent(out,scope)){
   field.focus();field.select();status.textContent='Mensagem selecionada. Copie pelo menu do seu aparelho.';
  }
 }
}
function agendaCommercialResults(results,selected,campaign=false,requiresStaff=false){
 const rows=results.map(result=>{
  const labels=[...new Set(result.slots.map(x=>x.label))].sort();
  const estimate=agendaCommercialCapacity(result.slots,Number(selected.duration_min),Number(selected.price_cents));
  const detail=result.closed?'Sem atendimento nesta data.':labels.length?
   labels.length+' '+(labels.length===1?'opção de início disponível':'opções de início disponíveis'):'Nenhum horário disponível.';
  return '<li class="agenda-commercial-day'+(!result.closed&&labels.length?' has-slots':'')+'">'+
   '<div class="agenda-commercial-day-head"><strong>'+esc(agendaVisitHeading(result.day))+'</strong>'+
   '<span>'+esc(detail)+'</span></div>'+
   (!result.closed&&labels.length?'<p class="agenda-commercial-times">'+esc(labels.join(' · '))+'</p>':'')+
   (result.members?.length?'<details class="agenda-commercial-team"><summary>Horários por profissional</summary>'+
    result.members.map(member=>'<p class="agenda-commercial-times"><strong>'+esc(member.name)+'</strong> '+
     esc(member.labels.join(' · '))+'</p>').join('')+'</details>':'')+
   (!result.closed&&estimate?.count>0?'<div class="agenda-commercial-estimate"><span>'+
    estimate.count+' '+(estimate.count===1?'atendimento possível':'atendimentos possíveis')+'</span>'+
    '<strong>Até '+agendaMoney(estimate.gross)+' brutos</strong></div>':'')+
   (campaign&&!result.closed&&labels.length?'<button type="button" class="secondary agenda-commercial-prepare" data-commercial-prepare data-day="'+esc(result.day)+'" onclick="agendaCommercialPrepare(this)">Preparar divulgação</button><div class="agenda-commercial-campaign" data-commercial-campaign></div>':'')+'</li>';
 }).join('');
 return '<div class="agenda-commercial-summary"><strong>'+results.filter(x=>!x.closed&&x.slots.length).length+
  ' de '+results.length+' '+(results.length===1?'dia consultado':'dias consultados')+' com horários livres</strong>'+
  '<span>Disponibilidade no momento da consulta. Atualize antes de divulgar.</span>'+
  (requiresStaff?'<span>Para gerar um link de divulgação específico, selecione um profissional.</span>':'')+'</div>'+
  '<ul class="agenda-commercial-days">'+rows+'</ul>'+
  '<p class="tiny muted">Cenário por dia, para um atendimento por vez, sem sobreposição, se todos forem vendidos. Não representa faturamento recebido, receita garantida ou capacidade total da equipe.</p>';
}
function agendaCommercialPanel(){
 const s=agendaRuntime;
 const services=s.services.filter(x=>x.active),staff=s.staff.filter(x=>x.active);
 if(!s.page?.published||!services.length)return '';
 return '<section class="agenda-panel agenda-commercial-panel" aria-label="Oportunidades comerciais"><h2>Oportunidades comerciais</h2>'+
 '<p>Compare os próximos dias de um serviço e descubra quando divulgar sua agenda.</p>'+
 '<form onchange="this.parentElement.querySelector(\'[data-commercial-result]\').textContent=\'\';" onsubmit="agendaCommercialQuery(event);return false;"><label>Serviço<select name="service">'+
 services.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.title)+'</option>').join('')+'</select></label>'+
 (staff.length?'<label>Profissional<select name="staff">'+
 (staff.length>1?'<option value="">Toda a equipe (uma opção por horário)</option>':'')+
 staff.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('')+'</select></label>':'')+
 '<div class="agenda-commercial-filters"><label>Data inicial<input type="date" name="day" required min="'+agendaToday()+'" max="'+agendaToday(30)+'" value="'+agendaToday()+'"></label>'+
 '<label>Período<select name="period"><option value="1">1 dia</option><option value="3">3 dias</option><option value="7">7 dias</option></select></label></div>'+
 '<button type="submit" class="secondary">Consultar horários livres</button></form>'+
 '<div data-commercial-result aria-live="polite"></div></section>';
}
async function agendaCommercialQuery(ev){
 ev.preventDefault();
 const form=ev.currentTarget,s=agendaRuntime,client=s.client,page=s.page?.id,owner=s.user?.id,epoch=s.epoch;
 const out=form.parentElement.querySelector('[data-commercial-result]');
 const controls=[...form.querySelectorAll('button,select,input')];
 if(controls.some(x=>x.disabled))return;
 const active=s.staff.filter(x=>x.active).map(({id,name})=>({id,name}));
 const data=new FormData(form),service=String(data.get('service')),staff=String(data.get('staff')||(active.length===1?active[0].id:'')),
  day=String(data.get('day')),period=Number(data.get('period'));
 const selected=s.services.find(x=>x.active&&x.id===service),days=agendaCommercialDays(day,period,agendaToday(),agendaToday(30));
 if(!client||!owner||!s.page?.published||!selected||!days.length||active.some(x=>!x.id)||(staff&&!active.some(x=>x.id===staff))){
  out.textContent='Confira o serviço, profissional e período antes de consultar.';return;
 }
 const duration=selected.duration_min,price=selected.price_cents;
 controls.forEach(x=>x.disabled=true);
 agendaCommercialScopes.delete(out);
 out.textContent='Consultando…';
 const current=()=>form.isConnected&&s.client===client&&s.user?.id===owner&&s.page?.id===page&&s.page.published&&s.epoch===epoch&&
  s.services.some(x=>x.active&&x.id===service&&x.duration_min===duration&&x.price_cents===price)&&
  (staff?s.staff.some(x=>x.active&&x.id===staff):
   s.staff.filter(x=>x.active).length===active.length&&active.every(member=>
    s.staff.some(x=>x.active&&x.id===member.id&&x.name===member.name)));
 try{
  const results=await agendaCommercialScan(client,service,staff,days,current,(n,total)=>{
   out.textContent='Consultando dia '+n+' de '+total+'…';
  },staff?[]:active);
  if(!results||!current())return;
  const campaign=agendaCommercialCampaignEligible(s,service,staff);
  if(campaign)agendaCommercialScopes.set(out,{client,owner,page,epoch,slug:s.page.slug,service,staff,busy:false,
   days:new Set(results.filter(x=>!x.closed&&x.slots.length).map(x=>x.day))});
  out.innerHTML=agendaCommercialResults(results,selected,campaign,!staff&&s.staff.some(x=>x.active));
 }catch{if(current())out.textContent='Não foi possível concluir a consulta. Nenhum resultado parcial foi exibido. Tente novamente.';}
 finally{if(form.isConnected){
  controls.forEach(x=>x.disabled=false);
  if(!current())out.textContent='';
 }}
}
function agendaOwnerEditor(){
 const s=agendaRuntime,p=s.page||{},link=p.published&&p.slug?agendaShareLink(p.slug):'';
 if(!p.id)return agendaQuickStartView();
 const draft=s.serviceDraft?.owner===s.user?.id&&s.serviceDraft?.page===p.id&&!s.services.length?s.serviceDraft:null;
 const photo=(p.photo_paths||[]).length;
 const allDays=agendaDays.map(agendaDayFields).join('');
 const serviceCards=s.services.map(service=>
  '<form class="agenda-service-row" data-edit="service-'+esc(service.id)+'" data-id="'+esc(service.id)+'" onsubmit="return agendaSaveService(event)">'+
  '<label>Serviço<input name="title" required minlength="3" maxlength="100" value="'+esc(service.title)+'"></label>'+
  '<label>Duração<select name="duration">'+[15,30,45,60,75,90,120,150,180,240].map(m=>
    '<option value="'+m+'"'+(Number(service.duration_min)===m?' selected':'')+'>'+m+' min</option>').join('')+'</select></label>'+
  '<label>Preço R$<input name="price" required inputmode="decimal" type="text" maxlength="8" pattern="[0-9]+([.,][0-9]{1,2})?" value="'+(service.price_cents/100).toFixed(2).replace('.',',')+'"></label>'+
  '<button class="secondary" type="submit"'+(s.busy?' disabled':'')+'>Salvar</button>'+
  '<button class="secondary" type="button" onclick="agendaToggleService(\''+esc(service.id)+'\')"'+(s.busy?' disabled':'')+'>'+ (service.active?'Pausar':'Reativar')+'</button>'+agendaEditBar()+'</form>'
 ).join('');
 const active=s.services.filter(x=>x.active).length;
 const fits=agendaScheduleFits(s.services,s.hours),ready=!!p.published&&fits;
 const profileForm='<section class="agenda-panel agenda-owner-profile">'+(p.published?'<h2>Minha página</h2>':'')+
  '<form id="agenda-profile-form" data-edit="profile" onsubmit="return agendaSaveProfile(event)">'+
   (!p.published?'<strong class="agenda-review-identity">'+esc(p.title)+' · '+esc(p.city)+'</strong>'+(fits?agendaSavedWeek():'')+
    '<span class="agenda-review-link">'+esc(agendaShareLink(p.slug).replace('https://',''))+'</span>'+
    '<details class="agenda-profile-options"><summary>Editar nome, link, cidade, contato e fotos</summary><div>':'')+
   '<label>Nome do estabelecimento<input required minlength="3" maxlength="100" name="title" value="'+esc(p.title||'')+'" placeholder="Ex.: Barbearia do João"></label>'+
   '<label>Link personalizado<input required minlength="4" maxlength="60" pattern="[a-z0-9]+(-[a-z0-9]+)*" name="slug" value="'+esc(p.slug||'')+'" placeholder="barbearia-do-joao"></label>'+
   '<label>Apresentação<textarea name="about" maxlength="1000" rows="3">'+esc(p.about||'')+'</textarea></label>'+
   '<label>Cidade<input name="city" minlength="2" maxlength="100" required value="'+esc(p.city||'')+'"></label>'+
   '<label>Bairro ou região (opcional)<input maxlength="120" name="public_area" value="'+esc(p.public_area||'')+'"></label>'+
   '<label>WhatsApp com DDI (opcional)<input name="whatsapp" type="tel" pattern="\\+[1-9][0-9]{7,14}" value="'+esc(p.whatsapp_e164||'')+'" placeholder="+5555999999999"></label>'+
   '<label>Fotos da página (até 6 imagens, JPG/PNG/WebP, 5 MB por imagem)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"'+(photo>=6?' disabled':'')+'></label>'+
   agendaPhotoStrip(p.photo_paths)+
   (p.published?'':'</div></details>')+
   (p.published||fits?'<label class="agenda-publish"><input type="checkbox" name="published"'+(p.published?' checked':'')+'> Disponibilizar minha página para agendamentos</label>':'<p>Para publicar, salve um serviço ativo e um expediente que comporte a duração do atendimento.</p><input type="checkbox" name="published" hidden disabled>')+
   agendaEditBar()+
   '<button type="submit" class="primary"'+(s.busy?' disabled':'')+'>' +(p.published?'Salvar minha página':'Salvar em privado')+'</button>'+
  '</form>'+
  '<p class="tiny muted">A página é gratuita. Por enquanto, reservas não recebem sinal antecipado.</p></section>';
 const appearance=(typeof agendaDesignOwnerEditor==='function'?agendaDesignOwnerEditor():'')+agendaNativePageOwnerPanel(p.id);
 const stat=(n,singular,plural)=>'<span><strong>'+n+'</strong> '+(n===1?singular:plural)+'</span>';
 const showVisits=!!(p.published||s.bookings.length||agendaVisitScope()?.error);
 const showQueue=!!(p.published||s.waiting.length||agendaQueueState()?.error||agendaQueueState()?.open);
 return '<div class="agenda-owner-grid'+(p.published?'':' agenda-private-editor')+'" oninput="agendaEditOwnerField(event)" onchange="agendaEditOwnerField(event)">'+
  '<section class="agenda-panel agenda-owner-overview">'+
   '<span class="section-kicker">MINHA AGENDA</span>'+
   '<h1>'+esc(p.title)+'</h1>'+
   (!p.published?'<p class="agenda-status">Página privada'+(p.city?' · '+esc(p.city):'')+'</p>':ready?'<p class="agenda-status">Recebendo reservas'+(p.city?' · '+esc(p.city):'')+'</p>':
    '<p class="agenda-status">Ainda falta configurar a agenda.</p>')+
   (showVisits?'<div class="agenda-overview-stats">'+
    '<span id="agenda-upcoming-count">'+agendaUpcomingLabel()+'</span>'+
    stat(active,'serviço ativo','serviços ativos')+
    stat(s.hours.length,'dia por semana','dias por semana')+
   '</div>':'')+
   (showQueue?'<button type="button" class="secondary" id="agenda-queue-link" onclick="agendaQueueShow()" aria-controls="agenda-queue">'+esc(agendaQueueLabel())+'</button>':'')+
   (link&&ready?(s.bookings.length?'<details class="agenda-visit-share"><summary>Compartilhar agenda e QR Code</summary>':'')+'<p class="agenda-link">Seu link <a href="'+esc(link)+'">'+esc(link)+'</a></p>'+
    '<div class="agenda-overview-actions">'+
     '<button type="button" class="primary" onclick="agendaSharePublicLink()">Compartilhar agenda</button>'+
     '<button type="button" class="secondary" onclick="agendaCopyLink()">Copiar link</button>'+
     '<button type="button" class="secondary" id="agenda-qr-toggle" aria-controls="agenda-share-qr" aria-expanded="'+s.qrOpen+'" onclick="agendaToggleQr()"'+(s.qrBusy?' disabled':'')+'>'+agendaQrLabel()+'</button>'+
     '<a class="agenda-action-link" href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">Ver como cliente</a></div>'+
     '<p id="agenda-share-feedback" class="agenda-share-feedback" role="status" aria-live="polite"></p>'+
     '<div id="agenda-share-qr">'+agendaQrPanel()+'</div>'+(s.bookings.length?'</details>':''):
    p.published?'<p class="tiny muted">Confira se o expediente comporta pelo menos um serviço ativo.</p>':agendaOwnerGuide())+
  '</section>'+
  (showVisits?agendaVisitPanel():'')+
  agendaCommercialPanel()+
  (showQueue?agendaQueuePanel():'')+
  (p.published?appearance:'')+
  '<section id="agenda-service-setup" class="agenda-panel"><h2>Serviços e preços</h2>'+
   (p.id?'<form class="agenda-service-row" data-edit="service-new" onsubmit="return agendaSaveService(event)">'+
    '<label>Serviço<input required minlength="3" maxlength="100" name="title" placeholder="Ex.: Corte masculino" value="'+esc(draft?.title||'')+'"></label>'+
    '<label>Duração<select name="duration">'+[15,30,45,60,75,90,120,150,180,240].map(m=>'<option value="'+m+'"'+(m===(draft?.duration||30)?' selected':'')+'>'+m+' min</option>').join('')+'</select></label>'+
    '<label>Preço R$<input type="text" name="price" inputmode="decimal" maxlength="8" pattern="[0-9]+([.,][0-9]{1,2})?" required placeholder="0,00" value="'+esc(draft?.price||'')+'"></label>'+
    '<button class="primary" type="submit"'+(s.busy?' disabled':'')+'>Adicionar serviço</button>'+agendaEditBar()+'</form>'+serviceCards:
    '<p>Salve sua página para adicionar os serviços.</p>')+
  '</section>'+
  '<details class="agenda-hours-wrap"'+(s.hoursOpen||!s.hours.length?' open':'')+
   ' ontoggle="agendaRememberPanel(\'hours\',this.open)"><summary>Horários de atendimento'+(s.hours.length===1?' · 1 dia':s.hours.length?' · '+s.hours.length+' dias':'')+'</summary>'+ 
  '<section id="agenda-hours-setup" class="agenda-panel" aria-label="Meus horários"><p>Marque os dias e ajuste o início e o fim do atendimento. Horário de Brasília.</p>'+
   (p.id?'<form data-edit="hours" onsubmit="return agendaSaveHours(event)">'+
    '<div class="agenda-week-count" role="status"></div><div class="agenda-week-grid">'+allDays+'</div>'+agendaEditBar()+
    '<button type="submit" class="primary"'+(s.busy?' disabled':'')+'>Salvar horários</button></form>':
    '<p>Salve sua página para configurar a agenda.</p>')+'</section>'+
  '</details>'+ 
  (!p.published?'<details class="agenda-owner-review agenda-other-pages"'+(s.reviewOpen?' open':'')+' ontoggle="agendaRememberPanel(\'review\',this.open)"><summary>'+
   (fits?'Revisar e publicar':'Dados da página e link')+'</summary>'+profileForm+'</details>'+
   (appearance?'<details class="agenda-other-pages agenda-owner-look"'+(s.appearanceOpen?' open':'')+' ontoggle="agendaRememberPanel(\'appearance\',this.open)"><summary>Personalizar visual e divulgação</summary>'+appearance+'</details>':''):'')+
  (!p.published&&!s.bookings.length&&!s.waiting.length?'<details class="agenda-other-pages"><summary>Histórico e lista de espera</summary>':'')+
  (showVisits?'':agendaVisitPanel())+
  (showQueue?'':agendaQueuePanel())+
  (!p.published&&!s.bookings.length&&!s.waiting.length?'</details>':'')+
  '<details class="agenda-more"'+(s.advancedOpen||p.published&&!ready?' open':'')+
   ' ontoggle="agendaRememberPanel(\'advanced\',this.open)"><summary>'+(p.published?'Personalizar página, equipe e ajustes opcionais':'Equipe, folgas e ajustes opcionais')+'</summary>'+ 
  '<div class="agenda-more-grid">'+
  (p.published?profileForm:'')+
  '<section class="agenda-panel"><h2>Equipe e agendas simultâneas</h2>'+
   '<p>Cadastre até 12 colaboradores. Cada um terá horários livres independentes, dentro do expediente geral do estabelecimento.</p>'+
   (p.id?'<form class="agenda-staff-add" onsubmit="return agendaSaveStaff(event)">'+
    '<label>Nome do colaborador<input name="name" required minlength="2" maxlength="70" placeholder="Ex.: Ana"></label>'+
    '<button type="submit" class="primary"'+(s.busy||s.staff.length>=12?' disabled':'')+'>Adicionar colaborador</button></form>'+
    (s.staff.length?'<div class="agenda-staff-list">'+s.staff.map(t=>
     '<div><strong>'+esc(t.name)+'</strong><span>'+(t.active?'Recebendo agendamentos':'Pausado')+'</span>'+
     '<button type="button" class="secondary" data-staff="'+esc(t.id)+
     '" onclick="agendaToggleStaff(this.dataset.staff)">'+(t.active?'Pausar agenda':'Reativar')+'</button></div>').join('')+'</div>':
     '<p class="tiny muted">Sem equipe cadastrada, a agenda individual permanece disponível.</p>'):
    '<p>Salve a página para cadastrar colaboradores.</p>')+'</section>'+
  '<section class="agenda-panel"><h2>Folgas e dias indisponíveis</h2>'+
   '<p>Marque férias, feriados e outros dias sem atendimento. Horários já reservados devem ser tratados antes do bloqueio.</p>'+
   (p.id?'<form onsubmit="return agendaAddClosedDay(event)">'+
    '<label>Dia sem atendimento<input type="date" name="day" required min="'+agendaToday()+'" max="'+agendaToday(180)+'"></label>'+
    '<button type="submit" class="secondary"'+(s.busy?' disabled':'')+'>Bloquear este dia</button></form>'+
    (s.closedDays.length?'<div class="agenda-closed-list">'+s.closedDays.map(d=>
     '<div><span>'+esc(agendaDateOnly(d.day))+'</span>'+
     '<button type="button" class="secondary" data-day="'+esc(d.day)+'" onclick="agendaSetClosedDay(this.dataset.day,false)">Liberar dia</button></div>').join('')+'</div>':
     '<p class="tiny muted">Nenhuma folga programada.</p>'):
    '<p>Salve sua página para escolher suas folgas.</p>')+
  '</section>'+
  '<section class="agenda-panel"><h2>Intervalos e pausas</h2>'+
   '<p>Bloqueie um almoço, reunião ou compromisso para toda a equipe ou uma pessoa. Horários já reservados permanecem protegidos.</p>'+
   (p.id?'<form class="agenda-block-form" onsubmit="return agendaAddBlock(event)">'+
    '<label>Agenda<select name="staff"><option value="">Todo o estabelecimento</option>'+
      s.staff.filter(t=>t.active).map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join('')+'</select></label>'+
    '<label>Dia<input type="date" name="day" min="'+agendaToday()+'" max="'+agendaToday(180)+'" required></label>'+
    '<label>Início<input type="time" name="start" step="1800" value="12:00" required></label>'+
    '<label>Fim<input type="time" name="end" step="1800" value="13:00" required></label>'+
    '<button class="secondary" type="submit"'+(s.busy?' disabled':'')+'>Bloquear intervalo</button></form>'+
    (s.blocks.length?'<div class="agenda-staff-list">'+s.blocks.map(b=>{
      const member=s.staff.find(t=>t.id===b.staff_id);
      return '<div><strong>'+esc(member?.name||'Todo o estabelecimento')+'</strong>'+
       '<span>'+esc(agendaDateTime(b.starts_at))+' — '+esc(agendaDateTime(b.ends_at))+'</span>'+
       '<button type="button" class="secondary" data-id="'+esc(b.id)+
       '" onclick="agendaRemoveBlock(this.dataset.id)">Liberar</button></div>';
     }).join('')+'</div>':'<p class="tiny muted">Nenhuma pausa futura cadastrada.</p>'):
     '<p>Salve a página para programar pausas.</p>')+'</section>'+
  '<section class="agenda-panel"><h2>Condições de sinal dos serviços</h2>'+
   '<p>Planeje um sinal opcional para a futura cobrança online, abatido do total do serviço. Os valores abaixo são apenas uma prévia: não existe cobrança de sinal ativa.</p>'+
   (s.services.length?s.services.map(service=>{
    const policy=s.depositSettings.find(x=>x.service_id===service.id);
    const percent=Number(policy?.percent)||0;
    const signal=Math.round(Number(service.price_cents||0)*percent/100);
    const defaultText='O sinal, quando disponível, abate do preço total. As condições de cancelamento e reembolso devem respeitar os direitos do consumidor.';
    return '<form class="agenda-deposit-form" data-id="'+esc(service.id)+
      '" onsubmit="return agendaSaveDepositPolicy(event)">'+
      '<h3>'+esc(service.title)+'</h3>'+
      '<label>Sinal pretendido<select name="percent">'+
       [0,10,20,25,30,50].map(v=>'<option value="'+v+'"'+(v===percent?' selected':'')+'>'+
        (v===0?'Sem sinal':v+'% do valor do serviço')+'</option>').join('')+'</select></label>'+
      '<p class="agenda-deposit-estimate">Preço '+agendaMoney(service.price_cents)+
       ' • Sinal estimado '+agendaMoney(signal)+' • Restante '+agendaMoney(service.price_cents-signal)+'</p>'+
      '<label>Política de cancelamento e reembolso<textarea name="policy" rows="3" minlength="30" maxlength="500" required>'+
        esc(policy?.policy_text||defaultText)+'</textarea></label>'+
      '<p class="tiny muted">Simulação: não emite Pix, não debita cartão e não transforma reservas gratuitas em pagas.</p>'+
      '<button type="submit" class="secondary"'+(s.busy?' disabled':'')+'>Salvar condições</button></form>';
   }).join(''):'<p>Cadastre um serviço para configurar as condições.</p>')+
  '</section>'+
  '</div></details></div>';
}
function agendaDateOnly(value){
 return /^\d{4}-\d{2}-\d{2}$/.test(String(value||''))?String(value).split('-').reverse().join('/'):'Data inválida';
}
function agendaIcsEscape(value){
 return String(value??'').slice(0,320).replace(/\r\n?/g,'\n').replace(/\\/g,'\\\\')
  .replace(/\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
}
function agendaIcsContent(booking,title){
 const start=new Date(booking?.starts_at),end=new Date(booking?.ends_at);
 if(!agendaUuid.test(String(booking?.id||''))||!Number.isFinite(start.valueOf())||
  !Number.isFinite(end.valueOf())||end<=start)return '';
 const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TAMAO//Agenda//PT-BR',
  'CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT',
  'UID:'+booking.id+'@tamao.com.br','DTSTAMP:'+stamp(new Date()),
  'DTSTART:'+stamp(start),'DTEND:'+stamp(end),
  'SEQUENCE:'+Math.max(0,Math.min(20,Number(booking.reschedule_count)||0)),
  'SUMMARY:'+agendaIcsEscape(title||'Atendimento no TAMÃO'),
  'DESCRIPTION:'+agendaIcsEscape('Reserva confirmada. Consulte TAMÃO Agenda para cancelar ou reagendar.'),
  'BEGIN:VALARM','TRIGGER:-PT1H','ACTION:DISPLAY',
  'DESCRIPTION:Lembrete do atendimento','END:VALARM',
  'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
function agendaDownloadCalendar(id){
 const s=agendaRuntime,b=[...s.mine,...s.bookings].find(x=>x.id===id);
 if(!b||b.status!=='confirmed')return;
 const service=s.services.find(x=>x.id===b.service_id);
 const label=service?.title||b.service_title||'Atendimento';
 const title=b.page_title?label+' — '+b.page_title+(b.staff_title?' ('+b.staff_title+')':''):'Atendimento: '+label;
 const data=agendaIcsContent(b,title);
 if(!data)return;
 const url=URL.createObjectURL(new Blob([data],{type:'text/calendar;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='tamao-agenda-'+id+'.ics';
 document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function agendaDateTime(value){
 try{return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',
  day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value));}
 catch{return 'Data indisponível';}
}
function agendaDepositQuoteView(q){
 // Until professional OAuth and financial reconciliation are homologated,
 // planned percentages belong only in the owner's editor.
 return '<p class="agenda-deposit-summary">Agendamento gratuito, sem sinal antecipado. O valor do serviço é pago diretamente ao profissional.</p>';
}
function agendaReturnLink(){
 const m=agendaRuntime.moveReturn;
 if(m?.pushed&&m.user===agendaRuntime.user?.id&&m.target===agendaSlug()&&globalThis.history?.state?.agendaMoving)
  return '<button type="button" class="agenda-back-results" onclick="history.back()">← Voltar às minhas reservas</button>';
 if(agendaVisitScope()?.returning)return '<button type="button" class="agenda-back-results" onclick="history.back()">← Voltar aos atendimentos</button>';
 return typeof agendaFromResults==='function'&&agendaFromResults()?
  '<a href="/agenda/#buscar" class="agenda-back-results"><span aria-hidden="true">←</span> Voltar à busca</a>':'';
}
function agendaRetryProfile(){
 const pending=agendaRefreshPublic();
 render();
 pending.then(()=>render());
}
// Favorites keep only public identifiers in the current account's browser.
const agendaFavoriteLimit=12;
function agendaFavoriteValid(row){
 return !!row&&agendaUuid.test(String(row.id||''))&&typeof row.slug==='string'&&row.slug.length<=60&&agendaSlugPattern.test(row.slug);
}
function agendaFavoriteKey(owner){
 return agendaUuid.test(String(owner||''))?'tamao-agenda-favorites-v1:'+owner:'';
}
function agendaFavoriteRead(owner,storage){
 const key=agendaFavoriteKey(owner);if(!key)return null;
 try{
  const raw=(storage||globalThis.localStorage).getItem(key),rows=raw===null?[]:JSON.parse(raw);
  if(!Array.isArray(rows))return null;
  const unique=new Map();
  for(const row of rows){
   if(agendaFavoriteValid(row)&&!unique.has(row.id))unique.set(row.id,{id:row.id,slug:row.slug});
   if(unique.size===agendaFavoriteLimit)break;
  }
  return [...unique.values()];
 }catch{return null;}
}
function agendaFavoriteChange(owner,item,wanted,storage){
 const rows=agendaFavoriteRead(owner,storage);
 if(!rows||!agendaFavoriteValid(item))return {ok:false,message:'Não foi possível acessar os favoritos deste aparelho.'};
 const old=rows.find(x=>x.id===item.id);
 if(wanted&&!old&&rows.length>=agendaFavoriteLimit)return {ok:false,message:'Você pode salvar até '+agendaFavoriteLimit+' agendas neste aparelho.'};
 const remaining=rows.filter(x=>x.id!==item.id);
 const next=wanted?[{id:item.id,slug:item.slug},...remaining]:remaining;
 try{
  const disk=storage||globalThis.localStorage,key=agendaFavoriteKey(owner);
  if(next.length)disk.setItem(key,JSON.stringify(next));else disk.removeItem(key);
  const saved=agendaFavoriteRead(owner,storage);
  if(!saved||saved.length!==next.length||saved.some((x,i)=>x.id!==next[i].id||x.slug!==next[i].slug))throw Error('favorite not persisted');
  return {ok:true,saved:wanted,count:saved.length,message:wanted?'Agenda salva neste aparelho.':'Agenda removida dos favoritos.'};
 }catch{return {ok:false,message:'Não foi possível salvar a alteração neste aparelho.'};}
}
function agendaFavoriteProfileBar(profile){
 const s=agendaRuntime,owner=s.user?.id;
 if(s.rescheduleId||!agendaFavoriteValid(profile)||!agendaFavoriteKey(owner))return '';
 const rows=agendaFavoriteRead(owner);if(!rows)return '';
 const saved=rows.some(row=>row.id===profile.id);
 return '<div class="agenda-favorite-profile"><button type="button" class="secondary" aria-pressed="'+saved+
  '" data-owner="'+esc(owner)+'" data-id="'+esc(profile.id)+'" onclick="agendaFavoriteToggle(this)">'+
  (saved?'Remover dos favoritos':'Salvar nos favoritos')+'</button>'+
  '<span data-favorite-feedback role="status">Favoritos deste aparelho</span></div>';
}
function agendaFavoriteToggle(button){
 const s=agendaRuntime,profile=s.publicProfile,owner=s.user?.id;
 if(!button.isConnected||s.rescheduleId||button.dataset.owner!==owner||button.dataset.id!==profile?.id||
  !agendaFavoriteValid(profile)||agendaSlug()!==profile.slug)return;
 const result=agendaFavoriteChange(owner,profile,button.getAttribute('aria-pressed')!=='true');
 if(result.ok){
  button.setAttribute('aria-pressed',String(result.saved));
  button.textContent=result.saved?'Remover dos favoritos':'Salvar nos favoritos';
 }
 const feedback=button.parentElement.querySelector('[data-favorite-feedback]');
 if(feedback)feedback.textContent=result.message;
}
async function agendaFavoriteVerify(client,entries,current){
 const rows=[];
 for(const entry of entries){
  if(!current())return null;
  try{
   const {data,error}=await client.rpc('agenda_public_page',{p_slug:entry.slug});
   if(!current())return null;
   if(error)throw error;
   const valid=data&&agendaFavoriteValid(data)&&data.id===entry.id&&data.slug===entry.slug&&typeof data.title==='string'&&data.title.trim();
   rows.push(valid?{entry,state:'available',title:data.title.trim().slice(0,100),city:typeof data.city==='string'?data.city.trim().slice(0,100):''}:{entry,state:'unavailable'});
  }catch{
   if(!current())return null;
   rows.push({entry,state:'error'});
  }
 }
 return rows;
}
function agendaFavoriteRows(rows){
 return rows.map(row=>'<article class="agenda-favorite-row" data-favorite-row><div>'+
  (row.state==='available'?'<strong>'+esc(row.title)+'</strong>'+(row.city?'<small>'+esc(row.city)+'</small>':''):
   '<strong>'+(row.state==='error'?'Não foi possível consultar':'Agenda não disponível')+'</strong>')+'</div>'+
  '<div class="agenda-favorite-actions">'+(row.state==='available'?'<a href="'+esc(agendaShareLink(row.entry.slug))+'" class="agenda-action-link">Ver horários</a>':'')+
  '<button type="button" class="secondary" data-id="'+esc(row.entry.id)+'" data-slug="'+esc(row.entry.slug)+'" onclick="agendaFavoriteRemove(this)">Remover</button></div></article>').join('');
}
function agendaFavoritePanel(){
 const owner=agendaRuntime.user?.id,rows=agendaFavoriteRead(owner);
 if(!rows?.length)return '';
 return '<section class="agenda-favorite-panel" data-agenda-favorites data-owner="'+esc(owner)+'" aria-label="Agendas favoritas">'+
  '<div class="agenda-favorite-heading"><div><h3>Minhas agendas favoritas <span data-favorite-count>('+rows.length+')</span></h3>'+
  '<p>Salvas neste aparelho. Consulte as páginas atuais para voltar a reservar.</p></div>'+
  '<button type="button" class="secondary" onclick="agendaFavoriteLoad(this)">Consultar favoritas</button></div>'+
  '<p data-favorite-status role="status"></p><div data-favorite-rows></div></section>';
}
async function agendaFavoriteLoad(button){
 const panel=button.closest('[data-agenda-favorites]'),s=agendaRuntime,owner=s.user?.id,client=s.client;
 if(!panel||!client||button.disabled||panel.dataset.owner!==owner)return;
 const rows=agendaFavoriteRead(owner),out=panel.querySelector('[data-favorite-rows]'),status=panel.querySelector('[data-favorite-status]');
 if(!rows||!out||!status)return;
 const current=()=>panel.isConnected&&button.isConnected&&s.user?.id===owner&&s.client===client;
 button.disabled=true;out.textContent='';status.textContent='Consultando agendas salvas…';
 try{
  const verified=await agendaFavoriteVerify(client,rows,current);
  if(!verified||!current())return;
  const latest=agendaFavoriteRead(owner);
  if(!latest||rows.length!==latest.length||rows.some((x,i)=>x.id!==latest[i].id||x.slug!==latest[i].slug)){
   status.textContent='Os favoritos mudaram. Consulte novamente.';return;
  }
  out.innerHTML=agendaFavoriteRows(verified);
  status.textContent=verified.length?verified.filter(x=>x.state==='available').length+' agendas disponíveis nesta consulta.':'Nenhuma agenda salva.';
  const count=panel.querySelector('[data-favorite-count]');if(count)count.textContent='('+latest.length+')';
 }catch{if(current())status.textContent='Não foi possível consultar. Tente novamente.';}
 finally{if(button.isConnected)button.disabled=false;}
}
function agendaFavoriteRemove(button){
 const panel=button.closest('[data-agenda-favorites]'),owner=agendaRuntime.user?.id;
 if(!panel||!button.isConnected||panel.dataset.owner!==owner)return;
 const result=agendaFavoriteChange(owner,{id:button.dataset.id,slug:button.dataset.slug},false);
 const status=panel.querySelector('[data-favorite-status]');if(status)status.textContent=result.message;
 if(result.ok){
  const count=panel.querySelector('[data-favorite-count]');if(count)count.textContent='('+result.count+')';
  button.closest('[data-favorite-row]')?.remove();
  panel.querySelector('.agenda-favorite-heading button')?.focus();
 }
}
function agendaPublicView(){
 const s=agendaRuntime,p=s.publicProfile;
 if(s.rescheduleId&&s.moveUnavailable)return '<section class="agenda-panel agenda-move-unavailable"><h2>Remarcação indisponível</h2>'+
  '<p>Esta opção de serviço ou profissional não está mais disponível. Sua reserva original foi mantida.</p>'+
  '<button type="button" class="secondary" onclick="agendaCancelReschedule()">Manter horário atual</button></section>';
 if(!p&&s.profileFailed)return '<section class="agenda-panel"><h1>Não foi possível abrir esta agenda</h1>'+
  '<p role="alert">Confira sua conexão e tente novamente.</p><button class="primary" type="button" onclick="agendaRetryProfile()">Tentar novamente</button></section>';
 if(!p)return '<section class="agenda-panel"><h1>Página não disponível</h1><p>Confira o link enviado pelo profissional.</p><a href="/#professionals">Encontrar profissionais</a></section>';
 const service=(p.services||[]).find(x=>x.id===s.serviceId);
 const choices=(p.services||[]).map(x=>
  '<option value="'+esc(x.id)+'"'+(s.serviceId===x.id?' selected':'')+'>'+esc(x.title)+'</option>').join('');
 const date=s.day||agendaToday();
 const dateShortcuts=[['Hoje',agendaToday()],['Amanhã',agendaToday(1)],['Depois',agendaToday(2)]];
 const isReschedule=!!s.rescheduleId;
 const original=isReschedule?[...s.mine,...s.bookings].find(x=>x.id===s.rescheduleId&&x.page_id===p.id):null;
 const slots=s.slots.map(x=>
  '<button type="button" data-agenda-focus="slot-'+esc(x.label)+'" class="'+(s.selectedStart===x.starts_at?'primary':'secondary')+
  '" aria-pressed="'+(s.selectedStart===x.starts_at)+'" onclick="agendaSelectSlot(\''+esc(x.starts_at)+'\')">'+esc(x.label)+'</button>').join('');
 const waitingAlready=s.myWaiting.some(w=>w.service_id===s.serviceId &&
   (w.staff_id||'')===s.staffId && w.day===date);
 const queueForm=!isReschedule&&!s.slotBusy&&!s.slotError&&!s.dayClosed&&!s.slots.length&&service ?
   '<div class="agenda-waitlist"><h3>Quer entrar na lista de espera?</h3>'+
    '<p>Deixe um contato e o estabelecimento poderá conversar com você pelo WhatsApp quando surgir uma vaga. A lista não reserva um horário e não envia mensagens automáticas.</p>'+
    (waitingAlready?'<p class="agenda-note">Você já está na fila para esse dia.</p>':
     s.user?'<form onsubmit="return agendaJoinWaitlist(event)">'+
      '<label>Seu nome<input name="name" required minlength="2" maxlength="90" autocomplete="name"></label>'+
      '<label>WhatsApp<input name="phone" type="tel" required minlength="8" maxlength="25" autocomplete="tel"></label>'+
      '<label class="agenda-publish"><input name="consent" type="checkbox" required> Autorizo compartilhar meu nome, WhatsApp e dia desejado com este profissional para contato sobre a vaga.</label>'+
      '<button type="submit" class="secondary"'+(s.busy?' disabled':'')+'>Entrar na lista de espera</button></form>':
     agendaLoginForm())+'</div>':'';
 const form='<section class="agenda-panel agenda-slot-picker" aria-label="Escolha seu horário">'+
  agendaFavoriteProfileBar(p)+
  (typeof agendaDesignPublicView==='function'?'':'<h2>Escolha seu horário</h2>')+
  (s.queueHint?'<p role="status" class="agenda-queue-hint"><strong>'+esc(p.title)+'</strong>'+esc(s.queueHint)+'</p>':'')+
  '<label>Serviço<select data-agenda-focus="service"'+(isReschedule?' disabled':'')+' onchange="agendaChooseService(this.value)">'+choices+'</select></label>'+
  (p.staff?.length?'<label>Profissional<select data-agenda-focus="staff"'+(isReschedule?' disabled':'')+' onchange="agendaChooseStaff(this.value)">'+
   p.staff.map(t=>'<option value="'+esc(t.id)+'"'+(s.staffId===t.id?' selected':'')+'>'+esc(t.name)+'</option>').join('')+
   '</select></label>':'')+
  (isReschedule?'<div class="agenda-reschedule-hint"><strong>'+esc(p.title)+'</strong>'+
   (original?'<p>Horário atual · '+esc(agendaDateTime(original.starts_at))+'</p>':'')+
   '<p>Escolha o novo horário com mais de uma hora de antecedência. O atual só muda após a confirmação.</p>'+
   (!s.selectedStart?'<button type="button" class="secondary" onclick="agendaCancelReschedule()"'+(s.busy?' disabled':'')+'>Manter horário atual</button>':'')+'</div>':'')+
  (service?'<div class="agenda-service-summary"><span>'+esc(service.title)+' · '+esc(service.duration_min)+'&nbsp;min</span><strong>'+agendaMoney(service.price_cents)+'</strong></div>':'')+
  (service?agendaDepositQuoteView(null):'')+
  '<div class="agenda-date-shortcuts" role="group" aria-label="Datas rápidas">'+
   dateShortcuts.map(([label,day])=>'<button type="button" data-agenda-focus="day-'+day+'" class="'+(date===day?'primary':'secondary')+
    '" aria-pressed="'+(date===day)+'" onclick="agendaChooseDay(\''+day+'\')">'+label+'<small>'+agendaDateOnly(day).slice(0,5)+'</small></button>').join('')+
  '</div>'+
  '<label class="agenda-custom-date">Outra data<input data-agenda-focus="other-day" type="date" value="'+esc(date)+'" min="'+agendaToday()+'" max="'+agendaToday(30)+'" onchange="agendaChooseDay(this.value,this)"></label>'+
  '<p class="agenda-slot-date"><strong>'+esc(new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z')))+'</strong> · Horário de Brasília</p>'+
  (s.slotSearchNote?'<p class="agenda-opening-note" role="status">'+esc(s.slotSearchNote)+'</p>':'')+
  '<div class="agenda-slot-grid" role="group" aria-label="Horários disponíveis">'+
   (s.slotBusy?'<p role="status">'+(s.findingDay?'Procurando o próximo dia com vaga…':'Consultando horários…')+'</p>':
    s.slotError?'<div role="alert"><p>'+esc(s.slotError)+'</p><button type="button" class="secondary" onclick="agendaLoadSlots()">Tentar novamente</button></div>':
    s.dayClosed?'<p>Não há atendimento neste dia.</p>':slots||'<p>Não há horários livres nesta data.</p>')+'</div>'+
  (!s.slotBusy&&!s.slotError&&!s.slots.length&&agendaNextDay(date)?
   '<div class="agenda-opening-actions">'+(agendaNextDay(agendaNextDay(date))?
    '<button type="button" class="primary" onclick="agendaLoadSlots(true)"'+(s.busy?' disabled':'')+'>Buscar próxima vaga <small>até 7 dias</small></button>':'')+
   '<button type="button" class="secondary agenda-next-day" onclick="agendaChooseDay(\''+agendaNextDay(date)+'\')">Ver horários do dia seguinte</button></div>':'')+
  (s.selectedStart?(s.user?(isReschedule?
   '<div class="agenda-book-form"><h3>Confirme o novo horário</h3>'+
    (original?'<p>De '+esc(agendaDateTime(original.starts_at))+'</p>':'')+'<p>Para '+esc(agendaDateTime(s.selectedStart))+'</p>'+
    '<button type="button" class="primary" onclick="agendaConfirmReschedule()"'+(s.busy?' disabled':'')+'>Confirmar remarcação</button> '+
    '<button type="button" class="secondary" onclick="agendaCancelReschedule()"'+(s.busy?' disabled':'')+'>Manter horário atual</button></div>':
    '<form class="agenda-book-form" onsubmit="return agendaBook(event)">'+
     '<h3>Confirme sua reserva</h3>'+
     '<label>Seu nome<input name="name" minlength="2" maxlength="90" required autocomplete="name" value="'+esc(agendaSuggestedName(s.user))+'"></label>'+
     '<label>WhatsApp para confirmação<input name="phone" type="tel" maxlength="25" minlength="8" required autocomplete="tel" value="'+esc(agendaSuggestedPhone(s.user))+'" placeholder="+55 55 99999-9999"></label>'+
     '<p>'+esc(agendaDateTime(s.selectedStart))+'</p>'+
     '<p class="tiny muted">Seu nome e WhatsApp serão compartilhados com este profissional. Reserva gratuita: nenhum sinal é cobrado pelo TAMÃO nesta versão.</p>'+
     '<button type="submit" class="primary"'+(s.busy?' disabled':'')+'>Confirmar horário gratuitamente</button></form>'):
    '<div class="agenda-login-prompt"><p><strong>'+esc(agendaDateTime(s.selectedStart))+'</strong><br>Entre pelo seu e-mail para confirmar este horário.</p>'+agendaLoginForm()+'</div>'):'')+
  queueForm+'</section>';
 if(typeof agendaDesignPublicView==='function')return agendaDesignPublicView(p,form);
 return '<div class="agenda-public-grid"><section class="agenda-panel agenda-showcase">'+
  '<span class="section-kicker">PROFISSIONAL NO TAMÃO</span><h1>'+esc(p.title)+'</h1>'+
  '<p>'+esc(p.about||'Agende seu atendimento pelo TAMÃO.')+'</p>'+
  '<p>📍 '+esc([p.public_area,p.city].filter(Boolean).join(' • '))+'</p>'+
  agendaPhotoStrip(p.photos)+
  (p.whatsapp?'<a class="secondary agenda-wa" href="https://wa.me/'+encodeURIComponent(p.whatsapp.slice(1))+
    '" target="_blank" rel="noopener noreferrer">Conversar no WhatsApp</a>':'')+
  '</section>'+ (p.services?.length?form:'<section class="agenda-panel"><h2>Em preparação</h2><p>Este profissional ainda não disponibilizou serviços para agendar.</p></section>')+
  '</div>';
}
// Filter only public profiles already returned by the authorized directory RPC.
// Searching never reveals owner contacts or requests extra private records.
function agendaDirectorySearchText(value){
 return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLocaleLowerCase('pt-BR').trim().replace(/\s+/g,' ');
}
// The directory searches public titles, cities and descriptions. Its RPC
// has no UF field. Keep the state only for a return to the ads directory.
function agendaDirectoryArea(){
 const a=agendaRuntime.searchOrigin,q=agendaRuntime.directoryQuery.trim();
 if(!a)return null;
 if(q===[a.name,a.city].filter(Boolean).join(' '))return a;
 if(q&&q===a.city)return {...a,name:'',term:'',key:''};
 if(q&&q===a.name)return {...a,city:'',state:''};
 return null;
}
function agendaDirectoryTerms(){
 const area=agendaDirectoryArea();
 return area?[area.term,area.city].filter(Boolean).join(' '):String(agendaRuntime.directoryQuery||'').trim().slice(0,80);
}
function agendaDirectoryMatches(profile,query){
 const tokens=agendaDirectorySearchText(query).slice(0,80).split(' ').filter(Boolean);
 if(!tokens.length)return true;
 const searchable=agendaDirectorySearchText([profile?.title,profile?.city,profile?.about].filter(Boolean).join(' '));
 return tokens.every(token=>searchable.includes(token));
}
function agendaDirectoryFilter(value){
 const s=agendaRuntime;
 s.directoryQuery=String(value||'').slice(0,80);
 // Search the whole published directory on the server. Keep the input focused
 // while replacing only result cards, never the search field or parent page.
 if(s.client&&s.directoryMode!=='legacy'){
  if(s.directoryTimer)clearTimeout(s.directoryTimer);
  ++s.directoryRequest; // Reject responses for a query already changed.
  s.directoryLoading=true;s.directoryLoadingMore=false;s.directoryError='';
  agendaDirectorySyncDom();
  s.directoryTimer=setTimeout(()=>{s.directoryTimer=null;void agendaRefreshDirectory();},320);
  return 0;
 }
 // Compatibility for older database deployments and isolated offline tests.
 const panel=globalThis.document?.getElementById('agenda-directory');
 if(!panel)return 0;
 const terms=agendaDirectoryTerms();
 let visible=0;
 for(const card of panel.querySelectorAll('[data-agenda-directory-card]')){
  const index=Number(card.getAttribute('data-agenda-index'));
  const profile=Number.isSafeInteger(index)&&index>=0?s.directory[index]:null;
  const matches=!!profile&&agendaDirectoryMatches(profile,terms);
  card.hidden=!matches;
  if(matches)visible++;
 }
 const feedback=panel.querySelector('#agenda-directory-result');
 if(feedback)feedback.textContent=s.directoryMode==='legacy'?agendaDirectoryStatus():
  agendaDirectoryResultCopy(visible,s.directory.length,s.directoryQuery);
 if(s.directoryMode==='legacy')agendaDirectoryUpdateEmpty(panel);
 return visible;
}
function agendaDirectoryResultCopy(visible,total,query){
 if(!String(query||'').trim())return total===1?'1 profissional publicado':'Mostrando '+total+' profissionais publicados';
 return visible===0?'Nenhum profissional corresponde à busca.':
  visible===1?'1 profissional encontrado':visible+' profissionais encontrados';
}
function agendaDirectoryStatus(){
 const s=agendaRuntime;
 if(s.directoryLoading&&!s.directoryLoadingMore)return 'Buscando profissionais…';
 if(s.directoryError)return s.directoryError;
 const terms=agendaDirectoryTerms();
 const localMatches=s.directoryMode==='server'?s.directoryTotal:s.directory.filter(p=>agendaDirectoryMatches(p,terms)).length;
 if(s.directoryMode==='legacy')return 'Exibindo resultados disponíveis nesta consulta. '+
  agendaDirectoryResultCopy(localMatches,s.directory.length,s.directoryQuery);
 const total=s.directoryMode==='server'?s.directoryTotal:s.directory.length;
 if(total===0)return String(s.directoryQuery||'').trim()?
  'Nenhuma agenda encontrada com esses termos.':
  'Ainda não há agendas publicadas.';
 if(s.directoryMode==='server'&&total>s.directory.length)
  return 'Mostrando '+s.directory.length+' de '+total+' profissionais'+
   (s.directoryQuery.trim()?' encontrados.':' publicados.');
 return agendaDirectoryResultCopy(
  s.directoryMode==='server'?total:localMatches,total,s.directoryQuery);
}
function agendaDirectoryInitials(title){
 const words=String(title||'').match(/[\p{L}\p{N}]+/gu)||[];
 return words.slice(0,2).map(word=>[...word][0]).join('').toLocaleUpperCase('pt-BR')||'•';
}
function agendaDirectoryCards(){
 const s=agendaRuntime,query=agendaDirectoryTerms();
 return s.directory.map((p,index)=>
   '<a class="agenda-directory-card" data-agenda-directory-card data-agenda-index="'+index+'"'+
    (s.directoryMode==='server'||agendaDirectoryMatches(p,query)?'':' hidden')+
    ' href="'+esc(agendaShareLink(p.slug))+'" onclick="agendaRememberDirectory(event)"><span class="agenda-directory-identity">'+
    (agendaPhotoUrl(p.photo_path)?'<img class="agenda-directory-photo" loading="lazy" src="'+esc(agendaPhotoUrl(p.photo_path))+'" alt="">':
     '<span class="agenda-directory-placeholder" aria-hidden="true">'+esc(agendaDirectoryInitials(p.title))+'</span>')+
    '<strong>'+esc(p.title)+'</strong><span class="agenda-directory-city">'+esc(p.city)+'</span></span>'+
    (typeof p.about==='string'&&p.about.trim()?'<p class="agenda-directory-about">'+esc(p.about.slice(0,180))+'</p>':'')+
    '<span class="agenda-directory-visit">Ver serviços e horários <span aria-hidden="true">→</span></span></a>').join('');
}
function agendaDirectoryEmptyMarkup(){
 const s=agendaRuntime,terms=agendaDirectoryTerms();
 if(s.directoryLoading||s.directoryError||s.directory.some(p=>s.directoryMode==='server'||agendaDirectoryMatches(p,terms)))return '';
 const a=agendaDirectoryArea();
 const link=a?.key?'/?servico='+a.key+'#professionals':'/#professionals';
 const choices=a?.city&&a.name?
  '<div class="agenda-search-options"><button type="button" class="secondary" onclick="agendaDirectoryExpand(0)">Só a cidade · '+esc(a.city)+'</button>'+
  '<button type="button" class="secondary" onclick="agendaDirectoryExpand(1)">Só o serviço · '+esc(a.name)+'</button></div>':'';
 return (!terms?'<p>As páginas dos profissionais aparecerão aqui assim que disponibilizarem serviços e horários.</p>':choices)+
  '<a class="agenda-search-ads" href="'+esc(link)+'" onclick="agendaReturnSearch(event)">Ver anúncios de '+
  esc(a?.name?.toLocaleLowerCase('pt-BR')||'profissionais')+' <span aria-hidden="true">→</span></a>';
}
function agendaDirectoryUpdateEmpty(panel){
 const empty=panel.querySelector('#agenda-directory-empty');
 if(!empty)return;
 const markup=agendaDirectoryEmptyMarkup();
 empty.hidden=!markup;empty.innerHTML=markup;
}
function agendaDirectoryMoreMarkup(){
 const s=agendaRuntime;
 if(s.directoryError)return s.directory.length?
  '<button type="button" class="secondary" onclick="agendaDirectoryMore()">Tentar carregar mais</button>':
  '<button type="button" class="secondary" onclick="agendaRefreshDirectory()">Tentar novamente</button>';
 return s.directoryMode==='server'&&s.directory.length<s.directoryTotal?
  '<button type="button" class="secondary" onclick="agendaDirectoryMore()"'+
   (s.directoryLoading?' disabled aria-busy="true"':'')+'>'+
   (s.directoryLoading&&s.directoryLoadingMore?'Carregando…':'Ver mais profissionais')+'</button>':'';
}
function agendaDirectorySyncDom(){
 const s=agendaRuntime,panel=globalThis.document?.getElementById('agenda-directory');
 if(!panel)return;
 const cards=panel.querySelector('#agenda-directory-cards');
 if(cards){
  cards.innerHTML=agendaDirectoryCards();
  cards.hidden=s.directoryLoading&&!s.directoryLoadingMore;
 }
 const feedback=panel.querySelector('#agenda-directory-result');
 if(feedback)feedback.textContent=agendaDirectoryStatus();
 agendaDirectoryUpdateEmpty(panel);
 const actions=panel.querySelector('#agenda-directory-pagination');
 if(actions)actions.innerHTML=agendaDirectoryMoreMarkup();
}
function agendaDirectoryExpand(keep){
 const area=agendaDirectoryArea();
 const value=(keep===0?area?.city:keep===1?area?.name:'')||'';
 const input=globalThis.document?.getElementById('agenda-directory-search');
 if(input)input.value=value;
 agendaDirectoryFilter(value);
 input?.focus();
}
function agendaDirectoryClearSearch(){agendaDirectoryExpand();}
function agendaDirectoryMore(){
 const s=agendaRuntime;
 if(s.directoryMode!=='server'||s.directoryLoading||s.directory.length>=s.directoryTotal)return;
 void agendaRefreshDirectory({append:true});
}
function agendaDirectoryView(focused=false){
 const s=agendaRuntime;
 const query=String(s.directoryQuery||'').slice(0,80);
 const loading=s.directoryLoading&&!s.directoryLoadingMore;
 const empty=agendaDirectoryEmptyMarkup();
 return '<section id="agenda-directory" class="agenda-panel agenda-directory">'+
  (focused?'':'<h2>Encontre um horário</h2><p class="agenda-directory-intro">Busque pelo nome, cidade ou especialidade descrita pelo profissional. Consulte os horários na página dele.</p>')+
  agendaFavoritePanel()+
  '<div class="agenda-directory-search" role="search">'+
   '<label for="agenda-directory-search">Nome, especialidade ou cidade</label>'+
   '<div class="agenda-directory-search-row"><input id="agenda-directory-search" type="search" maxlength="80" autocomplete="off"'+
     ' placeholder="Ex.: corte ou São Gabriel" aria-controls="agenda-directory-cards" value="'+esc(query)+'"'+
     ' oninput="agendaDirectoryFilter(this.value)">'+
    '<button type="button" class="secondary" onclick="agendaDirectoryClearSearch()">Limpar busca</button></div>'+
  '</div>'+
  '<p id="agenda-directory-result" class="agenda-directory-result" role="status" aria-live="polite">'+
   esc(agendaDirectoryStatus())+'</p>'+
  '<div id="agenda-directory-cards" class="agenda-list"'+(loading?' hidden':'')+'>'+agendaDirectoryCards()+'</div>'+
  '<div id="agenda-directory-empty"'+(empty?'':' hidden')+'>'+empty+'</div>'+
  (s.directoryMode==='legacy'?'<p class="tiny muted">Busca limitada aos profissionais desta consulta. Não representa todo o diretório.</p>':'')+
  '<div id="agenda-directory-pagination" class="agenda-directory-pagination">'+agendaDirectoryMoreMarkup()+
  '</div></section>';
}
function agendaWaitingDetails(row){
 const s=agendaRuntime;
 const profile=s.publicProfile?.id===row.page_id?s.publicProfile:null;
 const service=profile?.services?.find(item=>item.id===row.service_id);
 const staff=profile?.staff?.find(item=>item.id===row.staff_id);
 // An explicit null from the server means this information is no longer public.
 if(typeof row.can_book==='boolean')return {
  title:row.page_title,city:row.city,service:row.service_title,staff:row.staff_title,
  slug:row.slug,available:row.can_book
 };
 return {title:profile?.title,city:profile?.city,service:service?.title,staff:staff?.name,
  slug:profile?.slug,available:!!service&&(row.staff_id?!!staff:!profile?.staff?.length)};
}
function agendaWaitingTitle(row,info){
 const title=info.title||'Agenda indisponível';
 return info.title&&info.service&&(!row.staff_id||info.staff)?title:
  title+' · Pedido '+String(row.id).slice(-6).toUpperCase();
}
function agendaCustomerWaitRow(w){
 const s=agendaRuntime,info=agendaWaitingDetails(w);
 const active=s.waitlistVerified&&!s.busy&&agendaQueueDate(w.day);
 const matches=s.reservationsStale?[]:s.mine.filter(b=>b.status==='confirmed'&&b.page_id===w.page_id&&b.service_id===w.service_id&&
  (b.staff_id||null)===(w.staff_id||null)&&Date.parse(b.starts_at)>Date.now()&&agendaVisitDay(b.starts_at)===w.day);
 const title=agendaWaitingTitle(w,info);
 const description=[info.service,info.staff].filter(Boolean).join(' · ');
 const link=active&&info.available&&agendaSlugPattern.test(info.slug||'')?
  new URL(agendaQueueInvitation(w,info.slug)):null;
 const date=agendaQueueDate(w.day)?agendaVisitHeading(w.day):agendaDateOnly(w.day);
 return '<article class="agenda-waiting-card">'+
  '<div class="agenda-waiting-when"><strong>'+esc(date)+'</strong>'+(info.city?'<span>'+esc(info.city)+'</span>':'')+'</div>'+
  '<h3>'+esc(title)+'</h3>'+
  (description?'<p>'+esc(description)+'</p>':'')+
  (w.created_at?'<small>Pedido de '+esc(agendaDateTime(w.created_at))+'</small>':'')+
  (matches.length?'<p class="agenda-waiting-match">Você já tem reserva para este serviço às '+
    esc(matches.map(b=>agendaVisitTime(b.starts_at)).join(' e '))+'. Sair da lista mantém a reserva.</p>':
   !info.available&&s.waitlistVerified?'<p class="agenda-waiting-hold">A opção solicitada está indisponível para agendamento.</p>':'')+
  '<div class="agenda-waiting-actions">'+
  (link?'<a class="agenda-action-link" href="'+esc(link.pathname+link.search+link.hash)+'" aria-label="'+
   esc('Consultar horários em '+title+' · '+description+' · '+agendaDateOnly(w.day))+'">Consultar horários</a>':'')+
  '<button type="button" class="secondary" data-id="'+esc(w.id)+'" aria-label="'+
    esc(['Sair da lista de '+title,description,agendaDateOnly(w.day)].filter(Boolean).join(' · '))+
    '" onclick="agendaCloseWaitlist(this.dataset.id,false)"'+(!active?' disabled':'')+'>Sair da lista</button>'+
  '</div></article>';
}
function agendaMyWaitingView(lead=false){
 const s=agendaRuntime;if(!s.user)return '';
 const count=s.myWaiting.length;
 const heading=lead?'<span class="section-kicker">MINHA AGENDA</span><h1>Minhas listas de espera</h1>':'<h2>Minhas listas de espera</h2>';
 return '<section class="agenda-panel" id="agenda-my-waiting" aria-busy="'+!!s.waitlistRefreshToken+'">'+heading+
  '<p>O profissional pode chamar pelo WhatsApp. Entrar na lista não reserva um horário.</p>'+
  '<div class="agenda-waiting-tools">'+
  (count&&s.waitlistVerified?'<strong>'+count+(count===1?' pedido':' pedidos')+'</strong>':'')+
  '<button type="button" class="secondary" onclick="agendaRefreshCustomerWaitlist()"'+(s.busy?' disabled':'')+'>'+
  (s.waitlistRefreshToken?'Atualizando…':'Atualizar listas de espera')+'</button></div>'+
  (!s.waitlistVerified&&!s.waitlistRefreshToken?'<p class="agenda-waiting-hold">Atualize a lista para conferir os pedidos e usar as ações.</p>':'')+
  (!count&&s.waitlistVerified?'<p>Nenhuma participação futura encontrada nesta consulta.</p>':'')+
  (count>=12?'<p>Exibindo até 12 participações mais próximas.</p>':'')+
  (count?'<div class="agenda-waiting-cards">'+s.myWaiting.map(agendaCustomerWaitRow).join('')+'</div>':'')+
  (lead?'<a class="agenda-waiting-find" href="#agenda-directory">Buscar outros profissionais</a>':'')+'</section>';
}
function agendaCustomerWaitFeedback(){
 if(typeof document==='undefined')return;
 const panel=document.getElementById('agenda-my-waiting');
 const note=document.querySelector('.section.agenda > .agenda-error,.section.agenda > .agenda-note');
 if(!panel||!note)return;
 const group=panel.closest('details');
 if(group)group.open=true;
 panel.querySelector('.agenda-waiting-tools')?.after(note);
 note.tabIndex=-1;note.focus({preventScroll:true});note.scrollIntoView({block:'nearest'});
}
async function agendaReadCustomerWaitlist(){
 const s=agendaRuntime,client=s.client,userId=s.user?.id,epoch=s.epoch;
 if(!client||!userId)return false;
 const seq=s.waitlistReadSeq=Number(s.waitlistReadSeq||0)+1;
 const current=()=>s.client===client&&s.user?.id===userId&&s.epoch===epoch&&s.waitlistReadSeq===seq;
 const today=agendaToday();
 // Older installations may still have the participant-only table endpoint.
 // Only fall back for a missing procedure, never for a failed authorization.
 let result=typeof client.rpc==='function'?await client.rpc('agenda_my_waitlist'):null;
 if(!current())return false;
 const legacy=typeof client.rpc!=='function'||['PGRST202','42883'].includes(result?.error?.code);
 if(legacy)result=await client.from('agenda_waitlist')
  .select('id,page_id,service_id,staff_id,day,created_at,customer_id,status')
  .eq('customer_id',userId).eq('status','waiting').gte('day',today).order('day').order('created_at').order('id').limit(12);
 if(!current())return false;
 const rows=result.data;
 const validSummary=x=>typeof x.can_book==='boolean'&&
  (x.slug==null||typeof x.slug==='string'&&x.slug.length<=60&&agendaSlugPattern.test(x.slug))&&
  [x.page_title,x.city,x.service_title,x.staff_title].every(value=>value==null||typeof value==='string')&&
  (!x.can_book||!!(x.slug&&x.page_title&&x.service_title&&(!x.staff_id||x.staff_title)));
 if(result.error||!Array.isArray(rows)||rows.length>12||
  new Set(rows.map(x=>x?.id)).size!==rows.length||rows.some(x=>
   !agendaUuid.test(x?.id||'')||!agendaUuid.test(x.page_id||'')||!agendaUuid.test(x.service_id||'')||
   (x.staff_id!=null&&!agendaUuid.test(x.staff_id))||x.customer_id!==userId||
   x.status!=='waiting'||!agendaQueueDate(x.day)||!Number.isFinite(Date.parse(x.created_at))||
   (!legacy&&!validSummary(x))))
  throw result.error||Error('invalid waiting list');
 s.myWaiting=rows;
 s.waitlistVerified=true;
 return true;
}
async function agendaRefreshCustomerWaitlist(){
 const s=agendaRuntime;if(s.busy||!s.user||!s.client)return;
 const client=s.client,user=s.user.id,epoch=s.epoch;
 const token={};s.waitlistRefreshToken=token;
 const current=()=>s.client===client&&s.user?.id===user&&s.epoch===epoch&&s.waitlistRefreshToken===token;
 s.busy=true;s.notice='';s.error='';render();
 try{
  if(await agendaReadCustomerWaitlist()&&current())
   s.notice=s.myWaiting.length?'Listas de espera atualizadas.':'Nenhuma participação futura em lista de espera nesta consulta.';
 }catch(_){if(current()){s.waitlistVerified=false;s.error='Não foi possível atualizar suas listas de espera. Os últimos dados foram mantidos.';}}
 finally{if(current()){
  s.waitlistRefreshToken=null;s.busy=false;
  if(agendaRoute()){render();agendaCustomerWaitFeedback();}
 }}
}
async function agendaReadCustomerReservations(){
 const s=agendaRuntime,client=s.client,userId=s.user?.id,epoch=s.epoch;
 if(!client||!userId)return false;
 const seq=s.reservationReadSeq=(s.reservationReadSeq||0)+1;
 const current=()=>s.client===client&&s.user?.id===userId&&s.epoch===epoch&&s.reservationReadSeq===seq;
 try{
  const result=await client.rpc('agenda_my_bookings');
  if(!current())return false;
  const rows=result?.data;
  if(result?.error||!Array.isArray(rows)||rows.length>50||new Set(rows.map(x=>x?.id)).size!==rows.length||
   rows.some(x=>!agendaUuid.test(x?.id||'')||!agendaUuid.test(x.page_id||'')||!agendaUuid.test(x.service_id||'')||
    (x.staff_id!=null&&!agendaUuid.test(x.staff_id))||(x.customer_id!=null&&x.customer_id!==userId)||
    !Number.isSafeInteger(x.reschedule_count)||x.reschedule_count<0||x.status!=='confirmed'||
    !Number.isFinite(Date.parse(x.starts_at))||!Number.isFinite(Date.parse(x.ends_at))||
    Date.parse(x.ends_at)<=Date.parse(x.starts_at)))
   throw result?.error||Error('invalid reservations');
  s.mine=rows.slice().sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)||a.id.localeCompare(b.id));
  s.reservationsStale=false;
  return true;
 }catch(error){
  if(!current())return false;
  s.reservationsStale=true;throw error;
 }
}
function agendaReservationFeedback(){
 if(typeof document==='undefined')return;
 const panel=document.getElementById('agenda-my-bookings');
 const note=document.querySelector('.section.agenda > .agenda-error,.section.agenda > .agenda-note');
 if(!panel||!note)return;
 const group=panel.closest('details');
 if(group)group.open=true;
 panel.querySelector('.agenda-reservation-tools')?.after(note);
 note.tabIndex=-1;note.focus({preventScroll:true});note.scrollIntoView({block:'nearest'});
}
async function agendaRefreshCustomerReservations(){
 const s=agendaRuntime;if(s.busy||!s.user||!s.client)return;
 const userId=s.user.id,client=s.client,epoch=s.epoch;
 const current=()=>s.user?.id===userId&&s.client===client&&s.epoch===epoch;
 s.busy=true;s.error='';s.notice='';render();
 try{
  if(await agendaReadCustomerReservations()&&current())
   s.notice=s.mine.length?'Reservas atualizadas.':'Nenhuma reserva futura confirmada nesta conta.';
 }catch(_){if(current())s.error='Não foi possível consultar suas reservas. Os últimos dados disponíveis foram mantidos.';}
 finally{if(current()){s.busy=false;if(agendaRoute()){render();agendaReservationFeedback();}}}
}
function agendaCustomerBookingCard(b){
 const s=agendaRuntime,profile=s.publicProfile?.id===b.page_id?s.publicProfile:null;
 const title=b.page_title||profile?.title||'Atendimento no TAMÃO';
 const names=[b.service_title||profile?.services?.find(x=>x.id===b.service_id)?.title,b.staff_title].filter(Boolean).join(' · ');
 const start=agendaVisitDay(b.starts_at);
 const end=Number.isFinite(Date.parse(b.ends_at))?agendaVisitTime(b.ends_at)+(start!==agendaVisitDay(b.ends_at)?' (+1 dia)':''):'';
 const hours=agendaVisitTime(b.starts_at)+(end?' – '+end:'');
 const summary=[title,names,agendaDateOnly(start),hours].filter(Boolean).join(' · ');
 const live=Date.parse(b.starts_at)>Date.now(),locked=s.busy||s.reservationsStale||!live;
 const slug=agendaSlugPattern.test(b.slug||'')&&b.slug.length<=60?b.slug:'';
 const id=esc(b.id);
 const button=(fn,label,style)=>'<button type="button" class="'+style+'" data-id="'+id+'" aria-label="'+
  esc(label+' · '+summary)+'" onclick="'+fn+'(this.dataset.id)"'+(locked?' disabled':'')+'>'+label+'</button>';
 const hint=!live?'Este horário já começou. Atualize as reservas.':
  b.reschedule_count>=2?'Limite de duas remarcações atingido.':
  !agendaCanMoveTime(b.starts_at)?'Remarcar exige mais de uma hora de antecedência.':
  !slug?'Atualize as reservas para conferir a página do profissional.':'';
 return '<article class="agenda-booking agenda-reservation" tabindex="-1" data-reservation="'+id+'" aria-label="'+esc(summary)+'">'+
  '<div class="agenda-reservation-when"><strong>'+esc(agendaVisitHeading(start))+'</strong><span>'+esc(hours)+'</span></div>'+
  '<h3>'+esc(title)+'</h3>'+(names?'<p>'+esc(names)+'</p>':'')+
  (hint?'<small>'+esc(hint)+'</small>':'')+
  '<div class="agenda-reservation-main">'+
   (hint?'':button('agendaBeginReschedule','Remarcar','primary'))+
   button('agendaDownloadCalendar','Adicionar ao calendário','secondary')+'</div>'+
  '<div class="agenda-reservation-other">'+
   (slug?'<a href="'+esc(agendaShareLink(slug))+'" aria-label="'+esc('Ver página de '+title)+'">Ver página</a>':'')+
   button('agendaCancel','Cancelar reserva','agenda-reservation-cancel')+'</div></article>';
}
function agendaMyBookingsView(lead=false){
 const s=agendaRuntime,recovery=agendaAttemptRecoveryView();
 if(!s.user)return '';
 const count=s.mine.length;
 return recovery+'<section class="agenda-panel" id="agenda-my-bookings">'+
  (lead?'<span class="section-kicker">MINHA AGENDA</span><h1>Minhas reservas</h1>':'<h2>Minhas reservas</h2>')+
  '<div class="agenda-reservation-tools"><span>'+
   (s.reservationsStale?'Consulta indisponível':count?(count===1?'1 confirmada':count+' confirmadas'):'Horários desta conta')+'</span>'+
   '<button type="button" class="secondary" onclick="agendaRefreshCustomerReservations()"'+(s.busy?' disabled':'')+'>Atualizar reservas</button></div>'+
  (s.reservationsStale?'<p class="agenda-reservation-warning">Atualize as reservas antes de usar estes horários.</p>':
   !count?'<p>Nenhuma reserva exibida. Atualize para conferir seus horários.</p>':'')+
  (count?'<p class="agenda-reservation-zone">Horário de Brasília'+(count===50?' · Até 50 reservas mais próximas':'')+'</p>'+
   '<div class="agenda-reservation-list">'+s.mine.map(agendaCustomerBookingCard).join('')+'</div>':'')+
  (lead?'<a class="agenda-waiting-find" href="#agenda-directory">Buscar outros profissionais</a>':'')+'</section>';
}
// Some browsers rebuild the previous document instead of keeping it in memory.
// Keep only the catalog selection on this history entry, never an edited free-text query.
function agendaRememberDirectory(event){
 if(!agendaRuntime.searchOrigin||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.button>0)return;
 try{
  const area=agendaDirectoryArea()||{city:'',state:'',name:'',term:'',key:''};
  history.replaceState({...history.state,tamaoDirectory:{...area,at:Date.now()}},'');
 }catch{}
}
// Consume the intent once, before the first directory request. A profile,
// sign-in callback or plain refresh must not inherit someone else's search.
function agendaReadSearch(){
 const path=String(location.pathname||'');
 if(!/^\/agenda\/?$/.test(path)||location.search||location.hash&&location.hash!=='#buscar')return null;
 if(location.hash==='#buscar')return {city:'',state:'',name:'',term:'',key:''};
 try{
  const back=globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.type==='back_forward';
  let source;
  if(back){
   source=history.state?.tamaoDirectory;
   if(!source)return null;
  }else{
   const id='tamao-agenda-search-v1';
   const raw=sessionStorage.getItem(id);
   if(!raw)return null;
   sessionStorage.removeItem(id);
   source=JSON.parse(raw);
  }
  const {at,city,state,name,term,key}=source;
  const word=(text,max)=>typeof text==='string'&&text.length<=max&&/^[\p{L}\p{M} .'-]*$/u.test(text);
  const lifetime=back?30*60*1000:60000;
  if(!Number.isFinite(at)||at>Date.now()||Date.now()-at>lifetime||
   !word(city,50)||!word(name,28)||!word(term,28)||typeof state!=='string'||state&&!/^[A-Z]{2}$/.test(state)||
   typeof key!=='string'||key.length>45||key&&!agendaSlugPattern.test(key)||
   Boolean(name)!==Boolean(term)||Boolean(name)!==Boolean(key))return null;
  return {city,state,name,term,key};
 }catch{return null;}
}
function agendaReturnSearch(event){
 const area=agendaDirectoryArea();
 if(!area||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.button>0)return;
 try{
  sessionStorage.setItem('tamao-professionals-search-v1',JSON.stringify({
   at:Date.now(),city:area.city,state:area.state,service:area.key
  }));
 }catch{}
}
function agendaPage(){
 const s=agendaRuntime,slug=agendaSlug();
 if(s.searchOrigin===undefined){
  s.searchOrigin=slug?null:agendaReadSearch();
  if(s.searchOrigin)s.directoryQuery=[s.searchOrigin.name,s.searchOrigin.city].filter(Boolean).join(' ');
 }
 const hasBookings=!slug&&!!s.user&&(s.mine.length>0||s.myWaiting.length>0||agendaReadAttempts(s.user.id).length>0);
 const customerWithBookings=(hasBookings||(!slug&&!!s.user&&s.accountMode))&&!s.page&&!s.ownerMode;
 const finding=!slug&&!s.page&&!s.ownerMode&&(!!s.searchOrigin||s.directory.length>0);
 const directoryFirst=finding&&!customerWithBookings;
 const focused=directoryFirst&&!!s.searchOrigin;
 const editing=!slug&&s.phase==='ready'&&(s.page||s.ownerMode);
 const waitingFirst=customerWithBookings&&s.myWaiting.length>0&&!s.mine.length&&!agendaReadAttempts(s.user.id).length;
 const reservationsFirst=customerWithBookings&&s.mine.length>0&&!agendaReadAttempts(s.user.id).length;
 const head=editing||waitingFirst||reservationsFirst?'':focused?'<section class="agenda-hero agenda-search-heading"><div><span class="section-kicker">TAMÃO AGENDA</span>'+
  '<h1>Encontre um horário</h1><p>Escolha um profissional para consultar os serviços e as datas livres.</p></div></section>':
  '<section class="agenda-hero"><div><span class="section-kicker">TAMÃO AGENDA</span>'+
 '<h1>'+ (slug?'Seu próximo atendimento, sem complicação.':
  customerWithBookings?'Suas reservas e novos horários.':
  finding?'Encontre seu próximo horário no TAMÃO.':'Sua agenda organizada. Seus clientes mais perto.')+'</h1>'+
 '<p>'+(slug?'Escolha um serviço e veja os horários disponíveis em poucos passos.':
  customerWithBookings?'Acompanhe suas reservas e procure outros profissionais quando precisar.':
  finding?'Consulte profissionais e horários. Atende com hora marcada? Você também pode criar sua agenda gratuitamente.':
  'Tenha uma página exclusiva, organize serviços e receba reservas online — sem mensalidade para começar.')+'</p></div>'+
 '<a href="'+(slug?'/agenda/':finding?'#agenda-directory':'/#professionals')+'">'+
 (slug?'Ver outras agendas':finding?'Escolher um horário':'Explorar profissionais')+'</a></section>';
 if(s.phase==='idle'||s.phase==='loading')return shell('<section class="section agenda">'+head+'<p>Carregando agenda…</p></section>');
 if(s.phase==='failed')return shell('<section class="section agenda">'+head+agendaNote()+
  '<button type="button" onclick="agendaRetry()">Tentar novamente</button></section>');
 if(slug&&(s.slug!==slug||s.profileLoading))return shell('<section class="section agenda">'+agendaReturnLink()+
  '<p role="status">Consultando a página do profissional…</p></section>');
 // A customized professional page is a standalone storefront, not a subpanel of the TAMÃO landing.
 if(slug&&s.publicProfile?.id&&typeof agendaDesignPublicView==='function')
  return shell('<section class="section agenda agenda-standalone-profile">'+agendaReturnLink()+agendaNote()+agendaPublicView()+agendaMyBookingsView()+agendaMyWaitingView()+'</section>');
 if(!slug&&!s.user&&s.accountMode)return shell('<section class="section agenda">'+agendaOwnerEntry(true)+'</section>');
 const ownerInvite='<div class="agenda-intro"><div class="agenda-example-invite">'+
  '<div class="agenda-example-copy"><span class="section-kicker">SUA MARCA PODE TER UMA PÁGINA ASSIM</span>'+
   '<h2>Atende clientes com hora marcada?</h2>'+
   '<p>Crie sua página, personalize serviços, equipe e horários. Veja primeiro como uma apresentação profissional pode ficar.</p>'+
   '<div class="agenda-example-actions"><button class="primary" type="button" onclick="agendaStartOwner()">Criar minha agenda grátis</button>'+
   '<a class="agenda-example-link" href="/agenda/exemplo/">Explorar página exemplo <span aria-hidden="true">↗</span></a></div></div>'+
  '<a class="agenda-example-preview" href="/agenda/exemplo/" aria-label="Conheça a página ilustrativa Barbearia Black Gold">'+
   '<img src="https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&amp;fit=crop&amp;w=740&amp;q=76"'+
    ' loading="lazy" width="370" height="230" alt="Interior de barbearia elegante, imagem ilustrativa">'+
   '<span><strong>Black Gold</strong><small>Conheça a vitrine premium ↗</small></span></a></div></div>';
 return shell('<section class="section agenda">'+(slug&&agendaReturnLink()||head)+(s.ownerMode&&!s.user&&!slug?'':agendaNote())+
  (slug?agendaPublicView()+agendaMyBookingsView()+agendaMyWaitingView():
   (s.ownerMode&&!s.user?
    agendaOwnerEntry():
    (waitingFirst?agendaMyWaitingView(true)+agendaMyBookingsView():
     customerWithBookings?agendaMyBookingsView(reservationsFirst)+agendaMyWaitingView():'')+
    (directoryFirst?agendaDirectoryView(focused):'')+
    (s.user&&(s.page||s.ownerMode)?agendaOwnerEditor():
     customerWithBookings?'':focused?'<details class="agenda-invite-toggle"><summary>Atende com hora marcada? Crie sua agenda</summary>'+ownerInvite+'</details>':ownerInvite)+
    (customerWithBookings?'':editing&&!hasBookings?
     '<details class="agenda-other-pages"><summary>Minhas reservas e listas de espera como cliente</summary>'+agendaMyBookingsView()+agendaMyWaitingView()+'</details>':
     agendaMyBookingsView()+agendaMyWaitingView())+
    (s.page||s.ownerMode?'<details class="agenda-other-pages"><summary>Encontrar outros profissionais</summary>'+agendaDirectoryView()+'</details>':
     directoryFirst?'':agendaDirectoryView())+
    (customerWithBookings?ownerInvite:'')+
    (s.user?'<p class="agenda-logout"><button type="button" class="secondary" onclick="agendaLogout()">Sair da conta</button></p>':'')))+
  '</section>');
}
async function agendaInit(){
 const s=agendaRuntime;if(s.phase!=='idle')return;
 s.phase='loading';s.error='';s.epoch++;
 const epoch=s.epoch;
 try{
  const sdk=await loadSupabaseBrowser();
  s.client=sdk.createClient(CHAMA_BACKEND.url,CHAMA_BACKEND.publishableKey,{
   auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'tamao-discovery-auth'},
   global:{fetch:chamaFetch}
  });
  const user=await s.client.auth.getUser();
  if(epoch!==s.epoch)return;
  s.user=user.data?.user||null;
  s.authReady=true;
  s.client.auth.onAuthStateChange((type,session)=>{
   if(type==='SIGNED_OUT'){agendaOwnerIntent(false);agendaClearSetup();s.ownerEmail='';s.ownerLinkSent=false;s.busy=false;s.selectedStart='';s.requestKey='';s.notice='';s.error='';s.user=null;s.ownerMode=false;s.accountMode=false;s.advancedOpen=false;s.hoursOpen=false;s.qrOpen=false;s.page=null;s.services=[];s.staff=[];s.depositSettings=[];s.hours=[];s.bookings=[];s.visits=null;s.mine=[];s.reservationsStale=false;s.reservationReadSeq=(s.reservationReadSeq||0)+1;s.moveReturn=null;s.waiting=[];s.myWaiting=[];s.waitlistVerified=false;s.waitlistReadSeq=Number(s.waitlistReadSeq||0)+1;s.waitlistRefreshToken=null;s.blocks=[];s.closedDays=[];s.rescheduleId='';render();return;}
   if(type==='SIGNED_IN'&&session?.user?.id!==s.user?.id){
    const creating=!s.user&&s.ownerMode&&!agendaSlug();
    s.accountMode=!s.user&&s.accountMode&&!agendaSlug();
    if(s.user){agendaOwnerIntent(false);agendaClearSetup();}
    s.ownerEmail='';s.ownerLinkSent=false;s.quickDraft=null;s.busy=false;s.selectedStart='';s.requestKey='';s.notice='';s.error='';s.user=session.user;s.ownerMode=creating;s.qrOpen=false;s.page=null;s.services=[];s.staff=[];s.depositSettings=[];s.hours=[];s.bookings=[];s.visits=null;s.mine=[];s.reservationsStale=false;s.reservationReadSeq=(s.reservationReadSeq||0)+1;s.moveReturn=null;s.waiting=[];s.myWaiting=[];s.waitlistVerified=false;s.waitlistReadSeq=Number(s.waitlistReadSeq||0)+1;s.waitlistRefreshToken=null;s.blocks=[];s.closedDays=[];s.rescheduleId='';
    const owner=session.user.id;
    Promise.resolve().then(()=>agendaRefreshOwner()).then(()=>render()).catch(()=>{
     if(s.user?.id===owner&&s.epoch===epoch){s.phase='failed';s.error='Não foi possível conferir sua agenda. Tente novamente.';render();}
    });
   }
  });
  if(!agendaSlug()){
   const state=globalThis.history?.state;
   if(location.hash==='#minha-agenda'||state?.agendaAccount===true)s.accountMode=true;
   if(location.hash==='#criar'||state?.agendaCreating===true){s.ownerMode=true;s.accountMode=false;}
  }
  if(s.user)await agendaRefreshOwner();
  s.phase='ready';
  if(!s.user||s.page)agendaClearSetup();
  if(new URLSearchParams(location.search).get('agenda')==='1'){
   const url=new URL(location.href);const returnSlug=agendaSlug();
   if(!returnSlug){
    if(url.searchParams.get('criar')==='1'){s.ownerMode=true;s.accountMode=false;}
    else if(!s.ownerMode&&s.user)s.accountMode=true;
   }
   url.searchParams.delete('agenda');url.searchParams.delete('profissional');url.searchParams.delete('criar');
   if(returnSlug&&/^\/agenda(?:\/|$)/.test(location.pathname)){
    // Preserve the verified magic-link session, but restore the clean link.
    history.replaceState(null,'',new URL(agendaShareLink(returnSlug)).pathname);
   }else{
    url.hash=s.ownerMode&&!returnSlug?'criar':'agenda'+(returnSlug?'?profissional='+encodeURIComponent(returnSlug):'');
    history.replaceState(null,'',url.pathname+url.search+url.hash);
   }
  }
  await agendaRefreshPublic();
  if(!agendaSlug()){
   const directory=agendaRefreshDirectory();
   if(!s.ownerMode&&!s.page)await directory;
  }
 }catch(e){if(epoch===s.epoch){s.phase='failed';s.error='Não foi possível abrir a agenda. Confira sua conexão.';}}
 if(epoch===s.epoch && agendaRoute())render();
}
function agendaRetry(){agendaRuntime.phase='idle';agendaInit();}
function agendaAfterRender(){
 if(!agendaRoute())return;
 agendaRestoreEditor();
 agendaRestoreVisit();
 agendaRestoreCustomerBooking();
 const s=agendaRuntime,slug=agendaSlug();
 if(s.queueFocus&&slug&&!s.slotBusy&&s.phase==='ready'&&globalThis.requestAnimationFrame){
  s.queueFocus=false;
  requestAnimationFrame(()=>{
   if(agendaSlug()!==slug||!s.queueHint)return;
   const picker=document.querySelector('.agenda-slot-picker');
   if(picker){picker.tabIndex=-1;picker.focus({preventScroll:true});picker.scrollIntoView({block:'start'});}
  });
 }
 if(s.phase==='idle')agendaInit();
 else if(s.phase==='ready'&&slug!==s.slug)agendaRefreshPublic().then(()=>render());
}
async function agendaRefreshOwner(){
 const s=agendaRuntime,u=s.user;
 if(!u||!s.client)return;
 const epoch=s.epoch;
 const {data:p,error:e}=await s.client.from('agenda_pages').select('*').eq('owner_id',u.id).maybeSingle();
 if(e)throw e;if(epoch!==s.epoch||s.user?.id!==u.id)return;
 s.page=p;
 if(p){
  const visits=agendaVisitState();
  const [services,staff,depositSettings,hours,closedDays,blocks]=await Promise.all([
   s.client.from('agenda_services').select('*').eq('page_id',p.id).order('created_at'),
   s.client.from('agenda_staff').select('*').eq('page_id',p.id).order('created_at'),
   s.client.from('agenda_service_deposit_settings').select('service_id,percent,policy_text,policy_version').eq('owner_id',u.id).eq('page_id',p.id),
   s.client.from('agenda_hours').select('*').eq('page_id',p.id).order('weekday'),
   s.client.from('agenda_closed_days').select('day').eq('owner_id',u.id).gte('day',agendaToday()).order('day').limit(180),
   s.client.from('agenda_staff_blocks').select('id,staff_id,starts_at,ends_at').eq('owner_id',u.id).gte('ends_at',new Date().toISOString()).order('starts_at').limit(100),
   agendaReadQueue(visits),
   agendaReadVisits(visits)
  ]);
  if(epoch!==s.epoch||s.user?.id!==u.id)return;
  if(visits!==agendaVisitScope())return;
  if(services.error||staff.error||depositSettings.error||hours.error||closedDays.error||blocks.error)throw services.error||staff.error||depositSettings.error||hours.error||closedDays.error||blocks.error;
  s.services=services.data||[];if(s.services.length)s.serviceDraft=null;s.staff=staff.data||[];s.depositSettings=depositSettings.data||[];s.hours=hours.data||[];s.closedDays=closedDays.data||[];s.blocks=blocks.data||[];
 }else{s.services=[];s.staff=[];s.depositSettings=[];s.hours=[];s.bookings=[];s.visits=null;s.closedDays=[];s.blocks=[];s.waiting=[];}
 if(typeof agendaDesignLoadOwner==='function')await agendaDesignLoadOwner();
 try{await agendaReadCustomerReservations();}catch(_){}
 if(epoch===s.epoch&&s.user?.id===u.id){try{await agendaReadCustomerWaitlist();}catch(_){if(epoch===s.epoch&&s.user?.id===u.id)s.waitlistVerified=false;}}
}
async function agendaRefreshDirectory({append=false}={}){
 const s=agendaRuntime;
 if(!s.client)return;
 if(s.directoryTimer){clearTimeout(s.directoryTimer);s.directoryTimer=null;}
 if(append&&(s.directoryMode!=='server'||s.directoryLoading||s.directory.length>=s.directoryTotal))return;
 const requested=++s.directoryRequest;
 const query=agendaDirectoryTerms();
 const offset=append?s.directory.length:0;
 s.directoryLoading=true;s.directoryLoadingMore=append;s.directoryError='';
 agendaDirectorySyncDom();
 const valid=data=>(Array.isArray(data)?data:[]).filter(p=>
  p&&agendaSlugPattern.test(String(p.slug||''))&&String(p.slug).length<=60&&
  typeof p.title==='string'&&typeof p.city==='string'
 ).slice(0,append?12:24);
 try{
  const result=await s.client.rpc('agenda_search_directory',{
   p_query:query,p_limit:12,p_offset:offset
  });
  if(requested!==s.directoryRequest)return;
  if(result.error){
   // Production rollout fallback: the old public API remains available while
   // the additive migration reaches the live database.
   if(!append&&['PGRST202','42883'].includes(String(result.error.code||''))){
    const old=await s.client.rpc('agenda_public_directory');
    if(requested!==s.directoryRequest)return;
    if(old.error)throw old.error;
    s.directory=valid(old.data).slice(0,24);
    s.directoryTotal=s.directory.length;s.directoryMode='legacy';
   }else throw result.error;
  }else{
   if(!Array.isArray(result.data))throw Error('AGENDA_DIRECTORY_INVALID_RESPONSE');
   const items=valid(result.data).slice(0,12);
   const total=Number(result.data[0]?.total_count??0);
   if(!Number.isSafeInteger(total)||total<offset+items.length)
    throw Error('AGENDA_DIRECTORY_INVALID_TOTAL');
   s.directory=append?[...s.directory,...items]:items;
   s.directoryTotal=total;s.directoryMode='server';
  }
  s.directoryError='';
 }catch(_){
  if(requested!==s.directoryRequest)return;
  s.directoryError='Não foi possível buscar profissionais. Tente novamente.';
  if(!append){s.directory=[];s.directoryTotal=0;}
 }finally{
  if(requested===s.directoryRequest){
   s.directoryLoading=false;s.directoryLoadingMore=false;
   agendaDirectorySyncDom();
  }
 }
}
function agendaPageIdentity(profile){
 if(typeof document==='undefined')return;
 const valid=profile&&agendaSlugPattern.test(String(profile.slug||''))&&String(profile.slug).length<=60;
 const name=valid?String(profile.title||'').trim().slice(0,100):'';
 document.title=name?name+' | TAMÃO Agenda':'TAMÃO Agenda — Agendamentos para profissionais';
 const canonical=document.querySelector('link[rel="canonical"]');
 if(canonical)canonical.href=valid?agendaShareLink(profile.slug):'https://tamao.com.br/agenda/';
}
async function agendaRefreshPublic(){
 const s=agendaRuntime,slug=agendaSlug(),client=s.client;
 const request=s.profileRequest=(s.profileRequest||0)+1;
 const current=()=>request===s.profileRequest&&s.client===client&&agendaRoute()&&agendaSlug()===slug;
 s.queueHint='';s.queueFocus=false;s.moveUnavailable=false;
 s.slug=slug;s.publicProfile=null;s.profileFailed=false;s.profileLoading=!!(slug&&client);s.slotSearchNote='';s.findingDay=false;
 agendaPageIdentity(null);
 s.slotRequest++;s.slotBusy=false;s.slotError='';s.serviceId='';s.staffId='';s.selectedStart='';s.slots=[];s.day=agendaToday();s.requestKey='';
 if(!slug||!client)return;
 try{
  const {data,error}=await client.rpc('agenda_public_page',{p_slug:slug});
  if(!current())return;
  if(error||data&&data.slug!==slug)throw Error('AGENDA_PAGE_UNAVAILABLE');
  if(!data)return;
  s.publicProfile=data;
  if(typeof agendaDesignLoadPublic==='function')await agendaDesignLoadPublic(s.publicProfile);
  if(!current())return;
  s.profileLoading=false;
  agendaPageIdentity(s.publicProfile);
  const editing=s.rescheduleId?[...s.mine,...s.bookings].find(x=>x.id===s.rescheduleId&&x.page_id===data.id):null;
  if(s.rescheduleId&&(!editing||!(data.services||[]).some(x=>x.id===editing.service_id)||
    (editing.staff_id?!(data.staff||[]).some(x=>x.id===editing.staff_id):data.staff?.length))){
   s.moveUnavailable=true;return;
  }
  if(editing){
   const originalDay=agendaVisitDay(editing.starts_at);
   if(agendaQueueDate(originalDay))s.day=originalDay;
  }
  const invitation=editing?null:agendaQueueChoice(data);
  const pending=!invitation&&!editing&&s.user?agendaReadPendingChoice(slug):null;
  s.serviceId=editing?.service_id||
   ((data.services||[]).some(x=>x.id===pending?.serviceId)?pending.serviceId:(data.services||[])[0]?.id)||'';
  s.staffId=editing?(editing.staff_id||''):
   ((data.staff||[]).some(x=>x.id===pending?.staffId)?pending.staffId:(data.staff||[])[0]?.id)||'';
  if(pending)s.day=pending.day;
  if(invitation){
   if(!invitation.expired){
    s.serviceId=invitation.serviceId;s.staffId=invitation.staffId;s.day=invitation.day;
   }
   s.queueHint=invitation.expired?'Este convite não está mais disponível. Escolha outra data ou serviço.':
    'Confira os horários atualizados. A reserva só acontece depois da sua confirmação.';
   s.queueFocus=true;
  }
  if(s.serviceId)await agendaLoadSlots();
  if(!current())return;
  // A previous choice is never a booking; always verify it is still available.
  if(pending&&s.serviceId===pending.serviceId&&s.staffId===(pending.staffId||'')&&s.day===pending.day&&
    s.slots.some(x=>x.starts_at===pending.instant)){
   s.selectedStart=pending.instant;s.requestKey=crypto.randomUUID();
  }
  if(pending)agendaClearPendingChoice();
 }catch{
  if(current()){s.publicProfile=null;s.profileFailed=true;}
 }finally{
  if(current())s.profileLoading=false;
 }
}
async function agendaReadSlotDay(client,service,day,staffId,moving=!!agendaRuntime.rescheduleId,complete=false,knownClosure=null){
 const [slots,closed]=await Promise.all([
  client.rpc('agenda_available_staff_slots',{p_service_id:service,p_day:day,p_staff_id:staffId||null}),
  knownClosure??client.rpc('agenda_day_is_closed',{p_service_id:service,p_day:day})
 ]);
 if(slots.error||closed.error||!Array.isArray(slots.data)||typeof closed.data!=='boolean')
  throw slots.error||closed.error||Error('invalid availability response');
 const available=closed.data?[]:slots.data;
 if(available.some(x=>typeof x?.starts_at!=='string'||!Number.isFinite(Date.parse(x.starts_at))||
   !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.label)))throw Error('invalid time slot');
 const eligible=moving?available.filter(x=>agendaCanMoveTime(x.starts_at)):available;
 return {day,closed:closed.data,slots:complete?eligible:eligible.slice(0,36)};
}
async function agendaLoadSlots(ahead=false){
 const s=agendaRuntime,service=s.serviceId,day=s.day,staffId=s.staffId;
 if(ahead&&(s.slotBusy||s.busy||s.slotError||s.slots.length||!agendaNextDay(day)))return;
 const request=++s.slotRequest,client=s.client,slug=agendaSlug(),epoch=s.epoch;
 const current=()=>request===s.slotRequest&&s.client===client&&s.epoch===epoch&&
   s.serviceId===service&&s.day===day&&s.staffId===staffId&&agendaSlug()===slug;
 s.selectedStart='';s.requestKey='';s.slots=[];s.paymentQuote=null;
 s.slotError='';s.slotBusy=false;s.slotSearchNote='';s.findingDay=false;
 if(!ahead)s.dayClosed=false;
 if(!service||!day||!client)return;
 let result=null;
 s.slotBusy=true;s.findingDay=ahead;render();
 try{
  if(!ahead)result=await agendaReadSlotDay(client,service,day,staffId);
  else{
   // An explicit request only. Stop at the first free day, the booking limit
   // or a failed query. Never infer availability or select a time for the user.
   let candidate=day;
   for(let i=0;i<7&&agendaNextDay(candidate);i++){
    candidate=agendaNextDay(candidate);
    const next=await agendaReadSlotDay(client,service,candidate,staffId);
    if(!current())return;
    if(next.slots.length){result=next;break;}
   }
   s.slotSearchNote=result?'Há horários em '+agendaDateOnly(candidate)+'. Escolha o melhor para você.':
    'Nenhum horário livre até '+agendaDateOnly(candidate)+'. Você pode escolher outra data.';
  }
 }catch{
  if(current()){
   if(ahead)s.slotSearchNote='Não foi possível concluir a busca. Tente buscar a próxima vaga novamente.';
   else s.slotError='Não foi possível consultar os horários. Tente novamente.';
  }
 }finally{
  if(current()){
   if(result){
    s.day=result.day;s.dayClosed=result.closed;s.slots=result.slots;
    if(ahead)agendaClearPendingChoice();
   }
   s.slotBusy=false;s.findingDay=false;
   if(agendaRoute())render();
  }
 }
}
function agendaChooseService(id){const s=agendaRuntime;if(s.rescheduleId||!(s.publicProfile?.services||[]).some(x=>x.id===id))return;
 s.serviceId=id;s.error='';agendaClearPendingChoice();agendaLoadSlots();}
function agendaChooseStaff(id){const s=agendaRuntime;if(s.rescheduleId)return;
 if(!(s.publicProfile?.staff||[]).some(x=>x.id===id))return;
 s.staffId=id;s.error='';agendaClearPendingChoice();agendaLoadSlots();}
function agendaChooseDay(day,input){const s=agendaRuntime;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(day))||day<agendaToday()||day>agendaToday(30)||
   !Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day){
  if(input)input.value=s.day;
  return;
 }
 s.day=day;s.error='';agendaClearPendingChoice();agendaLoadSlots();}
function agendaSelectSlot(instant){
 const s=agendaRuntime;if(s.slotBusy||s.busy||!s.slots.some(x=>x.starts_at===instant))return;
 s.selectedStart=instant;s.requestKey=crypto.randomUUID();s.error='';
 agendaRememberPendingChoice();render();
 const target=globalThis.document?.querySelector?.('.agenda-slot-picker .agenda-login-prompt,.agenda-slot-picker .agenda-book-form');
 if(target&&target.getBoundingClientRect().bottom>globalThis.innerHeight)target.scrollIntoView({block:'nearest'});
}
async function agendaLogin(ev){
 ev.preventDefault();const s=agendaRuntime;
 const email=String(new FormData(ev.target).get('email')||'').trim();
 if(s.busy||!s.client)return false;
 const entry=(s.ownerMode||s.accountMode)&&!s.user&&!agendaSlug();
 const existing=entry&&s.accountMode;
 if(entry){s.ownerEmail=email;s.ownerLinkSent=false;}
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){
  s.notice='';s.error='Informe um e-mail válido para receber o link de acesso.';render();return false;
 }
 s.busy=true;s.error='';s.notice='';
 const button=ev.target.querySelector?.('button[type="submit"]');
 if(button){button.disabled=true;button.textContent='Enviando link…';}
 const epoch=s.epoch,slug=agendaSlug(),profile=s.publicProfile;
 const samePage=()=>epoch===s.epoch&&!s.user&&agendaSlug()===slug&&s.publicProfile===profile;
 try{
  const url=location.origin+'/?agenda=1'+
   (slug?'&profissional='+encodeURIComponent(slug):(s.ownerMode?'&criar=1':''));
  const options={emailRedirectTo:url};
  if(existing)options.shouldCreateUser=false;
  const {error}=await s.client.auth.signInWithOtp({email,options});
  if(error)throw error;
  if(samePage()){
   if(entry)s.ownerLinkSent=true;
   s.notice='Enviamos um link de acesso para seu e-mail. Abra o link para continuar.';
  }
 }catch(e){if(samePage())s.error='Não foi possível enviar o link. Confira o e-mail e tente novamente.';}
 if(epoch===s.epoch&&!s.user){
  s.busy=false;render();
  if(samePage()&&s.error&&entry){
   const input=globalThis.document?.querySelector?.('.agenda-fast-entry input[name="email"]');
   if(input){input.value=email;input.focus();}
  }
 }
 return false;
}
async function agendaQuickCreate(ev){
 ev.preventDefault();
 const s=agendaRuntime;
 if(s.busy||!s.client||!s.user||s.page)return false;
 const fields=agendaQuickData(ev.target);
 const {business:title,city,service,duration,schedule}=fields;
 const cents=agendaServiceCents(fields.price);
 agendaKeepSetup(fields);
 if(title.length<3||title.length>100||city.length<2||city.length>100||
  service.length<3||service.length>100||!agendaQuickDurations.includes(duration)||
  cents===null||!Object.hasOwn(agendaQuickSchedules,schedule)){
  s.error=cents===null?'Informe um preço entre R$ 0,00 e R$ 20.000,00.':'Confira o nome, a cidade, o serviço e os horários.';render();return false;
 }
 const weekdays=Array.from({length:schedule==='all_week'?7:5},(_,i)=>
  ({weekday:schedule==='all_week'?i:i+1,opens_min:540,closes_min:1080}));
 if(schedule==='week_sat')weekdays.push({weekday:6,opens_min:540,closes_min:780});
 const client=s.client,userId=s.user.id,epoch=s.epoch;
 const current=()=>s.client===client&&s.user?.id===userId&&s.epoch===epoch;
 const readPage=async()=>{
  const check=await client.from('agenda_pages').select('*').eq('owner_id',userId).maybeSingle();
  if(check.error)throw check.error;
  if(check.data&&(check.data.owner_id!==userId||!agendaUuid.test(check.data.id||'')))throw Error('page scope');
  return check.data;
 };
 const readRows=async(table,page)=>{
  const check=await client.from(table).select('*').eq('page_id',page).eq('owner_id',userId);
  if(check.error||!Array.isArray(check.data)||check.data.some(x=>x.page_id!==page||x.owner_id!==userId))
   throw check.error||Error('read scope');
  return check.data;
 };
 const rawSlug=agendaQuickSlug(title);
 const samePage=p=>p&&p.title===title&&p.city===city&&
  (p.slug===rawSlug||(/^[a-f0-9]{6}$/.test(p.slug?.slice(-6)||'')&&
   p.slug?.slice(0,-7)===rawSlug.slice(0,53).replace(/-$/,'')));
 const sameService=x=>x.title===service&&x.duration_min===duration&&x.price_cents===cents&&x.active===true;
 const sameHours=rows=>rows.length===weekdays.length&&weekdays.every(h=>
  rows.some(x=>x.weekday===h.weekday&&x.opens_min===h.opens_min&&x.closes_min===h.closes_min));
 s.busy=true;s.error='';s.notice='';
 ev.target.setAttribute?.('aria-busy','true');
 for(const input of ev.target.elements||[])input.disabled=true;
 const submit=ev.target.querySelector?.('button[type="submit"]');
 if(submit)submit.textContent='Conferindo a publicação…';
 let page=null;
 try{
  page=await readPage();
  if(!current())return false;
  // A pre-existing draft belongs in the editor, never overwrite its configuration.
  if(page){s.page=page;s.ownerMode=true;throw Error('existing page');}
  // This client candidate requires the separately homologated atomic RPC.
  // Never fall back to direct multi-step writes after an uncertain response.
  let receipt=null;
  for(let attempt=0;attempt<3;attempt++){
   const suffix=attempt?'-'+crypto.randomUUID().replace(/-/g,'').slice(0,6):'';
   const slug=rawSlug.slice(0,60-suffix.length).replace(/-$/,'')+suffix;
   let failure=null;
   try{
    const result=await client.rpc('agenda_create_atomic',{p_slug:slug,p_title:title,p_city:city,
     p_service:service,p_duration:duration,p_price_cents:cents,p_schedule:schedule});
    if(result.error)throw result.error;
    receipt=result.data;
   }catch(e){failure=e;}
   if(!current())return false;
   page=await readPage();
   if(!current())return false;
   if(page)break;
   if(failure?.code!=='23505'||attempt===2)throw failure||Error('unconfirmed atomic setup');
  }
  if(page){s.page=page;s.ownerMode=true;}
  if(receipt&&(receipt.created!==true||receipt.id!==page?.id||receipt.slug!==page?.slug||receipt.published!==true))
   throw Error('existing or mismatched page');
  if(!page||!samePage(page)||page.published!==true)throw Error('unconfirmed publication');
  const rows=await readRows('agenda_services',page.id);
  if(!current())return false;
  if(rows.length!==1||!sameService(rows[0])||!agendaUuid.test(rows[0].id||''))throw Error('service unconfirmed');
  const hours=await readRows('agenda_hours',page.id);
  if(!current())return false;
  if(!sameHours(hours))throw Error('hours unconfirmed');
  const final=await readPage();
  if(!current())return false;
  if(!final||final.id!==page.id||!samePage(final)||final.published!==true||final.updated_at!==page.updated_at)
   throw Error('page changed');
  s.page=final;s.services=rows;s.hours=hours;
  s.notice='Agenda publicada. Agora você pode compartilhar seu link.';
  try{await agendaRefreshOwner();}catch(_){}
  if(current()){try{await agendaRefreshDirectory();}catch(_){}}
 }catch(_){
  if(current()){
   try{const found=await readPage();if(current()&&found){s.page=found;s.ownerMode=true;}}catch(_){}
   if(current()){
    s.error=s.page?'Sua página já existe. Confira os dados, o serviço, os horários e a publicação nas configurações.':
     'Não foi possível confirmar a criação da agenda. Confira sua conta antes de repetir.';
    try{await agendaRefreshOwner();}catch(_){}
   }
  }
 }finally{
  if(current()){
   s.busy=false;if(s.page)agendaClearSetup();
   if(agendaRoute()){
    render();
    globalThis.document?.querySelector?.('.agenda-error,.agenda-note,.agenda-owner-overview')?.scrollIntoView?.({block:'start'});
   }
  }
 }
 return false;
}
// Keep the same object key for a repeated photo attempt in this session.
const agendaPhotoPending=new Map();
// A manual publish must be backed by persisted, owner-scoped service and hours.
async function agendaPublicationReady(client,page,userId){
 if(!agendaUuid.test(page||'')||!agendaUuid.test(userId||''))return false;
 const [services,hours]=await Promise.all([
  client.from('agenda_services').select('id,page_id,owner_id,active,duration_min').eq('page_id',page).eq('owner_id',userId).eq('active',true),
  client.from('agenda_hours').select('page_id,owner_id,weekday,opens_min,closes_min').eq('page_id',page).eq('owner_id',userId)
 ]);
 if(services.error||hours.error||!Array.isArray(services.data)||!Array.isArray(hours.data))
  throw services.error||hours.error||Error('readiness not confirmed');
 const scoped=row=>row.page_id===page&&row.owner_id===userId;
 if(services.data.some(x=>!scoped(x))||hours.data.some(x=>!scoped(x)))throw Error('readiness scope mismatch');
 return services.data.some(service=>agendaUuid.test(service.id||'')&&service.active===true&&
  Number.isInteger(service.duration_min)&&service.duration_min>=15&&service.duration_min<=240&&service.duration_min%15===0&&
  hours.data.some(hour=>Number.isInteger(hour.weekday)&&hour.weekday>=0&&hour.weekday<=6&&
   Number.isInteger(hour.opens_min)&&Number.isInteger(hour.closes_min)&&hour.opens_min>=0&&hour.closes_min<=1440&&
   hour.opens_min%30===0&&hour.closes_min%30===0&&hour.closes_min-hour.opens_min>=service.duration_min));
}
async function agendaSaveProfile(ev){
 ev.preventDefault();const s=agendaRuntime;if(s.busy||!s.user||!s.client)return false;
 const form=ev.target,f=new FormData(form),edit=form.dataset?.edit;
 const reject=(text,field)=>{
  if(edit){agendaEditorMessage(form,text,field);return false;}
  s.error=text;render();return false;
 };
 if(edit&&f.get('published')==='on'&&!s.page?.published){
  const pending=[...agendaOwnerEdits()?.keys()||[]].find(k=>k!=='profile');
  if(pending){
   form.elements.published.checked=false;agendaSyncEditor(form);
   const hours=pending==='hours';
   agendaEditorMessage(form,'Antes de publicar, salve ou desfaça as alterações '+(hours?'nos horários.':'nos serviços.'),'published',
    [hours?'agenda-hours-setup':'agenda-service-setup',hours?'Conferir horários':'Conferir serviços']);
   return false;
  }
 }
 const slug=String(f.get('slug')||'').trim();
 if(slug==='exemplo')return reject('O link “exemplo” é reservado para a demonstração. Escolha outro endereço.','slug');
 if(!agendaSlugPattern.test(slug)||slug.length<4||slug.length>60)return reject('Escolha um link com letras minúsculas, números e hífens.','slug');
 const data={slug,title:String(f.get('title')||'').trim(),about:String(f.get('about')||'').trim(),
  city:String(f.get('city')||'').trim(),public_area:String(f.get('public_area')||'').trim(),
  whatsapp_e164:String(f.get('whatsapp')||'').trim()||null,published:f.get('published')==='on'};
 if(data.title.length<3||data.title.length>100||data.city.length<2||data.city.length>100||
  data.about.length>1000||data.public_area.length>120||
  (data.whatsapp_e164&&!/^\+[1-9][0-9]{7,14}$/.test(data.whatsapp_e164))){
  return reject('Confira o nome, a cidade, a apresentação e o WhatsApp.',data.title.length<3?'title':data.city.length<2?'city':'whatsapp');
 }
 const file=form.elements?.photo?.files?.[0]||null;
 if(file&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>5242880)){
  return reject('Selecione uma imagem JPG, PNG ou WebP de até 5 MB.','photo');}
 const client=s.client,userId=s.user.id,epoch=s.epoch,initial=s.page?.id||null;
 const current=()=>s.client===client&&s.user?.id===userId&&s.epoch===epoch&&
  (!initial||s.page?.id===initial);
 const readPage=async()=>{
  const result=await client.from('agenda_pages').select('*').eq('owner_id',userId).maybeSingle();
  if(result.error)throw result.error;
  const row=result.data;
  if(!row||row.owner_id!==userId||!agendaUuid.test(row.id||'')||
   (initial&&row.id!==initial)||!Array.isArray(row.photo_paths))return null;
  return row;
 };
 s.busy=true;s.error='';s.notice='';
 if(edit)form.inert=true;
 let saved=false,photoDone=!file,failure=null,publishDeferred=false;
 try{
  if(data.published){
   const before=initial?await readPage():null;
   if(!current())return false;
   if(initial&&!before){s.error='Não foi possível conferir sua página antes de publicar.';return false;}
   if(!before?.published){
    const ready=initial&&await agendaPublicationReady(client,initial,userId);
    if(!current())return false;
    if(!ready){data.published=false;publishDeferred=true;}
   }
  }
  try{
   const result=initial?await client.from('agenda_pages').update(data).eq('id',initial).eq('owner_id',userId):
    await client.from('agenda_pages').insert(data);
   if(result.error)throw result.error;
  }catch(e){failure=e;}
  if(!current())return false;
  let page=await readPage();
  if(!current())return false;
  if(!page||!Object.entries(data).every(([k,v])=>page[k]===v)){
   s.error=failure?.code==='23505'?'Este link já está em uso ou a conta já possui uma agenda. Confira os dados.':
    'Não foi possível confirmar a página salva. Confira os dados antes de repetir.';
   return false;
  }
  s.page=page;saved=true;
  if(edit)agendaOwnerEdits()?.delete(edit);
  if(file){
   try{
    const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
    // Hash bytes, not the file name; different images must never share a retry key.
    const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    const signature=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
    const pendingKey=JSON.stringify([userId,page.id,file.type,signature]);
    let key=agendaPhotoPending.get(pendingKey);
    if(!key){key=userId+'/'+crypto.randomUUID()+'.'+ext;agendaPhotoPending.set(pendingKey,key);}
    if(!current())return false;
    if(!page.photo_paths.includes(key)&&page.photo_paths.length<6){
     // A lost upload response may still mean the object exists. The existing
     // database trigger verifies storage ownership and MIME before attachment.
     try{await client.storage.from('tamao-discovery-photos')
      .upload(key,file,{contentType:file.type,cacheControl:'3600',upsert:false});}catch(_){}
     if(!current())return false;
     page=await readPage();
     if(!current())return false;
     if(page&&!page.photo_paths.includes(key)&&page.photo_paths.length<6&&page.updated_at){
      try{await client.from('agenda_pages').update({photo_paths:[...page.photo_paths,key]})
       .eq('id',page.id).eq('owner_id',userId).eq('updated_at',page.updated_at);}catch(_){}
     }
    }
    if(!current())return false;
    const after=await readPage();
    if(!current())return false;
    if(after){s.page=after;photoDone=after.photo_paths.includes(key);}
    if(photoDone)agendaPhotoPending.delete(pendingKey);
   }catch(_){}
  }
  if(!current())return false;
  s.notice='Dados da página salvos. '+(s.page.published?'Seu link está publicado.':'A página permanece privada.');
  if(publishDeferred)s.error='Página salva como rascunho. Adicione um serviço ativo e um expediente que comporte sua duração antes de publicar.';
  if(!photoDone)s.error=(s.error?s.error+' ':'')+'A foto não foi confirmada. Confira a galeria antes de repetir.';
  try{await agendaRefreshOwner();}catch(_){}
  if(current()){try{await agendaRefreshDirectory();}catch(_){}}
 }catch(_){if(current())s.error=saved?'Dados salvos, mas não foi possível confirmar todos os ajustes.':
  'Não foi possível confirmar a página salva. Confira os dados antes de repetir.';}
 finally{
  if(edit)form.inert=false;
  if(current()){s.busy=false;if(agendaRoute()){render();agendaEditorResult(edit,saved);}}
 }
 return false;
}
async function agendaSaveDepositPolicy(ev){
 ev.preventDefault();const s=agendaRuntime;
 if(s.busy||!s.page||!s.user)return false;
 const id=ev.target?.dataset?.id;
 if(!agendaUuid.test(id)||!s.services.some(x=>x.id===id))return false;
 const f=new FormData(ev.target),percent=Number(f.get('percent'));
 const policy=String(f.get('policy')||'').trim();
 if(![0,10,20,25,30,50].includes(percent)||policy.length<30||policy.length>500){
  s.error='Confira o percentual e a política de reembolso.';render();return false;
 }
 s.busy=true;s.error='';s.notice='';
 try{
  const {data,error}=await s.client.rpc('agenda_set_deposit_policy',{
   p_service_id:id,p_percent:percent,p_policy_text:policy
  });
  if(error||data?.service_id!==id||data?.percent!==percent||
    data?.charges_enabled!==false)throw error||Error('policy confirmation invalid');
  await agendaRefreshOwner();
  if(s.serviceId===id)await agendaLoadSlots();
  s.notice='Condições salvas. A cobrança antecipada permanece desligada.';
 }catch(e){s.error='Não foi possível salvar o sinal planejado. Nenhuma cobrança foi iniciada.';}
 s.busy=false;render();return false;
}
// Preserve server-generated IDs and existing column grants. An uncertain creation
// is reconciled before any repeat submission; never blindly insert a second row.
const agendaCatalogPending=new Map();
async function agendaWriteCatalog({table,list,id,values,notice,errorText,creating=false,form}){
 const s=agendaRuntime;
 if(s.busy||!s.client||!s.page||!s.user)return false;
 const client=s.client,userId=s.user.id,page=s.page.id,epoch=s.epoch,slug=agendaSlug();
 const current=()=>s.client===client&&s.user?.id===userId&&s.page?.id===page&&s.epoch===epoch;
 const key=JSON.stringify([userId,page,table,values]);
 const matches=row=>agendaUuid.test(row?.id||'')&&row.page_id===page&&
  Object.entries(values).every(([k,v])=>row[k]===v);
 const readMatches=async()=>{
  let q=client.from(table).select('*').eq('page_id',page);
  for(const [k,v] of Object.entries(values))q=q.eq(k,v);
  const result=await q;
  if(result.error||!Array.isArray(result.data))throw result.error||Error('catalog read failed');
  return result.data.filter(matches);
 };
 if(!creating&&!agendaUuid.test(id||''))return false;
 s.busy=true;s.notice='';s.error='';
 const edit=form?.dataset?.edit;
 if(edit)form.inert=true;
 let failure=null,verified=false,row=null;
 try{
  if(creating){
   let pending=agendaCatalogPending.get(key);
   if(!pending){
    const before=await readMatches();
    if(!current())return false;
    pending={before:new Set(before.map(x=>x.id))};
    agendaCatalogPending.set(key,pending);
    try{
     const result=await client.from(table).insert({...values,page_id:page}).select('*').single();
     if(result.error)throw result.error;
     if(matches(result.data))pending.id=result.data.id;
    }catch(e){failure=e;}
   }
   if(!current())return false;
   const after=(await readMatches()).filter(x=>!pending.before.has(x.id));
   if(!current())return false;
   row=pending.id?after.find(x=>x.id===pending.id):after.length===1?after[0]:null;
  }else{
   try{
    const result=await client.from(table).update(values).eq('id',id).eq('page_id',page);
    if(result.error)throw result.error;
   }catch(e){failure=e;}
   if(!current())return false;
   const check=await client.from(table).select('*').eq('id',id).eq('page_id',page).maybeSingle();
   if(!current())return false;
   if(!check.error&&check.data?.id===id)row=check.data;
  }
  verified=matches(row);
  if(!verified){
   s.error=failure?.message?.includes('AGENDA_STAFF_HAS_BOOKINGS')?
    'Este colaborador tem atendimentos confirmados. Resolva-os antes de pausar a agenda.':
    errorText+(creating?' Confira a lista e atualize a página antes de iniciar outro cadastro.':' Confira os dados antes de repetir.');
   return false;
  }
  if(edit)agendaOwnerEdits()?.delete(edit);
  if(creating)agendaCatalogPending.delete(key);
  const index=s[list].findIndex(x=>x.id===row.id);
  if(index<0)s[list].push(row);else s[list][index]=row;
  s.notice=notice;
  try{await agendaRefreshOwner();}catch(_){}
  if(current()&&agendaSlug()===slug&&s.serviceId){
   try{await agendaRefreshPublic();}catch(_){}
  }
 }catch(_){if(current()&&!verified)s.error=errorText+' Confira a lista antes de repetir.';}
 finally{
  if(edit)form.inert=false;
  if(current()){s.busy=false;if(agendaRoute()){render();agendaEditorResult(edit,verified);}}
 }
 return false;
}
async function agendaSaveService(ev){
 ev.preventDefault();const s=agendaRuntime,p=s.page;
 if(s.busy||!p||!s.user||!s.client)return false;
 const f=new FormData(ev.target),id=ev.target.dataset.id;
 if(id&&(!agendaUuid.test(id)||!s.services.some(x=>x.id===id)))return false;
 const cents=agendaServiceCents(String(f.get('price')??'').trim()),duration=Number(f.get('duration'));
 const title=String(f.get('title')||'').trim();
 if(title.length<3||title.length>100||cents===null||!Number.isInteger(duration)||duration<15||
   duration>240||duration%15){
  if(ev.target.dataset?.edit){
   const field=title.length<3||title.length>100?'title':cents===null?'price':'duration';
   const hint=field==='price'?'Use um preço de R$ 0,00 a R$ 20.000,00, sem ponto de milhar.':
    field==='title'?'Informe o nome do serviço com pelo menos três caracteres.':'Confira a duração do serviço.';
   agendaEditorMessage(ev.target,hint,field);return false;
  }
  s.error='Confira o nome, o preço e a duração do serviço.';render();return false;
 }
 const values={title,price_cents:cents,duration_min:duration,...(!id?{active:true}:{})};
 return agendaWriteCatalog({table:'agenda_services',list:'services',id,values,creating:!id,form:ev.target,
  notice:id?'Serviço atualizado.':'Serviço adicionado.',errorText:'Não foi possível confirmar o serviço.'});
}
async function agendaToggleService(id){
 const s=agendaRuntime,v=s.services.find(x=>x.id===id);
 if(!v||s.busy)return;
 return agendaWriteCatalog({table:'agenda_services',list:'services',id,values:{active:!v.active},
  notice:v.active?'Serviço pausado.':'Serviço reativado.',errorText:'Não foi possível confirmar a alteração do serviço.'});
}
async function agendaSaveStaff(ev){
 ev.preventDefault();const s=agendaRuntime;
 if(s.busy||!s.page||!s.user||!s.client||s.staff.length>=12)return false;
 const name=String(new FormData(ev.target).get('name')||'').trim();
 if(name.length<2||name.length>70){s.error='Informe um nome válido.';render();return false;}
 return agendaWriteCatalog({table:'agenda_staff',list:'staff',values:{name,active:true},creating:true,
  notice:'Colaborador adicionado à equipe.',errorText:'Não foi possível confirmar o cadastro do colaborador.'});
}
async function agendaToggleStaff(id){
 const s=agendaRuntime,t=s.staff.find(x=>x.id===id);
 if(s.busy||!t||!s.page)return;
 return agendaWriteCatalog({table:'agenda_staff',list:'staff',id,values:{active:!t.active},
  notice:t.active?'Agenda do colaborador pausada.':'Agenda do colaborador reativada.',
  errorText:'Não foi possível confirmar a alteração da agenda deste colaborador.'});
}
function agendaLocalHourToInstant(day,hour){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^\d{2}:\d{2}$/.test(hour))return '';
 // Use timezone data, not the visitor's device clock. Brazil currently UTC-3,
 // but the Intl zone lookup also handles historical/future policy changes.
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',timeZoneName:'shortOffset'});
 const tz=fmt.formatToParts(new Date(day+'T12:00:00Z')).find(p=>p.type==='timeZoneName')?.value||'';
 const hit=/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(tz);
 if(!hit)return '';
 const offset=(hit[1]==='+'?1:-1)*(Number(hit[2])*60+Number(hit[3]||0));
 const d=new Date(day+'T'+hour+':00Z');
 if(!Number.isFinite(d.valueOf()))return '';
 return new Date(d.valueOf()-offset*60000).toISOString();
}
async function agendaAddBlock(ev){
 ev.preventDefault();const s=agendaRuntime;
 if(s.busy||!s.user||!s.page||!s.client)return false;
 const f=new FormData(ev.target),day=String(f.get('day')||'');
 const validDay=/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T12:00:00Z'))&&
  new Date(day+'T12:00:00Z').toISOString().slice(0,10)===day;
 const startHour=String(f.get('start')||''),endHour=String(f.get('end')||'');
 const validHour=value=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
 const start=validDay&&validHour(startHour)?agendaLocalHourToInstant(day,startHour):'';
 const end=validDay&&validHour(endHour)?agendaLocalHourToInstant(day,endHour):'';
 const staffId=String(f.get('staff')||'')||null;
 if(!start||!end||Date.parse(start)<=Date.now()||Date.parse(end)<=Date.parse(start)||Date.parse(end)-Date.parse(start)>12*3600000 ||
  day<agendaToday()||day>agendaToday(180)||staffId&&!s.staff.some(t=>t.id===staffId&&t.active)){
  s.error='Confira o dia, o horário e o colaborador.';render();return false;
 }
 const client=s.client,userId=s.user.id,page=s.page.id,epoch=s.epoch,slug=agendaSlug();
 const current=()=>s.client===client&&s.user?.id===userId&&s.page?.id===page&&s.epoch===epoch;
 s.busy=true;s.error='';s.notice='';
 let failure=null,verified=false;
 try{
  try{
   const result=await client.rpc('agenda_add_staff_block',{p_staff_id:staffId,p_start:start,p_end:end});
   if(result.error)throw result.error;
  }catch(e){failure=e;}
  if(!current())return false;
  let query=client.from('agenda_staff_blocks').select('id,page_id,owner_id,staff_id,starts_at,ends_at')
   .eq('page_id',page).eq('owner_id',userId).lte('starts_at',start).gte('ends_at',end);
  query=staffId?query.eq('staff_id',staffId):query.is('staff_id',null);
  const check=await query.order('starts_at').limit(10);
  if(!current())return false;
  const row=!check.error&&Array.isArray(check.data)&&check.data.find(x=>
   agendaUuid.test(String(x.id||''))&&x.page_id===page&&x.owner_id===userId&&
   (x.staff_id||null)===staffId&&Date.parse(x.starts_at)<=Date.parse(start)&&Date.parse(x.ends_at)>=Date.parse(end));
  verified=!!row;
  if(!verified){
   s.error=failure?.message?.includes('AGENDA_BLOCK_HAS_BOOKINGS')?
    'Este intervalo já contém uma reserva confirmada. Resolva o atendimento antes de bloquear.':
    'Não foi possível confirmar o bloqueio. Confira sua agenda antes de repetir.';
   return false;
  }
  s.blocks=s.blocks.filter(x=>x.id!==row.id);
  s.blocks.push({id:row.id,staff_id:row.staff_id,starts_at:row.starts_at,ends_at:row.ends_at});
  s.blocks.sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
  s.notice='Intervalo indisponível cadastrado.';
  try{await agendaRefreshOwner();}catch(_){}
  if(current()&&agendaSlug()===slug&&s.serviceId&&day===s.day)await agendaLoadSlots();
 }catch(_){
  if(current()&&!verified)s.error='Não foi possível confirmar o bloqueio. Confira sua agenda antes de repetir.';
 }finally{s.busy=false;if(agendaRoute())render();}
 return false;
}
async function agendaRemoveBlock(id){
 const s=agendaRuntime;
 if(s.busy||!s.page||!s.user||!s.client||!agendaUuid.test(id)||!s.blocks.some(x=>x.id===id))return;
 const client=s.client,userId=s.user.id,page=s.page.id,epoch=s.epoch,slug=agendaSlug();
 const current=()=>s.client===client&&s.user?.id===userId&&s.page?.id===page&&s.epoch===epoch;
 s.busy=true;s.error='';s.notice='';render();
 let verified=false;
 try{
  try{await client.rpc('agenda_remove_staff_block',{p_id:id});}catch(_){}
  if(!current())return;
  const check=await client.from('agenda_staff_blocks').select('id')
   .eq('id',id).eq('page_id',page).eq('owner_id',userId).maybeSingle();
  if(!current())return;
  verified=!check.error&&check.data===null;
  if(!verified){s.error='Não foi possível confirmar a remoção do bloqueio. Confira sua agenda.';return;}
  s.blocks=s.blocks.filter(x=>x.id!==id);
  s.notice='Bloqueio removido. Outros bloqueios e reservas permanecem válidos.';
  try{await agendaRefreshOwner();}catch(_){}
  if(current()&&agendaSlug()===slug&&s.serviceId)await agendaLoadSlots();
 }catch(_){
  if(current()&&!verified)s.error='Não foi possível confirmar a remoção do bloqueio. Confira sua agenda.';
 }finally{s.busy=false;if(agendaRoute())render();}
}
async function agendaJoinWaitlist(ev){
 ev.preventDefault();const s=agendaRuntime;
 if(s.busy||!s.user||!s.client||!s.publicProfile||!s.serviceId||s.rescheduleId||
  s.slotBusy||s.slotError||s.dayClosed||s.slots.length)return false;
 const f=new FormData(ev.target),name=String(f.get('name')||'').trim(),phone=String(f.get('phone')||'').trim();
 if(f.get('consent')!=='on'||name.length<2||name.length>90||
   phone.length>25||!agendaVisitPhone(phone)){
  s.error='Confira seu nome, WhatsApp com DDD e autorização de contato.';render();return false;
 }
 const service=s.serviceId,staff=s.staffId||null,day=s.day,page=s.publicProfile.id;
 const client=s.client,userId=s.user.id,epoch=s.epoch;
 const current=()=>s.client===client&&s.user?.id===userId&&s.epoch===epoch&&
  s.publicProfile?.id===page&&s.serviceId===service&&(s.staffId||null)===staff&&s.day===day;
 s.busy=true;s.error='';s.notice='';render();
 let confirmed=false;
 try{
  let reason='';
  try{
   const result=await client.rpc('agenda_join_waitlist',{
    p_service_id:service,p_staff_id:staff,p_day:day,p_name:name,p_phone:phone,p_consent:true
   });
   reason=result?.error?.message||'';
  }catch(e){reason=e?.message||'';}
  if(!current())return false;
  let q=client.from('agenda_waitlist').select('id,page_id,service_id,staff_id,day,customer_id,status,created_at')
   .eq('customer_id',userId).eq('service_id',service).eq('day',day).eq('status','waiting');
  q=staff?q.eq('staff_id',staff):q.is('staff_id',null);
  const check=await q.maybeSingle();
  if(!current())return false;
  const row=check.data;
  confirmed=!check.error&&agendaUuid.test(String(row?.id||''))&&row.status==='waiting'&&
   row.customer_id===userId&&row.page_id===page&&row.service_id===service&&
   (row.staff_id||null)===staff&&row.day===day;
  if(!confirmed){
   const code=!check.error&&!row?String(reason):'';
   s.error=code.includes('AGENDA_WAITLIST_LIMIT')?'Você já tem cinco pedidos em espera. Consulte suas listas antes de entrar em outra.':
    code.includes('AGENDA_WAITLIST_FULL')?'A lista desta data está cheia. Procure outro dia.':
    'Não foi possível confirmar sua entrada na fila. Consulte suas listas antes de repetir.';
   return false;
  }
  const remember=()=>{
   if(!s.myWaiting.some(x=>x.id===row.id))s.myWaiting.push({
    id:row.id,page_id:page,service_id:service,staff_id:staff,day,created_at:row.created_at
   });
  };
  remember();
  s.notice='Pedido de contato registrado. O profissional poderá chamar pelo WhatsApp se surgir vaga.';
  try{await agendaRefreshOwner();}catch(_){}
 }catch(_){
  if(current()&&!confirmed)s.error='Não foi possível confirmar sua entrada na fila. Consulte suas listas antes de repetir.';
 }finally{
  s.busy=false;if(agendaRoute())render();
 }
 return false;
}
async function agendaCloseWaitlist(id,contacted){
 const s=agendaRuntime;
 if(s.busy||!s.user||!s.client||!agendaUuid.test(id)||typeof contacted!=='boolean'||
  !(s.waiting.some(x=>x.id===id)||(!contacted&&s.myWaiting.some(x=>x.id===id))))return;
 const ownerRow=s.waiting.find(x=>x.id===id);
 const entry=ownerRow||s.myWaiting.find(x=>x.id===id);
 const queue=ownerRow?agendaQueueState():null;
 if(queue&&(queue.busy||queue.error||ownerRow.owner_id!==s.user.id||ownerRow.page_id!==s.page?.id))return;
 const info=ownerRow?null:agendaWaitingDetails(entry);
 const question=contacted?'Confirmar que você já entrou em contato e encerrar este pedido?':
  ownerRow?'Remover este pedido da lista de espera?':'Sair desta lista de espera?';
 const description=ownerRow?[entry.customer_name,agendaQueueInfo(entry)]:
  [agendaWaitingTitle(entry,info),info.service,info.staff,info.city];
 const details=[...description,agendaDateOnly(entry.day),entry.created_at&&'Pedido de '+agendaDateTime(entry.created_at)].filter(Boolean);
 if(!confirm([question,...details.map(t=>String(t).replace(/\s+/g,' ').trim()),
  'A participação será encerrada. Nenhuma mensagem será enviada e nenhuma reserva será alterada.'].join('\n')))return;
 if(queue){queue.open=true;queue.pick=null;queue.notice='';}
 const client=s.client,userId=s.user.id,epoch=s.epoch;
 const current=()=>s.client===client&&s.user?.id===userId&&s.epoch===epoch;
 s.busy=true;s.error='';s.notice='';render();
 try{
  try{await client.rpc('agenda_close_waitlist',{p_wait_id:id,p_contacted:contacted});}catch(_){}
  if(!current())return;
  const result=await client.from('agenda_waitlist').select('id,status,customer_id,owner_id,closed_at')
   .eq('id',id).maybeSingle();
  if(!current())return;
  const row=result.data,expected=contacted?'contacted':'withdrawn';
  const authorized=ownerRow?row?.owner_id===userId:row?.customer_id===userId;
  if(result.error||row?.id!==id||!authorized||
   !['contacted','withdrawn'].includes(row.status)||!Number.isFinite(Date.parse(row.closed_at))){
   s.error='Não foi possível confirmar a alteração da lista. Confira antes de tentar novamente.';return;
  }
  s.waiting=s.waiting.filter(x=>x.id!==id);
  s.myWaiting=s.myWaiting.filter(x=>x.id!==id);
  if(queue&&queue.total>0)queue.total--;
  s.notice=row.status===expected?(contacted?'Contato registrado na lista.':'Participação retirada da lista.'):
   (row.status==='contacted'?'Esta participação já foi encerrada com contato registrado.':
    'Esta participação já foi retirada da lista.');
  if(queue)await agendaReadQueue(agendaVisitScope());
  else if(!ownerRow){
   try{await agendaReadCustomerWaitlist();}catch(_){if(current())s.waitlistVerified=false;}
   if(current())s.myWaiting=s.myWaiting.filter(x=>x.id!==id);
  }
 }catch(_){
  if(current())s.error='Não foi possível confirmar a alteração da lista. Confira antes de tentar novamente.';
 }finally{
  if(!current())return;
  s.busy=false;
  if(!ownerRow&&s.error)s.waitlistVerified=false;
  if(queue&&queue===agendaQueueState()){
   if(s.error)queue.error=s.error;
   if(s.notice)queue.notice=s.notice;
   s.notice='';s.error='';
  }
  if(agendaRoute()){
   render();
   if(!ownerRow)agendaCustomerWaitFeedback();
   if(queue&&typeof document!=='undefined'){
    const note=document.querySelector('#agenda-queue .agenda-note,#agenda-queue .agenda-error');
    if(note){note.focus({preventScroll:true});note.scrollIntoView({block:'nearest'});}
   }
  }
 }
}
async function agendaMarkAttendance(id,result){
 const s=agendaRuntime;
 const booking=s.bookings.find(b=>b.id===id);
 const ends=Date.parse(booking?.ends_at);
 if(s.busy||!s.user||!s.client||!s.page||!agendaUuid.test(id)||!booking||
  booking.page_id!==s.page.id||booking.status!=='confirmed'||!Number.isFinite(ends)||ends>Date.now()||
  !['completed','no_show'].includes(result))return;
 if(!confirm(agendaVisitPrompt(booking,result==='no_show'?
  'Registrar ausência? Esta ação não pode ser desfeita pela agenda.':
  'Marcar como concluído? Esta ação não pode ser desfeita pela agenda.')))return;
 const client=s.client,userId=s.user.id,epoch=s.epoch,page=s.page.id;
 const current=()=>s.client===client&&s.user?.id===userId&&s.epoch===epoch&&s.page?.id===page;
 s.busy=true;s.error='';s.notice='';render();
 let verified=false;
 try{
  if(agendaVisitScope()){
   const valid=await agendaVisitStillCurrent(client,userId,booking);
   if(!current())return;
   if(!valid){s.error='O atendimento mudou ou não pôde ser conferido. Atualize a lista antes de registrar o resultado.';return;}
  }
  // The RPC may commit even if its response is lost.
  try{await client.rpc('agenda_mark_attendance',{p_appointment_id:id,p_result:result});}catch(_){}
  if(!current())return;
  const check=await client.from('agenda_appointments')
   .select('id,status,owner_id,page_id,ends_at').eq('id',id).maybeSingle();
  if(!current())return;
  const row=check.data;
  verified=!check.error&&row?.id===id&&row.owner_id===userId&&row.page_id===page&&
   Date.parse(row.ends_at)===ends&&['completed','no_show','cancelled'].includes(row.status);
  if(!verified){s.error='Não foi possível confirmar a conclusão. Confira o histórico antes de repetir.';return;}
  const apply=()=>{
   s.bookings=s.bookings.flatMap(b=>{
    if(b.id!==id||b.page_id!==page||Date.parse(b.ends_at)!==ends||b.status!=='confirmed')return [b];
    return row.status==='cancelled'?[]:[{...b,status:row.status}];
   });
  };
  apply();
  s.notice=row.status===result?(result==='completed'?'Atendimento concluído registrado.':'Ausência registrada.'):
   row.status==='completed'?'Este atendimento já está registrado como concluído.':
   row.status==='no_show'?'Este atendimento já está registrado como ausência.':
   'Este horário já foi cancelado.';
  try{await agendaRefreshOwner();}catch(_){}
  if(current())apply();
 }catch(_){
  if(current()&&!verified)s.error='Não foi possível confirmar a conclusão. Confira o histórico antes de repetir.';
 }finally{s.busy=false;if(agendaRoute())render();}
}
async function agendaSaveHours(ev){
 ev.preventDefault();const s=agendaRuntime;if(s.busy||!s.page||!s.user||!s.client)return false;
 const form=ev.target,edit=form.dataset?.edit,f=new FormData(form),hours=[];
 for(let i=0;i<7;i++){
  if(f.get('open_'+i)!=='on')continue;
  const mins=value=>{
   const match=/^(\d{2}):(\d{2})$/.exec(String(value||''));
   if(!match||Number(match[2])>=60||Number(match[1])>24||
    (Number(match[1])===24&&Number(match[2])!==0))return NaN;
   return Number(match[1])*60+Number(match[2]);
  };
  const opens=mins(f.get('start_'+i)),closes=mins(f.get('end_'+i));
  if(!Number.isInteger(opens)||!Number.isInteger(closes)||opens>=closes||opens%30||closes%30||
    opens<0||opens>1380||closes>1440){
   if(edit){
    agendaEditorMessage(form,'O atendimento de '+agendaDays[i].toLowerCase()+' precisa terminar depois do início.','end_'+i);return false;
   }
   s.error='Confira o início e o fim do expediente.';render();return false;
  }
  hours.push({weekday:i,opens_min:opens,closes_min:closes});
 }
 if(edit&&!hours.length){
  if(!s.hours.length){
   agendaEditorMessage(form,'Marque pelo menos um dia de atendimento.','open_0');return false;
  }
  if(!confirm('Retirar todos os dias de atendimento? Nenhum novo horário ficará disponível. As reservas existentes serão mantidas.'))return false;
 }
 if(edit)form.inert=true;
 let verified=false;
 const client=s.client,userId=s.user.id,page=s.page.id,epoch=s.epoch;
 const current=()=>s.client===client&&s.user?.id===userId&&s.page?.id===page&&s.epoch===epoch;
 s.busy=true;s.error='';s.notice='';
 try{
  // A lost write response is not evidence of failure. Read the whole week.
  try{await client.rpc('agenda_replace_hours',{p_page_id:page,p_hours:hours});}catch(_){}
  if(!current())return false;
  const check=await client.from('agenda_hours')
   .select('page_id,owner_id,weekday,opens_min,closes_min')
   .eq('page_id',page).eq('owner_id',userId).order('weekday');
  if(!current())return false;
  const rows=check.data;
  const exact=!check.error&&Array.isArray(rows)&&rows.length===hours.length&&
   rows.every((row,i)=>row.page_id===page&&row.owner_id===userId&&
    row.weekday===hours[i].weekday&&row.opens_min===hours[i].opens_min&&row.closes_min===hours[i].closes_min);
  if(!exact){s.error='Não foi possível confirmar os horários. Confira o expediente antes de tentar novamente.';return false;}
  verified=true;
  if(edit)agendaOwnerEdits()?.delete(edit);
  s.hours=rows;s.notice='Horários atualizados.';
  if(edit&&rows.length&&s.services.some(v=>v.active)&&!agendaScheduleFits(s.services,rows)){
   const shortest=Math.min(...s.services.filter(v=>v.active).map(v=>v.duration_min));
   s.notice='Horários salvos. O serviço mais curto dura '+shortest+' min. Amplie pelo menos um período para receber reservas.';
  }
  try{await agendaRefreshOwner();}catch(_){}
 }catch(_){
  if(current())s.error='Não foi possível confirmar os horários. Confira o expediente antes de tentar novamente.';
 }finally{
  if(edit)form.inert=false;
  if(current()){s.busy=false;if(agendaRoute()){render();agendaEditorResult(edit,verified);}}
 }
 return false;
}
async function agendaAddClosedDay(ev){
 ev.preventDefault();
 const day=String(new FormData(ev.target).get('day')||'');
 await agendaSetClosedDay(day,true);return false;
}
async function agendaSetClosedDay(day,closed){
 const s=agendaRuntime;
 if(s.busy||!s.page||!s.user||!s.client||typeof closed!=='boolean'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||
  day<agendaToday()||day>agendaToday(180))return;
 const date=new Date(day+'T12:00:00Z');
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==day)return;
 const client=s.client,userId=s.user.id,page=s.page.id,epoch=s.epoch,slug=agendaSlug();
 const current=()=>s.client===client&&s.user?.id===userId&&s.page?.id===page&&s.epoch===epoch;
 s.busy=true;s.error='';s.notice='';render();
 let failure=null,verified=false;
 try{
  try{
   const result=await client.rpc('agenda_set_closed_day',{p_day:day,p_closed:closed});
   if(result.error)throw result.error;
  }catch(e){failure=e;}
  if(!current())return;
  const check=await client.from('agenda_closed_days').select('page_id,owner_id,day')
   .eq('page_id',page).eq('owner_id',userId).eq('day',day).maybeSingle();
  if(!current())return;
  const row=check.data;
  verified=!check.error&&(closed?row?.page_id===page&&row.owner_id===userId&&row.day===day:row===null);
  if(!verified){
   s.error=failure?.message?.includes('AGENDA_DAY_HAS_BOOKINGS')?
    'Este dia já tem reservas confirmadas. Resolva esses atendimentos antes de bloquear.':
    'Não foi possível confirmar a folga. Confira sua agenda antes de repetir.';
   return;
  }
  s.closedDays=s.closedDays.filter(x=>x.day!==day);
  if(closed)s.closedDays.push({day});
  s.closedDays.sort((a,b)=>a.day.localeCompare(b.day));
  s.notice=closed?'Dia bloqueado para novos agendamentos.':'Dia liberado para agendamentos.';
  try{await agendaRefreshOwner();}catch(_){}
  if(current()&&agendaSlug()===slug&&s.serviceId&&s.day===day)await agendaLoadSlots();
 }catch(_){
  if(current()&&!verified)s.error='Não foi possível confirmar a folga. Confira sua agenda antes de repetir.';
 }finally{s.busy=false;if(agendaRoute())render();}
}
async function agendaBook(ev){
 ev.preventDefault();const s=agendaRuntime;
 if(s.busy||s.rescheduleId||!s.user||!s.client||!s.selectedStart||!agendaUuid.test(s.serviceId))return false;
 if(s.slotBusy||s.slotError||!s.slots.some(x=>x.starts_at===s.selectedStart))return false;
 const profile=s.publicProfile,page=profile?.id;
 const selectedService=profile?.services?.find(x=>x.id===s.serviceId);
 if(!agendaUuid.test(page||'')||!selectedService||profile.slug!==agendaSlug())return false;
 const f=new FormData(ev.target),name=String(f.get('name')||'').trim(),phone=String(f.get('phone')||'').trim();
 if(name.length<2||name.length>90){s.error='Informe seu nome.';render();return false;}
 if(!/^\+?[0-9 ()-]{8,25}$/.test(phone)||phone.replace(/\D/g,'').length<8||phone.replace(/\D/g,'').length>15){s.error='Informe um WhatsApp válido para confirmar o horário.';render();return false;}
 if(!s.requestKey)s.requestKey=crypto.randomUUID();
 if((profile.staff||[]).length&&(!agendaUuid.test(s.staffId)||!profile.staff.some(x=>x.id===s.staffId)))return false;
 if(!(profile.staff||[]).length&&s.staffId)return false;
 const instant=s.selectedStart,service=s.serviceId,staff=s.staffId||null;
 const client=s.client,userId=s.user.id,epoch=s.epoch,slug=agendaSlug();
 const request=agendaKeepAttempt(userId,{page,service,staff,instant},s.requestKey);
 s.requestKey=request;
 const current=()=>s.client===client&&s.epoch===epoch&&s.user?.id===userId;
 const sameChoice=()=>current()&&agendaSlug()===slug&&s.publicProfile?.id===page&&s.serviceId===service&&
  (s.staffId||null)===staff&&s.requestKey===request&&s.selectedStart===instant;
 const matches=row=>agendaUuid.test(String(row?.id||''))&&row.status==='confirmed'&&
  row.request_id===request&&row.customer_id===userId&&row.page_id===page&&row.service_id===service&&
  (row.staff_id||null)===staff&&Date.parse(row.starts_at)===Date.parse(instant)&&
  Date.parse(row.ends_at)>Date.parse(instant)&&Number.isSafeInteger(row.reschedule_count)&&row.reschedule_count>=0;
 s.busy=true;s.error='';s.notice='';
 let failure=null,confirmed=false;
 try{
  const {data,error}=await client.rpc('agenda_book_staff_slot',{
   p_service_id:service,p_starts_at:instant,p_name:name,p_phone:phone,
   p_request_id:request,p_staff_id:staff
  });
  if(error)throw error;
  if(!agendaUuid.test(data?.id)||data.status!=='confirmed')throw Error('booking readback failed');
 }catch(e){failure=e;}
 try{
  if(!current())return false;
  // Both successful and ambiguous writes require the same exact, customer-bound
  // persisted evidence. A mismatched idempotency key cannot certify a new slot.
  const readback=await client.from('agenda_appointments')
   .select('id,status,starts_at,ends_at,request_id,customer_id,service_id,staff_id,page_id,reschedule_count')
   .eq('request_id',request).eq('customer_id',userId).eq('page_id',page).maybeSingle();
  if(!current())return false;
  confirmed=!readback.error&&matches(readback.data);
  if(!sameChoice())return false;
  if(confirmed){
   s.notice='Horário confirmado para '+agendaDateTime(instant)+'. Você pode acompanhar ou cancelar pela sua conta.';
   const row=readback.data;
   // Match the customer booking-list shape using verified row and public labels.
   // Do not wait for a potentially unavailable list request to show the reservation.
   const receipt={id:row.id,status:row.status,page_id:page,service_id:service,staff_id:staff,
    starts_at:row.starts_at,ends_at:row.ends_at,reschedule_count:row.reschedule_count,
    customer_id:userId,page_title:profile.title,service_title:selectedService.title,slug,
    staff_title:profile.staff?.find(x=>x.id===staff)?.name||null};
   if(!s.mine.some(x=>x.id===row.id))s.mine=[receipt,...s.mine].sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
   agendaForgetAttempt(userId,request);
   s.selectedStart='';s.requestKey='';agendaClearPendingChoice();
   // A refresh failure cannot invalidate a booking already proven persisted.
   try{await agendaRefreshOwner();}catch(_){}
   if(current()&&agendaSlug()===slug&&s.serviceId===service&&(s.staffId||null)===staff)
    await agendaLoadSlots();
  }else{
   const taken=failure?.message?.includes('AGENDA_SLOT_ALREADY_TAKEN')&&!readback.error&&!readback.data;
   if(taken)agendaForgetAttempt(userId,request);
   s.error=taken?'Este horário acabou de ser escolhido. Atualize os horários.':
    'Não foi possível confirmar. Confira sua conta antes de repetir.';
  }
 }catch(_){
  if(!confirmed&&sameChoice())s.error='O resultado não pôde ser confirmado. Confira suas reservas antes de tentar novamente.';
 }finally{
  s.busy=false;if(agendaRoute())render();
 }
 return false;
}
// The return target lives only in this tab. Never include a reservation ID in a URL.
function agendaReturnToReservation(message){
 const s=agendaRuntime,r=s.moveReturn;
 if(!r||!s.user||r.user!==s.user.id||agendaSlug()!==r.target)return false;
 r.message=message;
 if(r.pushed&&globalThis.history?.state?.agendaMoving){
  history.back();return true;
 }
 r.returning=true;
 return false;
}
function agendaRestoreCustomerBooking(){
 const s=agendaRuntime,r=s.moveReturn;
 if(!r||s.profileLoading||s.slug!==agendaSlug()||s.busy||typeof document==='undefined')return;
 if(!s.user||r.user!==s.user.id){s.moveReturn=null;return;}
 if(!r.returning&&(!r.pushed||agendaSlug()!==r.source))return;
 if(s.rescheduleId||agendaSlug()!==r.source)return;
 const panel=document.getElementById('agenda-my-bookings');
 if(!panel)return;
 const target=panel.querySelector('[data-reservation="'+r.id+'"]')||panel.querySelector('button');
 if(!target)return;
 s.moveReturn=null;
 const group=panel.closest('details');if(group)group.open=true;
 if(r.message){
  const note=document.createElement('p');note.className='agenda-note';note.setAttribute('role','status');
  note.textContent=r.message;
  if(target.matches('article'))target.prepend(note);else panel.querySelector('.agenda-reservation-tools')?.after(note);
 }
 // The list is already rendered. Focus it even if animation frames are suspended.
 target.focus({preventScroll:true});target.scrollIntoView({block:'center'});
 // Back navigation may restore the old scroll offset after popstate.
 requestAnimationFrame(()=>{
  if(document.activeElement!==target||!target.isConnected)return;
  const box=target.getBoundingClientRect();
  if(box.bottom<0||box.top>innerHeight)target.scrollIntoView({block:'center'});
 });
}
function agendaBeginReschedule(id){
 const s=agendaRuntime;
 const b=[...s.mine,...s.bookings].find(x=>x.id===id&&x.status==='confirmed');
 if(!b||s.busy||!agendaUuid.test(b.id))return;
 if(!agendaCanMoveTime(b.starts_at)){s.error='A remarcação exige mais de uma hora de antecedência.';render();return;}
 const customer=s.mine.includes(b);
 if(customer&&(!s.user||s.reservationsStale||b.reschedule_count>=2))return;
 if(b.reschedule_count>=20)return;
 const slug=b.slug||((s.page?.id===b.page_id)?s.page.slug:'');
 if(!agendaSlugPattern.test(slug))return;
 s.rescheduleId=id;s.error='';s.notice='Escolha o novo horário abaixo.';
 if(/^\/agenda(?:\/|$)/.test(location.pathname)){
  const next=new URL(agendaShareLink(slug));
  const source=agendaSlug(),pushed=source!==slug;
  s.moveReturn=customer?{user:s.user.id,id,source,target:slug,pushed}:null;
  if(pushed){
   if(customer)history.pushState({agendaMoving:true},'',next.pathname);
   else history.pushState(null,'',next.pathname);
  }
  agendaRefreshPublic().then(()=>{
   render();
   if(agendaSlug()!==slug||typeof document==='undefined'||s.busy||
      !(s.moveReturn?.id===id&&s.moveReturn.user===s.user?.id||s.rescheduleId===id&&agendaVisitScope()?.returning))return;
   const form=document.querySelector('.agenda-slot-picker,.agenda-move-unavailable')||document.querySelector('.agenda-back-results');
   if(form){form.tabIndex=-1;form.focus({preventScroll:true});form.scrollIntoView({block:'start'});}
  }).catch(()=>{
   s.error='Não foi possível abrir os horários.';render();
  });
 }else{
  const next='#agenda?profissional='+encodeURIComponent(slug);
  if(location.hash===next)agendaRefreshPublic().then(()=>render()).catch(()=>{
   s.error='Não foi possível abrir os horários.';render();
  });
  else location.hash=next;
 }
}
function agendaCancelReschedule(){
 const s=agendaRuntime;if(s.busy)return;
 s.rescheduleId='';s.selectedStart='';s.error='';s.moveUnavailable=false;
 const msg='Remarcação interrompida. Sua reserva original está mantida.';
 s.notice=s.moveReturn?'':msg;
 if(agendaReturnToReservation(msg))return;
 if(s.serviceId)agendaLoadSlots();else render();
}
async function agendaConfirmReschedule(){
 const s=agendaRuntime;
 if(!s.user||!s.client||s.busy||s.slotBusy||s.slotError||!agendaUuid.test(s.rescheduleId)||!s.selectedStart)return;
 const booking=[...s.mine,...s.bookings].find(x=>x.id===s.rescheduleId&&x.status==='confirmed');
 if(!booking||booking.page_id!==s.publicProfile?.id||
  booking.service_id!==s.serviceId||(booking.staff_id||'')!==s.staffId)return;
 const target=s.selectedStart;
 if(!s.slots.some(x=>x.starts_at===target))return;
 if(!agendaCanMoveTime(booking.starts_at)||!agendaCanMoveTime(target)){
  s.selectedStart='';s.notice='';s.error='Tanto o horário atual quanto o novo precisam começar daqui a mais de uma hora. Sua reserva foi mantida.';
  render();return;
 }
 const client=s.client,userId=s.user.id,epoch=s.epoch,slug=agendaSlug();
 const customer=s.mine.includes(booking);
 if(customer&&(s.reservationsStale||booking.reschedule_count>=2))return;
 const id=booking.id,page=booking.page_id,service=booking.service_id,staff=booking.staff_id||null,original=booking.starts_at;
 const current=()=>s.client===client&&s.user?.id===userId&&s.epoch===epoch;
 const sameChoice=()=>current()&&agendaSlug()===slug&&s.rescheduleId===id&&
  s.serviceId===service&&(s.staffId||null)===staff&&s.selectedStart===target;
 const matches=row=>row?.id===id&&row.status==='confirmed'&&
  (customer?row.customer_id===userId:row.owner_id===userId)&&row.page_id===page&&
  row.service_id===service&&(row.staff_id||null)===staff&&
  Date.parse(row.starts_at)===Date.parse(target)&&Date.parse(row.ends_at)>Date.parse(target)&&
  Number.isSafeInteger(row.reschedule_count)&&row.reschedule_count>0;
 s.busy=true;s.error='';s.notice='';render();
 let failure=null,confirmed=false;
 try{
  try{
   const result=await client.rpc('agenda_reschedule_booking',{
    p_appointment_id:id,p_expected_starts_at:original,p_new_starts_at:target
   });
   if(result.error)throw result.error;
  }catch(e){failure=e;}
  if(!current())return;
  const result=await client.from('agenda_appointments')
   .select('id,status,customer_id,owner_id,page_id,service_id,staff_id,starts_at,ends_at,reschedule_count')
   .eq('id',id).maybeSingle();
  if(!current())return;
  confirmed=!result.error&&matches(result.data);
  if(!sameChoice())return;
  if(!confirmed){
   s.error=failure?.message?.includes('AGENDA_SLOT_ALREADY_TAKEN')&&!result.error&&
    result.data?.id===id&&result.data.status==='confirmed'&&Date.parse(result.data.starts_at)===Date.parse(original)
    ?'Este horário foi reservado por outra pessoa. Escolha outro.':
    'A remarcação não foi confirmada. Confira sua reserva antes de tentar novamente.';
   return;
  }
  const row=result.data;
  // Preserve calendar metadata even if a later list refresh fails. Do not
  // overwrite a newer reschedule, cancellation or different booking.
  const update=list=>list.map(x=>x.id===id&&x.status==='confirmed'&&
    x.page_id===page&&x.service_id===service&&(x.staff_id||null)===staff&&
    Date.parse(x.starts_at)===Date.parse(original)&&
    Number(x.reschedule_count||0)<row.reschedule_count
    ?{...x,starts_at:row.starts_at,ends_at:row.ends_at,reschedule_count:row.reschedule_count}:x);
  s.mine=update(s.mine);s.bookings=update(s.bookings);
  s.rescheduleId='';s.selectedStart='';s.requestKey='';
  s.notice='Horário remarcado para '+agendaDateTime(target)+'. Atualize seu calendário com a nova reserva.';
  try{await agendaRefreshOwner();}catch(_){}
  if(!current())return;
  s.mine=update(s.mine);s.bookings=update(s.bookings);
  if(agendaSlug()===slug&&s.serviceId===service&&(s.staffId||null)===staff&&!s.moveReturn?.pushed)await agendaLoadSlots();
 }catch(_){
  if(!confirmed&&sameChoice())s.error='A remarcação não foi confirmada. Confira sua reserva antes de tentar novamente.';
 }finally{
  if(current()){
   s.busy=false;
   if(confirmed&&s.notice&&s.moveReturn?.id===id&&agendaSlug()===slug){
    const msg=s.notice;s.notice='';
    if(agendaReturnToReservation(msg))return;
   }
   if(agendaRoute()){
    render();
    if(s.error&&s.rescheduleId===id&&typeof document!=='undefined'){
     const note=document.querySelector('.section.agenda > .agenda-error');
     const picker=document.querySelector('.agenda-slot-picker');
     if(note&&picker){
      (picker.querySelector('.agenda-book-form')||picker).prepend(note);
      note.tabIndex=-1;note.focus({preventScroll:true});note.scrollIntoView({block:'nearest'});
     }
    }
   }
  }
 }
}
async function agendaCancel(id){
 const s=agendaRuntime;
 const booking=[...s.mine,...s.bookings].find(x=>x.id===id&&x.status==='confirmed');
 if(s.busy||!s.user||!s.client||!booking||!agendaUuid.test(id))return;
 const customer=s.mine.includes(booking);
 if((customer&&s.reservationsStale)||!Number.isFinite(Date.parse(booking.starts_at))||
   !(Date.parse(booking.ends_at)>Date.parse(booking.starts_at))||!Number.isSafeInteger(booking.reschedule_count)||
   booking.reschedule_count<0||!confirm(agendaVisitPrompt(booking,'Cancelar este horário?')))return;
 const client=s.client,userId=s.user.id,epoch=s.epoch,slug=agendaSlug();
 const current=()=>s.client===client&&s.user?.id===userId&&s.epoch===epoch;
 s.busy=true;s.error='';s.notice='';render();
 let confirmed=false;
 try{
  if(agendaVisitScope()&&booking.owner_id===userId){
   const valid=await agendaVisitStillCurrent(client,userId,booking);
   if(!current())return;
   if(!valid||Date.parse(booking.ends_at)<=Date.now()){
    s.error='O horário mudou ou não pôde ser conferido. Atualize a lista antes de cancelar.';return;
   }
  }
  // Check the displayed time and revision under a row lock. Never retry
  // through the legacy ID-only RPC, including after an ambiguous response.
  let failure;
  try{
   const reply=await client.rpc('agenda_cancel_matching_booking',{
    p_appointment_id:id,p_expected_starts_at:booking.starts_at,
    p_expected_ends_at:booking.ends_at,p_expected_reschedule_count:booking.reschedule_count
   });
   failure=reply?.error;
  }catch(e){failure=e;}
  if(!current())return;
  const result=await client.from('agenda_appointments')
   .select('id,status,customer_id,owner_id,starts_at,ends_at,reschedule_count').eq('id',id).maybeSingle();
  if(!current())return;
  const row=result.data;
  const allowed=!result.error&&row?.id===id&&(customer?row.customer_id===userId:row.owner_id===userId);
  const sameSlot=allowed&&Date.parse(row.starts_at)===Date.parse(booking.starts_at)&&
   Date.parse(row.ends_at)===Date.parse(booking.ends_at)&&row.reschedule_count===booking.reschedule_count;
  confirmed=sameSlot&&row.status==='cancelled';
  if(!confirmed){
   const changed=failure?.message?.includes('AGENDA_BOOKING_CHANGED')||(allowed&&!sameSlot&&row.status==='confirmed'&&
    Number.isFinite(Date.parse(row.starts_at))&&Date.parse(row.ends_at)>Date.parse(row.starts_at)&&
    Number.isSafeInteger(row.reschedule_count));
   s.error=changed?'O horário mudou em outro acesso. Atualize a lista e confira a reserva antes de cancelar.':
    'Não foi possível confirmar o cancelamento. Confira sua agenda antes de tentar novamente.';
   return;
  }
  const removeConfirmed=()=>{
   s.mine=s.mine.filter(x=>x.id!==id);s.bookings=s.bookings.filter(x=>x.id!==id);
   if(s.rescheduleId===id)s.rescheduleId='';
  };
  removeConfirmed();
  s.notice='Horário cancelado.';
  // A list refresh failure cannot undo an independently verified cancellation.
  try{await agendaRefreshOwner();}catch(_){}
  if(!current())return;
  removeConfirmed();
  if(agendaSlug()===slug&&s.serviceId)await agendaLoadSlots();
 }catch(_){
  if(current()&&!confirmed)s.error='Não foi possível confirmar o cancelamento. Confira sua agenda antes de tentar novamente.';
 }finally{
  if(current()){
   s.busy=false;
   if(customer&&!confirmed)s.reservationsStale=true;
   if(agendaRoute()){
    render();
    if(customer&&agendaSlug()===slug)agendaReservationFeedback();
   }
  }
 }
}
function agendaQrSvg(slug){
 if(typeof globalThis.qrcode!=='function'||!agendaSlugPattern.test(String(slug||'')))return '';
 try{
  const qr=globalThis.qrcode(0,'M');
  qr.addData(agendaShareLink(slug));
  qr.make();
  const svg=qr.createSvgTag(4); // Keep the generator's four-module white margin in the downloaded SVG.
  return typeof svg==='string'&&svg.startsWith('<svg')&&svg.length<150000?svg:'';
 }catch(_){return '';}
}
function agendaQrMarkup(slug){
 const svg=agendaQrSvg(slug);
 return svg?'<div class="agenda-qr-image" role="img" aria-label="QR Code da página do profissional">'+svg+'</div>':
  '<p class="tiny muted">Não foi possível criar o QR Code. Copie o link acima.</p>';
}
let agendaQrLoading=null;
function agendaLoadQr(){
 if(typeof globalThis.qrcode==='function')return Promise.resolve(true);
 if(agendaQrLoading)return agendaQrLoading;
 const attempt=new Promise(resolve=>{
  let script,timer,settled=false;
  const finish=ok=>{
   if(settled)return;
   settled=true;clearTimeout(timer);
   if(!ok)script?.remove?.();
   resolve(ok);
  };
  try{
   script=document.createElement('script');
   const version=document.querySelector?.('script[src*="/js/agenda.js"],script[src*="js/agenda.js"]')?.src.match(/[?&]v=([a-zA-Z0-9._-]+)/)?.[1];
   script.src='/js/qr-generator.js'+(version?'?v='+version:'');script.async=true;
   script.onload=()=>finish(typeof globalThis.qrcode==='function');
   script.onerror=()=>finish(false);
   timer=setTimeout(()=>finish(false),15000);
   document.head.appendChild(script);
  }catch(_){finish(false);}
 });
 agendaQrLoading=attempt;
 attempt.then(()=>{if(agendaQrLoading===attempt)agendaQrLoading=null;});
 return attempt;
}
function agendaQrLabel(){
 const s=agendaRuntime;
 return s.qrBusy?'Preparando QR Code…':s.qrOpen?'Ocultar QR Code':'Mostrar QR Code';
}
function agendaQrPanel(){
 const s=agendaRuntime;
 return s.qrOpen&&s.page?.published?'<div class="agenda-qr-card"><p>Escaneie para abrir minha agenda</p>'+agendaQrMarkup(s.page.slug)+
  '<button type="button" class="secondary" onclick="agendaDownloadQr()">Salvar QR Code</button></div>':'';
}
// Sharing must not redraw the page and discard unsaved profile or schedule edits.
function agendaShareFeedback(message,error=false){
 const target=globalThis.document?.getElementById?.('agenda-share-feedback');
 if(target)target.textContent=message;
 else if(error)agendaRuntime.error=message;
 else agendaRuntime.notice=message;
}
function agendaQrSync(){
 const s=agendaRuntime;
 const toggle=globalThis.document?.getElementById?.('agenda-qr-toggle');
 const panel=globalThis.document?.getElementById?.('agenda-share-qr');
 if(!toggle||!panel)return;
 toggle.disabled=s.qrBusy;
 toggle.setAttribute('aria-expanded',String(s.qrOpen));
 toggle.textContent=agendaQrLabel();
 panel.innerHTML=agendaQrPanel();
}
async function agendaToggleQr(){
 const s=agendaRuntime;if(!s.user||!s.page?.slug||!s.page.published||s.qrBusy)return;
 agendaShareFeedback('');
 if(s.qrOpen){s.qrOpen=false;agendaQrSync();return;}
 const user=s.user.id,page=s.page.id,slug=s.page.slug,epoch=s.epoch;
 s.qrBusy=true;agendaQrSync();
 try{
  const loaded=await agendaLoadQr();
  if(s.user?.id!==user||s.page?.id!==page||s.page?.slug!==slug||!s.page?.published||s.epoch!==epoch||!agendaRoute())return;
  if(!loaded||!agendaQrSvg(slug)){
   agendaShareFeedback('Não foi possível preparar o QR Code. Tente novamente ou use o link de compartilhamento.',true);return;
  }
  s.qrOpen=true;
 }finally{s.qrBusy=false;if(agendaRoute())agendaQrSync();}
}
function agendaDownloadQr(){
 const s=agendaRuntime;
 if(!s.page?.published)return;
 const svg=agendaQrSvg(s.page.slug);
 if(!svg){agendaShareFeedback('QR Code indisponível. Copie o link da página.',true);return;}
 const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
 const link=document.createElement('a');
 link.href=url;link.download='tamao-agenda-'+s.page.slug+'.svg';
 document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function agendaSharePublicLink(){
 const s=agendaRuntime;if(!s.page?.slug||!s.page.published)return;
 const url=agendaShareLink(s.page.slug);
 if(typeof navigator.share==='function'){
  try{await navigator.share({title:s.page.title||'Minha Agenda TAMÃO',url});return;}
  catch(e){if(e?.name==='AbortError')return;}
 }
 if(s.page?.published&&agendaShareLink(s.page.slug)===url)await agendaCopyLink();
}
async function agendaCopyLink(){
 const s=agendaRuntime;if(!s.page?.slug||!s.page.published)return;
 const url=agendaShareLink(s.page.slug);
 if(!url)return;
 let message;
 try{await navigator.clipboard.writeText(url);message='Link copiado.';}
 catch{message='Copie o endereço do link exibido acima.';}
 if(s.page?.published&&agendaShareLink(s.page.slug)===url)agendaShareFeedback(message);
}
function agendaRememberPanel(which,open){
 const s=agendaRuntime;
 if(which==='review')s.reviewOpen=!!open;
 if(which==='appearance')s.appearanceOpen=!!open;
 if(which==='hours')s.hoursOpen=!!open;
 if(which==='advanced')s.advancedOpen=!!open;
}
function agendaGoMyPage(){
 if(/^\/agenda(?:\/|$)/.test(location.pathname)){
  history.pushState(null,'','/agenda/');
  agendaRefreshPublic().then(()=>render()).catch(()=>render());
 }else location.hash='#agenda';
}

// Remember an in-page choice on this history entry, never in a shared URL.
// The explicit #criar link remains valid for the return from email.
function agendaOwnerIntent(creating,account=false){
 if(!/^\/agenda\/?$/.test(location.pathname))return;
 try{
  const state={...history.state};
  if(!creating&&!account&&!state.agendaCreating&&!state.agendaAccount&&!['#criar','#minha-agenda'].includes(location.hash))return;
  delete state.agendaCreating;delete state.agendaAccount;
  if(creating)state.agendaCreating=true;
  if(account)state.agendaAccount=true;
  if((!creating&&location.hash==='#criar')||(!account&&location.hash==='#minha-agenda'))
   history.replaceState(state,'',location.pathname+location.search+'#buscar');
  else history.replaceState(state,'');
 }catch{/* Keep the current view usable if the browser restricts history. */}
}
function agendaOpenAccount(){
 const s=agendaRuntime;
 if(s.busy||agendaSlug())return;
 if(s.page){agendaStartOwner();return;}
 if(!s.accountMode||s.ownerMode){
  s.accountMode=true;s.ownerMode=false;s.error='';s.notice='';s.ownerEmail='';s.ownerLinkSent=false;
  agendaOwnerIntent(false,true);
  render();
 }
 const panel=globalThis.document?.querySelector?.('.agenda-fast-entry,.section.agenda');
 panel?.scrollIntoView?.({block:'start'});
}
function agendaStartOwner(){
 const s=agendaRuntime;
 if(s.busy)return;
 if(!s.ownerMode&&!s.page){
  s.ownerMode=true;s.accountMode=false;s.error='';s.notice='';s.ownerEmail='';s.ownerLinkSent=false;
  agendaOwnerIntent(true);
  render();
 }
 const panel=globalThis.document?.querySelector?.('.agenda-fast-entry,.agenda-quick-start,.agenda-owner-overview');
 panel?.scrollIntoView?.({block:'start'});
}
function agendaStopOwner(){
 const s=agendaRuntime;
 if(s.busy)return;
 s.ownerMode=false;s.accountMode=false;s.error='';s.notice='';s.ownerEmail='';s.ownerLinkSent=false;
 agendaOwnerIntent(false);
 render();
}
async function agendaLogout(){
 const s=agendaRuntime;if(!s.client||!s.user||s.busy)return;
 s.busy=true;s.error='';
 try{
  const {error}=await s.client.auth.signOut();
  if(error)throw error;
  agendaOwnerIntent(false);agendaClearSetup();s.ownerEmail='';s.ownerLinkSent=false;s.user=null;s.ownerMode=false;s.accountMode=false;s.advancedOpen=false;s.hoursOpen=false;s.qrOpen=false;s.page=null;s.services=[];s.staff=[];s.depositSettings=[];s.hours=[];s.bookings=[];s.visits=null;s.mine=[];s.reservationsStale=false;s.reservationReadSeq=(s.reservationReadSeq||0)+1;s.moveReturn=null;s.waiting=[];s.myWaiting=[];s.waitlistVerified=false;s.waitlistReadSeq=Number(s.waitlistReadSeq||0)+1;s.waitlistRefreshToken=null;s.blocks=[];s.closedDays=[];s.rescheduleId='';
  s.notice='Você saiu da conta.';
 }catch(_){s.error='Não foi possível sair. Tente novamente.';}
 s.busy=false;render();
}
