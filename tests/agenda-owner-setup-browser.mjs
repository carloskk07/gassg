// Run with Node and Chrome. The Agenda assets are served from the checkout,
// with no Supabase SDK, user sessions or external resources.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs';
import {createServer} from 'node:http';
import os from 'node:os';
import path from 'node:path';
const read=name=>fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
function fakeBackend(){
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const pageId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const owner={id},db={page:null,services:[],hours:[],writes:[],messages:[]};
 window.testDB=db;
 // The private setup starts empty. Add a large mixed schedule only after publication.
 db.records=[];
 db.seed=()=>{
  const now=Date.parse('2027-01-01T01:00:00Z');
  Date.now=()=>now;
  const appointment=(n,name,minutes,status='confirmed')=>({
   id:'20000000-0000-4000-8000-'+String(n).padStart(12,'0'),page_id:pageId,owner_id:id,
   service_id:db.services[0].id,staff_id:null,reschedule_count:0,customer_name:name,customer_phone:'(55) 99999-0000',
   starts_at:new Date(now+minutes*60000).toISOString(),ends_at:new Date(now+(minutes+30)*60000).toISOString(),status
  });
  db.records=[
   ...Array.from({length:120},(_,i)=>appointment(i+1,'Anterior '+i,-60*(122-i),i%2?'completed':'no_show')),
   appointment(121,'Pendente',-60),appointment(122,'Em atendimento',-15),
   appointment(123,'Próxima cliente',30),appointment(124,'Ana Silva',120),
   ...Array.from({length:111},(_,i)=>appointment(125+i,'Visita '+i,180+i*35))
  ];
 };
 db.queue=[];db.queueCalls=[];
 db.seedQueue=()=>{
  db.queue=Array.from({length:123},(_,i)=>({
   id:'31000000-0000-4000-8000-'+String(i).padStart(12,'0'),owner_id:id,page_id:pageId,
   customer_id:'32000000-0000-4000-8000-'+String(i).padStart(12,'0'),
   day:'2027-01-0'+(1+Math.floor(i/50)),customer_name:'Pessoa '+(i+1),customer_phone:'(55) 99999-0000',
   service_id:db.services[0].id,staff_id:null,status:'waiting',
   created_at:new Date(Date.now()-(123-i)*60000).toISOString()
  })).reverse();
 };
 function collection(queue){
  const records=queue?db.queue:db.records;
  const filters=[],orders=[];
  let size=1000,start=0,exact=false;
  const query={
   select(fields,options){
    exact=options?.count==='exact';
    if(queue&&fields.includes('customer_phone')){
     if(exact)db.bulkContact=true;else db.contactReads=(db.contactReads||0)+1;
    }
    return query;
   },
   order(key,{ascending=true}={}){orders.push([key,ascending?1:-1]);return query;},
   eq(k,v){filters.push(x=>x[k]===v);return query;},
   in(k,v){filters.push(x=>v.includes(x[k]));return query;},
   gte(k,v){filters.push(x=>x[k]>=v);return query;},
   gt(k,v){filters.push(x=>x[k]>v);return query;},
   lte(k,v){filters.push(x=>x[k]<=v);return query;},
   range(a,b){start=a;size=b-a+1;return query;},
   async maybeSingle(){return {data:records.find(row=>filters.every(f=>f(row)))||null,error:null};},
   then(done){
    if(queue?db.failQueue:db.failVisits)return done({error:{message:'offline'}});
    const rows=records.filter(row=>filters.every(f=>f(row))).sort((a,b)=>{
     for(const [key,dir] of orders)if(a[key]!==b[key])return a[key]<b[key]?-dir:dir;
     return 0;
    });
    done({data:rows.slice(start,start+size).map(x=>({...x})),count:exact?rows.length:null,error:null});
   }
  };
  return query;
 }

 window.CHAMA_BACKEND={url:location.origin,publishableKey:'offline'};
 window.chamaFetch=()=>{throw Error('unexpected network');};
 window.tamaoNativePagePanel=()=>'';
 const makePage=data=>({id:pageId,owner_id:id,photo_paths:[],updated_at:'2026-12-30T12:00:00Z',...data});
 const client={
  auth:{
   async getUser(){return {data:{user:sessionStorage.getItem('signed')?owner:null}};},
   onAuthStateChange(listener){db.signIn=()=>{sessionStorage.setItem('signed','1');listener('SIGNED_IN',{user:owner});};},
   async signInWithOtp(args){db.messages.push(args);return {error:null};}
  },
  from(name){
   if(name==='agenda_appointments'||name==='agenda_waitlist')return collection(name==='agenda_waitlist');
   const rows=()=>({agenda_services:db.services,agenda_hours:db.hours}[name]||[]);
   const q={select(){return q;},eq(){return q;},in(){return q;},gte(){return q;},order(){return q;},limit(){return q;},
    then(done){done({data:[...rows()],error:null});},
    async maybeSingle(){return {data:name==='agenda_pages'?db.page:null,error:null};},
    update(data){
     if(name!=='agenda_pages')throw Error('unexpected update');
     db.writes.push(['page_update',data]);db.page=makePage(data);return q;
    },
    insert(data){
     if(name==='agenda_services'){
      const row={...data,owner_id:id,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc'};
      db.writes.push([name,data]);db.services.push(row);
      return {select(){return {async single(){return {data:row,error:null}}}}};
     }
     db.writes.push([name,data]);
     if(name!=='agenda_pages'||data.published!==false)throw Error('expected private page only');
     db.page=makePage(data);return {error:null};
    }};
   return q;
  },
  async rpc(name,args){
   if(name==='agenda_search_directory')return {data:[],error:null};
   if(name==='agenda_my_bookings')return db.failMine?{error:{message:'offline'}}:
    {data:db.records.filter(r=>r.customer_id===id&&r.status==='confirmed').map(({customer_id,owner_id,...r})=>({...r})),error:null};
   if(name==='agenda_my_waitlist')return db.failPersonal?{error:{code:'offline'}}:
    {data:db.queue.filter(x=>x.customer_id===id&&x.status==='waiting').map(x=>({...x})),error:null};
   if(name==='agenda_public_page')return {data:db.guestProfile||{...db.page,services:db.services,staff:[]},error:null};
   if(name==='agenda_available_staff_slots'){
    db.queueCalls.push(args);
    if(db.slotFailure)return {error:{message:'offline'}};
    return {data:db.offer?[{label:'10:30',starts_at:args.p_day+'T13:30:00Z'}]:[],error:null};
   }
   if(name==='agenda_day_is_closed')return {data:!!db.dayClosed,error:null};
   db.writes.push([name,args]);
   if(name==='agenda_cancel_matching_booking'){
    const r=db.records.find(x=>x.id===args.p_appointment_id&&x.customer_id===id);
    if(!r||r.starts_at!==args.p_expected_starts_at||r.ends_at!==args.p_expected_ends_at||
     r.reschedule_count!==args.p_expected_reschedule_count)return {error:{message:'AGENDA_BOOKING_CHANGED'}};
    r.status='cancelled';throw Error('response lost');
   }
   if(name==='agenda_close_waitlist'){
    const item=db.queue.find(x=>x.id===args.p_wait_id);
    if(item?.status==='waiting')Object.assign(item,{customer_name:null,customer_phone:null,
     status:args.p_contacted?'contacted':'withdrawn',closed_at:new Date(Date.now()).toISOString()});
    throw Error('response lost');
   }
   if(name==='agenda_replace_hours'){
    if(db.rejectHours)throw Error('disconnected');
    db.hours=args.p_hours.map(t=>({...t,page_id:pageId,owner_id:id}));return {error:null};
   }
   if(name!=='agenda_create_atomic')throw Error('unexpected RPC '+name);
   db.page=makePage({title:args.p_title,city:args.p_city,slug:args.p_slug,published:true});
   const ref={page_id:pageId,owner_id:id};
   db.services=[{...ref,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',title:args.p_service,
    price_cents:args.p_price_cents,duration_min:args.p_duration,active:true}];
   db.hours=[1,2,3,4,5].map(weekday=>({...ref,weekday,opens_min:540,closes_min:1080}));
   return {data:{id:pageId,slug:db.page.slug,created:true,published:true},error:null};
  }
 };
 window.loadSupabaseBrowser=async()=>({createClient:()=>client});
}
async function exercise(){
 const frame=document.querySelector('iframe');
 const node=sel=>frame.contentDocument.querySelector(sel);
 const db=()=>frame.contentWindow.testDB;
 const ok=(test,message)=>{if(!test)throw Error(message);};
 const wait=async sel=>{
  for(let i=0;i<160;i++){
   if(node(sel))return node(sel);
   await new Promise(resolve=>setTimeout(resolve,15));
  }
  throw Error('missing '+sel+' '+frame.contentDocument.body.innerText.slice(0,100));
 };
 const fill=(name,text)=>{
  const el=node('[name="'+name+'"]');el.value=text;
  el.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));
 };
 const widths=[320,360,375,390,412,540,600,768,800,801,960,1024,1280,1536];
 const layouts=new Set();
 const inspect=label=>{
  for(const width of widths){
   frame.width=String(width);
   const doc=frame.contentDocument;
   const root=doc.documentElement;
   ok(root.scrollWidth<=root.clientWidth+1,label+' overflow '+width+' '+root.scrollWidth);
   for(const el of doc.querySelectorAll('.agenda-fast-entry,.agenda-quick-start,.agenda-setup-review,.agenda-setup-sample,.agenda-guide-step,.agenda-review-actions button,.agenda-quick-fields input,.agenda-review-trigger,.agenda-schedule-choice,.agenda-day,.agenda-day select,.agenda-service-row input,.agenda-service-row select,.agenda-service-row button,.agenda-edit-message,.agenda-operational-summary,.agenda-operational-summary .agenda-overview-stats span,.agenda-saved-week,.agenda-review-link,#agenda-visits button,.agenda-visit summary,.agenda-visit a,#agenda-queue button,#agenda-queue input,#agenda-queue select,#agenda-queue summary,#agenda-queue a,#agenda-my-waiting a,#agenda-my-waiting button,.agenda-waiting-card,.agenda-reservation,#agenda-my-bookings a,#agenda-my-bookings button,.agenda-reschedule-hint button')){
    const b=el.getBoundingClientRect();
    if(!b.width||!b.height)continue;
    ok(b.left>=-1&&b.right<=root.clientWidth+1,label+' clipped '+width+' '+el.className);
    if(el.matches('button,.agenda-schedule-choice,#agenda-my-waiting a,#agenda-my-bookings a'))ok(b.height>=43,label+' target '+width);
   }
   ok(frame.contentWindow.innerWidth===width,label+' incorrect viewport '+width);
   layouts.add(label+' '+width);
  }
  frame.width='360';
 };
 const start=async(url='/agenda/?agenda=1&criar=1')=>{
  await new Promise(resolve=>{frame.onload=resolve;frame.src=url;});
 };
 await start('/agenda/');await wait('.agenda-intro button.primary');
 const w=frame.contentWindow,before=w.location.href,historyLength=w.history.length;
 node('.agenda-top-links a[href="/agenda/#minha-agenda"]').click();
 await wait('.agenda-fast-entry input');
 ok(w.location.href===before&&w.history.length===historyLength&&w.history.state?.agendaAccount&&!w.history.state?.agendaCreating,
  'existing account shortcut added history or started creation');
 ok(node('.agenda-fast-entry h1').textContent.includes('Minhas reservas')&&!node('#agenda-quick-form'),'customer access');
 inspect('existing account');
 node('.agenda-entry-form .agenda-text-action').click();await wait('.agenda-intro button.primary');
 ok(!w.history.state?.agendaCreating&&!w.history.state?.agendaAccount&&w.location.href===before,'back to directory');
 node('.agenda-intro button.primary').click();await wait('.agenda-fast-entry input');
 ok(w.location.href===before&&w.history.length===historyLength&&w.history.state?.agendaCreating,'owner intent in this history entry');
 inspect('access');
 fill('email','teste@local');node('.agenda-login').requestSubmit();
 ok(node('.agenda-login input').value==='teste@local'&&node('.agenda-login [role=alert]')&&!db().messages.length,'invalid email');
 fill('email','teste@example.invalid');node('.agenda-login').requestSubmit();
 await wait('.agenda-entry-form .agenda-note');
 ok(db().messages.length===1&&db().messages[0].options.emailRedirectTo.endsWith('/?agenda=1&criar=1'),'entry intent');
 node('.agenda-entry-form .secondary').click();
 ok(node('.agenda-login input').value==='teste@example.invalid','correct email');
 db().signIn();await wait('#agenda-quick-form');inspect('empty form');
 ok(!node('[name=schedule]:checked'),'no implicit schedule');
 fill('business','Barbearia da Praça');fill('city','São Gabriel');fill('service','Corte e barba');fill('price','30000');
 node('.agenda-review-trigger').click();ok(node('[name=schedule][aria-invalid]'),'missing schedule');
 node('[value=weekdays]').click();node('.agenda-review-trigger').click();
 ok(node('[name=price][aria-invalid]')&&!db().writes.length,'price validation');
 const errorBox=node('#agenda-setup-error').getBoundingClientRect();
 ok(errorBox.height>0&&errorBox.top>=0&&errorBox.bottom<=frame.contentWindow.innerHeight,'price error outside viewport');
 ok(frame.contentDocument.activeElement.name==='price','price input not focused');
 fill('price','35,50');fill('duration','45');
 ok(node('#agenda-quick-preview').textContent.includes('35,50'),'live price');
 ok(!JSON.stringify(sessionStorage).includes('example.invalid'),'no email in draft');
 await new Promise(resolve=>{frame.onload=resolve;frame.contentWindow.location.reload();});
 await wait('#agenda-quick-form');
 ok(node('[name=business]').value==='Barbearia da Praça'&&node('[value=weekdays]').checked&&node('[name=price]').value==='35,50','restored after reload');
 fill('business','B'.repeat(100));fill('service','S'.repeat(100));fill('city','C'.repeat(100));
 inspect('long fields');node('.agenda-review-trigger').click();inspect('long review');
 node('dialog .secondary').click();
 ok(!db().writes.length,'edit without write');
 fill('business','Barbearia da Praça');fill('service','Corte e barba');fill('city','São Gabriel');
 node('.agenda-review-trigger').click();ok(node('dialog[open]'),'review required');
 ok(node('dialog .agenda-preview-days').querySelectorAll('.on').length===5,'weekday preview');
 ok(!db().writes.length,'review should not publish');
 const confirm=node('.agenda-confirm-action');
 confirm.click();confirm.click();
 await wait('.agenda-owner-overview');
 ok(db().writes.length===1&&db().writes[0][0]==='agenda_create_atomic'&&db().writes[0][1].p_price_cents===3550,'exactly one confirmed setup');
 ok(node('.agenda-owner-overview .agenda-link')&&!sessionStorage.getItem('tamao-agenda-setup-v1'),'active page and cleared draft');
 await start();await wait('#agenda-quick-form');
 fill('business','Ateliê da Praça');fill('city','São Gabriel');node('[value=private]').click();
 ok(!node('.agenda-setup-service').getBoundingClientRect().height,'private setup defers service');
 inspect('private form');node('.agenda-review-trigger').click();inspect('private review');
 ok(!db().writes.length,'private review is read-only');
 node('.agenda-confirm-action').click();await wait('.agenda-owner-guide');
 ok(db().writes.length===1&&db().writes[0][0]==='agenda_pages'&&db().page.published===false,'never publish a private setup');
 ok(!node('.agenda-owner-overview .agenda-link')&&!node('.agenda-owner-overview .agenda-overview-actions'),'no sharing before readiness');
 node('.agenda-guide-step').click();ok(frame.contentDocument.activeElement?.name==='title','service shortcut');
 node('.agenda-guide-step:nth-of-type(2)').click();ok(frame.contentDocument.activeElement?.name==='open_0','hours shortcut');
 const phone=node('#agenda-profile-form [name=whatsapp]');
 phone.value='1234';ok(phone.validity.patternMismatch,'invalid phone should be flagged');
 phone.value='+5555999999999';ok(phone.checkValidity(),'international phone');
 phone.value='';
 inspect('owner start');
 const service='[data-edit=service-new]',hours='[data-edit=hours]',profile='#agenda-profile-form';
 const submit=sel=>node(sel).requestSubmit();
 const edit=(sel,value)=>{
  const f=node(sel);f.value=value;ok(f.value===value,'value '+sel);
  f.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));
 };
 const day=i=>node('[name=open_'+i+']');
 const times=(i,start,end)=>{edit('[name=start_'+i+']',start);edit('[name=end_'+i+']',end);};
 const visible=sel=>{const r=node(sel)?.getBoundingClientRect();return r?.height>0&&r.top>=0&&r.bottom<=frame.contentWindow.innerHeight;};
 ok(node(profile+' [name=published]').disabled,'not ready for booking');
 day(2).click();times(2,'11:30','10:00');submit(hours);
 ok(day(2).checked&&node('[name=start_2]').value==='11:30'&&visible(hours+' [role=alert]'),'keep invalid hours and explain in view');
 ok(db().writes.length===1,'invalid range reached database');
 times(2,'09:30','10:00');
 edit(service+' [name=title]','Corte e barba');edit(service+' [name=duration]','45');edit(service+' [name=price]','30000');
 submit(service);
 ok(visible(service+' [role=alert]')&&node(service+' [name=title]').value==='Corte e barba','service feedback');
 edit(service+' [name=price]','35,50');submit(service);
 await wait(service+' .agenda-edit-message');
 ok(day(2).checked&&node('[name=start_2]').value==='09:30','service save discarded hours');
 ok(db().services.length===1&&db().services[0].price_cents===3550,'exact service');
 db().rejectHours=true;submit(hours);
 await wait(hours+' [role=alert]');
 ok(day(2).checked&&node('[name=end_2]').value==='10:00'&&visible(hours+' [role=alert]'),'failed confirmation should permit retry');
 db().rejectHours=false;submit(hours);
 await wait(hours+' .agenda-note');
 ok(!node('.agenda-owner-guide .primary')&&node(profile+' [name=published]').disabled&&
    node(hours+' .agenda-note').textContent.includes('45 min'),'short shift must stay private');
 day(4).click();times(2,'09:30','17:30');
 node('[name=open_2]').closest('.agenda-day').querySelector('.agenda-copy-day').click();
 ok(node('[name=start_4]').value==='09:30'&&node('[name=end_4]').value==='17:30'&&!day(0).checked&&!day(6).checked,'copy marked days only');
 ok(db().hours.length===1,'copy is a draft');
 inspect('copy days');
 edit(service+' [name=title]','Coloração');
 submit(hours);await wait('.agenda-owner-guide .primary');
 ok(db().hours.length===2&&db().hours.map(h=>h.weekday).join()==='2,4','saved days');
 ok(node(service+' [name=title]').value==='Coloração','hours save discarded new service');
 const review=()=>node('.agenda-owner-guide .primary').click();
 review();ok(frame.contentDocument.activeElement?.name==='published','focus manual publication');
 const rows=node('.agenda-saved-week').textContent;
 ok(rows.includes('Corte e barba')&&rows.includes('Ter, Qui')&&rows.includes('09:30 às 17:30')&&!rows.includes('Coloração'),'saved data only');
 const check=node(profile+' [name=published]');check.click();submit(profile);
 ok(node(profile+' [role=alert]')&&!db().page.published&&!db().writes.some(([k])=>k==='page_update'),'block publication with pending work');
 node(service+' .agenda-edit-bar button').click();
 ok(!node(service+' [name=title]').value,'undo service draft');
 review();inspect('final review');
 if(!check.checked)check.click();
 submit(profile);await wait('.agenda-overview-actions');
 ok(db().page.published&&db().writes.filter(([k])=>k==='page_update').length===1,'publish once');
 ok(node('.agenda-link a').href.endsWith('/agenda/atelie-da-praca'),'published link');
 inspect('live owner');
 const win=frame.contentWindow;
 const visits=()=>frame.contentDocument.querySelectorAll('.agenda-visit');
 const count=k=>node('[data-view="'+k+'"] span').textContent;
 const tab=k=>node('[data-view="'+k+'"]').click();
 const action=k=>node('.agenda-visit[open] [data-visit-action="'+k+'"]');
 const refresh=async()=>{node('#agenda-visits [data-refresh]').click();await wait('[data-refresh]:enabled');};
 const summary=()=>node('#agenda-visits .agenda-operational-summary');
 const written=db().writes.length;
 ok(count('next')==='0'&&!node('.agenda-visit'),'new page starts empty');
 db().seed();
 edit(service+' [name=title]','Penteado');
 await refresh();
 ok(count('next')==='113'&&count('now')==='1'&&count('due')==='1'&&count('history')==='120','independent appointment totals');
 ok([...summary().querySelectorAll('strong')].map(x=>x.textContent).join(',')==='113,1,1,120','operational summary exact counts');
 ok(visits().length===8&&node('#agenda-upcoming-count').textContent.includes('113'),'bounded page with exact total');
 ok(node('.agenda-visit').textContent.includes('Próxima cliente')&&visits()[0].previousElementSibling?.textContent.includes('Hoje')&&
    visits()[1].previousElementSibling?.textContent.includes('Amanhã')&&visits()[1].textContent.includes('00:00'),'Brasília midnight');
 node('.agenda-visit summary').click();
 ok(!action('move')&&action('cancel')&&action('calendar')&&node('.agenda-visit[open] .agenda-wa').href.startsWith('https://wa.me/5555999990000?'),'only valid actions before appointment');
 const prompts=[];
 win.confirm=message=>{prompts.push(message);return false;};
 action('cancel').click();
 ok(prompts[0].includes('Próxima cliente')&&prompts[0].includes('Corte e barba')&&prompts[0].includes('22:30'),'identify booking in confirmation');
 inspect('next');
 node('.agenda-visit-pager button:last-child').click();
 await wait('.agenda-visit-pager button:first-child:enabled');
 ok(node('.agenda-visit-pager span').textContent==='9–16 de 113'&&node('.agenda-visit').textContent.includes('Visita 6'),'second page');
 tab('now');node('.agenda-visit summary').click();
 ok(action('cancel')&&!action('move')&&!action('completed')&&!node('.agenda-visit .agenda-wa'),'ongoing actions');
 tab('due');node('.agenda-visit summary').click();
 ok(!action('cancel')&&!action('move')&&!node('.agenda-visit .agenda-wa'),'past actions');
 action('completed').click();action('no_show').click();
 ok(prompts.length===3&&prompts.slice(1).every(t=>t.includes('Pendente')),'both results require confirmation');
 inspect('due');
 tab('history');node('.agenda-visit summary').click();
 ok(!node('.agenda-visit button,.agenda-visit a')&&node('.agenda-visit').textContent.includes('Anterior 119'),'read-only history, newest first');
 tab('next');
 ok(node('.agenda-visit-pager span').textContent==='9–16 de 113','retain page when switching lists');
 db().failVisits=true;await refresh();
 ok(node('#agenda-visits [role=alert]')&&visits().length===8&&!node('.agenda-visit button:enabled,.agenda-visit .agenda-wa'),'keep previous page, block stale actions');
 ok(!summary(),'hide operational summary after failed refresh');
 inspect('offline');
 db().failVisits=false;await refresh();
 ok(!node('#agenda-visits [role=alert]')&&node(service+' [name=title]').value==='Penteado','refresh recovered without losing service draft');
 node('.agenda-visit-pager button:first-child').click();await wait('.agenda-visit-pager button:first-child:disabled:not([data-refresh])');
 await wait('[data-refresh]:enabled');
 ok(node('.agenda-visit').textContent.includes('Próxima cliente'),'first page again');
 visits()[1].querySelector('summary').click();action('move').click();
 await wait('button.agenda-back-results');
 node('button.agenda-back-results').click();await wait('.agenda-visit[open]');
 ok(node('.agenda-visit[open]').textContent.includes('Ana Silva'),'return to same appointment');
 win.confirm=()=>true;
 db().records.find(row=>row.customer_name==='Ana Silva').reschedule_count++;
 action('cancel').click();await wait('#agenda-visits .agenda-error');
 ok(!node('.agenda-visit button:enabled,.agenda-visit .agenda-wa'),'changed record should require fresh data');
 ok(db().writes.length===written,'declined confirmations, navigation or stale booking caused a write');
 // Two full days cannot hide the next day's requests. Only an explicit
 // availability check may fetch the contact for the current waiting row.
 db().seedQueue();
 node('#agenda-queue-link').click();await wait('#agenda-queue[open]');
 const sync=async()=>{node('[data-queue-refresh]').click();await wait('[data-queue-refresh]:enabled');};
 const queueText=()=>node('#agenda-queue .agenda-queue-results').textContent;
 const first=()=>node('.agenda-queue-row');
 const checkQueue=async()=>{
  if(!first().open)first().querySelector('summary').click();
  first().querySelector('[data-check]').click();
  await wait('[data-queue-refresh]:enabled');
 };
 await sync();
 ok(queueText().includes('1–8 de 123')&&first().textContent.includes('Pessoa 1'),'total and ordering by requested day then arrival');
 ok(!db().bulkContact&&!node('#agenda-queue a')&&!db().contactReads,'no bulk contacts');
 inspect('queue list');
 node('#agenda-queue .agenda-visit-pager button:last-child').click();
 await wait('#agenda-queue .agenda-visit-pager button:first-child:enabled');
 ok(queueText().includes('9–16 de 123')&&first().textContent.includes('Pessoa 9'),'queue paging');
 node('.agenda-queue-filterbox summary').click();
 edit('#agenda-queue-filters [name=day]','2027-01-03');inspect('queue filters');
 submit('#agenda-queue-filters');await wait('[data-queue-refresh]:enabled');
 ok(queueText().includes('1–8 de 23')&&first().textContent.includes('Pessoa 101'),'third day available');
 const hasContact=()=>!!node('#agenda-queue .agenda-wa');
 await checkQueue();ok(!hasContact()&&node('[data-queue-feedback]').textContent.includes('Sem horários'),'no invented slot');
 db().offer=true;db().dayClosed=true;await checkQueue();ok(!hasContact(),'no link on closed day');
 db().dayClosed=false;db().slotFailure=true;await checkQueue();ok(!hasContact()&&!db().contactReads,'failure reads no contact');
 db().slotFailure=false;await checkQueue();
 ok(hasContact()&&db().contactReads===1&&node('[data-queue-feedback]').textContent.includes('10:30'),'verified slot and current consent');
 const target=new URL(node('#agenda-queue .agenda-wa').href);
 const invitation=new URL(target.searchParams.get('text').split(' ').at(-1));
 ok(target.pathname==='/5555999990000'&&invitation.origin==='https://tamao.com.br'&&invitation.hash.includes('dia=2027-01-03')&&
  !/Pessoa|99999|31000000|32000000/.test(invitation.href),'country code and public schedule only');
 inspect('available request');
 win.confirm=text=>{prompts.push(text);return false;};
 first().querySelector('.agenda-queue-end .secondary').click();first().querySelector('.agenda-queue-remove').click();
 ok(prompts.slice(-2).every(t=>t.includes('Pessoa 101')&&t.includes('03/01/2027'))&&db().writes.length===written,'declined queue changes');
 db().failQueue=true;await sync();
 ok(node('#agenda-queue .agenda-error')&&!hasContact()&&!node('#agenda-queue [data-check]:enabled')&&first(),'preserve list, never stale links');
 inspect('queue unavailable');
 db().failQueue=false;await sync();
 ok(node(service+' [name=title]').value==='Penteado'&&queueText().includes('de 23'),'service draft and filter retained');
 const pending=db().queue.find(x=>x.customer_name==='Pessoa 101');
 pending.status='withdrawn';await checkQueue();
 ok(!hasContact()&&node('#agenda-queue .agenda-error')&&db().writes.length===written,'withdrawal before contact');
 await sync();ok(first().textContent.includes('Pessoa 102'),'fresh page after withdrawal');
 win.confirm=()=>true;
 first().querySelector('summary').click();first().querySelector('.agenda-queue-end button').click();
 await wait('#agenda-queue .agenda-note');
 ok(db().writes.length===written+1&&db().writes.at(-1)[0]==='agenda_close_waitlist'&&
  db().writes.at(-1)[1].p_contacted===true&&queueText().includes('de 21')&&first().textContent.includes('Pessoa 103'),
  'read back closed request after response loss, keep same filter');
 // Another device, signed in as a customer with no professional profile here.
 await start('/agenda/');await wait('#agenda-my-waiting');
 win.Date.now=()=>Date.parse('2027-01-01T01:00:00Z');
 db().queue=[0,1].map(i=>({
  id:'31000000-0000-4000-8000-00000000000'+i,customer_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  page_id:'32000000-0000-4000-8000-00000000000'+i,service_id:'33000000-0000-4000-8000-00000000000'+i,
  staff_id:'34000000-0000-4000-8000-00000000000'+i,day:'2027-01-01',status:'waiting',created_at:'2026-12-30T16:11:00Z',
  city:'São Gabriel',slug:i?'estudio-da-marina':'atelie-da-praca',page_title:i?'Estúdio da Marina':'Ateliê da Praça',
  service_title:i?'Coloração':'Corte e barba',staff_title:i?'Marina':'Clara',can_book:true
 }));
 const cards=()=>[...frame.contentDocument.querySelectorAll('.agenda-waiting-card')];
 const reloadMine=async()=>{
  node('#agenda-my-waiting .agenda-waiting-tools button').click();
  await wait('#agenda-my-waiting[aria-busy="false"] .agenda-waiting-tools button:enabled');
 };
 await reloadMine();
 ok(node('#agenda-my-waiting h1')&&node('#agenda-my-waiting a[href="#agenda-directory"]')&&node('#agenda-directory')&&
  cards().length===2&&cards()[0].textContent.includes('Corte e barba · Clara')&&cards()[1].textContent.includes('Estúdio da Marina'),
  'lead with distinct waitlist entries on a new device');
 const mine=db().queue[1],url=new URL(cards()[1].querySelector('a').href),options=new URLSearchParams(url.hash.slice(1));
 ok(url.origin===location.origin&&url.searchParams.get('profissional')===mine.slug&&options.get('dia')===mine.day&&
  options.get('vaga')===mine.service_id&&options.get('equipe')===mine.staff_id&&
  !url.href.includes(mine.customer_id)&&!url.href.includes(mine.id),'public options only');
 node('.agenda-top-links a[href="/agenda/#minha-agenda"]').click();await wait('#agenda-my-waiting h1');
 ok(cards().length===2&&!node('#agenda-quick-form'),'signed-in shortcut stays with customer');
 inspect('same day requests');
 db().failPersonal=true;await reloadMine();
 ok(cards().length===2&&node('#agenda-my-waiting .agenda-error')&&!node('.agenda-waiting-card a')&&
  !node('.agenda-waiting-card button:enabled'),'do not reuse stale actions');
 inspect('customer queue offline');
 db().failPersonal=false;await reloadMine();
 win.confirm=message=>{prompts.push(message);return false;};
 cards()[1].querySelector('button').click();
 ok(['Estúdio da Marina','Coloração','Marina','01/01/2027'].every(t=>prompts.at(-1).includes(t))&&
  !prompts.at(-1).includes('Ateliê da Praça')&&!db().writes.length,'declined withdrawal for the named service');
 win.confirm=()=>true;
 cards()[1].querySelector('button').click();await wait('#agenda-my-waiting .agenda-note');
 ok(cards().length===1&&cards()[0].textContent.includes('Ateliê da Praça')&&db().writes.length===1&&
  db().writes[0][0]==='agenda_close_waitlist'&&db().writes[0][1].p_wait_id===mine.id&&db().writes[0][1].p_contacted===false,
  'only the intended request withdrawn after a lost reply');
 inspect('customer queue withdrawn');
 Object.assign(db().queue[0],{slug:null,page_title:null,city:null,service_title:null,staff_title:null,can_book:false});
 await reloadMine();
 ok(!node('.agenda-waiting-card a')&&node('.agenda-waiting-card button:enabled')&&
  !cards()[0].textContent.includes('Ateliê da Praça')&&cards()[0].textContent.includes('Agenda indisponível')&&
  !db().messages.length&&db().writes.length===1,'withdraw remains available for a hidden page');
 inspect('unpublished page');
 // Direct account link opened in a fresh document, as from a professional page.
 sessionStorage.removeItem('signed');
 await start('/agenda/?ref=LOCALCHECK#minha-agenda');await wait('.agenda-fast-entry input');
 fill('email','cliente@example.invalid');node('.agenda-login').requestSubmit();
 await wait('.agenda-entry-form .agenda-note');
 ok(db().messages.length===1&&db().messages[0].options.shouldCreateUser===false&&
  db().messages[0].options.emailRedirectTo===location.origin+'/?agenda=1','access only, no signup or owner intent');
 inspect('existing account sent');
 ok(node('.agenda-entry-form .agenda-text-action').getBoundingClientRect().top>=
  node('.agenda-entry-form .secondary').getBoundingClientRect().bottom+6,'separate email review and back targets');
 node('.agenda-entry-form .secondary').click();
 ok(node('.agenda-login input').value==='cliente@example.invalid','review customer access email');
 db().signIn();await wait('#agenda-my-waiting');
 ok(!node('#agenda-quick-form')&&!db().writes.length&&node('.agenda-hero h1').textContent.includes('reservas'),
  'customer login returns to bookings, not setup');
 await start('/agenda/?agenda=1');await wait('#agenda-my-waiting');
 ok(!node('#agenda-quick-form')&&!db().writes.length&&node('.agenda-hero h1').textContent.includes('reservas'),
  'email return in a new document');
 // An actual RPC result has no customer_id. Confirm identity only on readback.
 win.Date.now=()=>Date.parse('2027-01-01T01:00:00Z');
 db().records=[0,1].map(i=>({
  id:'51000000-0000-4000-8000-00000000000'+i,customer_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  owner_id:'55000000-0000-4000-8000-000000000000',page_id:'52000000-0000-4000-8000-00000000000'+i,
  service_id:'53000000-0000-4000-8000-00000000000'+i,staff_id:'54000000-0000-4000-8000-00000000000'+i,
  slug:i?'estudio-da-marina':'atelie-da-praca',page_title:i?'Estúdio da Marina':'Ateliê da Praça',
  service_title:i?'Coloração':'Corte e barba',staff_title:i?'Marina':'Clara',status:'confirmed',reschedule_count:i,
  starts_at:'2027-01-0'+(2+i)+'T14:30:00Z',ends_at:'2027-01-0'+(2+i)+'T15:15:00Z'
 })).reverse();
 const second=db().records[0],earlier=db().records[1];
 const minePanel='#agenda-my-bookings',refreshBookings=async()=>{
  node(minePanel+' .agenda-reservation-tools button').click();
  await wait(minePanel+' .agenda-reservation-tools button:enabled');
 };
 const rowFor=r=>'.agenda-reservation[data-reservation="'+r.id+'"]';
 await refreshBookings();
 ok(node(minePanel+' h1')&&node('.agenda-reservation').dataset.reservation===earlier.id&&
  node(rowFor(second)).textContent.includes('Coloração · Marina')&&
  node(rowFor(second)).textContent.includes('11:30 – 12:15'),'chronological reservations and actual end time');
 inspect('personal bookings');
 db().failMine=true;await refreshBookings();
 ok(node(minePanel+' .agenda-error')&&node(rowFor(second))&&!node('.agenda-reservation button:enabled'),
  'retain visible evidence but prevent stale actions');
 inspect('offline bookings');
 db().failMine=false;await refreshBookings();
 db().guestProfile={id:second.page_id,title:second.page_title,slug:second.slug,city:'São Gabriel',
  services:[{id:second.service_id,title:second.service_title,duration_min:45,price_cents:5000}],
  staff:[{id:second.staff_id,name:second.staff_title}],photos:[]};
 node(rowFor(second)+' .primary').click();
 await wait('.agenda-slot-picker .agenda-reschedule-hint button');
 await wait('.agenda-slot-picker:focus');
 const asked=db().queueCalls.at(-1);
 ok(asked.p_day==='2027-01-03'&&asked.p_service_id===second.service_id&&asked.p_staff_id===second.staff_id&&
  !win.location.href.includes(second.id)&&!node('.agenda-book-form')&&!db().writes.length,'move on original day, no implicit selection');
 inspect('move without openings');
 node('.agenda-reschedule-hint button').click();
 await wait(rowFor(second)+':focus');
 ok(!db().writes.length&&node(rowFor(second)+' .agenda-note')&&win.location.pathname==='/agenda/','keep time, return to original booking');
 const cancelSelected=()=>node(rowFor(second)+' .agenda-reservation-cancel').click();
 win.confirm=msg=>{prompts.push(msg);return false;};
 cancelSelected();
 ok(['Estúdio da Marina','Coloração','03/01/2027','11:30'].every(x=>prompts.at(-1).includes(x))&&!db().writes.length,
  'identify the exact appointment before cancel');
 win.confirm=()=>true;
 second.reschedule_count++;
 cancelSelected();await wait(minePanel+' .agenda-error');
 ok(second.status==='confirmed'&&db().writes.length===1&&node(minePanel+' .agenda-error').textContent.includes('horário mudou')&&
  !node('.agenda-reservation button:enabled'),'same time but later revision blocks cancellation');
 inspect('booking changed');
 await refreshBookings();
 ok(!node(rowFor(second)+' .primary')&&node(rowFor(second)).textContent.includes('duas remarcações'),'two moves maximum');
 cancelSelected();await wait(minePanel+' .agenda-note');
 ok(db().writes.length===2&&db().writes.every(([name,args])=>name==='agenda_cancel_matching_booking'&&args.p_appointment_id===second.id)&&
  !node(rowFor(second))&&node(rowFor(earlier))&&earlier.status==='confirmed'&&second.status==='cancelled'&&
  node(minePanel+' .agenda-note').textContent.includes('Horário cancelado'),'verify exact cancellation after lost response');
 inspect('booking cancelled');
 return layouts.size;
}
const assets=new Set(['/js/agenda.js','/js/agenda-boot.js','/js/agenda-design.js','/css/agenda.css','/css/agenda-design.css']);
const landing=read('agenda/index.html')
 .replace('<script src="/js/runtime-config.js"></script>','<script>('+fakeBackend.toString()+')()</script>')
 .replace('<script src="/js/backend.js"></script>','');
