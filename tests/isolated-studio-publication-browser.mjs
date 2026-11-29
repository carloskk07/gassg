import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {hostedStudioPage} from '../scripts/studio-hosted-public-v1.mjs';
import {startOwnerLocalDemo} from '../scripts/owner-local-demo-server.mjs';

export async function testStudioPublicationBrowser({base,anon,a,b,m,sql,slug,publication}){
 assert.equal(process.env.CI,'true');assert.equal(process.env.TAMAO_DISPOSABLE_STUDIO_EDGE,'1');
 assert.equal(base,'http://127.0.0.1:54321');
 const chrome=execFileSync('bash',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
 const sdkUrl='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js';
 const sdk=execFileSync('curl',['--fail','--silent','--show-error','--location','--retry','3','--connect-timeout','10','--max-time','60',sdkUrl],{maxBuffer:8*1024*1024,timeout:240000});
 assert.equal('sha384-'+createHash('sha384').update(sdk).digest('base64'),'sha384-Rj26LVGvoeRVR6+mwQmFfcR3QOBEwT+ZmuCWpuiqeTzJpCs0ER4ITAWGb4Hiy3Ok');
 // Stage opt-in UI only inside the disposable checkout, after the private
 // browser regression has run. Production code/mirrors remain unchanged.
 const patch=(file,anchor,replacement)=>{const source=fs.readFileSync(file,'utf8');assert.equal(source.split(anchor).length,2,file+' changed');fs.writeFileSync(file,source.replace(anchor,()=>replacement));};
 patch('js/studio-account-portal-candidate.js','const publicationEnabled=false;','const publicationEnabled=true;');
 patch('js/studio-account-route-v1.js','Nesta etapa, nenhuma criação é publicada na internet.','Você pode solicitar a publicação voluntária de uma versão salva, sujeita à análise.');
 fs.writeFileSync('js/studio-moderation-admin-v1.js',fs.readFileSync('scripts/studio-moderation-admin-v1.mjs','utf8').replaceAll("'./studio-document-v1.mjs'","'./studio-document-v1.js'"));
 const hook='      if(couponForm)adminCouponCommercialAfterRender(couponForm);';
 patch('js/bootstrap.js',hook,hook+'\n      globalThis.tamaoStudioAdminSync?.(app);');
 fs.appendFileSync('js/bootstrap.js','\n'+fs.readFileSync('scripts/studio-moderation-admin-portal-v1.js','utf8'));
 const demo=await startOwnerLocalDemo({api:base,anon,customer:a,merchant:b,admin:m});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-studio-browser-'));
 const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
 const child=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update','--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--window-size=1280,900','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
 let ws;
 try{
  let target;
  for(let i=0;i<100&&!target;i++){try{const port=fs.readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split('\n')[0];target=(await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)}).then(r=>r.json())).find(t=>t.type==='page');}catch{}if(!target)await sleep(200);}
  assert.ok(target,'Chrome unavailable');ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('CDP connection timeout')),5000);ws.addEventListener('open',()=>{clearTimeout(timer);ok();},{once:true});ws.addEventListener('error',fail,{once:true});});
  let acceptDialog=true;
  let seq=0;const pending=new Map();
  const send=(method,params={})=>new Promise((ok,fail)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);fail(Error('CDP timeout '+method));},30000);pending.set(id,{ok,fail,timer});ws.send(JSON.stringify({id,method,params}));});
  ws.addEventListener('message',event=>{
   const m=JSON.parse(String(event.data));
   if(m.method==='Page.javascriptDialogOpening')void send('Page.handleJavaScriptDialog',{accept:acceptDialog}).catch(()=>{});
   if(m.method==='Fetch.requestPaused'){
    const req=m.params.request,url=new URL(req.url),requestId=m.params.requestId;
    if(req.url===sdkUrl&&req.method==='GET'){void send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/javascript; charset=utf-8'},{name:'Access-Control-Allow-Origin',value:'*'},{name:'Cache-Control',value:'no-store'}],body:sdk.toString('base64')}).catch(()=>{});return;}
    // No requests to hosted production: fulfill only the exact Studio URL
    // by running the real handler with real disposable Edge reads/writes.
    if(url.origin==='https://tamao.com.br'&&(url.pathname==='/criacao/'+slug+'/'||url.pathname==='/criacao/'+slug+'/denunciar')){
     void (async()=>{
      const response=await hostedStudioPage(new Request(req.url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:req.postData||''}:{})}),{
       readApproved:async slug=>{const r=await publication(null,{action:'view',slug},'');if(r.status===404)return null;if(r.status!==200)throw Error('Local public view failed');return r.data;},
       report:async(slug,snapshotRevision,reason)=>{const r=await publication(null,{action:'report',slug,snapshotRevision,reason},'');if(r.status===404)return null;if(r.status!==200)throw Error('Local report failed');return r.data.accepted===true;}
      });
      await send('Fetch.fulfillRequest',{requestId,responseCode:response.status,responseHeaders:[...response.headers].map(([name,value])=>({name,value})),body:Buffer.from(await response.arrayBuffer()).toString('base64')});
     })().catch(()=>send('Fetch.failRequest',{requestId,errorReason:'Failed'}).catch(()=>{}));return;
    }
    const allowed=url.protocol==='http:'&&url.hostname==='127.0.0.1'&&['4179','4180','4181','54321'].includes(url.port);
    void send(allowed?'Fetch.continueRequest':'Fetch.failRequest',allowed?{requestId}:{requestId,errorReason:'BlockedByClient'}).catch(()=>{});
   }
   const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.fail(Error(m.error.message)):p.ok(m.result);
  });
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error('Studio browser evaluation failed: '+r.exceptionDetails.text);return r.result?.value;};
  async function wait(expression,label){for(let i=0;i<240;i++){try{if(await ev(expression))return;}catch{}await sleep(250);}throw Error('Studio publication browser timeout '+label);}
  const find=label=>'[...document.querySelectorAll("#studio-account-root button")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+')';
  async function click(label){const f=find(label);await wait('!!('+f+')&&!('+f+').disabled&&!('+f+').hidden',label);await ev('('+f+').click()');}
  const contains=t=>'document.querySelector("#studio-account-root")?.innerText.includes('+JSON.stringify(t)+')';
  await send('Page.enable');await send('Runtime.enable');await send('Fetch.enable',{patterns:[{urlPattern:'http*://*',requestStage:'Request'}]});
  const openOwner=async()=>{
   await send('Page.navigate',{url:'http://127.0.0.1:4179/#club'});
   await wait('typeof liveReady==="function"&&liveReady()','customer session');
   assert.equal(await ev('liveRuntime.session.user.id'),a.id);
   await ev("globalThis.CHAMA_PORTAL_ROLE='customer';go('studio')");
   await click('Abrir minha criação');await wait(contains('Criação recuperada.'),'owner load');
   await wait('!!document.querySelector(\"link[href*=public-ux]\")?.sheet && !!document.querySelector(\".studio-intro\")','Studio stylesheet');
   for(const width of [360,1280]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===360});
    await wait('document.documentElement.scrollWidth<=innerWidth+2','Studio responsive width '+width);
    assert.equal(await ev('getComputedStyle(document.querySelector(\".studio-intro\")).display'),'grid');
    assert.ok(await ev('(()=>{const svg=document.querySelector(\".tamao-account-access>summary>svg\");return !svg||svg.getBoundingClientRect().width<=24})()'),'Account icon must not overflow');
   }
   await send('Emulation.clearDeviceMetricsOverride');
  };
  const adminRoot='document.querySelector(\'[aria-label="Moderação TAMÃO Studio"]\')';
  const adminFind=label=>'[...('+adminRoot+'?.querySelectorAll("button")||[])].find(b=>b.textContent.trim()==='+JSON.stringify(label)+')';
  const adminClick=async label=>{const f=adminFind(label);await wait('!!('+f+')&&!('+f+').disabled&&!('+f+').hidden',label);await ev('('+f+').click()');};
  const adminContains=txt=>adminRoot+'?.innerText.includes('+JSON.stringify(txt)+')';
  const openAdmin=async()=>{
   await send('Page.navigate',{url:'http://127.0.0.1:4181/?admin=1#admin'});
   await wait('typeof adminReady==="function"&&adminReady()&&adminRuntime.data?.currentAdmin?.admin_role==="superadmin"','existing superadmin session');
   assert.equal(await ev('adminRuntime.session.user.id'),m.id);
   await ev("globalThis.CHAMA_PORTAL_ROLE='admin';adminSetSection('discovery')");
   await adminClick('Abrir moderação de páginas pessoais');
  };
  await openOwner();
  const submit=find('Enviar para análise');
  await wait('!!('+submit+')','publication control');
  assert.equal(await ev('('+submit+').disabled'),true);
  await ev("document.querySelector('#studio-account-root input[type=checkbox]').click()");
  await click('Enviar para análise');await wait(contains('Criação enviada para análise.'),'submitted');
  assert.equal((await publication(null,{action:'view',slug},'')).status,404);
  await openAdmin();await adminClick('Criações em análise');
  await wait(adminContains('/criacao/'+slug+'/'),'submitted snapshot visible to Admin');
  await adminClick('Aprovar versão');await wait(adminContains('Decisão confirmada.'),'approval confirmed');
  const approved=await publication(null,{action:'view',slug},'');
  assert.equal(approved.status,200);
  const pageUrl='https://tamao.com.br/criacao/'+slug+'/';
  await send('Page.navigate',{url:pageUrl});
  await wait('document.body?.innerText.includes("Denunciar esta página")','hosted approved page');
  await ev("document.querySelector('a[href$=\"/denunciar\"]').click()");
  await wait('!!document.querySelector("form select[name=reason]")','real report form');
  await ev("document.querySelector('select[name=reason]').value='privacy';document.querySelector('button[type=submit]').click()");
  await wait('document.body?.innerText.includes("Denúncia recebida")','browser report confirmation');
  await openAdmin();await adminClick('Denúncias abertas');
  await wait(adminContains('Exposição de dados pessoais'),'reported snapshot');
  await adminClick('Encerrar denúncias');await wait(adminContains('Decisão confirmada.'),'resolution confirmed');
  assert.equal((await publication(null,{action:'view',slug},'')).status,200);
  await openOwner();await wait(contains('Publicada'),'owner approved status');
  assert.equal(await ev('document.querySelector(\".studio-share-panel input\").value'),pageUrl);
  await click('Gerar QR Code');await wait('document.querySelector(\".studio-share-panel canvas\")?.width>0&&!document.querySelector(\".studio-share-panel canvas\").hidden','approved QR');
  assert.ok(await ev('document.querySelector(\".studio-share-panel canvas\").width>=256'));
  assert.equal(await ev('('+find('Baixar QR Code')+').disabled'),false);
  await click('Retirar publicação');await wait(contains('Solicitação de retirada confirmada.'),'withdrawn');
  assert.equal((await publication(null,{action:'view',slug},'')).status,404);
  assert.equal(await ev('document.querySelector(\".studio-share-panel\").hidden'),true);
  assert.equal(await ev('document.querySelector(\".studio-share-panel canvas\").width'),0);
  await send('Page.navigate',{url:pageUrl});
  await wait('document.body?.innerText.includes("Página indisponível")','withdrawn public route');
  console.log('STUDIO_PUBLICATION_BROWSER_OK: real owner and superadmin sessions, actual UI consent, review, hosted browser form and withdrawal through isolated Edge');
 }finally{ws?.close();child.kill('SIGTERM');await Promise.race([new Promise(ok=>child.once('exit',ok)),sleep(2000)]);if(child.exitCode===null)child.kill('SIGKILL');await demo.close();fs.rmSync(dir,{recursive:true,force:true});}
}
