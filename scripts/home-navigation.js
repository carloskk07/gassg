// Included only in the official customer build. Search stays in the page.
;(()=>{
 const normalize=v=>String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 globalThis.tamaoNetworkSubmit=event=>{
  event.preventDefault();
  if(typeof globalThis.tamaoWelcomeRegister==='function')return globalThis.tamaoWelcomeRegister(event);
  event.currentTarget.querySelector('[data-welcome-signup-status]').textContent='Não foi possível carregar o acesso. Atualize a página e tente novamente.';
  return false;
 };
 globalThis.tamaoNetworkAccessMode=form=>{
  const signup=form.elements.access.value==='register';
  const profile=form.elements.profile;
  profile.disabled=profile.hidden=!signup;
  const send=form.elements.intent;
  send.value=signup?'register':'login';
  send.textContent=signup?'Criar conta e confirmar e-mail':'Receber link de acesso';
  form.querySelector('[data-welcome-signup-status]').textContent=signup?
   'Confirme seu cadastro pelo e-mail. O cadastro por si só não gera comissão.':
   'Abra o link no e-mail para acessar seus convites e seu extrato.';
 };
 const destinations=[
  ['Ferramentas grátis','/ferramentas/','studio ferramentas gratis gratuitas pdf imagens documentos'],
  ['Reforma tributária','/reforma-tributaria/','reforma tributaria impostos tributos 2027'],
  ['Profissionais','/#professionals','servicos profissional perto de mim contratar'],
  ['Agendar horário','/agenda/','agenda reservar horario agendamento reservas marcar horarios'],
  ['Minha agenda profissional','/agenda/?agenda=1&criar=1','criar configurar gerenciar abrir disponibilizar horarios receber reservas clientes profissional'],
  ['Caronas','/#rides','carona viagem procurar buscar encontrar pegar vaga'],
  ['Pedir uma moto','/?servico=moto#professionals','mototaxi moto taxi corrida'],
  ['Pedir um carro','/?servico=carro#professionals','taxi carro corrida motorista'],
  ['Pedir um frete','/?servico=fretes#professionals','frete carreto mudanca'],
  ['Pedir uma entrega','/?servico=entregas#professionals','motoboy entregas entregador'],
  ['Meus pedidos','/#tracking','pedido acompanhar rastrear status entrega meu pedido'],
  ['Clube TAMÃO','/#club','entrar conta clube cupom cupons desconto cashback'],
  ['Anunciar serviço','/#advertise','anuncio anuncios meus divulgar trabalho servico servicos cadastrar profissional autonomo prestar'],
  ['Cadastrar revenda','/#merchants','revenda negocio empresa vender revender'],
  ['Divulgar marca','/#sponsors','anunciar publicidade empresa propaganda marca patrocinador'],
  ['Minha Rede de indicações','/#refer','indicar amigos amigo pessoas convidar convite codigo indicacao link indicacoes rede extrato comissoes minha'],
  ['Simular benefícios da Rede','/#earn','simular calcular quanto ganho comissao indicacao regras fundo coletivo'],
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
 // Shared with public search and the advertisement form. Links contain only
 // a catalog key. The third column matches common endings in the public text search.
 const tradeWords=v=>normalize(v).replace(/\b(de|do|da)\b/g,' ').replace(/ +/g,' ').trim();
 const trades=[
  ['Eletricista','elétrica|instalação elétrica|eletricistas'],
  ['Encanador','hidráulica|encanamento|encanadores'],['Encanadora','','Encanador'],
  ['Pedreiro','obra|obras|alvenaria|pedreiros','Pedreir'],['Pedreira','','Pedreir'],
  ['Pintor','pintura|pintura residencial|pintores'],['Pintora','','Pintor'],
  ['Diarista','diaristas|limpeza|faxina'],['Faxineira','','Faxineir'],
  ['Jardineiro','jardim|jardinagem|jardineiros','Jardineir'],['Jardineira','','Jardineir'],
  ['Barbeiro','barbearia|barba|barbeiros','Barbeir'],
  ['Cabeleireira','salão de beleza|corte de cabelo','Cabeleireir'],['Cabeleireiro','','Cabeleireir'],
  ['Manicure','unhas|manicures'],['Pedicure'],['Maquiadora','maquiagem','Maquiador'],
  ['Costureira','costura|ajuste de roupas','Costureir'],['Chaveiro','chaveiros|chaveiro 24h','Chaveir'],
  ['Marceneiro','marcenaria|móveis sob medida','Marceneir'],['Carpinteiro','carpintaria','Carpinteir'],
  ['Serralheiro','serralheria','Serralheir'],['Vidraceiro','vidraçaria','Vidraceir'],
  ['Montador de móveis','montagem de móveis','Montador de m'],
  ['Técnico em refrigeração','refrigeração|conserto de geladeira|técnico de geladeira','Refrigeraç'],
  ['Técnico de ar-condicionado','ar condicionado|instalação de ar condicionado|limpeza de ar condicionado','Ar-condicionado'],
  ['Técnico de informática','informática|conserto de computador|conserto de notebook','Informática'],
  ['Mecânico','mecânica|oficina mecânica','Mecânic'],['Borracheiro','borracharia','Borracheir'],
  ['Fotógrafo','fotografia','Fotógraf'],['Fotógrafa','','Fotógraf'],
  ['Babá'],['Cuidador de idosos','cuidador','Cuidador'],['Cuidadora de idosos','cuidadora','Cuidador'],
  ['Confeiteira','confeitaria|bolo de aniversário','Confeiteir']
 ].map(([name,aliases='',query=name])=>Object.freeze({
  key:normalize(name).replaceAll(' ','-'),name,query,
  terms:Object.freeze([name,...aliases.split('|').filter(Boolean)].map(tradeWords))
 }));
 globalThis.tamaoLocalTrades=Object.freeze(trades);
 // Same-tab navigation only. Never copy the search box, CEP or an address into a link.
 globalThis.tamaoPlanAgenda=(event,region,trade,haircut=false)=>{
  if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.button>0)return;
  const city=String(region?.city||'').trim().replace(/ +/g,' ');
  const job=trades.includes(trade)?trade:null;
  const cut=haircut&&job?.key==='cabeleireira';
  const area=/^[\p{L}\p{M} .'-]{2,50}$/u.test(city)?city:'';
  const state=/^[A-Z]{2}$/.test(region?.state)?region.state:'';
  try{
   sessionStorage.setItem('tamao-agenda-search-v1',JSON.stringify({
    at:Date.now(),city:area,state,name:cut?'Corte de cabelo':job?.name||'',
    term:cut?'Corte cabelo':job?.key==='barbeiro'?'Barbe':job?.query||'',key:job?.key||''
   }));
  }catch{
   event.preventDefault();
   location.assign('/agenda/#buscar');
  }
 };
 globalThis.tamaoTradeForTerm=term=>{
  const text=tradeWords(term);
  return trades.find(t=>t.terms.includes(text));
 };
 const offer=/\b(sou|anunciar|anuncio|divulgar|ofereco|oferecer|cadastrar|cadastro|trabalho|trabalhar|faco|presto)\b/;
 const tradePhrase=q=>tradeWords(q).replace(/\b(quero|um|uma|por|estou|procuro|procurar|procurando|buscar|encontrar|preciso|contratar|como|com|meus?|servicos?|perto|mim|na|minha|cidade|regiao|aqui|orcamento|bom|boa|me)\b/g,' ')
   .split(' ').filter(word=>word&&!offer.test(word)).join(' ');
 function localTradeRegion(query){
  // Resolve the entire occupation first, including "técnico em refrigeração".
  const match=String(query).trim().replace(/\s+/g,' ').match(/^(.{2,110}) em (.{2,58}?)\??$/iu);
  if(!match)return;
  const q=normalize(match[1]),trade=globalThis.tamaoTradeForTerm(tradePhrase(q));
  if(!trade||offer.test(q))return;
  const region=match[2].match(/^(.+?)(?:\s*[-/,]\s*|\s+)(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/i);
  const city=(region?.[1]||match[2]).trim(),state=region?.[2].toUpperCase()||'';
  if(!/^\p{L}[\p{L}\p{M} .'-]{1,49}$/u.test(city)||
     /^(casa|domicilio|minha |meu |residencia|apartamento|condominio|bairro|rua|avenida|travessa|estrada|tempo |geral|toda |todo |urgencia|horario|plantao|promocao)\b/.test(normalize(city)))return;
  return {trade,city,state};
 }
 function localPlace(query){
  const place=localTradeRegion(query);
  if(!place)return;
  const {trade,city,state}=place;
  const label=trade.name+' em '+city+(state?' / '+state:'');
  return [entry(label,'/?servico='+trade.key+'#professionals','','Encontrar',event=>{
   if(event?.defaultPrevented||event?.ctrlKey||event?.metaKey||event?.shiftKey||event?.altKey||event?.button>0)return;
   // Use the same one-shot city handoff as Agenda. Do not put the query into the URL.
   try{sessionStorage.setItem('tamao-professionals-search-v1',JSON.stringify({
    city,state,service:trade.key,at:Date.now()
   }))}catch{}
  })];
 }
 function bookingChoice(query){
  // Match an explicit booking request before ranking individual words.
  const request=String(query).trim().replace(/\s+/g,' ').match(/^(?:(?:eu )?(?:quero|preciso|gostaria de|vou) )?(?:agendar|marcar|reservar|agendamento|agenda|hor[áa]rios?)(?: (?:um |uma )?(?:hor[áa]rio|atendimento|consulta|vaga))? (.+)$/iu);
  if(!request)return;
  const subject=request[1].replace(/^(?:(?:para|com|no|na|de|do|da|o|a|um|uma) )+/iu,'');
  const place=localTradeRegion(subject);
  const trade=place?.trade||globalThis.tamaoTradeForTerm(subject);
  if(!trade)return;
  const where=place?' em '+place.city+(place.state?' / '+place.state:''):'';
  // Haircuts are also offered by barbers. Match the service in public descriptions.
  const haircut=trade.key==='cabeleireira'&&/^corte (de )?cabelo( em |$)/.test(normalize(subject));
  const choice=entry((haircut?'Corte de cabelo':trade.name)+where,'/agenda/','','Agendar');
  choice.booking={trade,region:place,haircut};
  return [choice];
 }
 function localChoices(q){
  const vendor=offer.test(q);
  const phrase=tradePhrase(q);
  if(!phrase)return;
  const exact=globalThis.tamaoTradeForTerm(phrase);
  const matches=exact?[exact]:phrase.length>=4?trades.filter(t=>t.terms.some(w=>w.startsWith(phrase))).slice(0,3):[];
  if(!matches.length)return;
  const options=matches.map(t=>entry(t.name,'/?servico='+t.key+'#professionals','','Encontrar'));
  const postings=matches.map(t=>entry('Anunciar como '+t.name.toLowerCase(),'/?anunciar='+t.key+'#advertise','','Oferecer'));
  return vendor?postings.concat(options):options.concat(postings);
 }
 // Keep the buyer and provider paths distinct even for the same noun.
 // Resolve only to known links, never reflect a search term into an address.
 function participation(query,all,openWork){
  const q=normalize(query).trim(),find=url=>all.find(item=>item.url===url);
  const share=find('/#refer');
  const book=find('/agenda/'),manage=find('/agenda/?agenda=1&criar=1');
  const mine=entry('Minhas reservas e listas de espera','/agenda/#minha-agenda','','Agenda');
  if(/^(?:abrir |ver |acessar |consultar )?minha agenda$/.test(q))return [mine,manage];
  if(/^(?:(?:ver|abrir|consultar|acompanhar|acessar|conferir) )?(?:(?:minhas?|meus?) )?(?:reservas?|agendamentos? (?:confirmados?|marcados?)|listas? de espera|fila de espera)$/.test(q)||
     /^(?:(?:ver|consultar|conferir) )?meus? (?:agendamentos?|horarios?)$/.test(q)||
     /^(?:(?:quero|preciso|como) )?(?:reagendar|remarcar|desmarcar|cancelar|alterar|mudar)(?: (?:a |o |minha |meu )?(?:reserva|horario|agendamento|consulta))?$/.test(q)||
     /^(?:sair|me retirar) da (?:lista|fila) de espera$/.test(q))return [mine];
  if(/\b(minha agenda|agenda (profissional|do meu negocio|de atendimento)|receber (reservas|agendamentos)|abrir horarios)\b/.test(q)||
    /\b(criar|configurar|gerenciar|montar|organizar|abrir|divulgar|publicar|cadastrar)\b.*\bagenda\b/.test(q))
   return [manage,book];
  if(/^(agenda|agendar|agendamento|agendamentos|horarios?)$/.test(q))return [book,manage];
  const ads=find('/#sponsors'),shop=find('/#merchants');
  if(/\b(anunciar|divulgar|promover|publicidade|anuncio|propaganda)\b.*\b(marca|loja|empresa|negocio|comercio|revenda|produtos?)\b/.test(q)||
    /^(tamao ads|publicidade( local| no tamao)?|patrocinio|minhas campanhas|(como |quanto custa )?anunciar no tamao)$/.test(q))
   return [ads];
  if(/^(ja sou parceiro|minha revenda|portal (do parceiro|das revendas))$/.test(q)||
     /\b(painel|acessar|entrar|portal)\b.*\brevendas?\b/.test(q))
   return typeof globalThis.openMerchantPortal==='function'?
    [entry('Acessar painel da revenda','','','Parceiro',()=>globalThis.openMerchantPortal()),shop]:[shop];
  if(/\b(taxas?|pacotes?|cadastro|cadastrar|abrir|ser|sou)\b.*\brevendas?\b/.test(q)||q==='quero revender')
   return [shop];
  if(/\b(meus? anuncios?|minhas? caronas?)$/.test(q)||
    /^(acompanhar|corrigir|editar|pausar|gerenciar) anuncios?$|^(alterar|atualizar) vagas( da carona)?$/.test(q))
   return [entry('Meus anúncios','/?anunciar=meus-anuncios#advertise','','Acompanhar')];
  if(/\bcaronas?\b/.test(q)){
   if(/\b(anunciar|divulgar|ofereco|oferecer|publicar|cadastrar|dar|dou|tenho vagas?|levar passageiros|trabalhar)\b/.test(q))
    return [entry('Oferecer carona','/?anunciar=carona#advertise','','Anunciar')];
   const day=/\bhoje$/.test(q)?'today':/\bamanha$/.test(q)&&!q.endsWith('depois de amanha')?'tomorrow':'';
   const route=!/\b(rua|avenida|bairro|trabalho|casa|depois de amanha)\b/.test(q)&&query.replace(/\s+/g,' ').replace(/ (hoje|amanh[ãa])\??$/i,'')
    .match(/\bcaronas? de ([\p{L}\p{M}' -]{2,50}?) (?:para|pra) ([\p{L}\p{M}' -]{2,50})\??$/iu);
   if(!day&&!route)return [find('/#rides')];
   const origin=route?.[1]||'',destination=route?.[2]||'';
   const title=(route?origin+' → '+destination:'Caronas')+(day==='today'?' hoje':day?' amanhã':'');
   return [entry(title,'','','Buscar',()=>{
    globalThis.tamaoRideSearch={origin,destination,day,at:Date.now()};
    go('rides');
   })];
  }
  const local=bookingChoice(query)||localPlace(query)||localChoices(q);
  if(local)return local;
  if(/\b(vender|revender|revenda)\b.*\b(gas|agua|lenha|carvao|gelo|produtos|botijao)\b/.test(q))return [find('/#merchants')];
  if(/\b(ganhar dinheiro|renda extra|ganhar uma renda|trabalhar|quero trabalho|como ganhar)\b/.test(q)&&
    !/\b(moto|mototaxi|mototaxista|carro|motorista|taxi|taxista|fretes?|carretos?|entregas?|entregador|motoboy|caronas?)\b/.test(q))
   return [entry('Oferecer serviços ou carona','','','Trabalho',openWork),share,find('/#merchants')];
  if(/\b(ser|sou|trabalho|trabalhar|anunciar|ofereco|oferecer|divulgar|prestar|cadastrar|dirigir|(?:fazer|faco) (?:entregas?|fretes?|carretos?|mudancas?)|levar passageiros)\b/.test(q)){
   if(/\b(motoboy|entregas?|entregador|entregadora)\b/.test(q))return [entry('Fazer entregas','/?anunciar=entregas#advertise','','Anunciar')];
   if(/\b(fretes?|carretos?|mudancas?)\b/.test(q))return [entry('Oferecer fretes e mudanças','/?anunciar=fretes#advertise','','Anunciar')];
   if(/\blevar passageiros\b/.test(q))return [entry('Oferecer carona','/?anunciar=carona#advertise','','Anunciar')];
   if(/\b(moto|mototaxi|mototaxista)\b/.test(q))return [entry('Trabalhar com mototáxi','/?anunciar=moto#advertise','','Anunciar')];
   if(/\b(carro|taxista|motorista|taxi|dirigir)\b/.test(q))return [entry('Dirigir carro ou táxi','/?anunciar=carro#advertise','','Anunciar')];
   if(/\b(servicos?|profissional|autonom[oa]|trabalho)\b/.test(q))return [find('/#advertise')];
  }
  const transport=q.replace(/^(?:(?:eu|quero|preciso|procuro|buscar|procurar|encontrar|contratar|pedir|chamar|uma?|de|servico|corrida) )+/,'')
   .replace(/ (agora|hoje|perto de mim)$/,'');
  const key=/^(moto|moto taxi|mototaxi|mototaxista)$/.test(transport)?'moto':
   /^(taxi|taxista|carro|motorista)$/.test(transport)?'carro':
   /^(fretes?|carretos?|mudancas?)$/.test(transport)?'fretes':
   /^(motoboy|entregadora?|entregas?)$/.test(transport)?'entregas':'';
  if(key)return [find('/?servico='+key+'#professionals')];
  if(/^(meu link|meu convite|minha rede|meus indicados)$/.test(q))return [share,find('/ferramentas/criar-link-na-bio/')].filter(Boolean);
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
   workOpen:app.querySelector('#th-work')?.open,
   workFocus:active?.closest?.('#th-work')?active.getAttribute('href')||'summary':'',
   noticeOpen:app.querySelector('.th-notice')?.open,
   conditions:app.querySelector('.th-conditions')?.open};
 };
 globalThis.tamaoBindHome=(app,prev)=>{
  const find=app.querySelector('#th-query');
  if(!find)return;
  const region=homeMarketRegion(),rt=globalThis.liveRuntime;
  const plan=(e,booking)=>globalThis.tamaoPlanAgenda(e,booking?.region||
   (['chosen','confirmed'].includes(region.origin)?region:null),booking?.trade,booking?.haircut);
  const agenda=app.querySelector('.th-feature a[href="/agenda/"]');
  if(agenda)agenda.onclick=plan;
  find.homeScope=JSON.stringify([region.city,region.state,rt?.authGeneration,rt?.session?.user?.id]);
  if(prev?.scope!==find.homeScope)prev=null;
  const work=app.querySelector('#th-work');
  if(work&&prev?.workOpen)work.open=true;
  if(work&&prev?.workFocus)[...work.querySelectorAll('summary,a')].find(n=>(n.getAttribute('href')||'summary')===prev.workFocus)?.focus({preventScroll:true});
  function openWork(){
   if(!work)return;
   work.open=true;
   work.querySelector('summary').focus({preventScroll:true});
   work.scrollIntoView({block:'start',behavior:'instant'});
  }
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
   else rows=participation(query,all,openWork)||[...items,...all].map(item=>({item,score:rank(item,tokens)}))
    .filter(d=>d.score).sort((a,b)=>b.score-a.score).slice(0,7).map(d=>d.item);
   const title=!query?'Acesso rápido':!rows.length?'Nada encontrado. Explore estas opções':rows.length===1?'1 opção':rows.length+' opções';
   const empty=!rows.length;
   if(empty)rows=['/#professionals','/ferramentas/','/#advertise'].map(url=>all.find(d=>d.url===url));
   box.querySelector('#th-caption').textContent=title;
   list.replaceChildren(...rows.map((r,i)=>{
    const el=document.createElement(r.url?'a':'button');
    if(r.url)el.href=r.url;else el.type='button';
    el.setAttribute('role','option');el.tabIndex=-1;el.id='th-option-'+i;
    el.textContent=r.title;
    const kind=document.createElement('small');kind.textContent=r.type;el.append(kind);
    el.onmousedown=e=>e.preventDefault();
    el.onclick=e=>{if(r.url==='/agenda/')plan(e,r.booking);close();r.action?.(e);};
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
