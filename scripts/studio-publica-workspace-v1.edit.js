// A local, session-bound copy. This editor has no API, storage or payment path.
// Only the owner's separate review & consent step can submit a prepared copy.
import {publicationDocument} from '/ferramentas/publica-document-v1.js';
import {MAX_BLOCKS,safeLink} from '/ferramentas/document-v1.js';
import {preparePublicaCopy} from '/ferramentas/publica-preview-v1.js';
import {cents,localImage,makeCanvas} from '/ferramentas/colecao/ui.js';

const labels={
 'criar-link-na-bio':'Link','criar-vitrine':'Produto','criar-catalogo':'Item',
 'criar-cardapio':'Prato','criar-portfolio':'Projeto','criar-pagina-evento':'Atividade',
 'criar-pagina-comercial':'Oferta','criar-pagina-recomendacoes':'Recomendação'
};
function node(tag,text,cls){
 const element=document.createElement(tag);
 if(text!==undefined)element.textContent=text;
 if(cls)element.className=cls;
 return element;
}
function button(label,fn,primary=false){
 const b=node('button',label,primary?'tp-primary':'tp-secondary');
 b.type='button';b.addEventListener('click',fn);return b;
}
async function photo(file){
 const img=await localImage(file);
 const scale=Math.min(1,900/img.naturalWidth,800/img.naturalHeight);
 const c=makeCanvas(Math.max(1,Math.round(img.naturalWidth*scale)),Math.max(1,Math.round(img.naturalHeight*scale)),'Foto do item');
 try{
  const ctx=c.getContext('2d',{alpha:false});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  ctx.drawImage(img,0,0,c.width,c.height);
  const data=c.toDataURL('image/jpeg',.78);
  if(!data.startsWith('data:image/jpeg;base64,')||data.length>1600000)throw Error('PHOTO');
  return data;
 }finally{c.width=c.height=0;}
}

