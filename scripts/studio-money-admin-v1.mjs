import {financeReference,reportCsv,validatePlan,costsFromFields,quoteBundle,toHundredths,kinds} from './studio-money-v1.mjs';

import {inspectItems,bestWholeDiscount,invalidCostFields,operationLines,itemCheckCsv,publicationLabels} from './studio-money-check-v1.mjs';
import {termLimits,invalidTermFields,reserveBound,readStudioDraft,createStudioReviewFile,readStudioReviewFile} from './studio-money-review-v1.mjs';

const brl=n=>n==null?'—':(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const micro=n=>n==null?'—':(n/1e8).toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:8});
const inputValue=n=>(n/100).toFixed(2).replace('.',',');
const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
function node(tag,text,attrs={}){
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
  return el;
}
function action(text,fn,style=''){
  const b=node('button',text,{type:'button',class:style});b.onclick=fn;return b;
}
function save(name,data,type){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=node('a',null,{href:url,download:name});document.body.append(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
function field(parent,label,name,attrs={}){
  const wrap=node('label',label),el=node('input',null,{name,...attrs});
  wrap.append(el);parent.append(wrap);return el;
}
function picker(parent,label,values){
  const wrap=node('label',label),el=node('select');
  for(const [value,title] of Object.entries(values))el.append(node('option',title,{value}));
  wrap.append(el);parent.append(wrap);return el;
}
const styles=':host{display:block;color:#162e27;margin:18px 0;font:15px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}*{box-sizing:border-box}h2,h3,h4,p{margin:0 0 9px}h2{font-size:clamp(23px,4vw,34px);line-height:1.14;letter-spacing:-.03em}small,p{color:#52695e}small{display:block}header{padding:22px;color:#fff;border-radius:18px;background:linear-gradient(115deg,#073528,#126048)}header p{color:#daf1e3;margin:10px 0 0}header small{font-weight:800;color:#f3d181;letter-spacing:.1em;margin-bottom:8px}.row{display:flex;gap:9px;flex-wrap:wrap;align-items:center;margin:12px 0}.stats,.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(185px,100%),1fr));margin:14px 0}.stats div,details,.box,article{background:#fff;border:1px solid #d7e4dc;border-radius:14px;padding:15px;min-width:0}details+details,article+article{margin-top:9px}.stats strong{display:block;color:#074934;font-size:24px}summary,label,b{font-weight:650}summary,button{cursor:pointer}summary{color:#09513d}label{display:block;min-width:0;font-size:14px}textarea,input,select,button{display:block;min-height:43px;border:1px solid #9cb4a8;border-radius:10px;background:white;color:#113b2c;padding:9px;font:inherit;max-width:100%}textarea,input,select{width:100%;margin-top:5px}button{font-weight:650;padding-inline:14px}button:hover,summary:hover{color:#157152}button.primary,button[aria-pressed=true]{background:#07563e;color:white;border-color:#07563e}button:disabled{opacity:.55;cursor:default}button:focus-visible,summary:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid #ce8f27;outline-offset:2px}.pass,.margin,.muted{border-radius:8px;padding:5px 9px;font-size:13px;font-weight:650;background:#e5f5eb;color:#0d593a}.margin{background:#fff0df;color:#853c0c}.muted{background:#eff3f1;color:#395446}.spread{justify-content:space-between}.sub{font-size:13px;letter-spacing:.04em;text-transform:uppercase;font-weight:700;color:#417260}.price{font-size:21px}.warn{color:#914117}article p{font-size:14px}a{color:#0a5c44}hr{border:0;border-top:1px solid #dce6df;margin:18px 0}textarea{resize:vertical}.terms{display:grid;gap:12px;margin-top:12px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;border-left:3px solid #167555;background:#f1f7f3;padding:14px;max-height:24rem;overflow:auto}summary+*{margin-top:12px}details h3{margin-top:16px}details small+label{margin-top:12px}';
const checkStyles='.check{margin:0 0 12px;border-top:4px solid #126048;padding:clamp(14px,2.2vw,24px)}.check h3{font-size:20px;letter-spacing:-.02em}.audit-grid,.signals{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(182px,100%),1fr));gap:10px;margin-block:12px}.audit-grid>div,.signals>div{padding:12px 14px;background:#f2f6f4;border-radius:10px;min-width:0}.audit-grid>div.done{background:#e5f5eb}.audit-grid strong{display:block;font-size:16px;color:#084937}.check .row{margin-bottom:0}.check [hidden]{display:none!important}.check #pending,.check #operations{border-top:1px solid #dce6df;padding-top:14px;margin-top:16px}.check #pending p{margin-top:12px}.check #pending button{font-size:14px}.check #operations b{font-size:14px}.signals>div{background:#f7f5ec}.check #operations small{line-height:1.45}.signals{grid-template-columns:repeat(4,minmax(0,1fr))}.signals .good{background:#e5f5eb;color:#0c5739}.signals .issue{background:#fff0df;color:#863806}@media(max-width:800px){.signals{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:530px){.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.stats div,.signals>div{padding:10px}.check .row button{flex:1 1 138px}.check .row button.primary{flex-basis:100%}.check #operations b{font-size:13px}.check #operations small{font-size:12px}}';
const labels={providerBps:'Tarifa variável (%)',fixed:'Tarifa fixa por Pix (R$)',taxBps:'Reserva tributária (%)',refundBps:'Reserva para estorno (%)',inviterBps:'Comissão da indicação (%)',minimum:'Margem mínima por item (R$)',extra:'Custo de um extra (R$)',planner:'Custo de um planejador (R$)',suite:'Custo de uma suíte (R$)'};
export function mountMoneyAdmin(host,{catalog,current,references=()=>({}),loadSeller=null,checkServer=null,release=[],saveFile=save}){
  if(!host?.isConnected||current?.()!==true||!Array.isArray(catalog)||!catalog.length)throw Error('ADMIN_REQUIRED');
  const frame=node('div');host.append(frame);
  const root=frame.attachShadow({mode:'open'});
  const head=node('header');
  head.append(node('small','TAMÃO STUDIO  /  COMERCIAL'),node('h2','Preços e rentabilidade'),node('p','Compra avulsa por Pix. As ferramentas gratuitas continuam abertas. Alterações neste painel servem para revisão e não iniciam cobranças.'));
  const stats=node('div',null,{class:'stats'});
  const report=node('p','',{role:'status','aria-live':'polite'});
  const params=node('details');params.append(node('summary','Custos e regras de distribuição'),
    node('p','Informe valores reais ou estimativas identificadas. A tarifa incide sobre a venda. A comissão e o fundo de 10% usam o líquido após tarifa. As reservas são calculadas sobre o bruto.'));
  const mode=picker(params,'Custo de cada categoria e margem mínima',{cash:'Em reais por produto',rate:'Em percentual do preço'});
  const sourceHint=node('p','');
  params.append(sourceHint);
  const fields=node('div',null,{class:'grid'}),inputs={};
  for(const [k,label] of Object.entries(labels))inputs[k]=field(fields,label,k,{inputmode:'decimal',maxlength:12,placeholder:'A informar'});
  const ref=field(params,'Fonte e data dos custos','reference',{maxlength:140,placeholder:'Identifique a referência, sem dados pessoais ou credenciais'});
  const resultStatus=node('p','Sem custos. A margem só aparece após o preenchimento.',{role:'status'});
  function unitLabels(){
    for(const k of ['extra','planner','suite','minimum']){
      inputs[k].parentElement.firstChild.textContent=mode.value==='rate'?labels[k].replace('(R$)','(%)'):labels[k];
    }
  }
  function useReferences(){
    if(!active())return;
    const source=references(),rates=financeReference(source.tariff,source.policy,source.studio);
    const hints=[];
    if(rates.providerBps!==undefined){
      inputs.providerBps.value=inputValue(rates.providerBps);inputs.fixed.value='0,00';
      hints.push('Pix do Admin · '+inputValue(rates.providerBps)+'% estimados');
    }
    if(rates.policy){
      mode.value='rate';unitLabels();
      for(const k of ['extra','planner','suite'])inputs[k].value=inputValue(rates.variable);
      inputs.minimum.value=inputValue(rates.minimum);
      hints.push('política econômica v'+rates.policy+' · custo e mínimo sobre o preço');
    }
    if(rates.inviterBps!==undefined){
      inputs.inviterBps.value=inputValue(rates.inviterBps);
      hints.push(rates.studioCommission?'comissão do Studio':'indicação geral como referência, sem ativar comissão no Studio');
    }
    ref.value=['Admin TAMÃO',rates.policy?'política v'+rates.policy:'',new Date().toLocaleDateString('pt-BR')].filter(Boolean).join(' · ');
    sourceHint.textContent=hints.length?hints.join(' · ')+'. Reservas não são presumidas.':'Referências indisponíveis nesta sessão. Nenhum percentual foi presumido.';
    recalc();
  }
  mode.addEventListener('change',()=>{
    for(const k of ['extra','planner','suite','minimum'])inputs[k].value='';
    unitLabels();recalc();
  });
  params.append(action('Recarregar referências do TAMÃO',()=>useReferences()),fields,resultStatus,
    node('a','Canal oficial de atendimento',{href:'https://tamao.com.br/#contact',target:'_blank',rel:'noopener noreferrer'}));
  const basket=node('details'),tierFields=node('div',null,{class:'grid'}),total=node('div');
  const d2=field(tierFields,'Desconto a partir de 2 itens (%)','two',{inputmode:'decimal',maxlength:6,placeholder:'Opcional'});
  const d5=field(tierFields,'Desconto a partir de 5 itens (%)','five',{inputmode:'decimal',maxlength:6,placeholder:'Opcional'});
  basket.append(node('summary','Estudar descontos progressivos'),node('p','Selecione itens no catálogo. O estudo considera uma única tarifa fixa e divide os centavos entre os itens. Nenhum desconto é publicado.'),tierFields,total);
  const filters=node('div',null,{class:'grid'});
  const query=field(filters,'Pesquisar produto','search',{type:'search',placeholder:'Nome, atividade ou recurso'});
  const group=picker(filters,'Categoria',{all:'Todas',...kinds});
  const view=picker(filters,'Exibir',{all:'Todos os itens',server:'Com gerador no servidor',pending:'Entrega pendente',selected:'Minha seleção',pass:'Atingem a margem',margin:'Abaixo da margem',blocked:'Impedimento na seleção',absent:'Sem termos na versão',different:'Divergem da revisão'});
  const count=node('p',null,{role:'status'}),cards=node('div'),pager=node('div',null,{class:'row spread'});
  let page=0,closed=false,costs=null,overrides={},chosen=new Set(),tiers=[],validTiers=true,revision=0;
  const active=()=>!closed&&frame.isConnected&&current()===true;
  function dispose(){if(closed)return;closed=true;revision++;clearTimeout(expiration);snapshot=null;reviewed.clear();chosen.clear();overrides={};costs=null;setTerms();preview.replaceChildren();root.replaceChildren();frame.remove();}
  function safe(fn){return (...args)=>{if(!active()){dispose();return;}try{return fn(...args);}catch(err){report.textContent=err.message;}};}
  const download=safe((...args)=>saveFile(...args));
  function values(){return Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value]));}
  function recalc(){
    if(!active()){dispose();return;}
    revision++;costs=null;validTiers=false;tiers=[];
    try{costs=costsFromFields(values(),mode.value==='rate');resultStatus.textContent='Estimativas atualizadas. Use os valores conciliados no extrato para conferir vendas reais.';}
    catch(err){resultStatus.textContent=err.message;}
    try{
      const low=toHundredths(d2.value||'0'),high=toHundredths(d5.value||d2.value||'0');
      if(high<low||high>=10000)throw Error();
      tiers=[{from:2,bps:low},{from:5,bps:high}];validTiers=true;
    }catch{}
    render();
  }
  function showBundle(){
    total.replaceChildren();
    if(!validTiers){total.append(node('p','Use descontos crescentes abaixo de 100%.',{class:'warn'}));return;}
    if(!costs||!chosen.size){total.append(node('p','Preencha os custos e selecione pelo menos um produto.'));return;}
    try{
      const q=quoteBundle(catalog,[...chosen],costs,overrides,tiers);
      total.append(node('b',q.lines.length+' itens · '+brl(q.subtotal)+' − '+brl(q.discount)+' = '+brl(q.total)),
        node('p','Tarifa estimada de '+brl(q.provider)+'. '+(q.passes?'Todos os itens atingem o mínimo.':'Há itens abaixo do mínimo.'),{class:q.passes?'pass':'margin'}));
      for(const line of q.lines){
        const p=catalog.find(p=>p.key===line.key);
        total.append(node('p',kinds[p.kind]+' · '+p.title+' · '+brl(line.grossCents)+' · margem '+micro(line.contributionMicrocents)));
      }
    }catch(e){total.append(node('p',e.message,{class:'warn'}));}
  }
  function render(){
    if(!active()){dispose();return;}
    invalidate();
    const rows=inspectItems(catalog,costs,overrides,releaseByKey,reviewed);
    recentRows=rows;drawCheck(rows);
    stats.replaceChildren();
    for(const [name,n] of [['Produtos tabelados',rows.length],['Com gerador no servidor',rows.filter(x=>x.p.delivery==='server').length],['Atingem a margem',costs?rows.filter(x=>x.v?.passes).length:'—'],['Selecionados',chosen.size]]){
      const card=node('div');card.append(node('small',name),node('strong',n));stats.append(card);
    }
    showBundle();
    const words=normalize(query.value).split(/\s+/);
    const matches=rows.filter(({p,v,publication})=>(group.value==='all'||p.kind===group.value)&&
      (view.value==='all'||p.delivery===view.value||view.value==='selected'&&chosen.has(p.key)||view.value==='pass'&&v?.passes||view.value==='margin'&&v&&!v.passes||
       (!chosen.size||chosen.has(p.key))&&(view.value==='blocked'&&(p.delivery!=='server'||v&&!v.passes)||
         (view.value==='absent'||view.value==='different')&&view.value===publication))&&
      words.every(w=>normalize(p.key+' '+p.title+' '+p.description).includes(w)));
    const pages=Math.max(1,Math.ceil(matches.length/8));page=Math.min(page,pages-1);
    count.textContent=matches.length+' resultados · página '+(page+1)+' de '+pages;
    cards.replaceChildren();
    for(const {p,v,publication,gap} of matches.slice(page*8,page*8+8)){
      const card=node('article'),heading=node('div',null,{class:'row spread'});
      heading.append(node('span',kinds[p.kind]+(p.durationDays?' · '+p.durationDays+' dias':''),{class:'sub'}),node('b',brl(p.cents),{class:'price'}));
      const tags=node('div',null,{class:'row'});
      tags.append(node('span',p.delivery==='server'?'Gerador disponível · exige oferta aprovada':'Aguardando entrega integrada',{class:'muted'}));
      tags.append(node('span',publicationLabels[publication],{class:publication==='different'?'margin':publication==='matched'?'pass':'muted'}));
      if(gap>0)tags.append(node('span','Faltam '+brl(gap)+' para a margem mínima',{class:'margin'}));
      if(v)tags.append(node('span',v.state==='fee'?'Tarifa acima do preço':(v.passes?'Margem ':'Abaixo do mínimo · ')+micro(v.contributionMicrocents),{class:v.passes?'pass':'margin'}));
      if(!v&&inputs.providerBps.value&&inputs.fixed.value){
        try{
          const rate=toHundredths(inputs.providerBps.value),fee=Math.ceil(p.cents*rate/10000)+toHundredths(inputs.fixed.value);
          if(rate<=10000&&fee<=p.cents)card.append(node('p','Pix estimado '+brl(fee)+' · líquido antes das demais deduções '+brl(p.cents-fee)));
        }catch{}
      }
      card.append(heading,node('h3',p.title.charAt(0).toUpperCase()+p.title.slice(1)),node('p',p.description),tags);
      if(!v&&(!inputs.taxBps.value.trim()||!inputs.refundBps.value.trim())){
        try{
          const limit=reserveBound(p,values(),mode.value==='rate',overrides);
          if(limit!=null)card.append(node('small',limit<0?'A margem já fica abaixo do mínimo antes das reservas.':
            'Limite estimado para a soma das duas reservas · '+brl(limit)+' por venda para manter a margem mínima. Nenhuma alíquota presumida.'));
        }catch{}
      }
      const details=node('details');details.append(node('summary','Custos do produto'));
      if(v&&v.netCents!==undefined){
        for(const [label,n] of [['Tarifa',brl(v.providerCents)],['Líquido',brl(v.netCents)],['Reserva tributária',brl(v.reserveTaxCents)],['Reserva de estorno',brl(v.reserveRefundCents)],['Custo variável',brl(v.variableCents)],['Comissão',brl(v.commissionCents)],['Fundo coletivo',micro(v.poolMicrocents)],['Margem após reservas',micro(v.contributionMicrocents)]]){
          const line=node('div',null,{class:'row spread'});line.append(node('span',label),node('b',n));details.append(line);
        }
      }
      const cost=field(details,'Custo individual em reais · em branco usa a categoria','cost-'+p.key,{inputmode:'decimal',maxlength:12});
      cost.value=Object.hasOwn(overrides,p.key)?inputValue(overrides[p.key]):'';
      const help=node('p','',{role:'status'});
      details.append(action('Aplicar custo',safe(()=>{
        try{if(cost.value.trim())overrides[p.key]=toHundredths(cost.value);else delete overrides[p.key];revision++;render();}
        catch(e){help.textContent=e.message;}
      })),help);
      const controls=node('div',null,{class:'row'});
      const select=action(chosen.has(p.key)?'Remover da seleção':'Selecionar',safe(()=>{
        chosen.has(p.key)?chosen.delete(p.key):chosen.add(p.key);revision++;render();
      }));
      select.setAttribute('aria-pressed',String(chosen.has(p.key)));controls.append(select);
      if(p.slug)controls.append(node('a','Abrir ferramenta gratuita',{href:'https://tamao.com.br/ferramentas/'+p.slug+'/',target:'_blank',rel:'noopener noreferrer'}));
      card.append(details,controls);cards.append(card);
    }
    const prev=action('Anterior',safe(()=>{page--;render();count.scrollIntoView({block:'nearest'});}));
    const next=action('Próxima',safe(()=>{page++;render();count.scrollIntoView({block:'nearest'});}));
    prev.disabled=page===0;next.disabled=page>=pages-1;
    pager.replaceChildren(prev,node('span',(page+1)+' / '+pages),next);
    allOnPage.onclick=safe(()=>{for(const {p} of matches)chosen.add(p.key);revision++;render();});
  }
  const preparation=node('details'),contact=node('div',null,{class:'grid'}),terms=node('div',null,{class:'terms'});
  const versions=node('div',null,{class:'grid'}),parts={};
  const sellerNote=node('p','',{role:'status'}),note=node('p','',{role:'status'}),preview=node('div');
  preparation.append(node('summary','Preparar ofertas e condições de venda'),
    node('p','Selecione os produtos no catálogo. Revise o texto que o comprador verá em cada compra avulsa. Descontos estudados à parte não entram na oferta.'),
    node('h3','Vendedor e atendimento'));
  const titles={seller:'Nome público do vendedor',support:'Contato de suporte',delivery:'Entrega e recuperação',privacy:'Privacidade e armazenamento',cancellation:'Cancelamento e reembolso',policyVersion:'Versão da política',termsVersion:'Versão dos termos'};
  for(const [key,label] of Object.entries(titles)){
    const attrs={maxlength:termLimits[key],autocomplete:'off'};
    if(['delivery','privacy','cancellation'].includes(key)){
      const wrap=node('label',label);
      parts[key]=node('textarea',null,{name:key,rows:3,...attrs});wrap.append(parts[key]);terms.append(wrap);
    }else parts[key]=field(key.endsWith('Version')?versions:contact,label,key,attrs);
  }
  const readTerms=()=>Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,v.value]));
  function setTerms(data){
    for(const [k,el] of Object.entries(parts))el.value=data?.[k]??'';
    sellerNote.textContent='';
  }
  let shown=-1;
  function invalidate(){
    if(shown===revision)return;
    preview.replaceChildren();note.textContent='';shown=revision;reviewed.clear();study.textContent='';
    if(view.value==='different')view.value=chosen.size?'selected':'all';
  }
  function editTerms(){const hadReview=reviewed.size>0;revision++;invalidate();if(hadReview)render();else drawCheck(recentRows);}
  for(const area of [contact,terms,versions])area.addEventListener('input',safe(editTerms));
  if(loadSeller){
    const useSeller=action('Usar cadastro do Clube',safe(async()=>{
      if(parts.seller.value.trim()&&parts.support.value.trim()){
        sellerNote.textContent='Os dois campos já estão preenchidos. Apague o que deseja substituir.';return;
      }
      const stamp=revision;useSeller.disabled=true;sellerNote.textContent='Consultando cadastro…';
      try{
        const data=await loadSeller();
        if(!active()||stamp!==revision)return;
        for(const k of ['seller','support'])if(!parts[k].value.trim())parts[k].value=data[k];
        editTerms();sellerNote.textContent='Campos em branco preenchidos com o cadastro do Clube. Confira se valem para o Studio.';
      }catch{
        if(active()&&stamp===revision)sellerNote.textContent='Cadastro indisponível. Confira os campos manualmente.';
      }finally{
        if(active()){
          useSeller.disabled=false;
          if(sellerNote.textContent==='Consultando cadastro…')sellerNote.textContent='Dados alterados durante a consulta. Confira os campos.';
        }
      }
    }));
    preparation.append(useSeller,sellerNote);
  }
  const useDelivery=action('Usar instruções de entrega',safe(()=>{
    if(parts.delivery.value.trim()){
      note.textContent='O campo Entrega já tem conteúdo. Seu texto foi preservado.';return;
    }
    parts.delivery.value='Após a confirmação do pagamento e a liberação do acesso, abra Minhas criações na conta usada na compra. Gere o pacote, faça o download e guarde uma cópia.';
    editTerms();parts.delivery.focus();
  }));
  const saveDraft=action('Salvar rascunho',safe(()=>{
    try{
      const draft=readStudioDraft({schema:'studio_preparo_v1',mode:mode.value,fields:values(),two:d2.value,five:d5.value,
        reference:ref.value,overrides,selected:[...chosen],details:readTerms()},catalog);
      download('tamao-rascunho.json',JSON.stringify(draft,null,2),'application/json');
      note.textContent='Rascunho salvo neste aparelho. Use Importar plano para continuar.';
    }catch{note.textContent='Confira os números e os textos do rascunho. Os valores podem ficar em branco.';}
  }));
  function currentPlan(){
    return validatePlan({schema:'studio_prices_v1',costs,tiers,overrides,selected:[...chosen],reference:ref.value.trim()},catalog);
  }
  function displayReview({file,result},stamp){
    if(!active()||stamp!==revision)return;
    const {rows,analysis}=result.review;
    reviewed.clear();for(const row of rows)reviewed.set(row.offer.productKey,row);
    render();
    const byKey=new Map(catalog.map(p=>[p.key,p]));
    const lowest=analysis.reduce((a,b)=>a.contributionMicrocents<=b.contributionMicrocents?a:b);
    preview.replaceChildren(node('hr'),node('h3',rows.length+(rows.length===1?' oferta':' ofertas')+' para conferência'),
      node('p','Menor margem estimada por venda · '+micro(lowest.contributionMicrocents)+' · '+byKey.get(lowest.productKey).title),
      node('small','SHA-256 da revisão · '+result.digest));
    const select=picker(preview,'Conferir condições por produto',Object.fromEntries(rows.map(({offer:o})=>{
      const p=byKey.get(o.productKey);return [p.key,kinds[p.kind]+' · '+p.title+' · '+brl(p.cents)];
    })));
    const body=node('pre',rows[0].text);
    const comparison=node('p','');
    const compare=()=>{
      const row=rows[select.selectedIndex];
      const item=recentRows.find(x=>x.p.key===row.offer.productKey);
      body.textContent=row.text;comparison.textContent=publicationLabels[item.publication];
    };
    select.onchange=safe(compare);compare();
    preview.append(comparison,body,action('Baixar revisão',safe(()=>{
      if(revision!==stamp)return;
      download('tamao-revisao.json',JSON.stringify(file,null,2),'application/json');
    }),'primary'));
    note.textContent='Confira os termos e guarde o arquivo privado. Nenhuma venda foi ativada.';
  }
  const reviewButton=action('Revisar ofertas',safe(async()=>{
    const stamp=revision,details=readTerms();
    const missing=[];
    if(!chosen.size)missing.push('seleção de produtos');
    for(const [k,v] of Object.entries(values()))if(!v.trim())missing.push(inputs[k].parentElement.firstChild.textContent);
    if(!ref.value.trim())missing.push('fonte e data dos custos');
    for(const [k,v] of Object.entries(details))if(!v.trim())missing.push(titles[k]);
    if(missing.length){note.textContent='Falta preencher ou conferir · '+missing.join(' · ');return;}
    if(!costs){note.textContent=resultStatus.textContent;return;}
    if(!validTiers){note.textContent='Revise os descontos ou deixe as duas faixas em branco.';return;}
    reviewButton.disabled=true;note.textContent='Conferindo preços, margens e condições…';
    try{
      const checked=await createStudioReviewFile(currentPlan(),details,catalog);
      displayReview(checked,stamp);
    }catch(e){
      if(!active()||stamp!==revision)return;
      const [code,key]=e.message.split(' ');
      const product=catalog.find(p=>p.key===key)?.title;
      note.textContent=({
        STUDIO_MARGIN_REQUIRED:'Margem mínima não atingida para '+product+'. Confira o custo ou retire o item da seleção.',
        STUDIO_FULFILLMENT_UNSUPPORTED:'Entrega indisponível para '+product+'.',
        STUDIO_TERMS_VERSION:'Use letras sem acentos, números, ponto, dois-pontos, hífen ou sublinhado nas versões.',
        STUDIO_TERMS_INCOMPLETE:'Confira o nome (5 caracteres), o contato (6) e os três textos (12 cada, no mínimo).',
        STUDIO_HASH_REQUIRED:'Abra o Admin em uma conexão HTTPS para conferir a revisão.'
      })[code]||'Confira os textos, os custos e as faixas de desconto.';
    }finally{if(active())reviewButton.disabled=false;}
  }),'primary');
  const controls=node('div',null,{class:'row'});controls.append(saveDraft,reviewButton);
  preparation.append(contact,node('h3','Condições para o comprador'),
    node('p','O preço, o prazo de recuperação e o modo de uso de cada pacote já entram no texto. Inclua apenas informações públicas.'),
    useDelivery,terms,versions,node('small','O rascunho aceita campos em branco. Os arquivos incluem custos e contatos. Guarde-os em local privado.'),
    controls,note,preview);
  let recentRows=[];
  const releaseByKey=new Map(release.map(row=>[row.key,row]));
  const reviewed=new Map();
  const check=node('section',null,{class:'box check','aria-label':'Conferência comercial'});
  const heading=node('h3','Conferência comercial');
  const lead=node('p',''),progress=node('div',null,{class:'audit-grid'}),nextStep=action('',()=>{},'primary');
  const checkActions=node('div',null,{class:'row'}),detailsBox=node('div',null,{id:'pending'});
  const listButton=action('Ver pendências',safe(()=>{
    detailsBox.hidden=!detailsBox.hidden;listButton.setAttribute('aria-expanded',String(!detailsBox.hidden));
    listButton.textContent=detailsBox.hidden?'Ver pendências':'Ocultar pendências';
  }));
  detailsBox.hidden=true;listButton.setAttribute('aria-controls','pending');listButton.setAttribute('aria-expanded','false');
  const serverBox=node('div',null,{id:'operations'}),serverHead=node('p','',{role:'status'});
  const signals=node('div',null,{class:'signals'});
  let snapshot=null,expiration=0;
  const refresh=action('Conferir servidor',safe(async()=>{
    if(refresh.disabled)return;
    refresh.disabled=true;serverBox.hidden=false;snapshot=null;clearTimeout(expiration);
    signals.replaceChildren();serverHead.textContent='Consultando o resumo do Studio e o recebedor central…';
    try{const data=await checkServer();if(active())snapshot=data;}
    catch{if(active())snapshot=null;}
    finally{if(active()){refresh.disabled=false;showOperation();}}
  }));
  serverBox.hidden=true;
  serverBox.append(serverHead,signals,node('small','Consulta válida por até 5 minutos. A confirmação do recebedor não autoriza vendas. A consulta preserva os valores do plano.'));
  function showOperation(){
    if(serverBox.hidden||refresh.disabled)return;
    clearTimeout(expiration);
    const now=Date.now();
    const times=[snapshot?.checkedAt,snapshot?.providerAt].filter(t=>Number.isSafeInteger(t)&&t>0&&t<=now&&now-t<300000);
    serverHead.textContent=times.length?'Dados da consulta · '+new Date(Math.min(...times)).toLocaleTimeString('pt-BR'):'Sem leitura válida. Confira novamente com a sessão ativa.';
    let rate=null;
    try{rate=toHundredths(inputs.inviterBps.value);}catch{}
    signals.replaceChildren();
    for(const [name,status] of operationLines(snapshot,rate,now)){
      const state=['Conferido','Ativo','Ativa'].includes(status)?'good':/difere|Revisar|Sem percentual/.test(status)?'issue':'';
      const item=node('div',null,{class:state});item.append(node('small',name),node('b',status));signals.append(item);
    }
    if(times.length)expiration=setTimeout(()=>{if(active())showOperation();else dispose();},Math.min(...times)+300001-now);
  }
  function openField(el,area){
    area.open=true;el.focus();el.scrollIntoView({block:'center'});
  }
  function showItems(filter){
    query.value='';group.value='all';view.value=filter;page=0;render();
    view.focus();count.scrollIntoView({block:'center'});
  }
  const all=action('Selecionar os '+catalog.length+' produtos',safe(()=>{
    chosen=new Set(catalog.map(p=>p.key));revision++;render();
  }));
  const exportCheck=action('Baixar diagnóstico CSV',safe(()=>{
    download('tamao-conferencia.csv',itemCheckCsv(inspectItems(catalog,costs,overrides,releaseByKey,reviewed),chosen),'text/csv;charset=utf-8');
  }));
  checkActions.append(nextStep,all,listButton);
  if(typeof checkServer==='function')checkActions.append(refresh);
  checkActions.append(exportCheck);
  check.append(heading,lead,progress,checkActions,detailsBox,serverBox);
  const study=node('p','',{role:'status'});
  const findDiscount=action('Calcular limite de desconto',safe(async()=>{
    if(findDiscount.disabled)return;
    if(!costs||chosen.size<2){study.textContent='Preencha os custos e selecione pelo menos dois produtos.';return;}
    const stamp=revision;
    findDiscount.disabled=true;study.textContent='Conferindo a margem de cada item…';
    try{
      const answer=await bestWholeDiscount(catalog,[...chosen],costs,{...overrides},()=>active()&&stamp===revision);
      if(!active()||stamp!==revision)return;
      study.textContent=!answer?'Nenhuma opção de 0% a 99% preserva o mínimo de todos os itens.':
        !answer.percent?'Somente a cesta sem desconto preserva o mínimo de todos os itens.':
        'Limite calculado para esta cesta · '+answer.percent+'% · economia de '+brl(answer.quote.discount)+
        ' · total de '+brl(answer.quote.total)+'. É uma estimativa com os custos informados. Nenhuma faixa foi alterada.';
    }catch{if(active()&&stamp===revision)study.textContent='Confira os custos e os itens da cesta.';}
    finally{if(active())findDiscount.disabled=false;}
  }));
  basket.insertBefore(node('small','O cálculo compara os descontos inteiros de 0% a 99% para a seleção exata, com uma tarifa fixa por cesta. O resultado não se aplica automaticamente a outras combinações.'),total);
  basket.insertBefore(findDiscount,total);basket.insertBefore(study,total);
  const checkScope=rows=>chosen.size?rows.filter(({p})=>chosen.has(p.key)):rows;
  function drawCheck(rows){
    const scope=checkScope(rows),ok=scope.filter(r=>r.eligible).length;
    const inVersion=scope.filter(r=>r.publication!=='absent').length;
    const different=scope.filter(r=>r.publication==='different').length;
    const matched=scope.filter(r=>r.publication==='matched').length;
    const failed=scope.filter(r=>r.p.delivery!=='server'||r.v&&!r.eligible);
    const costProblems=invalidCostFields(values(),mode.value==='rate');
    const termProblems=invalidTermFields(readTerms());
    const title=chosen.size?'Seleção · '+scope.length+' de '+catalog.length:'Catálogo completo · sem seleção';
    lead.textContent=title+'. A análise por venda usa o preço avulso. A lista de termos desta versão não confirma a aprovação no banco.';
    progress.replaceChildren();
    const stat=(label,value,ok)=>{
      const cell=node('div',null,{class:ok?'done':''});
      cell.append(node('small',label),node('strong',value));progress.append(cell);
    };
    stat('Margem e entrega',costs?ok+' de '+scope.length:'Conferir custos',ok===scope.length);
    stat('Com termos nesta versão',inVersion+' de '+scope.length,inVersion===scope.length);
    stat('Comparação com a revisão',!reviewed.size?'Ainda sem revisão':!inVersion?'Sem termos para comparar':
      matched+' iguais · '+different+' diferentes',matched===scope.length);
    const actions=[];
    const jump=(label,element,area)=>actions.push([label,()=>openField(element,area)]);
    if(!chosen.size)actions.push(['Escolher produtos',()=>showItems('all')]);
    for(const k of costProblems)jump('Conferir '+inputs[k].parentElement.firstChild.textContent,inputs[k],params);
    if(!ref.value.trim())jump('Informar fonte e data',ref,params);
    if(!validTiers)jump('Rever descontos',d2,basket);
    if(failed.length)actions.push(['Ver itens com impedimento ('+failed.length+')',()=>showItems('blocked')]);
    for(const k of termProblems)jump('Conferir '+titles[k],parts[k],preparation);
    if(!actions.length&&!reviewed.size){
      try{currentPlan();}catch{jump('Conferir descontos e seleção',d2,basket);}
    }
    if(different)actions.push(['Comparar divergências ('+different+')',()=>showItems('different')]);
    const first=actions[0]||(reviewed.size?['Abrir revisão',()=>openField(preview.querySelector('select'),preparation)]:['Revisar seleção',()=>{preparation.open=true;reviewButton.scrollIntoView({block:'center'});reviewButton.click();}]);
    nextStep.textContent=first[0].startsWith('Conferir ')?'Ir para '+first[0].slice(9):first[0];nextStep.onclick=safe(first[1]);
    all.hidden=chosen.size===catalog.length;
    detailsBox.replaceChildren(node('h4','Campos e produtos para conferir'));
    const jumps=node('div',null,{class:'row'});
    for(const [title,fn] of actions)jumps.append(action(title,safe(fn)));
    if(!actions.length)jumps.append(node('p',reviewed.size?'Revisão gerada. Confira o texto de cada produto.':'Campos completos. Gere a revisão para conferir as condições.'));
    detailsBox.append(jumps);
    if(inVersion<scope.length){
      detailsBox.append(node('p',(scope.length-inVersion)+' sem termos nesta versão. A revisão local não publica as ofertas.'),
        action('Listar sem termos',safe(()=>showItems('absent'))));
    }
    showOperation();
  }
  const actions=node('div',null,{class:'row'}),planFile=node('input',null,{type:'file',accept:'.json,application/json','aria-label':'Arquivo do plano'});
  planFile.hidden=true;planFile.style.display='none';
  const allOnPage=action('Selecionar resultados',()=>{});
  actions.append(action('Baixar tabela CSV',safe(()=>download('tamao-precos.csv',reportCsv(catalog,costs,overrides),'text/csv;charset=utf-8')),'primary'),
    action('Salvar plano',safe(()=>{
      if(!costs||!validTiers){report.textContent='Verifique os custos e as faixas de desconto antes de salvar.';return;}
      const plan=currentPlan();
      download('tamao-plano.json',JSON.stringify(plan,null,2),'application/json');
      report.textContent='Plano exportado para revisão. Os preços de venda continuam sob controle do servidor.';
    })),action('Importar plano',safe(()=>planFile.click())),planFile);
  planFile.onchange=async()=>{
    const file=planFile.files[0];planFile.value='';
    if(!file||!active())return;
    const stamp=++revision;render();
    try{
      if(file.size>200000)throw Error();
      const raw=JSON.parse(await file.text());
      if(!active()||revision!==stamp)return;
      if(raw?.schema==='studio_preparo_v1'){
        const draft=readStudioDraft(raw,catalog);
        mode.value=draft.mode;unitLabels();
        for(const [k,v] of Object.entries(draft.fields))inputs[k].value=v;
        d2.value=draft.two;d5.value=draft.five;ref.value=draft.reference;
        overrides=draft.overrides;chosen=new Set(draft.selected);page=0;
        setTerms(draft.details);preparation.open=true;
        sourceHint.textContent='Valores do rascunho. Verifique a origem e a data antes de revisar.';
        recalc();report.textContent='Rascunho carregado. Campos em branco ainda precisam de revisão.';return;
      }
      const checked=raw?.schema==='studio_revisao_v1'?await readStudioReviewFile(raw,catalog):null;
      const plan=validatePlan(checked?checked.file.plan:raw,catalog);
      if(!active()||revision!==stamp)return;
      if(plan.tiers.length!==2||plan.tiers[0].from!==2||plan.tiers[1].from!==5)throw Error();
      mode.value=plan.costs.percentage?'rate':'cash';unitLabels();
      sourceHint.textContent='Valores do plano importado. Confira a fonte e a data.';
      for(const [k,n] of Object.entries(plan.costs))if(inputs[k])inputs[k].value=inputValue(n);
      d2.value=inputValue(plan.tiers[0].bps);d5.value=inputValue(plan.tiers[1].bps);
      overrides=plan.overrides;chosen=new Set(plan.selected);ref.value=plan.reference;page=0;
      setTerms(checked?.file.details);recalc();
      if(checked){
        preparation.open=true;displayReview(checked,revision);report.textContent='Revisão conferida com o catálogo atual.';
      }else report.textContent='Plano carregado. Revise os custos e preencha as condições de venda.';
    }catch{if(active()&&stamp===revision)report.textContent='Arquivo incompatível. Os dados atuais foram mantidos.';}
  };
  for(const el of [params,basket])el.addEventListener('input',recalc);
  for(const el of [query,group,view])el.addEventListener('input',safe(()=>{page=0;render();}));
  const selection=node('div',null,{class:'row'});
  selection.append(allOnPage,action('Limpar seleção',safe(()=>{chosen.clear();revision++;render();})));
  root.append(node('style',styles+checkStyles),head,stats,check,params,basket,preparation,actions,report,node('small','Importar plano também aceita rascunhos e revisões. Salve antes de sair. O painel não armazena seus dados.'),node('hr'),node('h3','Catálogo de preços'),filters,selection,count,cards,pager);
  useReferences();
  return Object.freeze({dispose,sync(){if(!active())dispose();else showOperation();}});
}
