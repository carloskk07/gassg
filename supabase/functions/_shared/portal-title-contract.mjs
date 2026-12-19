export const OFFICIAL_CUSTOMER_TITLE='TAMÃO | Compras locais, serviços e ferramentas gratuitas';
export function hasExactPortalTitle(html,expected){
 const head=String(html).match(/<head(?:\s[^>]*)?>[\s\S]*?<\/head>/i)?.[0];
 const titles=[...(head||'').matchAll(/<title\b[^>]*>([^<]*)<\/title>/gi)];
 return titles.length===1&&titles[0][1].trim()===expected;
}
