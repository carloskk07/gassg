// Commercial provisions, NOT actual tax rates or provider charges.
// Reuse the current reward-policy version and protect the smallest prices.
// Decisions: estimate up to 5% + R$0.10 provider fee; reserve 10% tax,
// 10% refund, at least 5% operational costs and 20% contribution.
// Actual released net, not this estimate, drives benefits.
const bps=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000;
export function buildStudioBundlePolicy(row){
 if(row?.policy_key!=='default'||row.active!==true||!Number.isSafeInteger(row.policy_version)||row.policy_version<1||
 !bps(row.variable_cost_bps)||!bps(row.minimum_contribution_bps)||row.direct_referral_bps!==200)return null;
 const variable=Math.max(500,row.variable_cost_bps),minimum=Math.max(2000,row.minimum_contribution_bps);
 const costs=Object.freeze({providerBps:500,fixed:10,taxBps:1000,refundBps:1000,inviterBps:200,minimum,extra:variable,planner:variable,suite:variable,percentage:true});
 return Object.freeze({version:'bundle-v1-r'+row.policy_version+'-v'+variable+'-m'+minimum,costs,overrides:Object.freeze({}),tiers:Object.freeze([{from:2,bps:200},{from:3,bps:400},{from:5,bps:600},{from:10,bps:800},{from:20,bps:1000}].map(Object.freeze))});
}
export const STUDIO_BUNDLE_TERMS_VERSION='studio-bundle-20261215-v1';
const text='Compra agrupada do TAMÃO Studio. Os preços individuais nos termos de cada produto servem de referência; o valor efetivo de cada item, o desconto e o total são os apresentados nesta cotação. O pagamento é único por Pix, sem renovação automática. Mediante sua autorização, os arquivos são preparados e guardados de forma privada antes da cobrança. Após a confirmação do pagamento, os arquivos preparados podem ser liberados e recuperados na mesma conta por 30 dias contados da confirmação. Os arquivos baixados para uso local podem continuar em uso depois desse prazo. Para cancelamento ou reembolso, contate o atendimento indicado nos termos dos produtos e informe o pedido agrupado. Os direitos legais do consumidor, inclusive o direito de arrependimento quando aplicável, permanecem preservados. As demais condições de cada produto permanecem válidas.';
export async function studioBundleTerms(){
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
 return Object.freeze({version:STUDIO_BUNDLE_TERMS_VERSION,text,sha256});
}
