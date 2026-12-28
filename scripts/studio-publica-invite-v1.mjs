// Static, local disclosure for supported page editors. No request, login or
// reservation when a visitor looks at the rates. Checkout reads live offers.
import {PUBLICA_TOOLS} from './studio-publica-document-v1.mjs';
import {PUBLICA_PLANS} from '../supabase/functions/_shared/studio-publica-plans-v1.mjs';

const examples={
 'criar-pagina':['seu site','meu-site','Divulgue seu site com um link e um QR Code.'],
 'criar-link-na-bio':['sua bio','meus-links','Atualize seus links sem trocar o endereço na bio.'],
 'criar-vitrine':['sua vitrine','minha-vitrine','Mostre os produtos com fotos e preços em um só link.'],
 'criar-catalogo':['seu catálogo','meu-catalogo','Envie o catálogo com fotos pelo WhatsApp e atualize os produtos no mesmo endereço.'],
 'criar-cardapio':['seu cardápio','meu-cardapio','Imprima o QR Code para as mesas. Você pode mudar fotos e preços sem trocar o código.'],
 'criar-portfolio':['seu portfólio','meu-portfolio','Apresente seus projetos com fotos e use o mesmo link no currículo.'],
 'criar-pagina-evento':['seu evento','meu-evento','Inclua no convite um QR Code para a programação e o local do evento.'],
 'criar-pagina-comercial':['seu negócio','minha-loja','Reúna fotos, ofertas e contato em uma página para seus clientes.'],
 'criar-pagina-recomendacoes':['suas recomendações','minha-lista','Compartilhe a lista com um único link e atualize as recomendações no mesmo endereço.']
};
const amount=plan=>'R$ '+(plan.cents/100).toFixed(2).replace('.',',');
const first=PUBLICA_PLANS[0];
const starting=amount(first)+' por '+first.days+' dias';
const rates=PUBLICA_PLANS.map(p=>'<li><span>'+p.days+' dias</span><strong>'+amount(p)+'</strong></li>').join('');
const style=`<style>
.ts-host,.ts-host-next{min-width:0;max-width:100%;box-sizing:border-box;margin:12px 0 18px;border:1px solid #c9dfd5;border-radius:16px;background:#f4faf6;color:#173d30;overflow-wrap:anywhere;text-align:left;font-size:.92rem;line-height:1.45}
.ts-host>summary{display:flex;align-items:center;gap:12px;padding:13px 15px;cursor:pointer;list-style:none;color:#163f32;font-weight:700}
.ts-host>summary::-webkit-details-marker{display:none}
.ts-host>summary:after{content:"";width:8px;height:8px;flex:none;margin:0 4px 4px auto;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg)}
.ts-host[open]>summary:after{transform:rotate(225deg);margin-bottom:-4px}
.ts-host>summary svg{flex:none;background:#164d3a;color:#f6d895;padding:8px;box-sizing:content-box;border-radius:12px}
.ts-host>summary small,.ts-host-next small{display:block;color:#3c6454;font-size:.85rem;font-weight:500;line-height:1.5}
.ts-host>summary:focus-visible,.ts-host a:focus-visible{outline:3px solid #94651c;outline-offset:2px}
.ts-host-body{padding:0 15px 15px}
.ts-host .ts-host-body p{margin:0 0 9px;font-size:.9rem;color:#284e40}
.ts-host .ts-host-example{font-size:.83rem;color:#476454}
.ts-host .ts-host-rates{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,88px),1fr));gap:6px;padding:0;margin:12px 0;list-style:none}
.ts-host .ts-host-rates li{display:grid;gap:2px;padding:10px 4px;text-align:center;background:#fff;border:1px solid #d4e4da;border-radius:11px;color:#234f40;font-size:.8rem}
.ts-host .ts-host-rates strong{font-size:1rem;color:#133d2f}
.ts-host .ts-host-manage{display:inline-flex;align-items:center;min-height:44px;color:#105c43;font-weight:700;text-decoration:underline;text-underline-offset:3px}
.ts-host-next{padding:14px;display:flex;flex-wrap:wrap;align-items:center;gap:12px;width:100%;margin:12px 0}
.ts-host-next>div{flex:1 1 220px}.ts-host-next>button{flex:1 1 170px;white-space:normal;min-width:0;margin:0}
.ts-host-next:has(#page-publica:disabled){display:none}
body.ts-focused .ts-host,body.ts-focused .ts-host-next>div{display:none}
body.ts-focused .ts-host-next{padding:0;border:0;background:none}
@media print{.ts-host,.ts-host-next{display:none}}
@media(max-width:400px){.ts-host>summary{gap:8px;padding:12px 10px}.ts-host>summary svg{display:none}.ts-host-body{padding:0 10px 10px}.ts-host .ts-host-rates{grid-template-columns:1fr}.ts-host .ts-host-rates li{display:flex;justify-content:space-between;align-items:center;padding:6px 10px}}
</style>`;

export function withHostingOffer(html,path){
 const slug=path.slice('ferramentas/'.length);
 if(!path.startsWith('ferramentas/')||!PUBLICA_TOOLS.includes(slug))return html;
 const [subject,sample,use]=examples[slug];
 const composer=slug==='criar-pagina';
 const label=composer?'composer-editor':'sc-input-title';
 const pos=html.indexOf('<h2 id="'+label+'">');
 const end=html.indexOf('</h2>',pos);
 if(pos<0||end<0||!html.includes('</head>'))throw Error('PUBLICA_EDITOR_ANCHOR '+slug);
 const offer=`<details class="ts-host" id="ts-publica-offer"><summary>
<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.3" ry="9.5"/><path d="M2.5 12h19M4 7h16M4 17h16"/></svg>
<span>Um link para ${subject}<small>Hospedagem opcional · ${starting}</small></span></summary>
<div class="ts-host-body"><p>${use}</p><div class="ts-host-example">Exemplo de endereço<br><bdi>tamao.com.br/publica/${sample}/</bdi></div>
<ul class="ts-host-rates" aria-label="Preços por página">${rates}</ul>
<p>Abra <strong>Conferir página completa</strong> e escolha <strong>Hospedar no TAMÃO</strong>. Entre na conta, escolha o endereço e confira o projeto. A verificação técnica é gratuita.</p>
<p>Na primeira publicação, o Pix confirmado inicia a análise. O prazo começa na aprovação. Em caso de recusa, solicitamos a devolução integral do Pix. Sem renovação automática. O link e o QR Code funcionam enquanto a página estiver no ar.</p>
<p>Criar e baixar o HTML ou o projeto editável continua grátis.</p>
<a class="ts-host-manage" href="/?publica=1#studio" target="_blank" rel="noopener noreferrer">Minhas hospedagens <span aria-hidden="true">↗</span></a></div></details>`;
 const next=action=>`<div class="ts-host-next"><div><strong>Hospedar no TAMÃO</strong><small>Na prévia, confira a página e escolha se quer hospedá-la. A partir de ${starting}.</small></div>${action}</div>`;
 if(composer){
  const anchor=/(<button id="page-publica"[^>]*>Conferir página completa<\/button>)<\/div>/;
  if(!anchor.test(html))throw Error('PUBLICA_COMPOSER_ACTION');
  html=html.replace(anchor,(_,button)=>'</div>'+next(button));
 }
 const template=composer?'':'<template id="ts-publica-next">'+next('')+'</template>';
 return (html.slice(0,end+5)+offer+template+html.slice(end+5)).replace('</head>',style+'</head>');
}
