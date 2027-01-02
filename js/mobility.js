/* TAMÃO: opt-in live mobility, lazily loaded; no dispatch/payment promises. */
(function mobilityStyles(){
 if(document.querySelector('link[href*="/css/mobility.css"]'))return;
 const link=document.createElement('link'),source=document.querySelector('script[src*="/js/mobility.js"]')?.src||'';
 link.rel='stylesheet';link.href='./css/mobility.css'+(source.match(/\?v=[A-Za-z0-9._-]+/)?.[0]||'');
 document.head.appendChild(link);
})();

const mobilityRuntime={phase:'idle',syncUnavailable:false,client:null,user:null,items:[],detail:null,
 program:null,programBusy:false,programSeq:0,
 pix:null,pixBusy:false,pixSeq:0,pixCopyBusy:false,pixCheckRequired:false,pixVisibleUntil:0,pixTimer:null,
 welcomeClaimedUser:'',welcomeClaimInFlight:'',
 id:'',busy:false,notice:'',error:'',watch:null,poll:null,lastPublish:0,
 pushEnabled:false,pushBusy:false,probe:null,probeMessage:'',
 mapConsent:false,mapKey:'',mapFrameAt:0,noticeOptIn:false,pendingDriverIds:null,gpsPending:false,gpsRequestId:'',gpsEpoch:0,reportId:'',refreshSeq:0,sessionEpoch:0,
 intentStreetCity:false,intentPortraitId:'',intentPortraitMode:'',intentPortraitKey:'',intentPortraitLoading:false,
 selectedPortraitId:'',selectedPortraitKey:'',selectedPortraitCheckedAt:0};
const mobilityId=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
// V1.912 — optional approximate points, chosen by the passenger, not GPS or dispatch.
const MOBILITY_ROUTE_QUICK_POINTS=Object.freeze({center:'Centro',station:'Rodoviária'});
function mobilityRouteQuickChoice(select,fieldName){
 if(!['origin','destination'].includes(fieldName))return false;
 const form=select?.closest?.('form.mobility-form');
 const input=form?.querySelector?.('[name="'+fieldName+'"]');
 if(!input||input.disabled)return false;
 const key=String(select.value||'');
 if(key==='custom'){input.focus?.();return true;}
 if(!Object.prototype.hasOwnProperty.call(MOBILITY_ROUTE_QUICK_POINTS,key))return false;
 const next=MOBILITY_ROUTE_QUICK_POINTS[key];
 if(input.value&&input.value!==next&&!confirm('Substituir o local informado pela região selecionada?'))return false;
 input.value=next;return true;
}
function mobilityRouteQuickChoices(field){
 return '<label>Região comum (opcional)<select aria-label="Escolher região aproximada de '+
  (field==='origin'?'origem':'destino')+'" onchange="mobilityRouteQuickChoice(this,\''+field+'\')">'+
  '<option value="">Escolha se corresponder ao seu trajeto</option>'+
  '<option value="center">Centro</option><option value="station">Rodoviária</option>'+
  '<option value="custom">Informar outra região</option></select></label>';
}
const mobilityStates={
 requested:'Aguardando resposta do anunciante',accepted:'Aceita pelo motorista',
 en_route:'Motorista a caminho',arrived:'Motorista chegou',
 completed:'Atendimento encerrado',cancelled:'Solicitação cancelada',
 rejected:'Solicitação recusada',expired:'Solicitação expirada'
};
function mobilityReturnPending(){
 try{return !globalThis.adminPortalRequested?.()&&!globalThis.merchantPortalRequested?.()&&
  new URLSearchParams(location.search).get('mobility')==='1';}catch{return false;}
}
function mobilityRoute(){return (route()==='mobility'||mobilityReturnPending())&&
 !globalThis.adminPortalRequested?.()&&!globalThis.merchantPortalRequested?.();}
function mobilityIntent(){
 try{
  const params=new URLSearchParams(location.search);
  const id=params.get('corrida')||'',mode=params.get('modalidade')||'';
  return mobilityId.test(id)&&['moto','carro'].includes(mode)?{id,mode}:null;
 }catch{return null;}
}
// "atender" is only a view hint. The private state RPC provides all listings,
// their service and the active shift. Passenger links always keep their intent.
function mobilityDriverEntry(){
 try{
  const p=new URLSearchParams(location.search),keys=p.getAll('atender');
  if(keys.length!==1||['pedir','modalidade','corrida'].some(key=>p.has(key)))return '';
  const key=keys[0].toLowerCase();
  return key==='1'||mobilityId.test(key)?key:'';
 }catch{return '';}
}
function mobilityLabel(row){
 return esc(String(row?.listing_title||'Profissional TAMÃO').slice(0,120));
}
function mobilityService(mode){return mode==='moto'?'moto':'carro';}
function mobilityStatus(row){return mobilityStates[row?.status]||'Status indisponível';}
function mobilityPortraitUrl(path){
 const key=String(path||'');
 if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(key))return '';
 const base=String(CHAMA_BACKEND.url||'').replace(/\/+$/,'');
 if(!/^https:\/\/[^/]+$/.test(base))return '';
 return base+'/storage/v1/object/public/tamao-discovery-photos/'+
  key.split('/').map(encodeURIComponent).join('/');
}
function mobilityPortraitHtml(path){
 const url=mobilityPortraitUrl(path);
 if(!url)return '<p class="mobility-gps-note" role="status">Foto do motorista não disponível. Confira o anúncio e confirme a identidade antes de embarcar.</p>';
 return '<figure class="mobility-driver-portrait">'+
  '<img src="'+esc(url)+'" alt="Foto de rosto enviada pelo motorista no anúncio" loading="lazy" decoding="async">'+
  '<figcaption>Foto enviada pelo anunciante. Confira se a pessoa que chegou corresponde à imagem. A foto não comprova identidade, habilitação ou licença.</figcaption></figure>';
}
function mobilityTransportListing(item,listingId,mode){
 if(!item||String(item.id)!==listingId||item.vertical!=='professionals')return '';
 const occupation=String(item.occupation||'');
 const isMotorcycle=/(motot[aá]xi|moto.?taxi)/i.test(occupation);
 // Never present a mototaxi photo as evidence for a CAR request merely
 // because the word "mototáxi" contains the substring "táxi".
 const matches=mode==='moto'?isMotorcycle:
  mode==='carro'?!isMotorcycle&&/(motorista|t[aá]xi|taxista)/i.test(occupation):false;
 return matches;
}
function mobilityTransportPhotoRow(item,listingId,mode){
 if(!mobilityTransportListing(item,listingId,mode)||!Array.isArray(item.photo_urls))return '';
 const key=item.photo_urls[0];
 return mobilityPortraitUrl(key)?key:'';
}
// Discovery only returns currently published, moderated and city-enabled
// listings. Ignore remote image URLs, unverifiable occupations and raw IDs.
async function mobilityPublicPortrait(listingId,mode,onPublished){
 const s=mobilityRuntime;
 if(!mobilityId.test(String(listingId||''))||!['moto','carro'].includes(mode))return '';
 const {data,error}=await s.client.rpc('discovery_public_search',{
  p_listing_id:listingId,p_vertical:'professionals',p_limit:1
 });
 if(error)throw error;
 if(!Array.isArray(data)||data.length!==1)return '';
 if(mobilityTransportListing(data[0],listingId,mode))onPublished?.(data[0]);
 return mobilityTransportPhotoRow(data[0],listingId,mode);
}
async function mobilityLoadIntentPortrait(intent){
 const s=mobilityRuntime;
 if(!intent||!s.client||s.intentPortraitLoading)return;
 const epoch=s.sessionEpoch;
 s.intentPortraitId=intent.id;s.intentPortraitMode=intent.mode;
 s.intentPortraitKey='';s.intentStreetCity=false;s.intentPortraitLoading=true;
 try{
  let local=false;
  const key=await mobilityPublicPortrait(intent.id,intent.mode,item=>{
   const city=String(item.city_name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
   local=item.state_code==='RS'&&city==='sao gabriel';
  });
  if(s.sessionEpoch===epoch&&mobilityIntent()?.id===intent.id&&
     mobilityIntent()?.mode===intent.mode){
   s.intentPortraitKey=key;s.intentStreetCity=local;
  }
 }catch(_){/* The page shows an explicit unavailable-photo notice. */}
 finally{
  if(s.sessionEpoch===epoch&&s.intentPortraitId===intent.id&&
     s.intentPortraitMode===intent.mode){
   s.intentPortraitLoading=false;
   if(mobilityRoute())render();
  }
 }
}
// Authenticated RLS selects the participant's linked professional listing.
// Then the public RPC confirms current moderation before the photo is shown.
async function mobilityLoadSelectedPortrait(selected,mode,latest){
 const s=mobilityRuntime;
 const epoch=s.sessionEpoch,userId=s.user?.id;
 try{
  const ref=await s.client.from('mobility_requests')
   .select('listing_id').eq('id',selected).maybeSingle();
  if(!latest()||s.user?.id!==userId||s.sessionEpoch!==epoch||s.id!==selected)return false;
  if(ref.error)throw ref.error;
  const key=await mobilityPublicPortrait(String(ref.data?.listing_id||''),mode);
  if(!latest()||s.user?.id!==userId||s.sessionEpoch!==epoch||s.id!==selected)return false;
  s.selectedPortraitKey=key;s.selectedPortraitId=selected;
  s.selectedPortraitCheckedAt=Date.now();
  return true;
 }catch(_){
  if(latest()&&s.sessionEpoch===epoch&&s.id===selected){
   s.selectedPortraitKey='';s.selectedPortraitId='';
  }
  return false;
 }
}
function mobilityFormatDate(value){
 const t=Date.parse(String(value||''));
 return Number.isFinite(t)?new Date(t).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'';
}
function mobilityMapUrl(pos){
 // Reject malformed coordinates rather than interpreting null as latitude 0.
 const lat=pos?.lat,lon=pos?.lon;
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<-90||lat>90||lon<-180||lon>180)return '';
 const a=Math.max(-90,lat-0.009).toFixed(6),b=Math.max(-180,lon-0.012).toFixed(6),
  c=Math.min(90,lat+0.009).toFixed(6),d=Math.min(180,lon+0.012).toFixed(6);
 const p=lat.toFixed(6),q=lon.toFixed(6);
 return 'https://www.openstreetmap.org/export/embed.html?bbox='+
  encodeURIComponent([b,a,d,c].join(','))+'&layer=mapnik&marker='+encodeURIComponent(p+','+q);
}
// Enforce the backend's 45-second expiry independently in the browser.
 // A lost connection must not leave an obsolete vehicle marker visible.
function mobilityFreshPosition(row){
 const expires=Date.parse(String(row?.expires_at||''));
 if(row?.status!=='en_route'||!row.position||!Number.isFinite(expires)||
    expires<=Date.now())return null;
 const time=Date.parse(String(row.position.updated_at||''));
 const age=Date.now()-time;
 if(!Number.isFinite(time)||age< -10000||age>=45000)return null;
 return mobilityMapUrl(row.position)?row.position:null;
}
function mobilityMapPanel(row){
 const p=mobilityFreshPosition(row),url=mobilityMapUrl(p),active=row?.status==='en_route';
 if(!active)return '<p class="mobility-gps-note">O mapa fica disponível após o motorista iniciar o deslocamento e permitir o GPS.</p>';
 if(!p||!url)return '<p class="mobility-gps-note" role="status">Aguardando localização autorizada. O motorista pode estar sem sinal, GPS ou com a tela inativa.</p>';
 const date=mobilityFormatDate(p.updated_at);
 return '<section class="mobility-mapbox" aria-label="Localização compartilhada do motorista">'+
  '<p id="mobility-position-text">Última atualização: '+esc(date)+'. Precisão aproximada: '+Math.round(Number(p.accuracy_m)||0)+' m.</p>'+
  (mobilityRuntime.mapConsent
   ?'<iframe id="mobility-map" loading="lazy" title="Mapa de acompanhamento do motorista no OpenStreetMap" referrerpolicy="no-referrer" src="'+esc(url)+'"></iframe>'
   :'<p>O mapa é fornecido pelo OpenStreetMap. Ao abri-lo, a posição atual do motorista é enviada ao serviço de mapas.</p>'+
    '<button type="button" onclick="mobilityOpenMap()">Mostrar o mapa do motorista</button>')+
  '<p class="tiny muted">A posição só é compartilhada nesta solicitação enquanto o motorista a autorizar. Não é uma rota nem um tempo estimado.</p></section>';
}
function mobilityListCard(item){
 if(!mobilityId.test(String(item?.id||'')))return '';
 const isDriver=item.role==='driver',open=['requested','accepted','en_route','arrived'].includes(item.status);
 return '<article class="mobility-list-card"><strong>'+mobilityLabel(item)+'</strong>'+
  '<small>'+esc(item.service==='moto'?'Moto':'Carro')+
  ' · '+esc(mobilityStatus(item))+' · '+(isDriver?'Recebida':'Enviada')+'</small>'+
  '<p>'+esc(String(item.origin||'').slice(0,120))+' → '+esc(String(item.destination||'').slice(0,120))+'</p>'+
  '<button type="button" onclick="mobilityFocus(\''+item.id+'\')">Ver '+(open?'andamento':'detalhes')+'</button></article>';
}
// Share a notification tag with Web Push so the foreground fallback replaces a duplicate.
// Chrome Android rejects new Notification(); use the active Service Worker.
// Never place trip addresses, GPS, names or request IDs on the lock screen.
function mobilityDriverAlertAllowed(epoch,userId,incoming){
 const s=mobilityRuntime;
 return s.sessionEpoch===epoch&&s.user?.id===userId&&s.noticeOptIn&&
  document.visibilityState!=='hidden'&&
  globalThis.Notification?.permission==='granted'&&
  !s.syncUnavailable&&Array.isArray(s.pendingDriverIds)&&
  mobilityDriverPending(incoming).some(item=>s.pendingDriverIds.includes(item.id));
}
async function mobilityShowVisibleDriverAlert(epoch,userId,incoming){
 const title='Novo pedido de moto ou carro no TAMÃO';
 const options={body:'Abra a área de mobilidade para consultar a solicitação.',
  tag:'tamao-mobility-pending',icon:'./icons/icon.svg',badge:'./icons/icon.svg',
  data:{url:'./?mobility=1#mobility'}};
 if(!mobilityDriverAlertAllowed(epoch,userId,incoming))return false;
 const worker=globalThis.navigator?.serviceWorker;
 if(worker?.controller&&typeof worker.getRegistration==='function'){
  try{
   const registration=await worker.getRegistration();
   if(!mobilityDriverAlertAllowed(epoch,userId,incoming))return false;
   if(registration?.active&&typeof registration.showNotification==='function'){
    await registration.showNotification(title,options);
    return true;
   }
  }catch(_){/* Fallback only while this account still has an active request. */}
 }
 if(!mobilityDriverAlertAllowed(epoch,userId,incoming))return false;
 try{
  const notice=new globalThis.Notification(title,options);
  notice.onclick=()=>{
   notice.close?.();
   if(mobilityRuntime.sessionEpoch!==epoch||mobilityRuntime.user?.id!==userId)return;
   if(mobilityDriverEntry()&&mobilityRoute()){
    globalThis.focus?.();mobilityDesk.inboxFocus=true;void mobilityDriverRefresh('push');
   }else globalThis.open?.('./?mobility=1&atender=1&aviso=1#mobility','_blank','noopener');
  };
  return true;
 }
 catch(_){return false}
}
function mobilityDriverPending(items){
 return (Array.isArray(items)?items:[]).filter(item=>item?.role==='driver'&&
  item.status==='requested'&&mobilityId.test(String(item.id||''))&&
  Date.parse(String(item.expires_at||''))>Date.now());
}
function mobilityNotifyNewPending(items,alreadyShown=false){
 const s=mobilityRuntime,waiting=mobilityDriverPending(items),next=waiting.map(x=>x.id);
 const previous=s.pendingDriverIds;
 s.pendingDriverIds=next;
 if(alreadyShown||!Array.isArray(previous)||!s.noticeOptIn||document.visibilityState==='hidden'||
   !globalThis.Notification||globalThis.Notification.permission!=='granted')return;
 const incoming=waiting.filter(item=>!previous.includes(item.id));
 if(incoming.length){
  // Never notify after logout, hiding, permission revocation or a newer inbox.
  void mobilityShowVisibleDriverAlert(s.sessionEpoch,s.user?.id,incoming);
 }
}
async function mobilityEnableAlerts(){
 const s=mobilityRuntime;
 if(!mobilityRoute()||!s.user)return false;
 if(!globalThis.Notification||typeof globalThis.Notification.requestPermission!=='function'){
  s.error='Seu navegador não oferece avisos. Consulte os pedidos nesta página.';
  render();return false;
 }
 try{
  // Only this deliberate button interaction may request OS permission.
  const permission=await globalThis.Notification.requestPermission();
  if(permission!=='granted'){
   s.error='Avisos não autorizados. Pedidos continuam visíveis nesta página.';
   render();return false;
  }
  s.noticeOptIn=true;
  s.pendingDriverIds=mobilityDriverPending(s.items).map(x=>x.id);
  s.error='';
  s.notice='Avisos ativados enquanto esta página estiver aberta e visível.';
  render();return true;
 }catch(_){
  s.error='Não foi possível ativar os avisos. Os pedidos permanecem nesta tela.';
  render();return false;
 }
}
// Explicit, authenticated Web Push enrollment for published professional drivers.
// Foreground alerts remain independent. No URL, route, name or GPS is sent.
async function mobilityPushApi(action,payload,epoch,userId){
 const s=mobilityRuntime,valid=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
 if(!valid())throw Error('SESSION_CHANGED');
 const {data,error}=await s.client.auth.getSession();
 if(!valid()||error||data?.session?.user?.id!==userId||
  !data.session.access_token)throw Error('SESSION_CHANGED');
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9000);
 try{
  const response=await fetch(CHAMA_BACKEND.url.replace(/\/+$/,'')+
   '/functions/v1/mobility-push-registration',{
   method:'POST',cache:'no-store',signal:controller.signal,
   headers:{Authorization:'Bearer '+data.session.access_token,
    apikey:CHAMA_BACKEND.publishableKey,'Content-Type':'application/json'},
   body:JSON.stringify({action,...payload})
  });
  if(!valid())throw Error('SESSION_CHANGED');
  const result=await response.json();
  if(!response.ok||!result||typeof result!=='object')
   throw Error(typeof result?.error==='string'?result.error:'PUSH_UNAVAILABLE');
  return result;
 }finally{clearTimeout(timeout)}
}
function mobilityPushKey(publicKey){
 if(!/^[A-Za-z0-9_-]{87}$/.test(publicKey))throw Error('PUSH_KEY_INVALID');
 return Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
}
async function mobilityReadyPushWorker(){
 if(!navigator.serviceWorker?.ready)throw Error('PUSH_UNSUPPORTED');
 let timer;
 try{
  return await Promise.race([
   navigator.serviceWorker.ready,
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('PUSH_WORKER_TIMEOUT')),7000)})
  ]);
 }finally{clearTimeout(timer)}
}
// Restore only a previously consented enrollment; never request a new
// notification permission or silently create a subscription on page load.
async function mobilityRestoreRemoteAlerts(){
 const s=mobilityRuntime;
 if(!s.user||s.pushBusy||!globalThis.isSecureContext||
   globalThis.Notification?.permission!=='granted'||
   !navigator.serviceWorker?.getRegistration)return false;
 const epoch=s.sessionEpoch,userId=s.user.id,
  valid=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
 s.pushBusy=true;
 try{
  const registration=await navigator.serviceWorker.getRegistration();
  if(!valid()||!registration?.active||!registration.pushManager)return false;
  const subscription=await registration.pushManager.getSubscription();
  if(!valid()||!subscription?.endpoint)return false;
  const status=await mobilityDeviceStatus(registration,subscription,epoch,userId);
  if(!valid())return false;
  s.pushEnabled=status.active===true;s.probeMessage='';
  return s.pushEnabled;
 }catch(_){return false}
 finally{
  if(valid()){s.pushBusy=false;if(mobilityRoute())render()}
 }
}
async function mobilityEnableRemoteAlerts(){
 const s=mobilityRuntime;
 if(!mobilityRoute()||!s.user||s.pushBusy)return false;
 if(mobilityDesk.info?.listings?.length===0){
  s.error='Publique um anúncio de moto ou carro antes de cadastrar o aparelho.';render();return false;
 }
 const epoch=s.sessionEpoch,userId=s.user.id;
 const valid=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
 s.pushBusy=true;s.error='';mobilityDesk.alertStatus='';
 try{
  if(!globalThis.isSecureContext||!globalThis.Notification||!navigator.serviceWorker||
    typeof globalThis.PushManager==='undefined')throw Error('PUSH_UNSUPPORTED');
  const permission=await globalThis.Notification.requestPermission();
  if(!valid())return false;
  if(permission!=='granted')throw Error('PUSH_DENIED');
  const config=await mobilityPushApi('config',{},epoch,userId);
  if(!config.available||!config.publicKey)throw Error('PUSH_NOT_READY');
  const key=mobilityPushKey(config.publicKey);
  const registration=await mobilityReadyPushWorker();
  if(!valid())return false;
  if(!registration?.active||!registration.pushManager)throw Error('PUSH_UNSUPPORTED');
  let subscription=await registration.pushManager.getSubscription(),created=false;
  if(subscription){
   const old=subscription.options?.applicationServerKey;
   if(!old||!new Uint8Array(old).every((x,i)=>key[i]===x)||
      new Uint8Array(old).length!==key.length)throw Error('PUSH_KEY_CHANGED');
  }else{
   subscription=await registration.pushManager.subscribe({
    userVisibleOnly:true,applicationServerKey:key});
   created=true;
  }
  if(!valid())return false;
  try{
   const result=await mobilityPushApi('subscribe',{
    endpoint:subscription.endpoint,keys:subscription.toJSON().keys},epoch,userId);
   if(!valid())return false;
   if(result.active!==true||result.ok!==true)throw Error('REGISTRATION_FAILED');
   s.pushEnabled=true;s.probe=null;s.probeMessage='';
   s.noticeOptIn=true;
   s.pendingDriverIds=mobilityDriverPending(s.items).map(x=>x.id);
   s.notice=config.senderEnabled===true&&result.senderEnabled===true&&result.testMode===false?
    'Avisos de corrida ativados neste aparelho. Faça o teste de 20 segundos para verificar se o aviso chega com a tela fechada.':
    'Aparelho cadastrado. O emissor remoto continua desligado. Acompanhe os pedidos nesta tela.';
  }catch(error){
   if(created)await subscription.unsubscribe().catch(()=>{});
   throw error;
  }
  return true;
 }catch(error){
  if(valid()){
   const reason=String(error?.message||'');
   s.error=reason==='DRIVER_NOT_PUBLISHED'?
    'Para receber chamadas, é necessário um anúncio de motorista publicado e aprovado.':
    reason==='PUSH_DENIED'?'Permissão de notificações recusada neste aparelho.':
    reason==='PUSH_KEY_CHANGED'?'Já existe uma inscrição com outra chave neste aparelho. Reconfigure os avisos do navegador.':
    reason==='PUSH_UNSUPPORTED'?'Este navegador não suporta avisos com o aplicativo fechado.':
    'Não foi possível cadastrar o aparelho. Confira a conexão e tente novamente.';
  }
  return false;
 }finally{
  if(valid()){s.pushBusy=false;if(mobilityRoute())render()}
 }
}
async function mobilityDisableRemoteAlerts(){
 const s=mobilityRuntime;
 if(!s.user||s.pushBusy)return false;
 const epoch=s.sessionEpoch,userId=s.user.id;
 const valid=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
 s.pushBusy=true;
 try{
  const subscription=await (await mobilityReadyPushWorker()).pushManager.getSubscription();
  if(!valid())return false;
  if(subscription){
   await mobilityPushApi('unsubscribe',{endpoint:subscription.endpoint},epoch,userId);
   if(!valid())return false;
   await subscription.unsubscribe();
  }
  s.pushEnabled=false;s.probe=null;s.probeMessage='';s.error='';mobilityDesk.alertStatus='';s.notice='Avisos remotos desativados neste aparelho.';
  return true;
 }catch(_){
  if(valid())s.error='Não foi possível desativar os avisos remotos. Confira a conexão.';
  return false;
 }finally{if(valid()){s.pushBusy=false;if(mobilityRoute())render()}}
}
// Restore only a currently authorized, nonexpired rider/driver request.
 // An old completed ride must never become the default map or block a new ride.
