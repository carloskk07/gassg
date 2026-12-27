// Local-only preview and portable file. No API, storage or outgoing requests.
// Reused by all nine editors and, later, by the authenticated hosting workspace.
import {publicationDocument,renderPublica,PUBLICA_MAX_BYTES} from './publica-document-v1.js';
const publicaHostingUi=false;
const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const act=(label,fn)=>{const n=make('button',label);n.type='button';n.addEventListener('click',fn);return n;};
// A one-use, same-origin handoff. The URL holds only a temporary rendezvous
// ID. Content stays in the browser and is sent on a separate reply channel.
const transferId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const canTransfer=()=>globalThis.isSecureContext&&typeof globalThis.BroadcastChannel==='function'&&typeof globalThis.crypto?.randomUUID==='function';
const transferName=id=>'tamao-publica-v1:'+id;
const fallback='Se o projeto não aparecer na conta, baixe o projeto completo e importe o arquivo em Minhas páginas.';
function sendToWorkspace(project,stillCurrent,status){
 const destination='/?publica=1';
 let channel,timer,closed=false;
 const close=()=>{
  closed=true;clearTimeout(timer);channel?.close();
  window.removeEventListener('pagehide',close);
 };
 let target=destination;
 try{
  if(canTransfer()){
   const id=crypto.randomUUID(),deadline=Date.now()+120000;
   channel=new BroadcastChannel(transferName(id));
   channel.onmessage=event=>{
    if(closed||event.origin!==location.origin||!transferId(event.data?.reply)||event.data.reply===id)return;
    close();
    if(!stillCurrent()||Date.now()>=deadline)return;
    let response;
    try{
     response=new BroadcastChannel(transferName(event.data.reply));
     response.postMessage({source:id,project});
     status.textContent='Cópia encaminhada à outra aba. Confira o projeto e autorize o envio por lá.';
    }catch{status.textContent=fallback;}finally{response?.close();}
   };
   timer=setTimeout(()=>{close();status.textContent='O prazo de transferência terminou. Abra a hospedagem novamente ou use o arquivo.';},120000);
   window.addEventListener('pagehide',close,{once:true});
   target+='&publicaTransfer='+id;
  }
 }catch{close();}
 status.textContent=(target===destination?'':'Mantenha esta prévia aberta por até dois minutos enquanto entra na conta. ')+fallback;
 try{window.open(target+'#studio','_blank','noopener,noreferrer');}
 catch{close();status.textContent=fallback;}
 return close;
}
export function receivePublicaProject({stillCurrent,signal}){
 if(!publicaHostingUi||!stillCurrent()||signal.aborted)return null;
 const url=new URL(location.href);
 if(url.searchParams.get('publica')!=='1'||!url.searchParams.has('publicaTransfer'))return null;
 const ids=url.searchParams.getAll('publicaTransfer');
 url.searchParams.delete('publicaTransfer');
 try{history.replaceState(history.state,'',url.href);}catch{/* Token expires independently. */}
 if(ids.length!==1||!transferId(ids[0])||!canTransfer())return Promise.resolve(null);
 return new Promise(resolve=>{
  let inbox,request,timeout,done=false;
  const finish=value=>{
   if(done)return;
   done=true;clearTimeout(timeout);request?.close();inbox?.close();
   signal.removeEventListener('abort',abort);window.removeEventListener('pagehide',abort);
   resolve(value);
  };
  const abort=()=>finish(null);
  try{
   const reply=crypto.randomUUID();
   request=new BroadcastChannel(transferName(ids[0]));
   inbox=new BroadcastChannel(transferName(reply));
   inbox.onmessage=event=>{
    if(done||event.origin!==location.origin||event.data?.source!==ids[0])return;
    try{finish(stillCurrent()&&!signal.aborted?publicationDocument(event.data.project):null);}
    catch{finish(null);}
   };
   inbox.onmessageerror=abort;
   signal.addEventListener('abort',abort,{once:true});
   window.addEventListener('pagehide',abort,{once:true});
   timeout=setTimeout(abort,4000);
   request.postMessage({reply});
  }catch{finish(null);}
 });
}
export async function showPublicaPreview(root,input,{stillCurrent=()=>true,offerHosting=true}={}){
 const project=publicationDocument(input);
 if(!document.querySelector('link[data-publica-preview]')){
  const sheet=make('link');sheet.rel='stylesheet';sheet.href='/ferramentas/publica-preview-v1.css';sheet.dataset.publicaPreview='true';document.head.append(sheet);
 }

 // Decode sequentially to limit memory. Reject structurally valid but corrupt JPEGs.
 for(const item of project.content.items||[]){
  if(!item.picture)continue;
  const img=new Image();img.src=item.picture;
  try{await img.decode();}catch{throw Error('Uma foto não pôde ser lida. O projeto original foi mantido.');}
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth>900||img.naturalHeight>800)throw Error('Foto fora dos limites de publicação.');
  if(!stillCurrent())return;
 }
 if(!stillCurrent()||root.querySelector('dialog.ts-publica-preview[open]'))return;
 const dialog=make('dialog');dialog.className='ts-publica-preview';
 const heading=make('h2','Prévia da página completa');const info=make('p','Confira todos os itens, fotos, estilos e contatos. Esta prévia fica no aparelho e não cria um endereço público.');
 const toolbar=make('div');toolbar.className='ts-publica-actions';
 const frame=make('iframe');frame.title='Prévia completa da página';frame.setAttribute('sandbox','');frame.setAttribute('referrerpolicy','no-referrer');
 // Disable links in the preview itself. srcdoc inherits a strict sandbox.
 const html=renderPublica(project,{hosted:true}).replaceAll(/<a\s[^>]*href="[^"]*"[^>]*>/g,m=>m.replace(/\shref="[^"]*"/,'').replace('<a ','<a aria-disabled="true" tabindex="-1" '));
 frame.srcdoc=html;
 const desktop=act('Computador',()=>setMode(false)),mobile=act('Celular',()=>setMode(true));
 function setMode(phone){frame.classList.toggle('ts-publica-phone',phone);desktop.setAttribute('aria-pressed',String(!phone));mobile.setAttribute('aria-pressed',String(phone));}
 const save=act('Baixar projeto completo',()=>{
  const blob=new Blob([JSON.stringify(project)],{type:'application/json'});
  if(blob.size>PUBLICA_MAX_BYTES)return;
  const url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download='tamao-publica-projeto.json';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 });
 const close=act('Fechar',()=>dialog.close());
 toolbar.append(desktop,mobile,save);
 const enabled=publicaHostingUi&&offerHosting;
 let stopTransfer;
 const status=make('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 if(enabled){
  const hosting=act('Hospedar no TAMÃO',()=>{
   if(!stillCurrent())return;
   stopTransfer?.();
   stopTransfer=sendToWorkspace(project,()=>stillCurrent()&&dialog.open,status);
  });
  hosting.title='Abrir Minhas páginas em outra aba, sem publicar nem cobrar.';
  toolbar.append(hosting);
 }
 toolbar.append(close);
 const note=make('small','O arquivo completo preserva o conteúdo. Seus links estão desativados nesta prévia. O HTML e o projeto editável gratuitos continuam disponíveis no editor.'+(enabled?' Para hospedar, abra sua conta e confira a cópia antes de enviar para análise.':''));
 dialog.append(heading,info,toolbar);
 if(enabled)dialog.append(status);
 dialog.append(frame,note);
 dialog.addEventListener('close',()=>{stopTransfer?.();frame.srcdoc='';dialog.remove();},{once:true});
 root.append(dialog);setMode(window.innerWidth<650);dialog.showModal();
}
