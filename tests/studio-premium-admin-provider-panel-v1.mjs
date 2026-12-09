import assert from 'node:assert/strict';
import {mountStudioPremiumAdmin} from '../scripts/studio-premium-admin-ui-candidate.mjs';
// Minimal DOM fixture for event/state contracts; not a visual browser test.
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.handlers={};this.hidden=false;this.disabled=false;this.textContent='';}
 setAttribute(k,v){this[k]=v;}
 append(...children){for(const c of children){c.parent=this;this.children.push(c);}}
 replaceChildren(...children){this.children=[];this.append(...children);}
 addEventListener(k,fn){this.handlers[k]=fn;}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
}
globalThis.document={createElement:tag=>new Element(tag)};
const find=(e,txt)=>e.textContent===txt?e:e.children.map(c=>find(c,txt)).find(Boolean);
const root=new Element('root');let actor={id:'fixture-admin',role:'finance'},calls=[],resolve;
const deps={enabled:true,currentAccount:()=>actor,invoke:async(body,id)=>{calls.push({body,id});return new Promise(ok=>resolve=ok);}};
const closed=mountStudioPremiumAdmin(root,deps);
assert.equal(find(root,'Verificar conta recebedora').parent.hidden,true);await find(root,'Verificar conta recebedora').handlers.click();assert.equal(calls.length,0);closed.dispose();
const view=mountStudioPremiumAdmin(root,{...deps,providerDiagnosticEnabled:true});
try{
 const button=find(root,'Verificar conta recebedora'),status=button.parent.children.at(-1);
 assert.equal(button.parent.hidden,false);assert.equal(calls.length,0);
 const valid={source:'studio_premium_provider_readiness_v1',state:'verified',readOnly:true,moneyMoved:false};
 let pending=button.handlers.click();assert.equal(button.disabled,true);assert.deepEqual(calls[0],{body:{days:1,action:'provider-readiness'},id:'fixture-admin'});await button.handlers.click();assert.equal(calls.length,1);
 resolve(valid);await pending;assert.match(status.textContent,/Identidade da conta confirmada/);
 pending=button.handlers.click();resolve({...valid,token:'fixture'});await pending;assert.match(status.textContent,/Não foi possível/);
 pending=button.handlers.click();actor={id:'another-admin',role:'finance'};view.identityChanged();resolve(valid);await pending;assert.equal(status.textContent,'Verificação ainda não iniciada.');
 actor={id:'another-admin',role:'customer'};view.identityChanged();await button.handlers.click();assert.match(status.textContent,/Acesso restrito/);assert.equal(calls.length,3);
}finally{view.dispose();}
assert.equal(root.children.length,0);
console.log('STUDIO_PREMIUM_ADMIN_PROVIDER_PANEL_OK: explicit opt-in, one request, strict projection, stale-session rejection');
