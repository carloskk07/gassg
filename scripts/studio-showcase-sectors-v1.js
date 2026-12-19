(()=>{
 'use strict';
 const panel=document.getElementById('premium'),select=document.getElementById('tp-sector');
 if(!panel||!select)return;
 const rows=Array.from(panel.querySelectorAll('[data-sector]'));
 const extra=document.getElementById('tp-extra'),view=document.getElementById('tp-view');
 const pay=document.getElementById('tp-pay'),benefit=document.getElementById('tp-benefit');
 const input=document.getElementById('ts-tool-search'),match=document.getElementById('tp-match');
 const basketPanel=document.getElementById('tp-shopping-list'),basketItems=document.getElementById('tp-list-items'),basketTotal=document.getElementById('tp-list-total'),basketClear=document.getElementById('tp-list-clear'),basketExtra=document.getElementById('tp-list-extra');
 const basket=new Map(),approvedList=new Map();
 const comparisonKey='tamao-studio-comparison-v1';
 const money=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 function validListItem(key,title,cents){
  return /^studio_(?:micro|planner|suite)_[a-z0-9_]+$/.test(key||'')&&typeof title==='string'&&title.length>0&&title.length<=180&&Number.isInteger(cents)&&[190,290,390,490,590].includes(cents);
 }
 // Store only public product keys in this tab, never prices, user data or orders.
 function restoreComparison(raw,approved){
  let keys;try{keys=JSON.parse(raw||'[]');}catch{return [];}
  if(!Array.isArray(keys)||keys.length>218)return [];
  return [...new Set(keys.filter(key=>typeof key==='string'&&approved.has(key)))];
 }
 function saveComparison(){
  try{if(basket.size)sessionStorage.setItem(comparisonKey,JSON.stringify([...basket.keys()]));else sessionStorage.removeItem(comparisonKey);}catch{/* browser storage can be unavailable */}
 }
 function registerComparison(key,title,cents){
  if(validListItem(key,title,cents))approvedList.set(key,{title,cents});
 }
 function renderBasket(){
  if(!basketPanel||!basketItems||!basketTotal||!basketClear)return;
  basketItems.replaceChildren();
  let total=0;
  for(const [key,{title,cents}] of basket){
   total+=cents;
   const row=document.createElement('li'),name=document.createElement('span'),go=document.createElement('a'),remove=document.createElement('button');
   name.textContent=title+' · '+money(cents);
   go.href='/?pacote='+key+'#studio';go.target='_blank';go.rel='nofollow noopener noreferrer';go.referrerPolicy='no-referrer';go.textContent='Ver condições ↗';
   remove.type='button';remove.textContent='Remover';remove.setAttribute('aria-label','Remover '+title);
   remove.onclick=()=>{basket.delete(key);saveComparison();renderBasket();basketClear.focus();};
   row.append(name,go,remove);basketItems.append(row);
  }
  basketTotal.textContent=basket.size?basket.size+' produto(s) · Soma dos preços individuais: '+money(total):'Nenhum produto selecionado.';
  basketClear.disabled=!basket.size;
 }
 function addListItem(key,title,cents){
  const approved=approvedList.get(key);
  if(!validListItem(key,title,cents)||!approved||approved.title!==title||approved.cents!==cents||basket.has(key))return;
  basket.set(key,approved);saveComparison();renderBasket();
 }
 if(basketPanel&&basketItems&&basketTotal&&basketClear){
  const buttons=Array.from(panel.querySelectorAll('[data-list-key]'));
  for(const button of buttons)registerComparison(button.dataset.listKey,button.dataset.listTitle,Number(button.dataset.listCents));
  for(const option of Array.from(extra?.options||[])){
   if(/^[a-z0-9-]+$/.test(option.value)&&option.dataset.product==='studio_micro_'+option.value.replaceAll('-','_'))registerComparison(option.dataset.product,'Extra · '+option.dataset.name,Number(option.dataset.cents));
  }
  try{for(const key of restoreComparison(sessionStorage.getItem(comparisonKey),approvedList))basket.set(key,approvedList.get(key));}catch{/* comparison remains available in memory */}
  saveComparison();
  if(approvedList.size){
   basketPanel.hidden=false;renderBasket();
   basketClear.onclick=()=>{basket.clear();saveComparison();renderBasket();};
   for(const button of buttons){
    const {listKey,listTitle,listCents}=button.dataset;
    const cents=Number(listCents);
    if(!validListItem(listKey,listTitle,cents))continue;
    button.hidden=false;button.onclick=()=>addListItem(listKey,listTitle,cents);
   }
   if(basketExtra)basketExtra.onclick=()=>{
    const option=extra?.selectedOptions[0];
    if(option?.dataset.product==='studio_micro_'+option.value.replaceAll('-','_'))addListItem(option.dataset.product,'Extra · '+option.dataset.name,Number(option.dataset.cents));
   };
  }
 }
 const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 function link(button,option){
  const {product,name,price}=option.dataset;
  button.hidden=true;
  button.removeAttribute('href');
  if(!product||product!=='studio_micro_'+option.value.replaceAll('-','_'))return;
  button.href='/?pacote='+product+'#studio';
  button.textContent='Comprar por '+price+' ↗';
  button.setAttribute('aria-label','Comprar '+name+' por '+price+' (abre em outra aba)');
  button.hidden=false;
 }
 function update(){
  const option=extra.selectedOptions[0];
  if(!option||!/^[a-z0-9-]+$/.test(option.value))return;
  view.href='/ferramentas/'+option.value+'/#studio-premium';
  benefit.textContent=option.dataset.benefit;
  link(pay,option);
  if(basketExtra)basketExtra.hidden=!basketPanel||basketPanel.hidden||pay.hidden;
 }
 function choose(){
  for(const row of rows)row.hidden=row.dataset.sector!==select.value;
 }
 function visit(){
  if(location.hash.startsWith('#premium-')){
   const sector=location.hash.slice(9);
   if(!rows.some(row=>row.dataset.sector===sector))return;
   select.value=sector;choose();panel.open=true;
   select.scrollIntoView({block:'start'});return;
  }
  if(location.hash!=='#premium')return;
  panel.open=true;
  panel.scrollIntoView({block:'start'});
 }
 if(extra&&view&&pay&&benefit){
  extra.onchange=update;
  window.addEventListener('pageshow',update);
  update();
  extra.closest('.tp-pick').hidden=false;
  if(input&&match){
   // Reuse the free catalog's aliases and filters. Nothing typed is stored
   // or appended to a URL. Never send a broad search to an arbitrary offer.
   const options=new Map(Array.from(extra.options,o=>[o.value,o]));
   // Terms used in Brazil for the same activity. Each points to the pair
   // of existing products, never to an order or a default purchase.
   const jobs={
    restaurante:'restaurantes cozinheiro cozinheira',confeitaria:'confeiteiro confeiteira bolos doces',
    barbearia:'barbeiro barbeira', 'laboratorio-protese':'laboratorio protese dentaria protesista tpd',
    oficina:'mecanica mecanico',comercio:'comerciante lojista',eventos:'cerimonialista organizador festas',
    fotografia:'fotografo fotografa ensaio',artesanato:'artesao artesa',jardinagem:'jardineiro jardineira',
    limpeza:'diarista faxina faxineira',reforma:'pedreiro reformas obras',educacao:'professor professora aulas',
    rural:'agricultor agricultora agropecuaria', 'loja-online':'loja virtual ecommerce e commerce',
    assistencia:'assistencia tecnica',grafica:'graficas', 'estetica-auto':'estetica automotiva automovel lava jato',
    entregas:'entregador entregadora motoboy delivery',freelancer:'freela',padaria:'padeiro padeira',
    pizzaria:'pizzaiolo pizza',lancheria:'lanchonete hamburgueria lanches',sorveteria:'sorvetes',
    floricultura:'florista flores',petshop:'petshop', 'banho-tosa':'tosador tosadora',
    'salao-beleza':'cabeleireiro cabeleireira',manicure:'pedicure unhas',costura:'costureira costureiro',
    marcenaria:'marceneiro marceneira',serralheria:'serralheiro',eletricista:'eletrica eletricistas',
    encanador:'hidraulica encanamento',pintor:'pintura pintora',vidracaria:'vidraceiro',
    hotelaria:'hotel pousada',turismo:'guia turistico',locacao:'aluguel',
    transportadora:'transporte cargas',mudancas:'mudanca carreto',estacionamento:'garagem',
    lavanderia:'lavanderias',papelaria:'papelarias','produtor-conteudo':'produtor criadora influencer',
    marketing:'agencia marketing',associacao:'associacoes',feirante:'feira',
    'reparos-celular':'conserto celular celulares reparos',personalizados:'brindes personalizados'
   };
   const sectors=Array.from(select.options,o=>({option:o,words:fold(o.text+' '+(jobs[o.value]||'')).split(' ').filter(w=>w!=='pro')}));
   const ignore=new Set('de do da dos das para pra por pro meu minha como com um uma o a e sou quero trabalho em na no kit kits pacote pacotes suite planejador premium'.split(' '));
   function findSectors(term){
    const words=fold(term).replace(/\btecnico (?=em protese)/,'').split(' ').filter(w=>w&&!ignore.has(w));
    return words.some(w=>w.length>=3)?
     sectors.filter(s=>words.every(w=>s.words.some(v=>v===w||w.length>=4&&v.startsWith(w)))):[];
   }
   const make=(tag,cls,text)=>{
    const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;
   };
   const show=(title,description,links)=>{
    const copy=make('div','tp-copy','');
    copy.append(make('span','tp-label','Studio Premium'),make('strong','',title),make('p','',description));
    match.replaceChildren(copy,links);match.hidden=false;
   };
   function suggest(sync){
    match.hidden=true;match.replaceChildren();
    const term=fold(input.value);
    if(term.length<2)return;
    const hits=document.querySelectorAll('.ts-card:not([hidden])');
    const links=make('div','tp-links','');
    const found=findSectors(term);
    if(hits.length===1&&found.length!==1){
     const slug=hits[0].getAttribute('href')?.split('/')[2],option=options.get(slug);
     if(!option)return;
     if(sync){extra.value=slug;update();}
     if(panel.open||!option.dataset.product)return;
     const free=make('a','tp-link','Usar grátis →');
     free.href='/ferramentas/'+slug+'/#usar-gratis';
     const buy=pay.cloneNode(false);buy.removeAttribute('id');link(buy,option);
     links.append(buy,free);
     show(option.dataset.name,option.dataset.benefit,links);
     return;
    }
    if(found.length!==1)return;
    const option=found[0].option,row=rows.find(r=>r.dataset.sector===option.value);
    if(!row)return;
    if(sync){select.value=option.value;choose();}
    if(panel.open)return;
    const compare=make('a','tp-go tp-next','Comparar os pacotes ↓');
    compare.href='#premium';
    compare.onclick=event=>{
     event.preventDefault();select.value=option.value;choose();match.hidden=true;panel.open=true;
     select.focus({preventScroll:true});select.scrollIntoView({block:'start'});
    };
    links.append(compare);
    show(option.text,Array.from(row.querySelectorAll('h3'),h=>h.textContent).join(' · '),links);
   }
   const finder=document.getElementById('tp-profession-search'),query=document.getElementById('tp-profession-query'),results=document.getElementById('tp-profession-results'),status=document.getElementById('tp-profession-status');
   if(finder&&query&&results&&status){
    const search=()=>{
     results.replaceChildren();
     if(!query.value.trim()){status.textContent='Digite sua atividade ou escolha na lista abaixo.';return;}
     const found=findSectors(query.value);
     status.textContent=found.length?found.length+' atividade(s) encontrada(s). Escolha para comparar.':'Nenhuma atividade correspondente. Tente outro termo ou use a lista abaixo.';
     for(const {option} of found){
      const button=make('button','tp-profession-choice',option.text);
      button.type='button';
      button.addEventListener('click',()=>{
       select.value=option.value;choose();select.focus({preventScroll:true});select.scrollIntoView({block:'start'});
      });
      results.append(button);
     }
    };
    query.addEventListener('input',search);
    query.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();query.value='';search();}});
    finder.hidden=false;search();
   }
   const refresh=()=>requestAnimationFrame(()=>suggest(false));
   input.addEventListener('input',()=>requestAnimationFrame(()=>suggest(true)));
   input.addEventListener('keydown',e=>{if(e.key==='Escape')refresh();});
   document.getElementById('ts-clear-search')?.addEventListener('click',refresh);
   window.addEventListener('pageshow',refresh);
   panel.addEventListener('toggle',refresh);
   refresh();
  }
 }
 select.addEventListener('change',choose);
 window.addEventListener('hashchange',visit);
 window.addEventListener('pageshow',choose);
 choose();
 visit();
})();
