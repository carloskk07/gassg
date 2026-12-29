import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const growth=read('js/growth.js');
const acquisition=read('js/acquisition.js');
const css=read('css/marketing-premium.css');
new vm.Script(growth,{filename:'growth.js'});
new vm.Script(acquisition,{filename:'acquisition.js'});

const first=growth.indexOf('function sponsorsLanding(){');
const second=growth.indexOf('function merchantsLanding(){',first);
const end=growth.indexOf('\nfunction merchantJoin(){',second);
assert.ok(first>=0&&second>first&&end>second);
const sponsor=read('js/sponsors-premium.js');
const merchant=growth.slice(second,end);
assert.match(growth,/sponsors-premium\.js/);
const sponsorSandbox=vm.createContext({shell:x=>x,globalThis:{
 tamaoAdsPlannerLoad:()=>{},
 tamaoAdsPlannerSection:()=>'<section id="sponsor-real-campaign-form"></section>'
}});
vm.runInContext(sponsor+'\nthis.page=sponsorsLandingPremium;',sponsorSandbox);
const sponsorHtml=sponsorSandbox.page();
const heroEnd=sponsorHtml.indexOf('id="sponsor-pricing"');
assert.ok(heroEnd>0,'Premium commercial story must precede technical budget planner');
const hero=sponsorHtml.slice(0,heroEnd);
assert.ok(!hero.includes('sponsor-intent-quick'),
 'No duplicate choice selector in the sponsor hero');
assert.ok(hero.includes('Sua marca merece')&&sponsorHtml.includes('inventário disponível'),
 'Explain value without promising unproven inventory');
assert.ok(sponsorHtml.includes('sponsor-format-grid'));
assert.ok(sponsorHtml.includes('Publicidade para diferentes momentos'));
assert.ok(sponsorHtml.includes('sponsor-real-campaign-form'));
for(const intent of ['relationship','local']){
  assert.equal(sponsorHtml.split("openSponsorContact('"+intent+"')").length-1,1,
   'Sponsor partnership objectives have one real action: '+intent);
}
assert.ok(sponsorHtml.includes("sponsorJumpTo('sponsor-pricing')") &&
 sponsorHtml.includes('Criar anúncio da minha empresa'),
 'Independent advertiser must go directly to real campaign creation');
assert.equal(sponsorHtml.split('openSponsorContact()').length-1,1,
 'Generic commercial contact must remain available, not duplicated');
assert.ok(sponsorHtml.includes('sponsor-premium-visual'));
assert.ok(sponsorHtml.includes('PUBLICIDADE IDENTIFICADA'));
assert.ok(sponsorHtml.includes('Apresentação ilustrativa, não é anúncio publicado'));
assert.ok(!/resultados garantidos|milhares de clientes garantidos/i.test(sponsorHtml));

// Merchant onboarding starts immediately after commercial proposition,
// without removing the information sections or bypassing internal-only logic.
assert.ok(merchant.indexOf('merchant-landing-premium')>=0);
const conversion=merchant.indexOf('merchant-conversion-start');
assert.ok(conversion>merchant.indexOf('merchant-landing-premium'));
assert.ok(conversion<merchant.indexOf('merchant-v1114-index'));
assert.ok(conversion<merchant.indexOf('merchant-v1114-benefits'));
assert.ok(conversion<merchant.indexOf('id="merchant-margin"'));
assert.equal((merchant.match(/prelaunchMerchantLeadSection\(\)/g)||[]).length,1,
 'existing interest form must render once');
assert.ok(merchant.includes("internalPilot?'':`<section class=\"merchant-conversion-start\""),
 'internal-only mode must never show live interest form');
assert.ok(merchant.includes('openMerchantPortal(true)'),'main CTA opens actual signup');
assert.ok(merchant.includes('const merchantFeeLabel=policyPercent(flex.bps/10000)')&&
 merchant.includes("const verified=globalThis.tamaoMerchantPublicPlans?.status==='ready'"),
 'Merchant pricing must use verified live billing plans, not old referral/reward policy');
