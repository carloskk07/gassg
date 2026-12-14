// The customer build prefixes this module with a Map of public product names.
// No automatic submission or persistence. Treat URL parameters as untrusted.
export function prepareInterest(){
 const params=new URLSearchParams(location.search);
 const keys=params.getAll('studio_interesse');
 if(location.hash!=='#contact'||params.get('modulo')!=='studio'||params.get('tamao_help')!=='cliente'||
    keys.length!==1||globalThis.tamaoCartRequestDraft||!titles.has(keys[0]))return;
 const button=document.querySelector('#public-request-submit');
 const root=button?.closest('.legal-page');
 const message=root?.querySelector('#public-request-message');
 if(!root||button.disabled||!message||message.value||message===document.activeElement||
    root.querySelector('#public-request-kind')?.value!=='support'||root.querySelector('#public-request-ack')?.checked)return;
 const title=titles.get(keys[0]);
 root.querySelector('.eyebrow').textContent='TAMÃO STUDIO · INTERESSE NO PREMIUM';
 root.querySelector('h1').textContent=title;
 root.querySelector('.legal-lead').textContent='As vendas deste item ainda não abriram. Escolha como receber a resposta e confira a mensagem antes de enviar. Este contato não gera pedido nem cobrança.';
 root.querySelector('.contact-purpose-grid')?.remove();
 message.value='Tenho interesse em comprar este produto do TAMÃO Studio. Gostaria de saber quando estará disponível.\n\n'+title+'\nReferência do produto — '+keys[0];
 button.dataset.studioInterest='1';
}