const harness='<!doctype html><meta charset="utf-8"><iframe width="360" height="800"></iframe>'+
 '<script>('+exercise.toString()+')().then(n=>document.body.textContent="AGENDA_OK "+n).catch(e=>document.body.textContent="AGENDA_FAIL "+e.message)</script>';
const server=createServer((req,res)=>{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'none'");
 if(p==='/'||p==='/agenda/'){
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.end(p==='/'?harness:landing);return;
 }
 if(assets.has(p)){
  res.setHeader('Content-Type',p.endsWith('.css')?'text/css':'text/javascript');
  res.end(read(p.slice(1)));return;
 }
 res.writeHead(404);res.end();
});
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'agenda-setup-'));
try{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const chrome=process.env.CHROME_PATH||'google-chrome';
 const {stdout}=await promisify(execFile)(chrome,['--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update',
  '--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  '--user-data-dir='+tmp,'--window-size=1700,950','--virtual-time-budget=15000','--dump-dom','http://127.0.0.1:'+server.address().port+'/'],
  {timeout:45000,maxBuffer:1024*1024});
 assert.match(stdout,/<body>AGENDA_OK 392<\/body>/,stdout.match(/<body>([^<]+)/)?.[1]||'Agenda browser did not complete');
 console.log('AGENDA_OWNER_SETUP_OK: 392 layouts (28 stages x 14 widths), separate customer and owner sign-in, scoped reload, explicit schedules, no write on review, single publication and private-to-public setup with failure recovery, exact appointment totals, paging, stale records, return to list, filtered waitlist, slot checks, contact consent, identified customer requests, offline recovery, withdrawal, hidden pages, reschedule return, stale and exact cancellation.');
}finally{
 server.closeAllConnections();
 await new Promise(ok=>server.close(ok));
 fs.rmSync(tmp,{recursive:true,force:true,maxRetries:4,retryDelay:120});
}
