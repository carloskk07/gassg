// Public discovery and new-sale authority share one quality hold registry.
// Do not delete approved terms, delivery specs or previously purchased entitlements.
export const STUDIO_SUSPENDED_SLUGS=Object.freeze(["criar-post","criar-panfleto","criar-cartao-de-visita","criar-banner","criar-convite","criar-logotipo","criar-etiquetas","criar-certificado","criar-anuncio","gerar-imagem","baixar-artes-digitais"]);
const heldKeys=new Set(STUDIO_SUSPENDED_SLUGS.map(slug=>'studio_micro_'+slug.replaceAll('-','_')));
export const studioProductOnQualityHold=key=>heldKeys.has(key);
