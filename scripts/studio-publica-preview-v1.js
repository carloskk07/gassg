// Local-only preview and portable file. No API, storage or outgoing requests.
// Reused by all nine editors and, later, by the authenticated hosting workspace.
import {publicationDocument,renderPublica,PUBLICA_MAX_BYTES} from './publica-document-v1.js';
const publicaHostingUi=false;
const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const act=(label,fn)=>{const n=make('button',label);n.type='button';n.addEventListener('click',fn);return n;};
export async function showPublicaPreview(root,input,{stillCurrent=()=>true}={}){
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
 if(publicaHostingUi){
  const hosting=act('Hospedar no TAMÃO',()=>{
   if(!stillCurrent())return;
   window.open('/?publica=1#studio','_blank','noopener,noreferrer');
  });
  hosting.title='Baixe o projeto completo e importe na sua área de hospedagem.';
  toolbar.append(hosting);
 }
 toolbar.append(close);
 const note=make('small','O arquivo completo preserva o conteúdo. Seus links estão desativados nesta prévia. O HTML e o projeto editável gratuitos continuam disponíveis no editor.'+(publicaHostingUi?' Para hospedar, baixe o arquivo completo e importe na sua conta TAMÃO.':''));
 dialog.append(heading,info,toolbar,frame,note);
 dialog.addEventListener('close',()=>{frame.srcdoc='';dialog.remove();},{once:true});
 root.append(dialog);setMode(window.innerWidth<650);dialog.showModal();
}
