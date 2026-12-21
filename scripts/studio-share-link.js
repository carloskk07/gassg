(()=>{'use strict';
 const focus=document.getElementById('ts-focus');
 if(focus){
  const change=active=>{
   document.body.classList.toggle('ts-focused',active);
   focus.setAttribute('aria-pressed',String(active));
   focus.querySelector('span').textContent=active?'Sair do foco':'Modo foco';
   focus.title=active?'Voltar à página completa (Esc)':'Trabalhar só com a ferramenta, sem sair da página';
   focus.focus({preventScroll:true});
   window.scrollTo({top:0,behavior:'instant'});
  };
  focus.disabled=false;
  focus.addEventListener('click',()=>change(!document.body.classList.contains('ts-focused')));
  document.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&!event.defaultPrevented&&!event.isComposing&&document.body.classList.contains('ts-focused')&&!document.querySelector('dialog[open]'))change(false);
  });
 }
 const panel=document.getElementById('ts-share-link');
 if(!panel)return;
 const button=panel.querySelector('button'),field=panel.querySelector('input'),status=panel.querySelector('[role="status"]');
 const canonical=document.querySelector('link[rel="canonical"]')?.href;
 // Never share the live URL, form fields, generated documents, or private fragments.
 let url;
 try{url=new URL(canonical);}catch{return;}
 if(url.origin!=='https://tamao.com.br'||!/^\/ferramentas\/(?:[a-z0-9-]+\/)?$/.test(url.pathname)||url.search||url.hash)return;
 field.value=url.href;
 panel.hidden=false;
 button.addEventListener('click',async()=>{
  try{
   if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
   await navigator.clipboard.writeText(url.href);
   field.hidden=true;
   status.textContent='Link público copiado. Compartilhe com quem quiser.';
  }catch{
   field.hidden=false;field.focus();field.select();
   status.textContent='Selecione e copie o endereço abaixo.';
  }
 });
})();