function mobilityActiveRequest(item){
 return mobilityId.test(String(item?.id||''))&&
  ['requested','accepted','en_route','arrived'].includes(item.status)&&
  Date.parse(String(item.expires_at||''))>Date.now()&&
  ['rider','driver'].includes(item.role);
}
function mobilityResumeRequest(items){
 const s=mobilityRuntime;
 if(s.id||!Array.isArray(items))return false;
 const active=items.filter(mobilityActiveRequest);
 const driver=active.find(x=>x.role==='driver'&&x.status!=='requested')||active.find(x=>x.role==='driver');
 const selected=(mobilityDriverEntry()&&driver)||active.find(x=>x.role==='rider')||driver;
 if(!selected)return false;
 s.id=selected.id;s.detail=null;s.mapConsent=false;s.mapKey='';s.mapFrameAt=0;
 s.selectedPortraitId='';s.selectedPortraitKey='';s.selectedPortraitCheckedAt=0;
 return true;
}
function mobilityAction(action,label,kind='secondary'){
 return '<button type="button" class="'+kind+'" onclick="mobilityTransition(\''+action+'\')"'+
 (mobilityRuntime.busy?' disabled':'')+'>'+label+'</button>';
}
function mobilityReport(id){
 const s=mobilityRuntime;
 if(!mobilityId.test(String(id||''))||s.detail?.id!==id)return false;
 s.reportId=id;
 go('contact');
 return false;
}
// The listing WhatsApp is publicly advertised, but this handoff appears
// only after server-confirmed acceptance and only to the requesting rider.
// Never expose rider contact, GPS or a stale/expired/withdrawn number.
function mobilityAcceptedContactHtml(row){
 const phone=String(row?.driver_whatsapp||'');
 const until=Date.parse(String(row?.expires_at||''));
 if(row?.role!=='rider'||!['accepted','en_route','arrived'].includes(row.status)||
  !Number.isFinite(until)||until<=Date.now()||
  !/^\+[1-9][0-9]{9,14}$/.test(phone))return '';
 const mode=row.service==='moto'?'moto':'carro';
 const message='Olá! Minha solicitação de '+mode+
  ' pelo TAMÃO foi aceita. Podemos confirmar o atendimento e combinar as condições?';
 const url='https://wa.me/'+phone.slice(1)+'?text='+encodeURIComponent(message);
 return '<p class="mobility-contact"><a href="'+esc(url)+
  '" target="_blank" rel="noopener noreferrer">Conversar com o motorista no WhatsApp</a></p>';
}
// V1.907 — valores rápidos apenas preenchem a proposta; enviar exige confirmação explícita.
const MOBILITY_FARE_QUICK_VALUES=Object.freeze([15,20,25,30,40,50,75,100]);
function mobilityFareQuickValueChanged(select){
 const field=select?.closest?.('form.mobility-form')?.querySelector?.('[name="fare"]');
 if(!field||field.disabled)return false;
 const chosen=String(select.value||'');
 if(chosen==='custom'){field.focus?.();return true;}
 if(!MOBILITY_FARE_QUICK_VALUES.some(v=>String(v)===chosen))return false;
 field.value=chosen;return true;
}
function mobilityFarePanel(row){
 if(!row||!['rider','driver'].includes(row.role))return '';
 const cents=Number(row.fare_cents),valid=Number.isSafeInteger(cents)&&cents>=100&&cents<=10000000;
 const accepted=row.fare_accepted===true&&valid;
 const closedWithoutService=['cancelled','rejected','expired'].includes(row.status);
 const discount=Number(row.discount_cents||0),net=Number(row.direct_due_cents);
 const hasDiscount=accepted&&discount===100&&Number.isSafeInteger(net)&&net===cents-100;
 if(accepted){
  const gross='Valor combinado: '+esc(BRL.format(cents/100));
  // A tarifa e o desconto do contrato permanecem auditáveis, mas uma
  // solicitação cancelada/expirada não gera cobrança da corrida.
  if(closedWithoutService){
   return '<div class="mobility-fare-accepted"><p><strong>'+gross+
    '</strong>. Atendimento encerrado sem conclusão. Não há valor a pagar por esta solicitação pelo TAMÃO.</p>'+
    (hasDiscount?'<p class="tiny muted">Benefício de R$ 1 devolvido à carteira quando cabível.</p>':'')+
    '</div>';
  }
  const summary=hasDiscount?
   '<p><strong>'+gross+'</strong>. Benefício TAMÃO: <strong>-'+esc(BRL.format(1))+
    '</strong>. Pagamento direto ao motorista: <strong>'+esc(BRL.format(net/100))+'</strong>.</p>':
   '<p><strong>'+gross+'</strong>. Pagamento combinado diretamente com o motorista.</p>';
  const fee=row.role==='driver'&&Number.isInteger(Number(row.fee_bps))?
   '<p class="tiny muted">Taxa TAMÃO prevista para esta corrida: '+esc(
      (Number(row.fee_bps)/100).toLocaleString('pt-BR',{maximumFractionDigits:2}))+
    '% do valor líquido. Cobrança separada, ainda não comprovada como paga.</p>':'';
  const paymentNote=row.status==='completed'?
   '<p class="tiny muted">Atendimento concluído; pagamento diretamente ao motorista não verificado pelo TAMÃO.</p>':'';
  return '<div class="mobility-fare-accepted">'+summary+fee+paymentNote+'</div>';
 }
 if(row.status!=='accepted')return valid
  ?'<p><strong>Valor proposto: '+esc(BRL.format(cents/100))+'</strong> — ainda não confirmado pelo passageiro.</p>':'';
 if(row.role==='driver'){
  return '<form class="mobility-form" onsubmit="return mobilityFarePropose(event)">'+
   '<label>Valor rápido (R$)<select onchange="mobilityFareQuickValueChanged(this)">'+
   '<option value="">Marque um valor, se adequado à corrida</option>'+
   MOBILITY_FARE_QUICK_VALUES.map(v=>'<option value="'+v+'">R$ '+v+'</option>').join('')+
   '<option value="custom">Outro valor (informar abaixo)</option></select></label>'+
   '<label>Valor da corrida (R$)<input name="fare" type="number" inputmode="decimal" min="1" max="100000" step=".01" required value="'+(valid?(cents/100).toFixed(2):'')+'"></label>'+
   '<button type="submit" class="secondary"'+(mobilityRuntime.busy?' disabled':'')+'>Enviar valor ao passageiro</button></form>'+
   (valid?'<p class="tiny muted">Valor atual: '+esc(BRL.format(cents/100))+'. Aguarde a confirmação do passageiro.</p>':'');
 }
 return valid?'<div class="mobility-fare-prompt"><strong>Motorista propôs '+esc(BRL.format(cents/100))+'</strong>'+
  (row.welcome_eligible===true?
   '<p><strong>Seu benefício de boas-vindas de R$ 1 pode ser aplicado.</strong> Se o saldo continuar disponível ao confirmar, o motorista participante aceita o desconto sem repasse do TAMÃO. Previsão de pagamento: '+esc(BRL.format((cents-100)/100))+'.</p>':
   '<p>Confira o valor antes de confirmar. O TAMÃO não recebe o pagamento integral da corrida.</p>')+
  '<button type="button" class="primary" onclick="mobilityFareAccept()"'+(mobilityRuntime.busy?' disabled':'')+'>Confirmar valor da corrida</button></div>':
  '<p class="tiny muted">O motorista ainda não informou um valor pelo TAMÃO.</p>';
}
function mobilityDriverStale(){
 return mobilityRuntime.syncUnavailable||globalThis.navigator?.onLine===false||
  Boolean(mobilityDriverEntry()&&(mobilityDesk.driverChecking||mobilityDesk.driverNeedsSync));
}
function mobilityCanRespond(row){
 return row?.role==='driver'&&row.status==='requested'&&mobilityActiveRequest(row)&&
  row.id===mobilityRuntime.id&&!mobilityDriverStale()&&document.visibilityState!=='hidden';
}
function mobilityAnswerRequest(action,button){
 const s=mobilityRuntime;
 if(!mobilityRoute()||s.busy||mobilityDesk.busy||!['accept','reject'].includes(action)||
    !button?.isConnected||button.dataset.request!==s.id)return false;
 if(!mobilityCanRespond(s.detail)){render();return false;}
 return mobilityTransition(action);
}
function mobilityDriverAnswers(row){
 if(!mobilityCanRespond(row))return '<p class="mobility-sync-note" role="status">'+
  (mobilityDriverStale()?'Aguarde a atualização do pedido antes de responder.':
   'O prazo de resposta terminou. Atualize os atendimentos para conferir o status.')+'</p>';
 const disabled=mobilityRuntime.busy||mobilityDesk.busy?' disabled':'';
 return `<button type="button" class="primary" data-request="${row.id}" onclick="mobilityAnswerRequest('accept',this)"${disabled}>Aceitar atendimento</button>
  <button type="button" class="secondary" data-request="${row.id}" onclick="mobilityAnswerRequest('reject',this)"${disabled}>Recusar</button>`;
}
function mobilityDetailPanel(row){
 if(!row)return '';
 const driver=row.role==='driver',status=row.status,terminal=!['requested','accepted','en_route','arrived'].includes(status);
 let actions='';
 if(driver){
  if(status==='requested')actions=mobilityDriverAnswers(row);
  if(status==='accepted')actions=row.fare_accepted===true
    ?mobilityAction('depart','Iniciar deslocamento','primary')
    :'<p class="mobility-gps-note" role="status">Antes de iniciar, informe o preço e aguarde o passageiro confirmar no TAMÃO.</p>';
  if(status==='en_route')actions=mobilityAction('arrive','Cheguei','primary');
  if(status==='arrived')actions=mobilityAction('finish','Finalizar atendimento','primary');
 }
 if(!terminal&&status!=='requested'&&driver){
  actions+=(mobilityRuntime.watch===null&&!mobilityRuntime.gpsPending&&status==='en_route'
   ?'<button type="button" onclick="mobilityStartTracking()">Compartilhar meu GPS agora</button>':'');
  if(mobilityRuntime.watch!==null)actions+='<button type="button" onclick="mobilityStopTracking()">Parar compartilhamento</button>';
 }
 if(!terminal&&!(driver&&status==='requested'))actions+=mobilityAction('cancel','Cancelar solicitação');
 return '<section class="mobility-active" tabindex="-1" aria-label="Atendimento selecionado">'+
  '<h2>'+mobilityLabel(row)+'</h2><p class="mobility-status">'+esc(mobilityStatus(row))+'</p>'+
  (!driver?mobilityPortraitHtml(mobilityRuntime.selectedPortraitId===row.id?
    mobilityRuntime.selectedPortraitKey:''):'')+
  '<p>'+esc(String(row.origin||'').slice(0,120))+' → '+esc(String(row.destination||'').slice(0,120))+'</p>'+
  (['cancelled','rejected','expired'].includes(row.status)?
    '<p class="tiny muted">Atendimento encerrado. Nenhum pagamento de corrida foi confirmado pelo TAMÃO.</p>':
    row.fare_accepted===true?
     '<p class="tiny muted">O valor foi confirmado. Combine o pagamento diretamente com o motorista.</p>':
     '<p class="tiny muted">Atendimento sujeito a disponibilidade. Confirme o valor antes do deslocamento.</p>')+
  mobilityTripExtras(row)+mobilityFarePanel(row)+
  mobilityAcceptedContactHtml(row)+
  '<p><a class="mobility-report-link" href="/#contact"'+
  (mobilityId.test(String(row.id||''))?' onclick="return mobilityReport(\''+row.id+'\')"':'')+
  '>Relatar problema com este atendimento</a>'+
  ' · Informe ao suporte o protocolo <code>'+esc(String(row.id||''))+'</code>. Não compartilhe localização precisa.</p>'+
  (driver&&status==='en_route'?'<p>Compartilhar sua localização é voluntário. Mantenha esta página aberta e visível. Você pode parar a qualquer momento.</p>':'')+
  '<div class="mobility-actions">'+actions+'</div>'+
  (!driver?mobilityMapPanel(row):'')+
  '<p class="tiny muted">Solicitação até '+esc(mobilityFormatDate(row.expires_at))+'.</p></section>';
}
function mobilityProgramPanel(){
 const s=mobilityRuntime,b=s.program?.benefits;
 if(b?.eligibleDriver!==true||b.version!==2||
    b.normalFeeBps!==900||b.memberFeeBps!==800||
    typeof b.termsText!=='string')return '';
 const joined=b.optedIn===true;
 return '<section class="mobility-start" aria-label="Programa de Benefícios TAMÃO">'+
  '<h2>Programa de Benefícios para motoristas</h2>'+
  '<p><strong>Taxa Flex: 9% normalmente, 8% ao participar.</strong> Em troca, você concorda em aceitar até R$ 1 de desconto nas corridas dos clientes elegíveis. O desconto é seu, sem ressarcimento pelo TAMÃO.</p>'+
  '<p class="tiny muted">O passageiro paga o valor líquido diretamente a você. A taxa do TAMÃO é separada e a conclusão da corrida não significa quitação.</p>'+
  '<details><summary>Condições completas do programa</summary><p>'+esc(b.termsText)+'</p></details>'+
  (joined?
   '<p role="status"><strong>Você participa do programa.</strong> Saída válida para novas tarifas confirmadas.</p>'+
   '<button class="secondary" type="button" onclick="mobilitySetProgram(false)"'+(s.programBusy?' disabled':'')+'>Sair do programa</button>':
   '<label><input type="checkbox" id="mobility-program-accept"> Li e aceito as condições exibidas acima.</label>'+
   '<button class="primary" type="button" onclick="mobilitySetProgram(true)"'+(s.programBusy?' disabled':'')+'>Participar e reduzir a taxa Flex para 8%</button>')+
  '</section>';
}
function mobilityPrepaidPlansPanel(){
 const s=mobilityRuntime,b=s.program?.benefits,w=s.program?.prepaid,
  plans=s.program?.plans;
 if(b?.eligibleDriver!==true||!Array.isArray(plans)||!w)return '';
 const money=x=>esc(BRL.format(Number(x)/100));
 const nums=[w.availableCents,w.reservedCents,w.spentCents,w.underReviewCents].map(Number);
 if(!nums.every(x=>Number.isSafeInteger(x)&&x>=0))return '';
 const cards=plans.filter(p=>p?.mode==='prepaid'&&p.purchaseEnabled===true&&
   ['essential','popular','professional'].includes(p.key)&&
   [500,550,600].includes(Number(p.feeBps))&&
   Number.isSafeInteger(Number(p.amountCents))&&Number(p.amountCents)>=100)
  .map(p=>'<div class="card flat"><h3>'+esc(p.name)+'</h3>'+
   '<p><strong>Recarga: '+money(p.amountCents)+'</strong> · taxa da plataforma: '+
   esc((Number(p.feeBps)/100).toLocaleString('pt-BR',{maximumFractionDigits:2}))+'%</p>'+
   '<p class="tiny muted">O valor vira crédito para abater taxas de corridas futuras. Não é mensalidade, não paga o valor da corrida e não é ressarcido em dinheiro.</p>'+
   '<button type="button" class="primary" onclick="mobilityFeePixRequest(\'plan\',\''+
    esc(p.key)+'\')"'+(s.pixBusy||s.pixCheckRequired?' disabled':'')+'>Comprar recarga '+esc(p.name)+'</button></div>').join('');
 return '<section class="mobility-start" aria-label="Planos pré-pagos de motoristas">'+
  '<h2>Planos com créditos para suas taxas</h2>'+
  '<p><strong>Saldo disponível: '+money(nums[0])+'</strong> · reservado para corridas: '+
   money(nums[1])+' · já utilizado: '+money(nums[2])+'.</p>'+
   (nums[3]>0?'<p class="notice danger">Recarga de '+money(nums[3])+
     ' está em revisão após alteração no provedor. Os créditos dessa recarga ficam bloqueados.</p>':'')+
  '<p>Os benefícios do plano são aplicados automaticamente à próxima tarifa aceita quando existe crédito suficiente. Sem saldo suficiente, aplica-se a taxa Flex ou a taxa de participação vigente. Os créditos não vencem mensalmente.</p>'+
  (cards?'<div class="grid">'+cards+'</div>':'')+'</section>';
}
// Active Pix QR, clipboard code and external payment link have a short
// on-screen lifetime. Hiding these values does NOT invalidate a provider
// order or create a replacement: status must recheck the SAME invoice.
const MOBILITY_FEE_PIX_VISIBLE_MS=60000;
function mobilityFeePixClearTimer(){
 const s=mobilityRuntime;
 if(s.pixTimer!==null&&typeof clearTimeout==='function')clearTimeout(s.pixTimer);
 s.pixTimer=null;
}
function mobilityFeePixHide(expected=null){
 const s=mobilityRuntime;
 if(expected&&s.pix!==expected)return false;
 mobilityFeePixClearTimer();
 s.pixVisibleUntil=0;
 const old=s.pix;
 if(!old||old.status!=='active'||(!old.brCode&&!old.qrDataUri&&!old.paymentLinkUrl))return false;
 s.pix={...old,brCode:null,qrDataUri:null,paymentLinkUrl:null};
 if(mobilityRoute())render();
 return true;
}
function mobilityFeePixArm(){
 const s=mobilityRuntime,invoice=s.pix;
 mobilityFeePixClearTimer();s.pixVisibleUntil=0;
 if(invoice?.status!=='active'||typeof invoice.brCode!=='string'||
    invoice.brCode.length<20||invoice.brCode.length>8192||
    Date.parse(String(invoice.expiresAt||''))<=Date.now()+60000)return;
 if(typeof document!=='undefined'&&document.visibilityState==='hidden'){
  mobilityFeePixHide(invoice);return;
 }
 const deadline=Date.parse(String(invoice.expiresAt||''));
 if(!Number.isFinite(deadline)||deadline<=Date.now()+60000)return;
 s.pixVisibleUntil=deadline;
 if(typeof setTimeout==='function')
  s.pixTimer=setTimeout(()=>mobilityFeePixHide(invoice),Math.max(0,deadline-Date.now()));
 if(typeof globalThis.tamaoPixWatch==='function'){
  const user=s.user?.id,epoch=s.sessionEpoch,id=invoice.invoiceId;
  const active=()=>s.user?.id===user&&s.sessionEpoch===epoch&&mobilityRoute()&&
   s.pix?.invoiceId===id&&s.pix.status==='active';
  globalThis.tamaoPixWatch('mobility:'+user+':'+epoch+':'+id,active,
   ()=>s.pixBusy?false:mobilityFeePixRequest('status'));
 }

}
function mobilityFeePixPanel(){
 const s=mobilityRuntime,b=s.program?.billing,p=s.pix;
 const loading=(s.pixBusy||s.pixCopyBusy)?' disabled':'';
 const refresh='<button type="button" class="secondary" onclick="mobilityFeePixRequest(\'status\')"'+loading+'>Conferir pagamento no Mercado Pago</button>';
 if(!b)return s.pixCheckRequired?'<div class="card flat"><h3>Conferência do pagamento</h3>'+
  '<p>A cobrança original precisa ser conferida. Consulte o pagamento antes de emitir outra recarga ou taxa.</p>'+refresh+'</div>':'';
 if(Number(b.outstandingCents||0)<0)return '';
 const money=c=>esc(BRL.format(c/100)),due=Number(b.outstandingCents??0);
 const payable=p?.status==='active'&&s.pixVisibleUntil>Date.now()&&
   mobilityId.test(String(p.invoiceId||''))&&
   Date.parse(String(p.expiresAt||''))>Date.now()+60000&&
   typeof p.brCode==='string'&&p.brCode.length>=20&&p.brCode.length<=8192;
 const img=payable&&typeof p.qrDataUri==='string'&&p.qrDataUri.length<550100&&
  /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(p.qrDataUri)?p.qrDataUri:'';
 const link=payable&&typeof p.paymentLinkUrl==='string'&&
   /^https:\/\/(?:[A-Za-z0-9-]+\.)*mercadopago\.com(?:\.br)?\//i.test(p.paymentLinkUrl)?
   '<a target="_blank" rel="noopener noreferrer" href="'+esc(p.paymentLinkUrl)+'">Abrir cobrança no Mercado Pago</a>':'';
 const isPlan=p?.invoiceKind==='prepaid_credit';
 const pix=payable?
  '<div class="mobility-form" aria-label="Cobrança Pix TAMÃO">'+
   '<p><strong>'+(isPlan?'Pix para recarga do plano':'Pix TAMÃO de taxas')+
   ': '+money(Number(p.amountCents))+'</strong></p>'+
   (globalThis.tamaoPixRecipientHtml?.({scope:'platform'})||'')+
   (typeof globalThis.tamaoPixMarkup==='function'?globalThis.tamaoPixMarkup(p.brCode,{amountCents:Number(p.amountCents),label:'QR Code Pix TAMÃO',imageDataUri:img}):img?'<img style="max-width:230px;width:100%;height:auto" alt="QR Code Pix de taxa TAMÃO" src="'+esc(img)+'">':'')+
   '<label>Pix copia e cola<textarea id="mobility-fee-pix-br" readonly rows="3">'+esc(p.brCode)+'</textarea></label>'+
   '<button type="button" class="secondary" onclick="mobilityCopyFeePix()"'+loading+'>Copiar código Pix</button> '+
   link+'<p class="tiny muted">Validade até '+esc(mobilityFormatDate(p.expiresAt))+
   '. A situação deste Pix é conferida automaticamente no Mercado Pago. Nenhuma nova cobrança é gerada pela consulta.</p></div>':'';
 const paid=p?.status==='paid'?
  '<p role="status">'+(isPlan?'Recarga confirmada pelo Mercado Pago e creditada na carteira.':
  'Pagamento de taxas confirmado pela consulta ao Mercado Pago. O total atualizado consta no extrato.')+'</p>':'';
 const blocked=['expired','review_required'].includes(String(p?.status||''))?
  '<p class="tiny muted">Este Pix não está mais apto para pagamento. Confira o histórico com o suporte antes de emitir outra cobrança.</p>':'';
 const make=!s.pixCheckRequired&&due>=100&&(!p||p.status==='paid')?
  '<button class="primary" type="button" onclick="mobilityFeePixRequest(\'charge\')"'+loading+'>Gerar Pix das taxas acumuladas</button>':'';
 const minimum=due>0&&due<100?
  '<p class="tiny muted">As taxas se acumulam até atingir R$ 1,00 para emissão de Pix.</p>':'';
 return '<div class="card flat"><h3>Pagamento da taxa TAMÃO</h3>'+
  '<p>Saldo de taxas ainda não confirmado como pago: <strong>'+money(due)+'</strong>.</p>'+
  '<p class="tiny muted">Este Pix movimenta exclusivamente taxas ou recargas de taxas, nunca o preço integral da corrida.</p>'+
  paid+blocked+minimum+pix+make+
  ((p||due>0||s.pixCheckRequired||s.program?.benefits?.eligibleDriver===true)?refresh:'')+'</div>';
}
function mobilityFeeLedgerPanel(){
 const s=mobilityRuntime,b=s.program?.benefits,ledger=s.program?.billing;
 if((b?.eligibleDriver!==true&&Number(ledger?.recordedCount||0)===0)||
   !ledger||ledger.collectionStatus!=='not_collected'||
   !Number.isSafeInteger(Number(ledger.accruedCents))||Number(ledger.accruedCents)<0||
   !Number.isSafeInteger(Number(ledger.collectedCents))||Number(ledger.collectedCents)<0||
   !Number.isSafeInteger(Number(ledger.outstandingCents))||Number(ledger.outstandingCents)<0||
   Number(ledger.accruedCents)!==Number(ledger.collectedCents)+Number(ledger.outstandingCents)||
   !Number.isSafeInteger(Number(ledger.recordedCount))||Number(ledger.recordedCount)<0||
   !Array.isArray(ledger.entries)||ledger.entries.length>8)
  return s.pixCheckRequired?mobilityFeePixPanel():'';
 const money=cents=>esc(BRL.format(cents/100));
 const rows=ledger.entries.map(item=>{
  if(!item)return '';
  const cents=Number(item.feeCents),net=Number(item.netCents),feeBps=Number(item.feeBps);
  if(!['not_collected','provider_verified','prepaid_credit'].includes(item.collectionStatus)||
    !['moto','carro'].includes(item.service)||
    !Number.isSafeInteger(cents)||cents<0||
    !Number.isSafeInteger(net)||net<0||
    ![500,550,600,800,900].includes(feeBps)||
    !mobilityId.test(String(item.requestId||'')))return '';
  return '<li><strong>'+esc(item.service==='moto'?'Moto':'Carro')+
   '</strong> — '+money(net)+' valor líquido · taxa '+
   esc(String(feeBps/100))+'%: <strong>'+money(cents)+
   '</strong>. <span class="tiny muted">Lançada em '+
   esc(mobilityFormatDate(item.recordedAt))+'; '+
   (item.collectionStatus==='prepaid_credit'?'Abatida do crédito pré-pago.':
    item.collectionStatus==='provider_verified'?'Pix confirmado pelo provedor.':'a receber.')+
   '</span></li>';
 }).join('');
 return '<section class="mobility-start" aria-label="Extrato de taxas dos motoristas">'+
  '<h2>Taxas dos atendimentos concluídos</h2>'+
  '<p><strong>'+money(Number(ledger.accruedCents))+
  '</strong> em '+esc(String(ledger.recordedCount))+' corrida(s) · <strong>'+
  money(Number(ledger.collectedCents))+' confirmado pelo provedor</strong>.</p>'+
  '<p class="tiny muted">Este extrato registra somente atendimentos concluídos. O cliente paga a corrida diretamente ao motorista.</p>'+
  (rows?'<ul>'+rows+'</ul>':'<p>Nenhuma taxa registrada até agora.</p>')+
  '<button type="button" class="secondary" onclick="mobilityLoadProgram()">Atualizar extrato</button>'+
  mobilityPrepaidPlansPanel()+mobilityFeePixPanel()+'</section>';
}
function mobilityDriverHeader(){
 return `<header class="mobility-driver-heading">
  <div><span>TAMÃO · MOTO E CARRO</span><h1>Área do motorista</h1></div>
  <nav aria-label="Atalhos do motorista">
   <a href="/?anunciar=meus-anuncios#advertise">Meus anúncios</a>
   <a href="/#mobility">Sou passageiro ↗</a>
  </nav></header>`;
}
function mobilityDriverJoin(){
 return `<aside class="mobility-driver-panel"><span class="section-kicker">PRIMEIRO ACESSO</span>
  <h2>Quer atender na sua cidade?</h2>
  <p>Cadastre seu serviço, escolha o município e envie uma foto de rosto. Depois da aprovação, volte aqui para ficar online.</p>
  <div class="mobility-driver-links">
   <a href="/?anunciar=moto#advertise">Anunciar como mototaxista →</a>
   <a href="/?anunciar=carro#advertise">Anunciar como motorista de carro →</a>
  </div></aside>`;
}
function mobilityPage(){
 if(!mobilityRoute())return shell('<section class="section"><h1>Não encontrado</h1></section>');
 const s=mobilityRuntime,intent=mobilityIntent(),driver=mobilityDriverEntry();
 // V1.1144 — service-first discovery: the choice is on the FIRST screen.
 // No synthetic cars, drivers, photo landscapes, provider counts, ratings or availability.
 const discover=intent?'<div class="mobility-select-panel mobility-select-intent"><span class="mobility-select-eyebrow">CONTINUAR</span><h2>Seu atendimento, no seu tempo.</h2><p>Entre com seu e-mail para acompanhar ou confirmar a solicitação com o profissional escolhido.</p><span class="mobility-select-intent-foot">ACESSO IDENTIFICADO <span aria-hidden="true">↗</span></span></div>':`
  <div class="mobility-select-panel">
   <div class="mobility-select-heading">
    <span class="mobility-select-eyebrow">ESCOLHA SEU CAMINHO</span>
    <h2>Como você prefere ir?</h2>
    <p>Explore os anúncios da sua região.</p>
   </div>
   <nav class="mobility-provider-links mobility-choices" aria-label="Escolher moto ou carro" id="mobility-choices">
    <a class="mobility-provider-card mobility-choice-moto" href="/?servico=moto${mobilityRegionSuffix()}#professionals" aria-label="Encontrar mototaxista — consultar anúncios de moto">
     <span class="mobility-choice-number" aria-hidden="true">01</span>
     <span class="mobility-choice-copy"><strong>Mototáxi</strong><small>Conhecer mototaxistas anunciados</small></span>
     <span class="mobility-choice-cta" aria-hidden="true">↗</span>
    </a>
    <a class="mobility-provider-card mobility-choice-carro" href="/?servico=carro${mobilityRegionSuffix()}#professionals" aria-label="Encontrar motorista — consultar anúncios de carro">
     <span class="mobility-choice-number" aria-hidden="true">02</span>
     <span class="mobility-choice-copy"><strong>Carro</strong><small>Conhecer motoristas anunciados</small></span>
     <span class="mobility-choice-cta" aria-hidden="true">↗</span>
    </a>
   </nav>
   <p class="mobility-select-footnote">Você conhece as opções antes de decidir com quem falar.</p>
  </div>`;
 const clarity=intent?'':`
  <section class="mobility-clarity" aria-label="Vantagens e funcionamento da Mobilidade TAMÃO">
   <h2 class="mobility-clarity-title">Mobilidade sem complicação.</h2>
   <ul>
    <li><span aria-hidden="true">01</span><span><strong>Explore livremente</strong><small>Consulte anúncios sem login.</small></span></li>
    <li><span aria-hidden="true">02</span><span><strong>Combine os detalhes</strong><small>Converse sobre valor e atendimento.</small></span></li>
    <li><span aria-hidden="true">03</span><span><strong>Você tem o controle</strong><small>Compartilhar localização é opcional.</small></span></li>
   </ul>
  </section>`;
 const top=driver?mobilityDriverHeader()+mobilityHandsetPanel():`
  <header class="mobility-hero mobility-v1144 ${intent?'mobility-hero-intent':''} ${s.user?'mobility-hero-account':''}">
   <div class="mobility-hero-top">
    <div class="mobility-hero-copy">
     <span class="mobility-eyebrow"><span class="mobility-eyebrow-mark" aria-hidden="true"></span>TAMÃO / MOBILIDADE LOCAL</span>
     <h1>${intent?'Continue com quem você escolheu.':'Quem te leva, <em>você escolhe.</em>'}</h1>
     <p>${intent?'Sua solicitação começa depois da sua confirmação. Entre para acompanhar o atendimento e decidir quais informações compartilhar.':'Mototaxistas e motoristas anunciados em um só lugar. Conheça os perfis, escolha o profissional e combine diretamente.'}</p>
     <div class="mobility-hero-signature">
      <span class="mobility-signature-line" aria-hidden="true"></span>
      <span>UMA FORMA MAIS SIMPLES DE SE CONECTAR</span>
     </div>
    </div>
    ${discover}
   </div>
  </header>
  ${clarity}`;
 const note=s.notice?'<p class="notice success" role="status">'+esc(s.notice)+'</p>':'';
 const error=s.error?'<p class="notice danger" role="alert">'+esc(s.error)+'</p>':'';
 const stale=s.syncUnavailable?'<p class="notice danger" role="status">Sem atualização do servidor. Estado da corrida, motorista e informações podem estar desatualizados. Confira sua conexão e toque em Atualizar atendimentos.</p>':'';
 if(s.phase==='idle'||s.phase==='loading')return shell('<section class="section mobility-page">'+top+'<p role="status">Preparando sua área segura…</p></section>');
 if(s.phase==='failed')return shell('<section class="section mobility-page">'+top+error+
  '<button onclick="mobilityRetry()">Tentar novamente</button></section>');
 const login=s.user?'':'<form class="mobility-form" onsubmit="return mobilityLogin(event)">'+
  '<label>E-mail<input name="email" type="email" required maxlength="254" autocomplete="email" placeholder="voce@exemplo.com"></label>'+
  '<button class="primary" type="submit"'+(s.busy?' disabled':'')+'>Receber link de acesso</button></form>';
 if(driver&&!s.user)return shell(`<section class="section mobility-page mobility-driver-view">${top}
  <div class="mobility-access-layout">
   <section class="mobility-access-panel"><div><span class="section-kicker">JÁ TENHO ANÚNCIO</span>
    <h2>Entrar para atender</h2>
    <p>Use o e-mail do seu anúncio para conferir os pedidos. Você escolhe quando ficar online e se quer usar o GPS.</p></div>
    ${note}${error}${login}</section>
   ${mobilityDriverJoin()}
  </div></section>`);
 if(!s.user)return shell('<section class="section mobility-page">'+top+
  (intent?mobilityPortraitHtml(s.intentPortraitId===intent.id&&s.intentPortraitMode===intent.mode?s.intentPortraitKey:''):'')+
  mobilityGuestEntry()+
  (!intent?'<div class="mobility-dispatch">'+mobilityRoadPanel()+'</div>':'')+
  '<div class="mobility-access-layout">'+
  '<section class="mobility-access-panel" aria-label="Acesso ao atendimento"><div><span class="section-kicker">'+
  (intent?'CONTINUAR ATENDIMENTO':'JÁ TEM UMA SOLICITAÇÃO?')+'</span><h2>'+
  (intent?'Entre para continuar':'Acompanhe seu atendimento')+'</h2><p>Acesse suas solicitações com um link enviado ao seu e-mail. Você decide quando compartilhar a localização.</p></div>'+
  note+error+login+'</section>'+
  '<aside class="mobility-driver-panel"><span class="section-kicker">PARA QUEM TRABALHA COM MOBILIDADE</span><h2>Seu próximo cliente pode encontrar você aqui.</h2><p>Apresente seu serviço com um anúncio próprio, receba contatos interessados e decida quais atendimentos aceitar.</p>'+
  '<div class="mobility-driver-links"><a href="/?atender=1#mobility">Já anuncio · Área do motorista →</a>'+
  '<a href="/?anunciar=moto'+mobilityRegionSuffix()+'#advertise">Sou mototaxista e quero anunciar →</a>'+
  '<a href="/?anunciar=carro'+mobilityRegionSuffix()+'#advertise">Sou motorista e quero anunciar →</a></div></aside></div>'+
  '<p class="mobility-support"><a href="/#contact">Precisa de ajuda? Fale com o suporte TAMÃO</a></p></section>');
 const hasOngoingRider=s.items.some(x=>x.role==='rider'&&mobilityActiveRequest(x))||
  (s.detail?.role==='rider'&&['requested','accepted','en_route','arrived'].includes(s.detail.status))||
  (Boolean(s.id)&&!s.detail);
 const draft=mobilityDirectDraft(intent);
 const alternative=driver?'':mobilityAlternativePanel(s.detail);
 const picking=Boolean(alternative&&mobilityDesk.alternative?.offer);
 const form=picking||mobilityDesk.pendingCall?'':intent&&hasOngoingRider?
  '<p class="mobility-gps-note" role="status">Você já tem uma solicitação em andamento. Acompanhe o status abaixo ou cancele antes de fazer outro pedido.</p>':
  intent?'<section class="mobility-start"><h2>Solicitar '+(intent.mode==='moto'?'uma moto':'um carro')+'</h2>'+
  '<p>O anúncio é verificado novamente no servidor. Não informe endereço residencial ou dados sensíveis nesta etapa.</p>'+
  (mobilityDirectLocal(intent)?'<div class="mobility-dispatch">'+mobilityRoadPanel()+'</div>':'')+
  '<form class="mobility-form" data-direct-ride oninput="mobilityDirectEdit(this)" onchange="mobilityDirectEdit(this)" onsubmit="return mobilityCreate(event)">'+
  mobilityRouteQuickChoices('origin')+
  '<label>Origem aproximada<input name="origin" minlength="3" maxlength="120" required value="'+esc(draft.origin||'')+'" placeholder="Bairro ou região"></label>'+
  mobilityRouteQuickChoices('destination')+
  '<label>Destino aproximado<input name="destination" minlength="3" maxlength="120" required value="'+esc(draft.destination||'')+'" placeholder="Bairro ou região"></label>'+
  '<button class="primary" type="submit"'+(s.busy?' disabled':'')+'>Enviar solicitação ao anunciante</button></form></section>':'';
 const waiting=mobilityDriverPending(s.items.map(item=>item?.id===s.detail?.id?s.detail:item));
 const pending=driver&&!mobilityDriverStale()&&waiting.find(x=>x.id!==s.id);
 const detailFirst=driver&&s.detail?.role==='driver'&&mobilityActiveRequest(s.detail);
 return shell('<section class="section mobility-page'+(driver?' mobility-driver-view':'')+'">'+top+note+error+stale+
  '<p class="mobility-account">Conta: '+esc(String(s.user.email||'verificada').slice(0,254))+
  (!driver&&mobilityDesk.info?.listings?.length?' <a href="/?atender=1#mobility">Área do motorista</a>':'')+
  ' <button type="button" onclick="'+(driver?'mobilityDriverRefresh()':'mobilityRefresh()')+'">Atualizar atendimentos</button>'+
  ' <button type="button" onclick="mobilityLogout()">Sair e parar localização</button></p>'+
  (pending?`<div class="mobility-incoming" role="status" tabindex="-1"><strong>Há um pedido de ${mobilityService(pending.service)} aguardando resposta.</strong>
   <button type="button" class="primary" onclick="mobilityFocus('${pending.id}')">Conferir pedido</button></div>`:
   driver&&!detailFirst&&mobilityDesk.inboxOpened&&!mobilityDriverStale()?
   '<p class="mobility-sync-note" role="status" tabindex="-1" data-inbox-empty>Nenhuma chamada aguardando resposta. O pedido pode ter expirado ou já ter sido respondido.</p>':'')+
  (detailFirst?mobilityDetailPanel(s.detail):'')+
  alternative+mobilityDispatchPanel(picking||hasOngoingRider||s.items.some(x=>x.role==='driver'&&mobilityActiveRequest(x)),intent)+
  (driver&&!s.pushEnabled&&!mobilityDesk.info?.listings?.length?'':'<section class="mobility-driver-inbox" aria-label="Avisos de solicitações recebidas">'+
  '<strong>'+(mobilityDriverStale()?'Pedidos aguardando atualização':'Pedidos para motoristas: '+waiting.length+' aguardando resposta')+'</strong>'+
  '<p class="tiny muted">Chamadas com aplicativo fechado dependem de inscrição e permissão neste aparelho. Você pode testar sem pedir uma corrida.</p>'+
  (mobilityDesk.info?.push===true&&mobilityDesk.info?.listings?.length?
    '<p role="status">'+(s.pushEnabled?'Avisos de corrida ativos neste aparelho.':'O envio de chamadas está ativo. Autorize os avisos neste aparelho para recebê-los.')+'</p>':'')+
  (mobilityDesk.info?.push===false?'<p role="status">O envio automático de chamadas está desligado. Acompanhe os pedidos nesta tela.</p>':'')+
  (s.pushEnabled?'<button type="button" onclick="mobilityDisableRemoteAlerts()"'+(s.pushBusy?' disabled':'')+'>Desativar avisos remotos</button>':mobilityDesk.info?.listings?.length===0?'':
    '<button type="button" onclick="mobilityEnableRemoteAlerts()"'+(s.pushBusy?' disabled':'')+'>'+
    (mobilityDesk.info?.push===false?'Preparar este aparelho para avisos':'Ativar avisos com o aplicativo fechado')+'</button>')+
  mobilityAlertDiagnostic()+
  (!s.noticeOptIn?'<button type="button" onclick="mobilityEnableAlerts()">Ativar avisos do navegador nesta página</button>':
    '<p role="status">Avisos opcionais ativados nesta sessão.</p>')+'</section>')+
  (intent&&!hasOngoingRider&&!picking&&!mobilityDesk.pendingCall?mobilityPortraitHtml(
    s.intentPortraitId===intent.id&&s.intentPortraitMode===intent.mode?s.intentPortraitKey:''):'')+
  form+(detailFirst?'':mobilityDetailPanel(s.detail))+
  mobilityProgramPanel()+mobilityFeeLedgerPanel()+
  '<p class="tiny muted">Problema ao receber pedido, aceitar atendimento ou acompanhar o mapa? Use “Relatar problema” na solicitação. Não envie coordenadas de GPS ao suporte.</p>'+
  '<section aria-label="Minhas solicitações"><h2>Minhas solicitações e atendimentos</h2>'+
  (s.items.length?'<div class="mobility-list">'+s.items.map(mobilityListCard).join('')+'</div>':
  driver?'<p>Nenhuma solicitação recebida ou enviada até agora.</p>':
  '<p>Nenhuma solicitação. Motoristas recebem aqui os pedidos enviados aos seus anúncios publicados.'+
  ' <a href="/?anunciar=moto'+mobilityRegionSuffix()+'#advertise">Anunciar como mototaxista</a> ou '+
  '<a href="/?anunciar=carro'+mobilityRegionSuffix()+'#advertise">anunciar como motorista</a>.</p>')+
  '</section></section>');
}
// Same owner-funded R$1 campaign used by product checkout. The SERVER alone
// decides eligibility, campaign quota and idempotency; no client-side grant.
async function mobilityClaimWelcomeOnAuth(){
 const s=mobilityRuntime,userId=s.user?.id,epoch=s.sessionEpoch,client=s.client;
 if(!client||!userId||s.welcomeClaimedUser===userId||
    s.welcomeClaimInFlight===userId)return false;
 s.welcomeClaimInFlight=userId;
 try{
  const {data,error}=await client.rpc('claim_welcome_bonus_v1_815');
  if(s.sessionEpoch!==epoch||s.user?.id!==userId)return false;
  if(error)return false;
  // Even a closed/ineligible campaign is final for this signed-in session.
  s.welcomeClaimedUser=userId;
  return data?.granted===true;
 }catch(_){return false}
 finally{if(s.welcomeClaimInFlight===userId)s.welcomeClaimInFlight=''}
}
async function mobilityFeePixRequest(action,planKey=null,verifiedForCopy=false){
 const s=mobilityRuntime,userId=s.user?.id,epoch=s.sessionEpoch;
 if(s.pixBusy||(s.pixCopyBusy&&!verifiedForCopy)||
   (s.pixCheckRequired&&action!=='status')||
   (verifiedForCopy&&action!=='status')||
   !s.client||!userId||!['charge','status','plan'].includes(action)||
   (action==='plan'&&!['essential','popular','professional'].includes(planKey))||
   (!s.program?.billing&&!(action==='status'&&s.pixCheckRequired)))return false;
 const seq=++s.pixSeq;
 s.pixBusy=true;s.pixCheckRequired=true;s.error='';s.notice='';
 // Don't leave a copied provider charge accessible while a new check
 // is in flight. An outage must not silently restore that old code.
 mobilityFeePixClearTimer();s.pixVisibleUntil=0;render();
 const same=()=>s.sessionEpoch===epoch&&s.user?.id===userId&&s.pixSeq===seq;
 // One deadline covers Auth, transport, response body and the owned ledger.
 // Timing out does not cancel a provider charge or authorize its replacement.
 const controller=typeof AbortController==='function'?new AbortController():null;
 let timer=null;
 const deadline=new Promise((_,reject)=>{
  if(typeof setTimeout==='function')timer=setTimeout(()=>{
   controller?.abort();reject(Error('MOBILITY_PAYMENT_READ_TIMEOUT'));
  },15000);
 });
 const bounded=promise=>Promise.race([promise,deadline]);
 try{
  // Never trust a previous tab's bearer token; verify the exact user.
  const {data:{session},error:sessionError}=await bounded(s.client.auth.getSession());
  if(!same())return false;
  if(sessionError||!session?.access_token||session.user?.id!==userId)
    throw Error('Auth session unavailable');
  const base=String(CHAMA_BACKEND.url||'').replace(/\/+$/,'');
  if(!/^https:\/\/[^/]+$/.test(base))throw Error('Invalid backend URL');
  const response=await bounded(fetch(base+'/functions/v1/mobility-fee-pix',{
   method:'POST',headers:{'Authorization':'Bearer '+session.access_token,
    'Content-Type':'application/json','apikey':CHAMA_BACKEND.publishableKey},
   body:JSON.stringify(action==='plan'?{action,planKey}:{action}),
   ...(controller?{signal:controller.signal}:{})
  }));
  const data=await bounded(response.json());
  if(!same())return false;
  if(!response.ok||!data?.ok)throw Error('Provider not verified');
  const item=data.charge;
  if(item!=null&&(!mobilityId.test(String(item.invoiceId||''))||
     !Number.isSafeInteger(Number(item.amountCents))||Number(item.amountCents)<100||
     !['prepared','active','paid','expired','review_required'].includes(item.status)||
     (item.paidByProvider===true)!==(item.status==='paid')))
   throw Error('Unexpected invoice state');
  s.pix=item??null;
  const updated=await bounded(mobilityLoadProgram());
  if(!same())return false;
  if(!updated)throw Error('Finance readback failed');
  s.pixCheckRequired=false;
  // Reveal only after both server response and authenticated ledger have
  // been checked. A paid/review-required invoice never receives a lease.
  mobilityFeePixArm();
  s.notice=item?.status==='paid'?
   (item.invoiceKind==='prepaid_credit'?
    'Mercado Pago confirmou a recarga. Os créditos ficam disponíveis para novas corridas.':
    'Mercado Pago confirmou o recebimento da taxa. Confira seu extrato.'):
   item?.status==='active'?'Pix confirmado pelo servidor e disponível para pagamento.':
   data.status==='below_minimum'?'As taxas precisam atingir R$ 1,00 antes de emitir Pix.':
   item?.status==='review_required'?'O pagamento precisa de revisão financeira.':
   'Cobrança atualizada no servidor.';
  // Only the explicit clipboard recheck consumes a proof. UI actions keep
  // the historic false return contract; no billing action is auto-replayed.
  if(verifiedForCopy)return {ok:true,charge:item};
 }catch(_){
  if(same()){
   mobilityFeePixHide();
   s.pix=null;
   s.error='Não foi possível conferir a cobrança com o Mercado Pago. Use Conferir pagamento para recuperar a cobrança original antes de emitir outra.';
  }
 }finally{
  if(timer!==null&&typeof clearTimeout==='function')clearTimeout(timer);
  if(same()){s.pixBusy=false;render()}
 }
 return false;
}
async function mobilityCopyFeePix(){
 const s=mobilityRuntime,existing=s.pix;
 const code=String(existing?.brCode||''),invoiceId=String(existing?.invoiceId||'');
 const amount=Number(existing?.amountCents),kind=String(existing?.invoiceKind||'fee');
 const userId=s.user?.id,epoch=s.sessionEpoch;
 if(s.pixBusy||s.pixCopyBusy||!s.client||!userId||
    existing?.status!=='active'||s.pixVisibleUntil<=Date.now()||
    !mobilityId.test(invoiceId)||code.length<20||code.length>8192||
    !Number.isSafeInteger(amount)||amount<100||
    !navigator.clipboard?.writeText)return false;
 const same=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
 s.pixCopyBusy=true;render();
 try{
  // This is a READ on the same authenticated driver's latest charge, not
  // another Pix creation. A changed/paid/reviewed charge is never copied.
  const result=await mobilityFeePixRequest('status',null,true);
  if(!same())return false;
  const fresh=result?.charge;
  if(result?.ok!==true||!fresh||s.pix!==fresh||
     fresh.invoiceId!==invoiceId||fresh.status!=='active'||
     fresh.brCode!==code||Number(fresh.amountCents)!==amount||
     String(fresh.invoiceKind||'fee')!==kind||
     s.pixVisibleUntil<=Date.now()){
   mobilityFeePixHide();
   s.error='O Pix anterior mudou ou não pôde ser confirmado. Não pague o código antigo; confira a fatura no extrato.';
   return false;
  }
  await navigator.clipboard.writeText(code);
  if(same())s.notice='Código Pix conferido e copiado. Verifique o recebedor no banco.';
 }catch(_){
  if(same())s.error='Não foi possível copiar o Pix após a conferência. Consulte novamente a fatura.';
 }finally{
  if(same()){s.pixCopyBusy=false;render()}
 }
 return false;
}
async function mobilityLoadProgram(){
 const s=mobilityRuntime,client=s.client,epoch=s.sessionEpoch,userId=s.user?.id,seq=++s.programSeq;
 if(!client||!userId)return false;
 try{
  const {data,error}=await client.rpc('mobility_billing_catalog_v1_826');
  if(s.sessionEpoch!==epoch||s.user?.id!==userId||s.programSeq!==seq)return false;
  if(error||!data||!Array.isArray(data.plans)||
    data.benefits?.version!==2||data.benefits?.normalFeeBps!==900||
    data.benefits?.memberFeeBps!==800||typeof data.benefits.termsText!=='string')
   throw Error('Invalid program policy');
  s.program=data;if(mobilityRoute())render();
  return true;
 }catch(_){
  if(s.sessionEpoch===epoch&&s.user?.id===userId&&s.programSeq===seq){
   s.program=null;if(mobilityRoute())render();
  }
  return false;
 }
}
async function mobilitySetProgram(optIn){
 const s=mobilityRuntime,client=s.client,userId=s.user?.id,epoch=s.sessionEpoch;
 if(!client||!userId||s.programBusy||s.program?.benefits?.eligibleDriver!==true||
    s.program?.benefits?.version!==2)return false;
 if(optIn){
  const checked=document.getElementById?.('mobility-program-accept')?.checked===true;
  if(!checked){s.error='Leia e aceite as condições antes de participar.';render();return false}
 }
 s.programBusy=true;s.error='';s.notice='';render();
 const same=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
 try{
  const {data,error}=await client.rpc('mobility_benefits_participate_v1_826',{
   p_opt_in:optIn,p_terms_version:2});
  if(!same())return false;
  if(error||data?.optedIn!==optIn||data?.termsVersion!==2)
   throw Error('Program change unconfirmed');
  const verified=await mobilityLoadProgram();
  if(!same())return false;
  if(!verified||s.program?.benefits?.optedIn!==optIn)
   throw Error('Program readback mismatch');
  s.notice=optIn?'Adesão confirmada no servidor. Condições válidas para novas corridas.':
   'Saída confirmada. As condições de corridas já aceitas permanecem válidas.';
 }catch(_){if(same())s.error='Não foi possível confirmar a adesão no servidor. Atualize antes de repetir.'}
 if(same()){s.programBusy=false;render()}
 return false;
}
async function mobilityInit(){
 const s=mobilityRuntime;if(s.phase!=='idle')return;
 s.phase='loading';
 try{
  const sdk=await loadSupabaseBrowser();
  s.client=sdk.createClient(CHAMA_BACKEND.url,CHAMA_BACKEND.publishableKey,{
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,
     storageKey:'tamao-discovery-auth'},global:{fetch:chamaFetch}});
  const res=await s.client.auth.getUser();
  s.user=res?.data?.user||null;
  // Signing out in this or another browser tab clears private cached
  // trips and embedded location even if no further polling is possible.
  s.client.auth.onAuthStateChange?.((event,session)=>{
   if(event==='SIGNED_OUT'){mobilityClearSession();return}
   // Switching accounts must never reuse another participant's cached GPS.
   const next=session?.user;
   if((event==='SIGNED_IN'||event==='TOKEN_REFRESHED')&&next?.id&&
      next.id!==s.user?.id){
    mobilityClearSession();
    s.user=next;
    void mobilityLoadProgram();
    if(!mobilityDriverEntry())void mobilityClaimWelcomeOnAuth();
    if(mobilityRoute()){
     void mobilityRefresh();
     void mobilityRestoreRemoteAlerts();
    }
   }
  });
  s.phase='ready';
  if(mobilityReturnPending()){
   const url=new URL(location.href);
   mobilityDesk.inboxFocus=Boolean(mobilityDriverEntry()&&url.searchParams.get('aviso')==='1');
   mobilityDesk.fromNotification=!mobilityDesk.inboxFocus;
   url.searchParams.delete('aviso');
   url.searchParams.delete('mobility');url.hash='mobility';
   history.replaceState(null,'',url.pathname+url.search+url.hash);
  }
  if(mobilityIntent())await mobilityLoadIntentPortrait(mobilityIntent());
  else if(!s.user)await mobilityPublicAvailability();
  if(s.user){
   if(!mobilityDriverEntry())void mobilityClaimWelcomeOnAuth();
   if(mobilityDesk.inboxFocus)await mobilityDriverRefresh('push');
   else await mobilityRefresh();
   void mobilityLoadProgram();
   // The currently authenticated session is rechecked server-side. A
   // different tab signing out cannot retain the old notification consent.
   void mobilityRestoreRemoteAlerts();
  }
 }catch(_){s.phase='failed';s.error='Não foi possível acessar as solicitações. Tente mais tarde.';}
 if(mobilityRoute())render();
}
function mobilityClearSession(){
 const s=mobilityRuntime;
 // Invalidate responses already in flight before erasing another user's data.
 s.sessionEpoch++;s.refreshSeq++;mobilityDesk=mobilityNewDispatch();
 if(s.watch!==null||s.gpsPending)mobilityStopTracking();
 const frame=document.getElementById?.('mobility-map');
 if(frame){frame.removeAttribute?.('src');frame.remove?.()}
 s.user=null;s.items=[];s.detail=null;s.id='';
 s.program=null;s.programBusy=false;s.programSeq++;
 mobilityFeePixClearTimer();s.pix=null;s.pixBusy=false;s.pixCopyBusy=false;s.pixCheckRequired=false;
 s.pixVisibleUntil=0;s.pixSeq++;
 s.welcomeClaimedUser='';s.welcomeClaimInFlight='';
 s.mapConsent=false;s.mapKey='';s.mapFrameAt=0;
 s.noticeOptIn=false;s.pendingDriverIds=null;s.reportId='';s.syncUnavailable=false;
 s.pushEnabled=false;s.pushBusy=false;s.probe=null;s.probeMessage='';
 s.intentPortraitId='';s.intentPortraitMode='';s.intentPortraitKey='';s.intentPortraitLoading=false;s.intentStreetCity=false;
 s.selectedPortraitId='';s.selectedPortraitKey='';s.selectedPortraitCheckedAt=0;
 s.error='';s.notice='';s.busy=false;
 if(mobilityRoute())render();
}
async function mobilityLogout(){
 const s=mobilityRuntime;
 if(!s.client||!s.user||s.busy||mobilityDesk.busy)return false;
 s.busy=true;
 try{
  if(mobilityDesk.info?.shift||mobilityDesk.phase==='error'){
   try{await mobilityDispatchRpc('offline',{});}catch{/* Explicit, bounded shift still expires on the server. */}
  }
  // Server revocation must precede auth sign-out while an access token exists.
  if(s.watch!==null||s.gpsPending)await mobilityStopTracking();
  if(navigator.serviceWorker?.ready){
   try{
    const registration=await Promise.race([
     navigator.serviceWorker.ready,
     new Promise((_,reject)=>setTimeout(()=>reject(Error('PUSH_TIMEOUT')),1800))]);
    const subscription=await registration.pushManager?.getSubscription();
    if(subscription){
     await mobilityPushApi('unsubscribe',{endpoint:subscription.endpoint},
      s.sessionEpoch,s.user.id);
     await subscription.unsubscribe();
    }
   }catch(_){/* An offline push service must not prevent account sign-out. */}
  }
  const r=await s.client.auth.signOut();
  if(r?.error)throw r.error;
  mobilityClearSession();
  return true;
 }catch(_){
  s.busy=false;
  s.error='Não foi possível encerrar a sessão. Tente novamente.';
  render();return false;
 }
}
function mobilityAfterRender(){
 const s=mobilityRuntime;
 if(route()==='contact'&&mobilityId.test(String(s.reportId||''))){
  const kind=document.getElementById?.('public-request-kind');
  const message=document.getElementById?.('public-request-message');
  if(kind&&message){
   kind.value='support';
   message.value='Problema em atendimento TAMÃO. Protocolo: '+s.reportId+'. ';
   s.reportId='';
  }
 }
 if(!mobilityRoute()){
  if(s.watch!==null||s.gpsPending)mobilityStopTracking();
  if(s.poll!==null){clearInterval(s.poll);s.poll=null}
  mobilityDesk=mobilityNewDispatch();
  return;
 }
 if(s.phase==='idle'){mobilityInit();return}
 if(s.phase==='ready'&&s.client&&mobilityIntent()&&
   (s.intentPortraitId!==mobilityIntent().id||
   s.intentPortraitMode!==mobilityIntent().mode)&&!s.intentPortraitLoading){
  mobilityLoadIntentPortrait(mobilityIntent());
 }
 if(s.phase==='ready'&&s.user)mobilityDeskTick();
 if(s.phase==='ready'&&!s.user&&mobilityEntryService()&&!mobilityDesk.publicStatus)void mobilityPublicAvailability();
 if(s.phase==='ready'&&s.user&&s.poll===null){
  s.poll=setInterval(()=>{
   if(!mobilityRoute()||document.visibilityState==='hidden'||globalThis.navigator?.onLine===false)return;
   if(mobilityDriverEntry()){
    if(mobilityDesk.driverChecking)return;
    if(mobilityDesk.driverNeedsSync){void mobilityDriverRefresh('retry');return;}
   }
   mobilityDeskTick();void mobilityRefresh(true);
  },10000);
 }
}
function mobilityRetry(){
 mobilityRuntime.phase='idle';mobilityRuntime.error='';mobilityInit();render();
}
async function mobilityLogin(event){
 event.preventDefault();
 const s=mobilityRuntime,form=event.target,email=String(new FormData(form).get('email')||'').trim();
 if(s.busy||!s.client||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return false;
 s.busy=true;s.error='';
 const intent=mobilityIntent(),url=new URL(location.origin+location.pathname);
 url.searchParams.set('mobility','1');
 const driver=mobilityDriverEntry();
 if(driver)url.searchParams.set('atender',driver);
 if(driver&&mobilityDesk.inboxFocus)url.searchParams.set('aviso','1');
 if(!intent&&mobilityEntryService()){
  url.searchParams.set('pedir',mobilityDesk.rider.mode);
  if(mobilityRegionSuffix()){
   url.searchParams.set('uf',mobilityDesk.region.uf);url.searchParams.set('municipio',mobilityDesk.region.key);
  }
 }
 if(intent){url.searchParams.set('corrida',intent.id);url.searchParams.set('modalidade',intent.mode)}
 try{
  const {error}=await s.client.auth.signInWithOtp({email,options:{emailRedirectTo:url.toString()}});
  if(error)throw error;
  s.notice='Confira seu e-mail e use o link para entrar nesta área.';
 }catch(_){s.error='Não foi possível enviar o acesso. Confira o e-mail e tente novamente.'}
 s.busy=false;render();return false;
}
async function mobilityRefresh(silent=false,alreadyShown=false){
 const s=mobilityRuntime;
 if(!s.client||!s.user)return false;
 const seq=++s.refreshSeq,sessionEpoch=s.sessionEpoch,userId=s.user.id;
 const latest=()=>s.refreshSeq===seq&&s.sessionEpoch===sessionEpoch&&s.user?.id===userId;
 // Never display expired GPS, including when connectivity has been lost.
 if(s.detail?.position&&!mobilityFreshPosition(s.detail)){
  s.detail={...s.detail,position:null};
  mobilityUpdateMap(s.detail);
  if(mobilityRoute())render();
 }
 try{
  const {data,error}=await s.client.rpc('mobility_my_requests');
  if(!latest())return false;
  if(error)throw error;
  if(!Array.isArray(data)||data.length>30)throw Error('Invalid request list');
  const items=data;
  mobilityNotifyNewPending(items,alreadyShown||mobilityDesk.pushPending);
  const before=JSON.stringify(s.items);s.items=items;
  let changed=before!==JSON.stringify(items);
  if(mobilityResumeRequest(items))changed=true;
  if(s.id){
   const selected=s.id;
   const res=await s.client.rpc('mobility_snapshot',{p_request_id:selected});
   if(!latest()||s.id!==selected)return false;
   if(res.error)throw res.error;
   const next=res.data||null;
   if(!next||next.id!==selected||!['rider','driver'].includes(next.role)){
    // A revoked, deleted or unauthorized request must never leave an old
    // passenger location on screen or permanently block a new request.
    if(s.watch!==null||s.gpsPending)mobilityStopTracking();
    s.id='';s.detail=null;s.items=s.items.filter(item=>item?.id!==selected);
    s.mapConsent=false;s.mapKey='';s.mapFrameAt=0;
    s.selectedPortraitId='';s.selectedPortraitKey='';s.selectedPortraitCheckedAt=0;
    mobilityUpdateMap(null);
    changed=true;
   }else{
    const prevStatus=s.detail?.status;
    const prevRole=s.detail?.role;
    const prevFare=JSON.stringify([s.detail?.fare_cents,s.detail?.fare_version,s.detail?.fare_accepted]);
    const prevContact=s.detail?.driver_whatsapp||null;
    const oldPosition=s.detail?.position||null;
    const prevPosition=JSON.stringify(oldPosition);
    if(s.detail?.id===next.id&&prevStatus==='requested'&&next.role==='rider'&&['rejected','expired'].includes(next.status)){
     if(mobilityDesk.message.startsWith('Solicitação localizada.'))mobilityDesk.message='';
     if(s.notice.startsWith('Solicitação '))s.notice='';
    }
    s.detail=next;
    // A driver's public contact can be revoked without a trip-status
    // change. Even a silent poll must redraw to remove the old link.
    changed=changed||prevStatus!==next.status||prevRole!==next.role||
     prevContact!==(next.driver_whatsapp||null)||
     prevFare!==JSON.stringify([next.fare_cents,next.fare_version,next.fare_accepted]);
    if(next.role==='rider'&&(s.selectedPortraitId!==selected||
      Date.now()-s.selectedPortraitCheckedAt>60000)){
     const previousPortrait=s.selectedPortraitKey;
     if(await mobilityLoadSelectedPortrait(selected,next.service,latest))changed=true;
     if(!latest()||s.id!==selected)return false;
     // Revalidation may withdraw a photo without changing the trip state.
     if(previousPortrait!==s.selectedPortraitKey)changed=true;
    }
    if((s.watch!==null||s.gpsPending)&&(next.status!=='en_route'||next.role!=='driver'))mobilityStopTracking();
    if(prevPosition!==JSON.stringify(next.position||null)){
     // Revoked GPS always removes the iframe. An unchanged request updates
     // only its marker, avoiding unnecessary full-page rerenders.
     if(Boolean(oldPosition)!==Boolean(next.position))changed=true;
     else if(!changed)mobilityUpdateMap(next);
    }
   }
  }
  if(s.syncUnavailable){s.syncUnavailable=false;changed=true}
  if((!silent||changed)&&mobilityRoute())render();
  return true;
 }catch(_){
  if(!latest())return false;
  const firstFailure=!s.syncUnavailable;
  s.syncUnavailable=true;mobilityDesk.otherUntil=0;
  if(mobilityDriverEntry())mobilityDesk.driverNeedsSync=true;
  const hadPrivateData=Boolean(s.detail?.position||s.detail?.driver_whatsapp||s.selectedPortraitKey);
  if(hadPrivateData){
   // Participant reads failed. Stale contact, portrait and GPS are erased.
   s.detail={...s.detail,position:null,driver_whatsapp:null};
   s.selectedPortraitKey='';s.selectedPortraitId='';s.selectedPortraitCheckedAt=0;
   mobilityUpdateMap(s.detail);
  }
  if(!silent)s.error='Não foi possível atualizar. Confira a conexão.';
  if((firstFailure||hadPrivateData||!silent)&&mobilityRoute())render();
  return false;
 }
}
function mobilityFocus(id){
 if(mobilityDesk.busy||mobilityDesk.pendingCall?.checking)return false;
 if(!mobilityId.test(String(id||''))||!mobilityRuntime.items.some(x=>x.id===id))return false;
 if(mobilityRuntime.watch!==null||mobilityRuntime.gpsPending)mobilityStopTracking();
 mobilityDesk.alternative=null;
 mobilityRuntime.id=id;mobilityRuntime.detail=null;mobilityRuntime.mapConsent=false;
 mobilityRuntime.selectedPortraitId='';mobilityRuntime.selectedPortraitKey='';
 mobilityRuntime.selectedPortraitCheckedAt=0;
 mobilityRuntime.mapKey='';mobilityRefresh();return true;
}
// The network can lose an ACK after Supabase committed the request. We only
// recover a fresh, exact-match row visible to this authenticated rider through
// the existing participant RLS. A guess or an old similar trip is never proof.
async function mobilityRecoverCreatedRequest(intent,origin,destination,started,epoch,userId){
 const s=mobilityRuntime;
 if(s.sessionEpoch!==epoch||s.user?.id!==userId||!s.client)return '';
 try{
  const {data,error}=await s.client.from('mobility_requests')
   .select('id,rider_id,listing_id,service,origin_area,destination_area,created_at')
   .eq('rider_id',userId)
   .eq('listing_id',intent.id)
   .eq('service',intent.mode)
   .eq('origin_area',origin)
   .eq('destination_area',destination)
   .gte('created_at',new Date(started-10000).toISOString())
   .order('created_at',{ascending:false})
   .limit(2);
  if(s.sessionEpoch!==epoch||s.user?.id!==userId||error||
    !Array.isArray(data)||data.length!==1)return '';
  const row=data[0],when=Date.parse(String(row?.created_at||''));
  if(row?.rider_id!==userId||row?.listing_id!==intent.id||
    row?.service!==intent.mode||row?.origin_area!==origin||
    row?.destination_area!==destination||!mobilityId.test(String(row?.id||''))||
    !Number.isFinite(when)||when<started-10000||when>Date.now()+60000)return '';
  return row.id;
 }catch(_){return ''}
}
const mobilityTransitionOutcome=Object.freeze({
 accept:'accepted',depart:'en_route',arrive:'arrived',
 finish:'completed',reject:'rejected',cancel:'cancelled'
});
async function mobilityRecoverTransition(action,selected,epoch,userId){
 const s=mobilityRuntime;
 if(s.sessionEpoch!==epoch||s.user?.id!==userId||s.id!==selected)return null;
 try{
  const {data,error}=await s.client.rpc('mobility_snapshot',{p_request_id:selected});
  if(s.sessionEpoch!==epoch||s.user?.id!==userId||s.id!==selected||
    error||!data||data.id!==selected||
    !['rider','driver'].includes(data.role)||
    (action!=='cancel'&&data.role!=='driver')||
    data.status!==mobilityTransitionOutcome[action])return null;
  return data;
 }catch(_){return null}
}
// Server ACKs identify a request, but only the current rider's fresh
// participant snapshot proves the created journey really belongs to them.
function mobilityCreatedRequestVerified(intent,origin,destination,id,epoch,userId){
 const s=mobilityRuntime,row=s.detail;
 return s.sessionEpoch===epoch&&s.user?.id===userId&&s.id===id&&
  mobilityId.test(String(id||''))&&row?.id===id&&row.role==='rider'&&
  row.service===intent?.mode&&row.origin===origin&&row.destination===destination&&
  ['requested','accepted','en_route','arrived','completed','cancelled','rejected','expired']
   .includes(String(row.status||''));
}
// Quote/accept actions are verified against a NEW participant snapshot after
// committing; stale account, request or quote revisions can never show success.
async function mobilityFarePropose(event){
 event.preventDefault();
 const s=mobilityRuntime,id=s.id,epoch=s.sessionEpoch,user=s.user?.id;
 if(s.busy||!s.client||s.detail?.id!==id||s.detail?.role!=='driver'||s.detail?.status!=='accepted')return false;
 const raw=String(new FormData(event.target).get('fare')||'');
 if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(raw)){s.error='Informe um valor válido.';render();return false}
 const cents=Math.round(Number(raw)*100);
 if(!Number.isSafeInteger(cents)||cents<100||cents>10000000){s.error='Valor fora do intervalo permitido.';render();return false}
 const same=()=>s.sessionEpoch===epoch&&s.user?.id===user&&s.id===id;
 s.busy=true;s.error='';s.notice='';
 try{
  const {data,error}=await s.client.rpc('mobility_fare_propose_v1_826',{p_request_id:id,p_fare_cents:cents});
  if(!same())return false;
  if(error)throw error;
  const ok=await mobilityRefresh();
  if(!same())return false;
  if(!ok||s.detail?.id!==id||s.detail?.role!=='driver'||
    s.detail?.fare_cents!==cents||data?.fareCents!==cents)
   throw Error('Fare not confirmed');
  s.notice='Valor enviado e confirmado pelo servidor. Aguarde o passageiro.';
 }catch(_){if(same())s.error='Não foi possível conferir o valor no servidor. Atualize a solicitação antes de repetir.'}
 if(same()){s.busy=false;render()}
 return false;
}
async function mobilityFareAccept(){
 const s=mobilityRuntime,id=s.id,epoch=s.sessionEpoch,user=s.user?.id;
 const cents=Number(s.detail?.fare_cents),version=Number(s.detail?.fare_version);
 if(s.busy||!s.client||s.detail?.id!==id||s.detail?.role!=='rider'||
  s.detail?.status!=='accepted'||s.detail?.fare_accepted===true||
  !Number.isSafeInteger(cents)||!Number.isSafeInteger(version)||version<1)return false;
 const same=()=>s.sessionEpoch===epoch&&s.user?.id===user&&s.id===id;
 s.busy=true;s.error='';s.notice='';
 try{
  const {data,error}=await s.client.rpc('mobility_fare_accept_v1_826',{p_request_id:id,p_version:version});
  if(!same())return false;
  if(error)throw error;
  const ok=await mobilityRefresh();
  if(!same())return false;
  if(!ok||s.detail?.id!==id||s.detail?.role!=='rider'||
    s.detail?.fare_cents!==cents||s.detail?.fare_version!==version||
    s.detail?.fare_accepted!==true||data?.accepted!==true)
   throw Error('Price acceptance not confirmed');
  s.notice='Valor da corrida confirmado no servidor.';
 }catch(_){if(same())s.error='Não foi possível confirmar o valor. Atualize para verificar se ele foi alterado.'}
 if(same()){s.busy=false;render()}
 return false;
}
async function mobilityCreate(event){
 event.preventDefault();
 const s=mobilityRuntime,intent=mobilityIntent(),form=new FormData(event.target);
 const origin=String(form.get('origin')||'').trim(),destination=String(form.get('destination')||'').trim();
 if(!intent||!s.user||s.busy||mobilityDesk.busy||mobilityDesk.pendingCall||mobilityDesk.alternative?.offer)return false;
 if(origin.length<3||origin.length>120||destination.length<3||destination.length>120||origin.toLowerCase()===destination.toLowerCase()){
  s.error='Informe duas referências diferentes para o embarque e o destino.';render();return false;
 }
 const epoch=s.sessionEpoch,userId=s.user.id,started=Date.now();
 const same=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
 let returnedId='';
 s.busy=true;s.error='';s.notice='';
 try{
  const r=await s.client.rpc('mobility_create_request',{
   p_listing_id:intent.id,p_service:intent.mode,p_origin_area:origin,p_destination_area:destination
  });
  if(!same())return false;
  if(r.error||!mobilityId.test(String(r.data||'')))throw r.error||Error('invalid id');
  returnedId=r.data;s.id=returnedId;
  const fresh=await mobilityRefresh().catch(()=>false);
  if(!same())return false;
  if(!fresh||!mobilityCreatedRequestVerified(intent,origin,destination,returnedId,epoch,userId))
   throw Error('Server request was not verified in an authenticated read');
  s.error='';
  s.notice='Solicitação confirmada no servidor. Aguarde o aceite do anunciante.';
 }catch(_){
  if(!same())return false;
  // A timeout could occur after COMMIT. Recover via a read-only, exact
  // listing/rider/route/time match; NEVER replay create_request automatically.
  const candidate=returnedId||await mobilityRecoverCreatedRequest(
   intent,origin,destination,started,epoch,userId);
  if(!same())return false;
  if(candidate){
   s.id=candidate;
   const fresh=await mobilityRefresh().catch(()=>false);
   if(!same())return false;
   if(fresh&&mobilityCreatedRequestVerified(intent,origin,destination,candidate,epoch,userId)){
    s.error='';
    s.notice='Solicitação localizada e confirmada no servidor. Acompanhe o atendimento.';
   }else{
    s.notice='';
    s.error='O servidor pode ter registrado a solicitação, mas não foi possível conferir o atendimento. Atualize antes de tentar novamente.';
   }
  }else{
   s.notice='';
   s.error='Não foi possível confirmar o envio. Atualize os atendimentos antes de tentar novamente: a solicitação pode já ter sido registrada.';
  }
 }
 if(!same())return false;
 if(s.id&&s.detail?.id===s.id){mobilityDesk.direct=null;mobilityDesk.road=null;}
 s.busy=false;render();return false;
}
async function mobilityTransition(action){
 const s=mobilityRuntime;
 if(!s.client||!s.user||s.busy||!mobilityId.test(s.id)||!
  ['accept','depart','arrive','finish','reject','cancel'].includes(action))return false;
 const epoch=s.sessionEpoch,userId=s.user.id,selected=s.id;
 const same=()=>s.sessionEpoch===epoch&&s.user?.id===userId&&s.id===selected;
 s.busy=true;s.error='';s.notice='';render();
 try{
  if(s.watch!==null||s.gpsPending)await mobilityStopTracking();
  if(!same())return false;
  const r=await s.client.rpc('mobility_transition',{p_request_id:selected,p_action:action});
  if(!same())return false;
  if(r.error)throw r.error;
  // A successful HTTP status is not a completed ride transition. Read back
  // the EXACT state from the authenticated rider/driver participant RPC.
  const confirmed=await mobilityRecoverTransition(action,selected,epoch,userId);
  if(!same())return false;
  if(!confirmed)throw Error('Unable to verify the updated status');
  s.detail=confirmed;s.error='';
  s.notice='Situação confirmada no servidor: '+mobilityStatus(confirmed)+'.';
  if(confirmed.status!=='en_route')mobilityUpdateMap(null);
  await mobilityRefresh().catch(()=>false);
  if(action==='finish'&&same())void mobilityLoadProgram();
 }catch(_){
  if(!same())return false;
  const confirmed=await mobilityRecoverTransition(action,selected,epoch,userId);
  if(!same())return false;
  if(confirmed){
   s.detail=confirmed;s.error='';
   s.notice='Situação confirmada no servidor: '+mobilityStatus(confirmed)+'.';
   if(confirmed.status!=='en_route')mobilityUpdateMap(null);
   await mobilityRefresh().catch(()=>false);
   if(action==='finish'&&same())void mobilityLoadProgram();
  }else{
   s.notice='';
   s.error='Não foi possível confirmar a alteração. Atualize os atendimentos antes de repetir: a ação pode já ter sido registrada.';
  }
 }
 if(!same())return false;
 s.busy=false;render();return false;
}
function mobilityOpenMap(){
 const s=mobilityRuntime;
 if(s.detail?.role!=='rider'||!mobilityFreshPosition(s.detail))return false;
 s.mapConsent=true;s.mapKey='';s.mapFrameAt=0;render();return true;
}
function mobilityUpdateMap(row){
 const eta=document.getElementById?.('mobility-arrival-text');
 if(eta)eta.textContent=mobilityArrivalText(row);
 const credit=document.getElementById?.('mobility-arrival-credit');
 if(credit)credit.innerHTML=mobilityArrivalLocal(row)?mobilityRoadCredit():'';
 const el=document.getElementById?.('mobility-position-text');
 const position=mobilityFreshPosition(row);
 if(!position){
  if(el)el.textContent='Localização temporariamente indisponível.';
  // Defense in depth: never retain an iframe pointing to a revoked position.
  const frame=document.getElementById?.('mobility-map');
  if(frame){frame.removeAttribute?.('src');frame.remove?.()}
  mobilityRuntime.mapKey='';mobilityRuntime.mapFrameAt=0;
  return;
 }
 if(el)el.textContent='Última atualização: '+mobilityFormatDate(position.updated_at)+
  '. Precisão aproximada: '+Math.round(Number(position.accuracy_m)||0)+' m.';
 if(!mobilityRuntime.mapConsent)return;
 const frame=document.getElementById?.('mobility-map'),url=mobilityMapUrl(position);
 if(frame&&url&&url!==mobilityRuntime.mapKey&&Date.now()-mobilityRuntime.mapFrameAt>30000){
  frame.src=url;mobilityRuntime.mapKey=url;mobilityRuntime.mapFrameAt=Date.now();
 }
}
async function mobilityStartTracking(){
 const s=mobilityRuntime,d=s.detail;
 if(s.watch!==null||s.gpsPending||!s.client||!s.user||d?.role!=='driver'||
  d.status!=='en_route'||!mobilityId.test(String(d.id||'')))return false;
 if(document.visibilityState==='hidden'||!globalThis.isSecureContext||!navigator.geolocation){
  s.error='GPS indisponível. Use o site por HTTPS com a tela visível.';render();return false;
 }
 const id=d.id,client=s.client,epoch=++s.gpsEpoch;
 s.gpsRequestId=id;s.gpsPending=true;s.lastPublish=0;s.error='';
 s.notice='Preparando compartilhamento voluntário da localização.';
 render();
 try{
  // The server allows publishing only after this explicit action. A packet
  // arriving after STOP cannot turn tracking on again.
  const start=await client.rpc('mobility_start_position',{p_request_id:id});
  if(start?.error||start?.data!==true)throw Error('GPS_START_DENIED');
  if(s.gpsEpoch!==epoch||s.gpsRequestId!==id||s.id!==id||
     document.visibilityState==='hidden'||!mobilityRoute()||
     s.detail?.role!=='driver'||s.detail?.status!=='en_route'){
   await client.rpc('mobility_stop_position',{p_request_id:id}).catch(()=>{});
   return false;
  }
  s.watch=navigator.geolocation.watchPosition(async position=>{
   if(s.gpsEpoch!==epoch||s.gpsRequestId!==id||s.watch===null||
      document.visibilityState==='hidden'||s.id!==id)return;
   if(Date.now()-s.lastPublish<8000)return;
   const {latitude,longitude,accuracy}=position.coords||{};
   if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||!Number.isFinite(accuracy)||
      accuracy<0||accuracy>1000)return;
   s.lastPublish=Date.now();
   const out=await client.rpc('mobility_publish_position',{
    p_request_id:id,p_latitude:latitude,p_longitude:longitude,p_accuracy_m:accuracy
   }).catch(()=>({error:true}));
   if(out?.error&&s.gpsEpoch===epoch){
    s.error='Falha ao compartilhar. GPS interrompido.';
    await mobilityStopTracking();render();
   }
  },()=>{
   if(s.gpsEpoch!==epoch)return;
   s.error='Localização negada ou indisponível. Ative o GPS se desejar compartilhar.';
   mobilityStopTracking();render();
  },{enableHighAccuracy:true,maximumAge:0,timeout:15000});
  s.notice='GPS autorizado nesta solicitação. Para interromper, toque em Parar compartilhamento.';
  return true;
 }catch(_){
  if(s.gpsEpoch===epoch){
   s.error='Não foi possível iniciar o GPS. Revise a conexão e tente novamente.';
   await mobilityStopTracking();
  }
  return false;
 }finally{
  if(s.gpsEpoch===epoch){s.gpsPending=false;render()}
 }
}
async function mobilityStopTracking(){
 const s=mobilityRuntime,id=s.gpsRequestId||s.id,client=s.client;
 s.gpsEpoch++;
 s.gpsPending=false;s.gpsRequestId='';
 if(s.watch!==null){
  try{navigator.geolocation.clearWatch(s.watch)}catch(_){}
  s.watch=null;
 }
 if(client&&mobilityId.test(String(id||''))&&s.user){
  try{await client.rpc('mobility_stop_position',{p_request_id:id})}catch(_){}
 }
 return true;
}
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState!=='hidden'){
  if(mobilityHandset.open&&mobilityDriverEntry()&&mobilityRoute())void mobilityHandsetCheck('status');
  if(mobilityRoute()&&!mobilityRuntime.user&&mobilityDesk.region.coverage&&!mobilityCoverageFresh(mobilityDesk.region))
   void mobilityCoverageReload();
  if(mobilityRoute()&&mobilityRuntime.user){
   if(mobilityDriverEntry())void mobilityDriverRefresh('resume');
   else{mobilityDeskTick();mobilityRefresh(true).catch(()=>{});}
   if(mobilityRuntime.pushEnabled&&['waiting','sending','accepted'].includes(mobilityRuntime.probe?.state))
    void mobilityRemoteProbe('status');
  }
  return;
 }
 if(mobilityRoute()&&mobilityRuntime.user&&mobilityDriverEntry())mobilityPauseDriver();
 mobilityFeePixHide();
 if(mobilityRuntime.watch!==null||mobilityRuntime.gpsPending)mobilityStopTracking();
 const arrival=document.getElementById?.('mobility-arrival-text');
 if(arrival)arrival.textContent='';
 // No retained coordinates in the third-party map on backgrounding.
 const frame=document.getElementById?.('mobility-map');
 if(frame){frame.removeAttribute?.('src');frame.remove?.()}
 mobilityRuntime.mapKey='';mobilityRuntime.mapFrameAt=0;
 if(mobilityRuntime.detail?.position){
  mobilityRuntime.detail={...mobilityRuntime.detail,position:null};
 }
});
globalThis.addEventListener?.('online',()=>{
 if(!mobilityRoute()||!mobilityRuntime.user||document.visibilityState==='hidden')return;
 if(mobilityDriverEntry())void mobilityDriverRefresh('resume');
 else mobilityRefresh(true).catch(()=>{});
});
globalThis.addEventListener?.('pageshow',event=>{
 if(event.persisted&&mobilityDriverEntry()&&mobilityRoute()&&mobilityRuntime.user)void mobilityDriverRefresh('resume');
});
globalThis.addEventListener?.('offline',()=>{
 const s=mobilityRuntime;
 if(mobilityDriverEntry())mobilityPauseDriver();
 else s.refreshSeq++;
 if(s.watch!==null||s.gpsPending)mobilityStopTracking();
 const hadPrivateData=Boolean(s.detail?.position||s.detail?.driver_whatsapp||s.selectedPortraitKey);
 if(hadPrivateData){
  // The offline event may arrive well before the next periodic RPC. Never
  // leave a cached driver contact, portrait or map visible as if current.
  s.detail={...s.detail,position:null,driver_whatsapp:null};
  s.selectedPortraitKey='';s.selectedPortraitId='';s.selectedPortraitCheckedAt=0;
  mobilityUpdateMap(s.detail);
 }
 const firstFailure=Boolean(s.user)&&!s.syncUnavailable;
 if(s.user){s.syncUnavailable=true;mobilityDesk.otherUntil=0;}
 if((firstFailure||hadPrivateData)&&mobilityRoute())render();
});

