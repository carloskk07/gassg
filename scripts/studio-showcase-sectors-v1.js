(()=>{
 'use strict';
 const panel=document.getElementById('premium'),select=document.getElementById('tp-sector');
 if(!panel||!select)return;
 const rows=Array.from(panel.querySelectorAll('[data-sector]'));
 const extra=document.getElementById('tp-extra'),view=document.getElementById('tp-view');
 if(extra&&view){
  const update=()=>{
   if(!/^[a-z0-9-]+$/.test(extra.value))return;
   view.href='/ferramentas/'+extra.value+'/#studio-premium';
  };
  extra.onchange=update;
  window.addEventListener('pageshow',update);
  update();
  extra.closest('.tp-pick').hidden=false;
 }
 function choose(){
  for(const row of rows)row.hidden=row.dataset.sector!==select.value;
 }
 function visit(){
  if(location.hash!=='#premium')return;
  panel.open=true;
  panel.scrollIntoView({block:'start'});
 }
 select.addEventListener('change',choose);
 window.addEventListener('hashchange',visit);
 window.addEventListener('pageshow',choose);
 choose();
 visit();
})();
