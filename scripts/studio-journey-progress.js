(()=>{'use strict';
for(const card of document.querySelectorAll('.ts-journey')){
 const steps=[...card.querySelectorAll('a[data-journey-step]')];
 if(steps.length!==3)continue;
 const title=card.querySelector('h3').textContent.trim();
 const controls=document.createElement('div');controls.className='ts-journey-progress';
 const status=document.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const progress=document.createElement('progress');progress.max=steps.length;progress.value=0;progress.setAttribute('aria-label','Etapas marcadas: '+title);
 const reset=document.createElement('button');reset.type='button';reset.textContent='Reiniciar roteiro';
 const checks=steps.map((a,i)=>{
  const label=document.createElement('label');label.className='ts-journey-check';
  const box=document.createElement('input');box.type='checkbox';box.setAttribute('aria-label','Marcar etapa '+(i+1)+' como concluída: '+a.querySelector('span:nth-child(2)').textContent);
  label.append(box,document.createTextNode('Concluída'));a.closest('li').append(label);return box;
 });
 const refresh=()=>{
  const count=checks.filter(c=>c.checked).length;
  progress.value=count;status.textContent=count===steps.length?'Roteiro concluído: '+count+' de '+steps.length+' etapas marcadas.':count+' de '+steps.length+' etapas marcadas.';
  reset.disabled=count===0;
 };
 for(const box of checks)box.addEventListener('change',refresh);
 reset.addEventListener('click',()=>{for(const box of checks)box.checked=false;refresh();checks[0].focus();});
 controls.append(progress,status,reset);card.append(controls);refresh();
}
})();