// Mobility shifts and previews belong to one session. No GPS in URLs, messages or browser storage.
function mobilityEntryService(){
 try{
  const params=new URLSearchParams(location.search);
  const key=params.get('pedir')||params.get('modalidade');
  return !params.has('corrida')&&['moto','carro'].includes(key)?key:'';
 }catch{return '';}
}
function mobilityDispatchMode(){return mobilityEntryService()||'moto'}
// A municipality is a search filter, not a promise of supply. Keep the
// official IBGE list in memory for the selected UF only, without GPS or CEP.
const mobilityStatesBR='AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
function mobilityCitySlug(name){
 return String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().replace(/[^a-z0-9 -]/g,'').trim().replace(/\s+/g,'-').slice(0,110);
}
function mobilityInitialRegion(){
 const empty={uf:'',key:'',rows:[],phase:'idle'};
 try{
  const params=new URLSearchParams(location.search);
  const uf=params.get('uf'),key=params.get('municipio');
  if(mobilityStatesBR.includes(uf)&&/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key||''))return {...empty,uf,key};
  if(mobilityEntryService()&&(params.has('uf')||params.has('municipio')))
   return {...empty,uf:mobilityStatesBR.includes(uf)?uf:''};
  const h=globalThis.homeMarketRegion?.();
  if(['chosen','confirmed'].includes(h?.origin)&&mobilityStatesBR.includes(h.state)&&h.city)
   return {...empty,uf:h.state,key:mobilityCitySlug(h.city)};
 }catch{/* No trusted locality. Ask rather than infer one from a single listing. */}
 return empty;
}
function mobilityRegionSuffix(){
 const d=mobilityDesk,c=d.rider.city;
 const chosen=d.region.rows.find(row=>row[2]===d.region.key);
 return chosen&&c===d.region.uf+'/'+d.region.key?'&uf='+d.region.uf+'&municipio='+d.region.key+'&cidade='+encodeURIComponent(chosen[1]):'';
}
function mobilityRegionFields(){
 const d=mobilityDesk,g=d.region;
 const pending=g.phase==='loading',failed=g.phase==='error';
 return `<div class="mobility-region" data-br-region>
   <label>UF<select name="uf" required onchange="mobilityPickRegion(this)">
    <option value="">UF</option>${mobilityStatesBR.map(uf=>'<option '+(uf===g.uf?'selected':'')+'>'+uf+'</option>').join('')}
   </select></label>
   <label>Município<select name="city" required onchange="mobilityPickRegion(this)" ${g.phase!=='ready'?'disabled':''}>
    <option value="">${pending?'Carregando…':g.uf?'Escolha a cidade':'Escolha a UF'}</option>
    ${mobilityCityOptions(g)}
   </select></label>
   ${failed?`<p role="alert">Não foi possível carregar os municípios.</p><button type="button" class="secondary" onclick="${mobilityRuntime.user?'mobilityPickRegion(this)':'mobilityCoverageReload(this)'}">Tentar de novo</button>`:''}
  </div>`;
}
// The city chooser is also used by the signed-in dispatch form. Only a
// guest visiting a passenger entry needs the public advertising snapshot.
function mobilityCoverageFresh(g){
 const age=Date.now()-g.coverage?.at;
 return g.coverage?.uf===g.uf&&age>=0&&age<120000;
}
function mobilityCoverageMap(data,uf,rows){
 if(data?.uf!==uf||!data.ads||typeof data.ads!=='object'||Array.isArray(data.ads))throw Error('COVERAGE');
 const valid=new Set(rows.map(row=>row[2])),ads=new Map();
 for(const [key,modes] of Object.entries(data.ads)){
  if(!valid.has(key)||typeof modes?.moto!=='boolean'||typeof modes?.carro!=='boolean'||
     !modes.moto&&!modes.carro||Object.keys(modes).length!==2)throw Error('COVERAGE');
  ads.set(key,{moto:modes.moto,carro:modes.carro});
 }
 return {uf,ads,at:Date.now()};
}
function mobilityCityOptions(g){
 const ads=!mobilityRuntime.user&&mobilityCoverageFresh(g)?g.coverage.ads:null;
 const published=[],others=[];
 for(const [,name,key] of g.rows){
  const ad=ads?.get(key);
  const label=ad?' · '+(ad.moto&&ad.carro?'Moto e carro':ad.moto?'Moto':'Carro'):'';
  const option='<option value="'+g.uf+'/'+key+'"'+(key===g.key?' selected':'')+'>'+esc(name+label)+'</option>';
  (ad?published:others).push(option);
 }
 if(!published.length)return others.join('');
 return '<optgroup label="Com anúncios em '+g.uf+'">'+published.join('')+'</optgroup>'+
  (others.length?'<optgroup label="Demais municípios">'+others.join('')+'</optgroup>':'');
}
async function mobilityFetchRegion(d){
 const g=d.region,s=mobilityRuntime,client=s.client;
 const guest=!s.user&&!!mobilityEntryService();
 if(!g.uf||g.phase==='error'||(g.phase==='ready'&&(!guest||!g.coverage||mobilityCoverageFresh(g))))return;
 if(g.loading)return g.loading;
 const current=()=>d===mobilityDesk&&g===d.region&&client===s.client;
 g.phase='loading';g.coverage=null;
 g.loading=(async()=>{
  try{
   let packet=null;
   if(guest){
    const response=await client.rpc('mobility_public_coverage_v1',{p_uf:g.uf});
    if(!current()||s.user)return;
    // A client ahead of the PostgREST schema cache can still look up
    // the selected mode. Transport errors must never become empty supply.
    if(!response.error){
     if(!response.data)throw Error('COVERAGE');
     packet=response.data;
    }else if(!['PGRST202','42883'].includes(response.error.code))throw response.error;
   }
   const {data,error}=packet?{data:packet.rows}:await client.rpc('mobility_brazil_v1',{p_uf:g.uf});
   if(!current())return;
   if(error||!Array.isArray(data)||!data.length||data.length>1000||
     !data.every(row=>Array.isArray(row)&&row.length===3&&/^\d{7}$/.test(row[0])&&
      typeof row[1]==='string'&&/^[a-z0-9]+(-[a-z0-9]+)*$/.test(row[2])&&mobilityCitySlug(row[1])===row[2])||
      new Set(data.map(x=>x[2])).size!==data.length)throw Error('CITY');
   if(packet)g.coverage=mobilityCoverageMap(packet,g.uf,data);
   g.rows=data;g.phase='ready';
   if(!data.some(x=>x[2]===g.key))g.key='';
   d.rider.city=g.key?g.uf+'/'+g.key:'';
  }catch{if(current())g.phase='error';}
  finally{g.loading=null;}
 })();
 return g.loading;
}
// Updating an anonymous city lookup must not erase a partially typed email.
// Keep it only across this synchronous paint, never in a URL or storage.
function mobilityRegionPaint(){
 const target='.mobility-access-panel input[name="email"]';
 const input=!mobilityRuntime.user&&document.querySelector?.(target);
 const value=input?.value,active=input&&input===document.activeElement;
 render();
 if(!value||mobilityRuntime.user)return;
 const next=document.querySelector?.(target);
 if(next&&!next.value){
  next.value=value;
  if(active)next.focus?.({preventScroll:true});
 }
}
// A reload after selecting a municipality must not reopen an earlier one.
// Only the explicit vehicle and regional keys are set by the picker.
function mobilityGuestRoute(){
 if(mobilityRuntime.user||!mobilityEntryService())return;
 const {region:g,rider:{mode}}=mobilityDesk;
 try{
  const url=new URL(location.href);
  url.searchParams.set(url.searchParams.has('pedir')?'pedir':'modalidade',mode);
  if(url.searchParams.has('modalidade'))url.searchParams.set('modalidade',mode);
  url.searchParams.set('uf',g.uf);
  if(g.key)url.searchParams.set('municipio',g.key);
  else url.searchParams.delete('municipio');
  url.searchParams.delete('cidade');
  history.replaceState(history.state,'',url.pathname+url.search+url.hash);
 }catch{/* The per-tab choice also drives the email return link. */}
}
async function mobilityPickRegion(field){
 const d=mobilityDesk,s=mobilityRuntime,g=d.region;
 if(!mobilityRoute()||d.busy||s.busy||d.pendingCall||d.alternative?.offer||field.isConnected===false)return;
 if(field.name==='city'){
  const found=g.rows.find(row=>g.uf+'/'+row[2]===field.value);
  d.region={...g,key:found?.[2]||''};
 }else{
  const uf=field.name==='uf'?field.value:g.uf;
  d.region={uf:mobilityStatesBR.includes(uf)?uf:'',key:'',rows:[],phase:'idle'};
 }
 const region=d.region;
 // Never carry a previous city's address, coordinates or quote into the next one.
 d.rider={mode:d.rider.mode,city:region.key?region.uf+'/'+region.key:''};
 d.offer=null;d.road=null;d.plan=null;d.pickup=null;d.guestTrip=null;d.message='';d.read++;
 if(d.info){d.info.available=[];d.info.cities=[];}
 if(s.user)d.phase='loading';
 else{d.publicStatus='loading';mobilityGuestRoute();}
 const loading=mobilityFetchRegion(d);
 mobilityRegionPaint();await loading;
 if(d!==mobilityDesk||region!==d.region||!mobilityRoute())return;
 if(s.user)await mobilityLoadDispatch();
 else{d.publicStatus='';await mobilityPublicAvailability();}
}
async function mobilityPublicAvailability(){
 const s=mobilityRuntime,d=mobilityDesk,mode=d.rider.mode,g=d.region;
 if(!mobilityEntryService()||s.user||!s.client||d.publicStatus)return;
 const current=()=>d===mobilityDesk&&g===d.region&&!s.user&&mobilityRoute()&&!!mobilityEntryService()&&mode===d.rider.mode;
 d.publicStatus='loading';
 await mobilityFetchRegion(d);
 if(!current())return;
 if(g.phase==='error'){d.publicStatus='error';mobilityRegionPaint();return;}
 if(!d.rider.city){d.publicStatus='choose';mobilityRegionPaint();return;}
 try{
  if(mobilityCoverageFresh(g)){
   d.publicStatus=g.coverage.ads.get(g.key)?.[mode]?'published':'empty';
  }else{
   const {data,error}=await s.client.rpc('mobility_listed_v1',{p_uf:g.uf,p_city:g.key,p_mode:mode});
   if(!current())return;
   if(error||typeof data!=='boolean')throw Error('availability');
   d.publicStatus=data?'published':'empty';
  }
 }catch{if(current())d.publicStatus='error';}
 if(current())mobilityRegionPaint();
}
async function mobilityCoverageReload(button){
 const d=mobilityDesk,s=mobilityRuntime,g=d.region;
 if(!mobilityRoute()||!mobilityEntryService()||s.busy||s.user||!s.client||!g.uf||g.loading||
    d.publicStatus==='loading'||button?.isConnected===false)return;
 // Retain the chosen city and draft on a retry. An old response cannot
 // override a new choice of UF, municipality, vehicle or signed-in user.
 d.region={...g,phase:'idle',coverage:null};
 d.publicStatus='';
 const loading=mobilityPublicAvailability();
 mobilityRegionPaint();await loading;
}
async function mobilityGuestSwitch(mode,button){
 const s=mobilityRuntime,d=mobilityDesk,g=d.region;
 if(!mobilityRoute()||!mobilityEntryService()||s.user||s.busy||d.busy||!s.client||!d.rider.city||
    !['moto','carro'].includes(mode)||g.phase!=='ready'||d.publicStatus==='loading'||button?.isConnected===false)return;
 if(d.rider.mode===mode)return;
 d.rider.mode=mode;d.publicStatus='';
 if(d.guestTrip)d.guestTrip.distance='';
 mobilityRoadRecalculate();
 mobilityGuestRoute();
 await mobilityPublicAvailability();
 if(d===mobilityDesk&&g===d.region&&!s.user&&mobilityRoute()&&d.rider.mode===mode)
  document.querySelector?.(d.road?.open?'[data-road] [aria-pressed="true"]':'[data-guest-mode][aria-pressed="true"]')?.focus?.({preventScroll:true});
}
// The national planner uses the selected IBGE row. Neither the showcase
// city, GPS, free-form URL parameters nor a driver's location fill the map.
function mobilityTripArea(){
 const {region:g,rider:r}=mobilityDesk;
 if(mobilityIntent()||r.city===mobilityRoadCity||g?.phase!=='ready'||!g.key||
    !mobilityStatesBR.includes(g.uf)||r.city!==g.uf+'/'+g.key)return '';
 const row=g.rows.find(x=>x[2]===g.key);
 return row?row[1]+' - '+g.uf:'';
}
// Accept just a distance or a short distance/time pair. Never read the
// clipboard, interpret links, or treat minutes/another route as kilometres.
function mobilityTripReading(value){
 const text=String(value??'').trim().toLowerCase().replace(/\s+/g,' ');
 if(!text||text.length>48)return null;
 const pair=text.match(/^([^()]+?) *(?:\(([^()]+)\)|[·–-] *(.+))$/);
 let distance=text,time='';
 if(pair){
  const first=pair[1].trim(),second=(pair[2]||pair[3]).trim();
  [time,distance]=/(?:min|h)$/.test(first)?[first,second]:[second,first];
  if(!/^(?:\d{1,2} *h(?: *[0-5]?\d *min)?|\d{1,3} *min)$/.test(time))return null;
 }
 const part=distance.trim().match(/^(\d{1,3}(?:[.,]\d{1,2})?) *(km)?$|^(\d{1,6}) *m$/);
 if(!part||time&&!part[2]&&!part[3])return null;
 const km=part[3]?Number(part[3])/1000:Number(part[1].replace(',','.'));
 if(km<0.01||km>300)return null;
 if(!time)return {km,line:false};
 const minutes=Number(time.match(/(\d+) *h/)?.[1]||0)*60+Number(time.match(/(\d+) *min/)?.[1]||0);
 return minutes>0&&minutes<=1440?{km,line:false,minutes}:null;
}
function mobilityTripSummary(value,offer){
 if(!String(value||'').trim())return '';
 const trip=mobilityTripReading(value);
 if(!trip)return 'Confira a distância. Use de 10 m a 300 km, por exemplo 4,2 km ou 12 min (4,2 km).';
 const speed=Number.isInteger(offer?.speed)&&offer.speed>=5&&offer.speed<=100?offer.speed:25;
 return trip.km.toLocaleString('pt-BR',{maximumFractionDigits:3})+' km · '+
  (trip.minutes?trip.minutes+' min informados':'cerca de '+Math.max(1,Math.round(trip.km*60/speed))+' min a '+speed+' km/h, sem trânsito ao vivo');
}
function mobilityTripURL(origin,destination){
 const area=mobilityTripArea(),mode=mobilityDesk.rider.mode;
 const refs=[origin,destination].map(v=>String(v||'').trim().replace(/\s+/g,' '));
 if(!area||!['moto','carro'].includes(mode)||refs[0].toLowerCase()===refs[1].toLowerCase()||
   refs.some(v=>v.length<3||v.length>120||!/\p{L}/u.test(v)||/@|:\/\/|www\.|\d+[.,]\d+\s*[,; ]\s*-?\d+[.,]\d+/i.test(v)||
    v.replace(/\D/g,'').length>=8))return '';
 const suffix=', '+area+', Brasil';
 const params=new URLSearchParams({api:'1',origin:refs[0]+suffix,destination:refs[1]+suffix,
  travelmode:mode==='moto'?'two-wheeler':'driving'});
 const url='https://www.google.com/maps/dir/?'+params;
 return url.length<=2048?url:'';
}
function mobilityTripOpen(button){
 const box=button.closest('[data-br-trip]'),d=mobilityDesk;
 if(!box?.isConnected||!mobilityRoute()||d.busy||mobilityRuntime.busy||d.pendingCall||
    box.dataset.brTrip!==d.rider.city||document.visibilityState==='hidden')return;
 const hint=box.querySelector('[data-trip-note]');
 const href=mobilityTripURL(box.querySelector('[name=origin]').value,box.querySelector('[name=destination]').value);
 if(!href){hint.textContent='Informe duas referências públicas diferentes, de 3 a 120 caracteres. Evite contatos, links e coordenadas.';return;}
 // Do not publish a link in the DOM for crawlers, analytics or prefetch.
 const link=document.createElement('a');
 link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
 link.href=href;link.click();
 hint.textContent='Confira a cidade e o veículo no mapa. Ao voltar, informe a distância abaixo.';
}
function mobilityTripEdit(box,field,trip){
 if(!box||!field)return;
 if(['origin','destination','mode'].includes(field.name)&&trip.distance){
  trip.distance='';box.querySelector('[name=distance]').value='';
 }
 box.querySelector('[data-trip-note]').textContent='';
 box.querySelector('[data-trip-summary]').textContent=mobilityTripSummary(trip.distance);
 box.querySelector('[data-trip-mode]').textContent=mobilityDesk.rider.mode==='moto'?'moto':'carro';
}
function mobilityGuestTripEdit(box,field){
 const d=mobilityDesk;
 if(mobilityRuntime.user||!box.isConnected||!mobilityTripArea()||box.dataset.brTrip!==d.rider.city||
    !['origin','destination','distance'].includes(field.name))return;
 const trip=d.guestTrip??={};
 trip[field.name]=field.value;
 mobilityTripEdit(box,field,trip);
}
function mobilityReferenceFields(r,required){
 return `<div class="mobility-dispatch-pair">
   <label>De onde você sai?<input name="origin" ${required?'required':''} autocomplete="off" minlength="3" maxlength="120" value="${esc(r.origin||'')}" placeholder="Bairro ou referência"></label>
   <label>Para onde vai?<input name="destination" ${required?'required':''} autocomplete="off" minlength="3" maxlength="120" value="${esc(r.destination||'')}" placeholder="Bairro ou referência"></label>
  </div>`;
}
function mobilityTripPanel(guest=false){
 const d=mobilityDesk,area=mobilityTripArea();
 if(!area)return '';
 const r=guest?d.guestTrip||{}:d.rider;
 const body=`<div class="mobility-trip-body" data-br-trip="${esc(d.rider.city)}" ${guest?'oninput="mobilityGuestTripEdit(this,event.target)"':''}>
   <small>Use referências públicas em ${esc(area)}. Combine o ponto exato após o aceite.</small>
   ${mobilityReferenceFields(r,!guest)}
   <div class="mobility-trip-map">
    <small>Só ao abrir o Google Maps, você envia as duas referências, a cidade e a modalidade ao Google. O GPS da busca fica de fora.</small>
    <button type="button" class="secondary" data-trip-open onclick="mobilityTripOpen(this)">Ver trajeto de <span data-trip-mode>${d.rider.mode==='moto'?'moto':'carro'}</span> no Google Maps ↗</button>
    <small data-trip-note role="status"></small>
   </div>
   <label>Distância do trajeto (opcional)<input name="distance" autocomplete="off" maxlength="48" inputmode="decimal" value="${esc(r.distance||'')}" placeholder="Ex. 4,2 km"></label>
   <small>O mapa não preenche este campo. Digite os km ou cole um resumo como 12 min (4,2 km).</small>
   <strong role="status" data-trip-summary>${esc(mobilityTripSummary(r.distance,guest?null:d.offer))}</strong>
   <small>${guest?'O rascunho fica nesta tela e é apagado ao entrar.':'Com alguém online, consulte o preço de referência antes de pedir.'}</small>
  </div>`;
 return guest?`<details class="mobility-streets mobility-trip-guest" ${d.guestTrip?'open':''}>
   <summary>Planejar meu trajeto</summary>${body}</details>`:`<div class="mobility-streets">${body}</div>`;
}
function mobilityInviteURL(mode){
 const d=mobilityDesk,g=d.region;
 if(!['moto','carro'].includes(mode)||mode!==d.rider.mode||g.phase!=='ready'||!mobilityRegionSuffix())return '';
 // Public signup only. Never copy location.href, trip references or identity.
 return 'https://tamao.com.br/?anunciar='+mode+'&uf='+g.uf+'&municipio='+g.key+'#advertise';
}
async function mobilityCopyInvite(button){
 const box=button.closest('[data-invite]'),field=box?.querySelector('input'),note=box?.querySelector('[role=status]');
 const url=mobilityInviteURL(mobilityDesk.rider.mode);
 if(!box?.isConnected||!field||!note||!url||url!==field.value||button.disabled||!mobilityRoute()||
    mobilityRuntime.user||mobilityDesk.publicStatus!=='empty'||document.visibilityState==='hidden')return;
 button.disabled=true;
 try{
  await navigator.clipboard.writeText(url);
  if(box.isConnected)note.textContent='Link copiado. Você escolhe com quem compartilhar.';
 }catch{
  if(box.isConnected){field.focus();field.select();note.textContent='Copie o link selecionado acima.';}
 }finally{button.disabled=false;}
}
function mobilityGuestEntry(){
 const d=mobilityDesk,g=d.region,mode=d.rider.mode,status=d.publicStatus;
 if(!mobilityEntryService()||mobilityRuntime.user)return '';
 const job=mode==='moto'?'mototaxista':'motorista de carro';
 const cityLabel=g.rows.find(row=>row[2]===g.key)?.[1];
 const ready=!!d.rider.city&&!!cityLabel&&g.phase==='ready',other=mode==='moto'?'carro':'moto';
 const ads=mobilityCoverageFresh(g)?g.coverage.ads:null;
 const alternative=ready&&status==='empty'&&ads?.get(g.key)?.[other];
 const note=status==='empty'?'Nenhum '+job+' anunciado nesta cidade por enquanto. Nenhuma corrida foi solicitada.':
  status==='published'?'Há anúncio de '+job+' nesta cidade. Entre para conferir quem está online antes de pedir.':
  status==='error'?'Não foi possível verificar os anúncios desta cidade.':
  status==='loading'?'Verificando a região…':ads?.size?'As cidades com anúncios aparecem primeiro na lista. Selecione onde vai embarcar.':
  'Escolha a UF e a cidade de embarque. A consulta não envia pedidos.';
 const invite=status==='empty'&&mobilityInviteURL(mode);
 const options=ready?`<div class="mobility-guest-modes" role="group" aria-label="Veículo de embarque">
   ${['moto','carro'].map(key=>`<button type="button" data-guest-mode="${key}" class="${key===mode?'primary':'secondary'}"
     aria-pressed="${key===mode}" ${status==='loading'?'disabled':''} onclick="mobilityGuestSwitch('${key}',this)">
     ${key==='moto'?'Moto':'Carro'}${ads?.get(g.key)?.[key]?'<span>Com anúncio</span>':''}</button>`).join('')}
  </div>`:'';
 const inspect=key=>`<a class="mobility-guest-listings" href="/?servico=${key}${mobilityRegionSuffix()}#professionals">Ver anúncios de ${key} em ${esc(cityLabel)} ↗</a>`;
 return `<section class="mobility-dispatch mobility-dispatch-search" aria-label="Atendimento por cidade">
  <span class="section-kicker">${mode.toUpperCase()} · BRASIL</span><h2>Onde você vai embarcar?</h2>
  ${mobilityRegionFields()}${options}
  ${g.phase==='error'?'':`<p role="status">${esc(note)}</p>`}
  ${ready&&status==='published'?inspect(mode):alternative?`<div class="mobility-guest-alternative">
   <strong>Há anúncio de ${other} nesta cidade</strong>
   <small>Entre para verificar quem está online. Você decide se quer trocar de veículo.</small>
   ${inspect(other)}</div>`:''}
  ${invite?`<a class="mobility-dispatch-link" href="/?anunciar=${mode}${mobilityRegionSuffix()}#advertise">Sou ${job} e quero anunciar</a>
   <details class="mobility-invite" data-invite><summary>Convidar um ${job}</summary>
    <label>Link de cadastro em ${esc(cityLabel)} / ${g.uf}
     <input type="text" readonly autocomplete="off" value="${esc(invite)}"></label>
    <small>O link leva a cidade e a modalidade. O anúncio passa por aprovação.</small>
    <button class="secondary" type="button" onclick="mobilityCopyInvite(this)">Copiar link de cadastro</button>
    <small role="status"></small></details>`:''}
  ${g.phase==='ready'&&status!=='loading'?'<button type="button" class="secondary" data-update-ads onclick="mobilityCoverageReload(this)">Atualizar anúncios</button>':''}
  ${mobilityTripPanel(true)}</section>`;
}
function mobilityNewDispatch(){
 return {region:mobilityInitialRegion(),phase:'idle',busy:false,read:0,loaded:'',info:null,message:'',offer:null,alternative:null,pendingCall:null,pickup:null,arrival:null,
  direct:null,road:null,plan:null,guestTrip:null,alertStatus:'',rider:{mode:mobilityDispatchMode()},driver:{},onlineOpen:false};
}
let mobilityDesk=mobilityNewDispatch();
function mobilityDeskKey(){
 const row=mobilityRuntime.detail;
 return (row?.id||'')+'/'+(row?.status||'');
}
function mobilityDeskScope(){
 const s=mobilityRuntime,d=mobilityDesk,epoch=s.sessionEpoch,client=s.client,user=s.user?.id;
 return ()=>Boolean(client&&user&&mobilityDesk===d&&s.client===client&&s.user?.id===user&&s.sessionEpoch===epoch);
}
async function mobilityDispatchRpc(action,args){
 const result=await mobilityRuntime.client.rpc('mobility_dispatch_v1',{p_action:action,p_args:args});
 if(result.error||!result.data||typeof result.data!=='object')throw result.error||Error('dispatch response');
 return result.data;
}
// Invalidate pending reads on interruption. Only a current session may
// restore the controls. Never start a shift or request GPS on return.
function mobilityPauseDriver(){
 const d=mobilityDesk;
 mobilityRuntime.refreshSeq++;
 d.driverNeedsSync=true;d.driverChecking=0;
 if(!d.busy)d.read++;
}
async function mobilityDriverRefresh(reason='manual'){
 const current=mobilityDeskScope(),d=mobilityDesk,s=mobilityRuntime;
 if(!current()||!mobilityDriverEntry()||!mobilityRoute())return;
 if(reason==='push')d.pushPending=true;
 if(d.driverChecking)return;
 d.driverNeedsSync=true;
 if(d.busy||s.busy||document.visibilityState==='hidden'||globalThis.navigator?.onLine===false)return;
 const token=++d.read;
 d.driverChecking=token;
 const valid=()=>current()&&d.driverChecking===token&&mobilityRoute()&&mobilityDriverEntry()&&
  document.visibilityState!=='hidden'&&globalThis.navigator?.onLine!==false;
 render();
 try{
  const refreshed=await mobilityRefresh(reason!=='manual',d.pushPending);
  if(!refreshed||!valid()||d.read!==token||d.busy||s.busy)return;
  await mobilityLoadDispatch();
  if(!valid()||d.read!==token+1||d.phase!=='ready'||s.syncUnavailable)return;
  d.driverNeedsSync=false;d.pushPending=false;
  d.inboxOpened=Boolean(d.inboxFocus&&!mobilityDriverPending(s.items).length);
 }finally{
  if(current()&&d.driverChecking===token){
   d.driverChecking=0;
   if(mobilityRoute()&&mobilityDriverEntry()){
    render();
    if(d.inboxFocus&&!d.driverNeedsSync){
     d.inboxFocus=false;
     document.querySelector?.('.mobility-incoming, [data-inbox-empty], .mobility-active')?.focus?.();
    }
   }
  }
 }
}
function mobilityShiftCurrent(info){
 const live=info?.shift;
 return !!live&&Date.parse(live.until)>Date.now()&&Date.parse(live.seenUntil)>Date.now()&&
  info.listings.some(x=>x.id===live.listing&&x.mode===live.mode);
}
async function mobilityLoadDispatch(){
 const d=mobilityDesk,current=mobilityDeskScope(),key=mobilityDeskKey(),seq=++d.read;
 if(!current())return;
 d.guestTrip=null;d.phase='loading';
 try{
  const driver=mobilityDriverEntry();
  if(!driver&&!mobilityIntent()&&d.region.uf){
   await mobilityFetchRegion(d);
   if(!current()||seq!==d.read)return;
  }
  const info=await mobilityDispatchRpc('state',{request:mobilityRuntime.detail?.id||null,area:driver?'':d.rider.city||''});
  if(!current()||seq!==d.read)return;
  if(!Array.isArray(info.listings)||!Array.isArray(info.cities))throw Error('dispatch state');
  if(driver&&(info.listings.some(row=>!mobilityId.test(row?.id)||!['moto','carro'].includes(row.mode)||
    !mobilityStatesBR.includes(row.uf)||!row.city||!row.title)||info.shift===undefined))throw Error('driver state');
  if(info.shift!=null&&!mobilityShiftCurrent(info))throw Error('shift state');
  if(d.driver.listing&&(!info.listings.some(x=>x.id===d.driver.listing)||
     info.shift&&info.shift.listing!==d.driver.listing))d.driver={listing:''};
  if(driver&&!info.shift&&!d.info?.listings?.length&&info.listings.length)d.onlineOpen=true;
  d.info=info;d.otherUntil=Date.now()+45000;d.loaded=key;d.phase='ready';d.nextAvailability=Date.now()+30000;
  if(!info.national&&!d.rider.city&&info.cities.length===1)d.rider.city=info.cities[0].uf+'/'+info.cities[0].city;
  if(d.arrival&&(!mobilityActiveRequest(mobilityRuntime.detail)||d.arrival.id!==mobilityRuntime.detail.id))d.arrival=null;
 }catch{
  if(!current()||seq!==d.read)return;
  d.phase='error';d.offer=null;d.info=null;
 }
 if(mobilityRoute())render();
}
async function mobilityDeskPulse(){
 const d=mobilityDesk,current=mobilityDeskScope(),live=d.info?.shift;
 if(!current()||!live||d.pulsing||d.busy||mobilityDriverStale()||!mobilityRoute()||document.visibilityState==='hidden'||
   Date.now()-(d.lastPulse||0)<30000)return;
 d.pulsing=true;d.lastPulse=Date.now();
 try{
  const next=await mobilityDispatchRpc('pulse',{listing:live.listing});
  if(!current()||live!==d.info?.shift||d.busy||mobilityDriverStale())return;
  if(!(Date.parse(next.seenUntil)>Date.now())){
   d.info.shift=null;d.message='A disponibilidade terminou. Entre online novamente para receber novas chamadas.';
   if(mobilityRoute())render();
  }else live.seenUntil=next.seenUntil;
 }catch{/* Never extend the verified deadline on a failed or interrupted pulse. */}
 finally{d.pulsing=false;}
}
function mobilityDeskTick(){
 const d=mobilityDesk;
 if(!mobilityRoute()||!mobilityRuntime.user||d.busy)return;
 if(mobilityDriverEntry()&&(mobilityDriverStale()||document.visibilityState==='hidden'))return;
 const reply=document.querySelector?.('.mobility-actions [data-request]');
 if(reply?.dataset?.request&&!mobilityCanRespond(mobilityRuntime.detail)){render();return;}
 if(d.alternative){
  if(d.alternative.request!==mobilityRuntime.id||!mobilityAlternativeEligible(mobilityRuntime.detail)){
   d.alternative=null;
  }else if(d.alternative.offer&&!(Date.parse(d.alternative.offer.until)>Date.now())){
   d.alternative.offer=null;d.alternative.message=mobilityAlternativeExpired;render();
  }
 }
 if(d.pendingCall&&d.pendingCall.checks<3&&Date.now()>=d.pendingCall.next)void mobilityCheckCall();
 if(d.phase==='idle'||d.phase==='ready'&&d.loaded!==mobilityDeskKey()){void mobilityLoadDispatch();return}
 mobilityRoadETA();
 if(d.otherUntil&&d.otherUntil<=Date.now()){
  d.otherUntil=0;
  const form=document.querySelector?.('form[data-dispatch="rider"]');
  if(form)mobilityOtherRefresh(form);
 }
 void mobilityWatchAvailability();
 const s=mobilityRuntime,probe=s.probe;
 if(d.fromNotification&&probe?.state==='received'&&d.info?.listings?.length&&!s.items.some(mobilityActiveRequest)){
  const note=document.querySelector?.('[data-probe-state]');
  if(note){d.fromNotification=false;note.focus?.();}
 }
 if(s.pushEnabled&&!s.pushBusy&&d.info?.listings?.length&&document.visibilityState!=='hidden'&&
   ['waiting','sending'].includes(probe?.state)&&probe.requestedAt!==d.probePolledAt&&
   Date.now()-Date.parse(probe.requestedAt)>30000){
  d.probePolledAt=probe.requestedAt;void mobilityRemoteProbe('status');
 }
 let refresh=false;
 if(d.offer&&!(Date.parse(d.offer.until)>Date.now())){
  d.offer=null;d.message='A consulta venceu. Verifique os motoristas online novamente.';refresh=true;
 }
 if(d.pickup&&Date.now()-d.pickup.time>=300000){d.pickup=null;d.offer=null;refresh=true;}
 if(d.info?.shift){
  const shift=d.info.shift;
  if(!(Date.parse(shift.until)>Date.now())||!(Date.parse(shift.seenUntil)>Date.now())){
   d.info.shift=null;d.message='O período online terminou. Verifique a conexão e entre de novo para receber chamadas.';refresh=true;
  }else void mobilityDeskPulse();
 }
 if(refresh)render();
}
function mobilityCanFindDriver(){
 const {rider:r,info}=mobilityDesk;
 if(info?.national&&(!r.city||!info.cities.some(c=>c.uf+'/'+c.city===r.city)||!Array.isArray(info.available)))return false;
 return !r.city||!Array.isArray(info?.available)||info.available.some(x=>x.mode===r.mode&&x.uf+'/'+x.city===r.city);
}
// Reuse the same city-scoped state lookup. Offer only a deliberate switch
// to an eligible service, never a quote or a dispatch in the background.
function mobilityOtherMode(){
 const d=mobilityDesk,{city,mode}=d.rider;
 // Allow one 30-second refresh plus scheduling jitter. A closed tab or
 // failed read cannot extend a positive observation.
 if(!mobilityRuntime.user||mobilityRuntime.syncUnavailable||!(d.otherUntil>Date.now())||
    !city||!d.info?.national||!Array.isArray(d.info.available)||
    !['moto','carro'].includes(mode)||mobilityCanFindDriver()||d.offer||d.pendingCall||
    !d.info.cities.some(c=>c.uf+'/'+c.city===city))return '';
 const other=mode==='moto'?'carro':'moto';
 return d.info.available.some(x=>x.mode===other&&x.uf+'/'+x.city===city)?other:'';
}
function mobilityOtherButton(){
 const mode=mobilityOtherMode();
 return mode?`<button type="button" class="primary" data-other-mode="${mode}" onclick="mobilityOtherSelect(this)">
  ${mode==='moto'?'Ver moto com mototaxista online':'Ver carro com motorista online'}</button>`:'';
}
function mobilityOtherRefresh(form){
 const box=form.querySelector?.('[data-other-vehicle]');
 if(box&&(box.firstElementChild?.dataset.otherMode||'')!==mobilityOtherMode())box.innerHTML=mobilityOtherButton();
}
function mobilityOtherSelect(button){
 const d=mobilityDesk,s=mobilityRuntime,mode=mobilityOtherMode();
 if(!button.isConnected||!mobilityRoute()||mobilityIntent()||
    s.busy||d.busy||d.phase!=='ready'||document.visibilityState==='hidden'||s.items.some(mobilityActiveRequest)||mobilityActiveRequest(s.detail))return;
 const form=button.form;
 if(!mode||mode!==button.dataset.otherMode){mobilityOtherRefresh(form);return;}
 const radio=form.querySelector('input[name=mode][value="'+mode+'"]');
 if(!radio||radio.checked||radio.disabled)return;
 radio.click();
 if(d.rider.mode===mode){
  form.querySelector('[data-dispatch-watch]').textContent='Modalidade alterada. Confira o trajeto e consulte a disponibilidade antes de pedir.';
  form.querySelector('[name=origin]')?.focus();
 }
}
// Reuse the visible-page clock. A waiting passenger can see a driver come
// online without losing a route or authorizing a request in the background.
async function mobilityWatchAvailability(){
 const s=mobilityRuntime,d=mobilityDesk,scope=mobilityDeskScope();
 const {city,mode}=d.rider,seq=d.read;
 const waiting=()=>scope()&&mobilityRoute()&&!mobilityIntent()&&document.visibilityState!=='hidden'&&
  d.phase==='ready'&&!s.busy&&!d.busy&&!d.offer&&!d.pendingCall&&seq===d.read&&!!city&&
  city===d.rider.city&&mode===d.rider.mode&&!mobilityCanFindDriver()&&
  !s.items.some(mobilityActiveRequest)&&!mobilityActiveRequest(s.detail);
 if(d.watching||Date.now()<(d.nextAvailability||0)||!waiting())return;
 const form=document.querySelector?.('form[data-dispatch="rider"]');
 if(!form)return;
 d.watching=true;d.nextAvailability=Date.now()+30000;
 try{
  const info=await mobilityDispatchRpc('state',{area:city});
  if(!waiting()||!form.isConnected)return;
  if(!Array.isArray(info.available)||(d.info.national&&(!info.national||!Array.isArray(info.cities))))throw Error('STATE');
  if(d.info.national)d.info.cities=info.cities;
  d.info.available=info.available;d.otherUntil=Date.now()+45000;
  mobilityOtherRefresh(form);
  if(!mobilityCanFindDriver())return;
  const fields=form.querySelector('[data-dispatch-route]'),empty=form.querySelector('[data-dispatch-empty]');
  if(!fields||!empty)return;
  empty.hidden=true;
  if(d.message===mobilityEmptyResult)d.message='';
  fields.hidden=fields.disabled=false;
  if(d.road?.journey)mobilityRoadRefresh();
  const status=form.querySelector('[data-dispatch-watch]');
  if(status)status.textContent=mode==='moto'?'Há mototaxista online. Confira o trajeto antes de pedir.':'Há motorista de carro online. Confira o trajeto antes de pedir.';
 }catch{
  if(waiting()&&form.isConnected){d.otherUntil=0;mobilityOtherRefresh(form);}
 }
 finally{d.watching=false;}
}
function mobilityDeskEdit(form,field){
 const d=mobilityDesk,role=form.dataset.dispatch;
 if(d.busy||!['rider','driver'].includes(role))return;
 if(role==='driver'&&field?.name==='listing'){
  // Prices and consent belong to the chosen profile, even in a single account.
  const inputs=form.elements;
  inputs.base.value='';inputs.km.value='';inputs.speed.value='25';inputs.locate.checked=false;
  const row=d.info?.listings.find(x=>x.id===field.value);
  const summary=form.closest('.mobility-shift')?.querySelector('[data-driver-profile]');
  if(summary)summary.textContent=mobilityDriverLabel(row);
 }
 const values=Object.fromEntries(new FormData(form));
 const oldMode=d.rider.mode,oldCity=d.rider.city;
 d[role]=role==='rider'?{...d.rider,...values}:values;
 if(role==='rider'){
  d.offer=null;
  if(field){
   const planner=form.querySelector?.('[data-br-trip]');
   if(planner)mobilityTripEdit(planner,field,d.rider);
   else if(['mode','origin','destination'].includes(field.name)&&d.rider.distance){
    d.rider.distance='';
    const distance=form.querySelector?.('[name=distance]');
    if(distance)distance.value='';
   }
   if(field.name==='destination'&&d.rider.pin){
    d.rider.pin='';
    const pin=form.querySelector?.('[name=pin]');
    if(pin)pin.value='';
   }
  }
  if(d.plan&&!mobilityRoadMatches(d.rider)){
   d.plan=null;
   const hint=form.querySelector?.('[data-dispatch-plan]');
   if(hint)hint.textContent='';
  }
  if(oldMode!==d.rider.mode||oldCity!==d.rider.city){
   if(d.watching&&d.phase==='ready')d.read++;
   mobilityOtherRefresh(form);
   if(d.message===mobilityEmptyResult)d.message='';
   const status=form.querySelector?.('[data-dispatch-watch]');
   if(status)status.textContent='';
   const box=form.querySelector?.('[data-road]');
   if(box)box.hidden=(d.info?.national||!!d.rider.city)&&d.rider.city!==mobilityRoadCity;
   mobilityRoadRecalculate();mobilityRoadRefresh();
  }
  const link=form.parentElement.querySelector('.mobility-dispatch-link');
  if(link)link.href='/?servico='+(d.rider.mode==='carro'?'carro':'moto')+mobilityRegionSuffix()+'#professionals';
  const box=form.parentElement.querySelector('[data-dispatch-offer]');
  if(box)box.textContent='';
  const fields=form.querySelector?.('[data-dispatch-route]'),empty=form.querySelector?.('[data-dispatch-empty]');
  if(fields&&empty){
   const available=mobilityCanFindDriver();
   fields.disabled=fields.hidden=!available;
   empty.hidden=available;
  }
 }
}
function mobilityGetPoint(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.isSecureContext||!navigator.geolocation?.getCurrentPosition){reject(Error('GPS'));return;}
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(!Number.isFinite(coords?.latitude)||!Number.isFinite(coords?.longitude)||
    Math.abs(coords.latitude)>90||Math.abs(coords.longitude)>180||
    !Number.isFinite(coords.accuracy)||coords.accuracy<0||coords.accuracy>500){reject(Error('GPS'));return;}
   resolve({lat:Number(coords.latitude.toFixed(3)),lon:Number(coords.longitude.toFixed(3)),time:Date.now()});
  },()=>reject(Error('GPS')),{timeout:10000,maximumAge:30000,enableHighAccuracy:false});
 });
}
async function mobilityUsePickup(tripId=''){
 const d=mobilityDesk,current=mobilityDeskScope();
 if(!current()||d.busy)return;
 if(!tripId&&d.pickup){d.pickup=null;d.offer=null;d.message='';render();return;}
 d.busy=true;d.message='Consultando seu GPS…';d.offer=null;render();
 try{
  const point=await mobilityGetPoint();
  if(!current()||!mobilityRoute())return;
  d.message='';
  if(document.visibilityState==='hidden')return;
  if(!tripId)d.pickup=point;
  else if(mobilityRuntime.detail?.id===tripId&&mobilityRuntime.detail?.status==='en_route'){
   d.arrival={...point,id:tripId};mobilityRoadETA();
  }
 }catch{if(current())d.message='GPS indisponível ou impreciso. Você pode continuar sem localização.';}
 finally{if(current()){d.busy=false;if(mobilityRoute())render();}}
}
// Both points stay on the phone for this estimate. No routing or traffic provider is contacted.
function mobilityDistance(a,b){
 if(!a||!b||![a.lat,a.lon,b.lat,b.lon].every(Number.isFinite)||
    [a,b].some(p=>Math.abs(p.lat)>90||Math.abs(p.lon)>180))return null;
 const rad=Math.PI/180,sq=x=>Math.sin(x/2)**2;
 const h=sq((b.lat-a.lat)*rad)+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*sq((b.lon-a.lon)*rad);
 return 12742*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
function mobilityJourneyDistance(form,point){
 const km=String(form.distance||'').trim();
 if(km)return mobilityTripReading(km);
 const match=String(form.pin||'').trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
 if(!match||!point)return null;
 const end={lat:Number(match[1]),lon:Number(match[2])},distance=mobilityDistance(point,end);
 return distance>0&&distance<=300?{km:distance,line:true,end}:null;
}
function mobilityReference(journey,offer){
 if(!journey)return 'Informe os quilômetros para estimar tempo e preço.';
 const {km,line}=journey,speed=offer.speed;
 const value=[offer.base,offer.km].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100000)?
  Math.round(offer.base+km*offer.km):null;
 const distance=km.toLocaleString('pt-BR',{maximumFractionDigits:journey.road||line?2:3});
 return distance+' km '+(journey.road?'pelas ruas':line?'em linha reta':'informados')+
  (journey.minutes?' · '+journey.minutes+' min informados':Number.isInteger(speed)&&speed>=5&&speed<=100?' · cerca de '+Math.max(1,Math.round(60*km/speed))+' min a '+speed+' km/h':'')+
  (value>0?' · '+BRL.format(value/100)+' estimados':' · preço a combinar');
}
function mobilityArrivalText(row){
 const d=mobilityDesk,p=mobilityFreshPosition(row),origin=d.arrival;
 if(!p||row.role!=='rider'||!origin||origin.id!==row.id)return '';
 const street=mobilityArrivalLocal(row)?mobilityRoadGraph?.route(p,origin,row.service):null;
 const distance=street?.km??mobilityDistance(p,origin),trip=d.info?.trip;
 if(distance===null)return '';
 const speed=trip?.id===row.id&&Number.isInteger(trip.speed)&&trip.speed>=5&&trip.speed<=100?trip.speed:25;
 return (street?'Até o embarque pelas ruas · ':'Até o embarque em linha reta · ')+distance.toLocaleString('pt-BR',{maximumFractionDigits:2})+
  ' km · cerca de '+Math.max(1,Math.round(60*distance/speed))+' min a '+speed+' km/h.'+
  (street?' Estimativa sem trânsito ao vivo.':' Sem trânsito ou rota pelas ruas.');
}
function mobilityDispatchMoney(value){
 const text=String(value??'').trim().replace(',','.');
 if(!text)return null;
 if(!/^\d{1,4}(\.\d{1,2})?$/.test(text)||Number(text)>1000)throw Error('PRICE');
 return Math.round(Number(text)*100);
}
function mobilityScoreText(score){
 return Number.isSafeInteger(score?.count)&&score.count>=3&&Number(score.average)>=1&&Number(score.average)<=5?
  '★ '+Number(score.average).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+
   ' de 5 · '+score.count+' avaliações':'';
}
// A replacement is just a fresh quote. Never pass the first driver's
// confirmation on to a different driver or a changed price.
const mobilityEmptyResult='Nenhum profissional online para essa modalidade agora. Você pode consultar os anúncios ou tentar mais tarde.';
async function mobilitySuggestDriver(route,journey,point,replacement=false){
 const d=mobilityDesk,s=mobilityRuntime,current=mobilityDeskScope();
 const {mode,city,uf,origin,destination}=route;
 const visible=()=>current()&&mobilityRoute()&&document.visibilityState!=='hidden'&&
  !s.items.some(mobilityActiveRequest)&&!mobilityActiveRequest(s.detail)&&
  d.rider.mode===mode&&d.rider.city===uf+'/'+city;
 if(!visible())return;
 if(point&&Date.now()-point.time>=300000){d.pickup=null;point=null;journey=null;}
 const next=await mobilityDispatchRpc('preview',{mode,city,uf,...(point?{lat:point.lat,lon:point.lon}:{})});
 if(!visible())return;
 if(next.available===false){
  d.message=mobilityEmptyResult;
  if(Array.isArray(d.info?.available)){
   d.info.available=d.info.available.filter(x=>x.mode!==mode||x.city!==city||x.uf!==uf);
   d.nextAvailability=Date.now()+30000;
  }
  return;
 }
 if(next.available!==true||!mobilityId.test(next.listing)||!mobilityId.test(next.revision)||
  !(Date.parse(next.until)>Date.now()))throw Error('STATE');
 if(point&&Date.now()-point.time>=300000){
  d.pickup=null;d.message='O GPS da busca venceu. Consulte novamente com ou sem localização.';return;
 }
 d.offer={...next,journey,point,replacement,args:{mode,city,uf,origin,destination,
  listing:next.listing,revision:next.revision,ticket:crypto.randomUUID()}};
 if(replacement)d.message='';
}
async function mobilityReadCall(args,id,point){
 const d=mobilityDesk,s=mobilityRuntime,current=mobilityDeskScope(),epoch=s.sessionEpoch,owner=s.user?.id;
 const {listing,mode,origin,destination}=args;
 if(!current()||!mobilityId.test(String(id||'')))return false;
 s.id=id;s.detail=null;
 const fresh=await mobilityRefresh(true);
 if(!current()||!fresh||!mobilityCreatedRequestVerified({id:listing,mode},origin,destination,id,epoch,owner))return false;
 if(point&&Date.now()-point.time<300000&&mobilityActiveRequest(s.detail))d.arrival={...point,id};
 d.pickup=null;d.plan=null;d.road=null;d.rider={mode,city:d.rider.city};
 d.message=s.detail.status==='requested'?'Solicitação localizada. Confira o andamento e confirme o preço antes da saída.':
  'Solicitação localizada. '+mobilityStatus(s.detail)+'.';
 return true;
}
// Keep the original ticket only in this desk, never in a URL or persistent
// storage. Lost acknowledgements use reads only, including manual checks.
async function mobilityCheckCall(){
 const d=mobilityDesk,s=mobilityRuntime,current=mobilityDeskScope(),pending=d.pendingCall;
 if(!pending||pending.checking||!current()||!mobilityRoute()||s.busy||document.visibilityState==='hidden')return;
 const valid=()=>current()&&d.pendingCall===pending;
 const {ticket,listing,mode}=pending.args;
 pending.checking=true;pending.checks++;
 render();
 try{
  const receipt=await mobilityDispatchRpc('lookup',{ticket,listing,mode});
  if(!valid())return;
  if(receipt.found===true&&mobilityId.test(String(receipt.id||''))&&(!pending.id||pending.id===receipt.id)){
   if(await mobilityReadCall(pending.args,receipt.id,pending.alternative?null:d.pickup)&&valid())d.pendingCall=null;
  }else if(receipt.found===false&&!receipt.id&&!pending.id){
   const fresh=await mobilityRefresh(true);
   if(!valid()||!fresh)return;
   d.pendingCall=null;
   d.message=s.items.some(mobilityActiveRequest)||mobilityActiveRequest(s.detail)?
    'Você já tem um atendimento em andamento. Acompanhe a solicitação abaixo.':
    'O pedido não apareceu na consulta. Confira seus atendimentos antes de fazer uma nova busca.';
  }
 }catch{/* No proof yet. Keep the check available without submitting another ride. */}
 finally{
  if(valid()){pending.checking=false;pending.next=Date.now()+10000;}
  if(current()&&mobilityRoute())render();
 }
}
function mobilityPendingPanel(pending){
 const checking=pending.checking;
 return '<section class="mobility-dispatch"><div class="mobility-dispatch-note mobility-check-call">'+
  '<strong role="status">'+(checking?'Conferindo o pedido de ':'Aguardando confirmação do pedido de ')+
  (pending.args.mode==='moto'?'moto':'carro')+'</strong>'+
  '<span>O pedido pode ter chegado ao motorista. A consulta verifica o envio original sem pedir outra corrida.</span>'+
  '<button type="button" class="secondary" onclick="mobilityCheckCall()"'+(checking?' disabled':'')+'>'+
  (checking?'Conferindo…':'Conferir meu pedido')+'</button></div></section>';
}
function mobilityAlternativeEligible(row){
 const s=mobilityRuntime;
 return Boolean(s.user?.id&&!s.syncUnavailable&&!mobilityDesk.pendingCall&&row?.id===s.id&&
  mobilityId.test(s.id)&&row.role==='rider'&&['rejected','expired'].includes(row.status)&&
  ['moto','carro'].includes(row.service)&&[row.origin,row.destination].every(value=>
   typeof value==='string'&&value.trim().length>=3&&value.length<=120)&&
  row.origin.trim().toLowerCase()!==row.destination.trim().toLowerCase()&&
  s.items.some(x=>x.id===row.id&&x.role==='rider'&&x.status===row.status&&x.service===row.service&&
   x.origin===row.origin&&x.destination===row.destination)&&
  !s.items.some(mobilityActiveRequest));
}
const mobilityAlternativeExpired='A opção venceu. Consulte novamente para ver quem está disponível.';
function mobilityAlternativePanel(row){
 if(!mobilityAlternativeEligible(row))return '';
 const d=mobilityDesk,alt=d.alternative?.request===row.id?d.alternative:null;
 const expired=alt?.offer&&!(Date.parse(alt.offer.until)>Date.now());
 const offer=expired?null:alt?.offer,score=mobilityScoreText(offer?.score);
 const person=row.service==='moto'?'mototaxista':'motorista';
 const message=expired?mobilityAlternativeExpired:alt?.message;
 const disabled=d.busy||mobilityRuntime.busy?'disabled':'';
 return `<section class="mobility-dispatch mobility-alternative" data-alternative aria-labelledby="mobility-alternative-title">
   <span class="section-kicker">${row.service.toUpperCase()} · PEDIDO ${row.status==='rejected'?'RECUSADO':'EXPIRADO'}</span>
   <h2 id="mobility-alternative-title">${offer?'Confira a nova opção':'Ainda precisa de '+(row.service==='moto'?'uma moto?':'um carro?')}</h2>
   <dl><div><dt>Origem</dt><dd>${esc(row.origin)}</dd></div><div><dt>Destino</dt><dd>${esc(row.destination)}</dd></div></dl>
   ${offer?`<div class="mobility-alternative-option">
    <h3>${esc(offer.title)}</h3><small>${esc(offer.cityName+' / '+offer.uf)}${score?' · '+esc(score):''}</small>
    <strong>${Number.isSafeInteger(offer.base)&&Number.isSafeInteger(offer.km)?
     'Saída de '+esc(BRL.format(offer.base/100))+' + '+esc(BRL.format(offer.km/100))+' por km':'Valor a combinar'}</strong>
    <small>Você confirma o preço final antes da saída. O valor anterior e o GPS não são reutilizados.</small>
   </div>`:''}
   ${message?'<p role="status">'+esc(message)+'</p>':offer?'':'<p>Consulte outro '+person+' para este trajeto, sem usar o GPS. Você decide se quer enviar um novo pedido.</p>'}
   <div class="mobility-alternative-actions">
    ${offer?`<button type="button" data-alternative-confirm class="primary" onclick="if(this.isConnected)mobilityAlternativeAction('confirm')" ${disabled}>Enviar pedido de ${row.service}</button>
     <button type="button" class="secondary" data-alternative-close onclick="if(this.isConnected)mobilityAlternativeAction('close')" ${disabled}>Descartar opção</button>`:
     `<button type="button" data-alternative-preview class="primary" onclick="if(this.isConnected)mobilityAlternativeAction('preview')" ${disabled}>${message?'Consultar novamente':'Buscar outro '+person}</button>`}
   </div>
  </section>`;
}
// The alternative is scoped to the selected participant snapshot. Only the
// server copies its two route labels. Never submit old GPS, fare or contacts.
async function mobilityAlternativeAction(action){
 const s=mobilityRuntime,d=mobilityDesk,row=s.detail,current=mobilityDeskScope();
 const visible=()=>current()&&mobilityRoute()&&document.visibilityState!=='hidden';
 if(!visible()||s.busy||d.busy||!mobilityAlternativeEligible(row))return;
 if(action==='close'){d.alternative=null;render();return;}
 const offer=d.alternative?.request===row.id?d.alternative.offer:null;
 if(action==='confirm'&&(!offer||!(Date.parse(offer.until)>Date.now()))){
  d.alternative={request:row.id,message:mobilityAlternativeExpired};render();return;
 }
 if(!['preview','confirm'].includes(action)||action==='preview'&&offer)return;
 const preview=action==='preview';
 const alt={request:row.id,offer,message:preview?'Consultando disponibilidade…':'Enviando seu pedido…'};
 d.busy=true;d.alternative=alt;d.offer=null;d.message='';d.pickup=null;
 render();
 let match=null,returnedId='';
 try{
  if(preview){
   const result=await mobilityDispatchRpc('next_preview',{request:row.id});
   if(!visible()||d.alternative!==alt||s.id!==row.id||!mobilityAlternativeEligible(s.detail)){
    if(current()&&d.alternative===alt)d.alternative=null;
    return;
   }
   if(result.available===false){
    alt.message='Nenhum outro '+(row.service==='moto'?'mototaxista':'motorista')+' online agora. Nenhum pedido foi enviado.';
    return;
   }
   if(result.available!==true||!mobilityId.test(result.listing)||!mobilityId.test(result.revision)||
      result.mode!==row.service||!(/^[A-Z]{2}$/).test(result.uf)||!(Date.parse(result.until)>Date.now())||
      ![result.title,result.city,result.cityName].every(x=>typeof x==='string'&&x.trim())||
      !(result.base===null&&result.km===null||[result.base,result.km].every(n=>Number.isSafeInteger(n)&&n>=0)))throw Error('STATE');
   alt.offer={...result,ticket:crypto.randomUUID()};alt.message='';
   return;
  }
  const {listing,revision,ticket,mode,city,uf}=offer;
  const args={listing,revision,ticket,mode,city,uf};
  match={...args,origin:row.origin,destination:row.destination};
  const result=await mobilityDispatchRpc('next_call',{request:row.id,...args});
  if(!current())return;
  if(result.available===false&&!result.id){
   alt.offer=null;alt.message='A disponibilidade ou o preço mudou. Nenhum pedido foi enviado. Consulte outra opção.';
   return;
  }
  d.alternative=null;
  if(!mobilityId.test(String(result.id||'')))throw Error('STATE');
  returnedId=result.id;
  if(!await mobilityReadCall(match,returnedId,null))throw Error('STATE');
 }catch(e){
  if(!current())return;
  if(e?.message==='MOBILITY_ALTERNATIVE_UNAVAILABLE'){
   alt.offer=null;alt.message='Este pedido não está mais disponível para uma nova busca. Atualize seus atendimentos.';
   await mobilityRefresh(true);
  }else if(match||e?.message==='MOBILITY_ACTIVE_REQUEST_EXISTS'){
   d.alternative=null;
   await mobilityHandleCallFailure(e,match,returnedId,true);
  }else{
   alt.offer=null;alt.message='Não foi possível consultar a disponibilidade. Confira a conexão e tente novamente.';
  }
 }finally{
  if(current()){
   d.busy=false;
   if(mobilityRoute()){
    render();
    if(!visible())return;
    const selector=d.pendingCall?'.mobility-check-call':s.id!==row.id?'.mobility-active':'[data-alternative]';
    document.querySelector?.(selector)?.scrollIntoView?.({block:'nearest'});
   }
  }
 }
}
async function mobilityHandleCallFailure(e,args,returnedId,alternative=false){
 const d=mobilityDesk;
 d.offer=null;
 if(e?.message==='MOBILITY_RATE_LIMIT'){
  d.message='Você atingiu o limite de cinco pedidos em uma hora. Aguarde antes de pedir de novo.';
 }else if(e?.message==='MOBILITY_ACTIVE_REQUEST_EXISTS'){
  d.message='Você já tem uma solicitação em andamento. Confira seus atendimentos.';
  await mobilityRefresh(true);
 }else{
  d.pendingCall={args,id:returnedId,checks:0,next:0,checking:false,alternative};
  await mobilityCheckCall();
 }
}
async function mobilityDispatchAction(action,form){
 const s=mobilityRuntime,d=mobilityDesk,current=mobilityDeskScope();
 if(!current()||s.busy||d.busy||!mobilityRoute()||d.phase!=='ready')return;
 if(action==='online'&&(!form||form.isConnected===false||mobilityDriverStale()||document.visibilityState==='hidden'))return;
 if(mobilityDriverEntry()&&['preview','call'].includes(action))return;
 if((d.pendingCall||d.alternative?.offer)&&['preview','call'].includes(action))return;
 if(form?.dataset?.dispatch)mobilityDeskEdit(form);
 const r=d.rider,t=d.driver,offer=d.offer,trip=s.detail;
 const fields=form?Object.fromEntries(new FormData(form)):{};
 let attempted=false,returnedId='';
 d.busy=true;d.message='';d.read++;
 if(action==='preview')d.offer=null;
 render();
 try{
  if(action==='online'||action==='offline'){
   const args={};
   if(action==='online'){
    const item=d.info.listings.find(x=>x.id===t.listing);
    if(!item||!mobilityId.test(item.id)||!['moto','carro'].includes(item.mode)||
       d.info.shift&&d.info.shift.listing!==item.id)throw Error('LISTING');
    const base=mobilityDispatchMoney(t.base),km=mobilityDispatchMoney(t.km);
    if((base===null)!==(km===null)||base===0&&km===0)throw Error('PRICE');
    Object.assign(args,{listing:item.id,mode:item.mode,base,km,speed:Number(t.speed)});
    if(t.locate){
     const point=await mobilityGetPoint();
     if(!current()||!mobilityRoute()||document.visibilityState==='hidden')return;
     args.lat=point.lat;args.lon=point.lon;
    }
   }
   const answer=await mobilityDispatchRpc(action,args);
   if(!current())return;
   if(answer.online!==(action==='online'))throw Error('STATE');
   d.driver={};d.onlineOpen=false;d.offer=null;d.lastPulse=Date.now();
   await mobilityLoadDispatch();
   if(!current()||d.phase!=='ready')return;
   const confirmed=answer.online?mobilityShiftCurrent(d.info)&&d.info.shift.listing===args.listing&&
    d.info.shift.mode===args.mode:d.info.shift===null;
   if(!confirmed)d.message='A disponibilidade mudou. Confira o anúncio e o estado atual antes de continuar.';
   else if(!mobilityDriverEntry())d.message=answer.online?'Você está online para novas chamadas.':'Você está offline para novas chamadas.';
  }else if(action==='preview'){
   if(!mobilityCanFindDriver()){d.message='Confira novamente quem está online antes de escolher o trajeto.';return;}
   const city=d.info.cities.find(x=>x.uf+'/'+x.city===r.city);
   if(!city||!['carro','moto'].includes(r.mode))throw Error('CITY');
   const origin=String(r.origin||'').trim(),destination=String(r.destination||'').trim();
   if([origin,destination].some(x=>x.length<3||x.length>120)||origin.toLowerCase()===destination.toLowerCase())throw Error('ROUTE');
   const point=d.pickup&&Date.now()-d.pickup.time<300000?d.pickup:null;
   let journey=mobilityRoadMatches(r)||mobilityJourneyDistance(r,point);
   if(journey?.line&&r.city===mobilityRoadCity){
    try{journey=(await mobilityStreetLoad()).route(point,journey.end,r.mode)||journey;}
    catch{/* Keep the explicitly labelled straight-line estimate if the map is unavailable. */}
    if(!current()||!mobilityRoute()||document.visibilityState==='hidden')return;
    if(Date.now()-point.time>=300000){d.pickup=null;throw Error('DISTANCE');}
   }
   if((r.distance||r.pin)&&!journey)throw Error('DISTANCE');
   await mobilitySuggestDriver({mode:r.mode,city:city.city,uf:city.uf,origin,destination},journey,point);
  }else if(action==='call'){
   if(!offer||!(Date.parse(offer.until)>Date.now())||s.items.some(mobilityActiveRequest)||mobilityActiveRequest(s.detail)){
    d.offer=null;d.message='Atualize a disponibilidade antes de chamar.';return;
   }
   attempted=true;
   const result=await mobilityDispatchRpc('call',offer.args);
   if(!current())return;
   d.offer=null;
   if(result.available===false&&!result.id){
    attempted=false;
    d.message='A opção anterior ficou indisponível. Nenhum pedido foi enviado. Consulte novamente.';
    try{await mobilitySuggestDriver(offer.args,offer.journey,offer.point,true);}
    catch{/* Failed preview is not a lost order. Keep the original form and message. */}
    return;
   }
   if(!mobilityId.test(String(result.id||'')))throw Error('STATE');
   returnedId=result.id;
   if(!await mobilityReadCall(offer.args,returnedId,offer.point))throw Error('STATE');
  }else if(action==='rate'&&trip?.status==='completed'&&trip.id===fields.request){
   const result=await mobilityDispatchRpc('rate',{request:trip.id,stars:Number(fields.stars)});
   if(!current()||s.detail?.id!==trip.id)return;
   if(result.id!==trip.id||!Number.isInteger(result.given)||result.given<1||result.given>5)throw Error('STATE');
   d.info.trip={...d.info.trip,id:trip.id,given:result.given};
   d.message='Sua nota registrada foi '+result.given+' de 5.';
  }
 }catch(e){
  if(!current())return;
  const errors={PRICE:'Informe a saída e o preço por km ou deixe os dois em branco. Use valores de até R$ 1.000.',
   LISTING:'Escolha um anúncio disponível nesta conta antes de ficar online.',
   CITY:'Selecione uma cidade atendida.',ROUTE:'Informe uma origem e um destino diferentes, com pelo menos três caracteres.',
   DISTANCE:'Use uma distância de até 300 km ou ative seu GPS e confira as coordenadas do destino.',
   GPS:'Não foi possível obter o GPS. Desmarque a localização para entrar sem ela.'};
  if(attempted)await mobilityHandleCallFailure(e,offer.args,returnedId);
  else d.message=errors[e?.message]||'Não foi possível confirmar a alteração. Atualize os dados e tente novamente.';
  if(['online','offline','rate'].includes(action)&&!errors[e?.message])await mobilityLoadDispatch();
 }finally{
  if(current()){
   d.busy=false;
   if(mobilityRoute()){
    render();
    const focus=d.offer?'.mobility-dispatch-choice':action==='call'&&s.id&&!d.pendingCall?'.mobility-active':
     !d.message&&['online','offline'].includes(action)?'.mobility-shift h2':'.mobility-dispatch-note';
    document.querySelector?.(focus)?.scrollIntoView?.({block:'nearest'});
   }
  }
 }
}
function mobilityTripExtras(row){
 const d=mobilityDesk,info=d.info?.trip;
 if(!row||!mobilityId.test(row.id)||d.phase!=='ready'||info?.id!==row.id)return '';
 const role=row.role==='driver'?'passageiro':'motorista';
 const other=mobilityScoreText(info.other);
 let content=other?'<p>Nota do '+role+' · '+esc(other)+'</p>':'';
 if(row.status==='completed'){
  content+=info.given?'<p>Sua avaliação · '+esc(info.given)+' de 5</p>':`
   <form class="mobility-rating" onsubmit="mobilityDispatchAction('rate',this);return false">
    <input type="hidden" name="request" value="${row.id}">
    <label>Como foi a corrida com o ${role}?
     <select required name="stars"><option value="">Escolha a nota</option>
      ${[5,4,3,2,1].map(n=>'<option value="'+n+'">'+n+' de 5</option>').join('')}
     </select></label>
    <button type="submit" class="secondary" ${d.busy?'disabled':''}>Confirmar nota</button>
    <small>Uma nota por participante. A média aparece a partir de três avaliadores diferentes.</small>
   </form>`;
 }
 if(row.role==='rider'&&row.status==='en_route'&&mobilityFreshPosition(row)){
  content+=`<div class="mobility-arrival"><p id="mobility-arrival-text" aria-live="polite">${esc(mobilityArrivalText(row))}</p>
    <button type="button" class="secondary" onclick="mobilityUsePickup('${row.id}')" ${d.busy?'disabled':''}>${d.arrival?.id===row.id?'Atualizar ponto de embarque':'Estimar chegada até meu GPS'}</button>
    <small>O cálculo usa seu ponto neste aparelho e o GPS que o motorista autorizou.</small>
    <div id="mobility-arrival-credit">${mobilityArrivalLocal(row)?mobilityRoadCredit():''}</div></div>`;
 }
 return content;
}
function mobilityDriverLabel(row){
 return row?(row.mode==='moto'?'Moto':'Carro')+' · '+row.city+' / '+row.uf+' · '+row.title:
  'Escolha o anúncio com que deseja atender.';
}
function mobilityShiftPanel(){
 const d=mobilityDesk,live=d.info.shift,items=d.info.listings;
 const driver=mobilityDriverEntry(),target=driver!=='1'?driver:'';
 if(mobilityDriverStale()&&(driver||live||items.length))return `<section class="mobility-shift" aria-label="Disponibilidade para chamadas">
  <h2>Disponibilidade a confirmar</h2>
  <p class="mobility-sync-note" role="status">${d.driverChecking?'Verificando os pedidos e o turno…':
   'Reconecte para verificar seu turno. Após 90 segundos sem comunicação, você sai da busca automática.'}</p>
  ${live&&!d.driverChecking?'<button type="button" class="secondary" onclick="mobilityDispatchAction(\'offline\')">Ficar offline</button>':''}
 </section>`;
 if(!live&&!items.length)return driver?`<div class="mobility-access-layout">
  <section class="mobility-dispatch-search"><span class="section-kicker">DISPONIBILIDADE</span>
   <h2>Nenhum anúncio apto para chamadas nesta conta</h2>
   <p>Confira se o anúncio está publicado, se a cidade está habilitada e se você entrou com o mesmo e-mail do cadastro.</p>
   <a class="mobility-dispatch-link" href="/?anunciar=meus-anuncios#advertise">Conferir meus anúncios ↗</a>
   <button type="button" class="secondary" onclick="mobilityDriverRefresh()">Verificar aprovação</button>
  </section>${mobilityDriverJoin()}</div>`:'';
 const field=d.driver,requested=items.find(x=>x.id===target);
 const preferred=target?requested?.id:items.length===1?items[0].id:'';
 const chosen=live?.listing||(field.listing??preferred);
 const profile=items.find(x=>x.id===chosen);
 const options=live?items.filter(x=>x.id===live.listing):items;
 const guidance=live&&items.length>1?'Para atender com outro anúncio, fique offline primeiro.':
  target&&!requested?'O anúncio do link não está disponível nesta conta. Confira seus anúncios.':'';
 const money=n=>Number.isInteger(n)?(n/100).toFixed(2).replace('.',','):'';
 const disabled=d.busy?'disabled':'';
 const note=live?'Online até '+mobilityFormatDate(live.until)+' · '+(live.mode==='moto'?'Moto':'Carro'):'Offline para a busca automática';
 return `<section class="mobility-shift" aria-label="Disponibilidade para chamadas">
   <span class="section-kicker">${driver?'DISPONIBILIDADE':'ÁREA DO MOTORISTA'}</span>
   <h2 class="${live?'is-online':''}">${esc(note)}</h2>
   <strong data-driver-profile aria-live="polite">${esc(mobilityDriverLabel(profile))}</strong>
   ${guidance?' <small>'+guidance+'</small>':''}
   ${live?'<button type="button" class="secondary" onclick="mobilityDispatchAction(\'offline\')" '+disabled+'>Ficar offline</button>':''}
   <p class="mobility-dispatch-warning">${!d.info.push?'Os avisos com a página fechada estão desligados. ':''}Mantenha esta tela visível para continuar na busca automática. Após 90 segundos sem conexão com a página, você sai da busca. Os avisos não prolongam esse prazo.</p>
   <details ${d.onlineOpen?'open':''} ontoggle="mobilityDesk.onlineOpen=this.open">
    <summary>${live?'Renovar ou ajustar disponibilidade':'Ficar online por 15 minutos'}</summary>
    <form data-dispatch="driver" oninput="mobilityDeskEdit(this,event.target)" onsubmit="mobilityDispatchAction('online',this);return false">
     <fieldset ${disabled}>
      <label>Anúncio para atender<select required name="listing">
       ${profile?'':'<option value="" selected disabled>Escolha um anúncio</option>'}
       ${options.map(x=>'<option value="'+esc(x.id)+'"'+(chosen===x.id?' selected':'')+'>'+esc(mobilityDriverLabel(x))+'</option>').join('')}
      </select></label>
      <div class="mobility-dispatch-pair">
       <label>Saída (R$)<input inputmode="decimal" maxlength="7" name="base" value="${esc(field.base??money(live?.base))}" placeholder="Opcional"></label>
       <label>Por km (R$)<input inputmode="decimal" maxlength="7" name="km" value="${esc(field.km??money(live?.km))}" placeholder="Opcional"></label>
      </div>
      <small>Os valores servem para estimar a viagem. Deixe ambos em branco para combinar o preço após o aceite.</small>
      <label>Velocidade média para estimativas (km/h)<input type="number" min="5" max="100" required name="speed" value="${esc(field.speed??live?.speed??25)}"></label>
      <label class="mobility-dispatch-check"><input type="checkbox" name="locate" ${field.locate?'checked':''}>Usar meu GPS aproximado por 5 minutos para priorizar chamadas próximas</label>
      <small>Uma leitura opcional. Sua posição não aparece na busca. Sem GPS, a ordem considera o tempo de espera.</small>
      <button type="submit" class="primary">${live?'Renovar por 15 minutos':'Entrar online por 15 minutos'}</button>
     </fieldset>
    </form>
   </details>
  </section>`;
}
function mobilityDispatchOffer(){
 const d=mobilityDesk,o=d.offer;
 if(!o||!(Date.parse(o.until)>Date.now()))return '';
 const score=mobilityScoreText(o.score);
 const region=d.info?.cities?.find(x=>x.city===o.args.city&&x.uf===o.args.uf);
 return `<section class="mobility-dispatch-choice" aria-label="Profissional sugerido">
   ${o.replacement?'<p class="mobility-dispatch-warning" role="status">A opção anterior ficou indisponível. Nenhum pedido foi enviado. Confira o profissional e a estimativa atualizados antes de confirmar.</p>':''}
   <span class="section-kicker">${o.near?'POR PROXIMIDADE':'POR TEMPO DE ESPERA'}</span>
   <h3>${esc(o.title)}</h3>${score?'<span>'+esc(score)+'</span>':''}
   ${region?'<small>'+esc(region.name+' / '+region.uf)+'</small>':''}
   <p>${esc(o.args.origin)} → ${esc(o.args.destination)}</p>
   <strong>${esc(mobilityReference(o.journey,o))}</strong>
   ${o.journey?.road?mobilityRoadCredit():''}
   ${Number.isInteger(o.base)&&Number.isInteger(o.km)?'<small>Saída de '+esc(BRL.format(o.base/100))+' + '+esc(BRL.format(o.km/100))+' por km.</small>':''}
   <small>Prévia sem trânsito. O motorista propõe o valor final e você confirma antes da saída. Nenhuma cobrança agora.</small>
   <button type="button" class="primary" onclick="if(this.isConnected)mobilityDispatchAction('call')" ${d.busy?'disabled':''}>${o.replacement?'Confirmar novo pedido de':'Enviar pedido de'} ${o.args.mode==='moto'?'moto':'carro'}</button>
   <small>A disponibilidade será conferida novamente.</small>
  </section>`;
}
function mobilityDispatchPanel(active,intent){
 const d=mobilityDesk,r=d.rider,info=d.info;
 if(d.pendingCall)return mobilityPendingPanel(d.pendingCall);
 if(mobilityDriverEntry()){
  if(d.phase==='error')return '<div class="mobility-dispatch"><p role="alert">Não foi possível confirmar se você está online. Confira sua conexão.</p><button type="button" class="secondary" onclick="mobilityDriverRefresh()">Atualizar disponibilidade</button></div>';
  if(!info||d.phase==='loading')return '<p role="status">Conferindo seus anúncios e sua disponibilidade…</p>';
  return `<div class="mobility-dispatch">
   ${d.message?'<p class="mobility-dispatch-note" role="status">'+esc(d.message)+'</p>':''}
   ${mobilityShiftPanel()}</div>`;
 }
 if(d.phase==='error')return '<div class="mobility-dispatch"><p role="alert">Não foi possível atualizar os motoristas online. Os anúncios continuam disponíveis.</p><button type="button" class="secondary" onclick="mobilityLoadDispatch()">Atualizar disponibilidade</button></div>';
 if(!info)return '';
 const mode=r.mode==='carro'?'carro':'moto',planner=mobilityTripPanel();
 return `<div class="mobility-dispatch">
   ${d.message&&d.message!==mobilityEmptyResult?'<p class="mobility-dispatch-note" role="status">'+esc(d.message)+'</p>':''}
   ${!intent&&!active?`<section class="mobility-dispatch-search" aria-label="Chamada local">
    <span class="section-kicker">CHAMADA LOCAL</span>
    <h2>Quem pode me buscar?</h2>
    <p>Confira quem pode atender. O pedido vai para uma pessoa por vez.</p>
    ${(info.national||info.cities.length)?`<form data-dispatch="rider" autocomplete="off" oninput="if(!event.target.closest('[data-road],[data-br-region]'))mobilityDeskEdit(this,event.target)" onsubmit="mobilityDispatchAction('preview',this);return false">
     <fieldset ${d.busy?'disabled':''}>
      <div class="mobility-mode">${['moto','carro'].map(key=>'<label><input type="radio" name="mode" value="'+key+'" '+(mode===key?'checked':'')+'><span>'+(key==='carro'?'Carro':'Moto')+'</span></label>').join('')}</div>
      ${info.national?mobilityRegionFields():`<label>Cidade<select name="city" required><option value="">Escolha a cidade</option>${info.cities.map(c=>'<option value="'+esc(c.uf+'/'+c.city)+'"'+(r.city===c.uf+'/'+c.city?' selected':'')+'>'+esc(c.name+' / '+c.uf)+'</option>').join('')}</select></label>`}
      <div data-dispatch-watch role="status"></div>
      <div data-dispatch-empty ${mobilityCanFindDriver()?'hidden':''} role="status">
       <p>${info.national&&!r.city?'Selecione a UF e a cidade de embarque para conferir quem está online.':
        'Ninguém online nessa modalidade e cidade na última consulta. Com a página visível, verificamos novamente a cada 30 segundos. Nenhum pedido é enviado automaticamente.'}</p>
       <div data-other-vehicle>${mobilityOtherButton()}</div>
       <button type="button" class="secondary" ${info.national&&!r.city?'hidden':''} onclick="mobilityDesk.message='';mobilityLoadDispatch()">Atualizar disponibilidade</button>
      </div>
      ${mobilityRoadPanel()}${planner}
      <fieldset data-dispatch-route ${mobilityCanFindDriver()?'':'disabled hidden'}>
      ${planner?'':mobilityReferenceFields(r,true)}
      <small data-dispatch-plan>${mobilityRoadMatches(r)?'Distância pelas ruas aplicada. Alterar os pontos, o veículo ou os km substitui a estimativa.':''}</small>
      ${planner?'':'<small>Use referências públicas. Combine o ponto exato após o aceite.</small>'}
      <button type="button" class="secondary" onclick="mobilityUsePickup()">${d.pickup?'Remover meu GPS da busca':'Priorizar por GPS aproximado'}</button>
      <small>${d.pickup?'GPS ativo por até 5 minutos.':'Opcional. Sem GPS, buscamos por tempo de espera.'} A busca usa apenas o ponto arredondado, sem mostrar a posição ao motorista.</small>
      <details ${r.pin||(!planner&&r.distance)?'open':''}><summary>${planner?'Estimar em linha reta com GPS':'Estimar distância, tempo e preço'}</summary>
       ${planner?'':`<label>Distância pelas ruas (km)<input name="distance" inputmode="decimal" maxlength="6" value="${esc(r.distance||'')}" placeholder="Se souber, informe os km"></label>`}
       <label>${planner?'Coordenadas do destino':'Ou coordenadas do destino'}<input name="pin" maxlength="54" placeholder="Latitude, longitude" value="${esc(r.pin||'')}"></label>
       <small>${r.city===mobilityRoadCity?'Com GPS e coordenadas, estimamos pelas ruas de São Gabriel quando houver cobertura. Fora dela, mostramos a linha reta.':'Com GPS e coordenadas, a estimativa em linha reta pode ser menor que o trajeto pelas ruas.'} Os km informados têm prioridade.</small>
      </details>
      <button type="submit" class="primary">${d.busy?'Aguarde…':'Consultar motoristas online'}</button>
      </fieldset>
     </fieldset>
    </form><div data-dispatch-offer aria-live="polite">${mobilityDispatchOffer()}</div>`:'<p>Nenhuma cidade com atendimento habilitado.</p>'}
    ${info.national&&!r.city?'':'<a class="mobility-dispatch-link" href="/?servico='+mode+mobilityRegionSuffix()+'#professionals">Escolher um anúncio diretamente</a>'}
   </section>`:''}
   ${mobilityShiftPanel()}
  </div>`;
}

