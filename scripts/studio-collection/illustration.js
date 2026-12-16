import {el,field,form,message,output,resetOutput,makeCanvas,exportCanvas} from './ui.js';
const scenes=[
 ['praia',/praia|litoral|onda|mar\b|oceano|ilha|beach/,[['#acdfef','#087e9f','#f1cc85'],['#ffcb97','#407990','#d59769']]],
 ['montanha',/montanha|serra|pico|morros?|neve|vale/,[['#a6d4df','#4e7580','#284e45'],['#e3b5a7','#895c7a','#493c63']]],
 ['cidade',/cidade|prédio|loja|rua|urbano|edifício/,[['#ceddeb','#657b90','#364757'],['#feb999','#8f6577','#4f425a']]],
 ['campo',/campo|pampa|fazenda|árvore|floresta|parque|verde|bosque/,[['#b8dbd8','#78a67c','#306455'],['#f2cea8','#a5ab6b','#506c4c']]],
 ['produto',/produto|embalagem|caixa|frasco|presente/,[['#eadbd4','#d58865','#754932'],['#d9e7dc','#84b39a','#375a46']]],
 ['abstrata',/abstrat|forma|geométr|círculo|colorid/,[['#e9e0d4','#d18351','#335e60'],['#dfd6e7','#9b71a0','#515483']]]
];
function rng(text){let seed=2166136261;for(const c of text){seed=Math.imul(seed^c.codePointAt(0),16777619);}return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const {fields,f}=form(d=>{
 const scene=scenes.find(s=>s[0]===d.scene);
 if(!scene||!['day','sunset','night'].includes(d.light)||!['1080x1080','1200x675','800x1200'].includes(d.shape)||!/^([1-9]|[1-9][0-9])$/.test(d.variant))throw Error('Selecione um tema, iluminação, formato e variação válidos.');
 const [w,h]=d.shape.split('x').map(Number),canvas=makeCanvas(w,h,'Fundo gráfico de '+scene[0]),ctx=canvas.getContext('2d'),rand=rng(d.scene+'|'+d.light+'|'+d.variant);
 const night=d.light==='night',sunset=d.light==='sunset',colors=scene[2][sunset?1:0];
 const gradient=ctx.createLinearGradient(0,0,0,h);gradient.addColorStop(0,night?'#192a4d':colors[0]);gradient.addColorStop(1,night?'#54617c':'#fff3d6');ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
 const circle=(x,y,r,fill)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();};
 const poly=(points,fill)=>{ctx.fillStyle=fill;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();};
 if(night){for(let i=0;i<65;i++)circle(rand()*w,rand()*h*.55,1+rand()*2,'#fff6d2');}
 circle(w*(.22+.54*rand()),h*(.16+.16*rand()),Math.min(w,h)*.075,night?'#f3efcf':'#ffde8c');
 for(let layer=0;layer<3;layer++){const base=h*(.5+layer*.16),color=layer?colors[2]:colors[1];
  if(scene[0]==='cidade'){
   const bw=w/(8+layer*3);for(let i=-1;i<16;i++){const top=base-h*(.03+rand()*.22);ctx.fillStyle=color;ctx.fillRect(i*bw,top,bw-3,h-top);ctx.fillStyle=night?'#efcf82':'#d6dace';for(let y=top+12;y<base+50;y+=26)for(let x=i*bw+8;x<(i+1)*bw-10;x+=17)if(rand()>.36)ctx.fillRect(x,y,5,10);}
  }else if(scene[0]==='produto'){if(layer)continue;ctx.fillStyle=colors[1];ctx.fillRect(0,h*.64,w,h*.36);const cx=w/2,cy=h*.37,sw=w*.24,sh=h*.32;poly([[cx-sw,cy],[cx,cy-sh*.32],[cx+sw,cy],[cx,cy+sh*.31]],'#f7d5a1');poly([[cx-sw,cy],[cx,cy+sh*.31],[cx,cy+sh*1.3],[cx-sw,cy+sh]],colors[1]);poly([[cx,cy+sh*.31],[cx+sw,cy],[cx+sw,cy+sh],[cx,cy+sh*1.3]],colors[2]);}
  else if(scene[0]==='abstrata'){for(let j=0;j<8;j++){const x=rand()*w,y=rand()*h,r=(.035+rand()*.15)*Math.min(w,h);if(j%2)circle(x,y,r,color);else poly([[x-r,y+r],[x,y-r],[x+r,y+r]],color);}}
  else{const points=[[0,h],[0,base]],amp=scene[0]==='montanha'?.29:scene[0]==='praia'?.035:.12;for(let i=0;i<=12;i++)points.push([i*w/12,base-rand()*h*amp]);points.push([w,h]);poly(points,scene[0]==='praia'&&layer===2?'#e9c994':color);
   if(scene[0]==='campo'&&layer===1){for(let j=0;j<11;j++){const x=rand()*w,y=base-rand()*h*.035;ctx.fillStyle='#60563b';ctx.fillRect(x,y-20,5,27);circle(x+2,y-27,11+14*rand(),colors[2]);}}}
 }
 output(canvas,el('p','Fundo gráfico procedural · '+scene[0]+' · '+w+' × '+h+' px'),exportCanvas(canvas,'fundo-tamao'));message('Fundo pronto.');
},'Gerar fundo gráfico');
fields.append(el('p','Esta ferramenta cria fundos geométricos a partir de modelos. Não é um gerador de imagens por IA e não interpreta descrições livres, animais, pessoas ou cenas personalizadas.'));
field(fields,'scene','Tema',[['praia','Praia'],['montanha','Montanha'],['cidade','Cidade'],['campo','Campo'],['produto','Composição de produto'],['abstrata','Formas abstratas']]);
field(fields,'light','Iluminação',[['day','Dia'],['sunset','Pôr do sol'],['night','Noite']]);
field(fields,'shape','Formato',[['1080x1080','Quadrado'],['1200x675','Paisagem'],['800x1200','Retrato']]);field(fields,'variant','Variação','number',{min:1,max:99,value:1,step:1,required:true});
f.addEventListener('input',()=>{resetOutput();message('');});f.addEventListener('change',()=>{resetOutput();message('');});
