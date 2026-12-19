// Local editorial production; no posting, scheduling service or commercial entitlement.
import {STUDIO_CAMPAIGN_PROFILES,STUDIO_CAMPAIGN_STYLES,renderStudioCampaign} from './studio-campaign-factory-candidate-v1.mjs';
import {renderStudioCampaignBrowserFiles} from './studio-campaign-png-browser-candidate-v1.mjs';
import {studioBrandProfile} from './studio-brand-kit-candidate-v1.mjs';
import {packageStudioVerifiedLocalFiles} from './studio-local-integrity-candidate-v1.mjs';
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const find=id=>STUDIO_CAMPAIGN_PROFILES.find(p=>p.id===id);
const themes=Object.freeze([
 ['Apresentação',null,null,null],
 ['Descoberta','Conheça nossas opções',null,'Solicite informações'],
 ['Atendimento','Como podemos ajudar?', 'Conte o que você precisa e consulte as opções.','Fale conosco'],
 ['Planejamento','Planeje com antecedência',null,'Consulte condições'],
 ['Escolha','Encontre a opção para você','Converse sobre suas preferências e necessidades.','Conheça as opções'],
 ['Informação','Tem alguma dúvida?','Consulte informações, condições e disponibilidade.','Envie sua dúvida'],
 ['Relacionamento','Vamos conversar?',null,'Entre em contato']
].map(Object.freeze));
function dateAt(start,offset){if(typeof start!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(start)||start<'1900-01-01'||start>'2100-12-31')throw Error('INVALID_DATE');const date=new Date(start+'T00:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==start)throw Error('INVALID_DATE');date.setUTCDate(date.getUTCDate()+offset);const s=date.toISOString().slice(0,10);if(s>'2100-12-31')throw Error('DATE_LIMIT');return s;}
export function createStudioEditorialPlan({id,start,days}={}){
 const p=find(id);if(!p||![7,30].includes(days))throw Error('INVALID_PLAN');dateAt(start,days-1);
 return Object.freeze({id,start,days,rows:Object.freeze(Array.from({length:days},(_,i)=>{const [theme,h,d,c]=themes[i%themes.length];return Object.freeze({date:dateAt(start,i),theme,headline:h||p.suggestion[0],detail:d||p.suggestion[1],cta:c||p.suggestion[2],style:STUDIO_CAMPAIGN_STYLES[i%3]});}))});
}
const safeTheme=s=>{if(typeof s!=='string'||!s.trim()||s.length>50||/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(s))throw Error('INVALID_THEME');return s;};
function validate(input){
 if(!exact(input,['brand','plan'])||!exact(input.plan,['id','start','days','rows']))throw Error('INVALID_INPUT');
 const p=find(input.plan.id),{start,days,rows}=input.plan;if(!p||![7,30].includes(days)||!Array.isArray(rows)||rows.length!==days)throw Error('INVALID_PLAN');
 const b=studioBrandProfile(input.brand),brand=Object.freeze(Object.fromEntries(['name','initials','tagline','primary','accent','contact'].map(k=>[k,b[k]])));
 const selected=rows.map((r,i)=>{if(!exact(r,['date','theme','headline','detail','cta','style'])||r.date!==dateAt(start,i))throw Error('INVALID_ROW_DATE');safeTheme(r.theme);const campaign=Object.freeze({id:p.id,brand,headline:r.headline,detail:r.detail,cta:r.cta,style:r.style});const rendered=renderStudioCampaign(campaign);return Object.freeze({row:Object.freeze({...r}),campaign,rendered});});
 return {profile:p,brand,selected,start,days};
}
const quote=s=>'"'+(/^[\s\uFEFF]*[=+\-@]/u.test(s)?"'"+s:s).replace(/"/g,'""')+'"';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function calendar(v,selected){
 const csv='\uFEFF'+[['Data','Tema','Título','Mensagem','Chamada','Estilo','Legenda'],...selected.map(({row:r,rendered})=>[r.date,r.theme,r.headline,r.detail,r.cta,r.style,rendered.copy])].map(r=>r.map(quote).join(';')).join('\r\n')+'\r\n';
 const cards=selected.map(({row:r})=>'<article><p class="date">'+esc(r.date.split('-').reverse().join('/'))+' · '+esc(r.theme)+'</p><h2>'+esc(r.headline)+'</h2><p>'+esc(r.detail)+'</p><strong>'+esc(r.cta)+'</strong><p class="date">Estilo: '+esc(r.style)+'</p></article>').join('');
 const b=studioBrandProfile(v.brand);
 const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;"><title>Calendário editorial</title><style>*{box-sizing:border-box}body{margin:0;background:#f3f7f4;color:#172e24;font:15px/1.5 system-ui}main{max-width:1100px;padding:20px;margin:auto}header{padding:25px;background:'+b.primary+';color:'+b.primaryInk+';border-bottom:6px solid '+b.accent+';border-radius:16px}h1{margin:6px 0;font-size:clamp(24px,4vw,38px)}section{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));margin-top:18px}article{padding:16px;border:1px solid #d3e2d8;border-radius:12px;background:white;overflow-wrap:anywhere}h2{font-size:19px;margin:5px 0}.date{font-size:13px;color:#496159}@media print{@page{size:A4;margin:12mm}body{background:white}main{padding:0}article{break-inside:avoid}}</style></head><body><main><header><p>'+esc(b.name)+' · TAMÃO STUDIO</p><h1>Calendário editorial</h1><p>'+esc(v.profile.title)+' · '+selected.length+' dias</p></header><p>Planejamento para revisão manual. Confira disponibilidade, afirmações e condições antes de publicar; nenhum conteúdo foi agendado ou publicado automaticamente.</p><section>'+cards+'</section></main></body></html>';
 return {csv,html};
}
export function renderStudioEditorialCalendar(input){const v=validate(input);return Object.freeze({...calendar(v,v.selected),days:v.days,weeks:Math.ceil(v.days/7)});}
export async function packageStudioEditorialWeek(input,{week=1,includePng=false}={}){
 if(!Number.isInteger(week)||typeof includePng!=='boolean')throw Error('INVALID_WEEK');
 const v=validate(input);if(week<1||week>Math.ceil(v.days/7))throw Error('INVALID_WEEK');
 const rows=v.selected.slice((week-1)*7,week*7),cal=calendar(v,rows),assets=[{name:'calendario.html',blob:new Blob([cal.html],{type:'text/html;charset=utf-8'})},{name:'calendario.csv',blob:new Blob([cal.csv],{type:'text/csv;charset=utf-8'})}];
 let size=assets.reduce((s,a)=>s+a.blob.size,0);
 for(const r of rows){const files=includePng?(await renderStudioCampaignBrowserFiles(r.campaign,{includePng:true})).assets:r.rendered.assets.map(a=>({name:a.name,blob:new Blob([a.content],{type:a.mime})}));for(const f of files){size+=f.blob.size;if(size>32_000_000)throw Error('DELIVERY_SIZE_LIMIT');assets.push({name:r.row.date+'-'+f.name,blob:f.blob});}}
 const result=await packageStudioVerifiedLocalFiles(assets);return Object.freeze({...result,name:'tamao-editorial-'+v.profile.id+'-'+rows[0].row.date+'.zip',days:rows.length,week});
}