assert.ok(merchant.includes('merchant-margin')&&merchant.includes('merchant-how'));
assert.ok(merchant.includes('A liberação das vendas depende da conferência dos dados'));
assert.ok(merchant.includes('O cliente paga diretamente à sua revenda'));

// Progressive disclosure reduces mobile clutter but retains every validation
// and personal-data consent gate. Native <details> works without JS.
const begin=acquisition.indexOf('function prelaunchMerchantLeadSection(){');
const finish=acquisition.indexOf('function openPrelaunchMerchantLead(){',begin);
assert.ok(begin>=0&&finish>begin);
const formFn=acquisition.slice(begin,finish);
const formSandbox=vm.createContext({prelaunchLeadSent:()=>false});
vm.runInContext(formFn+'\nthis.page=prelaunchMerchantLeadSection;',formSandbox);
const form=formSandbox.page();
for(const field of ['partner-business','partner-name','partner-phone',
 'partner-postal','partner-note','partner-consent','partner-submit',
 'partner-website','name="partner-interest"']){
 assert.ok(form.includes(field),'legacy field or guard missing: '+field);
}
assert.ok(form.includes('merchant-lead-form-head'));
const collapsed=form.indexOf('<details class="merchant-lead-options">');
const firstEnd=form.indexOf('</details>',collapsed);
const secondOption=form.indexOf('<details class="merchant-lead-options">',firstEnd+10);
const secondEnd=form.indexOf('</details>',secondOption);
assert.ok(collapsed>0&&firstEnd>collapsed&&secondOption>firstEnd&&secondEnd>secondOption);
assert.ok(form.indexOf('partner-name')>collapsed&&form.indexOf('partner-name')<firstEnd);
assert.ok(form.indexOf('name="partner-interest"')>collapsed&&form.indexOf('name="partner-interest"')<firstEnd);
assert.ok(form.indexOf('partner-postal')>secondOption&&form.indexOf('partner-postal')<secondEnd);
assert.ok(form.indexOf('partner-note')>secondOption&&form.indexOf('partner-note')<secondEnd);
assert.ok(form.indexOf('partner-phone')<collapsed);
assert.ok(form.indexOf('partner-consent')>secondEnd);
assert.ok(!acquisition.includes("if(!interests.length)return prelaunchMerchantFieldError('partner-interest-categories'"),
 'advertiser categories are optional at first contact');
assert.ok(!acquisition.includes("if(contactName.length<2)return prelaunchMerchantFieldError('partner-name'"),
 'personal contact name is optional');
assert.ok(acquisition.includes("if(!consent)return prelaunchMerchantFieldError('partner-consent'"));
assert.ok(acquisition.includes("leadType:'merchant'"),'lead still uses server onboarding');

// Reseller support is a different request from permission to discuss ads.
assert.match(merchant,/tamao_help=revenda&amp;modulo=merchants#contact/);
assert.match(merchant,/<details class="merchant-secondary-lead"><summary>[^<]*publicidade/i);
assert.match(form,/não cadastra a revenda/);
assert.match(form,/apresentar opções de publicidade/);
assert.equal((form.match(/name="partner-interest"/g)||[]).length,6);
assert.doesNotMatch(form,/🔥/);
formSandbox.prelaunchLeadSent=()=>true;
assert.match(formSandbox.page(),/não cria anúncios nem cadastra uma revenda/);
assert.doesNotMatch(formSandbox.page(),/id="partner-phone"/);

// Narrow screens and keyboard navigation must remain supported.
for(const token of ['.merchant-conversion-start','.merchant-lead-options',
 '.sponsor-format-grid','.sponsor-format-grid article button:focus-visible',
 '@media(max-width:620px)','@media(max-width:370px)',
 '@media(prefers-reduced-motion:reduce)']){
 assert.ok(css.includes(token),'missing responsive/accessibility rule '+token);
}
console.log('TAMÃO V1.374 PASS — merchant form first, optional-only collapse, sponsor objective CTA and preserved authorization.');
