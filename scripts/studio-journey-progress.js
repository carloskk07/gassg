(()=>{'use strict';
for(const [index,card] of [...document.querySelectorAll('.ts-journey')].entries()){
 const steps=[...card.querySelectorAll('a[data-journey-step]')];
 if(steps.length!==3)continue;
 const title=card.querySelector('h3').textContent.trim();
 const toggle=document.createElement('button');toggle.type='button';toggle.className='ts-journey-toggle';toggle.textContent='Acompanhar roteiro';toggle.setAttribute('aria-expanded','false');
 const controls=document.createElement('div');controls.className='ts-journey-progress';controls.id='ts-journey-progress-'+index;controls.hidden=true;toggle.setAttribute('aria-controls',controls.id);
 const note=document.createElement('p');note.textContent='As ferramentas abrem em outra aba. As marcações ficam nesta página e não são salvas.';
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
 for(const box of checks)box.addEventListener('change',refresh);
 reset.addEventListener('click',()=>{for(const box of checks)box.checked=false;refresh();checks[0].focus();});
 toggle.addEventListener('click',()=>{
  const active=controls.hidden;
  card.classList.toggle('ts-journey-active',active);
  controls.hidden=!active;toggle.setAttribute('aria-expanded',String(active));toggle.textContent=active?'Encerrar acompanhamento':'Acompanhar roteiro';
  labels.forEach(l=>l.hidden=!active);
  steps.forEach(a=>{if(active){a.target='_blank';a.rel='noopener';a.setAttribute('aria-label',a.querySelector('span:nth-child(2)').textContent+' (abre em nova aba)');}else{a.removeAttribute('target');a.removeAttribute('rel');a.removeAttribute('aria-label');}});
  if(!active)checks.forEach(c=>c.checked=false);
  refresh();
 });
 controls.append(note,progress,status,reset);card.append(toggle,controls);refresh();
}
})();