// A shared, public ODbL map. Searches, GPS and route selection stay within the current desk.
const mobilityRoadAsset='./assets/mobility/rs-sao-gabriel-v1.json',mobilityRoadCity='RS/sao-gabriel';
let mobilityRoadGraph=null,mobilityRoadPending=null;
async function mobilityStreetLoad(){
 if(mobilityRoadGraph)return mobilityRoadGraph;
 if(mobilityRoadPending)return mobilityRoadPending;
 mobilityRoadPending=(async()=>{
  const version=document.querySelector('script[src*="/js/mobility.js"]')?.src.match(/\?v=[A-Za-z0-9._-]+/)?.[0]||'';
  if(!globalThis.tamaoStreetGraph)await new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='./js/mobility-roads.js'+version;
   script.referrerPolicy='no-referrer';script.onload=resolve;script.onerror=reject;
   tamaoAppendPublicRouteScript(script,()=>typeof globalThis.tamaoStreetGraph?.load==='function');
  });
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
   const res=await fetch(mobilityRoadAsset+version,{credentials:'omit',referrerPolicy:'no-referrer',
    mode:'same-origin',redirect:'error',signal:controller.signal});
   if(!res.ok)throw Error('MAP');
   return globalThis.tamaoStreetGraph.load(await res.json());
  }finally{clearTimeout(timer)}
 })();
 try{mobilityRoadGraph=await mobilityRoadPending;return mobilityRoadGraph;}
 finally{mobilityRoadPending=null;}
}
function mobilityRoadCredit(){
 if(!mobilityRoadGraph)return '';
 return `<small class="mobility-map-credit"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL</a> · <a href="${mobilityRoadAsset}" download>Baixar base de ${esc(mobilityRoadGraph.asOf.split('-').reverse().join('/'))}</a></small>`;
}
function mobilityRoadDiagram(journey){
 const {start,end,streets,route}=mobilityRoadGraph.drawing(journey.path);
 const markers=[start,end].map(([x,y],i)=>`<g transform="translate(${x} ${y})"><circle r="15" fill="${i?'#824300':'#064c35'}" stroke="white" stroke-width="3"/><text y="6" fill="white" font-size="17" font-weight="800" text-anchor="middle">${i?'B':'A'}</text></g>`).join('');
 return `<svg viewBox="0 0 448 256" role="img" aria-label="Trajeto aproximado do embarque A ao destino B" class="mobility-road-map">
  <path d="${streets}" fill="none" stroke="#bbcfc6" stroke-width="2"/>
  <path d="${route}" fill="none" stroke="white" stroke-width="10" stroke-linejoin="round"/>
  <path d="${route}" fill="none" stroke="#08754e" stroke-width="6" stroke-linejoin="round"/>
  ${markers}</svg>`;
}
function mobilityDirectLocal(intent){
 const s=mobilityRuntime;
 return !!(intent&&s.user&&s.intentStreetCity&&s.intentPortraitId===intent.id&&s.intentPortraitMode===intent.mode);
}
function mobilityDirectDraft(intent){
 const d=mobilityDesk.direct;
 return intent&&d&&d.id===intent.id&&d.mode===intent.mode?d:{};
}
function mobilityDirectEdit(form){
 const intent=mobilityIntent();
 if(!intent||!form?.elements?.origin||!form.elements.destination)return;
 mobilityDesk.direct={...intent,origin:form.elements.origin.value,destination:form.elements.destination.value};
}
function mobilityRoadMode(){return mobilityIntent()?.mode||mobilityDesk.rider.mode;}
function mobilityRoadRefresh(focus=''){
 const box=document.getElementById?.('mobility-streets');
 if(!box)return;
 box.innerHTML=mobilityRoadContent();
 if(focus)box.querySelector(focus)?.focus();
}
async function mobilityRoadToggle(){
 const d=mobilityDesk;
 if(d.busy)return;
 if(d.road?.open&&!d.road.error){
  d.road.open=false;d.road.locating=false;d.road.near=null;
  mobilityRoadRefresh('[data-road-toggle]');return;
 }
 const road=d.road={...d.road,listing:mobilityIntent()?.id||'',service:mobilityIntent()?.mode||'',open:true,error:false};
 mobilityRoadRefresh();
 try{await mobilityStreetLoad();}
 catch{road.error=true;}
 if(d===mobilityDesk&&d.road===road&&road.open&&mobilityRoute())mobilityRoadRefresh(road.origin?'[data-road-selected="origin"]':'[data-road-field="origin"]');
}
function mobilityRoadChoices(key,items){
 if(!items.length)return '<small>Nenhuma referência encontrada. Tente outra rua, esquina ou local.</small>';
 return items.map(p=>`<button type="button" data-road-pick="${p.id}" onclick="mobilityRoadPick('${key}',${p.id})">${esc(p.label)}</button>`).join('');
}
function mobilityRoadEdit(key){
 const d=mobilityDesk,z=d.road;
 if(!z?.open||d.busy||!['origin','destination'].includes(key)||!z[key])return;
 mobilityRoadInput(key,z[key].label);
 const field='[data-road-field="'+key+'"]';
 mobilityRoadRefresh(field);
 document.getElementById?.('mobility-streets')?.querySelector(field)?.select();
}
function mobilityRoadInput(key,value){
 const d=mobilityDesk,z=d.road;
 if(!z?.open||d.busy||!mobilityRoadGraph)return;
 z[key]=null;z[key+'Text']=value.slice(0,120);z.journey=null;z.note='';z.near=null;z.locating=false;
 mobilityRoadInvalidate();
 const box=document.getElementById?.('mobility-streets');
 if(!box)return;
 box.querySelector('[data-road-result]').textContent='';
 for(const list of box.querySelectorAll('[data-road-list]'))list.textContent='';
 const list=box.querySelector('[data-road-list="'+key+'"]');
 if(value.trim())list.innerHTML=mobilityRoadChoices(key,mobilityRoadGraph.find(value));
 const locate=box.querySelector('[data-road-near]');
 if(locate){locate.disabled=false;locate.textContent='Ver referências perto de mim';}
}
function mobilityRoadInvalidate(){
 const d=mobilityDesk;
 if(!d.plan&&!d.offer)return;
 d.plan=null;d.offer=null;
 const offer=document.querySelector('[data-dispatch-offer]');
 if(offer)offer.textContent='';
 const hint=document.querySelector('[data-dispatch-plan]');
 if(hint)hint.textContent='';
}
async function mobilityRoadNear(){
 const d=mobilityDesk,z=d.road;
 if(!z?.open||d.busy||z.locating||!mobilityRoadGraph)return;
 const token={};z.locating=token;z.note='';z.near=null;
 mobilityRoadRefresh();
 const valid=()=>d===mobilityDesk&&d.road===z&&z.open&&z.locating===token&&mobilityRoute();
 try{
  const point=await mobilityGetPoint();
  if(!valid()||document.visibilityState==='hidden')return;
  const items=mobilityRoadGraph.locations.map(p=>({p,km:mobilityDistance(point,p)}))
   .filter(x=>x.km!==null&&x.km<=0.7).sort((a,b)=>a.km-b.km).slice(0,5);
  if(items.length)z.near=items.map(x=>x.p);
  else z.note='Não encontramos referências próximas. Pesquise pelo nome de uma rua.';
 }catch{if(valid())z.note='GPS indisponível. Pesquise uma referência ou cruzamento.';}
 finally{if(valid()){z.locating=false;mobilityRoadRefresh('[data-road-near]');}}
}
function mobilityRoadPick(key,id){
 const d=mobilityDesk,z=d.road,place=mobilityRoadGraph?.locations[id];
 if(!z?.open||d.busy||!['origin','destination'].includes(key)||!place)return;
 mobilityRoadInvalidate();
 z[key]=place;z[key+'Text']=place.label;z.near=null;z.locating=false;
 mobilityRoadRecalculate();
 mobilityRoadRefresh(!z.origin?'[data-road-field="origin"]':!z.destination?'[data-road-field="destination"]':'[data-road-result]');
}
function mobilityRoadRecalculate(){
 const d=mobilityDesk,z=d.road;
 if(!z||!mobilityRoadGraph)return;
 z.journey=null;z.note='';z.mode=mobilityRoadMode();
 if(!z.origin||!z.destination)return;
 z.journey=mobilityRoadGraph.route(z.origin,z.destination,mobilityRoadMode());
 if(!z.journey)z.note=z.origin===z.destination?'Escolha dois pontos diferentes.':
  mobilityDistance(z.origin,z.destination)<0.04?'As referências ficam muito próximas para estimar o percurso. Confira o embarque e o destino.':
  'Não encontramos um trajeto viário entre os pontos. Tente outra referência próxima.';
}
function mobilityRoadService(mode){
 if(mobilityRuntime.user||!['moto','carro'].includes(mode))return;
 if(mobilityEntryService()&&mobilityDesk.rider.city)return mobilityGuestSwitch(mode);
 mobilityDesk.rider.mode=mode;mobilityRoadRecalculate();mobilityRoadRefresh('[aria-pressed="true"]');
}
function mobilityRoadMatches(form){
 const p=mobilityDesk.plan;
 return p&&['origin','destination','city','mode'].every(k=>p[k]===form[k])&&!form.pin&&!form.distance?p.journey:null;
}
function mobilityRoadApply(){
 const d=mobilityDesk,z=d.road,r=d.rider;
 const current=mobilityDeskScope(),intent=mobilityIntent();
 if(d.busy||mobilityRuntime.busy||!current()||!z?.journey||z.mode!==mobilityRoadMode()||!mobilityRoute())return;
 const origin=z.origin.label,destination=z.destination.label;
 if(!origin||!destination||origin===destination)return;
 if(intent){
  if(!mobilityDirectLocal(intent)||z.listing!==intent.id)return;
  d.direct={...intent,origin,destination};z.open=false;
  render();document.querySelector('[data-direct-ride] [name="origin"]')?.focus();return;
 }
 if(!d.info||r.city!==mobilityRoadCity||!mobilityCanFindDriver())return;
 d.rider={mode:r.mode,city:r.city,origin,destination,distance:'',pin:''};
 d.offer=null;d.message='';d.plan={...d.rider,journey:z.journey};z.open=false;
 render();
 document.querySelector('[data-dispatch="rider"] button[type="submit"]')?.focus();
}
function mobilityRoadContent(){
 const d=mobilityDesk,r=d.rider,z=d.road,guest=!mobilityRuntime.user;
 const intent=mobilityIntent(),open=!!z?.open,mode=mobilityRoadMode()==='carro'?'carro':'moto';
 const header=`<button type="button" data-road-toggle class="mobility-road-toggle" aria-expanded="${open}" onclick="mobilityRoadToggle()">
  <span>${!open?'Calcular trajeto pelas ruas':z.error?'Tentar carregar de novo':'Recolher trajeto'}</span>
  <small>São Gabriel / RS</small></button>`;
 if(!open)return header;
 if(z.error)return header+'<p role="alert">Não foi possível abrir o mapa. Confira a conexão ou continue sem a estimativa.</p>';
 if(!mobilityRoadGraph)return header+'<p role="status">Carregando o mapa de São Gabriel…</p>';
 const field=(key,label)=>`<div class="mobility-road-end">
   ${z[key]?`<div class="mobility-road-picked"><span>${label}</span>
    <button type="button" data-road-selected="${key}" aria-label="Trocar ${label} · ${esc(z[key].label)}" onclick="mobilityRoadEdit('${key}')"><span>${esc(z[key].label)}</span><small>Trocar</small></button>
   </div>`:`<label>${label}<input type="search" data-road-field="${key}" autocomplete="off" maxlength="120"
     onkeydown="if(event.key==='Enter'){event.preventDefault();this.closest('.mobility-road-end').querySelector('[data-road-pick]')?.focus()}"
     oninput="mobilityRoadInput('${key}',this.value)" placeholder="Rua, esquina ou local" value="${esc(z[key+'Text']||'')}"></label>`}
   ${key==='origin'&&!z[key]?`<button type="button" data-road-near class="secondary" ${z.locating?'disabled':''} onclick="mobilityRoadNear()">${z.locating?'Buscando referências…':'Ver referências perto de mim'}</button>`:''}
   <div data-road-list="${key}" aria-live="polite">${key==='origin'&&z.near?'<small>Escolha uma referência de embarque.</small>'+mobilityRoadChoices(key,z.near):
    z[key+'Text']&&!z[key]?mobilityRoadChoices(key,mobilityRoadGraph.find(z[key+'Text'])):''}</div>
  </div>`;
 const result=z.journey,canApply=intent?mobilityDirectLocal(intent):!guest&&r.city===mobilityRoadCity&&mobilityCanFindDriver();
 const preview=result?`<div class="mobility-road-output">
  ${mobilityRoadDiagram(result)}
  <div><small>${mode==='moto'?'MOTO':'CARRO'} · PELAS RUAS</small>
   <strong>${result.km.toLocaleString('pt-BR',{maximumFractionDigits:2})} km</strong>
   <p>Cerca de ${Math.max(1,Math.round(result.km*60/25))} min a 25 km/h.</p>
   <small>Estimativa sem trânsito ao vivo. ${result.gap>5?'Os pontos podem estar a até '+result.gap+' m da via usada. ':''}Confirme o embarque com o motorista.</small>
   ${canApply?'<button class="primary" type="button" onclick="mobilityRoadApply()">Usar este trajeto no pedido</button><small>Confira as referências. O envio exige sua confirmação.</small>':
    '<small>Esta consulta não solicita uma corrida nem confirma disponibilidade.</small>'}
  </div></div>`:'';
 return header+`<div class="mobility-road-body">
  ${guest?`<div class="mobility-dispatch-pair mobility-road-modes" role="group" aria-label="Veículo do trajeto">${['moto','carro'].map(m=>`<button type="button" class="${m===mode?'primary':'secondary'}" aria-pressed="${m===mode}" onclick="mobilityRoadService('${m}')">${m==='moto'?'Moto':'Carro'}</button>`).join('')}</div>`:''}
  ${result?'':'<small>Selecione locais ou busque uma esquina pelas duas ruas. O GPS opcional só sugere referências neste aparelho.</small>'}
  <div class="mobility-dispatch-pair">${field('origin','A · Embarque')}${field('destination','B · Destino')}</div>
  <div data-road-result tabindex="-1" aria-live="polite">${z.note?'<p>'+esc(z.note)+'</p>':''}${preview}</div>
  ${mobilityRoadCredit()}</div>`;
}
function mobilityRoadPanel(){
 const intent=mobilityIntent(),city=intent?'':mobilityDesk.rider.city;
 const z=mobilityDesk.road;
 if(z&&(z.listing!==(intent?.id||'')||z.service!==(intent?.mode||'')))mobilityDesk.road=null;
 return `<div id="mobility-streets" data-road class="mobility-streets" ${!intent&&(city||mobilityDesk.info?.national||mobilityEntryService())&&city!==mobilityRoadCity?'hidden':''}>${mobilityRoadContent()}</div>`;
}
// Do not load the São Gabriel graph for an approach in another region,
// regardless of which city a rider had previously selected.
function mobilityArrivalLocal(row){
 const origin=mobilityDesk.arrival,p=mobilityFreshPosition(row);
 return row?.role==='rider'&&origin?.id===row.id&&[p,origin].every(a=>Number.isFinite(a?.lat)&&Number.isFinite(a?.lon)&&
   a.lon>=-54.416&&a.lon<=-54.246&&a.lat>=-30.416&&a.lat<=-30.264);
}
function mobilityRoadETA(){
 const d=mobilityDesk,row=mobilityRuntime.detail;
 if(!mobilityArrivalLocal(row)||mobilityRoadGraph||d.etaLoading||
  document.visibilityState==='hidden'||!mobilityRoute()||Date.now()-(d.lastETA||0)<60000)return;
 d.etaLoading=true;d.lastETA=Date.now();
 mobilityStreetLoad().then(()=>{
  if(d===mobilityDesk&&d.arrival?.id===row.id&&mobilityRuntime.detail?.id===row.id&&mobilityRoute()&&
    document.visibilityState!=='hidden'&&mobilityFreshPosition(mobilityRuntime.detail))mobilityUpdateMap(mobilityRuntime.detail);
 }).catch(()=>{}).finally(()=>{d.etaLoading=false;});
}

