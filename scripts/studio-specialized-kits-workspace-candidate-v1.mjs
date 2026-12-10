// Local internal editor; enable only in controlled environment, never as a commercial entitlement.
import {STUDIO_SPECIALIZED_KITS,renderStudioSpecializedKit,packageStudioSpecializedKit} from './studio-specialized-kits-candidate-v1.mjs';
const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
const button=(text,fn)=>{const n=el('button',text,{type:'button'});n.addEventListener('click',fn);return n;};
const field=(root,label,attrs)=>{const n=el('label'),i=el('input',null,{type:'text',autocomplete:'off',...attrs});n.append(el('span',label),i);root.append(n);return i;};
const inactive=Object.freeze({mounted:false,dispose(){}});
function localSave(blob,name){const u=URL.createObjectURL(blob),a=el('a',null,{href:u,download:name});document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}}
function parseValue(s,t){s=s.trim();if(t==='n'){if(!/^\d{1,7}$/.test(s))throw Error('INVALID_VALUE');return Number(s);}if(!/^\d{1,7}(?:[,.]\d{1,2})?$/.test(s))throw Error('INVALID_VALUE');const [a,b='']=s.replace(',','.').split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
export function mountStudioSpecializedKitsCandidate(root,{enabled=false,save=localSave}={}){
 if(enabled!==true||!root?.isConnected)return inactive;
 if(typeof save!=='function')throw Error('INVALID_SAVE');
 let closed=false,version=0,busy=false,output=null,rows=[];
 const shell=el('section',null,{class:'bk-shell sk-shell','aria-label':'Planejadores especializados — ambiente interno'}),hero=el('header',null,{class:'bk-hero'});hero.append(el('p','TAMÃO STUDIO · SOLUÇÕES PROFISSIONAIS',{class:'bk-kicker'}),el('h2','Planejadores Pro'),el('p',STUDIO_SPECIALIZED_KITS.length+' soluções de planejamento, com cálculos locais, relatórios e planilhas.'));
 const form=el('form'),chooser=el('section',null,{class:'bk-panel'}),selectLabel=el('label'),select=el('select',null,{name:'kit'});for(const p of STUDIO_SPECIALIZED_KITS)select.append(el('option',p.title,{value:p.id}));selectLabel.append(el('span','Escolha sua atividade'),select);chooser.append(selectLabel);
 const task=el('h3'),help=el('p',null,{class:'bk-note'});chooser.append(task,help);
 const brandPanel=el('section',null,{class:'bk-panel'}),brandGrid=el('div',null,{class:'bk-grid'});brandPanel.append(el('h3','Identidade do relatório'),brandGrid);
 const brand={name:field(brandGrid,'Nome da empresa',{name:'brandName',required:'',maxlength:48}),initials:field(brandGrid,'Iniciais',{name:'initials',required:'',maxlength:4}),primary:field(brandGrid,'Cor principal',{type:'color',value:'#124a37'}),accent:field(brandGrid,'Cor de destaque',{type:'color',value:'#e9b65a'})};
 const rowPanel=el('section',null,{class:'bk-panel'}),rowList=el('div',null,{class:'bk-rows'});rowPanel.append(el('h3','Dados de planejamento'),rowList);
 const add=button('Adicionar linha',()=>{if(rows.length<50){insert();invalidate();}});rowPanel.append(add);
 const actions=el('div',null,{class:'bk-actions'}),previewBtn=button('Conferir prévia',()=>preview()),submit=el('button','Gerar relatório e planilha',{type:'submit'}),clear=button('Limpar linhas',()=>{resetRows();invalidate();});actions.append(previewBtn,submit,clear);
 form.append(chooser,brandPanel,rowPanel,actions);const status=el('p',null,{role:'status','aria-live':'polite',class:'bk-status'}),summary=el('div',null,{class:'bk-summary'}),result=el('div',null,{class:'bk-results'});shell.append(hero,form,status,summary,result);root.append(shell);
 const alive=()=>!closed&&root.isConnected&&shell.isConnected;
 const profile=()=>STUDIO_SPECIALIZED_KITS.find(p=>p.id===select.value);
 function sync(){for(const r of rows)r.remove.disabled=rows.length===1;add.disabled=rows.length>=50;}
 function insert(){const p=profile(),box=el('fieldset',null,{class:'bk-item'}),grid=el('div',null,{class:'bk-grid'});box.append(el('legend','Linha '+(rows.length+1)),grid);const label=field(grid,p.label,{required:'',maxlength:100});const values=p.fields.map((f,i)=>field(grid,f,{required:'',inputmode:p.types[i]==='n'?'numeric':'decimal',value:''}));const row={box,label,values};row.remove=button('Remover linha',()=>{if(rows.length<=1)return;rows.splice(rows.indexOf(row),1);box.remove();rows.forEach((r,i)=>r.box.querySelector('legend').textContent='Linha '+(i+1));sync();invalidate();});box.append(row.remove);rowList.append(box);rows.push(row);sync();}
 function resetRows(){rowList.replaceChildren();rows=[];task.textContent=profile().task;help.textContent='Preencha quantidades inteiras nas unidades indicadas e valores em reais com até duas casas decimais. Controle interno; não informe dados sensíveis.';insert();}
 function invalidate(){version++;busy=false;output=null;summary.replaceChildren();result.replaceChildren();status.textContent='';submit.disabled=false;}
 function read(){const p=profile();return {id:p.id,brand:{name:brand.name.value,initials:brand.initials.value,tagline:'',contact:'',primary:brand.primary.value,accent:brand.accent.value},rows:rows.map(r=>({label:r.label.value,values:r.values.map((v,i)=>parseValue(v.value,p.types[i]))}))};}
 function show(doc){summary.replaceChildren();const frame=el('iframe',null,{title:'Prévia isolada do relatório interno',sandbox:''});frame.srcdoc=doc.html;summary.append(el('h3','Relatório interno · '+doc.profile.title),frame);}
 function preview(){if(!alive()||!form.reportValidity())return;try{show(renderStudioSpecializedKit(read()));status.textContent='Prévia pronta. Confira antes de baixar.';}catch{summary.replaceChildren();status.textContent='Confira unidades, valores, identificação e divisores maiores que zero.';}}
 select.addEventListener('change',()=>{resetRows();invalidate();});
 form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);
 form.addEventListener('submit',async e=>{e.preventDefault();if(!alive()||busy||!form.reportValidity())return;invalidate();const stamp=version;busy=true;submit.disabled=true;status.textContent='Preparando os arquivos…';
 try{const input=read();show(renderStudioSpecializedKit(input));const pack=await packageStudioSpecializedKit(input);if(!alive()||stamp!==version)return;output=pack;const card=el('section',null,{class:'bk-download bk-private'});card.append(el('h3',pack.profile.title),el('p','HTML imprimível, CSV e manifesto SHA-256. Contém informações de planejamento interno.'));
 const confirmLabel=el('label',null,{class:'bk-consent'}),confirm=el('input',null,{type:'checkbox'});confirmLabel.append(confirm,el('span','Conferi as informações internas antes de baixar.'));const dl=button('Baixar ZIP',()=>{if(!alive()||stamp!==version||output!==pack||!confirm.checked)return;try{save(pack.zip,pack.name);status.textContent='Download solicitado.';}catch{status.textContent='Não foi possível iniciar o download.';}});dl.disabled=true;confirm.addEventListener('change',()=>dl.disabled=!confirm.checked);card.append(confirmLabel,dl);result.append(card);status.textContent='Arquivos prontos para download.';
 }catch{if(alive()&&stamp===version){output=null;result.replaceChildren();status.textContent='Não foi possível gerar. Revise os campos.';}}finally{if(alive()&&stamp===version){busy=false;submit.disabled=false;}}});
 resetRows();return Object.freeze({mounted:true,dispose(){if(closed)return;closed=true;invalidate();shell.remove();}});
}
