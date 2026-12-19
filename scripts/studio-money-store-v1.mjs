// Authenticated storefront. A release index can restrict the visible products;
// only the authenticated catalog and canonical receipt can enable a purchase.
import {mountOrderTools} from './studio-order-help-v1.mjs';
import {mountStudioSectorHistory} from './studio-sector-history-recovery-candidate-v1.mjs';
import {mountStudioSectorPurchase} from './studio-sector-purchase-journey-candidate-v1.mjs';
import {prepareStudioPurchaseSnapshot} from './studio-sector-purchase-snapshot-candidate-v1.mjs';
import {mountStudioBusinessKitCandidate} from './studio-business-kit-workspace-candidate-v1.mjs';
import {mountStudioSpecializedKitsCandidate} from './studio-specialized-kits-workspace-candidate-v1.mjs';
import {STUDIO_SPECIALIZED_KITS} from './studio-specialized-kits-candidate-v1.mjs';
import {studioSectorDeliverySpec,STUDIO_OFFLINE_PACKAGES} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';

const identity=a=>a?.verified===true&&typeof a.id==='string'&&/^[0-9a-f-]{36}$/.test(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey?JSON.stringify([a.id,a.sessionKey]):'';
const el=(tag,text,cls='')=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;n.className=cls;return n;};
const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
const inactive=Object.freeze({mounted:false,refresh(){},hasUnsaved:()=>false,dispose(){}});
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function mountStudioMoneyStore(root,{enabled=false,available,currentAccount,liveInvoke,submitSupport,confirmDiscard=()=>false,
 confirmAction=message=>confirm(message),index=[],loadQr,copyText,save,mountBundle}={}){
  const initial=identity(currentAccount?.());
  if(enabled!==true||!root?.isConnected||!initial||available?.()!==true||typeof liveInvoke!=='function'||!Array.isArray(index)||!index.length||index.length>100+STUDIO_OFFLINE_PACKAGES.length)return inactive;
  const accepted=new Map();
  for(const item of index){
    const s=studioSectorDeliverySpec(item?.key);
    if(!s||s.kind==='campaign'||accepted.has(item.key)||!/^[a-f0-9]{64}$/.test(item.digest)||
      !/^[0-9a-f-]{36}$/.test(item.id)||item.days!==30||(s.kind==='extra'?![190,290,390,490].includes(item.cents):item.cents!==(s.kind==='suite'?590:290)))return inactive;
    accepted.set(item.key,Object.freeze({...item,spec:s}));
  }
  const shell=el('section',null,'bk-shell'),hero=el('header',null,'bk-hero'),choice=el('section',null,'bk-panel');
  hero.append(el('p','TAMÃO STUDIO · PACOTES PROFISSIONAIS','bk-kicker'),el('h2','Ferramentas e pacotes profissionais'),
    el('p','Escolha um extra para usar no seu aparelho ou prepare um pacote da sua empresa. Confira as condições antes de pagar. Compra única por Pix, sem renovação.'));
  const search=el('input'),list=el('select'),label=el('label','Pesquisar ferramenta ou atividade'),product=el('label','Pacote'),description=el('p');
  search.type='search';search.placeholder='Ex. custos, agenda ou laboratório';label.append(search);product.append(list);
  const editor=el('div'),pay=el('div'),notice=el('p'),history=el('div'),historyBox=el('section',null,'bk-panel');
  notice.setAttribute('role','status');historyBox.append(el('h2','Minhas compras'),el('p','Consulte a situação de um pedido ou recupere os arquivos já gerados.'),history);
  // A direct visit leads with the selected product. Searching the entire
  // catalog remains optional and never starts a purchase.
  const picker=el('div',null,'bk-picker');
  picker.append(label,product);choice.classList.add('bk-choice');
  const switcher=button('Trocar de pacote',()=>{
    if(!current())return;
    picker.hidden=false;switcher.hidden=true;hero.replaceChildren(...normalHero);
    shell.classList.remove('bk-direct');search.focus();
  });
  const normalHero=Array.from(hero.children);
  switcher.hidden=true;
  function spotlight(row){
    const profile=row.spec.kind==='extra'?row.spec:STUDIO_SPECIALIZED_KITS.find(p=>p.id===row.spec.sector);
    if(!profile)return;
    const type={extra:'EXTRA',suite:'SUÍTE',planner:'PLANEJADOR'}[row.spec.kind];
    const price='R$ '+(row.cents/100).toFixed(2).replace('.',',');
    hero.replaceChildren(el('p','STUDIO PREMIUM · '+type,'bk-kicker'),el('h2',profile.title),
      el('p',price+' · Pix único · Sem assinatura','bk-price'));
    shell.classList.add('bk-direct');picker.hidden=true;switcher.hidden=false;
  }
  let closed=false,dirty=false,epoch=0,editorHandle=null,purchase=null,orders=null,selected=null,frozen=null,bundle=null;
  const current=()=>!closed&&root.isConnected&&shell.isConnected&&available()===true&&identity(currentAccount())===initial;
  const account=()=>current()?currentAccount():null;
  const busy=()=>purchase?.hasUnsaved()===true;
  const currentPrice=()=>accepted.get(list.value);
  function change(){
    const row=currentPrice(),profile=row&&STUDIO_SPECIALIZED_KITS.find(p=>p.id===row.spec.sector);
    const extra=row?.spec.kind==='extra';
    start.textContent=extra?'Ver condições do extra':'Preparar meu pacote';
    if(extra){
      description.textContent=row.spec.description.replace(/[.]+$/,'')+'. Baixe o ZIP em Minhas compras, extraia os arquivos e abra o HTML. Funciona mesmo sem internet.';
      start.disabled=false;return;
    }
    description.textContent=profile?(row.spec.kind==='planner'?'Relatório e planilha de planejamento. ':'Quatro pacotes e um guia. ')+profile.task+'. Confira a prévia antes de pagar.':'Nenhum pacote corresponde à busca.';
    start.disabled=!profile;
  }
  function filter(){
    const words=fold(search.value).split(/\s+/);
    list.replaceChildren();
    for(const {spec:s,cents} of accepted.values()){
      const profile=s.kind==='extra'?{title:s.title,task:s.description}:STUDIO_SPECIALIZED_KITS.find(p=>p.id===s.sector);
      if(!profile)continue;
      const name=(s.kind==='extra'?'Extra':s.kind==='suite'?'Suíte':'Planejador')+' · '+profile.title;
      if(!words.every(w=>fold(name+' '+profile.task).includes(w)))continue;
      const option=el('option',name+' · '+(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}));
      option.value=s.productKey;list.append(option);
    }
    change();
  }
  function clearPurchase(){
    epoch++;purchase?.dispose();purchase=null;frozen=null;pay.replaceChildren();editor.inert=false;
  }
  function dispose(){
    if(closed)return;closed=true;clearPurchase();editorHandle?.dispose();orders?.dispose();bundle?.dispose();shell.remove();
  }
  const unavailable=()=>{throw Error('STUDIO_ORDER_UNAVAILABLE');};
  async function review(kind,input,lease){
    if(!current()||!selected||lease.current()!==true||busy())return unavailable();
    clearPurchase();
    const stamp=epoch,row=selected;
    const offline=row.spec.kind==='extra';
    const snapshot=offline?Object.freeze({productKey:row.key,input:Object.freeze({tool:row.spec.sector})}):await prepareStudioPurchaseSnapshot(kind,input);
    if(!current()||stamp!==epoch||lease.current()!==true||row.key!==snapshot.productKey)return unavailable();
    frozen=snapshot;
    const active=()=>current()&&epoch===stamp&&selected===row&&frozen===snapshot;
    const host=el('div');
    const back=button(offline?'Voltar à lista':'Voltar à edição',()=>{
      if(!active())return;
      if(busy()){notice.textContent='Já existe um pedido em andamento. Consulte o pagamento ou recupere o pedido atual.';return;}
      clearPurchase();notice.textContent=offline?'Selecione outro produto.':'Edição liberada. Confira os dados novamente antes de comprar.';
    });
    const info=el('p',offline?'O pedido identifica a ferramenta. Os dados que você digitar ao usá-la ficam no aparelho. Você pode recuperar o mesmo arquivo por 30 dias após a liberação.':'A compra usa a versão que você conferiu. Os dados de criação só serão enviados quando você autorizar a geração privada.');
    pay.append(info,back);
    if(bundle?.mounted){
      const add=button('Adicionar material à compra agrupada',()=>{
        if(!active()||busy())return;
        const title=row.spec.title||STUDIO_SPECIALIZED_KITS.find(p=>p.id===row.spec.sector)?.title||row.key;
        if(bundle.add(snapshot,title)){clearPurchase();notice.textContent='Material adicionado à compra agrupada.';}
        else notice.textContent='Conclua a lista agrupada atual antes de adicionar outro material.';
      });
      pay.append(add);
    }
    pay.append(host);editor.inert=true;
    const invoke=async(name,body,options)=>{
      const guard=()=>active()&&options?.sessionGuard?.()===true;
      if(!guard()||name!=='studio-sector-commerce')return unavailable();
      if(['catalog','intent'].includes(body.action)&&body.productKey!==row.key)return unavailable();
      if(body.action==='intent'&&(body.offerId!==row.id||body.approvalSha256!==row.digest||body.grossCents!==row.cents||body.durationDays!==row.days||body.termsAccepted!==true))return unavailable();
      if(body.action==='deliver'&&(body.consent!==true||JSON.stringify(body.input)!==JSON.stringify(snapshot.input)))return unavailable();
      const response=await liveInvoke(name,structuredClone(body),{sessionGuard:guard});
      if(!guard())return unavailable();
      if(body.action==='catalog'&&response?.offer&&(response.offer.id!==row.id||response.offer.grossCents!==row.cents||response.offer.durationDays!==row.days||response.terms?.sha256!==row.digest))return unavailable();
      return response;
    };
    try{
      purchase=mountStudioSectorPurchase(host,{enabled:true,issuanceEnabled:true,loadOnOpen:true,productKey:row.key,available:active,currentAccount:account,
        liveInvoke:invoke,requestId:()=>crypto.randomUUID(),confirmAction:msg=>active()&&confirmAction(msg)===true&&active(),
        getValidatedInput:()=>active()?structuredClone(snapshot.input):unavailable(),save,copyText,loadQr});
      if(!purchase.mounted)return unavailable();
      pay.scrollIntoView({block:'nearest'});
    }catch(e){if(active())clearPurchase();throw e;}
  }
  function open(){
    if(!current()){dispose();return;}
    const row=currentPrice();if(!row)return;
    if(busy()){notice.textContent='Consulte o pedido atual antes de iniciar outro.';return;}
    if(dirty&&!confirmDiscard('Descartar a edição atual e preparar outro pacote?'))return;
    if(!current())return;
    clearPurchase();editorHandle?.dispose();editor.replaceChildren();selected=row;dirty=false;
    editorHandle=null;
    if(row.spec.kind==='extra'){
      notice.textContent='';
      review('extra',null,{current:()=>selected===row}).catch(()=>{if(current()&&selected===row)notice.textContent='Não foi possível conferir o extra.';});
      return;
    }
    const opts={enabled:true,onPurchase:review,save};
    try{
      const suite=row.spec.kind==='suite';
      editorHandle=suite?mountStudioBusinessKitCandidate(editor,{...opts,suiteMode:true}):mountStudioSpecializedKitsCandidate(editor,opts);
      const segment=editor.querySelector(suite?'[name="suiteSector"]':'[name="kit"]');
      if(!editorHandle?.mounted||!segment)throw Error();
      segment.value=row.spec.sector;segment.dispatchEvent(new Event('change',{bubbles:true}));segment.disabled=true;
      for(const n of editor.querySelectorAll('.bk-discovery'))n.hidden=true;
      const title=editor.querySelector('[aria-label*="ambiente interno"]');
      if(title)title.setAttribute('aria-label',suite?'Suíte profissional':'Planejador profissional');
      dirty=false;notice.textContent='Preencha e confira o material antes de consultar a oferta.';
      editor.scrollIntoView({block:'nearest'});
    }catch{editorHandle?.dispose();editor.replaceChildren();selected=null;notice.textContent='Não foi possível abrir o editor.';}
  }
  const start=button('Preparar meu pacote',open);start.className='bk-review';
  search.oninput=filter;list.onchange=change;
  choice.append(picker,description,start,switcher);
  for(const name of ['input','change','click'])editor.addEventListener(name,()=>{if(current())dirty=true;},true);
  shell.append(hero,choice,notice,editor,pay,historyBox);root.append(shell);
  try{
    filter();
    const keys=new URLSearchParams(globalThis.location?.search||'').getAll('pacote');
    if(keys.length===1&&accepted.has(keys[0])){list.value=keys[0];change();spotlight(currentPrice());}
    else if(keys.length){list.selectedIndex=-1;change();notice.textContent='O produto indicado não está disponível. Selecione outra opção.';}
    if(typeof mountBundle==='function'){
      const bundleHost=el('div');shell.insertBefore(bundleHost,historyBox);
      Promise.resolve().then(async()=>{
        if(!current())return;
        const r=await liveInvoke('studio-bundle-commerce',{action:'availability'},{sessionGuard:current});
        if(!current()||r?.source!=='studio_bundle_commerce_v1'||r.state!=='availability'||r.readReady!==true||r.commercialReady!==true)return;
        bundle=mountBundle(bundleHost,{enabled:true,available:current,currentAccount:account,liveInvoke,index,confirmAction,copyText,save,
         titleFor:key=>accepted.get(key)?.spec.title||STUDIO_SPECIALIZED_KITS.find(p=>p.id===accepted.get(key)?.spec.sector)?.title||key});
      }).catch(()=>{ /* individual checkout remains available */ });
    }
    orders=mountStudioSectorHistory(history,{enabled:true,showTerms:true,available:current,currentAccount:account,liveInvoke,save,loadQr,copyText,
      orderTools:(box,order,guard)=>mountOrderTools(box,{order,current:guard,submit:submitSupport})});
    if(!orders.mounted||!current())throw Error();
  }catch{dispose();return inactive;}
  return Object.freeze({mounted:true,dispose,refresh(){if(!current()){dispose();return;}orders.refresh();purchase?.refresh();bundle?.refresh();},
    hasUnsaved:()=>current()&&(dirty||busy()||orders.hasUnsaved()||bundle?.hasUnsaved())});
}