// Local-only, including before registration. Repaint only this panel so a
// notification update cannot erase login, shift or fare inputs.
const mobilityHandset={open:null,busy:false,row:null,message:'',timer:null};
function mobilityHandsetText(row){
 if(!row||Date.now()-row.at>=600000)return 'O resultado fica disponível neste navegador por 10 minutos.';
 const when=new Date(row.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
 const context={visible:'com o TAMÃO visível',hidden:'com o TAMÃO em segundo plano',closed:'sem janela do TAMÃO aberta'};
 const where=Object.hasOwn(context,row.context)?' '+context[row.context]:'';
 switch(row.state){
  case 'waiting':return 'Teste iniciado às '+when+'. Bloqueie a tela agora. Toque no aviso quando ele aparecer.';
  case 'posting':return 'O navegador está preparando o aviso.';
  case 'posted':return 'O navegador aceitou o aviso'+where+'. Ainda falta tocar nele. Se não aparecer, confira as notificações do navegador e da tela de bloqueio.';
  case 'opened':return 'Toque confirmado no teste das '+when+'. O navegador registrou o aviso'+where+'.';
  case 'cancelled':return 'Teste cancelado antes do aviso.';
  default:return 'O teste foi interrompido. Confira a permissão de notificações e tente novamente.';
 }
}
function mobilityHandsetBody(){
 const h=mobilityHandset,row=h.row,waiting=row?.state==='waiting',posting=row?.state==='posting';
 const status=h.message||mobilityHandsetText(row);
 return `<p data-handset-state role="status" tabindex="-1" class="${!h.message&&row?.state==='opened'?'is-confirmed':''}">${esc(status)}</p>
  <div class="mobility-probe-actions">
   <button data-handset-action type="button" class="${waiting?'secondary':'primary'}" ${h.busy||posting?'disabled':''}
    onclick="mobilityHandsetCheck('${waiting?'cancel':'start'}',this)">${waiting?'Cancelar teste':'Testar aviso em 12 segundos'}</button>
   <button type="button" class="secondary" onclick="mobilityHandsetCheck('status',this)" ${h.busy?'disabled':''}>Conferir resultado</button>
  </div>`;
}
function mobilityHandsetPanel(){
 const h=mobilityHandset;
 if(h.open===null)h.open=new URLSearchParams(location.search).get('teste')==='aviso';
 return `<details class="mobility-handset" data-handset ${h.open?'open':''} ontoggle="mobilityHandsetToggle(this)">
  <summary>Testar aviso com a tela bloqueada</summary>
  <p>Sem cadastro ou corrida. Permita a notificação, bloqueie a tela e toque no aviso do TAMÃO. Deixe esta aba aberta durante o teste.</p>
  <div data-handset-result>${mobilityHandsetBody()}</div>
  <small>É um teste local. O envio remoto de chamadas exige um anúncio aprovado e a ativação dos avisos neste aparelho.</small>
 </details>`;
}
function mobilityHandsetPaint(focus=false){
 const panel=document.querySelector?.('[data-handset]');
 if(!panel)return;
 const box=panel.querySelector('[data-handset-result]');
 if(!box)return;
 box.innerHTML=mobilityHandsetBody();
 if(focus){panel.open=true;box.querySelector('[data-handset-state]')?.focus();}
}
function mobilityHandsetToggle(panel){
 if(!panel.isConnected)return;
 const h=mobilityHandset;
 const reopened=h.open===false&&panel.open;
 h.open=panel.open;
 if(h.open&&(!h.checked||reopened))void mobilityHandsetCheck('status');
}
function mobilityHandsetExchange(worker,action,at){
 return new Promise((resolve,reject)=>{
  const pipe=new MessageChannel();
  const done=data=>{clearTimeout(timer);pipe.port1.close();data?.ok?resolve(data):reject(Error('WORKER'));};
  const timer=setTimeout(()=>done(null),4000);
  pipe.port1.onmessage=event=>done(event.data);
  try{worker.postMessage({kind:'mobility_handset',action,at},[pipe.port2]);}
  catch{done(null);}
 });
}
async function mobilityHandsetCheck(action,button,focus=false){
 const h=mobilityHandset;
 if(!mobilityDriverEntry()||!mobilityRoute()||button?.isConnected===false||!['start','cancel','status'].includes(action))return;
 if(focus)h.focus=true;
 if(document.visibilityState==='hidden'||h.busy)return;
 if(action==='start'&&(!button||globalThis.navigator?.userActivation?.isActive===false))return;
 h.busy=true;h.message='';h.checked=true;
 const active=()=>mobilityDriverEntry()&&mobilityRoute()&&document.visibilityState!=='hidden';
 try{
  if(!globalThis.isSecureContext||!globalThis.Notification||!globalThis.navigator?.serviceWorker||
     typeof MessageChannel!=='function'||typeof Notification.requestPermission!=='function')throw Error('UNSUPPORTED');
  if(action==='start'&&Notification.permission==='default')await Notification.requestPermission();
  if(!active())return;
  if(Notification.permission==='denied')throw Error('DENIED');
  if(Notification.permission!=='granted'){
   if(action==='start')throw Error('CLOSED');
   return;
  }
  const reg=await mobilityReadyPushWorker();
  if(!reg?.active||!active())throw Error('WORKER');
  const result=await mobilityHandsetExchange(reg.active,action,h.row?.at);
  h.row=result.row;
  if(action==='start'&&!result.changed&&!['waiting','posting'].includes(h.row?.state))
   h.message='Aguarde 15 segundos desde o último teste para repetir.';
  clearTimeout(h.timer);
  if(['waiting','posting'].includes(h.row?.state)){
   const age=Date.now()-h.row.at;
   h.timer=setTimeout(()=>{if(h.open&&active())void mobilityHandsetCheck('status');},Math.max(1000,(age<13000?13000:31000)-age));
  }else if(h.row){
   h.timer=setTimeout(()=>{
    h.row=null;h.message='';
    if(active())mobilityHandsetPaint();
   },Math.max(0,h.row.at+600000-Date.now()));
  }
 }catch(e){
  h.message=({UNSUPPORTED:'Este navegador não oferece o teste. Use um navegador com suporte a notificações.',
   DENIED:'Notificações bloqueadas. Libere os avisos deste site no navegador e nas configurações do aparelho.',
   CLOSED:'A permissão ficou pendente. Toque em testar quando quiser autorizar o aviso.'})[e?.message]||
   'Não foi possível verificar o teste. Atualize a página e confira se as notificações estão liberadas.';
 }finally{
  h.busy=false;
  if(active()){
   const reread=h.focus&&!focus&&h.row?.state!=='opened';
   const highlight=!!(h.focus||button);
   h.focus=false;
   if(reread)void mobilityHandsetCheck('status',null,true);
   else mobilityHandsetPaint(highlight);
  }
 }
}

// User-initiated device check. It never subscribes, sends a push or creates a ride.
function mobilityAlertDiagnostic(){
 const d=mobilityDesk,s=mobilityRuntime;
 const available=s.pushEnabled&&d.info?.listings?.length;
 return (available?mobilityRemoteProbePanel()+'<button type="button" onclick="mobilityTestDriverAlerts()"'+(s.pushBusy?' disabled':'')+'>Testar apenas o aviso local</button>':'')+
  (d.alertStatus?'<p role="status" data-alert-status>'+esc(d.alertStatus)+'</p>':'');
}
async function mobilityTestDriverAlerts(){
 const d=mobilityDesk,s=mobilityRuntime,valid=mobilityDeskScope(),epoch=s.sessionEpoch,user=s.user?.id;
 const active=()=>valid()&&mobilityRoute()&&document.visibilityState!=='hidden'&&s.pushEnabled&&!!d.info?.listings?.length;
 if(!active()||s.pushBusy)return false;
 s.pushBusy=true;d.alertStatus='Verificando a permissão e o cadastro deste aparelho…';render();
 try{
  if(!globalThis.isSecureContext||globalThis.Notification?.permission!=='granted'){
   d.alertStatus='Libere as notificações deste site nas configurações do navegador para testar.';
   return false;
  }
  const reg=await mobilityReadyPushWorker();
  if(!active())return false;
  if(!reg?.active||!reg.pushManager||typeof reg.showNotification!=='function')throw Error('WORKER');
  const sub=await reg.pushManager.getSubscription();
  if(!active())return false;
  const status=sub?.endpoint&&await mobilityPushApi('status',{endpoint:sub.endpoint},epoch,user);
  if(!active())return false;
  if(status?.active!==true){
   s.pushEnabled=false;s.probe=null;s.probeMessage='';d.alertStatus='Este aparelho não tem cadastro ativo nesta sessão. Cadastre-o de novo para testar.';
   return false;
  }
  const config=await mobilityPushApi('config',{},epoch,user);
  if(!active()||globalThis.Notification?.permission!=='granted')return false;
  const ready=config.available===true&&config.senderEnabled===true&&config.testMode===false&&d.info.push===true;
  await reg.showNotification('TAMÃO · Teste local',{
   body:'Se você recebeu este aviso, seu navegador pode exibir notificações. Nenhuma corrida foi criada.',
   tag:'tamao-mobility-local-check',data:{url:'./?mobility=1#mobility'}
  });
  if(!active())return false;
  d.alertStatus='Teste local solicitado. Confira a área de notificações. '+
   (ready?'O cadastro e o envio estão habilitados.':'O envio remoto para corridas ainda não está liberado.')+
   ' O teste local não comprova a entrega com o aplicativo fechado.';
  return true;
 }catch{
  if(valid())d.alertStatus='Não foi possível verificar os avisos. Confira a conexão e a permissão do navegador.';
  return false;
 }finally{
  if(s.sessionEpoch===epoch&&s.user?.id===user)s.pushBusy=false;
  if(valid()&&mobilityRoute()){
   if(d.alertStatus.startsWith('Verificando'))d.alertStatus='Teste interrompido. Mantenha a tela aberta e tente novamente.';
   render();
  }
 }
}

// A receipt is generated only by a real, requested Web Push test. The device
// posts it to the signed-in registration endpoint. It grants no account access.
function mobilityProbeExchange(reg,clear=''){
 return new Promise(resolve=>{
  if(typeof MessageChannel!=='function'||!reg?.active?.postMessage){resolve(null);return;}
  const pipe=new MessageChannel();
  const done=value=>{clearTimeout(timer);pipe.port1.close();resolve(value);};
  const timer=setTimeout(()=>done(null),2400);
  pipe.port1.onmessage=event=>done(event.data?.ready===true?event.data:null);
  try{reg.active.postMessage(clear?{kind:'mobility_probe_clear',proof:clear}:{kind:'mobility_probe_read'},[pipe.port2]);}
  catch{done(null);}
 });
}
async function mobilityDeviceStatus(reg,sub,epoch,userId){
 const s=mobilityRuntime,valid=()=>s.sessionEpoch===epoch&&s.user?.id===userId;
 const evidence=(await mobilityProbeExchange(reg))?.receipt;
 if(!valid())throw Error('SESSION_CHANGED');
 const payload={endpoint:sub.endpoint};
 if(mobilityId.test(String(evidence?.proof||''))&&['no_window','hidden','visible','unknown'].includes(evidence.context)){
  payload.proof=evidence.proof;payload.context=evidence.context;
 }
 const status=await mobilityPushApi('status',payload,epoch,userId);
 if(!valid())throw Error('SESSION_CHANGED');
 s.probe=status.active===true?status.probe||null:null;
 if(status.received===true&&payload.proof)void mobilityProbeExchange(reg,payload.proof);
 return status;
}
function mobilityProbeText(probe){
 const at=Date.parse(probe?.requestedAt);
 const age=Number.isFinite(at)?Date.now()-at:0;
 switch(probe?.state){
  case 'waiting':return age<20000?'Teste solicitado. Feche todas as janelas do TAMÃO agora, sem sair da conta. Toque no aviso para voltar.':'O horário previsto já passou. Confira o resultado antes de repetir.';
  case 'sending':return 'O provedor está processando o teste. Confira novamente em instantes.';
  case 'accepted':return 'O provedor aceitou o teste. Ainda não há confirmação deste navegador.';
  case 'cancelled':return 'Teste cancelado antes do envio.';
  case 'failed':return 'Não foi possível confirmar o envio. Confira a permissão do navegador e a conexão.';
  case 'expired':return 'O prazo terminou sem confirmação do navegador. Confira as permissões e tente novamente.';
  case 'received':{
   const context={no_window:'sem janela do TAMÃO aberta',hidden:'com o TAMÃO em segundo plano',visible:'com uma janela do TAMÃO visível'};
   const when=Number.isFinite(at)?' de '+mobilityFormatDate(probe.requestedAt):'';
   return 'O navegador recebeu o teste'+when+(Object.hasOwn(context,probe.context)?' '+context[probe.context]:'')+
    '. A exibição na tela também depende das configurações do aparelho.';
  }
  default:return '';
 }
}
async function mobilityRemoteProbe(action){
 const s=mobilityRuntime,d=mobilityDesk,user=s.user?.id,epoch=s.sessionEpoch;
 const same=()=>s.sessionEpoch===epoch&&s.user?.id===user;
 const active=()=>same()&&d===mobilityDesk&&s.pushEnabled&&mobilityRoute()&&document.visibilityState!=='hidden';
 if(!['schedule-test','cancel-test','status'].includes(action)||!user||s.busy||s.pushBusy||!active()||!d.info?.listings?.length)return false;
 s.pushBusy=true;d.alertStatus='';s.probeMessage=action==='schedule-test'?'Preparando teste…':'Conferindo o teste…';render();
 try{
  if(action==='schedule-test'&&globalThis.Notification?.permission!=='granted')throw Error('PERMISSION');
  const reg=await mobilityReadyPushWorker();
  if(!active())return false;
  const sub=await reg.pushManager?.getSubscription();
  if(!active())return false;
  if(!sub?.endpoint){
   s.pushEnabled=false;s.probe=null;s.probeMessage='';
   d.alertStatus='O navegador não tem mais a inscrição. Cadastre novamente este aparelho.';
   return false;
  }
  if(action==='schedule-test'&&!(await mobilityProbeExchange(reg)))throw Error('WORKER');
  if(!active())return false;
  const result=action==='status'?await mobilityDeviceStatus(reg,sub,epoch,user):
   await mobilityPushApi(action,{endpoint:sub.endpoint,...(action==='schedule-test'?{confirm:true}:{})},epoch,user);
  if(!same())return false;
  if(action==='status'&&result.active!==true){
   s.pushEnabled=false;s.probe=null;s.probeMessage='';
   d.alertStatus='Este cadastro expirou. Cadastre novamente o aparelho para testar.';
   return false;
  }
  if(action!=='status'&&(!result.ok||!result.probe))throw Error('INVALID_TEST');
  s.probe=result.probe||null;
  s.probeMessage=s.probe?'':'Nenhum teste recente nesta sessão.';
  return true;
 }catch(e){
  if(!same())return false;
  const messages={
   TEST_COOLDOWN:'Aguarde três minutos entre testes. Confira o resultado da última solicitação.',
   DEVICE_NOT_ELIGIBLE:'Confira o anúncio aprovado e o cadastro deste aparelho na sessão atual.',
   PERMISSION:'Libere as notificações deste site no navegador antes de pedir um teste.',
   WORKER:'O recurso de confirmação ainda não está pronto. Reabra o TAMÃO e confira o armazenamento do navegador.'
  };
  s.probeMessage=messages[e?.message]||'Não foi possível confirmar a operação. Confira o resultado antes de tentar de novo.';
  return false;
 }finally{
  if(same()){
   s.pushBusy=false;
   if(['Preparando teste…','Conferindo o teste…'].includes(s.probeMessage))s.probeMessage='';
   if(mobilityRoute())render();
  }
 }
}
function mobilityRemoteProbePanel(){
 const s=mobilityRuntime,disabled=s.pushBusy?' disabled':'',probe=s.probe;
 const waiting=probe?.state==='waiting'&&Date.now()-Date.parse(probe.requestedAt)<20000;
 const note=s.probeMessage||mobilityProbeText(probe);
 return `<div class="mobility-probe" aria-label="Teste de aviso remoto">
   <h3>Recebo avisos com o TAMÃO fechado?</h3>
   <p>Solicite um aviso só para este aparelho. Depois, feche o TAMÃO sem sair da conta. Abra novamente em até 10 minutos para confirmar a entrega.</p>
   <div class="mobility-probe-actions">
    ${waiting?`<button type="button" class="secondary" onclick="mobilityRemoteProbe('cancel-test')"${disabled}>Cancelar teste</button>`:
     `<button type="button" class="primary" onclick="mobilityRemoteProbe('schedule-test')"${disabled}>Receber teste em 20 segundos</button>`}
    <button type="button" class="secondary" onclick="mobilityRemoteProbe('status')"${disabled}>Conferir resultado</button>
   </div>
   ${note?'<p role="status" tabindex="-1" data-probe-state>'+esc(note)+'</p>':''}
   <small>Um teste a cada 3 minutos. Nenhuma corrida é criada. O teste não ativa o envio automático de chamadas.</small>
  </div>`;
}
globalThis.navigator?.serviceWorker?.addEventListener?.('message',event=>{
 if(!event.source||event.source!==navigator.serviceWorker.controller||!mobilityRoute())return;
 const kind=event.data?.kind;
 if(mobilityDriverEntry()&&['mobility_handset_update','mobility_handset_open'].includes(kind)){
  const open=kind==='mobility_handset_open';
  if(open)mobilityHandset.open=true;
  if(mobilityHandset.open)void mobilityHandsetCheck('status',null,open);
  return;
 }
 if(!mobilityRuntime.user)return;
 if(mobilityDriverEntry()&&(kind==='mobility_open_inbox'||kind==='mobility_inbox_changed')){
  if(kind==='mobility_open_inbox')mobilityDesk.inboxFocus=true;
  void mobilityDriverRefresh('push');
 }
 if(kind==='mobility_probe_ready'&&mobilityRuntime.pushEnabled&&document.visibilityState!=='hidden'){
  void mobilityRemoteProbe('status');
 }
});

