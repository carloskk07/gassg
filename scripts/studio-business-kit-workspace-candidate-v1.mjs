// Local candidate only. No route, entitlement, payment, network storage or public activation.
import {packageStudioBusinessKit} from './studio-business-kit-candidate-v1.mjs';
import {packageStudioPremiumSuite} from './studio-premium-suites-candidate-v1.mjs';
import {STUDIO_SPECIALIZED_KITS,renderStudioSpecializedKit} from './studio-specialized-kits-candidate-v1.mjs';
import {renderStudioBrandedQuote} from './studio-branded-quote-candidate-v1.mjs';
import {compareStudioSaleScenarios} from './studio-sale-scenarios-candidate-v1.mjs';
const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
const btn=(text,fn)=>{const b=el('button',text,{type:'button'});b.addEventListener('click',fn);return b;};
const field=(parent,label,attrs={})=>{const l=el('label'),i=el('input',null,{type:'text',autocomplete:'off',...attrs});l.append(el('span',label),i);parent.append(l);return i;};
const select=(parent,label,opts)=>{const l=el('label'),s=el('select');for(const [v,t] of opts)s.append(el('option',t,{value:v}));l.append(el('span',label),s);parent.append(l);return s;};
const panel=(form,title)=>{const s=el('section',null,{class:'bk-panel'});s.append(el('h3',title));form.append(s);return s;};
const decimal=(s,max)=>{if(typeof s!=='string'||!/^\d{1,7}(?:[,.]\d{1,2})?$/.test(s.trim()))throw Error('DECIMAL');const [a,b='']=s.trim().replace(',','.').split('.');const n=Number(a)*100+Number(b.padEnd(2,'0'));if(n>max)throw Error('DECIMAL');return n;};
const quantity=s=>{if(!/^\d{1,5}$/.test(s.trim())||Number(s)<1||Number(s)>10000)throw Error('QUANTITY');return Number(s);};
const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function saveLocal(blob,name){const url=URL.createObjectURL(blob),a=el('a',null,{href:url,download:name});document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}}
const inactive=Object.freeze({mounted:false,dispose(){}});
export function mountStudioBusinessKitCandidate(root,{enabled=false,save=saveLocal,suiteMode=false}={}){
 if(enabled!==true||!root?.isConnected)return inactive;
 if(typeof save!=='function')throw Error('INVALID_SAVE');
 let closed=false,version=0,busy=false,output=null;
 const shell=el('section',null,{class:'bk-shell','aria-label':suiteMode===true?'Suítes Pro — ambiente interno':'Minha Empresa Pro — ambiente interno'});
 const hero=el('header',null,{class:'bk-hero'});hero.append(el('p','TAMÃO STUDIO · PRODUÇÃO LOCAL',{class:'bk-kicker'}),el('h2',suiteMode===true?'Suítes Pro':'Minha Empresa Pro'),el('p',suiteMode===true?'Uma identidade, quatro entregas independentes e planejamento para '+STUDIO_SPECIALIZED_KITS.length+' segmentos.':'Uma identidade. Três entregas independentes. Crie, divulgue, venda e organize.'));
 const form=el('form');shell.append(hero,form);root.append(shell);
 const brandPanel=panel(form,'01 · Identidade da empresa'),brandGrid=el('div',null,{class:'bk-grid'});brandPanel.append(brandGrid);
 const brand={};
 for(const [key,label,max,req] of [['name','Nome da empresa',48,true],['initials','Iniciais',4,true],['tagline','Frase da marca',80,false],['contact','Contato público',80,false]])brand[key]=field(brandGrid,label,{name:key,maxlength:max,...(req?{required:''}:{})});
 brand.primary=field(brandGrid,'Cor principal',{type:'color',name:'primary',value:'#124a37'});brand.accent=field(brandGrid,'Cor de destaque',{type:'color',name:'accent',value:'#e9b65a'});
 brandPanel.append(el('p','O contato informado aparece nos materiais de divulgação. Revise antes de compartilhar.',{class:'bk-note'}));
 const quotePanel=panel(form,'02 · Orçamento para o cliente'),quoteGrid=el('div',null,{class:'bk-grid'});quotePanel.append(quoteGrid);
 const quote={reference:field(quoteGrid,'Referência',{name:'reference',required:'',maxlength:40}),customer:field(quoteGrid,'Cliente',{name:'customer',required:'',maxlength:120}),issued:field(quoteGrid,'Data de emissão',{name:'issued',type:'date',required:''}),validUntil:field(quoteGrid,'Válido até',{name:'validUntil',type:'date',required:''}),conditions:field(quoteGrid,'Condições comerciais',{name:'conditions',maxlength:600})};
 const style=select(quoteGrid,'Estilo',[['classic','Clássico'],['editorial','Editorial'],['minimal','Minimalista']]);
 const itemList=el('div',null,{class:'bk-rows'}),items=[];quotePanel.append(itemList);
 const addItem=btn('Adicionar item',()=>{if(items.length<20){insertItem();invalidate();}});quotePanel.append(addItem);
 const salesPanel=panel(form,'03 · Controle interno'),cost=field(salesPanel,'Custo por unidade (R$)',{name:'unitCost',inputmode:'decimal',required:'',value:'0,00'}),scenarioList=el('div',null,{class:'bk-rows'}),scenarios=[];
 salesPanel.classList.add('bk-private');salesPanel.append(el('p','Privado: valores de custo, margem e taxas ficam no pacote interno. Não envie esse pacote ao cliente.',{class:'bk-note'}),scenarioList);
 const addScenario=btn('Adicionar cenário',()=>{if(scenarios.length<10){insertScenario();invalidate();}});salesPanel.append(addScenario);
 function row(list,holder,title,fields,limit,add){const box=el('fieldset',null,{class:'bk-item'}),legend=el('legend',title);box.append(legend);const grid=el('div',null,{class:'bk-grid'});box.append(grid);const inputs={};for(const [key,label,attrs] of fields)inputs[key]=field(grid,label,attrs);const item={box,inputs};const remove=btn('Remover',()=>{if(list.length<=1)return;list.splice(list.indexOf(item),1);box.remove();syncRows(list,limit,add);invalidate();});item.remove=remove;box.append(remove);holder.append(box);list.push(item);syncRows(list,limit,add);}
 function syncRows(list,limit,add){for(const item of list)item.remove.disabled=list.length===1;add.disabled=list.length>=limit;}
 const decAttrs=(value='0,00')=>({inputmode:'decimal',required:'',value});
 function insertItem(){row(items,itemList,'Item do orçamento',[['label','Produto ou serviço',{required:'',maxlength:120}],['unit','Preço unitário (R$)',decAttrs()],['quantity','Quantidade',{inputmode:'numeric',required:'',value:'1'}],['discount','Desconto (%)',decAttrs()]],20,addItem);}
 function insertScenario(){row(scenarios,scenarioList,'Cenário de venda',[['label','Nome do cenário',{required:'',maxlength:80}],['list','Preço de tabela (R$)',decAttrs()],['discount','Desconto (%)',decAttrs()],['fee','Taxa percentual (%)',decAttrs()],['fixed','Taxa fixa (R$)',decAttrs()]],10,addScenario);}
 insertItem();insertScenario();
 let sector=null,planningList=null,planningTask=null,addPlanning=null;const planningRows=[];
 const currentSector=()=>STUDIO_SPECIALIZED_KITS.find(p=>p.id===sector?.value);
 function insertPlanning(){const p=currentSector();row(planningRows,planningList,'Linha de planejamento',[['label',p.label,{required:'',maxlength:100}],...p.fields.map((label,i)=>['v'+i,label,{inputmode:p.types[i]==='n'?'numeric':'decimal',required:''}])],50,addPlanning);}
 function resetPlanning(){if(!sector)return;planningRows.length=0;planningList.replaceChildren();planningTask.textContent=currentSector().task;insertPlanning();}
 function readPlanning(){const p=currentSector();return {id:p.id,rows:planningRows.map(({inputs})=>{const v=values(inputs);return {label:v.label,values:p.types.map((t,i)=>{const s=v['v'+i].trim();if(t==='n'){if(!/^\d{1,7}$/.test(s))throw Error('INVALID_VALUE');return Number(s);}return decimal(s,t==='p'?10000:1000000);})};})};}
 if(suiteMode===true){const section=panel(form,'04 · Planejamento operacional');section.classList.add('bk-private');sector=select(section,'Segmento profissional',STUDIO_SPECIALIZED_KITS.map(p=>[p.id,p.title]));sector.name='suiteSector';planningTask=el('p',null,{class:'bk-note'});planningList=el('div',null,{class:'bk-rows'});section.append(planningTask,el('p','Relatório de uso interno. Quantidades inteiras nas unidades indicadas; não informe dados sensíveis.',{class:'bk-note'}),planningList);addPlanning=btn('Adicionar linha de planejamento',()=>{if(planningRows.length<50){insertPlanning();invalidate();}});section.append(addPlanning);sector.addEventListener('change',()=>{resetPlanning();invalidate();});resetPlanning();}

 const actions=el('div',null,{class:'bk-actions'}),previewButton=btn('Conferir prévia',()=>preview()),generate=el('button',suiteMode===true?'Gerar minha suíte profissional':'Gerar meus três pacotes',{type:'submit'}),reset=btn('Limpar dados',()=>{form.reset();while(items.length>1){items.pop().box.remove();}while(scenarios.length>1){scenarios.pop().box.remove();}syncRows(items,20,addItem);syncRows(scenarios,10,addScenario);resetPlanning();invalidate();brand.name.focus();});
 actions.append(previewButton,generate,reset);form.append(actions);
 const status=el('p',null,{role:'status','aria-live':'polite',class:'bk-status'}),summary=el('div',null,{class:'bk-summary'}),result=el('div',null,{class:'bk-results'});shell.append(status,summary,result);
 const alive=()=>!closed&&root.isConnected&&shell.isConnected;
 const values=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v.value]));
 function read(){const common={brand:values(brand),quote:{...values(quote),items:items.map(({inputs},i)=>{const v=values(inputs);return {id:'item-'+i,label:v.label,unitCents:decimal(v.unit,100000000),quantity:quantity(v.quantity),discountBps:decimal(v.discount,10000)};})},sales:{unitCostCents:decimal(cost.value,100000000),scenarios:scenarios.map(({inputs},i)=>{const v=values(inputs);return {id:'cenario-'+i,label:v.label,listCents:decimal(v.list,100000000),discountBps:decimal(v.discount,10000),feeBps:decimal(v.fee,10000),fixedFeeCents:decimal(v.fixed,100000000)};})},style:style.value};return suiteMode===true?{...common,planning:readPlanning()}:common;}
 function invalidate(){version++;busy=false;output=null;summary.replaceChildren();result.replaceChildren();status.textContent='';generate.disabled=false;}
 form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);
 function showPreview(input){const q=renderStudioBrandedQuote({...input.quote,brand:input.brand},{style:input.style}),sales=compareStudioSaleScenarios(input.sales);summary.replaceChildren();const heading=el('h3','Prévia do orçamento do cliente'),total=el('p','Total: '+money(q.totals.netCents),{class:'bk-total'}),frame=el('iframe',null,{title:'Prévia isolada do orçamento',sandbox:'',loading:'eager'});frame.srcdoc=q.html;const priv=el('section',null,{class:'bk-panel bk-private'});priv.append(el('h3','Estimativas internas por unidade'));for(const s of sales.scenarios)priv.append(el('p',s.label+' · Resultado: '+money(s.profitCents)));summary.append(heading,total,frame,priv);if(suiteMode===true){const plan=renderStudioSpecializedKit({...input.planning,brand:input.brand});const f=el('iframe',null,{title:'Prévia isolada do planejamento interno',sandbox:''});f.srcdoc=plan.html;summary.append(el('h3','Planejamento interno · '+plan.profile.title),f);}}
 function preview(){if(!alive()||!form.reportValidity())return;try{showPreview(read());status.textContent='Prévia pronta. Revise os dados antes de gerar.';}catch{summary.replaceChildren();status.textContent='Confira valores, quantidades, identidade, datas e campos obrigatórios. Use até duas casas decimais.';}}
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!alive()||busy||!form.reportValidity())return;
  invalidate();const stamp=version;busy=true;generate.disabled=true;status.textContent='Preparando os arquivos neste dispositivo…';
  try{const input=read();showPreview(input);const kit=await (suiteMode===true?packageStudioPremiumSuite(input):packageStudioBusinessKit(input));if(!alive()||stamp!==version)return;output=kit;
   const saveGuard=(blob,name,allowed=()=>true)=>{if(!alive()||stamp!==version||output!==kit||!allowed())return;try{save(blob,name);status.textContent='Download solicitado: '+name;}catch{status.textContent='Não foi possível iniciar o download. Tente novamente.';}};
   const descriptions=[['Divulgação','Marca, peças para redes, paleta e identidade.'],['Cliente','Orçamento personalizado. Não contém automaticamente o relatório de custo.'],['Controle interno','Itens, custos, taxas e margens. Guarde em local privado.'],['Planejamento operacional','Relatório especializado e planilha. Uso interno.']];
   for(const [i,p] of kit.packages.entries()){const card=el('section',null,{class:'bk-download'+(i>=2?' bk-private':'')});card.append(el('h3',descriptions[i][0]),el('p',descriptions[i][1]),el('p',p.files.length+' arquivos'));let allowed=()=>true;if(i>=2){const label=el('label',null,{class:'bk-consent'}),check=el('input',null,{type:'checkbox'});label.append(check,el('span','Entendo que este ZIP contém informações internas.'));card.append(label);allowed=()=>check.checked;const download=btn('Baixar '+descriptions[i][0].toLowerCase(),()=>saveGuard(p.zip,p.name,allowed));download.disabled=true;check.addEventListener('change',()=>download.disabled=!check.checked);card.append(download);}else card.append(btn('Baixar '+descriptions[i][0].toLowerCase(),()=>saveGuard(p.zip,p.name)));result.append(card);}
   result.append(btn('Baixar guia de utilização',()=>saveGuard(kit.guide,'tamao-guia-comercial.html')));status.textContent=suiteMode===true?'Quatro pacotes prontos. Baixe cada um separadamente.':'Três pacotes prontos. Baixe cada um separadamente.';
  }catch{if(alive()&&stamp===version){output=null;result.replaceChildren();status.textContent='Não foi possível gerar. Confira os dados e tente novamente.';}}
  finally{if(alive()&&stamp===version){busy=false;generate.disabled=false;}}
 });
 return Object.freeze({mounted:true,dispose(){if(closed)return;closed=true;invalidate();shell.remove();}});
}
