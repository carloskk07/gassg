/* TAMÃO | Meus anúncios. Carregado apenas ao abrir #advertise.
 * Transações financeiras e aprovação não são executadas aqui.
 * Comprovantes opcionais usam Storage privado, nunca o bucket de fotos.
 */
const discoveryOwner={
  client:null,phase:'idle',user:null,items:[],editor:null,kind:'professionals',
  notice:'',error:'',busy:false,pendingPhotoRemovals:[],pendingDocumentRemovals:[],serviceIntent:'',
  visibility:null,filter:'',page:0,composing:false,
  sessionEpoch:0,refreshSeq:0,formSeq:0,photosSeq:0,docsSeq:0,previousForm:null,focusAfter:''
};
const discoveryOwnerTables={
  professionals:'discovery_professional_details',
  rides:'discovery_ride_details',
  stays:'discovery_stay_details'
};
// Only orphaned public photo keys are stored; never documents or auth tokens.
// Per-user keys avoid a shared browser retrying another account's cleanup.
// Supabase Storage RLS is authoritative even if localStorage is modified.
function discoveryOwnerPendingStorageKey(ownerId){
  return /^[0-9a-f-]{36}$/.test(String(ownerId||''))
    ?'tamao-photo-cleanup-v1:'+ownerId:'';
}
function discoveryOwnerReadPendingPhotoRemovals(ownerId){
  const name=discoveryOwnerPendingStorageKey(ownerId);
  if(!name)return [];
  try{
    const parsed=JSON.parse(globalThis.localStorage?.getItem(name)||'[]');
    return Array.isArray(parsed)?[...new Set(parsed.filter(key=>
      typeof key==='string'&&key.startsWith(ownerId+'/')&&
      Boolean(discoveryOwnerPhotoUrl(key))
    ))].slice(0,1800):[];
  }catch{return [];}
}
function discoveryOwnerPersistPendingPhotoRemovals(){
  const s=discoveryOwner,name=discoveryOwnerPendingStorageKey(s.user?.id);
  if(!name)return false;
  try{
    if(s.pendingPhotoRemovals.length)
      globalThis.localStorage?.setItem(name,JSON.stringify(s.pendingPhotoRemovals.slice(0,1800)));
    else globalThis.localStorage?.removeItem(name);
    return Boolean(globalThis.localStorage);
  }catch{return false;}
}
// PostgREST ledger and Storage are not one transaction: persist orphan
// cleanup per owner, and never delete a still-referenced document.
function discoveryOwnerPendingDocumentStorageKey(ownerId){
 return discoveryOwnerPendingStorageKey(ownerId)?'tamao-document-cleanup-v1:'+ownerId:'';
}
function discoveryOwnerValidDocumentKey(key,ownerId){
 return Boolean(discoveryOwnerPendingDocumentStorageKey(ownerId))&&typeof key==='string'&&
  new RegExp('^'+ownerId+'/[0-9a-f-]{36}/[0-9a-f-]{36}[.](?:pdf|jpg|jpeg|png|webp)$').test(key);
}
function discoveryOwnerReadPendingDocumentRemovals(ownerId){
 const name=discoveryOwnerPendingDocumentStorageKey(ownerId);
 if(!name)return [];
 try{
  const rows=JSON.parse(globalThis.localStorage?.getItem(name)||'[]');
  return Array.isArray(rows)?[...new Set(rows.filter(path=>
   discoveryOwnerValidDocumentKey(path,ownerId)))].slice(0,1800):[];
 }catch{return [];}
}
function discoveryOwnerPersistPendingDocumentRemovals(){
 const s=discoveryOwner,name=discoveryOwnerPendingDocumentStorageKey(s.user?.id);
 if(!name)return false;
 try{
  if(s.pendingDocumentRemovals.length)
   globalThis.localStorage?.setItem(name,JSON.stringify(s.pendingDocumentRemovals.slice(0,1800)));
  else globalThis.localStorage?.removeItem(name);
  return Boolean(globalThis.localStorage);
 }catch{return false;}
}
function discoveryOwnerHasPendingDocuments(listingId){
 const s=discoveryOwner;
 return Boolean(s.user?.id&&listingId)&&s.pendingDocumentRemovals.some(path=>
  path.startsWith(s.user.id+'/'+listingId+'/'));
}
const discoveryOwnerStates=['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT',
  'MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
// A deep link suggests an occupation only. It cannot grant a role, bypass
// review, or populate private or unverifiable advertiser information.
const discoveryOwnerTransportPresets=Object.freeze({
 moto:{name:'Mototáxi',label:'mototáxi'},
 carro:{name:'Motorista de carro / táxi',label:'motorista de carro ou táxi'},
 fretes:{name:'Frete e mudança',label:'fretes e mudanças'},
 entregas:{name:'Entregador / motoboy',label:'entregas'}
});
function discoveryOwnerTrade(intent){
 return globalThis.tamaoLocalTrades?.find(item=>item.key===intent);
}
function discoveryOwnerSignupIntent(){
 try{
  const query=String(globalThis.location?.search||'').slice(0,1500);
  const intent=new URLSearchParams(query).get('anunciar')||'';
  return intent==='meus-anuncios'||intent==='carona'||Object.hasOwn(discoveryOwnerTransportPresets,intent)||discoveryOwnerTrade(intent)?intent:'';
 }catch{return '';}
}
function discoveryOwnerRoute(){
  return (route()==='advertise'||globalThis.discoveryOwnerReturnPending?.()===true)&&
    !globalThis.adminPortalRequested?.()&&!globalThis.merchantPortalRequested?.();
}
function discoveryOwnerPublishedLink(item){
  const id=String(item?.id||'').toLowerCase();
  const kind=String(item?.vertical||'');
  if(item?.status!=='published'||!Object.hasOwn(discoveryOwnerTables,kind)||
     !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))return '';
  // Always give visitors the official public origin, never a preview host.
  return 'https://tamao.com.br/?listing='+id+'#'+kind;
}
function discoveryOwnerCitySlug(raw){
  return String(raw||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/[^a-z0-9 -]/g,'').trim().replace(/\s+/g,'-').slice(0,110);
}
// Only a municipality is carried across the driver sign-up link. The
// authoritative name comes from the public IBGE directory for this UF.
function discoveryOwnerDriverArea(){
 try{
  const params=new URLSearchParams(location.search);
  const uf=params.get('uf'),key=params.get('municipio')||'';
  if(discoveryOwnerStates.includes(uf)&&/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)&&key.length<=110)return {uf,key};
  if(params.has('uf')||params.has('municipio'))return null;
  const home=globalThis.homeMarketRegion?.();
  if(['chosen','confirmed'].includes(home?.origin)&&discoveryOwnerStates.includes(home.state)&&home.city)
   return {uf:home.state,key:discoveryOwnerCitySlug(home.city)};
 }catch{}
 return null;
}
const discoveryOwnerCityCache=new Map();
async function discoveryOwnerCityRows(uf){
 if(!discoveryOwnerStates.includes(uf))return [];
 if(!discoveryOwnerCityCache.has(uf)){
  const pending=Promise.resolve(discoveryOwner.client.rpc('mobility_brazil_v1',{p_uf:uf})).then(({data,error})=>{
   if(error||!Array.isArray(data)||!data.length||data.length>1000||
    !data.every(row=>Array.isArray(row)&&row.length===3&&/^\d{7}$/.test(row[0])&&
     typeof row[1]==='string'&&discoveryOwnerCitySlug(row[1])===row[2]))throw Error('CITY');
   return data;
  }).catch(e=>{discoveryOwnerCityCache.delete(uf);throw e;});
  discoveryOwnerCityCache.set(uf,pending);
 }
 return discoveryOwnerCityCache.get(uf);
}
// Resolve the invitation from the same directory used by the editor. Update
// only the header so an in-flight lookup cannot interrupt email entry.
async function discoveryOwnerLocalIntro(){
 const doc=globalThis.document,link=doc?.getElementById?.('owner-local-search');
 const note=doc?.getElementById?.('owner-local-area');
 if(!link||!note)return;
 const area=discoveryOwnerDriverArea(),mode=discoveryOwner.serviceIntent;
 if(!area||!['moto','carro'].includes(mode))return;
 let city;
 try{
  const rows=await discoveryOwnerCityRows(area.uf);
  city=rows.find(row=>row[2]===area.key)?.[1];
 }catch{}
 const current=discoveryOwnerDriverArea();
 if(!link.isConnected||!note.isConnected||!discoveryOwnerRoute()||mode!==discoveryOwner.serviceIntent||
    current?.uf!==area.uf||current.key!==area.key)return;
 if(!city){
  note.textContent='Não foi possível confirmar o município. Escolha a cidade no cadastro.';
  link.textContent='Busca geral de profissionais ↗';
  link.href='/?servico='+mode+'#professionals';
  return;
 }
 note.textContent='A cidade sugerida é '+city+'/'+area.uf+'. Você pode escolher outra no cadastro.';
 link.href='/?servico='+mode+'&uf='+area.uf+'&municipio='+area.key+'&cidade='+encodeURIComponent(city)+'#professionals';
}
async function discoveryOwnerCityHints(form,uf,driver){
 const list=form.querySelector?.('[data-owner-cities]'),note=form.querySelector?.('[data-owner-area-note]');
 if(!list||!note)return;
 note.hidden=!driver;
 if(!driver||list.dataset.uf===uf)return;
 const first=!list.dataset.uf;
 list.dataset.uf=uf;list.innerHTML='';
 note.textContent=uf?'Conferindo municípios…':'Selecione a UF para localizar o município de atendimento.';
 if(!uf)return;
 try{
  const rows=await discoveryOwnerCityRows(uf);
  if(!form.isConnected||list.dataset.uf!==uf)return;
  list.innerHTML=rows.map(row=>'<option value="'+esc(row[1])+'"></option>').join('');
  const area=discoveryOwnerDriverArea(),city=form.elements.namedItem('city_name');
  if(first&&area?.uf===uf&&!discoveryOwner.editor&&!form.dataset.changed&&!city.value){
   city.value=rows.find(x=>x[2]===area.key)?.[1]||'';
   if(city.value)discoveryOwnerPreview(form);
  }
  note.textContent='Escolha o município onde você vai atender. O primeiro motorista pode abrir a cidade após a aprovação do anúncio.';
 }catch{
  if(list.dataset.uf===uf){delete list.dataset.uf;note.textContent='Não foi possível carregar as cidades. Confira a conexão ou salve um rascunho.';}
 }
}
function discoveryOwnerValue(data,name){
  return esc(data&&data[name]!==null&&data[name]!==undefined?data[name]:'');
}
function discoveryOwnerPhotoUrl(key){
  if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(String(key||'')))return '';
  return String(CHAMA_BACKEND.url||'').replace(/\/+$/,'')+
    '/storage/v1/object/public/tamao-discovery-photos/'+
    String(key).split('/').map(encodeURIComponent).join('/');
}
function discoveryOwnerField(name,label,value,type,attrs){
  return '<label>'+label+'<input name="'+name+'" type="'+(type||'text')+
    '" '+(attrs||'')+' value="'+discoveryOwnerValue({v:value},'v')+'"></label>';
}
// Assistive owner-supplied import. NEVER fetch, scrape, embed or download
// third-party page content. Provider APIs require separate authorization.
// No import sets owner, status, URL credentials, files or live availability.
function discoveryOwnerImportSource(raw){
  const input=String(raw||'').trim();
  if(!input||input.length>1500)return null;
  let url;
  try{url=new URL(input);}catch{return null;}
  if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
  const host=url.hostname.toLowerCase().replace(/^www\./,'');
  const path=url.pathname;
  if(host==='booking.com'||host==='booking.com.br'){
    const hit=path.match(/^\/hotel\/[a-z]{2}\/([a-z0-9][a-z0-9-]{2,110})(?:\.[a-z]{2}(?:-[a-z]{2})?)?(?:\.html?)?\/?$/i);
    if(!hit)return null;
    const slug=hit[1].replace(/-[a-z]{2}$/i,'');
    const proposedTitle=slug.replace(/-/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
    return {provider:'Booking.com',id:slug,proposedTitle:proposedTitle.length>=8?proposedTitle:''};
  }
  if(host==='airbnb.com'||host==='airbnb.com.br'){
    const hit=path.match(/^\/(?:rooms|s)\/(\d{5,20})\/?$/);
    if(!hit)return null;
    return {provider:'Airbnb',id:hit[1],proposedTitle:''};
  }
  return null;
}
function discoveryOwnerImportPayload(raw){
  const text=String(raw||'').trim();
  if(!text||text.length>12000)return {};
  let original=null;
  if(text.startsWith('{')){
    try{const parsed=JSON.parse(text);
      if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))original=parsed;
    }catch{return {};}
  }
  const aliases={
    title:['title','nome','titulo','título','name'],
    description:['description','descricao','descrição','resumo'],
    city_name:['city_name','city','cidade'],
    state_code:['state_code','uf','estado'],
    public_area:['public_area','bairro','regiao','região'],
    guests:['guests','hospedes','hóspedes','capacidade'],
    bedrooms:['bedrooms','quartos'],
    beds:['beds','camas'],
    units:['units','unidades'],
    amenities:['amenities','comodidades'],
    property_type:['property_type','tipo','tipo_de_imovel','tipo de imóvel'],
    price_from:['price_from','preco','preço','valor']
  };
  const values={};
  if(original){
    const flat=Object.fromEntries(Object.entries(original).slice(0,80).map(
      ([k,v])=>[String(k).toLowerCase().trim(),v]));
    for(const [target,names] of Object.entries(aliases)){
      for(const key of names)if(Object.hasOwn(flat,key)){values[target]=flat[key];break;}
    }
  }else{
    // Simple owner-provided "Título: ...", "Cidade: ..." field export.
    const rows=text.split(/\r?\n/).slice(0,80);
    for(const row of rows){
      const hit=row.match(/^\s*([^:]{2,40}):\s*(.{1,2500})$/);
      if(!hit)continue;
      const key=hit[1].trim().toLowerCase(),match=Object.entries(aliases)
        .find(([,names])=>names.includes(key));
      if(match&&!Object.hasOwn(values,match[0]))values[match[0]]=hit[2].trim();
    }
  }
  const clean={};
  const safeText=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
  const title=safeText(values.title,120);
  if(title.length>=8)clean.title=title;
  const desc=safeText(values.description,3500);
  if(desc.length>=30)clean.description=desc;
  const city=safeText(values.city_name,120);
  if(city.length>=2)clean.city_name=city;
  const state=safeText(values.state_code,2).toUpperCase();
  if(discoveryOwnerStates.includes(state))clean.state_code=state;
  const area=safeText(values.public_area,140);
  if(area)clean.public_area=area;
  for(const [key,min,max] of [['guests',1,80],['bedrooms',0,60],['beds',1,120],['units',1,250]]){
    const n=Number(values[key]);
    if(values[key]!==undefined&&values[key]!==null&&String(values[key]).trim()!==''&&
       Number.isSafeInteger(n)&&n>=min&&n<=max)clean[key]=n;
  }
  const amenities=Array.isArray(values.amenities)?values.amenities:
    typeof values.amenities==='string'?values.amenities.split(/[,;]/):[];
  if(amenities.length)clean.amenities=[...new Set(amenities.filter(v=>typeof v==='string')
    .map(v=>v.trim().slice(0,60)).filter(Boolean))].slice(0,20);
  const type=safeText(values.property_type,40).toLowerCase();
  const allowed=['hotel','inn','holiday_house','beach_house','apartment','cabin','country_house','other'];
  if(allowed.includes(type))clean.property_type=type;
  // Price is opt-in, declared by the owner, not inferred from the platform URL.
  const rawPrice=values.price_from;
  if(typeof rawPrice==='number'||typeof rawPrice==='string'){
    const input=String(rawPrice).trim();
    const normalized=input.replace(/^R\$\s*/i,'').replace(/\s/g,'');
    const converted=/^\d{1,6},\d{1,2}$/.test(normalized)?normalized.replace(',','.'):
      /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(normalized)?
      normalized.replace(/\./g,'').replace(',','.'):
      /^\d{1,6}(?:\.\d{1,2})?$/.test(normalized)?normalized:null;
    const price=Number(converted);
    if(converted!==null&&Number.isFinite(price)&&price>=0&&price<=500000)
      clean.price_from=price.toFixed(2);
  }
  return clean;
}
// Offline file import: only data the owner selects is read in their browser.
// No fetch/proxy to Airbnb, Booking or an arbitrary URL is ever performed.
function discoveryOwnerImportCSV(raw){
  const input=String(raw||'').replace(/^\uFEFF/,'');
  if(!input||input.length>12000)return null;
  const head=input.split(/\r?\n/,1)[0];
  const delimiters=[';',',','\t'];
  const delimiter=delimiters.sort((a,b)=>head.split(b).length-head.split(a).length)[0];
  if(!head.includes(delimiter))return null;
  let field='',row=[],rows=[],quoted=false;
  for(let i=0;i<input.length;i++){
    const c=input[i];
    if(c==='"'){
      if(quoted&&input[i+1]==='"'){field+='"';i++;}
      else quoted=!quoted;
    }else if(!quoted&&c===delimiter){
      row.push(field.trim());field='';
    }else if(!quoted&&(c==='\n'||c==='\r')){
      row.push(field.trim());field='';
      if(row.some(Boolean))rows.push(row);
      row=[];
      if(c==='\r'&&input[i+1]==='\n')i++;
      if(rows.length>2)return null;
    }else field+=c;
  }
  if(quoted)return null;
  row.push(field.trim());
  if(row.some(Boolean))rows.push(row);
  if(rows.length!==2||rows[0].length!==rows[1].length||
     rows[0].length>40||rows[0].length<2)return null;
  const result=Object.create(null);
  for(let i=0;i<rows[0].length;i++){
    const key=rows[0][i].trim().toLowerCase().slice(0,80);
    if(!key||Object.hasOwn(result,key))return null;
    result[key]=rows[1][i].slice(0,3500);
  }
  return result;
}
function discoveryOwnerImportJSONLD(raw){
  if(typeof raw!=='string'||raw.length>131072)return null;
  const blocks=raw.match(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi)||[];
  for(const block of blocks.slice(0,30)){
    const open=block.match(/^<script\b([^>]*)>/i);
    if(!open||!/\btype\s*=\s*["']application\/ld\+json["']/i.test(open[1]))continue;
    const content=block.slice(open[0].length).replace(/<\/script\s*>$/i,'').trim();
    if(content.length>12000)continue;
    let decoded;
    try{decoded=JSON.parse(content);}catch{continue;}
    const candidates=Array.isArray(decoded)?decoded:[decoded];
    for(const obj of candidates.slice(0,15)){
      const nodes=Array.isArray(obj?.['@graph'])?obj['@graph'].slice(0,40):[obj];
      for(const node of nodes){
        if(!node||typeof node!=='object'||Array.isArray(node))continue;
        const types=Array.isArray(node['@type'])?node['@type']:[node['@type']];
        const matching=types.filter(x=>typeof x==='string').some(x=>
          /^(?:https?:\/\/schema\.org\/)?(?:Hotel|Motel|Hostel|LodgingBusiness|BedAndBreakfast|VacationRental|Accommodation|Apartment|House)$/i.test(x));
        if(!matching)continue;
        const address=node.address&&typeof node.address==='object'?node.address:{};
        const occupancy=node.occupancy&&typeof node.occupancy==='object'?
          node.occupancy.value:node.occupancy;
        const amenities=Array.isArray(node.amenityFeature)?node.amenityFeature
          .filter(v=>v&&typeof v==='object'&&v.value!==false&&v.value!=='false')
          .map(v=>v.name).filter(v=>typeof v==='string').slice(0,20):[];
        const result={
          title:node.name,description:node.description,
          city_name:address.addressLocality,state_code:address.addressRegion,
          guests:occupancy,bedrooms:node.numberOfBedrooms,
          beds:node.numberOfBeds,amenities
        };
        const type=types.join(' ').toLowerCase();
        result.property_type=/hotel/.test(type)?'hotel':
          /apartment/.test(type)?'apartment':/vacationrental|house/.test(type)?
          'holiday_house':'inn';
        const offers=Array.isArray(node.offers)?node.offers[0]:node.offers;
        if(offers&&typeof offers==='object'&&offers.priceCurrency==='BRL'&&
           (typeof offers.price==='number'||typeof offers.price==='string'))
          result.price_from=offers.price;
        return result;
      }
    }
  }
  return null;
}
function discoveryOwnerImportFileText(name,raw){
  const filename=String(name||'').toLowerCase();
  const text=String(raw||'').replace(/^\uFEFF/,'');
  if(!text||text.length>131072)return null;
  if(/\.csv$/.test(filename)){
    const record=discoveryOwnerImportCSV(text);
    return record?JSON.stringify(record):null;
  }
  if(/\.html?$/.test(filename)){
    const record=discoveryOwnerImportJSONLD(text);
    return record?JSON.stringify(record):null;
  }
  if(/\.(?:json|txt)$/.test(filename)&&text.length<=12000)
    return text;
  return null;
}
async function discoveryOwnerImportFile(event){
  const s=discoveryOwner;
  const input=event?.target;
  if(s.busy||!s.user||s.editor?.id)return false;
  const file=input?.files?.[0];
  const feedback=document.getElementById('discovery-owner-import-feedback');
  const show=message=>{if(feedback)feedback.textContent=message;};
  if(!file)return false;
  if(file.size<1||file.size>131072||
     !/\.(?:json|csv|txt|html|htm)$/i.test(String(file.name||''))){
    show('Escolha um arquivo JSON, CSV, TXT ou HTML de até 128 KB.');
    if(input)input.value='';
    return false;
  }
  try{
    const text=await file.text();
    const parsed=discoveryOwnerImportFileText(file.name,text);
    if(!parsed||!Object.keys(discoveryOwnerImportPayload(parsed)).length){
      show('Arquivo não reconhecido. Use um único imóvel em CSV, JSON, texto por campos ou HTML com dados estruturados de hospedagem.');
      return false;
    }
    const field=document.getElementById('discovery-owner-import-details');
    if(!field)return false;
    if(parsed.length>12000){show('Dados extraídos excedem o limite de 12 mil caracteres.');return false;}
    field.value=parsed;
    show('Arquivo lido no seu aparelho. Aplicando as informações ao cadastro…');
    return discoveryOwnerImportStay();
  }catch{
    show('Não foi possível ler o arquivo no aparelho. Tente JSON, CSV, TXT ou HTML válido.');
    return false;
  }finally{if(input)input.value='';}
}
function discoveryOwnerImportStay(){
  const s=discoveryOwner;
  if(s.busy||!s.user||s.editor?.id){return false;}
  const source=document.getElementById('discovery-owner-import-link')?.value||'';
  const details=document.getElementById('discovery-owner-import-details')?.value||'';
  const provider=discoveryOwnerImportSource(source);
  if(String(source).trim()&&!provider){
    const feedback=document.getElementById('discovery-owner-import-feedback');
    if(feedback)feedback.textContent='Use um link HTTPS válido de imóvel no Booking.com ou Airbnb, ou deixe o link vazio ao importar seu arquivo.';
    return false;
  }
  if(String(details).length>12000){
    s.error='O texto importado ultrapassa 12 mil caracteres.';
    s.notice='';render();return false;
  }
  const data=discoveryOwnerImportPayload(details);
  if(!data.title&&provider?.proposedTitle)data.title=provider.proposedTitle;
  if(!Object.keys(data).length){
    const feedback=document.getElementById('discovery-owner-import-feedback');
    if(feedback)feedback.textContent='Não encontrei informações suficientes. Cole os dados ou escolha um arquivo exportado do seu imóvel.';
    return false;
  }
  const ownerForm=document.getElementById('discovery-owner-form');
  const values=ownerForm?new FormData(ownerForm):null;
  // Preserve already typed contact data; never import phone numbers, uploads,
  // account IDs or owner identity from an untrusted third-party page.
  const snapshot={};
  for(const key of ['title','description','city_name','public_area','guests',
      'bedrooms','beds','units','property_type','price_from','amenities']){
    const v=String(values?.get(key)||'').trim();
    if(v)snapshot[key]=v.slice(0,3500);
  }
  const own=discoveryOwnerImportPayload(JSON.stringify(snapshot));
  // Only owner-entered contact can be retained; never take it from an import.
  for(const key of ['whatsapp_e164','state_code']){
    const v=String(values?.get(key)||'').trim();
    if(v)own[key]=v.slice(0,45);
  }
  s.formSeq++;
  s.editor={...own,...data,vertical:'stays'};
  s.kind='stays';
  s.error='';
  s.notice='Pré-preenchimento assistido a partir de '+(provider?.provider||'seus dados exportados')+'. Confira os dados, complete os campos obrigatórios e anexe suas próprias fotos antes de enviar para análise. Nenhuma reserva ou disponibilidade foi sincronizada.';
  render();return true;
}
// Suggested specialities keep the existing moderated free-text occupation.
function discoveryOwnerLocalDeparture(value){
  const date=new Date(value);
  if(!value||!Number.isFinite(date.getTime()))return '';
  const two=n=>String(n).padStart(2,'0');
  return date.getFullYear()+'-'+two(date.getMonth()+1)+'-'+two(date.getDate())+'T'+
    two(date.getHours())+':'+two(date.getMinutes());
}
function discoveryOwnerPhone(value){
  const clean=String(value||'').trim().replace(/[().\s-]/g,'');
  if(/^[1-9]\d{9,10}$/.test(clean))return '+55'+clean;
  if(/^55[1-9]\d{9,10}$/.test(clean))return '+'+clean;
  return /^\+[1-9]\d{7,14}$/.test(clean)?clean:'';
}
function discoveryOwnerIsDriver(kind,occupation){
  return kind==='rides'||(kind==='professionals'&&
    /(motot[aá]xi|moto.?taxi|motorista|t[aá]xi|taxista)/i.test(occupation||''));
}
function discoveryOwnerScope(){
  const s=discoveryOwner;
  return [s.sessionEpoch,s.formSeq,s.user?'editor':'login'].join('-');
}
// Transfer the existing controls only to the next paint of the same form.
// Never persist contact details, free text or private files in browser storage.
function discoveryOwnerCapture(){
  const s=discoveryOwner,doc=globalThis.document;
  s.previousForm=null;
  const form=doc?.getElementById?.(s.user?'discovery-owner-form':'owner-login');
  if(!form?.elements||form.dataset?.scope!==discoveryOwnerScope())return;
  const active=doc.activeElement;
  s.previousForm={form,active:form.contains(active)?active:null,listOpen:doc.getElementById('owner-list')?.open};
}
function discoveryOwnerRestore(){
  const s=discoveryOwner,prev=s.previousForm;
  s.previousForm=null;
  const doc=globalThis.document;
  const form=doc?.getElementById?.(s.user?'discovery-owner-form':'owner-login');
  if(!form?.elements||form.dataset?.scope!==discoveryOwnerScope())return discoveryOwnerFocus();
  const old=prev?.form;
  if(old&&old.dataset.scope===form.dataset.scope){
    const sameKind=old.dataset.kind===form.dataset.kind;
    for(const input of old.elements){
      if(input.type==='file'){
        // Never replay a file once its upload has started, even on a timeout.
        if(!sameKind||!input.files?.length||!input.id)continue;
        const target=doc.getElementById(input.id);
        if(target?.type==='file'&&form.contains(target)&&input.dataset.batch===target.dataset.batch)
          target.replaceWith(input);
        continue;
      }
      if(!input.name||input.name==='finish'||input.name==='vertical'||input.type==='submit')continue;
      const target=form.elements.namedItem(input.name);
      if(!target||target.type!==input.type)continue;
      target.value=input.value;
      if(input===prev.active&&!s.busy&&!s.focusAfter){
        target.focus({preventScroll:true});
        if(input.selectionStart!=null)target.setSelectionRange(input.selectionStart,input.selectionEnd);
      }
    }
    const list=doc.getElementById('owner-list');
    if(list&&prev.listOpen!=null)list.open=prev.listOpen;
    if(sameKind&&old.querySelector('#discovery-owner-documents')?.closest('details')?.open){
      const drawer=doc.getElementById('discovery-owner-documents')?.closest('details');
      if(drawer)drawer.open=true;
    }
    if(sameKind)for(const drawer of old.querySelectorAll('details[id]')){
      const target=doc.getElementById(drawer.id);
      if(target&&form.contains(target))target.open=drawer.open;
    }
    if(old.dataset.changed)form.dataset.changed='1';
  }
  if(s.user)discoveryOwnerPreview(form);
  discoveryOwnerFocus();
}
function discoveryOwnerFocus(){
  const s=discoveryOwner,doc=globalThis.document;
  if(s.focusAfter&&doc?.getElementById){
    const target=doc.getElementById(s.focusAfter);
    if(s.error&&target?.matches?.('input,select,textarea')){
      const feedback=doc.getElementById('owner-error');
      if(feedback){
        target.closest('label')?.after(feedback);
        target.setAttribute('aria-invalid','true');
        target.setAttribute('aria-describedby','owner-error');
        target.addEventListener('input',()=>{
          target.removeAttribute('aria-invalid');
          target.removeAttribute('aria-describedby');
          feedback.remove();s.error='';
        },{once:true});
      }
    }
    s.focusAfter='';
    target?.focus?.({preventScroll:true});
    target?.scrollIntoView?.({block:target?.id==='owner-designer'?'start':'center'});
  }
}
function discoveryOwnerInvalid(message,field){
  const s=discoveryOwner;
  s.notice='';s.error=message;s.focusAfter=field||'owner-error';
  render();
  return false;
}
function discoveryOwnerPreview(form){
  if(!form?.elements)return;
  const field=name=>form.elements.namedItem(name);
  const value=name=>String(field(name)?.value||'').trim();
  const show=(key,text)=>{
    const el=form.querySelector('[data-owner-preview="'+key+'"]');
    if(el){el.textContent=text;el.hidden=!text;}
  };
  const ride=form.dataset.kind==='rides';
  const driver=discoveryOwnerIsDriver(form.dataset.kind,value('occupation'));
  if(form.dataset.kind==='professionals')void discoveryOwnerCityHints(form,value('state_code'),driver);
  const portrait=form.querySelector('.owner-driver');
  if(portrait){
    portrait.hidden=!driver;
    const input=portrait.querySelector('input');
    input.disabled=!driver;
  }
  const place=[value('city_name'),value('state_code')].filter(Boolean).join(' / ');
  const route=[value('departure_city'),value('destination_city')].filter(Boolean).join(' → ');
  const date=new Date(value('departure_at')),seats=value('seats_available'),fee=value('proposed_cost_share');
  const facts=ride?[
    Number.isFinite(+date)?date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'',
    seats==='0'?'Sem vagas':seats?seats+(seats==='1'?' vaga':' vagas'):'',
    fee&&Number(fee)>=0?Number(fee).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})+' por vaga':''
  ]:[value('occupation'),value('service_area')];
  show('place',ride?route:value('city_name')?place:'');
  show('title',value('title')||'O título aparecerá aqui');
  show('facts',facts.filter(Boolean).join(' · '));
  show('description',value('description'));
  show('total',value('description').length+' / 3.500');
}
function discoveryOwnerSetOrigin(button){
  const form=button.form,city=form.elements.namedItem('city_name');
  if(!city.value.trim()){city.focus();return;}
  form.elements.namedItem('departure_city').value=city.value.trim();
  form.elements.namedItem('departure_state').value=form.elements.namedItem('state_code').value;
  form.dataset.changed='1';
  discoveryOwnerPreview(form);
  form.elements.namedItem('destination_city').focus();
}
function discoveryOwnerMayReplace(){
  const form=globalThis.document?.getElementById?.('discovery-owner-form');
  return !form?.dataset?.changed||globalThis.confirm?.('Descartar as edições deste anúncio que ainda não foram salvas?');
}
function discoveryOwnerSuggestOccupation(value){
 const allowed=['Mototáxi','Motorista de carro / táxi','Frete e mudança','Entregador / motoboy'];
 if(!allowed.includes(value))return false;
 const field=document.querySelector?.('#discovery-owner-form [name="occupation"]');
 if(!field)return false;
 field.value=value;
 if(field.form){field.form.dataset.changed='1';discoveryOwnerPreview(field.form);}
 field.focus?.();
 return true;
}
function discoveryOwnerStateField(name,label,value,choose=false){
  return '<label>'+label+'<select name="'+name+'" required aria-label="'+label+'">'+
    (choose?'<option value="">UF</option>':'')+
    discoveryOwnerStates.map(x=>'<option value="'+x+'"'+((value||(choose?'':'RS'))===x?' selected':'')+'>'+x+'</option>').join('')+
    '</select></label>';
}
function discoveryOwnerTypeFields(type,d){
  if(type==='professionals')return (
    '<h3 class="owner-section">Seu serviço</h3><details id="owner-presets" class="discovery-owner-specialties"><summary>Atalhos para serviços de transporte</summary>'+
    [['Mototáxi','🏍️ Mototáxi'],['Motorista de carro / táxi','🚕 Motorista / táxi'],
     ['Frete e mudança','🚚 Frete e mudança'],['Entregador / motoboy','📦 Entregas']].map(([value,label])=>
      '<button type="button" data-occupation="'+esc(value)+'" onclick="discoveryOwnerSuggestOccupation(this.dataset.occupation)">'+label+'</button>'
    ).join('')+
    '<p class="tiny muted">Escolha uma sugestão ou descreva outra especialidade. Transporte de passageiros deve cumprir as regras locais. O cadastro não equivale a licença.</p></details>'+
    discoveryOwnerField('occupation','Profissão ou especialidade',d.occupation,'text','required minlength="3" maxlength="100"')+
    discoveryOwnerField('service_area','Onde atende',d.service_area,'text','required minlength="3" maxlength="200"')+
    discoveryOwnerField('years_experience','Anos de experiência (opcional)',d.years_experience,'number','min="0" max="80"')
  );
  if(type==='rides')return (
    '<div class="owner-section owner-route-top"><h3>Trajeto e saída</h3><button type="button" onclick="discoveryOwnerSetOrigin(this)">Usar cidade do anúncio como origem</button></div>'+
    '<div class="owner-place">'+
    discoveryOwnerField('departure_city','Cidade de origem',d.departure_city,'text','required minlength="2" maxlength="120"')+
    discoveryOwnerStateField('departure_state','UF de origem',d.departure_state)+'</div><div class="owner-place">'+
    discoveryOwnerField('destination_city','Cidade de destino',d.destination_city,'text','required minlength="2" maxlength="120"')+
    discoveryOwnerStateField('destination_state','UF de destino',d.destination_state)+'</div>'+
    discoveryOwnerField('departure_at','Saída no horário do seu aparelho',discoveryOwnerLocalDeparture(d.departure_at),'datetime-local','id="owner-departure" required')+
    '<div class="owner-pair">'+
    discoveryOwnerField('seats_total','Vagas totais',d.seats_total||1,'number','required min="1" max="8"')+
    discoveryOwnerField('seats_available','Vagas disponíveis',d.seats_available??1,'number','id="owner-seats" required min="0" max="8"')+'</div>'+
    discoveryOwnerField('proposed_cost_share','Contribuição por vaga (R$), opcional',d.proposed_cost_share_cents===null?'':d.proposed_cost_share_cents===undefined?'':Number(d.proposed_cost_share_cents)/100,'number','min="0" max="5000" step=".01"')+
    '<label>Trajeto e paradas (opcional)<textarea name="route_notes" maxlength="600" rows="3" placeholder="Explique as paradas combinadas, sem publicar endereço residencial">'+esc(d.route_notes||'')+'</textarea></label>'
  );
  const types=[['holiday_house','Casa de temporada'],['beach_house','Casa de praia'],['inn','Pousada'],
    ['hotel','Hotel'],['apartment','Apartamento'],['cabin','Cabana'],
    ['country_house','Casa de campo'],['other','Outros']];
  return '<label>Tipo de hospedagem<select name="property_type" required>'+
    types.map(([v,t])=>'<option value="'+v+'"'+(d.property_type===v?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
    discoveryOwnerField('guests','Capacidade de hóspedes',d.guests||2,'number','required min="1" max="80"')+
    discoveryOwnerField('bedrooms','Quartos',d.bedrooms??1,'number','required min="0" max="60"')+
    discoveryOwnerField('beds','Camas',d.beds??1,'number','required min="1" max="120"')+
    discoveryOwnerField('units','Unidades disponíveis no imóvel',d.units??1,'number','required min="1" max="250"')+
    discoveryOwnerField('price_from','Valor anunciado a partir de (R$, opcional)',d.price_from_brl_cents===null?'':d.price_from_brl_cents===undefined?'':Number(d.price_from_brl_cents)/100,'number','min="0" max="500000" step=".01"')+
    '<label>Período do preço<select name="price_unit">'+
      [['night','Por noite'],['stay','Por estadia'],['week','Por semana']].map(([value,label])=>
        '<option value="'+value+'"'+((d.price_unit||'night')===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
    '<label>Comodidades (separe por vírgulas)<textarea name="amenities" maxlength="1200" rows="3" placeholder="Ex.: Wi-Fi, estacionamento, cozinha">'+esc(Array.isArray(d.amenities)?d.amenities.join(', '):'')+'</textarea></label>';
}
// Publication is a moderation state. The public search also checks the city,
// the departure time and remaining seats. Verify only the selected listing.
function discoveryOwnerRideState(x){
 if(x?.vertical!=='rides')return '';
 const seats=x.liveSeats,at=Date.parse(seats?.departure_at||'');
 if(Number.isFinite(at)&&at<=Date.now())return 'Viagem encerrada. O horário de saída já passou.';
 if(!Number.isFinite(at)||!Number.isInteger(seats.seats_available)||!Number.isInteger(seats.seats_total)||
    seats.seats_total<1||seats.seats_total>8||seats.seats_available<0||seats.seats_available>seats.seats_total)
  return 'Não foi possível conferir as vagas. Atualize a lista.';
 return seats.seats_available===0?'Carona lotada. Atualize as vagas se houver desistência.':'';
}
function discoveryOwnerVisible(x){
 const s=discoveryOwner,v=s.visibility;
 return !!(s.user&&x?.status==='published'&&v?.listing===x&&v.userId===s.user.id&&
  v.status==='visible'&&Date.now()<v.until&&!discoveryOwnerRideState(x));
}
function discoveryOwnerFollow(id){
 const s=discoveryOwner;
 if(discoveryOwnerVisible(s.items.find(x=>x.id===id)))return true;
 if(s.visibility?.listing?.id===id)s.visibility.status='expired';
 s.focusAfter='owner-card-'+id;
 if(discoveryOwnerRoute())render();
 return false;
}
async function discoveryOwnerCheck(id){
 const s=discoveryOwner,x=s.items.find(item=>item.id===id);
 if(s.busy||!s.client||!s.user||!discoveryOwnerPublishedLink(x))return;
 if(discoveryOwnerRideState(x)){discoveryOwnerFollow(id);return;}
 const design=s.visibility?.listing===x&&s.visibility.design===true;
 const epoch=s.sessionEpoch,v={listing:x,userId:s.user.id,status:'checking',design};
 s.visibility=v;
 const current=()=>s.visibility===v&&discoveryOwnerSessionValid(epoch,v.userId)&&s.items.includes(x);
 if(discoveryOwnerRoute())render();
 try{
  const {data,error}=await s.client.rpc('discovery_public_search',{
   p_vertical:x.vertical,p_listing_id:id,p_limit:1,p_offset:0
  });
  if(!current())return;
  if(error||!Array.isArray(data)||data.length>1)throw Error('Invalid public response');
  const row=data[0],ride=x.vertical==='rides';
  if(data.length&&(row?.id!==id||row.vertical!==x.vertical))throw Error('Public listing mismatch');
  v.time=Date.now();
  v.until=Math.min(v.time+300000,ride?Date.parse(row?.departure_at||''):Infinity);
  v.status=row&&v.until>v.time&&(!ride||(Number.isInteger(row.seats_available)&&row.seats_available>0))
   ?'visible':'hidden';
 }catch{
  if(!current())return;
  v.status='failed';
 }
 if(discoveryOwnerRoute()){
  s.focusAfter=v.design&&v.status==='visible'?'owner-designer':'owner-card-'+id;render();
 }
}
function discoveryOwnerDesign(id){
 const s=discoveryOwner;
 const closing=s.visibility?.listing?.id===id&&s.visibility.design;
 if(!closing&&!discoveryOwnerFollow(id))return;
 s.visibility.design=!closing;
 s.focusAfter=s.visibility.design?'owner-designer':'owner-card-'+id;
 render();
}
function discoveryOwnerBrowse(filter,page=0){
 const s=discoveryOwner;
 if(s.busy||!s.user)return;
 s.filter=filter;s.page=page;s.visibility=null;s.focusAfter='owner-filter';render();
}
async function discoveryOwnerReload(){
 const s=discoveryOwner;
 if(!s.user||s.busy)return;
 const epoch=s.sessionEpoch,userId=s.user.id;
 s.busy=true;s.notice='';s.error='';s.visibility=null;render();
 try{
  if(await discoveryOwnerRefresh()&&discoveryOwnerSessionValid(epoch,userId))
   s.notice='Lista atualizada.';
 }catch{
  if(discoveryOwnerSessionValid(epoch,userId))s.error='Não foi possível atualizar. A lista ainda mostra a última consulta.';
 }
 if(!discoveryOwnerSessionValid(epoch,userId))return;
 s.busy=false;s.focusAfter=s.error?'owner-error':'owner-notice';
 if(discoveryOwnerRoute())render();
}
function discoveryOwnerStamp(raw){
 return discoveryOwnerLocalDeparture(raw)?new Date(raw).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'';
}
function discoveryOwnerPage(){
  const s=discoveryOwner;
  if(!discoveryOwnerRoute())return shell('<section><h1>Não encontrado</h1></section>');
  discoveryOwnerCapture();
  const managing=s.serviceIntent==='meus-anuncios'&&!s.editor&&!s.composing;
  const isRide=(s.editor?.vertical||s.kind)==='rides';
  const trade=!isRide&&!s.editor?.id&&discoveryOwnerTrade(s.serviceIntent);
  const preset=trade||(!isRide&&!s.editor?.id&&discoveryOwnerTransportPresets[s.serviceIntent])||null;
  const regional=!isRide&&!s.editor&&s.phase!=='failed'&&
    ['moto','carro'].includes(s.phase==='idle'?discoveryOwnerSignupIntent():s.serviceIntent)&&discoveryOwnerDriverArea();
  const returnUrl=isRide?'/#rides':preset?'/?servico='+encodeURIComponent(s.serviceIntent)+'#professionals':'/#professionals';
  const header='<header class="discovery-owner-intro"><div><span class="section-kicker">TAMÃO • ANÚNCIOS</span>'+
    '<h1>'+(managing?'Meus anúncios':isRide?'Ofereça uma carona.':trade?'Anuncie como '+esc(trade.name.toLowerCase())+'.':preset?'Anuncie seus serviços de '+esc(preset.label)+' no TAMÃO.':
      'Anuncie seus serviços e caronas.')+'</h1>'+
    (regional?'<p id="owner-local-area" role="status">Conferindo o município de atendimento…':
    '<p>'+(managing?'Acompanhe a análise, corrija seus dados e confira o que aparece na busca.':isRide?'Combine a viagem diretamente com os passageiros.':'Mostre seu trabalho e onde você atende.'))+'</p></div>'+
    (managing?'<a class="owner-return" href="/#home">Voltar ao início</a>':
    '<a class="owner-return" '+(regional?'id="owner-local-search"':'href="'+returnUrl+'"')+'>'+(isRide?'Ver caronas':'Encontrar profissionais')+' <span aria-hidden="true">↗</span></a>')+'</header>';
  const note=s.notice?'<p id="owner-notice" tabindex="-1" role="status" class="discovery-owner-message">'+esc(s.notice)+'</p>':'';
  const error=s.error?'<p id="owner-error" tabindex="-1" role="alert" class="discovery-owner-error">'+esc(s.error)+'</p>':'';
  if(s.phase==='idle'||s.phase==='loading')return shell('<section class="section discovery-owner">'+header+
    '<p role="status">Preparando sua área de anúncios…</p></section>');
  if(s.phase==='failed')return shell('<section class="section discovery-owner">'+header+error+
    '<button type="button" class="secondary" onclick="discoveryOwnerRetryInit()">Tentar conectar novamente</button></section>');
  if(!s.user)return shell('<section class="section discovery-owner owner-guest">'+header+
    '<div class="owner-entry"><form id="owner-login" data-scope="'+discoveryOwnerScope()+'" class="discovery-owner-auth" onsubmit="return discoveryOwnerLogin(event)">'+
    '<h2>'+(s.notice?'Confira sua caixa de entrada':'Acesse seus anúncios')+'</h2>'+note+error+
    '<label>Seu e-mail<input type="email" name="email" autocomplete="email" required maxlength="254" placeholder="voce@exemplo.com"'+(s.busy?' readonly':'')+'></label>'+
    '<button class="primary" type="submit"'+(s.busy?' disabled':'')+'>'+(s.busy?'Solicitando link…':s.notice?'Solicitar outro link':'Receber link de acesso')+'</button>'+
    '<p>Abra o link no seu e-mail para continuar. Você pode usar o mesmo acesso para editar anúncios.</p>'+
    '</form><aside class="owner-steps">'+(managing?
      '<h2>Encontre seu anúncio</h2><p>Use o mesmo e-mail do cadastro. Você poderá consultar a revisão, atualizar vagas ou pausar um anúncio publicado.</p>':
      '<h2>Como anunciar</h2><ol>'+
      '<li>'+(isRide?'Informe o trajeto, o horário e as vagas.':'Descreva seu serviço e a região que atende.')+'</li>'+
      '<li>'+(isRide||['moto','carro'].includes(s.serviceIntent)?'Inclua uma foto de rosto de quem vai dirigir.':'Informe seu WhatsApp e escolha as fotos públicas.')+'</li>'+
      '<li>Salve um rascunho ou envie para análise.</li></ol>'+
      '<p>O anúncio só aparece após análise e liberação da modalidade na cidade.</p>')+'</aside></div></section>');
  const labels={professionals:'Profissionais',rides:'Caronas',stays:'Hospedagens',draft:'Rascunho',review:'Em análise',
    rejected:'Precisa de ajustes',paused:'Pausado',published:'Publicado',archived:'Arquivado'};
  const states=['rejected','review','published','paused','draft','archived'];
  const counts=new Map(states.map(k=>[k,s.items.filter(x=>x.status===k).length]));
  if(!counts.get(s.filter))s.filter='';
  const rows=s.items.filter(x=>!s.filter||s.filter===x.status);
  const size=4,start=Math.min(s.page,Math.max(0,Math.ceil(rows.length/size)-1))*size;
  const options=states.filter(k=>counts.get(k)).map(k=>
    `<option value="${k}"${s.filter===k?' selected':''}>${labels[k]} (${counts.get(k)})</option>`).join('');
  const toolbar=`<div class="owner-tools">
    ${s.items.length?`<label>Filtrar por situação<select id="owner-filter" onchange="discoveryOwnerBrowse(this.value)"${s.busy?' disabled':''}><option value="">Todos (${s.items.length})</option>${options}</select></label>`:''}
    <button type="button" class="secondary" onclick="discoveryOwnerReload()"${s.busy?' disabled':''}>Atualizar lista</button>
    </div>`;
  const pages=rows.length>size?`<div class="owner-pages">
    <button type="button" class="secondary" onclick="discoveryOwnerBrowse(discoveryOwner.filter,${start/size-1})"${start?'':' disabled'}>Anterior</button>
    <small>${start+1}–${Math.min(start+size,rows.length)} de ${rows.length}</small>
    <button type="button" class="secondary" onclick="discoveryOwnerBrowse(discoveryOwner.filter,${start/size+1})"${start+size<rows.length?'':' disabled'}>Próxima</button></div>`:'';
  let designer='';
  const cards=rows.slice(start,start+size).map(x=>{
    const id=String(x.id||'');
    if(!/^[a-f0-9-]{36}$/.test(id))return '';
    const rejected=x.status==='rejected',paused=x.status==='paused',published=x.status==='published';
    const canEdit=['draft','rejected','paused'].includes(x.status);
    const missingPhoto=x.status==='draft'&&['rides','professionals'].includes(x.vertical)&&!x.photo_urls?.length;
    const editLabel=rejected?'Revisar e corrigir':paused?'Reabrir como rascunho':missingPhoto?'Editar e incluir foto':'Editar';
    const edit=canEdit?`<button type="button" onclick="discoveryOwnerOpen('${id}')">${editLabel}</button>`:'';
    const needsCleanup=discoveryOwnerHasPendingDocuments(id);
    const review=canEdit&&!rejected&&!missingPhoto?`<button type="button" onclick="discoveryOwnerSubmit('${id}')"${needsCleanup?' disabled title="Conclua a limpeza dos comprovantes pendentes"':''}>Enviar para revisão</button>`:'';
    const pageKind=x.vertical==='professionals'&&['moto','carro'].includes(x.driverMode)?'driver':'listing';
    // A shortcut to the owner's availability controls, never a passenger request.
    const attend=published&&pageKind==='driver'&&discoveryOwnerPublishedLink(x)?
      `<a href="/?atender=${id}#mobility">Atender de ${x.driverMode}</a>`:'';
    const visible=discoveryOwnerVisible(x);
    const native=visible&&typeof globalThis.tamaoNativePagePublicLink==='function'?tamaoNativePagePublicLink(pageKind,id):'';
    const publicLink=visible?(native||discoveryOwnerPublishedLink(x)):'';
    const guard=`onclick="return discoveryOwnerFollow('${id}')"`;
    const share=publicLink?`<a class="secondary" ${guard} href="${esc(publicLink)}" target="_blank" rel="noopener noreferrer">Ver anúncio</a>
      <a class="secondary" ${guard} href="https://wa.me/?text=${encodeURIComponent('Encontre '+String(x.title||'').slice(0,120)+' no TAMÃO: '+publicLink)}" target="_blank" rel="noopener noreferrer">Compartilhar no WhatsApp</a>`:'';
    const v=s.visibility?.listing===x?s.visibility:null;
    const unavailable=published?discoveryOwnerRideState(x):'';
    const check=published&&!unavailable?`<button type="button" onclick="discoveryOwnerCheck('${id}')"${s.busy||v?.status==='checking'?' disabled':''}>${v?.status==='checking'?'Conferindo…':v?'Conferir novamente':'Conferir na busca'}</button>`:'';
    // A slow edit can outlive a share check. Keep the editor but withhold links.
    const editing=published&&v?.design&&v.userId===s.user.id;
    const design=(visible||editing)&&['professionals','rides'].includes(x.vertical)&&typeof tamaoParticipantNativePanel==='function'
     ?`<button type="button" onclick="discoveryOwnerDesign('${id}')" aria-expanded="${!!v.design}">${v.design?'Fechar personalização':'Personalizar página'}</button>`:'';
    if(design&&editing)designer=`<section id="owner-designer" tabindex="-1" class="owner-designer" onclick="if(event.target.closest('a'))return discoveryOwnerFollow('${id}')">
      <div class="owner-tools"><strong>${esc(x.title)}</strong><button type="button" class="secondary" onclick="discoveryOwnerDesign('${id}')">Voltar à lista</button></div>
      ${visible?'':`<div class="discovery-owner-actions"><p role="status">${esc(unavailable||'Confira a busca novamente para liberar o compartilhamento.')}</p>${check}</div>`}
      ${tamaoParticipantNativePanel(pageKind,id)}</section>`;
    const guidance={
      rejected:'Confira os dados e as fotos. Salve as correções e envie de novo para análise.',
      review:'Aguarde a análise. Atualize a lista para consultar o resultado.',
      draft:missingPhoto?(x.vertical==='rides'?'Falta a foto do rosto do motorista.':'Inclua uma foto real do trabalho para enviar à análise.'):'Confira os dados antes de enviar para análise.',
      paused:'Fora da busca. Reabrir para editar cancela a aprovação anterior.',
      archived:'Fora da busca pública.'
    };
    const info=published?unavailable||(visible?'Visível na busca às '+new Date(v.time).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'.':
      v?.status==='hidden'?'Fora da busca pública nesta consulta. Confira a disponibilidade na cidade.':
      v?.status==='failed'?'Não foi possível conferir a busca. Tente novamente.':
      ['expired','visible'].includes(v?.status)?'Consulta vencida. Confira novamente antes de compartilhar.':''):guidance[x.status];
    const stamp=x.status==='review'&&x.submitted_at?['Enviado em ',x.submitted_at]:['Atualizado em ',x.updated_at];
    const when=discoveryOwnerStamp(stamp[1]);
    const pause=x.status==='published'?'<button type="button" onclick="discoveryOwnerPause(\''+id+'\')">Pausar anúncio</button>':'';
    const seatInfo=x.vertical==='rides'&&x.status==='published'?x.liveSeats:null;
    const total=Number(seatInfo?.seats_total),available=Number(seatInfo?.seats_available);
    const canUpdate=seatInfo&&Number.isInteger(total)&&total>=1&&total<=8&&
      Number.isInteger(available)&&available>=0&&available<=total&&
      Date.parse(String(seatInfo.departure_at||''))>Date.now();
    const seats=canUpdate?
      '<form class="discovery-ride-seats" onsubmit="return discoveryOwnerUpdateRideSeats(event,\''+id+'\')">'+
      '<label>Vagas disponíveis agora (de '+total+') <input type="number" name="seats" min="0" max="'+total+
      '" step="1" required value="'+available+'"></label>'+
      '<button type="submit" class="secondary"'+(s.busy?' disabled':'')+'>Atualizar vagas</button>'+
      '<p class="tiny muted">Zero vagas retira a carona da busca. O TAMÃO não confirma reservas nem recebe pagamentos de caronas.</p></form>':
      '';
    return `<article class="discovery-owner-item" tabindex="-1" id="owner-card-${id}">
      <span class="owner-state${rejected?' owner-attention':!published||unavailable?' owner-neutral':''}">${esc(labels[x.status]||'Consulte a situação')}</span>
      <strong>${esc(x.title)}</strong>
      <small>${esc(labels[x.vertical]||'Anúncio')} · ${esc(x.city_name)} / ${esc(x.state_code)}</small>
      ${when?`<small>${stamp[0]}${esc(when)}</small>`:''}
      ${seatInfo&&discoveryOwnerStamp(seatInfo.departure_at)?`<small>Saída em ${esc(discoveryOwnerStamp(seatInfo.departure_at))}</small>`:''}
      ${info?`<p class="owner-tip" role="status">${esc(info)}</p>`:''}
      <div class="discovery-owner-actions">${attend+edit+review+share+design+check+pause}</div>${seats}</article>`;
  }).join('');
  const kind=s.editor?.vertical||s.kind;
  // Account metadata is only an editable contact suggestion, never proof of identity.
  const savedPhone=String(s.user?.user_metadata?.phone||'').trim();
  const digits=/^[+0-9().\s-]+$/.test(savedPhone)?savedPhone.replace(/\D/g,''):'';
  const contact=/^[1-9][0-9]{9,10}$/.test(digits)?'+55'+digits:
    /^55[1-9][0-9]{9,10}$/.test(digits)?'+'+digits:'';
  const d=s.editor||{...(kind==='professionals'&&preset?{occupation:preset.name}:{}),whatsapp_e164:contact};
  const isTransport=kind==='professionals'&&discoveryOwnerIsDriver(kind,d.occupation);
  const local=isTransport&&!s.editor?discoveryOwnerDriverArea():null;
  const form='<form id="discovery-owner-form" data-scope="'+discoveryOwnerScope()+'" data-kind="'+esc(kind)+'" class="discovery-owner-form" '+
    'oninput="if(event.target.name!==\'vertical\'){this.dataset.changed=1;discoveryOwnerPreview(this)}" onchange="if(event.target.type===\'file\')this.dataset.changed=1" '+
    'onsubmit="return discoveryOwnerSave(event)"'+(s.busy?' inert aria-busy="true"':'')+'>'+
    (s.serviceIntent==='meus-anuncios'?'<button class="owner-return" type="button" onclick="discoveryOwnerBack()">Voltar a Meus anúncios</button>':'')+
    '<h2 id="owner-heading" tabindex="-1">'+(s.editor?.status==='rejected'?'Corrigir anúncio':s.editor?.id?'Editar rascunho':'Novo anúncio')+'</h2>'+
    (s.editor?.id?'<p class="tiny muted">Tipo de anúncio · '+esc(labels[kind])+'</p>':
      '<label>O que deseja anunciar?<select name="vertical" onchange="discoveryOwnerTypeChanged(this.value)">'+
      Object.entries({professionals:'Profissionais',rides:'Caronas'})
        .map(([v,t])=>'<option value="'+v+'"'+(kind===v?' selected':'')+'>'+t+'</option>').join('')+
      '</select></label>')+
    (kind==='stays'&&!s.editor?.id?'<details class="discovery-owner-import" open><summary>Importar hospedagem do Booking, Airbnb ou arquivo</summary>'+
      '<p class="tiny muted">Cole o link do seu imóvel e, se tiver, os dados exportados ou copiados do seu próprio anúncio (Título, Descrição, Cidade, Hóspedes, Quartos, Camas, Comodidades, Preço). Os campos reconhecidos serão preenchidos aqui. Não acessamos nem copiamos fotos, avaliações, calendário ou reservas dessas plataformas.</p>'+
      '<label class="discovery-owner-import-primary">Selecionar arquivo exportado ou salvo do imóvel (JSON, CSV, TXT ou HTML; até 128 KB)<input type="file" accept=".json,.csv,.txt,.html,.htm" onchange="discoveryOwnerImportFile(event)"></label>'+
      '<p class="tiny muted">Ou cole o link do anúncio e as informações que são suas:</p>'+
      '<label>Link do seu anúncio (opcional com arquivo)<input id="discovery-owner-import-link" type="url" maxlength="1500" placeholder="https://www.booking.com/hotel/br/seu-imovel.html ou https://www.airbnb.com/rooms/12345678"></label>'+
      '<label>Informações do meu imóvel (formato Campo: valor ou JSON)<textarea id="discovery-owner-import-details" maxlength="12000" rows="5" placeholder="Título: Pousada no centro&#10;Descrição: Pousada com quartos completos e estacionamento perto do centro.&#10;Cidade: São Gabriel&#10;Hóspedes: 4&#10;Quartos: 2&#10;Camas: 3&#10;Comodidades: Wi-Fi, estacionamento"></textarea></label>'+
      '<p id="discovery-owner-import-feedback" class="tiny muted" role="status" aria-live="polite"></p>'+
      '<button type="button" class="secondary" onclick="discoveryOwnerImportStay()">Aproveitar informações no cadastro</button>'+
      '<p class="tiny muted">Só você pode confirmar que administra o imóvel e tem direito de usar os textos e fotos. A importação não cria reservas nem publica sem análise.</p></details>':'')+
    discoveryOwnerField('title','Título do anúncio',d.title,'text','required minlength="8" maxlength="120"')+
    '<label>Descrição <span class="owner-help">Mínimo de 30 caracteres <span data-owner-preview="total"></span></span><textarea name="description" minlength="30" maxlength="3500" rows="4" required>'+
      discoveryOwnerValue(d,'description')+'</textarea></label>'+
    '<h3 class="owner-section">Local e contato público</h3><div class="owner-place">'+
    discoveryOwnerField('city_name','Cidade do anúncio',d.city_name,'text','required minlength="2" maxlength="120" id="owner-city" list="owner-city-options"')+
    discoveryOwnerStateField('state_code','UF',d.state_code||local?.uf,isTransport)+'</div>'+
    (kind==='professionals'?'<datalist id="owner-city-options" data-owner-cities></datalist><p class="tiny muted" data-owner-area-note role="status" hidden></p>':'')+
    discoveryOwnerField('public_area','Bairro ou área aproximada (opcional)',d.public_area,'text','maxlength="140"')+
    discoveryOwnerField('whatsapp_e164','WhatsApp com DDD',d.whatsapp_e164,'tel','id="owner-phone" autocomplete="tel" placeholder="(55) 99999-9999" maxlength="24" required')+
    discoveryOwnerTypeFields(kind,d)+
    '<h3 class="owner-section">Fotos públicas</h3>'+
    (kind==='professionals'||kind==='rides'?
      '<div class="owner-driver"'+(discoveryOwnerIsDriver(kind,d.occupation)?'':' hidden')+'><label>'+(kind==='rides'?'Foto do rosto do motorista da carona':'Foto do rosto do motorista (para mototáxi, táxi ou motorista de carro)')+
      '<input id="discovery-owner-driver-portrait" data-batch="'+s.photosSeq+'" type="file" accept="image/jpeg,image/png,image/webp"></label>'+
      '<p class="tiny muted">A primeira foto pública deve mostrar claramente o rosto de quem vai dirigir, sem capacete nem óculos escuros. Anexe somente foto atual com autorização para exibição pública; ela será mostrada antes do contato. A foto não equivale à verificação oficial de identidade.</p></div>':'')+
    '<label>'+(kind==='rides'?'Fotos complementares da carona (opcionais; JPG, PNG ou WebP, até 5 MB)':'Fotos públicas do anúncio (ao menos uma para análise, JPG, PNG ou WebP, até 5 MB)')+'<input id="discovery-owner-photos" data-batch="'+s.photosSeq+'" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>'+
    '<details class="discovery-owner-import"'+(Array.isArray(d.documents)&&d.documents.length?' open':'')+'><summary>Comprovantes, somente quando necessários</summary>'+
    '<p class="tiny muted">Você é responsável pela regularidade da sua atividade. Não envie documentos pessoais sem necessidade.</p>'+
    '<label>Comprovantes para análise privada (PDF ou imagem, até 10 MB; máximo de 4 por envio)<input id="discovery-owner-documents" data-batch="'+s.docsSeq+'" name="documents" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" multiple></label>'+
    '<p class="tiny muted">Comprovantes não aparecem no anúncio: somente você e o superadministrador podem consultar esses arquivos. Envie apenas documentos necessários.</p>'+
    (Array.isArray(d.documents)&&d.documents.length?
      '<div class="discovery-owner-documents"><p class="tiny muted">Comprovantes anexados: '+d.documents.length+
      '. A remoção fica disponível somente enquanto o anúncio está em rascunho ou rejeitado.</p>'+
      (['draft','rejected'].includes(d.status)?d.documents.map((doc,i)=>
        /^[0-9a-f-]{36}$/.test(String(doc.id||''))?
          '<button type="button" onclick="discoveryOwnerRemoveDocument(&quot;'+doc.id+'&quot;)">Remover comprovante '+(i+1)+'</button>':''
      ).join(''):'')+'</div>':'')+'</details>'+
    (Array.isArray(d.photo_urls)&&d.photo_urls.length?
      '<div class="discovery-owner-photos">'+d.photo_urls.map((p,i)=>{
        const url=discoveryOwnerPhotoUrl(p);
        if(!url)return '';
        const removable=['draft','rejected'].includes(d.status)&&
          String(p).startsWith(s.user.id+'/');
        return '<div class="discovery-owner-photo"><img src="'+esc(url)+'" loading="lazy" alt="Foto '+(i+1)+' do anúncio">'+
          (removable?'<button type="button" onclick="discoveryOwnerRemovePhoto(&quot;'+esc(p)+'&quot;)">Remover foto '+(i+1)+'</button>':'')+'</div>';
      }).join('')+'</div>':'')+
    (s.pendingDocumentRemovals.length?'<div class="discovery-owner-documents" role="status">'+
      '<p>Há '+s.pendingDocumentRemovals.length+' comprovante(s) para terminar de limpar. O anúncio afetado não pode ser enviado para revisão enquanto isso.</p>'+
      '<button type="button" onclick="discoveryOwnerRetryDocumentCleanup()"'+(s.busy?' disabled':'')+
      '>Repetir limpeza de comprovantes</button></div>':'')+
    (s.pendingPhotoRemovals.length?'<button type="button" onclick="discoveryOwnerRetryPhotoCleanup()">'+
      'Repetir limpeza de '+s.pendingPhotoRemovals.length+' foto(s) pendente(s)</button>':'')+
    (kind==='stays'?'':'<details class="owner-preview" id="owner-preview"><summary>Conferir prévia do anúncio</summary>'+
      '<article><small data-owner-preview="place"></small><h3 data-owner-preview="title"></h3>'+
      '<strong data-owner-preview="facts"></strong><p data-owner-preview="description"></p></article>'+
      '<p class="tiny muted">Prévia dos textos. O WhatsApp ficará disponível para contato no anúncio publicado.</p></details>')+
    '<div class="discovery-owner-actions owner-finish">'+
      '<button type="submit" name="finish" value="review" class="primary"'+
        (s.busy||discoveryOwnerHasPendingDocuments(s.editor?.id)?' disabled':'')+
        '>'+(s.busy?'Aguarde…':'Salvar e enviar para análise')+'</button>'+
      '<button type="submit" name="finish" value="draft" class="secondary"'+(s.busy?' disabled':'')+
        '>Somente salvar rascunho</button></div>'+
    '<p class="tiny muted">O anúncio só aparece para visitantes depois da revisão e da abertura da modalidade nesta cidade.</p>'+
    '</form>';
  const library=`<section class="owner-library">
      <details id="owner-list"${managing||cards&&!s.editor?.id&&(s.notice||globalThis.matchMedia?.('(min-width:761px)').matches)?' open':''}>
      <summary id="owner-list-title">Meus anúncios <span>${s.items.length}</span>${counts.get('rejected')?`<span class="owner-attention">Ajustes (${counts.get('rejected')})</span>`:''}</summary>
      ${toolbar}${s.items.length===100?'<small>Exibindo os 100 anúncios mais recentes.</small>':''}
      <div class="owner-cards">${cards||'<p>Nenhum anúncio cadastrado.</p>'}</div>${pages}
      <p class="tiny muted">Hospedagens temporariamente indisponíveis para novos anúncios.</p></details>
      ${managing||cards||s.editor?.id?'<button type="button" class="secondary" onclick="discoveryOwnerNew()">Novo anúncio</button>':''}</section>`;
  return shell('<section class="section discovery-owner">'+header+note+error+
    '<div class="discovery-owner-top"><strong>'+esc(s.user.email||'Conta verificada')+'</strong>'+
    (!isRide&&(['moto','carro'].includes(s.serviceIntent)||s.items.some(x=>x.status==='published'&&x.driverMode))
      ?'<a href="/?atender=1#mobility">Área do motorista</a>':'')+
    '<button type="button" onclick="discoveryOwnerLogout()">Sair</button></div>'+
    designer+'<div class="discovery-owner-layout'+(managing?' owner-managing':'')+'">'+library+
      (managing?'':form)+'</div></section>');
}
// Invalidate pending private data responses before switching identities.
function discoveryOwnerClearPrivateState(){
  const s=discoveryOwner;
  s.sessionEpoch++;s.refreshSeq++;
  s.visibility=null;s.filter='';s.page=0;s.composing=false;
  globalThis.tamaoNativeForgetListings?.();
  s.previousForm=null;s.focusAfter='';s.formSeq++;
  s.user=null;s.items=[];s.editor=null;s.pendingPhotoRemovals=[];s.pendingDocumentRemovals=[];
  s.notice='';s.error='';s.busy=false;
}
function discoveryOwnerSessionValid(epoch,userId){
  const s=discoveryOwner;
  return s.sessionEpoch===epoch&&s.user?.id===userId;
}
function discoveryOwnerVerifiedListing(id,expectedStatus,fields=null,photos=null){
  const owner=discoveryOwner;
  const saved=(Array.isArray(owner.items)?owner.items:[]).find(x=>x?.id===id);
  if(!saved||!Array.isArray(expectedStatus)||!expectedStatus.includes(saved.status))return null;
  if(fields&&Object.entries(fields).some(([key,value])=>saved[key]!==value))return null;
  if(photos){
    if(!Array.isArray(saved.photo_urls)||saved.photo_urls.length!==photos.length||
       photos.some((key,index)=>saved.photo_urls[index]!==key))return null;
  }
  return saved;
}
function discoveryOwnerRequireConfirmedListing(id,status,fields=null,photos=null){
  const confirmed=discoveryOwnerVerifiedListing(id,status,fields,photos);
  if(!confirmed)throw Object.assign(new Error('LISTING_READBACK_UNCONFIRMED'),
    {code:'LISTING_READBACK_UNCONFIRMED'});
  return confirmed;
}
async function discoveryOwnerInit(){
  const s=discoveryOwner;if(s.phase!=='idle')return;
  const returningFromOtp=globalThis.discoveryOwnerReturnPending?.()===true;
  let sdkInitialized=false;
  s.phase='loading';
  s.serviceIntent=discoveryOwnerSignupIntent();
  if(s.serviceIntent&&!s.editor)s.kind=s.serviceIntent==='carona'?'rides':'professionals';
  try{
    const sdk=await loadSupabaseBrowser();
    s.client=sdk.createClient(CHAMA_BACKEND.url,CHAMA_BACKEND.publishableKey,{
      auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,
        storageKey:'tamao-discovery-auth'},global:{fetch:chamaFetch}
    });
    const response=await s.client.auth.getUser();
    sdkInitialized=true;
    s.user=response?.data?.user||null;
    s.phase='ready';
    // Cross-tab sign-out/account switch must discard private drafts immediately.
    s.client.auth.onAuthStateChange?.((event,session)=>{
      if(event==='SIGNED_OUT'){
        discoveryOwnerClearPrivateState();
        if(discoveryOwnerRoute())render();
        return;
      }
      if((event==='SIGNED_IN'||event==='TOKEN_REFRESHED')&&session?.user?.id&&
         session.user.id!==s.user?.id){
        discoveryOwnerClearPrivateState();
        s.user=session.user;
        s.pendingPhotoRemovals=discoveryOwnerReadPendingPhotoRemovals(s.user.id);
        s.pendingDocumentRemovals=discoveryOwnerReadPendingDocumentRemovals(s.user.id);
        const epoch=s.sessionEpoch,userId=s.user.id;
        // Avoid awaiting Supabase network calls inside its auth callback.
        Promise.resolve().then(()=>discoveryOwnerRefresh()).then(updated=>{
          if(updated&&discoveryOwnerSessionValid(epoch,userId)&&discoveryOwnerRoute())render();
        }).catch(()=>{
          if(discoveryOwnerSessionValid(epoch,userId)){
            s.error='Não foi possível atualizar os anúncios desta conta.';
            if(discoveryOwnerRoute())render();
          }
        });
        if(discoveryOwnerRoute())render();
      }
    });
    if(s.user){
      s.pendingPhotoRemovals=discoveryOwnerReadPendingPhotoRemovals(s.user.id);
      s.pendingDocumentRemovals=discoveryOwnerReadPendingDocumentRemovals(s.user.id);
      await discoveryOwnerRefresh();
    }
  }catch(e){s.phase='failed';s.error='Não foi possível conectar ao cadastro. Verifique a conexão e tente novamente.';}
  if(returningFromOtp&&sdkInitialized){
    // getUser() waits for the Supabase URL-session initialization. Restore
    // navigation only after this step; do not expose a callback token in an
    // app link or place it in query parameters.
    const clean=new URL(location.href);
    clean.searchParams.delete('advertise');
    clean.hash='advertise';
    history.replaceState(null,'',clean.pathname+clean.search+clean.hash);
  }
  if(discoveryOwnerRoute())render();
}
function discoveryOwnerAfterRender(){
  if(!discoveryOwnerRoute()){discoveryOwner.previousForm=null;return;}
  if(discoveryOwner.phase==='idle')discoveryOwnerInit();
  else discoveryOwnerRestore();
  if(discoveryOwner.phase==='ready')void discoveryOwnerLocalIntro();
}
function discoveryOwnerRetryInit(){
  if(discoveryOwner.phase!=='failed')return;
  discoveryOwner.phase='idle';discoveryOwner.error='';
  discoveryOwnerInit();
  if(discoveryOwnerRoute())render();
}
async function discoveryOwnerRefresh(){
  const s=discoveryOwner;if(!s.client||!s.user)return false;
  s.visibility=null;
  const ownerId=s.user.id,epoch=s.sessionEpoch,seq=++s.refreshSeq;
  const current=()=>discoveryOwnerSessionValid(epoch,ownerId)&&s.refreshSeq===seq;
  const {data,error}=await s.client.rpc('discovery_my_listings');
  if(!current())return false;
  if(error)throw error;
  if(!Array.isArray(data))throw Error('Invalid owner listings response');
  const items=data.filter(x=>x&&/^[a-f0-9-]{36}$/.test(String(x.id||'')));
  // A single owner-scoped read identifies actual approved transport profiles.
  // The server independently checks the listing, occupation and city on publish.
  const professionalIds=items.filter(x=>x.vertical==='professionals'&&x.status==='published')
   .map(x=>x.id);
  let driverDetails=[];
  if(professionalIds.length){
   const result=await s.client.from('discovery_professional_details')
    .select('listing_id,occupation').in('listing_id',professionalIds);
   if(!current())return false;
   if(!result.error&&Array.isArray(result.data))driverDetails=result.data;
  }
  const modes=new Map(driverDetails.map(d=>{
   const occupation=String(d.occupation||'');
   const mode=/(motot[aá]xi|moto.?taxi)/i.test(occupation)?'moto':
    /(motorista|t[aá]xi|taxista)/i.test(occupation)?'carro':'';
   return [d.listing_id,mode];
  }));
  // Preserve original references for every ordinary listing. Only actual
  // motorist profiles need a specialized page discriminator.
  const withDriver=items.map(x=>{
   const mode=modes.get(x.id)||'';
   return mode?{...x,driverMode:mode}:x;
  });
  const rideIds=withDriver.filter(x=>x.vertical==='rides'&&x.status==='published').map(x=>x.id);
  if(!rideIds.length){s.visibility=null;s.items=withDriver;return true;}
  // The owner's authenticated RLS view returns only these approved rides.
  const seats=await s.client.from('discovery_ride_details')
    .select('listing_id,seats_total,seats_available,departure_at').in('listing_id',rideIds);
  if(!current())return false;
  if(seats.error||!Array.isArray(seats.data))throw seats.error||Error('Invalid seats response');
  const byId=new Map(seats.data.filter(x=>rideIds.includes(x.listing_id)).map(x=>[x.listing_id,x]));
  s.visibility=null;s.items=withDriver.map(x=>byId.has(x.id)?{...x,liveSeats:byId.get(x.id)}:x);
  return true;
}
async function discoveryOwnerUpdateRideSeats(ev,id){
 ev?.preventDefault?.();
 const s=discoveryOwner,listing=s.items.find(x=>x.id===id);
 const total=Number(listing?.liveSeats?.seats_total);
 const raw=String(new FormData(ev.target).get('seats')??'').trim();
 if(s.busy||!s.client||!s.user||listing?.vertical!=='rides'||listing?.status!=='published'||
  !(Date.parse(listing.liveSeats?.departure_at||'')>Date.now())||
  !Number.isInteger(total)||total<1||total>8||!/^(?:0|[1-8])$/.test(raw)||Number(raw)>total){
  s.error='Informe uma quantidade de vagas entre zero e a capacidade do veículo.';
  if(discoveryOwnerRoute())render();
  return false;
 }
 const ownerId=s.user.id,epoch=s.sessionEpoch,available=Number(raw);
 const same=()=>discoveryOwnerSessionValid(epoch,ownerId);
 s.visibility=null;s.busy=true;s.error='';s.notice='';
 try{
  const result=await s.client.rpc('discovery_update_ride_seats',{
   p_listing_id:id,p_seats_available:available
  });
  if(!same())return false;
  if(result.error||result.data!==available)throw result.error||Error('Seat count not confirmed');
  const current=await discoveryOwnerRefresh();
  if(!same())return false;
  if(!current||s.items.find(x=>x.id===id)?.liveSeats?.seats_available!==available)
   throw Error('Readback unavailable');
  s.focusAfter='owner-notice';
  s.notice=available===0?'Carona sem vagas: retirada das buscas públicas.':
   'Vagas atualizadas. Confira a carona na busca antes de compartilhar.';
 }catch(e){if(same()){s.error=discoveryOwnerError(e);s.focusAfter='owner-error';}}
 if(!same())return false;
 s.busy=false;if(discoveryOwnerRoute())render();
 return false;
}
function discoveryOwnerError(error){
  if(error?.code==='LISTING_READBACK_UNCONFIRMED'||error?.message==='LISTING_READBACK_UNCONFIRMED')
    return 'A alteração do anúncio não foi confirmada na consulta atualizada. Confira o estado atual antes de repetir.';
  if(error?.message==='DOCUMENT_CLEANUP_UNCONFIRMED')return 'O comprovante pode ter ficado pendente no armazenamento. Não reenvie este arquivo até o suporte conferir a situação.';
  if(error?.message==='PHOTO_CLEANUP_UNCONFIRMED')return 'O envio das fotos foi interrompido e não foi possível confirmar a limpeza. Confira seu anúncio antes de tentar novamente.';
  const messages={
    REAL_PHOTO_REQUIRED:'Confira as fotos e inclua uma imagem real do anúncio antes de enviar.',
    RIDE_DRIVER_PUBLIC_PHOTO_REQUIRED:'Inclua a foto do rosto do motorista da carona antes de enviar.',
    LISTING_DETAILS_REQUIRED:'Abra a edição e complete os dados específicos do anúncio.',
    EXPIRED_OR_FULL_RIDE:'Confira se o horário de saída é futuro e se ainda há vagas.',
    CITY_VERTICAL_DISABLED:'Esta modalidade está indisponível na cidade do anúncio.'
  };
  if(Object.hasOwn(messages,error?.message))return messages[error.message];
  const code=String(error?.code||'');
  if(code==='42501')return 'Você não tem permissão para esta operação.';
  if(code==='22023')return 'Confira os campos e as fotos enviadas antes de solicitar revisão.';
  return 'Não foi possível concluir a operação. Confira sua conexão e tente novamente.';
}
async function discoveryOwnerLogin(ev){
  ev?.preventDefault?.();
  const s=discoveryOwner,form=ev?.target;
  const email=String(form?.elements?.email?.value||'').trim();
  if(s.busy||s.user)return false;
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return discoveryOwnerInvalid('Confira o endereço de e-mail antes de pedir o link.','owner-error');
  const epoch=s.sessionEpoch;
  s.busy=true;s.error='';s.notice='';render();
  try{
    const intent=discoveryOwnerSignupIntent();
    const area=['moto','carro'].includes(intent)?discoveryOwnerDriverArea():null;
    const dest=location.origin+location.pathname+'?advertise=1'+
      (intent?'&anunciar='+encodeURIComponent(intent):'')+
      (area?'&uf='+area.uf+'&municipio='+area.key:'');
    const {error}=await s.client.auth.signInWithOtp({email,options:{emailRedirectTo:dest}});
    if(epoch!==s.sessionEpoch||s.user)return false;
    if(error)throw error;
    s.notice='Link de acesso solicitado. Confira seu e-mail para continuar.';
  }catch(e){if(epoch!==s.sessionEpoch||s.user)return false;s.error=discoveryOwnerError(e);}
  s.busy=false;
  if(discoveryOwnerRoute()){s.focusAfter=s.error?'owner-error':'owner-notice';render();}
  return false;
}
async function discoveryOwnerLogout(){
  const s=discoveryOwner;
  if(!s.client||!s.user)return false;
  const epoch=s.sessionEpoch,userId=s.user.id;
  try{
    const result=await s.client.auth.signOut();
    if(result?.error)throw result.error;
    if(discoveryOwnerSessionValid(epoch,userId))discoveryOwnerClearPrivateState();
    if(discoveryOwnerRoute())render();
    return true;
  }catch(_){
    // A rejected sign-out is NOT proof that access was revoked remotely.
    if(discoveryOwnerSessionValid(epoch,userId)){
      s.error='Não foi possível sair da conta. Confira a conexão e tente novamente.';
      if(discoveryOwnerRoute())render();
    }
    return false;
  }
}
function discoveryOwnerBack(){
  const s=discoveryOwner;
  if(s.busy||!discoveryOwnerMayReplace())return;
  s.formSeq++;s.composing=false;s.editor=null;s.error='';s.notice='';s.focusAfter='owner-list-title';render();
}
function discoveryOwnerNew(){
  const s=discoveryOwner;
  if(s.busy||!discoveryOwnerMayReplace())return;
  s.composing=true;s.visibility=null;s.formSeq++;s.editor=null;s.error='';s.notice='';s.focusAfter='owner-heading';render();
}
function discoveryOwnerTypeChanged(kind){
  const s=discoveryOwner;
  if(s.busy||!Object.hasOwn(discoveryOwnerTables,kind)||s.editor?.id)return;
  const form=globalThis.document?.getElementById?.('discovery-owner-form');
  if(kind!==s.kind&&form?.dataset?.changed&&!globalThis.confirm?.('Trocar o tipo de anúncio? Os dados comuns serão mantidos. Os campos específicos e os anexos serão descartados.')){
    form.elements.namedItem('vertical').value=s.kind;
    return;
  }
  // A manually chosen different vertical takes precedence over a landing link.
  if(s.serviceIntent!=='meus-anuncios'&&(kind!=='professionals'||s.serviceIntent==='carona'))s.serviceIntent='';
  s.kind=kind;s.error='';s.notice='';s.focusAfter='owner-heading';render();
}
async function discoveryOwnerOpen(id){
  const s=discoveryOwner,listing=s.items.find(x=>x.id===id);
  if(s.busy||!s.user||!listing||!['draft','rejected','paused'].includes(listing.status)||!discoveryOwnerMayReplace())return;
  const epoch=s.sessionEpoch,userId=s.user.id;
  const current=()=>discoveryOwnerSessionValid(epoch,userId);
  s.busy=true;s.error='';
  try{
    // A paused approved listing must be withdrawn before any edit.
    // Reopening creates an audited draft and invalidates the prior approval.
    if(listing.status==='paused'){
      const changed=await s.client.rpc('discovery_transition_listing',{
        p_listing_id:id,p_next_status:'draft',p_reason:'Edição solicitada pelo anunciante'
      });
      if(!current())return;
      if(changed.error)throw changed.error;
      const refreshed=await discoveryOwnerRefresh();
      if(!current())return;
      if(!refreshed)throw Error('Owner readback unavailable');
      discoveryOwnerRequireConfirmedListing(id,['draft']);
    }
    const openedListing=listing.status==='paused'
      ?discoveryOwnerRequireConfirmedListing(id,['draft']):listing;
    const table=discoveryOwnerTables[openedListing.vertical];
    const {data,error}=await s.client.from(table).select('*').eq('listing_id',id).maybeSingle();
    if(!current())return;
    if(error)throw error;
    const documents=await s.client.from('discovery_documents')
      .select('id,kind,created_at,object_path').eq('listing_id',id);
    if(!current())return;
    if(documents.error)throw documents.error;
    s.editor={...openedListing,...(data||{}),documents:Array.isArray(documents.data)?documents.data:[]};
    s.visibility=null;s.kind=openedListing.vertical;s.formSeq++;s.notice='';s.focusAfter='owner-heading';
  }catch(e){if(current())s.error=discoveryOwnerError(e);}
  if(!current())return;
  s.busy=false;render();
}
function discoveryOwnerDetails(vertical,f){
  const field=n=>String(f.get(n)||'').trim();
  const nonneg=(name,fallback)=>field(name)===''?fallback:Number(field(name));
  if(vertical==='professionals')return {
    occupation:field('occupation'),service_area:field('service_area'),
    years_experience:nonneg('years_experience',null)
  };
  if(vertical==='rides')return {
    departure_state:field('departure_state').toUpperCase(),
    departure_city:field('departure_city'),
    destination_state:field('destination_state').toUpperCase(),
    destination_city:field('destination_city'),
    departure_at:discoveryOwnerLocalDeparture(discoveryOwner.editor?.departure_at)===field('departure_at')&&field('departure_at')
      ?new Date(discoveryOwner.editor.departure_at).toISOString():new Date(field('departure_at')).toISOString(),
    seats_total:nonneg('seats_total',1),seats_available:nonneg('seats_available',1),
    proposed_cost_share_cents:field('proposed_cost_share')===''?null:Math.round(Number(field('proposed_cost_share'))*100),
    route_notes:field('route_notes')||null
  };
  return {
    property_type:field('property_type'),guests:nonneg('guests',2),
    bedrooms:nonneg('bedrooms',1),beds:nonneg('beds',1),units:nonneg('units',1),
    amenities:[...new Set(field('amenities').split(',').map(x=>x.trim()).filter(x=>x&&x.length<=60))].slice(0,20),
    price_from_brl_cents:field('price_from')===''?null:Math.round(Number(field('price_from'))*100),
    price_unit:field('price_from')===''?null:['night','stay','week'].includes(field('price_unit'))?field('price_unit'):'night'
  };
}
async function discoveryOwnerSave(ev){
  ev?.preventDefault?.();
  const s=discoveryOwner;
  if(s.busy||!s.user||!s.client)return false;
  const epoch=s.sessionEpoch,userId=s.user.id;
  const same=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
  const form=ev?.target; if(!form||!form.checkValidity())return false;
  // A single click may save the full draft and request review. The server
  // remains authoritative: this does NOT approve or publish the listing.
  const sendForReview=ev?.submitter?.name==='finish'&&ev.submitter.value==='review';
  if(sendForReview&&s.editor?.id&&(s.pendingDocumentRemovals||[]).some(key=>
    key.startsWith(userId+'/'+s.editor.id+'/'))){
    return discoveryOwnerInvalid('Termine a limpeza dos comprovantes pendentes antes de enviar o anúncio para revisão.');
  }
  const f=new FormData(form),get=n=>String(f.get(n)||'').trim();
  const vertical=s.editor?.vertical||get('vertical');
  if(!Object.hasOwn(discoveryOwnerTables,vertical))return false;
  const contact=discoveryOwnerPhone(get('whatsapp_e164'));
  if(!contact)return discoveryOwnerInvalid('Confira o WhatsApp. Use o DDD e o número ou inclua o código do país.','owner-phone');
  if(vertical==='rides'){
    const time=get('departure_at'),total=Number(get('seats_total')),available=Number(get('seats_available'));
    if(!time||discoveryOwnerLocalDeparture(time)!==time||Date.parse(time)<=Date.now())
      return discoveryOwnerInvalid('Escolha uma saída futura no horário do seu aparelho.','owner-departure');
    if(!get('seats_total')||!get('seats_available')||!Number.isInteger(total)||total<1||total>8||
       !Number.isInteger(available)||available<0||available>total)
      return discoveryOwnerInvalid('As vagas disponíveis devem ficar entre zero e o total de vagas.','owner-seats');
    if(sendForReview&&available===0)
      return discoveryOwnerInvalid('Para enviar à análise, a carona precisa ter pelo menos uma vaga disponível.','owner-seats');
  }
  const details=discoveryOwnerDetails(vertical,f);
  if(vertical==='professionals'&&/^moto[ .-]?t[aá]xi(sta)?$/i.test(details.occupation))details.occupation='Mototáxi';
  const files=Array.from(document.getElementById('discovery-owner-photos')?.files||[]);
  const isPassengerDriver=discoveryOwnerIsDriver(vertical,get('occupation'));
  const portrait=isPassengerDriver?Array.from(document.getElementById('discovery-owner-driver-portrait')?.files||[]):[];
  const documents=Array.from(document.getElementById('discovery-owner-documents')?.files||[]);
  let keys=Array.isArray(s.editor?.photo_urls)?s.editor.photo_urls.slice():[];
  if(files.length+portrait.length+keys.length>18){
    return discoveryOwnerInvalid('No máximo 18 fotos por anúncio.');
  }
  if(portrait.length>1){
    return discoveryOwnerInvalid('Selecione apenas uma foto do rosto do motorista.');
  }
  if(sendForReview&&isPassengerDriver&&!portrait.length&&!keys.length){
    return discoveryOwnerInvalid('Para anunciar transporte de passageiros, inclua uma foto de rosto do motorista no campo específico.','discovery-owner-driver-portrait');
  }
  if(sendForReview&&vertical==='professionals'&&!portrait.length&&!keys.length&&!files.length){
    return discoveryOwnerInvalid('Inclua ao menos uma foto real do seu trabalho para enviar o anúncio. Você pode salvar o rascunho sem foto.','discovery-owner-photos');
  }
  const mime={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
  if([...portrait,...files].some(x=>!mime[x.type]||x.size<1||x.size>5242880)){
    return discoveryOwnerInvalid('Use JPG, PNG ou WebP, com até 5 MB por imagem.');
  }
  const documentMime={'application/pdf':'pdf',...mime};
  if(documents.length>4||documents.some(x=>!documentMime[x.type]||x.size<1||x.size>10485760)){
    return discoveryOwnerInvalid('Use até 4 comprovantes PDF/JPG/PNG/WebP de até 10 MB por envio.');
  }
  let cityName=get('city_name');
  if(sendForReview&&vertical==='professionals'&&isPassengerDriver){
    s.busy=true;
    let rows;
    try{rows=await discoveryOwnerCityRows(get('state_code'));}catch{}
    if(!same())return false;
    s.busy=false;
    if(!rows)return discoveryOwnerInvalid('Não foi possível validar a cidade. Confira a conexão ou salve o rascunho.','owner-city');
    const found=rows.find(row=>row[2]===discoveryOwnerCitySlug(cityName));
    if(!found)return discoveryOwnerInvalid('Confira se a cidade de atendimento pertence à UF escolhida.','owner-city');
    cityName=found[1];
  }
  s.busy=true;s.error='';s.notice='';s.visibility=null;render();
  let id=s.editor?.id||null;
  try{
    const data={
      title:get('title'),description:get('description'),state_code:get('state_code'),
      city_name:cityName,city_key:discoveryOwnerCitySlug(cityName),
      public_area:get('public_area')||null,whatsapp_e164:contact
    };
    const client=s.client;
    if(!id){
      const result=await client.from('discovery_listings')
        .insert({...data,vertical,photo_urls:[]}).select('id').single();
      if(!same())return false;
      if(result.error)throw result.error;
      id=result.data?.id;
    }else{
      const result=await client.from('discovery_listings').update(data).eq('id',id);
      if(!same())return false;
      if(result.error)throw result.error;
    }
    if(!/^[a-f0-9-]{36}$/.test(String(id||'')))throw Error('Invalid inserted listing ID');
    // Retrying a partial write must update this draft rather than insert a second listing.
    if(!s.editor?.id)s.editor={...data,...details,vertical,id,status:'draft',photo_urls:[]};
    const saved=await client.from(discoveryOwnerTables[vertical])
      .upsert({listing_id:id,...details},{onConflict:'listing_id'});
    if(!same())return false;
    if(saved.error)throw saved.error;
    if(documents.length)s.docsSeq++;
    for(const file of documents){
      if(!same())return false;
      const key=userId+'/'+id+'/'+crypto.randomUUID()+'.'+documentMime[file.type];
      // Lease the unregistered upload before writing bytes: if either API
      // commits and its ACK is lost, next login can reconcile safely.
      s.pendingDocumentRemovals=[...new Set([...s.pendingDocumentRemovals,key])];
      discoveryOwnerPersistPendingDocumentRemovals();
      let upload;
      try{
        upload=await client.storage.from('tamao-discovery-documents')
          .upload(key,file,{contentType:file.type,upsert:false,cacheControl:'60'});
      }catch(_){throw Error('DOCUMENT_CLEANUP_UNCONFIRMED');}
      if(!same())return false;
      if(upload.error)throw Error('DOCUMENT_CLEANUP_UNCONFIRMED');
      let registrationError=null;
      try{
        const registered=await client.from('discovery_documents')
          .insert({listing_id:id,kind:'supporting',object_path:key});
        if(!same())return false;
        registrationError=registered.error||null;
      }catch(e){registrationError=e;}
      if(!same())return false;
      if(registrationError){
        // The insert may have succeeded server-side even after a timeout.
        // Only fresh, owner-scoped readback can justify deleting its bytes.
        let lookup=null;
        try{
          lookup=await client.from('discovery_documents').select('id')
            .eq('object_path',key).maybeSingle();
        }catch(_){/* Keep the durable retry key; do not guess. */}
        if(!same())return false;
        if(lookup?.error||!lookup)
          throw Error('DOCUMENT_CLEANUP_UNCONFIRMED');
        if(lookup.data?.id){
          // A registered file is valid; never compensate a successful write.
          s.pendingDocumentRemovals=s.pendingDocumentRemovals.filter(x=>x!==key);
          discoveryOwnerPersistPendingDocumentRemovals();
          continue;
        }
        if(lookup.data!==null)throw Error('DOCUMENT_CLEANUP_UNCONFIRMED');
        try{
          const cleanup=await client.storage.from('tamao-discovery-documents').remove([key]);
          if(!same())return false;
          if(cleanup.error)throw cleanup.error;
        }catch(_){throw Error('DOCUMENT_CLEANUP_UNCONFIRMED');}
        s.pendingDocumentRemovals=s.pendingDocumentRemovals.filter(x=>x!==key);
        discoveryOwnerPersistPendingDocumentRemovals();
        throw registrationError;
      }
      s.pendingDocumentRemovals=s.pendingDocumentRemovals.filter(x=>x!==key);
      discoveryOwnerPersistPendingDocumentRemovals();
    }
    // Storage and PostgREST cannot share one transaction. Track each attempted
    // upload before calling the network: a timeout can hide a committed object.
    const attemptedPhotos=[];
    try{
      // A dedicated driver portrait always becomes the first approved public
      // image. Existing other photographs stay behind it in the gallery.
      if(portrait.length||files.length)s.photosSeq++;
      for(const file of [...portrait,...files]){
        if(!same())return false;
        const key=userId+'/'+crypto.randomUUID()+'.'+mime[file.type];
        attemptedPhotos.push(key);
        const result=await client.storage.from('tamao-discovery-photos')
          .upload(key,file,{contentType:file.type,upsert:false,cacheControl:'3600'});
        if(!same())return false;
        if(result.error)throw result.error;
        if(portrait.includes(file))keys.unshift(key);
        else keys.push(key);
      }
      if(portrait.length||files.length){
        const written=await client.from('discovery_listings').update({photo_urls:keys}).eq('id',id);
        if(!same())return false;
        if(written.error)throw written.error;
      }
    }catch(photoError){
      // The RLS cleanup policy denies deletion if the database already
      // references this image, including when a response was lost in transit.
      let cleanupConfirmed=true;
      for(const key of attemptedPhotos){
        try{
          const removed=await client.storage.from('tamao-discovery-photos').remove([key]);
          if(removed.error)cleanupConfirmed=false;
        }catch{cleanupConfirmed=false;}
      }
      if(!cleanupConfirmed)throw Error('PHOTO_CLEANUP_UNCONFIRMED');
      throw photoError;
    }
    if(!same())return false;
    const fresh=await discoveryOwnerRefresh();
    if(!same())return false;
    if(!fresh)throw Error('Owner readback unavailable');
    discoveryOwnerRequireConfirmedListing(id,['draft','rejected'],
      data,(portrait.length||files.length)?keys:null);
    s.composing=false;s.filter='';s.page=0;s.editor=null;s.formSeq++;s.focusAfter='owner-notice';
    if(sendForReview){
      const sent=await client.rpc('discovery_transition_listing',{
        p_listing_id:id,p_next_status:'review',p_reason:'Envio pelo anunciante após salvar'
      });
      if(!same())return false;
      if(sent.error){
        // Keep the saved draft rather than pretending the review succeeded.
        s.notice='Rascunho salvo, mas ainda não enviado para análise.';
        s.error=discoveryOwnerError(sent.error);s.focusAfter='owner-error';
      }else{
        const verified=await discoveryOwnerRefresh();
        if(!same())return false;
        if(!verified)throw Error('Owner readback unavailable');
        discoveryOwnerRequireConfirmedListing(id,['review']);
        s.notice='Anúncio salvo e enviado para análise. A publicação depende da aprovação do TAMÃO.';
      }
    }else{
      s.notice=!keys.length&&['rides','professionals'].includes(vertical)?
        'Rascunho salvo. Inclua a foto antes de solicitar revisão.':'Rascunho salvo. Você pode enviá-lo para revisão.';
    }
  }catch(e){
    if(!same())return false;
    s.error=discoveryOwnerError(e);s.focusAfter='owner-error';
    if(id){
      try{
        const fresh=await discoveryOwnerRefresh();
        if(!same())return false;
        const row=fresh&&discoveryOwnerVerifiedListing(id,['draft','rejected']);
        if(row&&s.editor?.id===id){
          s.editor={...s.editor,...row};
          s.notice='Rascunho localizado. Confira os dados e anexos antes de tentar novamente.';
        }
      }catch{/* Keep the known draft id and the original failure. */}
    }
  }
  if(!same())return false;
  s.busy=false;if(discoveryOwnerRoute())render();
  return false;
}
// First unlink an editable photo from the listing; Storage RLS deliberately
// forbids deletion of images still referenced by any owner listing.
// When Storage is unavailable, offer explicit in-session cleanup retry rather
// than claiming that the remote object was deleted.
async function discoveryOwnerRemovePhoto(photoPath){
  const s=discoveryOwner,d=s.editor,key=String(photoPath||'');
  if(s.busy||!s.user||!s.client||!d?.id||
    !['draft','rejected'].includes(d.status)||
    !discoveryOwnerPhotoUrl(key)||!key.startsWith(s.user.id+'/')||
    !Array.isArray(d.photo_urls)||!d.photo_urls.includes(key))return;
  const epoch=s.sessionEpoch,userId=s.user.id;
  const same=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
  s.busy=true;s.error='';s.notice='';
  try{
    // The authenticated RPC locks the draft and removes only this photo.
    // A stale browser tab must not overwrite photos added in another tab.
    const updated=await s.client.rpc('discovery_unlink_listing_photo',{
      p_listing_id:d.id,p_photo_path:key
    });
    if(!same())return;
    if(updated.error)throw updated.error;
    if(!Array.isArray(updated.data)||updated.data.includes(key))
      throw Error('PHOTO_UNLINK_UNCONFIRMED');
    // Independently read back the owner-scoped state before deleting bytes.
    // Storage RLS separately forbids deleting any photo still referenced.
    const refreshed=await discoveryOwnerRefresh();
    if(!same())return;
    if(!refreshed)throw Error('Owner readback unavailable');
    const persisted=s.items.find(item=>item.id===d.id);
    // A second editor may add/remove OTHER images after the RPC commits.
    // Only the target's absence is required; comparing whole arrays would
    // incorrectly treat a legitimate concurrent edit as failed cleanup.
    if(!persisted||!Array.isArray(persisted.photo_urls)||
      persisted.photo_urls.includes(key))
      throw Error('PHOTO_UNLINK_UNCONFIRMED');
    d.photo_urls=persisted.photo_urls.slice();
    try{
      const cleaned=await s.client.storage.from('tamao-discovery-photos').remove([key]);
      if(!same())return;
      if(cleaned.error)throw cleaned.error;
      s.notice='Foto retirada do anúncio e do armazenamento.';
    }catch{
      if(!same())return;
      s.pendingPhotoRemovals=[...new Set([...s.pendingPhotoRemovals,key])];
      const savedLocally=discoveryOwnerPersistPendingPhotoRemovals();
      s.error='A foto saiu do anúncio, mas o arquivo ainda precisa ser removido. Use “Repetir limpeza de fotos pendentes”.'+
        (savedLocally?'':' A pendência não pôde ser guardada para a próxima visita.');
    }
  }catch(e){if(same()){s.error=discoveryOwnerError(e);s.focusAfter='owner-error';}}
  if(!same())return;
  s.busy=false;if(discoveryOwnerRoute())render();
}
async function discoveryOwnerRetryPhotoCleanup(){
  const s=discoveryOwner;
  if(s.busy||!s.user||!s.client||!s.pendingPhotoRemovals.length)return;
  const epoch=s.sessionEpoch,userId=s.user.id;
  const same=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
  s.busy=true;s.error='';s.notice='';
  const pending=[];
  for(const key of s.pendingPhotoRemovals){
    if(!same())return;
    if(!discoveryOwnerPhotoUrl(key)||!key.startsWith(s.user.id+'/'))continue;
    try{
      const cleaned=await s.client.storage.from('tamao-discovery-photos').remove([key]);
      if(!same())return;
      if(cleaned.error)throw cleaned.error;
    }catch{if(same())pending.push(key);}
  }
  if(!same())return;
  s.pendingPhotoRemovals=pending;
  const savedLocally=discoveryOwnerPersistPendingPhotoRemovals();
  if(pending.length){
    s.error='A limpeza das fotos pendentes não foi confirmada. Verifique a conexão e tente novamente.'+
      (savedLocally?'':' A pendência não pôde ser guardada para a próxima visita.');
  }else s.notice='Arquivos de fotos pendentes removidos do armazenamento.';
  s.busy=false;if(discoveryOwnerRoute())render();
}
async function discoveryOwnerRemoveDocument(docId){
 const s=discoveryOwner,d=s.editor;
 if(s.busy||!s.user||!s.client||!d?.id||!['draft','rejected'].includes(d.status))return;
 const doc=(d.documents||[]).find(x=>x.id===docId);
 const epoch=s.sessionEpoch,userId=s.user.id;
 if(!doc||!/^[0-9a-f-]{36}$/.test(String(doc.id||''))||
  !discoveryOwnerValidDocumentKey(doc.object_path,userId)||
  !doc.object_path.startsWith(userId+'/'+d.id+'/'))return;
 const same=()=>discoveryOwnerSessionValid(epoch,userId);
 s.busy=true;s.error='';s.notice='';
 try{
  // Private document SELECT RLS requires a verified account. Without this
  // check an invisible row might look absent and trigger an unsafe deletion.
  const identity=await s.client.rpc('discovery_verified_account');
  if(!same())return;
  if(identity.error||identity.data!==true)throw Error('DOCUMENT_ACCOUNT_UNVERIFIED');
  // Unlink first: deleting Storage first can strand a broken Admin record.
  // Fresh readback also resolves a lost PostgREST DELETE acknowledgement.
  let unlinkFailure=null;
  try{
   const deleted=await s.client.from('discovery_documents').delete()
    .eq('id',doc.id).eq('listing_id',d.id).select('id');
   unlinkFailure=deleted.error||null;
  }catch(e){unlinkFailure=e;}
  if(!same())return;
  const checked=await s.client.from('discovery_documents').select('id')
   .eq('id',doc.id).eq('listing_id',d.id).maybeSingle();
  if(!same())return;
  // null means confirmed absent. Undefined/malformed data is NOT evidence.
  if(checked.error||checked.data!==null)
   throw unlinkFailure||Error('DOCUMENT_UNLINK_UNCONFIRMED');
  d.documents=d.documents.filter(x=>x.id!==docId);
  // Persist before Storage: the file removal may commit but lose its ACK.
  s.pendingDocumentRemovals=[...new Set([...s.pendingDocumentRemovals,doc.object_path])];
  const persisted=discoveryOwnerPersistPendingDocumentRemovals();
  try{
   const cleaned=await s.client.storage.from('tamao-discovery-documents').remove([doc.object_path]);
   if(!same())return;
   if(cleaned.error)throw cleaned.error;
   s.pendingDocumentRemovals=s.pendingDocumentRemovals.filter(x=>x!==doc.object_path);
   discoveryOwnerPersistPendingDocumentRemovals();
   s.notice='Comprovante retirado do rascunho e do armazenamento.';
  }catch(_){
   if(!same())return;
   s.error='O comprovante saiu do anúncio, mas a limpeza do arquivo não foi confirmada. Use “Repetir limpeza de comprovantes”.'+
    (persisted?'':' A pendência não pôde ser guardada para a próxima visita.');
  }
 }catch(e){if(same())s.error=discoveryOwnerError(e);}
 if(!same())return;
 s.busy=false;if(discoveryOwnerRoute())render();
}
async function discoveryOwnerRetryDocumentCleanup(){
 const s=discoveryOwner;
 if(s.busy||!s.user||!s.client||!s.pendingDocumentRemovals.length)return;
 const epoch=s.sessionEpoch,userId=s.user.id;
 const same=()=>discoveryOwnerSessionValid(epoch,userId);
 s.busy=true;s.error='';s.notice='';
 try{
  const identity=await s.client.rpc('discovery_verified_account');
  if(!same())return;
  if(identity.error||identity.data!==true)throw Error('DOCUMENT_ACCOUNT_UNVERIFIED');
 }catch(_){
  if(same()){
   s.error='Não foi possível confirmar a conta verificada para limpar os comprovantes. Entre novamente e tente mais tarde.';
   s.busy=false;if(discoveryOwnerRoute())render();
  }
  return;
 }
 const pending=[];
 for(const key of s.pendingDocumentRemovals){
  if(!same())return;
  if(!discoveryOwnerValidDocumentKey(key,userId))continue;
  try{
   // Do not remove bytes reattached by a second verified browser session.
   const ledger=await s.client.from('discovery_documents').select('id')
    .eq('object_path',key).limit(1);
   if(!same())return;
   if(ledger.error||!Array.isArray(ledger.data)){pending.push(key);continue;}
   // Another session may have committed the metadata and lost its ACK.
   // A registered file is not an orphan and must NEVER be deleted.
   if(ledger.data.length)continue;
   const removed=await s.client.storage.from('tamao-discovery-documents').remove([key]);
   if(!same())return;
   if(removed.error)throw removed.error;
  }catch(_){if(same())pending.push(key);}
 }
 if(!same())return;
 s.pendingDocumentRemovals=pending;
 const persisted=discoveryOwnerPersistPendingDocumentRemovals();
 if(pending.length)
  s.error='Ainda existem comprovantes com limpeza não confirmada. Confira a conexão e tente novamente; se persistir, procure o suporte antes de enviar o anúncio para revisão.'+
   (persisted?'':' A pendência não pôde ser guardada para a próxima visita.');
 else s.notice='Limpeza de comprovantes pendentes confirmada.';
 s.busy=false;if(discoveryOwnerRoute())render();
}
async function discoveryOwnerSubmit(id){
  const s=discoveryOwner,entry=s.items.find(x=>x.id===id);
  if(s.busy||!entry||!['draft','paused'].includes(entry.status))return;
  if(!s.user)return;
  if(s.editor?.id===id&&globalThis.document?.getElementById?.('discovery-owner-form')?.dataset?.changed)
    return discoveryOwnerInvalid('Há alterações neste rascunho. Use “Salvar e enviar para análise” no formulário para incluir as edições.');
  if(discoveryOwnerHasPendingDocuments(id)){
    s.error='Conclua a limpeza dos comprovantes deste anúncio antes de solicitar revisão.';
    if(discoveryOwnerRoute())render();return;
  }
  const epoch=s.sessionEpoch,userId=s.user.id;
  const same=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
  s.visibility=null;s.busy=true;s.error='';s.notice='';
  try{
    const {error}=await s.client.rpc('discovery_transition_listing',{
      p_listing_id:id,p_next_status:'review',p_reason:'Envio pelo anunciante'
    });
    if(!same())return;
    if(error)throw error;
    const refreshed=await discoveryOwnerRefresh();
    if(!same())return;
    if(!refreshed)throw Error('Owner readback unavailable');
    discoveryOwnerRequireConfirmedListing(id,['review']);
    if(s.editor?.id===id){s.composing=false;s.editor=null;s.formSeq++;}
    s.filter='';s.page=0;s.notice='Anúncio enviado para revisão.';s.focusAfter='owner-notice';
  }catch(e){if(same()){s.error=discoveryOwnerError(e);s.focusAfter='owner-error';}}
  if(!same())return;
  s.busy=false;if(discoveryOwnerRoute())render();
}
async function discoveryOwnerPause(id){
  const s=discoveryOwner,entry=s.items.find(x=>x.id===id);
  if(s.busy||entry?.status!=='published')return;
  if(!s.user)return;
  const epoch=s.sessionEpoch,userId=s.user.id;
  const same=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
  s.visibility=null;s.busy=true;s.error='';s.notice='';
  try{
    const {error}=await s.client.rpc('discovery_transition_listing',{
      p_listing_id:id,p_next_status:'paused',p_reason:'Pausa solicitada pelo anunciante'
    });
    if(!same())return;
    if(error)throw error;
    const refreshed=await discoveryOwnerRefresh();
    if(!same())return;
    if(!refreshed)throw Error('Owner readback unavailable');
    discoveryOwnerRequireConfirmedListing(id,['paused']);
    s.filter='';s.page=0;s.notice='Anúncio pausado.';s.focusAfter='owner-notice';
  }catch(e){if(same()){s.error=discoveryOwnerError(e);s.focusAfter='owner-error';}}
  if(!same())return;
  s.busy=false;if(discoveryOwnerRoute())render();
}
