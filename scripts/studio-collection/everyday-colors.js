import { el, localImage, makeCanvas } from './ui.js';
import { id, workspace, quantityLabel } from './everyday-ui.js';

function luminosity(values) {
  const [r,g,b] = values.map(n=>{
    const v = n/255;
    return v<=0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4;
  });
  return r*0.2126+g*0.7152+b*0.0722;
}

function swatch(text,background,color) {
  const box = el('p',text);
  box.style.cssText = 'border-radius:12px;padding:1.1rem;font-size:1.1rem;font-weight:650;overflow-wrap:anywhere';
  box.style.backgroundColor = background;
  box.style.color = color;
  return box;
}

async function palette(data) {
  const image = await localImage(data.photo);
  const scale = Math.min(1,240/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas = makeCanvas(Math.max(1,Math.round(image.naturalWidth*scale)),Math.max(1,Math.round(image.naturalHeight*scale)),'Foto analisada');
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const buckets = new Map();
  let visible = 0;
  for (let i=0;i<pixels.length;i+=4) {
    if (pixels[i+3]<128) continue;
    const key = (pixels[i]>>5)*64+(pixels[i+1]>>5)*8+(pixels[i+2]>>5);
    const bucket = buckets.get(key) ?? {count:0,sums:[0,0,0]};
    for (let channel=0;channel<3;channel++) bucket.sums[channel]+=pixels[i+channel];
    bucket.count++;
    buckets.set(key,bucket);
    visible++;
  }
  if (!visible) throw Error('A foto precisa conter pixels visíveis.');
  const dominant = [...buckets.values()].sort((a,b)=>b.count-a.count).slice(0,Number(data.limit));
  const colors = dominant.map(bucket=>{
    const rgb = bucket.sums.map(v=>Math.round(v/bucket.count));
    const code = '#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
    return {code,ink:luminosity(rgb)>0.179?'#000':'#fff',percent:(bucket.count*100/visible).toLocaleString('pt-BR',{maximumFractionDigits:1})};
  });
  const css = ':root {\n'+colors.map((c,i)=>'  --cor-'+(i+1)+': '+c.code+';').join('\n')+'\n}\n';
  return {title:'Paleta com '+quantityLabel(colors.length,'cor','cores'),lines:colors.map(c=>c.code+' · '+c.percent+'% da amostra'),
    preview:[canvas,...colors.map(c=>swatch(c.code,c.code,c.ink))],copy:colors.map(c=>c.code).join('\n'),
    file:{data:css,type:'text/css;charset=utf-8',ext:'css'},
    note:'Tons próximos são agrupados. A paleta mostra as cores mais frequentes na amostra visível.'};
}

function contrast(data) {
  const luminance = hex => luminosity(hex.slice(1).match(/../g).map(pair=>parseInt(pair,16)));
  const a=luminance(data.ink), b=luminance(data.background);
  const ratio = (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
  const result = min => ratio>=min?'atende':'abaixo do mínimo';
  const formatted = (Math.floor(ratio*100)/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  return {title:'Contraste de '+formatted+' para 1',
    lines:['Texto comum · AA '+result(4.5)+' · AAA '+result(7),'Texto grande · AA '+result(3)+' · AAA '+result(4.5),
      'Texto '+data.ink.toUpperCase()+' sobre '+data.background.toUpperCase()],
    preview:[swatch(data.sample.trim()||'Exemplo de texto',data.background,data.ink)],
    note:'Referência WCAG para texto. O tamanho grande começa em 18 pt ou 14 pt em negrito. A avaliação usa o valor completo antes de exibir duas casas.'};
}

if (id===114) {
  const add = workspace('Extrair cores',palette);
  add('photo','Foto ou arte','file',{accept:'image/png,image/jpeg,image/webp',hint:'JPG, PNG ou WebP de até 16 MB.'});
  add('limit','Máximo de cores',['3','5','8','12'],{value:'5'});
}
if (id===115) {
  const add = workspace('Verificar contraste',contrast);
  add('ink','Cor do texto','color',{value:'#124a37'});
  add('background','Cor do fundo','color',{value:'#ffffff'});
  add('sample','Texto para testar','text',{maxlength:180,required:false,value:'Seu próximo projeto'});
}
