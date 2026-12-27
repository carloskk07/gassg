// Only the signed-off terms, exact prices and active database gates permit a sale.
export const PUBLICA_PLANS=Object.freeze([
 Object.freeze({key:'studio_publica_30',days:30,cents:290}),
 Object.freeze({key:'studio_publica_90',days:90,cents:690}),
 Object.freeze({key:'studio_publica_365',days:365,cents:2490})
]);
export const publicaPlan=key=>PUBLICA_PLANS.find(p=>p.key===key)||null;
export const publicaAmount=(key,cents)=>!publicaPlan(key)||publicaPlan(key).cents===cents;
export const publicaDescription=key=>publicaPlan(key)?'TAMÃO Studio — hospedagem de página':null;
