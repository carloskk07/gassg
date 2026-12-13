import {resources} from './studio-offline-assets-v1.mjs';
import {offlineHelpers,sheetText} from './studio-offline-core-v1.mjs';
import {editions} from './studio-offline-catalog-v1.mjs';

const printCss='*{box-sizing:border-box}body{background:#f3f5f4;color:#173e37;margin:0;font:16px/1.52 system-ui,sans-serif}main{margin:0 auto;max-width:980px;padding:18px}h1,h2,h3,p{margin:.3em 0}small{letter-spacing:.08em}p,td,h1,h2,h3,a,li{overflow-wrap:anywhere;white-space:pre-wrap}article{padding:clamp(15px,3vw,28px);border:1px solid #becfc7;border-radius:14px;margin:12px 0;background:white;break-inside:avoid}a{color:inherit}img,svg,canvas{max-width:100%;height:auto}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #becfc7;padding:7px;text-align:left;vertical-align:top}th{background:#e9f3ef}header{margin-bottom:20px}hr{border:0;border-top:1px solid #d3e0da}.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr))}.folio{break-before:page}.folio:first-child{break-before:auto}tr{break-inside:avoid}.clip{overflow:auto}.clip td{min-width:96px} @media print{body,main{background:white;padding:0;margin:0;max-width:none}article{border-color:#999}.clip{overflow:visible}.clip td{min-width:0}.clip table{font-size:9pt}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}';
const uiCss='.studio{border-radius:18px;padding:24px;color:#f2fffb;background:#073f36}.studio b{color:#a6f8c7;letter-spacing:.16em;font-size:.78rem}button{border:none;border-radius:10px;color:#115239;background:#e2f4eb;cursor:pointer;padding:12px 16px;min-height:46px;font:700 .95rem system-ui}button:hover{filter:brightness(.92)}button:disabled{opacity:.5}#generate,#deliveries button:first-child{background:#08644d;color:white}input,select,textarea{min-width:0;width:100%;border-radius:9px;border:1px solid #9ab6ac;background:#fff;color:#173e37;font:16px system-ui;padding:11px}input{min-height:46px}textarea{resize:vertical}label{min-width:0;font-weight:650;font-size:.92rem;display:grid;gap:5px;align-content:start}.wide{grid-column:1/-1}.bar{display:flex;gap:9px;flex-wrap:wrap;margin:16px 0}.panel{border:1px solid #d3e4dc;background:white;border-radius:16px;padding:clamp(12px,3vw,28px);margin:16px 0}#status{color:#982b1b;font-weight:650}#summary{color:#126449}#report{overflow:auto}#report canvas{display:block;margin:12px auto}.studio h1{line-height:1.1;font-size:clamp(1.55rem,5vw,2.5rem)}:focus-visible{outline:3px solid #d77a0a;outline-offset:2px}@media print{.studio,#inputs,#summary,#deliveries,footer{display:none}.panel{padding:0;border:0;margin:0}#report{overflow:visible}}';

