(()=>{'use strict';
 const focus=document.getElementById('ts-focus');
 if(focus){
  // A page-local reference lets people consult the guide or switch views
  // without copying any field value, changing invitation links or saving data.
  const editor=document.querySelector('main :is(#sc-input,.studio-editor,.workspace,.composer-grid)');
  let lastField=null;
  const eligible=node=>!node.matches(':disabled,[readonly],[type=hidden],[type=file],[type=password],[type=submit],[type=button],[type=reset],[type=image]');
  const editable=node=>node?.isConnected&&editor?.contains(node)&&eligible(node)&&
    !node.closest('[hidden],[inert],details:not([open])')&&node.getClientRects().length>0&&
    getComputedStyle(node).visibility==='visible';
  const track=event=>{
    const node=event.target;
    if(node.matches('input,textarea,select'))lastField=eligible(node)?node:null;
  };
  editor?.addEventListener('focusin',track);
  editor?.addEventListener('input',track);
  editor?.addEventListener('reset',()=>{lastField=null;});
  const resume=node=>{
    if(!editable(node))return false;
    node.focus({preventScroll:true});
    if(document.activeElement!==node)return false;
    node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    return true;
  };
  const ordinary=event=>!event.defaultPrevented&&!event.button&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey;
  document.querySelector('.ts-guide-link')?.addEventListener('click',event=>{
    if(!ordinary(event)||!editable(lastField))return;
    const title=document.getElementById('ts-search-intent-title');
    if(!title)return;
    event.preventDefault();
    title.focus({preventScroll:true});
    title.scrollIntoView({block:'start',behavior:'instant'});
  },true);
  for(const back of document.querySelectorAll('.ts-return,.sc-switch[aria-controls="sc-input"]')){
    back.addEventListener('click',event=>{
      if(ordinary(event)&&resume(lastField))event.preventDefault();
    },true);
  }
  const change=active=>{
   document.body.classList.toggle('ts-focused',active);
   focus.setAttribute('aria-pressed',String(active));
   focus.querySelector('span').textContent=active?'Sair do foco':'Modo foco';
   focus.title=active?'Voltar à página completa (Esc)':'Trabalhar só com a ferramenta, sem sair da página';
   if(!resume(lastField)){
     focus.focus({preventScroll:true});
     window.scrollTo({top:0,behavior:'instant'});
   }
  };
  focus.disabled=false;
  focus.addEventListener('click',()=>change(!document.body.classList.contains('ts-focused')));
  window.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&!event.defaultPrevented&&!event.isComposing&&!event.repeat&&document.body.classList.contains('ts-focused')&&!document.querySelector('dialog[open],.sc-luxury-expanded'))change(false);
  });
 }
})();
