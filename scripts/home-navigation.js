// Included only in the official customer build. Search stays in the page.
;(()=>{
 const normalize=v=>String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const destinations=[
  ['Ferramentas grátis','/ferramentas/','studio ferramentas gratis gratuitas pdf imagens documentos'],
  ['Reforma tributária','/reforma-tributaria/','reforma tributaria impostos tributos 2027'],
  ['Profissionais','/#professionals','servicos profissional perto de mim contratar'],
  ['Agendar horário','/agenda/','agenda reservar horario agendamento'],
  ['Caronas','/#rides','carona viagem'],
  ['Pedir uma moto','/?servico=moto#professionals','mototaxi moto taxi corrida'],
  ['Pedir um carro','/?servico=carro#professionals','taxi carro corrida motorista'],
  ['Pedir um frete','/?servico=fretes#professionals','frete carreto mudanca'],
  ['Pedir uma entrega','/?servico=entregas#professionals','motoboy entregas entregador'],
  ['Meus pedidos','/#tracking','pedido acompanhar rastrear status entrega meu pedido'],
  ['Clube TAMÃO','/#club','entrar conta clube cupom cupons desconto cashback'],
  ['Anunciar serviço','/#advertise','anuncio divulgar servico'],
  ['Cadastrar revenda','/#merchants','revenda negocio empresa vender'],
  ['Rede de indicações','/#earn','indicar ganhar indicacao'],
  ['Ajuda e contato','/#contact','atendimento suporte ajuda']
 ];
 const synonyms={
  'gerar-codigo-de-barras':'barcode ean 13 ean13 gerar codigo de barras gratuito',
  'gerar-qr-code':'qrcode qr',
  'calcular-combustivel':'gasolina etanol alcool viagem diesel custo combustivel',
  'criar-pagina':'site personalizado criar site pagina internet',
  'criar-cartao-digital':'cartao de visita digital contato',
  'criar-curriculo':'cv emprego curriculo curriculum vitae',
  'unir-pdfs':'juntar pdf mesclar arquivos pdf combinar',
  'comprimir-pdf':'reduzir diminuir pdf compactar pdf',
  'calcular-consumo-gas':'consumo gas botijao quanto dura',
  'calcular-consumo-energia-eletrica':'energia conta luz eletricidade',
  'converter-imagens-para-pdf':'foto jpg png pdf fotos imagem',
  'gerar-orcamento':'orcamento orcamentos cliente'
 };
 const ignore=new Set('a as o os do dos da de um uma para no na e em meu minha por preciso quero como fazer saber gratis gratuito gratuita quanto posso vou vai ficar pagar qual pedir comprar'.split(' '));
 const words=v=>normalize(v).split(' ').filter(t=>t&&!ignore.has(t));
 const entry=(title,url,extra='',type='TAMÃO',action=null)=>({
  title,url,type,action,name:normalize(title),terms:words(title),keys:words(extra)
 });
 let directory;
 function readDirectory(){
  if(directory)return directory;
  const [studio,tax]=JSON.parse(document.getElementById('home-directory').content.textContent);
  directory=[...destinations.map(d=>entry(...d)),
   ...tax.map(([slug,title,query])=>entry(title,'/reforma-tributaria/'+slug+'/',query,'Impostos')),
   ...studio.map(([slug,title])=>entry(title,'/ferramentas/'+slug+'/',slug+' '+(synonyms[slug]||''),'Studio'))];
  return directory;
 }
 function rank(item,tokens){
  let score=0;
  for(const w of tokens){
   if(item.terms.includes(w))score+=12;
   else if(item.keys.includes(w))score+=8;
   else if(w.length>1&&item.terms.some(k=>k.startsWith(w)))score+=6;
   else if(w.length>1&&item.keys.some(k=>k.startsWith(w)))score+=3;
   else return 0;
  }
  const gas13=item.type==='Produto'&&item.keys.includes('p13');
  const key=tokens.join(' ');
  if((key==='imposto renda'||key==='declaracao ir')&&item.name.startsWith('irpf anual'))score+=25;
  if(key==='agenda'&&item.url==='/agenda/')score+=12;
  if(key==='orcamento'&&item.url==='/ferramentas/gerar-orcamento/')score+=12;
  return score+(item.name===tokens.join(' ')?25:0)+(gas13?6:0);
 }
 function priceFailure(panel){
  panel.dataset.coverage='error';
  panel.querySelector('strong').textContent='Não foi possível consultar os preços';
  panel.querySelector('p').textContent='Confira sua conexão e tente de novo.';
  const retry=panel.querySelector('button');
  retry.hidden=retry.disabled=false;
  retry.textContent='Tentar novamente';
  retry.onclick=async()=>{
   retry.disabled=true;retry.textContent='Consultando…';
   try{
    if(globalThis.liveReady?.()){
     const result=await globalThis.liveRefreshCityPriceBoard({force:true});
     if(result&&route()==='home')render();
    }else if(globalThis.tamaoGuestCityPriceBoard)await globalThis.tamaoGuestCityPriceBoard();
    else return loadGuestPriceBoard();
   }catch{/* Only the current request can signal failure. */}
   if(retry.isConnected&&retry.disabled)priceFailure(panel);
  };
 }
 function matches(region,current){
  return region?.city===current.city&&region.state===current.state;
 }
 globalThis.tamaoCityLookupFailed=region=>{
  if(!matches(region,homeMarketRegion()))return;
  if(globalThis.liveRuntime)globalThis.liveRuntime.cityPriceProblem=region;
  const panel=document.querySelector('.th-coverage');
  if(panel)priceFailure(panel);
 };
 function bindCoverage(app,prev,postal,region){
  const panel=app.querySelector('.th-coverage');
  let lead=app.querySelector('#early-access');
  const failure=matches(globalThis.liveRuntime?.cityPriceProblem,region);
  if(failure&&panel)priceFailure(panel);
  if(!lead)return;
  const fallback=app.querySelector('.th-notice');
  const bottom=lead.parentNode;
  const saved=prev?.lead,open=saved?.classList.contains('th-open');
  if(saved&&(open||saved.dataset.edited)&&!saved.dataset.renew){
   lead.replaceWith(saved);lead=saved;
  }
  if(saved?.dataset.renew)prepareLeadPostal(lead,leadPostalDigits(saved.dataset.noticePostal||postal?.value));
  lead.oninput=e=>{
   lead.dataset.edited='1';
   if(e.target.matches('#prelaunch-phone,#prelaunch-postal'))lead.querySelector('#prelaunch-consent').checked=false;
  };
  if(fallback){
   fallback.hidden=!!panel&&!failure&&panel.dataset.coverage==='empty';
   fallback.open=!fallback.hidden&&Boolean(open||prev?.noticeOpen);
  }
  lead.classList.remove('th-open');
  lead.onkeydown=null;
  if(!failure&&panel?.dataset.coverage==='empty'){
   const button=panel.querySelector('button');
   panel.querySelector('p').textContent='Peça um aviso grátis pelo WhatsApp quando houver entrega no seu CEP.';
   button.hidden=false;
   button.setAttribute('aria-controls','early-access');
   function show(expanded){
    button.setAttribute('aria-expanded',String(expanded));
    button.textContent=expanded?'Fechar aviso':lead.querySelector('.lead-success-card,.lead-result.success')?'Ver aviso':'Pedir aviso';
    lead.classList.toggle('th-open',expanded);
    if(expanded)panel.after(lead);
    else if(lead.parentNode!==bottom)bottom.append(lead);
   }
   show(Boolean(open));
   if(open&&saved?.dataset.renew)lead.querySelector('#prelaunch-phone')?.focus({preventScroll:true});
   lead.onkeydown=e=>{
    if(e.key==='Escape'&&lead.classList.contains('th-open')){
     show(false);button.focus();
    }
   };
   button.onclick=()=>{
    if(lead.classList.contains('th-open')){
     show(false);button.focus();return;
    }
    if(postal?.value&&!postal.reportValidity())return;
    if(!lead.dataset.edited){
     prepareLeadPostal(lead,leadPostalDigits(postal?.value));
     const group=app.querySelector('[data-tamao-filter][aria-pressed="true"]')?.dataset.tamaoFilter;
     if(!Object.values(state.cart||{}).some(q=>q>0)){
      for(const box of lead.querySelectorAll('[name="prelaunch-interest"]'))
       box.checked=(group==='gas'||group==='water')&&box.value===group;
     }
    }
    show(true);
    (lead.querySelector('#prelaunch-phone:enabled')||lead.querySelector('button.secondary'))?.focus({preventScroll:true});
    lead.scrollIntoView({block:'start',behavior:'instant'});
   };
  }
  if(prev?.leadFocus?.isConnected)prev.leadFocus.focus({preventScroll:true});
 }
 // Keep drafts and focus through a same-page price refresh only.
 globalThis.tamaoCaptureHome=app=>{
  const find=app.querySelector('#th-query');
  if(!find)return;
  const active=document.activeElement;
  const postal=app.querySelector('#home-address');
  const lead=app.querySelector('#early-access');
  return {scope:find.homeScope,lead,leadFocus:lead?.contains(active)?active:null,
   text:find.value,open:find.getAttribute('aria-expanded')==='true',zip:postal?.value,
   focus:active===find?'search':active===postal?'postal':'',caret:active?.selectionStart,
   noticeOpen:app.querySelector('.th-notice')?.open,
   conditions:app.querySelector('.th-conditions')?.open};
 };
 globalThis.tamaoBindHome=(app,prev)=>{
  const find=app.querySelector('#th-query');
  if(!find)return;
  const region=homeMarketRegion(),rt=globalThis.liveRuntime;
  find.homeScope=JSON.stringify([region.city,region.state,rt?.authGeneration,rt?.session?.user?.id]);
  if(prev?.scope!==find.homeScope)prev=null;
  const terms=app.querySelector('.th-conditions');
  if(prev?.conditions&&terms)terms.open=true;
  const local=app.querySelector('.th-local');
  if(local)local.onclick=()=>{
   const heading=app.querySelector('#th-service-title');
   heading?.focus({preventScroll:true});
   heading?.scrollIntoView({block:'start',behavior:'instant'});
  };
  const box=find.closest('.th-lookup'),pop=box.querySelector('.th-pop'),list=box.querySelector('#th-list');
  const status=box.querySelector('#th-status'),send=box.querySelector('#th-submit');
  const postal=app.querySelector('#home-address');
  const items=[...app.querySelectorAll('.home-discover-tile')].map(tile=>{
   const title=tile.dataset.name||tile.querySelector('strong').textContent,group=tile.dataset.tamaoDiscoverKind;
   const code=title.match(/(\d+)\s*kg/i)?.[1];
   const keywords=group==='gas'?'gas glp botijao cozinha p'+code+' '+code+'kg':group==='water'?'agua galao mineral bombona 20l':'';
   return entry(title,'',keywords,'Produto',()=>{
    homeFilterProducts(group);
    tile.focus({preventScroll:true});tile.scrollIntoView({block:'center'});
   });
  });
  let current=-1;
  function close(){
   pop.hidden=true;current=-1;find.removeAttribute('aria-activedescendant');
   find.setAttribute('aria-expanded','false');status.textContent='';
   send.setAttribute('aria-label','Ver sugestões');
  }
  function select(i,scroll=true){
   current=i;
   Array.from(list.children).forEach((el,j)=>el.setAttribute('aria-selected',String(j===i)));
   const el=list.children[i];
   if(el){
    find.setAttribute('aria-activedescendant',el.id);
    if(scroll)el.scrollIntoView({block:'nearest'});
   }else find.removeAttribute('aria-activedescendant');
  }
  function results(){
   const all=readDirectory(),query=find.value.trim(),tokens=words(query);
   const cep=postal&&/^\d{5}-?\d{3}$/.test(query);
   const suggestions=['/#professionals','/agenda/','/?servico=carro#professionals','/ferramentas/calcular-combustivel/','/ferramentas/criar-pagina/'];
   let rows;
   if(cep)rows=[entry('Usar como CEP de entrega','','','Produtos',()=>{
    postal.value=query;postal.dispatchEvent(new Event('input',{bubbles:true}));find.value='';postal.focus();
   })];
   else if(!query)rows=suggestions.map(url=>all.find(d=>d.url===url)).filter(Boolean);
   else if(!tokens.length)rows=/^grat/.test(normalize(query))?[all[0]]:[];
   else rows=[...items,...all].map(item=>({item,score:rank(item,tokens)}))
    .filter(d=>d.score).sort((a,b)=>b.score-a.score).slice(0,7).map(d=>d.item);
   const title=!query?'Acesso rápido':!rows.length?'Nada encontrado. Explore estas opções':rows.length===1?'1 opção':rows.length+' opções';
   const empty=!rows.length;
   if(empty)rows=all.slice(0,3);
   box.querySelector('#th-caption').textContent=title;
   list.replaceChildren(...rows.map((r,i)=>{
    const el=document.createElement(r.url?'a':'button');
    if(r.url)el.href=r.url;else el.type='button';
    el.setAttribute('role','option');el.tabIndex=-1;el.id='th-option-'+i;
    el.textContent=r.title;
    const kind=document.createElement('small');kind.textContent=r.type;el.append(kind);
    el.onmousedown=e=>e.preventDefault();
    el.onclick=()=>{close();r.action?.();};
    return el;
   }));
   pop.hidden=false;find.setAttribute('aria-expanded','true');status.textContent=title;
   send.setAttribute('aria-label',empty?'Editar busca':query?'Abrir primeira opção':'Ver sugestões');
   select(!empty&&query?0:-1,false);list.scrollTop=0;
  }
  find.onfocus=results;
  find.oninput=results;
  find.onclick=()=>{if(pop.hidden)results()};
  find.onkeydown=e=>{
   if(e.isComposing)return;
   if(e.key==='Escape'&&!pop.hidden){e.preventDefault();close();return}
   if(!['ArrowDown','ArrowUp','Enter'].includes(e.key))return;
   e.preventDefault();
   if(pop.hidden)results();
   const n=list.children.length;
   if(e.key==='Enter'){if(current>=0)list.children[current]?.click();return}
   select(e.key==='ArrowDown'?(current+1)%n:current<=0?n-1:current-1);
  };
  send.onmousedown=e=>e.preventDefault();
  send.onclick=()=>{
   if(!find.value.trim()||pop.hidden){find.focus();results();return}
   if(current>=0)list.children[current]?.click();else find.focus();
  };
  box.onfocusout=e=>{if(!box.contains(e.relatedTarget))close()};
  if(prev?.text)find.value=prev.text;
  if(prev?.zip&&postal){
   for(const field of app.querySelectorAll('.city-price-product-postal'))field.value=prev.zip;
  }
  bindCoverage(app,prev,postal,region);
  const field=prev?.focus==='search'?find:prev?.focus==='postal'?postal:null;
  if(field){
   field.focus({preventScroll:true});
   if(prev.caret!=null)field.setSelectionRange(prev.caret,prev.caret);
   if(!prev.open)close();
  }
 };
})();
