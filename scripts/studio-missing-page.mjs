import {STUDIO_HEADER,STUDIO_FOOTER} from './studio-brand-system.mjs';

// A nested Cloudflare Pages error document keeps the storefront's SPA fallback
// available elsewhere. Do not echo the requested path, parameters or form data.
export function missingStudioPage(){
 return `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,follow"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'">
<title>Ferramenta não encontrada | TAMÃO Studio</title>
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/ferramentas/studio.css">
<style>
.missing{width:min(780px,92%);margin:clamp(24px,7vw,78px) auto}
.missing section{background:#fff;border:1px solid #d9e6df;border-radius:24px;padding:clamp(20px,5vw,48px);color:#16392c}
.missing h1{font-size:clamp(1.8rem,5vw,3rem);letter-spacing:-.04em;line-height:1.1;margin:16px 0}
.missing p{max-width:54ch;line-height:1.6;color:#395848}
.missing nav{display:flex;gap:8px 16px;flex-wrap:wrap;margin-top:24px}
.missing a{display:inline-flex;align-items:center;min-height:44px;font-weight:700;color:#106246;text-decoration:underline}
.missing .primary{background:#105c43;color:white;border-radius:12px;padding:12px 18px;text-decoration:none}
.missing a:focus-visible{outline:3px solid #a55811;outline-offset:4px}
</style></head><body>${STUDIO_HEADER}
<main class="missing" data-studio-missing="v1"><section>
<strong>TAMÃO Studio · 404</strong><h1>Ferramenta não encontrada</h1>
<p>O endereço pode estar incompleto ou ter mudado. Procure pelo nome da ferramenta ou pelo que você quer fazer.</p>
<nav aria-label="Continuar no Studio">
<a class="primary" href="/ferramentas/">Buscar no catálogo</a>
<a href="/ferramentas/unir-pdfs/">Unir PDFs</a><a href="/ferramentas/redimensionar-imagem/">Ajustar imagem</a>
<a href="/ferramentas/gerar-qr-code/">Gerar QR Code</a>
</nav></section></main>${STUDIO_FOOTER}</body></html>`;
}
