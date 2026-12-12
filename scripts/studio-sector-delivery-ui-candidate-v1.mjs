// Private client boundary. No PSP calls, no browser authority over grants.
import {decodeStudioSectorRecovery} from './studio-sector-package-decode-v1.mjs';
import {studioSectorDeliverySpec} from '../supabase/functions/_shared/studio-sector-delivery-registry-candidate-v1.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const fault=code=>Object.assign(Error(code),{code});
const exact=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
export function createStudioSectorDeliveryClient({enabled=false,currentAccount,invoke,orderId,productKey,onChange=()=>{}}={}){
 const spec=studioSectorDeliverySpec(productKey);let closed=false,epoch=0,scope='',busy=false,state='idle',files=[];
 const identity=()=>{const a=!closed&&enabled===true&&uuid(orderId)&&spec&&spec.kind!=='campaign'?currentAccount?.():null;return a?.verified===true&&uuid(a.id)&&typeof a.sessionKey==='string'&&a.sessionKey.length?JSON.stringify([a.id,a.sessionKey]):'';};
 const snapshot=()=>Object.freeze({state,busy,files:Object.freeze(files.map(({name,audience,blob})=>Object.freeze({name,audience,bytes:blob.size})))});
 const emit=()=>{if(!closed)onChange(snapshot());};
 function sync(){const next=identity();if(next!==scope){scope=next;epoch++;busy=false;state='idle';files=[];emit();}return next;}
 async function run(body){
  if(!sync())throw fault('ACCOUNT_CHANGED');if(busy)throw fault('BUSY');
  const lease=epoch,initial=scope,guard=()=>!closed&&epoch===lease&&identity()===initial&&scope===initial;
  busy=true;files=[];state='loading';emit();
  try{
   const r=await invoke(body,{sessionGuard:guard});if(!guard())throw fault('ACCOUNT_CHANGED');
   if(r?.source!=='studio_sector_commerce_v1')throw fault('UNAVAILABLE');
   if(exact(r,['source','state'])&&['review','conflict','blocked','disabled','unavailable','expired'].includes(r.state)){state=r.state;return snapshot();}
   if(!exact(r,['source','state','orderId','productKey','sha256','payload'])||r.orderId!==orderId||r.productKey!==productKey||!(body.action==='deliver'?['delivered','replayed']:['recovered']).includes(r.state))throw fault('UNAVAILABLE');
   const p=await decodeStudioSectorRecovery(productKey,r.sha256,r.payload);if(!guard())throw fault('ACCOUNT_CHANGED');
   files=p.files;state=r.state;return snapshot();
  }catch(e){if(!guard()){sync();throw fault('ACCOUNT_CHANGED');}state='review';files=[];throw e;}
  finally{if(guard()){busy=false;emit();}}
 }
 return Object.freeze({getState(){sync();return snapshot();},
  deliver({consent=false,input}={}){if(consent!==true)throw fault('CONSENT_REQUIRED');if(!input||typeof input!=='object'||Array.isArray(input)||JSON.stringify(input).length>200000)throw fault('INVALID_INPUT');return run({action:'deliver',orderId,input:structuredClone(input),consent:true});},
  recover(){return run({action:'download',orderId});},
  save(name,{privateConfirmed=false,save}={}){if(!sync()||busy||typeof save!=='function')throw fault('UNAVAILABLE');const f=files.find(x=>x.name===name);if(!f)throw fault('UNAVAILABLE');if(['internal','operations'].includes(f.audience)&&privateConfirmed!==true)throw fault('CONFIRM_REQUIRED');return save(f.blob,f.name);},
  dispose(){closed=true;epoch++;scope='';files=[];busy=false;state='idle';}
 });
}
export function mountStudioSectorDelivery(root,{enabled=false,currentAccount,invoke,orderId,productKey,getValidatedInput,save}={}){
 const inactive=Object.freeze({mounted:false,refresh(){},dispose(){}});
 if(enabled!==true||!root?.isConnected)return inactive;
 const el=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e;},shell=el('section'),status=el('p'),notice=el('p'),list=el('div'),consent=el('input'),label=el('label');shell.className='card studio-sector-delivery';status.setAttribute('role','status');notice.setAttribute('role','status');consent.type='checkbox';
 let closed=false,c;
 const act=async fn=>{try{notice.textContent='';await fn();}catch(e){if(!closed&&e?.code!=='ACCOUNT_CHANGED')notice.textContent='Não foi possível confirmar a entrega. Tente recuperar os arquivos do mesmo pedido, sem novo pagamento.';}};
 const button=(t,fn)=>{const b=el('button',t);b.type='button';b.addEventListener('click',fn);return b;};
 const download=button('Recuperar arquivos originais',()=>act(()=>c.recover()));
 const generate=button('Gerar e guardar meus arquivos',()=>act(async()=>{if(!consent.checked||typeof getValidatedInput!=='function')return;const input=await getValidatedInput();if(closed||!consent.checked)return;await c.deliver({consent:true,input});consent.checked=false;render(c.getState());}));
 const localSave=save||((blob,name)=>{const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}});
 const messages={idle:'Recupere arquivos já adquiridos ou conclua a geração após conferir seus dados.',loading:'Verificando pagamento e integridade…',delivered:'Arquivos confirmados. Baixe cada pacote separadamente.',replayed:'Entrega anterior confirmada. Baixe os arquivos.',recovered:'Arquivos originais recuperados.',conflict:'O pedido já possui arquivos diferentes. Recupere os originais.',review:'Entrega não confirmada. Recupere o mesmo pedido.',blocked:'Entrega bloqueada para conferência.',disabled:'Entrega indisponível.',expired:'Prazo de recuperação encerrado.',unavailable:'Arquivos ainda indisponíveis.'};
 function render(s){if(closed)return;status.textContent=messages[s.state]||messages.review;download.disabled=s.busy;generate.hidden=typeof getValidatedInput!=='function';label.hidden=generate.hidden;generate.disabled=s.busy||!consent.checked;list.replaceChildren();
  for(const f of s.files){const card=el('section');card.className='bk-download';card.append(el('h3',f.name),el('p',Math.ceil(f.bytes/1024)+' KiB'));const priv=['internal','operations'].includes(f.audience);let checked=null;const dl=button('Baixar arquivo',()=>act(()=>c.save(f.name,{privateConfirmed:checked?.checked===true,save:localSave})));if(priv){const l=el('label');checked=el('input');checked.type='checkbox';l.append(checked,document.createTextNode(' Contém informações internas. Vou guardar em local seguro.'));card.append(l);dl.disabled=true;checked.addEventListener('change',()=>dl.disabled=!checked.checked);}card.append(dl);list.append(card);}
 }
 label.append(consent,document.createTextNode(' Autorizo a geração e o armazenamento privado dos arquivos para recuperação durante a vigência da compra.'));consent.addEventListener('change',()=>render(c.getState()));
 shell.append(el('h2','Meus arquivos profissionais'),status,label,generate,download,list,notice);root.append(shell);
 c=createStudioSectorDeliveryClient({enabled:true,currentAccount,invoke,orderId,productKey,onChange:render});render(c.getState());
 return Object.freeze({mounted:true,refresh(){render(c.getState());},dispose(){closed=true;c.dispose();shell.remove();}});
}
