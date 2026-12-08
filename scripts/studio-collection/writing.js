import {controls,el,field,form,message,output,resetOutput,button,toolbar,saveText,splitLines} from './ui.js';
const id=Number(document.body.dataset.studioId),slug=document.body.dataset.studioSlug;
const stop=new Set('a o as os em para por e que um uma uns umas de do da dos das com no na nos nas ao aos à às foi são ser se como mais muito sua seu suas seus pelo pela entre quando sobre também está esse essa isso neste ainda ele ela eles elas uma'.split(' '));
const tokens=text=>(text.toLocaleLowerCase('pt-BR').match(/[\p{L}\d]+/gu)||[]).filter(w=>w.length>2&&!stop.has(w));
const sentences=s=>(s.match(/[^.!?\n]+(?:[.!?]+(?=\s|$)|(?=\n|$))|[^\n]+/g)||[]).map(t=>t.trim()).filter(Boolean);
const upper=s=>s.slice(0,1).toLocaleUpperCase('pt-BR')+s.slice(1);
const end=s=>/[.!?…]$/.test(s.trim())?s.trim():s.trim()+'.';
const specs={
 81:['Assunto da mensagem','Para quem você escreve','O que deseja comunicar','Ação ou retorno esperado'],
 84:['Produto ou serviço','Para quem serve','Características verificáveis','Uso ou benefício informado'],
 85:['Tema da publicação','Público','Detalhe que deseja destacar','Convite ao leitor'],
 86:['Nome ou tratamento do cliente','Pedido recebido','Informação confirmada pela empresa','Próximo passo'],
 88:['Objetivo','Prazo','Recursos disponíveis','Resultado que comprovará a conclusão']
};
function summarize(text,count){
  const parts=sentences(text);if(parts.length<=count)return parts.join(' ');
  const bag=parts.map(tokens),freq=new Map();
  for(const ws of bag)for(const w of new Set(ws))freq.set(w,(freq.get(w)||0)+1);
  const chosen=new Set(),used=new Set();
  while(chosen.size<count){let best=-1,score=-Infinity;
    bag.forEach((words,i)=>{if(chosen.has(i))return;const set=[...new Set(words)];
      const value=set.reduce((sum,w)=>sum+(freq.get(w)||0)*(used.has(w)?.22:1),0)/Math.sqrt(Math.max(1,words.length))+(i===0?.25:0);
      if(value>score){best=i;score=value;}
    });
    chosen.add(best);bag[best].forEach(w=>used.add(w));
  }
  return [...chosen].sort((a,b)=>a-b).map(i=>parts[i]).join(' ');
}
const rules=[
 [/\bconcerteza\b/gi,'com certeza','A locução “com certeza” tem duas palavras.'],
 [/\bexcessão\b/gi,'exceção','A grafia é “exceção”.'],
 [/\bprevilégio\b/gi,'privilégio','A palavra começa com “pri”.'],
 [/\bderrepente\b/gi,'de repente','A locução se escreve separadamente.'],
 [/\bagente vai\b/gi,'a gente vai','Para o sentido de “nós”, escreva “a gente”.'],
 [/\bos cliente\b/gi,'os clientes','O substantivo concorda com o artigo no plural.'],
 [/\bas proposta\b/gi,'as propostas','O substantivo concorda com o artigo no plural.'],
 [/\bmais melhor\b/gi,'melhor','“Melhor” já expressa comparação.'],
 [/\bhouveram problemas\b/gi,'houve problemas','No sentido de existir, “haver” fica no singular.'],
 [/\s+([,;!?])/g,'$1','A pontuação se liga à palavra anterior.'],
 [/(\p{L}{3,})[ \t]+\1\b/giu,'$1','Revise a palavra repetida.'],
 [/[ \t]{2,}/g,' ','Substitua os espaços repetidos por um único espaço.']
];
function proof(text){
  const changes=[];let updated=text;
  for(const [pattern,replacement,reason] of rules){const matches=[...updated.matchAll(pattern)];if(!matches.length)continue;updated=updated.replace(pattern,(found,...args)=>{let result=replacement.replace(/\$1/g,String(args[0]));if(/^\p{Lu}/u.test(found))result=upper(result);return result;});changes.push(reason+' ('+matches.length+'×)');}
  return changes.length?'Texto revisado\n\n'+updated+'\n\nSugestões aplicadas\n'+changes.map(v=>'• '+v).join('\n'):'Nenhuma das regras locais encontrou uma correção no trecho.';
}
function draft(d){
  const [a,b,c,e]=[d.a,d.b,d.c,d.d].map(s=>(s||'').trim());
  if(id===81)return 'Assunto: '+a+'\n\n'+b+',\n\n'+end(upper(c))+'\n\n'+end(upper(e));
  if(id===84)return a+' para '+b+'.\n\n'+end(upper(c))+' '+end(upper(e));
  if(id===85)return ['Versão direta\n'+end(upper(a))+' '+end(upper(c))+' '+end(upper(e)),'Versão em pergunta\n'+b+', o que você procura em '+a+'? '+end(upper(c))+' '+end(upper(e)),'Versão curta\n'+a+' · '+c+'\n'+e].join('\n\n');
  if(id===86)return 'Olá, '+a+'!\n\nRecebemos sua mensagem sobre '+b.replace(/[.!?]+$/,'')+'. '+end(upper(c))+'\n\n'+end(upper(e));
  if(id===88)return 'Objetivo: '+a+'\nPrazo: '+b+'\n\n1. Preparar os recursos: '+c+'.\n2. Escolher a primeira entrega que aproxima você de “'+a+'” e reservar uma data antes de '+b+'.\n3. Executar essa entrega e registrar pendências.\n4. Conferir o resultado com este critério: '+e+'.';
  if(id===82)return proof(d.text.trim());
  if(id===83)return summarize(d.text.trim(),+d.count);
  const raw=splitLines(d.text).flatMap(line=>line.split(/\s*;\s*/)).map(x=>x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
  const unique=[...new Map(raw.map(x=>[x.toLocaleLowerCase('pt-BR'),x])).values()];
  const groups=[[],[],[]];for(const item of unique){const urgent=/\b(urgente|hoje|agora|imediato)\b/i.test(item),dated=/\b(amanhã|segunda|terça|quarta|quinta|sexta|até|prazo)\b|\d{1,2}\/\d{1,2}/i.test(item);groups[urgent?0:dated?1:2].push(item);}
  return groups.map((items,i)=>items.length?['Prioridade imediata','Com prazo indicado','Demais próximos passos'][i]+'\n'+items.map(x=>'☐ '+x).join('\n'):'').filter(Boolean).join('\n\n');
}
let epoch=0;
const {fields,f}=form(async d=>{
 const rev=epoch;if(Object.values(d).some(x=>typeof x==='string'&&!x.trim()))throw Error('Preencha os campos com o conteúdo que deseja usar.');
 let text=draft(d),engine=id===83?'Resumo extrativo local':id===82?'Revisão por regras locais':id===90?'Organização local por prazo e prioridade':'Rascunho por modelo editável';
 if(d.engine==='device'){
  const api=globalThis.LanguageModel;if(!api||await api.availability({expectedOutputs:[{type:'text',languages:['pt']}]})==='unavailable')throw Error('O modelo do dispositivo está indisponível. Selecione a elaboração local.');
  const session=await api.create({expectedOutputs:[{type:'text',languages:['pt']}]});try{text=await session.prompt('Responda em português do Brasil. Tarefa: '+document.querySelector('h1').textContent+'. Use apenas os dados fornecidos e entregue o resultado solicitado. Dados: '+JSON.stringify(Object.fromEntries(Object.entries(d).filter(([k])=>k!=='engine'))));}finally{session.destroy();}
  if(!text.trim())throw Error('O modelo não retornou texto.');engine='Modelo de linguagem do dispositivo';
 }
 if(rev!==epoch)return;const edited=el('textarea',null,{rows:9,'aria-label':'Resultado editável',class:'sc-text'});edited.value=text;
 output(el('p',engine),edited,toolbar(button('Baixar texto',()=>saveText(edited.value,slug+'.txt')),button('Copiar texto',async()=>{try{await navigator.clipboard.writeText(edited.value);message('Texto copiado.');}catch{edited.focus();edited.select();message('Texto selecionado para cópia manual.');}})));message('Resultado pronto para revisar.');
},id===82?'Revisar texto':id===83?'Resumir texto':'Gerar resultado');
if(specs[id])specs[id].forEach((name,i)=>field(fields,'abcd'[i],name,i===2?'textarea':'text',{required:true,maxlength:i===2?2000:300}));
else field(fields,'text',id===90?'Anotações, uma por linha':'Texto em português','textarea',{maxlength:16000,rows:7,required:true});
if(id===83)field(fields,'count','Número máximo de frases','number',{min:1,max:10,value:3,required:true});
if(globalThis.LanguageModel)field(fields,'engine','Método',[['local','Elaboração local'],['device','Modelo do dispositivo (pode exigir download)']]);
if(id===82)fields.append(el('small','A revisão local cobre grafias e concordâncias comuns. Cada sugestão pode ser editada.'));
f.addEventListener('input',()=>{epoch++;resetOutput();});
