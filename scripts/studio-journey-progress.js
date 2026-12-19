(()=>{'use strict';
for(const [index,card] of [...document.querySelectorAll('.ts-journey')].entries()){
 const steps=[...card.querySelectorAll('a[data-journey-step]')];
 if(steps.length!==3)continue;
 const title=card.querySelector('h3').textContent.trim();
 const toggle=document.createElement('button');toggle.type='button';toggle.className='ts-journey-toggle';toggle.textContent='Acompanhar roteiro';toggle.setAttribute('aria-expanded','false');
 const controls=document.createElement('div');controls.className='ts-journey-progress';controls.id='ts-journey-progress-'+index;controls.hidden=true;toggle.setAttribute('aria-controls',controls.id);
 const key='tamao.studio.journey.session.v1:'+steps.map(a=>a.getAttribute('href')).join('|');
 const note=document.createElement('p');note.textContent='As ferramentas abrem em outra aba. Por padrão, as marcações não são salvas.';
 const rememberLabel=document.createElement('label');rememberLabel.className='ts-journey-remember-label';
 const remember=document.createElement('input');remember.type='checkbox';remember.className='ts-journey-remember';
 rememberLabel.append(remember,document.createTextNode('Lembrar nesta sessão da aba'));
 const storageNotice=document.createElement('p');storageNotice.setAttribute('role','status');
 function persist(){
  try{
   if(remember.checked)sessionStorage.setItem(key,JSON.stringify(checks.map(c=>c.checked)));
   else sessionStorage.removeItem(key);
   storageNotice.textContent=remember.checked?'Progresso guardado nesta sessão. Desmarque para apagar.':'';
  }catch{remember.checked=false;storageNotice.textContent='Não foi possível atualizar o armazenamento desta aba. O progresso continua na página.';}
 }
 const status=document.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const progress=document.createElement('progress');progress.max=steps.length;progress.value=0;progress.setAttribute('aria-label','Etapas marcadas: '+title);
 const reset=document.createElement('button');reset.type='button';reset.textContent='Reiniciar roteiro';
 const labels=[];
 const checks=steps.map((a,i)=>{
  const label=document.createElement('label');label.className='ts-journey-check';label.hidden=true;labels.push(label);
  const box=document.createElement('input');box.type='checkbox';box.setAttribute('aria-label','Marcar etapa '+(i+1)+' como concluída: '+a.querySelector('span:nth-child(2)').textContent);
  label.append(box,document.createTextNode('Concluída'));a.closest('li').append(label);return box;
 });
 const refresh=()=>{
  const count=checks.filter(c=>c.checked).length;
  progress.value=count;status.textContent=count===steps.length?'Roteiro concluído: '+count+' de '+steps.length+' etapas marcadas.':count+' de '+steps.length+' etapas marcadas.';
  steps.forEach((a,i)=>a.closest('li').classList.toggle('ts-journey-complete',checks[i].checked));
  card.classList.toggle('ts-journey-finished',count===steps.length&&!controls.hidden);
  reset.disabled=count===0;
 };
 for(const box of checks)box.addEventListener('change',()=>{refresh();if(remember.checked)persist();});
 remember.addEventListener('change',persist);
 reset.addEventListener('click',()=>{for(const box of checks)box.checked=false;refresh();if(remember.checked)persist();checks[0].focus();});
 toggle.addEventListener('click',()=>{
  const active=controls.hidden;
  card.classList.toggle('ts-journey-active',active);
  controls.hidden=!active;toggle.setAttribute('aria-expanded',String(active));toggle.textContent=active?'Encerrar acompanhamento':'Acompanhar roteiro';
  labels.forEach(l=>l.hidden=!active);
  steps.forEach(a=>{if(active){a.target='_blank';a.rel='noopener';a.setAttribute('aria-label',a.querySelector('span:nth-child(2)').textContent+' (abre em nova aba)');}else{a.removeAttribute('target');a.removeAttribute('rel');a.removeAttribute('aria-label');}});
  if(!active){checks.forEach(c=>c.checked=false);if(remember.checked){remember.checked=false;persist();}}
  refresh();
 });
 controls.append(note,progress,status,reset,rememberLabel,storageNotice);card.append(toggle,controls);refresh();
 try{
  const raw=sessionStorage.getItem(key);
  if(raw!==null){
   const saved=JSON.parse(raw);
   if(Array.isArray(saved)&&saved.length===steps.length&&saved.every(v=>typeof v==='boolean')){
    toggle.click();remember.checked=true;checks.forEach((box,i)=>box.checked=saved[i]);refresh();storageNotice.textContent='Progresso retomado nesta sessão.';
   }
  }
 }catch{/* Storage unavailable: keep the default in-memory experience. */}
}
})();
