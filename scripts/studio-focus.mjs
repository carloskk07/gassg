// All three page generators share this navigation. Keep the editor mounted so
// that switching views retains selections, photographs, files and calculations.
export const focusButton='<button id="ts-focus" type="button" aria-pressed="false" title="Trabalhar só com a ferramenta, sem sair da página" disabled>'+
 '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5"/><circle cx="12" cy="12" r="2.5"/></svg><span>Modo foco</span></button>';

export const focusStyle='<style>'+String.raw`
#ts-focus,.ts-return{display:inline-flex;align-items:center;justify-content:center;gap:7px;color:#103928;background:#ffdb8a;padding:10px 14px;border-radius:12px;border:0;font:750 .89rem/1.2 system-ui,sans-serif;min-height:44px;cursor:pointer;text-decoration:none;box-sizing:border-box}
#ts-focus:hover{background:#ffebbf}
#ts-focus:focus-visible{outline:3px solid #fff;outline-offset:3px}
.ts-return{background:#ecf5ee;color:#11563e;border:1px solid #bcd6c6;margin:0 0 18px}
.ts-return:focus-visible{outline:3px solid #a16006;outline-offset:3px}
#ts-start{scroll-margin-top:14px}
main .ts-trust .ts-modes{display:flex;margin:0;padding:0;border:0;gap:8px 16px;align-items:center;flex-wrap:wrap}
main .ts-trust .ts-guide-link{min-height:44px}
@media(min-width:761px){
 main:has(#ts-focus) :is(.ts-hero,.studio-hero){padding:21px 26px;margin:14px 0;min-height:0}
 main:has(#ts-focus) :is(.ts-hero,.studio-hero) h1{font-size:clamp(1.6rem,3.2vw,2.55rem);margin:4px 0;line-height:1.08}
 main:has(#ts-focus) :is(.studio-hero p:not(.studio-kicker),.ts-hero .lead){font-size:1rem;line-height:1.45;margin:6px 0}
 main:has(#ts-focus) .ts-trust{margin:8px 0 0;gap:6px 15px;align-items:center}
 main:has(#ts-focus) .ts-modes{margin-left:auto}
 main:has(#ts-focus) :is(.studio-layout,.sc-work,.workspace,.composer-grid){margin-top:14px}
}
@media(max-width:760px){
 main:has(#ts-focus) :is(.ts-hero,.studio-hero){display:block;margin:10px 0 12px;padding:15px 17px;border-radius:19px}
 main:has(#ts-focus) :is(.ts-hero,.studio-hero) h1{font-size:clamp(1.38rem,6.5vw,1.9rem);line-height:1.11;letter-spacing:-.04em;margin:4px 0}
 main:has(#ts-focus) :is(.studio-hero p:not(.studio-kicker),.ts-hero .lead){margin:7px 0 9px;font-size:.92rem;line-height:1.37}
 main:has(#ts-focus) :is(.ts-primary-icon,.studio-mark){float:right;width:35px;height:35px;border-radius:11px;margin:0 0 4px 8px}
 main:has(#ts-focus) :is(.ts-primary-icon,.studio-mark) svg{width:22px;height:22px}
 main:has(#ts-focus) .ts-trust{font-size:.77rem;line-height:1.35;gap:5px 11px;margin:8px 0 0}
 main:has(#ts-focus) .ts-modes{width:100%;justify-content:space-between}
 main:has(#ts-focus) .ts-breadcrumb{margin-bottom:10px}
 main:has(#ts-focus) :is(.studio-layout,.sc-work,.workspace,.composer-grid){margin-top:14px}
}
@media(max-width:355px){
 main:has(#ts-focus) :is(.ts-hero,.studio-hero){padding:12px 13px}
 main:has(#ts-focus) .ts-trust{font-size:.73rem;gap:5px 8px}
 main:has(#ts-focus) :is(.studio-kicker,.ts-hero .kicker){font-size:.71rem;letter-spacing:.055em}
 main:has(#ts-focus) :is(.ts-primary-icon,.studio-mark){width:28px;height:28px;margin-left:5px}
 main .ts-trust .ts-modes{gap:4px}#ts-focus{font-size:.8rem;padding:9px 10px}main .ts-trust .ts-guide-link{font-size:.74rem}}
@media(scripting:none){#ts-focus{display:none}}
@media screen{
 body.ts-focused :is(.ts-header,.ts-footer,.crumb,.ts-breadcrumb,.ts-share,.ts-next,.ts-guide,.ts-return,.tp-extra,.tp-return,.tp-contextual,.ts-jump),
 body.ts-focused main:has(#ts-focus) :is(.ts-hero,.studio-hero) :is(.kicker,.lead,.studio-kicker,.studio-context,.studio-mark,.ts-primary-icon,p,.ts-guide-link),
 body.ts-focused main:has(#ts-focus) .ts-trust>span{display:none!important}
 body.ts-focused main:has(#ts-focus){padding-top:8px}
 body.ts-focused main:has(#ts-focus) :is(.ts-hero,.studio-hero){position:sticky;top:0;z-index:6;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 12px 9px 17px;margin:0 0 14px;border-radius:15px;min-height:0;overflow:visible}
 body.ts-focused main:has(#ts-focus) .studio-hero-copy{display:contents}
 body.ts-focused main:has(#ts-focus) :is(.ts-hero,.studio-hero) h1{font-size:clamp(.95rem,2vw,1.2rem);line-height:1.2;letter-spacing:-.02em;margin:0;overflow-wrap:anywhere;min-width:0}
 body.ts-focused main:has(#ts-focus) .ts-trust{margin:0;flex:none;width:auto}
 body.ts-focused main:has(#ts-focus) .ts-trust .ts-modes{display:flex;padding:0;margin:0}
 body.ts-focused main:has(#ts-focus) #ts-focus{font-size:.82rem;padding:9px 11px;white-space:nowrap}
 body.ts-focused :is(input,button,textarea,select,summary,[tabindex],a){scroll-margin-top:110px}
 @media(max-height:480px){body.ts-focused main:has(#ts-focus) :is(.ts-hero,.studio-hero){position:relative}}
}
@media print{#ts-focus,.ts-return,.ts-modes{display:none!important}}
`.replace(/\s+/g,' ').trim()+'</style>';
