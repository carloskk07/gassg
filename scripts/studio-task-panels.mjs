const print={
 id:'print',title:'Quantos pixels preciso para imprimir uma foto?',
 intro:'Multiplique cada medida em centímetros pela resolução em pixels por polegada e divida por 2,54. Arredonde para cima para atingir a resolução mínima solicitada pela gráfica.',
 example:'Para uma foto de 10 × 15 cm a 300 ppi, use pelo menos 1.182 × 1.772 px. Se a gráfica pedir 150 ppi, bastam 591 × 886 px.',
 fields:[['width','Largura (cm)','10'],['height','Altura (cm)','15'],['ppi','Pixels por polegada (ppi)','300','numeric']],
 submit:'Calcular dimensões'
};
const travel={
 id:'travel',title:'Quanto custa a viagem de carro por pessoa?',
 intro:'Divida a distância pelo rendimento do carro e multiplique pelo preço por litro. Some pedágios, estacionamento e outras despesas do percurso inteiro antes de dividir entre as pessoas.',
 example:'Uma viagem de 120 km por trecho, com ida e volta a 12 km/L e litro a R$ 6,25, custa R$ 125,00 em combustível. Com R$ 15,00 de pedágios, o total de R$ 140,00 se divide em duas cotas de R$ 46,67 e uma de R$ 46,66.',
 fields:[['km','Distância (km)','120'],['efficiency','Rendimento (km/L)','12'],['price','Litro (R$)','6,25'],['extras','Extras no total (R$)','15,00'],['count','Pessoas no rateio','3','numeric']],
 submit:'Calcular e dividir'
};
const panels=new Map([['ferramentas/redimensionar-imagem',print],['ferramentas/planejar-viagem',travel]]);
const css=`
.ts-jump{display:inline-flex;align-items:center;gap:6px;font-size:.94rem;min-height:44px;margin:6px 0;text-decoration:underline;text-underline-offset:3px;font-weight:700;color:inherit}.ts-jump:focus-visible{outline:3px solid currentColor;outline-offset:3px}
.ts-helper{scroll-margin-top:20px;box-sizing:border-box;margin:26px 0;padding:clamp(16px,3vw,30px);background:#f4f9f5;color:#183f33;border:1px solid #c7ddd1;border-radius:20px;overflow-wrap:anywhere;line-height:1.55;min-width:0}
.ts-helper h2{margin:0;max-width:36ch;font-size:clamp(1.35rem,3vw,1.8rem);letter-spacing:-.035em;color:#164331;line-height:1.2}
.ts-helper p{font-size:1rem;line-height:1.6;color:#305646;max-width:74ch;margin:12px 0}
.ts-helper .th-grid{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);gap:20px;margin-top:20px}
.ts-helper form{min-width:0;align-content:start;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;background:none;padding:0;border:0}
.ts-helper [hidden]{display:none!important}
.ts-helper label{margin:0;display:flex;flex-direction:column;justify-content:space-between;gap:6px;color:#234939;font-weight:650;font-size:.92rem;line-height:1.4;min-width:0}
.ts-helper input{box-sizing:border-box;min-width:0;max-width:100%;width:100%;padding:10px;background:white;color:#143f30;font:inherit;font-size:1rem;min-height:46px;border:1px solid #85a697;border-radius:10px}
.ts-helper .th-round{grid-column:1/-1;display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:10px}
.ts-helper .th-round input{width:21px;height:21px;min-height:21px;flex-shrink:0;accent-color:#146346}
.ts-helper .th-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;grid-column:1/-1}
.ts-helper button{background:#125d43;color:white;min-height:44px;border:1px solid #125d43;font-size:.92rem;font-weight:700;border-radius:10px;padding:10px 14px;cursor:pointer;white-space:normal}
.ts-helper button:not([type=submit]){background:#fff;color:#125d43;border-color:#b1cebf}
.ts-helper :focus-visible{outline:3px solid #a75e0d;outline-offset:3px}
.ts-helper .th-note{border-radius:14px;background:white;border:1px solid #d1e5d9;padding:18px;min-width:0;align-self:start}
.ts-helper .th-note p{font-size:.94rem;margin:6px 0}
.ts-helper [data-result]:not(:empty){display:grid;gap:8px;border-bottom:1px solid #d1e5d9;padding-bottom:16px;margin-bottom:16px}
.ts-helper [data-result] strong{font-size:clamp(1.38rem,3vw,2rem);letter-spacing:-.04em;line-height:1.2;color:#0b543b}
.ts-helper [data-error=true]{color:#972914}
@media(max-width:760px){.ts-helper .th-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:460px){.ts-helper form{grid-template-columns:minmax(0,1fr)}}
@media print{.ts-helper{display:none!important}}`;
export function withTaskPanel(html,slug){
 const spec=panels.get(slug);
 if(!spec)return html;
 const anchor='<section class="ts-guide"';
 if(html.split(anchor).length!==2)throw Error('Missing guide for '+slug);
 const fields=spec.fields.map(([name,label,value,mode])=>
   '<label>'+label+'<input name="'+name+'" inputmode="'+(mode||'decimal')+'" maxlength="16" autocomplete="off" placeholder="'+value+'" data-value="'+value+'"'+(name==='extras'?'':' required')+'></label>').join('');
 const option=spec===travel?'<label class="th-round"><input type="checkbox" name="roundTrip">Somar uma volta de mesma distância</label>':'';
 const panel='<section id="ts-'+spec.id+'" class="ts-helper" aria-labelledby="th-title"><h2 id="th-title">'+spec.title+'</h2><p>'+spec.intro+'</p>'+
  '<div class="th-grid"><form hidden data-studio-calc="'+spec.id+'">'+fields+option+
  '<div class="th-actions"><button type="submit">'+spec.submit+'</button><button type="button" data-example>Usar exemplo</button><button type="reset">Limpar</button></div></form>'+
  '<div class="th-note"><div data-result aria-live="polite" aria-atomic="true"></div><strong>Exemplo de cálculo</strong><p>'+spec.example+'</p></div></div></section>';
 const jump='<a class="ts-jump" href="#ts-'+spec.id+'">'+(spec===travel?'Calcular custo do carro por pessoa':'Converter centímetros em pixels')+' <span aria-hidden="true">↓</span></a>';
 const trust='<div class="ts-trust"';
 if(html.split(trust).length!==2)throw Error('Missing Studio navigation '+slug);
 return html.replace(trust,jump+trust).replace(anchor,panel+anchor).replace('</head>','<style>'+css+'</style></head>')
  .replace('</body>','<script type="module" src="/ferramentas/task-calculators.js"></script></body>');
}
