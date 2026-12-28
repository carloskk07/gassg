import fs from 'node:fs';
export const STUDIO_BRAND_VERSION='tamao-studio-brand-v1';
const logo='data:image/svg+xml;base64,'+Buffer.from(fs.readFileSync(new URL('../icons/icon.svg',import.meta.url))).toString('base64');
export const STUDIO_HEADER='<header class="ts-header" data-studio-brand="tamao-studio-brand-v1"><div class="ts-wrap ts-header-inner"><a class="ts-logo" href="/" aria-label="TAMÃO, página inicial"><img src="'+logo+'" alt="" width="44" height="44"><span><strong>TAMÃO</strong><small>Studio · Tá na mão.</small></span></a><nav class="ts-nav" aria-label="Navegação TAMÃO"><a href="/ferramentas/">Ferramentas</a><a href="/#studio">Minhas criações</a><a class="ts-home" href="/">Conhecer o TAMÃO <span aria-hidden="true">↗</span></a></nav></div></header>';
export const STUDIO_FOOTER='<footer class="ts-footer"><div class="ts-wrap ts-footer-inner"><div><a class="ts-logo" href="/"><img src="'+logo+'" alt="" width="40" height="40"><span><strong>TAMÃO</strong><small>Studio</small></span></a><p>Seu dia a dia, mais fácil. Tá na mão.</p></div><nav aria-label="Links do rodapé"><a href="/ferramentas/">Todas as ferramentas</a><a href="/#studio">Minhas criações</a><a href="/">Portal TAMÃO</a></nav></div></footer>';
export const STUDIO_TRUST='<div class="ts-trust" aria-label="Benefícios da ferramenta"><span><b aria-hidden="true">✓</b> Gratuito</span><span><b aria-hidden="true">✓</b> Sem cadastro</span><span><b aria-hidden="true">✓</b> No seu navegador</span></div>';
export const STUDIO_BRAND_CSS=`
:root{--ink:#13261f;--muted:#52655b;--green:#0d6b4b;--deep:#0a3e2d;--gold:#f4b63f;--paper:#f7f4ee;--surface:#fffdf8;--border:#e2dfd6;--line:#ebe8df;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
body{background:var(--paper);color:var(--ink);margin:0}
.ts-wrap{width:min(1200px,calc(100% - 48px));margin-inline:auto}
.ts-header{background:var(--surface);border:0;border-bottom:1px solid var(--border)}
.ts-header-inner{display:flex;align-items:center;justify-content:space-between;gap:18px;min-height:84px}
.ts-logo{display:inline-flex;align-items:center;gap:11px;color:var(--ink);text-decoration:none;flex:none;line-height:1}
.ts-logo img{display:block;flex:none}.ts-logo strong{display:block;font-size:27px;letter-spacing:-.065em;font-weight:900}.ts-logo small{display:block;margin-top:5px;font-size:11px;font-weight:650;letter-spacing:0;color:var(--muted)}
.ts-nav{display:flex;align-items:center;justify-content:flex-end;gap:24px;padding:0;margin:0;max-width:none;flex-wrap:wrap}
.ts-nav a,.ts-footer a{font-size:.9rem;font-weight:700;text-decoration:none;color:var(--green)}.ts-nav a:hover,.ts-footer a:hover{text-decoration:underline;text-underline-offset:4px}
.ts-nav .ts-home{color:var(--surface);background:var(--deep);border-radius:10px;padding:11px 15px}
.ts-footer{background:var(--deep);color:#dbeae0;border:0;margin-top:48px;padding:0;max-width:none}
.ts-footer-inner{display:flex;justify-content:space-between;align-items:center;gap:22px;padding-block:30px}.ts-footer .ts-logo,.ts-footer .ts-logo small,.ts-footer a{color:#fffdf8}.ts-footer p{font-size:.9rem;margin:10px 0 0}.ts-footer nav{display:flex;flex-wrap:wrap;gap:18px;max-width:none;padding:0;margin:0}
.ts-hero,.studio-hero{position:relative;isolation:isolate;overflow:hidden;background:radial-gradient(ellipse at 90% 0%,#187351 0%,transparent 55%),linear-gradient(125deg,#092e23,#0a3e2d 72%,#0d6b4b);color:#fffdf8;border-radius:25px;padding:clamp(24px,4vw,48px);box-shadow:0 12px 28px #0a3e2d1b}
.ts-hero{margin:20px 0 22px}.ts-hero h1{font-size:clamp(2.05rem,5vw,3.75rem);line-height:1.04;letter-spacing:-.055em;max-width:850px;margin:12px 0}.ts-hero .kicker{color:#ffdc8d;margin:0}.ts-hero .lead,.studio-hero p{color:#e2eee6;max-width:760px;font-size:1.05rem}
.ts-trust{display:flex;flex-wrap:wrap;gap:9px 20px;margin:20px 0 0;color:#e7f3e9;font-size:.83rem;font-weight:700}.ts-trust span{display:inline-flex;align-items:center;gap:6px}.ts-trust b{color:#f4b63f;font-size:1rem}
.studio-hero-copy .ts-trust{margin-top:16px}.studio-mark{border-color:#ffffff45;color:#ffdc8d;background:#ffffff17}
.studio-panel,.panel{background:var(--surface);border-color:var(--border);border-radius:20px;box-shadow:0 7px 22px #13261f08}
.ts-section{margin:36px 0}.ts-section h2{font-size:clamp(1.6rem,3vw,2.25rem);line-height:1.12;letter-spacing:-.04em;margin-bottom:8px}.ts-section>p{color:var(--muted)}
.ts-search{display:grid;gap:8px;margin:22px 0}.ts-search label{font-weight:750}.ts-search input{box-sizing:border-box;width:100%;max-width:620px;padding:13px 16px;border:1px solid #a4b8ab;border-radius:12px;background:white;color:var(--ink);font:inherit}

.ts-hero .ts-shortcuts{display:grid;gap:7px;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));min-width:0}
.ts-hero .ts-shortcuts[hidden]{display:none!important}
.ts-hero .ts-shortcuts a{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:46px;padding:10px 13px;border-radius:12px;background:#edfaf3;color:#123d2d;text-decoration:none;font-size:.94rem;font-weight:740;line-height:1.25;overflow-wrap:anywhere}
.ts-hero .ts-shortcuts a::after{content:"→";font-size:1.14rem;color:#106849}
.ts-hero .ts-shortcuts a:hover{background:white;text-decoration:underline}
.ts-hero .ts-shortcuts a:focus-visible{outline:3px solid #ffdc8d;outline-offset:2px}
.ts-search input:focus-visible,.ts-nav a:focus-visible,.ts-card:focus-visible,.ts-categories a:focus-visible{outline:3px solid #b78019;outline-offset:3px}
.ts-categories{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 26px}.ts-categories a{border:1px solid #cfddd1;background:#fffdf8;border-radius:100px;padding:8px 13px;color:var(--green);font-weight:720;font-size:.83rem;text-decoration:none}
.ts-group{scroll-margin-top:18px;margin:28px 0}.ts-group h3{font-size:1.18rem;letter-spacing:-.02em;margin:0 0 12px}.ts-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px}
@media screen{.ts-group .ts-art[aria-hidden=true]{content-visibility:auto;contain-intrinsic-size:42px}}
.ts-card{display:flex;flex-direction:column;gap:9px;min-height:185px;box-sizing:border-box;background:var(--surface);border:1px solid var(--border);border-radius:17px;padding:18px;color:var(--ink);text-decoration:none;box-shadow:0 6px 18px #13261f08;overflow-wrap:anywhere}
.ts-card:hover{border-color:#579d7a;box-shadow:0 8px 24px #0d6b4b15}.ts-card-top{display:flex;align-items:center;justify-content:space-between;gap:8px}.ts-art{display:grid;place-items:center;flex:none;width:42px;height:42px;border-radius:12px;background:#e4f0e6;color:#0a3e2d;font-size:1.1rem;font-weight:800}.ts-free{color:#0d6b4b;font-weight:750;font-size:.73rem}.ts-card strong{font-size:1.08rem;line-height:1.25;letter-spacing:-.02em}.ts-card p{font-size:.86rem;color:var(--muted);margin:0;line-height:1.42}.ts-action{margin-top:auto;color:var(--green);font-size:.83rem;font-weight:780}.ts-card[hidden],.ts-group[hidden]{display:none!important}
.ts-related{margin:26px 0;border-top:1px solid var(--border);padding-top:16px}.ts-related h2{font-size:1.12rem;margin:0 0 8px}.ts-related a{display:inline-flex;margin:5px 14px 5px 0;color:var(--green);font-weight:700;font-size:.9rem}
@media(max-width:850px){.ts-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:650px){.ts-wrap{width:calc(100% - 28px)}.ts-header-inner{min-height:70px;flex-wrap:wrap;gap:9px;padding-block:11px}.ts-logo strong{font-size:23px}.ts-logo img{width:38px;height:38px}.ts-nav{gap:12px;justify-content:flex-start}.ts-nav a{font-size:.8rem}.ts-nav .ts-home{display:none}.ts-footer-inner{align-items:flex-start;flex-direction:column}.ts-grid{grid-template-columns:1fr}.ts-card{min-height:0;padding:16px}.ts-hero,.studio-hero{border-radius:20px}.ts-trust{gap:7px 12px}.ts-footer nav{display:flex;gap:12px}.ts-footer{margin-top:28px}}
@media print{.ts-header,.ts-footer,.ts-hero,.ts-trust,.ts-related{display:none!important}}
/* Product experience: above-the-fold discovery and accessible, compact workspaces. */
.ts-hero .ts-search{margin:18px 0 0;max-width:680px;gap:6px}.ts-hero .ts-search label{color:#fffdf8;font-size:.9rem}.ts-hero .ts-search input{max-width:100%;border:1px solid #e4eee7;border-radius:13px;background:#fffdf8;color:#13261f;min-height:48px;box-shadow:0 4px 12px #081c1422}.ts-hero .ts-search small{color:#e0eee4;font-size:.78rem}
.ts-hero:has(.ts-search){padding:clamp(22px,3.3vw,40px)}.ts-hero:has(.ts-search) h1{font-size:clamp(2rem,4vw,3.35rem);margin:8px 0}.ts-hero:has(.ts-search) .lead{margin:0}.ts-hero:has(.ts-search) .ts-trust{margin-top:13px}.ts-hero:has(.ts-search)+.ts-section{margin-top:24px}
.ts-primary-icon{display:inline-grid;place-items:center;width:48px;height:48px;background:#ffffff17;border:1px solid #ffffff45;border-radius:13px;color:#ffdc8d;margin-bottom:12px}.ts-primary-icon svg{width:27px;height:27px}
.ts-art svg{width:25px;height:25px}.studio-mark svg{width:46px;height:46px}.ts-card .ts-free{padding:4px 8px;border-radius:99px;background:#e7f0e7}.ts-card:focus-visible{outline-offset:3px}
.studio-hero{padding:clamp(20px,3vw,36px);gap:clamp(16px,2vw,30px)}.studio-hero h1{font-size:clamp(1.85rem,4vw,3.2rem);letter-spacing:-.047em}.studio-context span:first-child{color:#f5dfab}.studio-hero-copy .ts-trust{margin-top:12px}
.studio-editor .tool-form{gap:16px}.studio-editor .tool-form label{font-size:.9rem}.studio-editor .tool-form input:not([type=checkbox]):not([type=radio]):not([type=range]),.studio-editor .tool-form select,.studio-editor .tool-form textarea{border-radius:11px;padding:10px 12px}.studio-editor .tool-actions{gap:9px}.studio-editor .tool-actions .button{min-height:46px;border-radius:11px}
.studio-editor .tool-result{border:1px solid #c6dfcd;border-left:4px solid #0d6b4b;background:#edf5ec;border-radius:12px;padding:16px;font-size:clamp(1.05rem,2vw,1.35rem);line-height:1.45}.studio-example .sample{border:1px solid #dce6d9;padding:12px;border-radius:10px}.studio-privacy{border-top:3px solid #0d6b4b}
.related{border-top:1px solid var(--border);padding-top:16px;gap:10px}.related a{border:1px solid var(--border);border-radius:12px;padding:12px 14px;background:var(--surface);color:var(--green);max-width:100%;overflow-wrap:anywhere}.related a:hover{border-color:#579d7a}
@media(max-width:460px){.studio-hero{gap:12px}.studio-mark svg{width:29px;height:29px}.studio-hero h1{font-size:clamp(1.65rem,7.5vw,2.1rem)}.studio-editor .tool-form .tool-fields{gap:10px}.studio-editor .tool-form input:not([type=checkbox]):not([type=radio]):not([type=range]),.studio-editor .tool-form select,.studio-editor .tool-form textarea{padding:8px;font-size:1rem}.related a{width:100%}}
@media print{.ts-primary-icon{display:none!important}.studio-editor .tool-result{border:0;background:none;padding:0}}

.ts-empty-search{border:1px solid var(--border);border-radius:18px;background:var(--surface);padding:clamp(18px,4vw,32px);margin:20px 0;text-align:center}.ts-empty-search h3{margin:0 0 8px;font-size:1.2rem}.ts-empty-search p{color:var(--muted);margin:0 auto 16px;max-width:520px}.ts-empty-search button{min-height:44px;border:1px solid var(--green);border-radius:10px;background:var(--green);color:#fffdf8;padding:10px 16px;font:inherit;font-weight:720;cursor:pointer}.ts-empty-search button:focus-visible{outline:3px solid #b78019;outline-offset:3px}.ts-empty-search[hidden],.ts-categories a[hidden]{display:none!important}
.ts-eyebrow{font-weight:800;letter-spacing:.12em;font-size:.72rem;color:var(--green);margin:0 0 7px}
.ts-next,.ts-journeys{margin:36px 0 12px;padding-top:25px;border-top:1px solid var(--border)}
.ts-next-head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;margin-bottom:18px}
.ts-next h2,.ts-journeys h2{font-size:clamp(1.45rem,3vw,2rem);line-height:1.15;letter-spacing:-.035em;margin:5px 0 9px}
.ts-next-head p:not(.ts-eyebrow),.ts-journeys>p:not(.ts-eyebrow){color:var(--muted);font-size:.88rem;margin:0;max-width:720px}
.ts-all{color:var(--green);font-size:.83rem;font-weight:750;flex-shrink:0;text-decoration:underline;text-underline-offset:4px}
.ts-next-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.ts-service-path{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-top:18px;padding:20px;border:1px solid var(--border);border-radius:16px;background:var(--surface)}
.ts-service-path>div{min-width:0}.ts-service-path h3{margin:5px 0 8px;font-size:1.12rem;line-height:1.3}.ts-service-path p:not(.ts-eyebrow){margin:0;color:var(--muted);font-size:.86rem;line-height:1.5;max-width:720px}
@media(max-width:650px){.ts-service-path{flex-direction:column;align-items:flex-start;gap:12px;padding:16px}}
.ts-next-card{display:flex;align-items:flex-start;gap:10px;background:var(--surface);border:1px solid var(--border);border-radius:15px;padding:16px;text-decoration:none;color:var(--ink);min-width:0;box-shadow:0 4px 14px #13261f08}
.ts-next-card strong,.ts-next-card small{display:block;overflow-wrap:anywhere}.ts-next-card strong{font-size:.92rem;line-height:1.35}.ts-next-card small{margin-top:6px;color:var(--muted);font-size:.79rem;line-height:1.4}
.ts-next-card .ts-art{width:35px;height:35px;flex-shrink:0}.ts-next-card .ts-art svg{width:21px;height:21px}.ts-next-arrow{margin-left:auto;color:var(--green);font-weight:780}
.ts-next-card:hover,.ts-journey a:hover{border-color:#579d7a;background:#f4f8f0}.ts-next-card:focus-visible,.ts-journey a:focus-visible,.ts-all:focus-visible{outline:3px solid #b78019;outline-offset:3px}
.ts-journey-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:20px}.ts-journey{padding:20px;border:1px solid var(--border);border-radius:18px;background:var(--surface)}
.ts-journey h3{font-size:1.08rem;margin:0 0 7px}.ts-journey>p{color:var(--muted);font-size:.85rem;margin:0 0 13px}.ts-journey ol{list-style:none;padding:0;margin:0;display:grid;gap:6px}.ts-journey a{display:flex;align-items:center;gap:10px;border:1px solid var(--border);border-radius:10px;padding:8px 10px;min-height:44px;color:var(--green);font-weight:720;text-decoration:none;font-size:.84rem}.ts-journey a>span:nth-child(2){flex:1;min-width:0;overflow-wrap:anywhere}.ts-step-num{display:grid;place-items:center;width:25px;height:25px;flex-shrink:0;border-radius:50%;background:#e4f0e6;font-variant-numeric:tabular-nums}
@media(max-width:900px){.ts-next-grid{grid-template-columns:1fr}.ts-next-card{align-items:center}}
@media(max-width:650px){.ts-next-head{flex-direction:column;align-items:flex-start;gap:10px}.ts-next,.ts-journeys{margin-top:26px}.ts-journey-grid{grid-template-columns:1fr}}
.ts-journey [hidden]{display:none!important}.ts-journey-toggle,.ts-journey-progress button{min-height:44px;padding:8px 12px;border:1px solid var(--border);border-radius:10px;background:var(--surface);color:var(--green);font:inherit;font-size:.84rem;font-weight:700;cursor:pointer}.ts-journey-toggle{margin-top:14px}.ts-journey-progress{display:grid;gap:8px;margin-top:12px}.ts-journey-progress p{margin:0;font-size:.82rem;color:var(--muted)}.ts-journey-progress progress{width:100%;accent-color:var(--green)}.ts-journey-check{display:flex;align-items:center;gap:8px;min-height:44px;padding:4px 8px;font-size:.85rem;color:var(--green)}.ts-journey-check input{width:18px;height:18px;accent-color:var(--green)}.ts-journey button:focus-visible,.ts-journey input:focus-visible{outline:3px solid #b78019;outline-offset:3px}.ts-journey button:disabled{opacity:.55;cursor:default}
.ts-journey-active{border-color:#8db9a5;box-shadow:0 4px 18px rgba(20,108,81,.07)}.ts-journey-active .ts-journey-toggle{background:#146c51;color:white;border-color:#146c51}.ts-journey-progress{border-top:1px solid var(--border);padding-top:14px}.ts-journey-progress progress{height:9px;border:0;border-radius:999px;overflow:hidden;background:#e2ebe5}.ts-journey-progress progress::-webkit-progress-bar{background:#e2ebe5;border-radius:999px}.ts-journey-progress progress::-webkit-progress-value{background:#146c51;border-radius:999px}.ts-journey-progress progress::-moz-progress-bar{background:#146c51}.ts-journey-complete>a{border-color:#82b59a;background:#eef7ef}.ts-journey-complete .ts-step-num{background:#146c51;color:#fff}.ts-journey-finished{border-color:#146c51}.ts-journey-finished .ts-journey-progress [role=status]{font-weight:750;color:#124d36}.ts-journey-progress button{justify-self:start}.ts-journey-check{cursor:pointer}
.ts-journey-remember-label{display:flex;align-items:center;gap:8px;min-height:44px;font-size:.85rem;color:var(--green);cursor:pointer}.ts-journey-remember{width:18px;height:18px;accent-color:var(--green)}
.ts-mission{margin:28px 0;padding:clamp(18px,4vw,32px);border:1px solid #bdd3c6;border-radius:22px;background:var(--surface);box-shadow:0 8px 28px rgba(20,108,81,.06)}.ts-mission h2{margin:6px 0 10px;letter-spacing:-.03em;font-size:clamp(1.4rem,3vw,2rem)}.ts-mission p{color:var(--muted);font-size:.9rem;line-height:1.5}.ts-mission [hidden]{display:none!important}#ts-mission-search{display:grid;gap:8px;margin:18px 0}#ts-mission-search label{font-weight:700}#ts-mission-query{min-width:0;width:100%;box-sizing:border-box;min-height:48px;border:1px solid #9bb9aa;border-radius:12px;padding:12px;font:inherit}#ts-mission-clear{justify-self:start;min-height:44px;padding:8px 12px;border:1px solid var(--border);border-radius:10px;background:var(--surface);color:var(--green);font:inherit;font-weight:700;cursor:pointer}.ts-mission-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.ts-mission-card{border:1px solid var(--border);border-radius:14px;padding:16px;min-width:0}.ts-mission-card h3{font-size:1rem;margin:0}.ts-mission-card details summary{font-weight:700;color:var(--green);cursor:pointer;padding:10px 0}.ts-mission-card ol{padding-left:22px}.ts-mission-card a{color:var(--green);overflow-wrap:anywhere;line-height:1.7}.ts-mission :focus-visible{outline:3px solid #b78019;outline-offset:3px}@media(max-width:650px){.ts-mission-grid{grid-template-columns:1fr}}@media print{.ts-mission{display:none!important}}
@media print{.ts-next,.ts-journeys{display:none!important}}

`;
import {QUICK_RUNTIME} from './studio-quick-estimates.mjs';
export const STUDIO_CATALOG_JS=String.raw`(()=>{'use strict';
const input=document.getElementById('ts-tool-search'),status=document.getElementById('ts-search-status'),empty=document.getElementById('ts-empty-search'),clear=document.getElementById('ts-clear-search');
if(!input||!status||!empty||!clear)return;
const cards=[...document.querySelectorAll('.ts-card')],groups=[...document.querySelectorAll('.ts-group')],links=[...document.querySelectorAll('.ts-categories a')];
const aliases={"unir-pdfs":"juntar combinar mesclar juntar arquivos pdf pdfs","separar-pdf":"dividir extrair recortar paginas pdf cortador cortar divisor documentos documento arquivos separador fragmentar quebrar fragmentador separar separateur pdfs","comprimir-pdf":"diminuir reduzir tamanho arquivo pdf leve otimizar otimizador","converter-imagens-para-pdf":"transformar foto fotos imagem jpg jpeg png em pdf","remover-fundo":"tirar apagar fundo foto imagem transparente removedor plano tira recorte retrato","comprimir-imagem":"diminuir reduzir peso tamanho foto imagem redutor qualidade kb mb","redimensionar-imagem":"mudar tamanho dimensoes largura altura foto pixels ajustar aumentar escala resolucao dimensao fotos imagens cm centimetros 3x4 redimensionamento formatar ajustador resolucion imagen","cortar-imagem":"recortar cortar foto enquadrar enquadramento","converter-imagem":"transformar foto imagem jpg jpeg png webp formato mudar para imagens","editar-fotografia":"editar foto ajustar brilho contraste saturacao","melhorar-resolucao":"aumentar ampliar qualidade nitidez foto resolucao","criar-colagem":"montagem juntar fotos mosaico fazer montagens imagens imagem foto","editar-imagens-em-lote":"varias fotos redimensionar muitas imagens zip massa redimensionamento redimensionador","gerar-link-whatsapp":"zap whats wpp whatsapp link conversa mensagem","gerar-qr-code":"qrcode qr code codigo escanear de link","gerar-codigo-de-barras":"ean13 ean 13 codigo barra etiqueta verificar calculadora digito verificador produto produtos validar gtin conferir lista guardar nome associar cadastrar cadastro gerenciador","criar-curriculo":"cv emprego curriculum curriculo vitae profissional digital","criar-carta-apresentacao":"carta candidatura emprego","gerar-orcamento":"cotacao orcamento cliente proposta valor","gerar-recibo":"comprovante pagamento recebido recibo","calcular-preco-venda":"precificar precificacao cobrar venda custo margem simulador vendas vender","calcular-margem-lucro":"lucro lucratividade margem venda lucros","calcular-desconto":"promocao abatimento desconto oferta descontos","calcular-combustivel":"gasolina diesel alcool etanol viagem gasto combustivel","calcular-consumo-energia-eletrica":"conta luz eletricidade kwh energia gasto aparelho kilowatt kilowatts quilowatt quilowatts hora horas dia mes mensal diaria custo medir medicao eletrodomestico eletrodomesticos watt watts eletrico","calcular-consumo-gas":"botijao gas cozinha consumo duracao gasto preco encanado canalizado medidor leitura leituras metros cubicos m3 m³ tarifa conta glp p13","calcular-quantidade-revestimento":"piso azulejo revestimento obra ceramica metros material materiais construcao m2 quadrado","calcular-churrasco":"carne pessoas convidados churrasco quantidade adultos criancas","criar-cardapio":"menu restaurante lanchonete pratos digital virtual editar reabrir salvar fotos","criar-link-na-bio":"bio instagram links perfil","criar-cartao-digital":"cartao contato digital apresentacao visita virtual card whatsapp personalizado cartoes","criar-cartao-de-visita":"cartao visita impresso contato","criar-logotipo":"logo logomarca marca identidade","criar-post":"arte postagem instagram facebook redes sociais","criar-panfleto":"flyer folheto divulgacao impresso","criar-banner":"capa faixa banner","criar-legenda":"caption legenda instagram postagem legendas fotos foto modelo","planejar-conteudo":"calendario editorial redes sociais publicacoes","organizar-tarefas":"afazeres checklist atividades lista","organizar-lista-de-compras":"mercado supermercado lista compras","controlar-contas":"boletos vencimentos contas pagar","planejar-orcamento-familiar":"financas familia gastos domesticos","controlar-estoque":"inventario mercadorias entradas saidas saldo","gerenciar-clientes":"crm cadastro contatos clientes","organizar-agenda":"horarios compromissos agenda criar sistema montar","criar-formulario":"questionario perguntas respostas formulario","criar-pesquisa-satisfacao":"feedback pesquisa clientes avaliacao","traduzir-texto":"traducao ingles espanhol portugues","revisar-texto":"corrigir ortografia gramatica erros texto revisao textos","resumir-documento":"resumo sintetizar texto resumos","baixar-planilhas":"excel xlsx planilha modelo","criar-vitrine":"loja vitrine produtos mostrar","criar-portfolio":"portfolio trabalhos projetos digital virtual editar reabrir salvar fotos","criar-pagina-evento":"pagina festa evento informacoes digital convite","gerar-senha":"password senha segura aleatoria","calcular-custo-por-quilometro":"custo km rodado frete quilometragem transporte combustivel por quilometro","calcular-porcentagem":"percentual percentagem porcento calcular por cento","gerar-marca-dagua":"watermark marca dagua assinatura foto texto","contar-palavras":"quantas palavras contagem caracteres letras linhas contabilizar textos","converter-unidades":"medida medidas metros centimetros milhas quilos libras celsius fahrenheit conversao unidade transformacao mt","gerar-listas":"lista numerada marcadores checklist topicos list creator maker","organizar-texto":"limpar texto remover duplicatas espacos ordenar linhas alfabetica","criar-calendario":"calendario mensal mes datas imprimir personalizado","criar-proposta-comercial":"proposta comercial prestacao servicos escopo cliente","editar-documento":"editor documento redigir escrever imprimir texto html textos","planejar-estudos":"cronograma estudo estudar prova rotina semanal","registrar-despesas-veiculo":"gastos carro manutencao abastecimento despesas automovel","planejar-viagem":"roteiro turistico viagem itinerario custos destino criar","organizar-evento":"planejar festa convidados tarefas despesas evento","organizar-calendario-familiar":"agenda familia compromissos familiares calendario mensal cronograma cronogramas","controlar-metas":"objetivos pessoais progresso metas acompanhar","criar-convite":"convite festa aniversario casamento evento imagem","criar-etiquetas":"rotulo etiquetas produto impressao tamanho","criar-certificado":"certificado curso participacao diploma imprimir","criar-anuncio":"publicidade propaganda oferta promocao anuncio arte","criar-catalogo":"catalogo produtos colecao precos fotos digital virtual catalogos","criar-pagina-comercial":"site negocio empresa pagina comercial ofertas contato","criar-pagina-recomendacoes":"lista recomendacoes links sugestoes pessoais","criar-pagina":"site pessoal pagina profissional html projeto web paginas criar maker personalizada personalizado crear disena","registrar-vendas":"registro vendas faturamento itens quantidades","gerenciar-despesas":"controle gastos custos despesas categoria","controlar-receitas":"entradas dinheiro recebimentos receitas","emitir-ordem-servico":"os ordem servico atendimento reparo imprimir","gerenciar-entregas":"pedidos entregas delivery enderecos acompanhamento","controlar-fidelidade":"fidelizacao clientes beneficios retorno programa","assistente-escrita":"redigir mensagem escrever rascunho texto","gerar-descricao-comercial":"descricao produto texto comercial beneficio venda","assistente-atendimento":"responder cliente atendimento respostas duvidas","assistente-planejamento":"plano acao objetivo etapas prazo","gerar-imagem":"ilustracao desenho composicao tematica arte procedural","assistente-produtividade":"prioridades acoes anotações tarefas prazos","explorar-produtos-digitais":"biblioteca produtos digitais materiais arquivos gratuitos","baixar-modelos-documentos":"template modelo documento editavel baixar","baixar-artes-digitais":"arte vetorial svg arquivo editavel baixar","materiais-educativos":"atividade escolar exercicios gabarito imprimir","servicos-remotos":"buscar profissional remoto perfil servicos","trabalhos-pontuais":"trabalho pontual oportunidade convite escopo proposta","contribuicoes-remuneradas":"chamada proposta contribuicao remuneracao criterios","indicacoes-comerciais":"indicar recomendacao comercial rede regras indicacoes","prosperidade-coletiva":"fundo coletivo rede regulamento beneficios registros","dividir-conta":"divisao rachar dividir restaurante bar gorjeta taxa servico amigos rateio pessoas calculadora despesas","comparar-embalagens":"preco quilo litro kg grama supermercado custo ml pacote barato unidade quantidade","ajustar-receita":"porcoes ingredientes culinaria cozinha medidas fracao bolo aumentar diminuir rendimento","regra-de-tres":"proporcao razao direta inversa proporcional regra de 3","calcular-valor-hora":"hora trabalhada valor hora freelancer servico custo mensal quanto cobrar","calcular-ponto-equilibrio":"lucro vendas cobrir custos fixos margem contribuicao minimo break even","ratear-desconto":"distribuir desconto proporcional carrinho produtos cupom compras centavos","contar-dias":"quantos dias intervalo datas corridos uteis contar diferenca calcular periodo","calcular-prazo":"vencimento entrega somar subtrair dias uteis corridos feriados prazo data","somar-horas":"jornada trabalho turno horas minutos intervalo ponto banco de horas","calcular-idade":"anos meses aniversario nascimento idade hoje dias vida calculadora","criar-contato-vcf":"vcf vcard salvar contato agenda celular telefone cartao contato","criar-evento-ics":"ics ical lembrete compromisso calendario agenda evento convite reuniao","extrair-paleta":"cor cores foto imagem paleta amostras hex hexadecimal css rgb","verificar-contraste":"contraste acessibilidade cores wcag aa aaa texto fundo leitura teste de","gerar-link-utm":"utm rastrear campanhas marketing origem link url analytics midia criador gerar endereco","remover-duplicados":"deletar repetidas limpar remover duplicatas lista unicos linhas repeticoes","comparar-listas":"listas intersecao diferencas comuns exclusivos cruzar comparar nomes"};
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const stop=new Set('a o as os um uma uns umas de do da dos das em no na nos nas para pra por com e como quero preciso gostaria fazer usar online gratis gratuita gratuitas gratuito meu minha meus minhas favor'.split(' '));
// The slug supplies the verb even when the tool is called "Gerador" or
// "Compressor". Keep the nouns so a request for a receipt stays specific.
const create='criar gerar montar preparar emitir produzir'.split(' ');
const goals={
 'calcular-churrasco':'custo gasto quilos kg',
 'calcular-consumo-energia-eletrica':'tabela',
 'calcular-combustivel':'combustibil combustible',
 'criar-link-na-bio':'colocar adicionar incluir',
 'criar-anuncio':'vender mais divulgar',
 'criar-vitrine':'vender mais divulgar',
 'criar-post':'vender mais divulgar',
 'criar-pagina-comercial':'vender mais divulgar',
 'comprimir-pdf':'compactar encolher',
 'comprimir-imagem':'compactar encolher',
 'unir-pdfs':'agrupar anexar',
 'separar-pdf':'desmembrar explodir',
 'melhorar-resolucao':'melhorar qualidade nitidez aumentar',
 'calcular-preco-venda':'definir preco produto',
 'criar-curriculo':'arrumar trabalho procurar vaga'
};
const extras=new Map(Array.from(document.querySelectorAll('#tp-extra option[data-product]'),o=>[o.value,o.dataset.name]));
const shortcuts=document.getElementById('ts-shortcuts');
const groupIndex=groups.map(node=>({node,cards:[...node.querySelectorAll('.ts-card')]}));
const byId=new Map(groupIndex.map(g=>[g.node.id,g]));
const categories=links.map(link=>({link,group:byId.get(link.getAttribute('href').slice(1)),label:link.textContent.replace(/\s*·\s*\d+\s*$/,'')}));
// Normalize everyday phrasing without saving searches or copying numbers into URLs.
// Preserve identifiers such as EAN-13, 3x4 and the number in "regra de 3".
const forms=new Map(Object.entries({
 crie:'criar',criacao:'criar',cria:'criar',criador:'criar',criadora:'criar',gerador:'gerar',geradora:'gerar',
 calculo:'calcular',calculos:'calcular',redimencionar:'redimensionar',electrica:'eletrica',electrico:'eletrico',
 sites:'site',cartoes:'cartao',faca:'fazer',imagen:'imagem',imagenes:'imagens',paginas:'pagina',resolucion:'resolucao'
}));
function searchTerms(value){
 const text=normalize(value)
  .replace(/^(?:tem que idade|qual (?:a )?minha idade|quantos anos (?:eu )?tenho)$/,'idade')
  .replace(/^quais (?:sao )?as melhores (?:opcoes|ferramentas)(?: de teste)? (?:gratuit[oa]s? )?para /,'')
  .replace(/\b(?:app|aplicativo|programa|ferramenta) (?=.)/g,' ')
  .replace(/\bsites? (?:(?:que faz|para|pra|de) |(?=(?:colagem|montagem|curriculo|redimensionar|removedor)\b))/g,' ')
  .replace(/\b(?:tu|una|un) (?=pagina web\b)/g,' ')
  .replace(/\b(?:quanto custa|quanto vou gastar)\b/g,' ')
  .replace(/\bkw h\b/g,'kwh')
  .replace(/\bconso kwh\b/g,'consumo kwh')
  .replace(/\b\d+(?: \d+)? ?(?=(?:kwh|pessoas|adultos|convidados|criancas|kb|mb)\b)/g,' ')
  .replace(/\b(?:seu|sua|seus|suas|proprio|propria)\b/g,' ');
 return [...new Set(text.split(/\s+/).map(w=>forms.get(w)||w).filter(w=>w&&!stop.has(w)))];
}
// The unfiltered groups, labels and counts already exist in the public HTML.
let index;
function searchIndex(){
 return index??=cards.map(card=>{
 const href=card.getAttribute('href')||'';
 const slug=href.split('/').filter(Boolean).pop();
 const verb=slug.split('-')[0];
 const verbs=create.includes(verb)?create.join(' '):'';
 const hay=normalize([slug,card.textContent,aliases[slug],goals[slug],verbs,extras.get(slug)].join(' '));
 const label=card.querySelector('strong').textContent.trim();
 const title=normalize(label+' '+slug);
 const terms=[...new Set(hay.split(' '))];
 return {card,slug,href,label,terms,exact:searchTerms(label).join(' '),tokens:new Set(terms),titles:new Set(title.split(' ')),path:new Set(slug.split('-').filter(t=>!stop.has(t)))};
 });
}
function rank(entry,words,key){
 if(key&&entry.exact===key)return Number.MAX_SAFE_INTEGER;
 let score=0;
 for(const word of words){
  if(entry.titles.has(word))score+=14;
  else if(entry.tokens.has(word))score+=6;
  else if(entry.terms.some(term=>term.startsWith(word)))score+=1;
  else return -1;
 }
 // Prefer the simple page builder for "site", keeping commercial pages discoverable.
 if(words.includes('site')&&entry.slug==='criar-pagina')score+=9;
 if(words.includes('tamanho')&&entry.slug==='redimensionar-imagem')score+=10;
 if(words.includes('agenda')&&entry.slug==='organizar-agenda')score+=10;
 if(words.length&&words.every(word=>entry.path.has(word)))score+=16-entry.path.size;
 return score;
}
function hide(node,value){if(node.hidden!==value)node.hidden=value;}
function label(node,value){if(node.textContent!==value)node.textContent=value;}
let lastQuery,previousLinks='',single=null;
${QUICK_RUNTIME}
function filter(){
 const rawQuery=quick.refresh()||input.value;
 const words=searchTerms(rawQuery);
 // "das" is normally a stop word. Preserve the acronym when searching for the MEI guide.
 if(/^(?:das|(?:valor |guia |calcular |calculadora |emitir |boleto |quanto (?:custa |e ))(?:do )?das)(?: |$)/.test(normalize(rawQuery))||words.includes('mei')&&normalize(rawQuery).split(' ').includes('das'))words.push('das');

 const key=words.join(' ');
 if(key===lastQuery)return;
 lastQuery=key;
 if(!words.length&&!index){label(status,cards.length+' ferramentas encontradas');return;}
 const results=[];
 for(const entry of searchIndex()){
   const score=rank(entry,words,key);
   const matched=score>=0;
  hide(entry.card,!matched);
   if(matched)results.push({entry,score});
 }
 for(const group of groupIndex){
  group.count=group.cards.reduce((n,c)=>n+Number(!c.hidden),0);
  hide(group.node,!group.count);
 }
 for(const {link,group,label:name} of categories){
  if(!group)continue;
  hide(link,!group.count);
  label(link,name+' · '+group.count);
 }
 const fiscal=document.getElementById('fiscal-nav');
 let matches=[];
 if(fiscal?.querySelectorAll){
  const topics=words.filter(w=>/^(?:das|simei|pgmei|cesta|ncm|supermercado|arroz|feijao|fator|fs12|pgdas|rbt12|fornecedores?|creditos?|nanoempreendedor|nano|autonomos?|motorista|entregador|corridas|entregas|aluguel|alugueis|imovel|imoveis|locacao|arrendamento|locador|irrf|holerite|contracheque|restituicao|simplificado|declaracao|fontes|ajuste|dependentes|cadunico|cashback)$/.test(w));
  const tax=words.includes('fator')?['fator']:words.includes('simples')&&(words.length===1||words.some(w=>['nacional','das','imposto','rbt12'].includes(w)))?['simples','das']:topics.length?topics:words.includes('imposto')&&words.includes('renda')?['ir']:
   words.filter(w=>/^(?:reforma|tributaria|impostos?|tributos?|ibs|cbs|iva|mei|ir|irpf|cnpj)$/.test(w));
  if(tax.includes('das')&&!words.includes('simples'))tax.push('mei');
  if(tax.includes('mei')&&words.some(w=>['limite','teto','faturamento'].includes(w)))tax.push('teto');
  if((tax.includes('ir')||tax.includes('irpf'))&&words.includes('2027'))tax.push('2027');
  for(const link of fiscal.querySelectorAll('a[data-find]')){
   const keys=link.dataset.find.split(' ');
   const found=tax.length&&tax.every(w=>keys.includes(w.replace(/^impostos$/,'imposto'))||keys.includes(w));
   hide(link,!!words.length&&!found);if(found)matches.push(link);
  }
  hide(fiscal,!!words.length&&!matches.length);
 }
 const count=results.length+matches.length;
  single=count===1&&words.length?(matches[0]||results[0].entry.card):null;
 hide(empty,count!==0);
 label(status,count===0?'Nenhuma ferramenta encontrada':count===1?'1 ferramenta encontrada':count+' ferramentas encontradas');
 if(!shortcuts)return;
 const top=words.length?results.sort((a,b)=>b.score-a.score)
  .map(result=>result.entry).filter(entry=>/^\/ferramentas\/[a-z0-9-]+\/$/.test(entry.href)).slice(0,3):[];
 const signature=top.map(t=>t.href).join('|');
 if(signature===previousLinks)return;
 previousLinks=signature;
 shortcuts.replaceChildren(...top.map(t=>{
  const a=document.createElement('a');
  a.href=t.href;a.textContent=t.label;
  return a;
 }));
 hide(shortcuts,!top.length);
}
function reset(){input.value='';filter();input.focus();}
input.addEventListener('input',filter);
input.addEventListener('keydown',event=>{
 if(event.isComposing||event.keyCode===229)return;
 if(event.key==='Escape'&&input.value){event.preventDefault();reset();}
 if(event.key==='Enter'&&!event.repeat&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey){
  filter();
   if(quick.focus()){event.preventDefault();return;}
  if(single){event.preventDefault();single.click();}
 }
});
clear.addEventListener('click',reset);
window.addEventListener('pageshow',filter);
filter();
})();`.replace(/^[ \t]*\/\/[^\n]*\n/gm,'');