export function editPublicaCopy(root,input,{address,source,correction=null,stillCurrent,confirmDiscard,onFinish}){
 const content=publicationDocument(input).content;
 const page=content.page||content,rows=content.items||content.blocks,tool=content.slug;
 const item=labels[tool]||'Bloco',limit=tool?12:MAX_BLOCKS;
 const priced=['criar-vitrine','criar-catalogo','criar-cardapio'].includes(tool);
 const event=tool==='criar-pagina-evento',pictures=priced||['criar-portfolio','criar-pagina-comercial'].includes(tool);
 const needsLink=['criar-link-na-bio','criar-pagina-recomendacoes'].includes(tool);
 const dialog=node('dialog',undefined,'tp-edit');
 dialog.setAttribute('aria-label','Editar página na conta');
 const intro=node('header'),form=node('form'),fields=node('fieldset'),list=node('section',undefined,'tp-edit-list');
 const basics=node('div',undefined,'tp-edit-grid'),add=node('div',undefined,'tp-edit-actions');
 const count=node('h4'),foot=node('footer'),message=node('p','', 'tp-edit-status');
 form.autocomplete='off';form.addEventListener('submit',e=>e.preventDefault());
 message.setAttribute('role','status');
 let changed=false,busy=false,closed=false;
 const current=()=>!closed&&dialog.open&&dialog.isConnected&&stillCurrent();
 function close(copy){
  if(closed)return;
  closed=true;dialog.close();dialog.remove();
  onFinish(copy);
 }
 function cancel(){
  if(!current()||!changed||confirmDiscard('Descartar as alterações feitas nesta janela?'))close(null);
 }
 dialog.addEventListener('cancel',e=>{e.preventDefault();cancel();});
 dialog.addEventListener('close',()=>close(null));
 function pending(value,text){
  busy=value;fields.disabled=value;stage.disabled=value;
  message.textContent=text;dialog.setAttribute('aria-busy',String(value));
 }
 function field(parent,model,key,label,max,kind='text',required=false){
  const wrap=node('label'),input=node(Array.isArray(kind)?'select':kind==='area'?'textarea':'input');
  input.name=key;input.required=required;
  if(Array.isArray(kind)){
   for(const [value,name] of kind){const option=node('option',name);option.value=value;input.append(option);}
  }else if(kind==='area'){input.rows=3;wrap.className='tp-edit-wide';}
  else input.type=kind;
  if(max)input.maxLength=max;
  if(key==='price'){input.inputMode='decimal';input.placeholder='19,90';}
  if(kind==='url')input.placeholder='https://';
  if(kind==='date'){input.min='0001-01-01';input.max='9999-12-31';}
  input.value=model[key];
  function validate(){
   let reason='';
   if(required&&!input.value.trim())reason='Preencha este campo.';
   else if(input.value.trim()&&kind==='url'){
    try{safeLink(input.value);}catch{reason='Use um link público que comece com https://';}
   }else if(input.value.trim()&&key==='price'){
    try{cents(input.value);}catch{reason='Informe o preço em reais, como 19,90.';}
   }else if(model.type==='text'&&!model.heading.trim()&&!model.body.trim())reason='Preencha o título ou o texto do bloco.';
   input.setCustomValidity(reason);
  }
  const update=()=>{
   changed=true;model[key]=input.value;message.textContent='';
   input.setCustomValidity('');
   if(key==='name'||key==='heading'||key==='label')refreshTitle(parent.closest('details'),model);
  };
  input.addEventListener('input',update);input.addEventListener('change',update);
  input.checkField=validate;
  wrap.append(node('span',label+(required?' *':'')),input);parent.append(wrap);
 }
 function refreshTitle(panel,row){
  if(!panel)return;
  const title=row.name||row.heading||row.label;
  panel.querySelector('summary').textContent=item+' '+(rows.indexOf(row)+1)+(title?' · '+title:'');
 }
 function picture(parent,row){
  const group=node('div',undefined,'tp-edit-photo'),image=node('img'),label=node('label'),picker=node('input');
  image.alt='Foto do item';
  picker.type='file';picker.accept='image/jpeg,image/png,image/webp';
  const remove=button('Remover foto',()=>{if(current()&&!busy){row.picture='';changed=true;show();}});
  function show(){
   image.hidden=remove.hidden=!row.picture;
   if(row.picture)image.src=row.picture;else image.removeAttribute('src');
   label.firstChild.textContent=row.picture?'Trocar foto':'Adicionar foto';
  }
  picker.addEventListener('change',async()=>{
   const file=picker.files?.[0];picker.value='';
   if(!file||!current()||busy)return;
   pending(true,'Preparando a foto no aparelho…');
   try{
    const data=await photo(file);
    if(!current())return;
    row.picture=data;changed=true;show();pending(false,'Foto pronta.');
   }catch{if(current())pending(false,'Escolha uma foto JPG, PNG ou WebP de até 16 MB e 32 megapixels. A foto anterior foi mantida.');}
  });
  label.append(node('span'),picker);group.append(image,label,remove);parent.append(group);show();
 }
 const panels=new Map();
 function repaint(focus){
  count.textContent=(tool?'Itens':'Blocos')+' · '+rows.length+' de '+limit;
  for(const b of add.children)b.disabled=rows.length>=limit;
  for(const [i,row] of rows.entries()){
   let entry=panels.get(row);
   if(!entry){
    const panel=node('details'),summary=node('summary'),grid=node('div',undefined,'tp-edit-grid');
    const controls=node('div',undefined,'tp-edit-actions');
    const move=step=>{
     const before=rows.indexOf(row),after=before+step;
     if(busy||!current()||before<0||!rows[after])return;
     [rows[before],rows[after]]=[rows[after],rows[before]];changed=true;repaint(row);
    };
    const up=button('Subir',()=>move(-1)),down=button('Descer',()=>move(1));
    const remove=button('Remover',()=>{
     if(!current()||busy||!rows.includes(row)||tool&&rows.length<=1||!confirmDiscard('Remover este item da cópia em edição?'))return;
     const pos=rows.indexOf(row);rows.splice(pos,1);panels.delete(row);panel.remove();changed=true;
     repaint(rows[pos]||rows[pos-1]);
    });
    controls.append(up,down,remove);panel.append(summary,grid,controls);
    if(tool){
     field(grid,row,'name','Nome',100,'text',true);
     if(priced){field(grid,row,'price','Preço (R$)',500,'text',true);field(grid,row,'cat','Seção ou coleção',60,'text',true);}
     else if(event)field(grid,row,'hour','Horário',0,'time',true);
     else field(grid,row,'link','Link',500,'url',needsLink);
     field(grid,row,'body','Descrição',550,'area');
     if(pictures)picture(grid,row);
    }else if(row.type==='text'){
     field(grid,row,'heading','Título do bloco',90);field(grid,row,'body','Texto',700,'area');
    }else{
     field(grid,row,'label','Título do link',90,'text',true);field(grid,row,'url','Link',500,'url',true);
    }
    panels.set(row,entry={panel,up,down,remove,summary});
   }
   entry.up.disabled=i===0;entry.down.disabled=i===rows.length-1;entry.remove.disabled=!!tool&&rows.length===1;
   list.append(entry.panel);refreshTitle(entry.panel,row);
  }
  if(focus){const entry=panels.get(focus);entry.panel.open=true;entry.summary.focus();}
 }
 function insert(row){
  if(!current()||busy||rows.length>=limit)return;
  rows.push(row);changed=true;repaint(row);
 }
 if(tool)toolFields();
 else{
  field(basics,page,'title','Título da página',90,'text',true);
  field(basics,page,'subtitle','Subtítulo',180);
  field(basics,page,'theme','Tema',0,[['forest','Verde TAMÃO'],['midnight','Meia-noite'],['sand','Areia'],['ocean','Oceano']]);
  add.append(button('Adicionar texto',()=>insert({type:'text',heading:'',body:''})),button('Adicionar link',()=>insert({type:'link',label:'',url:''})));
 }
 function toolFields(){
  field(basics,page,'title','Título da página',100,'text',true);
  field(basics,page,'contact','Contato',500,'url',['criar-vitrine','criar-pagina-comercial'].includes(tool));
  if(event){field(basics,page,'date','Data',0,'date',true);field(basics,page,'place','Local',180,'text',true);}
  field(basics,page,'theme','Tema',0,[['forest','Verde TAMÃO'],['ocean','Azul profundo'],['wine','Vinho e areia']]);
  field(basics,page,'layout','Organização',0,[['cards','Cartões em grade'],['list','Lista editorial']]);
  field(basics,page,'intro','Apresentação',800,'area');
  add.append(button('Adicionar '+item.toLowerCase(),()=>insert({name:'',body:'',picture:'',...(priced?{price:'',cat:''}:event?{hour:''}:{link:''})})));
 }
 const stage=button('Conferir alterações',async()=>{
  if(busy||!current())return;
  for(const input of fields.querySelectorAll('input,select,textarea'))input.checkField?.();
  const invalid=fields.querySelector(':invalid');
  if(invalid){const panel=invalid.closest('details');if(panel)panel.open=true;invalid.reportValidity();return;}
  pending(true,'Conferindo os dados e as fotos…');
  try{
   const copy=await preparePublicaCopy(content,current);
   if(!copy||!current())return;
   close(copy);
  }catch{if(current())pending(false,'Revise os campos, os preços e as fotos. As alterações continuam nesta janela.');}
 },true);
 intro.append(node('h3','Editar página'),node('strong',address),node('p',source+' · Edite a cópia neste aparelho. O envio para análise exige sua autorização. Campos com * são obrigatórios.'));
 fields.append(basics,count,list,add);form.append(fields);
 foot.append(message,button('Cancelar',cancel),stage);
 const target=correction?.item?rows[correction.item-1]:null;
 if(correction)intro.append(node('strong',correction.summary),node('p',correction.hint));
 dialog.append(intro,form,foot);repaint(target||rows[0]);root.append(dialog);dialog.showModal();
 if(correction){
  const group=panels.get(target)?.panel||basics;
  const selector={link:'[name=link],[name=url]',price:'[name=price]',contact:'[name=contact]',
   photo:'input[type=file]',event:'[name=hour],[name=date]',text:'[name=body],[name=title],[name=label]'}[correction.reason];
  const field=selector&&group.querySelector(selector);
  if(field){
   const note=node('span',correction.hint,'tp-fix-hint');note.id='tp-fix-hint';
   field.closest('label').append(note);field.setAttribute('aria-describedby',note.id);
   field.focus({preventScroll:true});field.scrollIntoView({block:'center'});
  }
 }
 return {dispose:()=>close(null)};
}