function application(cfg,make,h,csv,zip,css){
 const $=id=>document.getElementById(id);
 const add=(parent,tag,txt,cls)=>{
  const n=document.createElement(tag);
  if(txt!==undefined)n.textContent=txt;
  if(cls)n.className=cls;
  if(parent)parent.append(n);
  return n;
 };
 const button=(text,fn)=>{const n=add($('deliveries'),'button',text);n.type='button';n.onclick=fn;return n;};
 const {check}=h;
 const fields=cfg.fields.map(([label,sample,type])=>{
  const file=type==='pdf'||type==='image';
  const l=add($('fields'),'label',label,file||type==='area'?'wide':'');
  const n=add(l,type==='area'?'textarea':type==='select'?'select':'input');
  if(type==='select'){for(const s of sample)add(n,'option',s);}
  else if(file){n.type='file';n.accept=type==='pdf'?'application/pdf':'.jpg,.jpeg,.png,.webp';n.multiple=true;}
  else{
   n.maxLength=type==='area'?30000:240;n.autocomplete='off';n.spellcheck=false;
   if(type==='area')n.rows=5;
   if(type==='fixed'||type==='color')n.value=sample;
   if(type==='color')n.type='color';
   if(!type)n.placeholder=sample;
  }
  return n;
 });
 const status=$('status'),report=$('report'),output=$('output');
 let epoch=0,urls=[];
 function reset(){
  ++epoch;status.textContent='';output.hidden=true;report.replaceChildren();$('deliveries').replaceChildren();
  urls.forEach(url=>URL.revokeObjectURL(url));urls=[];
 }
 const url=blob=>{const s=URL.createObjectURL(blob);urls.push(s);return s;};
 const save=(name,blob)=>{
  const link=add(document.body,'a');link.href=url(blob);link.download=name;link.click();link.remove();
 };
 const input=$('inputs');
 input.oninput=reset;
 function load(example){
  if(fields.some((n,i)=>{const [,sample,type]=cfg.fields[i];return n.type==='file'?!example&&n.files.length>0:type==='select'?n.selectedIndex!==0:(type==='fixed'||type==='color')?n.value!==sample:n.value!=='';})&&!confirm('Substituir os dados digitados?'))return;
  reset();
  fields.forEach((n,i)=>{
   const [,sample,type]=cfg.fields[i];
   if(type==='select')n.selectedIndex=0;
   else if(n.type==='file'){if(!example)n.value='';}
   else n.value=(example||type==='fixed'||type==='color')?sample:'';
  });
 }
 $('example').onclick=()=>load(true);$('clear').onclick=()=>load(false);
 function table(parent,rows){
  const t=add(add(parent,'div',undefined,'clip'),'table');
  rows.forEach((r,i)=>{const tr=add(t,'tr');for(const c of r)add(tr,i?'td':'th',String(c));});
  return t;
 }
 function lines(s,columns,max=100){
  const a=s.split(/\r?\n/).filter(x=>x.trim()).map(x=>x.split(x.includes('\t')?'\t':'|').map(s=>s.trim()));
  check(a.length>0&&a.length<=max&&a.every(r=>r.length===columns&&r.every(x=>x&&x.length<=1600)),
    'Use até '+max+' linhas com '+columns+' coluna(s) por linha. Separe com | ou com uma tabulação.');
  return a;
 }
 function link(s){
  let u;try{u=new URL(s);}catch{}
  check(u?.protocol==='https:'&&!u.username&&!u.password,'Informe o endereço completo com https:// e sem credenciais.');return u.href;
 }
 const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 function page(node,extra=''){
  return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src '+ "'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"+'"><title>'+escape(cfg.title)+'</title><style>'+css+extra+'</style><body><main>'+node.outerHTML+'</main></body></html>';
 }
 $('generate').onclick=async()=>{
  reset();const ticket=epoch,files=[],root=add(null,'div');$('generate').disabled=true;
  const current=()=>ticket===epoch;
  const file=(name,data,type='text/plain')=>{
   const blob=data instanceof Blob?data:new Blob([data],{type:type+';charset=utf-8'});
   check(blob.size>0&&files.length<500&&!files.some(x=>x.name===name)&&/^[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(name),'Arquivo inválido ou repetido.');
   files.push({name,blob});return blob;
  };
  try{
   const values=fields.map((n,i)=>{
    if(n.type==='file'){
     const a=Array.from(n.files);
     check(a.length&&a.length<=20&&a.every(x=>x.size&&x.size<=20*1024**2)&&a.reduce((a,b)=>a+b.size,0)<=40*1024**2,'Escolha de 1 a 20 arquivos, até 20 MB por arquivo e 40 MB no total.');
     return a;
    }
    const v=n.value.trim();check(v&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(v),'Confira o campo '+cfg.fields[i][0]+'.');
    return v;
   });
   const env={root,add,h,csv,table,lines,link,escape,file,page,url,save,button,current,status,zip};
   status.textContent='Preparando os arquivos no aparelho…';
   const result=await make(values,cfg.recipe,env)||{};
   if(!current())return;
   if(!result.private&&!result.manual)file('resultado.html',page(root,result.css||''),'text/html');
   check(files.length||result.manual);
   check(files.reduce((n,f)=>n+f.blob.size,0)<=100*1024**2,'Separe o trabalho em lotes menores de até 100 MB.');
   if(files.length>1){
    const pack=await zip(files);if(!current())return;
    button('Baixar pacote ZIP',()=>save('tamao-'+cfg.slug+'.zip',pack));
   }
   for(const f of files.slice(0,8))button('Baixar '+f.name,()=>save(f.name,f.blob));
   if(!result.private&&!result.manual&&!result.css)button('Imprimir ou salvar PDF',()=>window.print());
   report.append(root);status.textContent='';output.hidden=false;
   $('summary').textContent=result.summary||files.length+' arquivo(s) para baixar';$('summary').focus();
  }catch(e){if(current()){reset();status.textContent=e?.message||'Verifique os dados informados.';}}
  finally{$('generate').disabled=false;}
 };
}

const browserSource=new Map();
async function source(name){
 if(browserSource.has(name))return browserSource.get(name);
 const compressed=Uint8Array.from(atob(resources[name]),v=>v.charCodeAt(0));
 const text=await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
 const normalized=text.replace(/\r\n/g,'\n');
 browserSource.set(name,normalized);return normalized;
}
export async function professionalPage(spec){
 const d=editions.get(spec.sector);
 if(!d)return null;
 const {make,asset,...config}=d;
 const code=[asset?await source(asset):'',await source('zip'),
  ';('+application.toString()+')('+JSON.stringify({...config,title:spec.title,slug:spec.sector})+','+make.toString()+',('+offlineHelpers.toString()+')(),'+sheetText.toString()+',archive,'+JSON.stringify(printCss)+');'].join('\n');
 if(/<\/script/i.test(code))throw Error('STUDIO_SCRIPT_INVALID');
 const hash=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code)))));
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-'+hash+'\'; img-src blob: data:; style-src \'unsafe-inline\'; connect-src \'none\'; form-action \'none\'; object-src \'none\'; base-uri \'none\'">'+
  '<title>'+esc(spec.title)+' · TAMÃO Studio</title><style>'+printCss+uiCss+'</style></head><body><main>'+
  '<header class="studio"><b>TAMÃO STUDIO · EXTRA</b><h1>'+esc(spec.title)+'</h1><p>'+esc(spec.description)+'</p></header>'+
  '<section id="inputs" class="panel"><h2>Preparar</h2><p>'+esc(d.note)+'</p><div class="bar"><button id="example">Carregar exemplo</button><button id="clear">Limpar dados</button></div><div id="fields" class="grid"></div>'+
  '<div class="bar"><button id="generate">'+(d.action||'Gerar arquivos')+'</button></div><p id="status" role="alert"></p></section>'+
  '<section id="output" class="panel" hidden><h2 id="summary" tabindex="-1"></h2><div id="deliveries" class="bar"></div><div id="report"></div></section>'+
  '<footer>Uso local · Exporte antes de fechar. As alterações desta sessão não ficam salvas.</footer></main><script>'+code+'</script></body></html>';
}
