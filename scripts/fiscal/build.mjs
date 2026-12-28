import fs from 'node:fs';
import path from 'node:path';
import {STUDIO_HEADER,STUDIO_FOOTER} from '../studio-brand-system.mjs';
import {studioSearchSurface} from '../studio-search-surface-v1.mjs';
import {root,tools,review,sources} from './catalog.mjs';
import {present} from './present.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const href=t=>'/'+root+'/'+(t?t.slug+'/':'');
const icons={
 annual:'M4 4h16v16H4z M4 9h16 M8 2v4 M16 2v4 M8 14l3 3 5-5',
 das:'M4 3h16v18H4z M8 8h8 M8 12h3 M14 16h2 M8 16h2',
 nano:'M3 16h18v-4l-3-6H6l-3 6z M4 12h16 M6 16v3 M18 16v3 M8 9h3',
 rent:'M2 11l10-8 10 8 M5 9v12h14V9 M10 21v-7h4v7',
 invoice:'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6M9 12h3m2 0h1M9 16h6',
 price:'M3 3h9l9 9-9 9-9-9z M8 6a2 2 0 1 0 0 4 2 2 0 1 0 0-4 M11 15l4-4',
 mei:'M4 20V4m0 16h17M8 16v-4m5 4V8m5 8V4',
 cash:'M20 8v11H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h12v3 M4 8h16m0 4h-5a2 2 0 0 0 0 4h5',
 ir:'M5 3h14v18H5z M8 7h8M8 11h1m3 0h1m3 0h.1M8 15h1m3 0h1m3 0h.1M8 18h5'
};
const icon=t=>`<svg viewBox="0 0 24 24" width="27" height="27" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[t.id]}"/></svg>`;
const audience={invoice:'business',price:'business',mei:'mei business',cash:'family',ir:'family mei work',annual:'family work',rent:'family',das:'mei business',nano:'work'};
const task=t=>`<a class="task" data-audience="${audience[t.id]}" href="${href(t)}"><span class="icon">${icon(t)}</span><span><small>${t.tag}</small><strong>${t.task}</strong></span><span aria-hidden="true">↗</span></a>`;
const hub={title:'Reforma tributária 2027 e calculadoras grátis | TAMÃO',heading:'Reforma tributária na prática',description:'Confira IBS e CBS em notas, preços e aluguéis. Simule o cashback, o limite do nanoempreendedor, o teto e o DAS do MEI. Compare também o IRPF de 2027.'};
const refs=keys=>`<section class="refs"><h2>Fontes oficiais</h2><p>Revisão de ${review}. Estas estimativas ajudam a conferir valores. Valide seu caso e eventuais mudanças com a autoridade competente ou um contador.</p>${keys.map(k=>`<a rel="noopener noreferrer" target="_blank" href="${esc(sources[k][1])}">${sources[k][0]} ↗</a>`).join('')}</section>`;
const nav=t=>`<nav class="trail" aria-label="Caminho"><a href="/">Início</a> / <a href="/ferramentas/">Ferramentas</a> / ${t?`<a href="${href()}">Reforma tributária</a> / ${t.short}`:'Reforma tributária'}</nav>`;
const options=[
 ['','Todas','Escolha uma pergunta e confira o cálculo passo a passo.'],
 ['family','Família','Confira o cashback, a receita de aluguéis e o imposto de renda mensal ou anual.'],
 ['work','Autônomo','Se trabalha por conta própria, separe as receitas de transporte e entregas das demais atividades.'],
 ['mei','MEI','Compare a receita bruta com o teto e planeje a reserva para pagar a guia mensal.'],
 ['business','Empresa','Veja em qual regime a empresa está. Para o regime regular, confira a nota antes de atualizar a tabela de preços.']
];
function home(){
 return `<section class="hero home"><div><span class="eyebrow">TAMÃO Studio · Brasil</span><h1>${hub.heading}</h1><p>O que muda na sua nota, no seu preço e no orçamento da casa? Calcule e compare dois cenários sem cadastro.</p></div><aside><b>Quando começa a cobrança?</b><span><em>JAN · FEV</em> Destaque de teste na nota</span><span><em>01 MAR</em> Início previsto de IBS e CBS</span><a href="${sources.comunicado[1]}" rel="noreferrer" target="_blank">Comunicado oficial para 2027 ↗</a></aside></section>
 <section class="choose"><h2>O que você quer conferir?</h2><div id="profiles" role="group" aria-label="Filtrar por perfil" hidden>${options.map(([key,label,hint])=>`<button type="button" aria-pressed="${!key}" data-profile="${key}" data-hint="${hint}">${label}</button>`).join('')}</div>
 <p id="hint" aria-live="polite">${options[0][2]}</p><div class="tasks">${tools.map(task).join('')}</div></section>
 <div class="reading"><section><h2>O que muda em cada conta?</h2>
 <h3>Na hora da compra</h3><p>Primeiro, localize os tributos na nota. Apenas o valor da CBS entra na estimativa do cashback federal de 2027. O desconto pode aparecer na própria conta de um serviço.</p>
 <h3>Na hora de vender</h3><p>O destaque de janeiro e fevereiro é informativo. Para uma venda no regime regular, separe o custo, os créditos já confirmados e as taxas antes de decidir o preço.</p>
 <h3>No fechamento do mês</h3><p>O teto do MEI considera o faturamento do negócio. O contracheque segue as regras do imposto de renda. São cálculos independentes da tributação do consumo.</p>
 <h3>Para quem trabalha por conta própria</h3><p>Separe a receita de corridas e entregas. Para a declaração do imposto de renda, reúna todos os informes do ano, inclusive os de outras fontes.</p></section>${refs(['comunicado','cashback','limite','pf','ir'])}</div>`;
}
function field([name,label,spec,hint='',initial]){
 const attr=`id="f-${name}" data-field="${name}"${hint?' aria-describedby="hint-'+name+'"':''}`;
 const input=typeof spec==='object'?`<select ${attr}>${Object.entries(spec).map(([k,l])=>`<option value="${k}"${k===initial?' selected':''}>${esc(l)}</option>`).join('')}</select>`:
 `<input ${attr} type="text" autocomplete="off" maxlength="20" inputmode="${['people','dependents','units','days'].includes(name)?'numeric':'decimal'}" placeholder="${esc(spec)}">`;
 return `<div class="field${['status','choice','reference','contribution'].includes(name)?' wide':''}"><label for="f-${name}">${esc(label)}</label>${input}${hint?`<small id="hint-${name}">${esc(hint)}</small>`:''}</div>`;
}
function offer(t,store){
 const key='studio_micro_'+t.extra.replaceAll('-','_'),p=store.get(key);
 if(!p)return '';
 const money=(p.cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 return `<aside class="premium" aria-label="Opção Premium"><div><span class="eyebrow">Premium · uso offline</span><h2>${t.bonus}</h2>${t.id==='cash'?'<p><b>O pagamento é opcional e serve apenas para organizar suas contas.</b> A compra não altera o benefício do governo.</p>':''}<p>${t.benefit} Exporte em CSV ou imprima em PDF.</p><p>Incluído nas novas compras do extra <b>${esc(p.title)}</b>. Em Minhas compras, baixe e extraia o ZIP. Abra o HTML e selecione o módulo fiscal. Recuperação por ${p.days} dias.</p></div><div><a class="primary" target="_blank" rel="noopener noreferrer" href="/?pacote=${key}#studio">Ver pacote por ${money} →</a><small>Pix único · sem renovação · abre em outra aba</small></div></aside>`;
}
function toolPage(t,store){
 const sample=present(t.id,Object.fromEntries(t.fields.map(([k],i)=>[k,t.example[i]])));
 return `<header class="top"><span class="eyebrow">${t.tag} · Grátis</span><h1>${t.heading}</h1><p>${t.lead}</p></header>
 <div class="calculator"><form id="fiscal-form" autocomplete="off" data-tool="${t.id}" data-example="${esc(JSON.stringify(t.example))}">
 <div class="bar"><h2>Seus dados</h2><button id="example" type="button">Usar exemplo</button></div><p class="note">${t.note}</p>
 <div id="pinned" tabindex="-1" hidden><b id="previous"></b><small>Altere um ou mais campos e calcule novamente. A comparação fica só nesta página.</small><div><button id="restore" type="button">Voltar ao cenário A</button><button id="unpin" type="button">Encerrar comparação</button></div></div>
 <div class="fields">${t.fields.map(field).join('')}</div>
 <p role="alert" id="feedback" tabindex="-1"></p><div class="actions"><button id="submit" class="primary" type="submit" disabled>${t.action}</button><button id="clear" type="button">Limpar</button></div>
 <small>Os cálculos ficam neste aparelho. Nenhum dado é enviado.</small><noscript><p>Ative o JavaScript para calcular com os seus valores.</p></noscript></form>
 <div class="result"><aside id="initial" hidden><b>Seu resultado aparecerá aqui</b><p>Confira os campos e use o botão de cálculo.</p></aside>
 <section id="answer" aria-label="Resultado" tabindex="-1"><div class="bar"><span class="eyebrow" id="stamp">Exemplo ilustrativo</span>${icon(t)}</div><h2 id="report-label">${sample.label}</h2><strong id="total">${sample.value}</strong><p id="flag">${sample.flag}</p><dl id="details">${sample.rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl><p id="explain">${sample.note}</p>
 <div id="comparison" hidden><b id="change"></b><p id="versus"></p><ul id="differences"></ul></div>
 <div class="actions"><button id="pin" hidden type="button">Comparar cenários</button><button id="print" hidden type="button">Imprimir / PDF</button><button id="copy" type="button">Copiar link</button></div><small role="status" id="copied"></small></section></div></div>
 ${t.id==='das'?'<p class="guide-link"><a href="'+sources.guide[1]+'" target="_blank" rel="noopener noreferrer">Emitir a guia oficial no gov.br ↗</a> · A emissão é gratuita.</p>':''}
 ${offer(t,store)}
 <div class="reading"><section><h2>Como interpretar o cálculo</h2>${t.guide.map(([q,a],i)=>`<details${i?'':' open'}><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>${refs(t.sources)}</div>
 <section><h2>Continue conferindo</h2><div class="tasks">${tools.filter(i=>i!==t).sort((a,b)=>Number(audience[b.id].split(' ').some(x=>audience[t.id].split(' ').includes(x)))-Number(audience[a.id].split(' ').some(x=>audience[t.id].split(' ').includes(x)))).map(task).join('')}</div></section>`;
}
function page(origin,indexing,t,store){
 const canonical=origin+href(t),meta=t||hub;
 const graph=[{'@type':'BreadcrumbList',itemListElement:[['TAMÃO','/'],['Ferramentas','/ferramentas/'],['Reforma tributária',href()],...(t?[[t.short,href(t)]]:[])].map(([name,link],i)=>({'@type':'ListItem',position:i+1,name,item:origin+link}))},
 t?{'@type':'WebApplication',name:t.heading,url:canonical,description:t.description,inLanguage:'pt-BR',operatingSystem:'Web',applicationCategory:'FinanceApplication',isAccessibleForFree:true,offers:{'@type':'Offer',price:0,priceCurrency:'BRL'}}:
 {'@type':'ItemList',name:hub.heading,itemListElement:tools.map((tool,i)=>({'@type':'ListItem',position:i+1,name:tool.heading,url:origin+href(tool)}))}];
 const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(meta.title)}</title><meta name="description" content="${esc(meta.description)}"><meta name="robots" content="${indexing?'index,follow':'noindex,nofollow'}"><link rel="canonical" href="${canonical}"><meta name="theme-color" content="#073e35">
 <link rel="stylesheet" href="/reforma-tributaria/fiscal.css?v=2"><meta property="og:title" content="${esc(meta.title)}"><meta property="og:description" content="${esc(meta.description)}"><meta property="og:url" content="${canonical}"><meta property="og:locale" content="pt_BR"><script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')}</script></head><body>${STUDIO_HEADER}<main>${nav(t)}${t?toolPage(t,store):home()}</main>${STUDIO_FOOTER}<script type="module" src="/reforma-tributaria/page.js?v=2"></script></body></html>`;
 return studioSearchSurface(html,canonical);
}
export function writeFiscal(target,{origin,indexing=false,products=[]}){
 const dir=path.join(target,root),store=new Map(products.map(p=>[p.key,p]));
 fs.mkdirSync(dir,{recursive:true});
 for(const asset of ['page.js','fiscal.css','rules.mjs','present.mjs'])fs.copyFileSync(new URL('./'+asset,import.meta.url),path.join(dir,asset));
 for(const t of [null,...tools]){
  const dest=t?path.join(dir,t.slug):dir;fs.mkdirSync(dest,{recursive:true});
  fs.writeFileSync(path.join(dest,'index.html'),page(origin,indexing,t,store));
 }
 const hubFile=path.join(target,'ferramentas','index.html'),html=fs.readFileSync(hubFile,'utf8');
 const anchor=html.indexOf('</section>',html.indexOf('<section class="ts-hero">'));
 if(anchor<0||!html.includes('<section class="ts-hero">'))throw Error('FISCAL_CATALOG_ANCHOR');
 const directory=`<nav class="tax-nav" id="fiscal-nav" aria-label="Calculadoras tributárias"><a href="${href()}" data-find="reforma tributaria impostos tributos 2027">Reforma tributária ↗</a>${tools.map(t=>`<a href="${href(t)}" data-find="${t.query}">${t.short}</a>`).join('')}</nav>`;
 fs.writeFileSync(hubFile,html.slice(0,anchor+10)+directory+html.slice(anchor+10));
 fs.appendFileSync(path.join(target,'ferramentas','studio.css'),'\n.tax-nav{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;margin:16px 0;padding:14px 18px;background:#e4f4ea;color:#103d33;border-radius:16px}.tax-nav a{color:#105244;font-size:.9rem;line-height:1.5;text-underline-offset:3px;padding:6px 3px}.tax-nav a:first-child{font-weight:800;margin-right:auto}.tax-nav [hidden],.tax-nav[hidden]{display:none}');
}
