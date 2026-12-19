import {el,button,saveText,safeUrl} from './ui.js';
// The fragment carries the invitation only. Completed answers never enter the URL.
export function linkFor(data){
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  if(bytes.length>5500)throw Error('Encurte os textos para que o convite caiba no link.');
  const packed=btoa(Array.from(bytes,c=>String.fromCharCode(c)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return location.origin+location.pathname+'#convite='+packed;
}
export function invitation(){
  if(!location.hash.startsWith('#convite='))return null;
  const hash=location.hash.slice(9);
  try{
    if(!/^[A-Za-z0-9_-]{1,7400}$/.test(hash))throw Error();
    const bytes=Uint8Array.from(atob(hash.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if(data.version!==1||data.tool!==Number(document.body.dataset.studioId))throw Error();
    return data;
  }catch{throw Error('Este convite está incompleto ou pertence a outra ferramenta.');}
}
export function shareLink(url){
  const group=el('div',null,{class:'sc-field'}),label=el('label','Link do convite'),input=el('textarea',null,{readonly:true,rows:2});
  input.value=url;label.append(input);group.append(label,button('Copiar link',async()=>{try{await navigator.clipboard.writeText(url);input.focus();input.select();}catch{input.focus();input.select();throw Error('Use a opção Copiar no texto selecionado.');}}));
  return group;
}
export function externalLink(caption,url){
  return el('a',caption,{class:'sc-link',href:safeUrl(url),target:'_blank',rel:'noopener noreferrer nofollow ugc',referrerpolicy:'no-referrer'});
}
