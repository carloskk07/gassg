// Isolated workspace candidate. NOT a commercial access gate; never mount on a public route yet.
import {executeStudioBatchExports,browserStudioImageRuntime} from './studio-batch-export-executor-candidate-v1.mjs';
import {packageStudioBrandKit} from './studio-brand-package-candidate-v1.mjs';
import {renderStudioBrandKit} from './studio-brand-kit-candidate-v1.mjs';
import {readStudioBrandProfile,serializeStudioBrandProfile} from './studio-portable-brand-candidate-v1.mjs';
const profiles=Object.freeze([
 ['square','Post quadrado',1080,1080],['story','Story vertical',1080,1920],
 ['wide','Banner horizontal',1600,900],['product','Foto de produto',1200,1200],
 ['thumb','Miniatura',480,480],['print','Arte para impressão (pixels)',2480,3508]
].map(Object.freeze));
const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
const button=(text,fn)=>{const n=el('button',text,{type:'button'});n.addEventListener('click',fn);return n;};
function field(parent,text,control){const l=el('label');l.append(el('span',text),control);parent.append(l);return control;}
function choice(values){const s=el('select');for(const [v,label] of values)s.append(el('option',label,{value:v}));return s;}
function downloadLocal(blob,name){const url=URL.createObjectURL(blob);const a=el('a',null,{href:url,download:name});document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}}
const errors={BRAND_FILE_LIMIT:'Escolha um arquivo de identidade de até 16 KiB.',BRAND_FILE_JSON:'O arquivo não contém uma identidade JSON válida.',BRAND_FILE_SCHEMA:'Este arquivo não é uma identidade Minha Marca compatível.',BRAND_FILE_ENCODING:'O arquivo precisa estar em UTF-8.',INVALID_BATCH_LIMIT:'Selecione até 24 imagens e até 72 resultados.',INVALID_IMAGE:'Use imagens PNG, JPEG ou WebP válidas, de até 16 MB cada.',INPUT_BUDGET:'O conjunto excede 40 MB. Reduza a seleção.',OUTPUT_BUDGET:'A combinação excede o limite de pixels. Escolha menos formatos ou imagens.',OUTPUT_BYTES_BUDGET:'O ZIP excede 32 MB de arquivos. Reduza o lote.',INVALID_DECODE:'Não foi possível abrir uma imagem dentro dos limites.',DECODE_CHANGED:'Uma imagem não pôde ser aberta de forma consistente.',ENCODE_FORMAT_MISMATCH:'O navegador não oferece o formato escolhido. Tente PNG ou JPEG.',INVALID_BRAND_TEXT:'Confira o nome, a frase e o contato.',INVALID_BRAND_INITIALS:'Use de uma a quatro letras ou números nas iniciais.',INVALID_BRAND_COLOR:'Escolha cores válidas.'};
const explain=e=>errors[e?.message]||'Não foi possível concluir. Confira os dados e tente novamente.';
const inactive=Object.freeze({mounted:false,dispose(){}});
export function mountStudioFactoryCandidate(root,{enabled=false,runtime,save=downloadLocal}={}){
 if(enabled!==true||!root?.isConnected)return inactive;
 if(typeof save!=='function')throw Error('INVALID_SAVE');
 let closed=false;
 const shell=el('section',null,{class:'sf-shell','aria-label':'Fábrica Digital — ambiente interno'});
 const header=el('header');header.append(el('h2','Fábrica Digital'),el('p','Produza arquivos no seu dispositivo. Nada é enviado ao servidor. Esta experiência é interna e não oferece compras.'));
 const batch=el('section',null,{class:'sf-panel','aria-label':'Produção em lote'}),brand=el('section',null,{class:'sf-panel','aria-label':'Minha Marca'});
 shell.append(header,batch,brand);root.append(shell);
 const alive=()=>!closed&&root.isConnected&&shell.isConnected;
 // Local batch. All stale results are removed when settings change.
 const bf=el('form'),files=field(bf,'Imagens (PNG, JPEG, WebP)',el('input',null,{type:'file',multiple:'',accept:'image/png,image/jpeg,image/webp'}));
 const group=el('fieldset');group.append(el('legend','Escolha os tamanhos de saída'));
 const checks=profiles.map(([id,title,w,h],i)=>{const c=el('input',null,{type:'checkbox',value:id});c.checked=i===0;field(group,title+' · '+w+' × '+h+' px',c);return c;});bf.append(group);
 const mode=field(bf,'Enquadramento',choice([['contain','Imagem inteira, com margens se necessário'],['cover','Preencher, com recorte central']]));
 const format=field(bf,'Formato',choice([['png','PNG'],['jpeg','JPEG (fundo branco)'],['webp','WebP']]));
 const estimate=el('p',null,{class:'sf-estimate','aria-live':'polite'}),bs=el('p',null,{role:'status','aria-live':'polite'}),progress=el('progress',null,{'aria-label':'Progresso da produção',max:1,value:0});
 const run=el('button','Produzir arquivos',{type:'submit'}),cancel=button('Cancelar',()=>{controller?.abort();cancel.disabled=true;bs.textContent='Cancelando após a etapa em andamento…';});
 const clear=button('Limpar seleção',()=>{if(controller)return;bf.reset();invalidateBatch();files.focus();});
 const result=el('div',null,{class:'sf-result'}),actions=el('div',null,{class:'sf-actions'});actions.append(run,cancel,clear);
 bf.append(estimate,el('p','Limites: 24 imagens, 40 MB de entrada, até 72 resultados e 32 MB de arquivos de saída. Alguns lotes menores também podem atingir o limite de pixels.'),actions,progress,bs,result);
 batch.append(el('h3','Produzir imagens em vários formatos'),bf);
 let controller=null,generation=0,batchZip=null;
 function selected(){return profiles.filter((_,i)=>checks[i].checked).map(([id,,width,height])=>({id,width,height,mode:mode.value,format:format.value}));}
 function updateEstimate(){
  const n=files.files.length,p=selected(),count=n*p.length,pixels=p.reduce((sum,x)=>sum+x.width*x.height,0)*n,chosen=[...files.files];
  let reason='';
  if(!n)reason='Selecione pelo menos uma imagem.';
  else if(!p.length)reason='Escolha pelo menos um tamanho.';
  else if(n>24||count>72)reason='Reduza a seleção: até 24 imagens e 72 resultados.';
  else if(chosen.some(f=>f.size<1||f.size>16000000||!['image/png','image/jpeg','image/webp'].includes(f.type)))reason='Confira o formato e o limite de 16 MB por imagem.';
  else if(chosen.reduce((s,f)=>s+f.size,0)>40000000)reason='O conjunto excede 40 MB.';
  else if(pixels>100000000)reason='Escolha menos imagens ou tamanhos menores: o lote excede o limite de pixels.';
  estimate.textContent=count+' arquivo(s) planejado(s). '+reason;
  return {count,valid:!reason};
 }
 function sync(){const e=updateEstimate();run.disabled=!!controller||!e.valid;cancel.disabled=!controller||controller.signal.aborted;clear.disabled=!!controller;for(const n of [files,mode,format,...checks])n.disabled=!!controller;progress.hidden=!controller;}
 function invalidateBatch(){generation++;batchZip=null;result.replaceChildren();progress.value=0;bs.textContent='';sync();}
 bf.addEventListener('change',()=>{controller?.abort();invalidateBatch();});
 bf.addEventListener('submit',async e=>{
  e.preventDefault();if(!alive()||controller||!updateEstimate().valid)return;
  invalidateBatch();const stamp=generation,local=new AbortController();controller=local;progress.value=0;progress.max=files.files.length*selected().length;bs.textContent='Preparando imagens…';sync();
  try{
   const data=await executeStudioBatchExports([...files.files],selected(),{runtime:runtime||browserStudioImageRuntime(),signal:local.signal,onProgress:p=>{if(!alive()||stamp!==generation||local.signal.aborted)return;progress.max=p.total;progress.value=p.completed;bs.textContent=p.completed+' de '+p.total+' arquivos produzidos.';}});
   if(!alive()||stamp!==generation||local.signal.aborted)return;
   batchZip=data.zip;const dl=button('Baixar ZIP',()=>{if(alive()&&stamp===generation&&batchZip)try{save(batchZip,'tamao-imagens.zip');}catch{bs.textContent='Não foi possível iniciar o download. Tente novamente.';}});
   result.append(el('p',data.count+' arquivos prontos · '+(data.zip.size/1000000).toFixed(2).replace('.',',')+' MB'),dl);
   bs.textContent='Produção concluída. Seu ZIP está pronto.';
  }catch(err){if(alive()&&stamp===generation)bs.textContent=local.signal.aborted?'Produção cancelada. Nenhum ZIP parcial foi disponibilizado.':explain(err);}
  finally{if(controller===local){controller=null;if(alive())sync();}}
 });
 sync();
 // Brand workspace: preview is a non-interactive image, never injected SVG markup.
 const form=el('form'),inputs={};
 for(const [key,label,max] of [['name','Nome da marca',48],['initials','Iniciais',4],['tagline','Frase opcional',80],['contact','Contato opcional (será incluído nos arquivos)',80]]){
  inputs[key]=field(form,label,el('input',null,{type:'text',maxlength:max,autocomplete:'off',...(key==='name'||key==='initials'?{required:''}:{})}));
 }
 inputs.primary=field(form,'Cor principal',el('input',null,{type:'color',value:'#124a37'}));inputs.accent=field(form,'Cor de destaque',el('input',null,{type:'color',value:'#e9b65a'}));
 const importBox=el('fieldset');importBox.append(el('legend','Reutilizar uma identidade'));const importFile=field(importBox,'Arquivo identidade.json',el('input',null,{type:'file',accept:'.json,application/json'}));
 const importStatus=el('p',null,{role:'status','aria-live':'polite'}),importSummary=el('p'),importActions=el('div',null,{class:'sf-actions'});importBox.append(importStatus,importSummary,importActions);
 const preview=el('div',null,{class:'sf-preview'}),ms=el('p',null,{role:'status','aria-live':'polite'}),make=el('button','Gerar pacote da marca',{type:'submit'});
 const reset=button('Limpar marca',()=>{form.reset();clearImport();invalidateBrand();inputs.name.focus();});
 const ma=el('div',null,{class:'sf-actions'});const exportProfile=button('Salvar identidade',()=>{if(!alive())return;try{save(new Blob([serializeStudioBrandProfile(currentBrand())],{type:'application/json'}),'identidade.json');ms.textContent='Identidade preparada para download.';}catch(e){ms.textContent=explain(e);}});ma.append(make,exportProfile,reset);
 form.prepend(importBox);form.append(el('p','O contato digitado será visível nos materiais gerados. Use apenas informações que deseja compartilhar.'),ma,ms,preview);brand.append(el('h3','Minha Marca'),form);
 let brandVersion=0,brandUrl=null,brandZip=null,importVersion=0,pendingProfile=null;
 function currentBrand(){return Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value]));}
 function clearImport(){importVersion++;pendingProfile=null;importFile.value='';importSummary.textContent='';importActions.replaceChildren();importStatus.textContent='';}
 importFile.addEventListener('change',async()=>{
  const file=importFile.files[0];clearImport();if(!file||!alive())return;
  const stamp=importVersion;importStatus.textContent='Conferindo identidade…';
  try{
   const candidate=await readStudioBrandProfile(file);if(!alive()||stamp!==importVersion)return;
   pendingProfile=candidate;importSummary.textContent='Marca encontrada: '+candidate.name+' · '+candidate.initials+'. Aplicar substituirá os seis campos atuais.';
   const apply=button('Aplicar e substituir campos',()=>{if(!alive()||stamp!==importVersion||pendingProfile!==candidate)return;for(const [key,value] of Object.entries(candidate))inputs[key].value=value;clearImport();invalidateBrand();importStatus.textContent='Identidade aplicada. Gere um novo kit quando desejar.';inputs.name.focus();});
   const discard=button('Manter meus dados',()=>{if(!alive()||stamp!==importVersion)return;clearImport();importStatus.textContent='Importação descartada. Seus campos foram mantidos.';});
   importActions.append(apply,discard);importStatus.textContent='Confira antes de substituir.';
  }catch(e){if(alive()&&stamp===importVersion)importStatus.textContent=explain(e);}
 });
 function invalidateBrand(){brandVersion++;brandZip=null;if(brandUrl)URL.revokeObjectURL(brandUrl);brandUrl=null;preview.replaceChildren();ms.textContent='';make.disabled=false;}
 form.addEventListener('input',e=>{if(Object.values(inputs).includes(e.target)){clearImport();invalidateBrand();}});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!alive()||make.disabled)return;invalidateBrand();const stamp=brandVersion;make.disabled=true;
  const value=currentBrand();
  try{
   const assets=renderStudioBrandKit(value),data=await packageStudioBrandKit(value);
   if(!alive()||stamp!==brandVersion)return;
   brandZip=data.zip;brandUrl=URL.createObjectURL(new Blob([assets[1].content],{type:'image/svg+xml'}));
   const img=el('img',null,{src:brandUrl,alt:'Prévia da marca horizontal'}),dl=button('Baixar kit da marca',()=>{if(alive()&&stamp===brandVersion&&brandZip)try{save(brandZip,'tamao-minha-marca.zip');}catch{ms.textContent='Não foi possível iniciar o download. Tente novamente.';}});
   preview.append(img,el('p',data.files.length+' arquivos no pacote'),dl);ms.textContent='Kit pronto para baixar.';
  }catch(err){if(alive()&&stamp===brandVersion)ms.textContent=explain(err);}
  finally{if(alive()&&stamp===brandVersion)make.disabled=false;}
 });
 return Object.freeze({mounted:true,dispose(){if(closed)return;closed=true;generation++;controller?.abort();batchZip=null;clearImport();invalidateBrand();shell.remove();}});
}
