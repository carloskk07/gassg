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
function proof(text,enabled=null){
  const changes=[];let updated=text;
  for(const [index,[pattern,replacement,reason]] of rules.entries()){
    if(enabled&&!enabled.has(index))continue;
    const matches=[...updated.matchAll(pattern)];if(!matches.length)continue;
    const examples=[];
    updated=updated.replace(pattern,(found,...args)=>{
      let result=replacement.replace(/\$1/g,String(args[0]));
      if(/^\p{Lu}/u.test(found))result=upper(result);
      if(/^\p{Lu}[\p{Lu}\s]+$/u.test(found))result=result.toLocaleUpperCase('pt-BR');
      if(examples.length<3)examples.push({before:found,after:result});
      return result;
    });
    changes.push({index,reason,count:matches.length,examples});
  }
  return {text:updated,changes};
}
// Distinct, editable formats use only the supplied facts, never fabricated offers or promises.
function communicationVariants(d){
 const [a,b,c,e]=[d.a,d.b,d.c,d.d].map(s=>(s||'').trim());
 const clean=t=>t.replace(/[.!?…,;:]+$/u,'').trim();
 const greeting=t=>/^(olá|oi|bom dia|boa tarde|boa noite)(?=$|[\s,!.?:;])/iu.test(t)?clean(t)+',':'Olá, '+clean(t)+'!';
 const sentence=t=>end(upper(t));
 if(id===81)return [
  {label:'E-mail',text:'Assunto: '+a+'\n\n'+greeting(b)+'\n\n'+sentence(c)+'\n\n'+sentence(e)},
  {label:'WhatsApp',text:greeting(b)+'\n'+sentence(c)+'\n'+sentence(e)},
  {label:'Comunicado',text:clean(a)+'\n\nDestinatário: '+clean(b)+'\n'+sentence(c)+'\n\nRetorno esperado: '+sentence(e)}
 ];
 if(id===84)return [
  {label:'Descrição completa',text:clean(a)+'\n\nPara '+clean(b)+'.\n'+sentence(c)+'\n'+sentence(e)},
  {label:'Vitrine',text:clean(a)+' — '+clean(b)+'\n'+sentence(c)+'\n'+sentence(e)},
  {label:'Ficha objetiva',text:clean(a)+'\n\nPúblico: '+clean(b)+'\nCaracterísticas: '+sentence(c)+'\nUso ou benefício: '+sentence(e)}
 ];
 if(id===85)return [
  {label:'Publicação direta',text:clean(a)+'\n\n'+sentence(c)+'\n\n'+sentence(e)},
  {label:'Para o público',text:clean(a)+'\n\nPara '+clean(b)+':\n'+sentence(c)+'\n\n'+sentence(e)},
  {label:'Story / legenda curta',text:clean(a)+'\n'+sentence(c)+'\n'+sentence(e)}
 ];
 if(id===86)return [
  {label:'WhatsApp',text:greeting(a)+'\nSobre '+clean(b)+':\n'+sentence(c)+'\n'+sentence(e)},
  {label:'E-mail',text:'Assunto: Retorno sobre '+clean(b)+'\n\n'+greeting(a)+'\n\n'+sentence(c)+'\n\n'+sentence(e)},
  {label:'Registro do atendimento',text:'Cliente: '+clean(a)+'\nSolicitação: '+clean(b)+'\n\nInformação confirmada: '+sentence(c)+'\nPróximo passo: '+sentence(e)}
 ];
 return [];
}
// Preserve the original line for output. Match accents on a normalized copy so
// JavaScript word boundaries work for "amanhã", "até", "terça" and "sábado".
function taskGroup(item){
  const words=item.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu,'')
    .replace(/\b(?:sem\s+(?:urgencia|pressa|prazo)|nao\s+(?:(?:e|eh|tem|ha)\s+)?(?:para\s+)?(?:urgente|urgencia|imediat[oa]|hoje|agora|prazo))\b/g,' ')
    .replace(/\b(?:segunda\s+via|ate\s+agora)\b/g,' ');
  if(/\b(?:urgente|urgencia|hoje|agora|imediat[oa])\b/.test(words))return 0;
  if(/\b(?:amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|prazo)\b|\bate\s+(?:as\s+)?\d{1,2}(?:h(?:\d{2})?|:\d{2})?(?![\w/])/.test(words))return 1;
  for(const [,d,m,y] of words.matchAll(/(?:^|[^\w/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\w/])/g)){
    const year=!y?2000:y.length===2?2000+Number(y):Number(y);
    const date=new Date(Date.UTC(year,Number(m)-1,Number(d)));
    if(date.getUTCFullYear()===year&&date.getUTCMonth()===Number(m)-1&&date.getUTCDate()===Number(d))return 1;
  }
  return 2;
}
function draft(d){
  const [a,b,c,e]=[d.a,d.b,d.c,d.d].map(s=>(s||'').trim());
  if(id===81)return 'Assunto: '+a+'\n\n'+b+',\n\n'+end(upper(c))+'\n\n'+end(upper(e));
  if(id===84)return a+' para '+b+'.\n\n'+end(upper(c))+' '+end(upper(e));
  if(id===85)return ['Versão direta\n'+end(upper(a))+' '+end(upper(c))+' '+end(upper(e)),'Versão em pergunta\n'+b+', o que você procura em '+a+'? '+end(upper(c))+' '+end(upper(e)),'Versão curta\n'+a+' · '+c+'\n'+e].join('\n\n');
  if(id===86)return 'Olá, '+a+'!\n\nRecebemos sua mensagem sobre '+b.replace(/[.!?]+$/,'')+'. '+end(upper(c))+'\n\n'+end(upper(e));
  if(id===88)return 'Objetivo: '+a+'\nPrazo: '+b+'\n\n1. Preparar os recursos: '+c+'.\n2. Escolher a primeira entrega que aproxima você de “'+a+'” e reservar uma data antes de '+b+'.\n3. Executar essa entrega e registrar pendências.\n4. Conferir o resultado com este critério: '+e+'.';
  if(id===82)return proof(d.text.trim()).text;
  if(id===83)return summarize(d.text.trim(),+d.count);
  const raw=splitLines(d.text).flatMap(line=>line.split(/\s*;\s*/)).map(x=>x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
  const unique=[...new Map(raw.map(x=>[x.toLocaleLowerCase('pt-BR'),x])).values()];
  const groups=[[],[],[]];for(const item of unique)groups[taskGroup(item)].push(item);
  return groups.map((items,i)=>items.length?['Prioridade imediata','Com prazo indicado','Demais próximos passos'][i]+'\n'+items.map(x=>'☐ '+x).join('\n'):'').filter(Boolean).join('\n\n');
}
let epoch=0;
const {fields,f}=form(async d=>{
 const rev=epoch;if(Object.values(d).some(x=>typeof x==='string'&&!x.trim()))throw Error('Preencha os campos com o conteúdo que deseja usar.');
 const revisionReport=id===82&&d.engine!=='device'?proof(d.text.trim()):null;
 const variants=d.engine==='device'?[]:communicationVariants(d);
 let text=revisionReport?revisionReport.text:variants.length?variants[0].text:draft(d),engine=id===83?'Resumo extrativo local':id===82?'Revisão por regras locais':id===90?'Organização local por prazo e prioridade':'Rascunho por modelo editável';
 if(d.engine==='device'){
  const api=globalThis.LanguageModel;if(!api||await api.availability({expectedOutputs:[{type:'text',languages:['pt']}]})==='unavailable')throw Error('O modelo do dispositivo está indisponível. Selecione a elaboração local.');
  const session=await api.create({expectedOutputs:[{type:'text',languages:['pt']}]});try{text=await session.prompt('Responda em português do Brasil. Tarefa: '+document.querySelector('h1').textContent+'. Use apenas os dados fornecidos e entregue o resultado solicitado. Dados: '+JSON.stringify(Object.fromEntries(Object.entries(d).filter(([k])=>k!=='engine'))));}finally{session.destroy();}
  if(!text.trim())throw Error('O modelo não retornou texto.');engine='Modelo de linguagem do dispositivo';
 }
 if(rev!==epoch)return;const edited=el('textarea',null,{rows:9,'aria-label':'Resultado editável',class:'sc-text'});edited.value=text;
 const report=el('section',null,{class:'sc-writing-report','aria-label':'Informações sobre o resultado'});
 report.append(el('strong',engine),el('small',id===82?'Confira as sugestões; uma revisão local não garante ausência de erros.':id===83?'Resumo baseado nas frases do texto fornecido. Confira as informações essenciais.':'Revise e personalize o texto antes de enviar.'));
 if(revisionReport){
  const original=d.text.trim();
  report.append(el('p',revisionReport.changes.length?'Sugestões aplicadas · escolha quais deseja manter.':'Nenhuma das regras locais encontrou uma correção no trecho.'));
  if(revisionReport.changes.length){
   const list=el('ul',null,{class:'sc-proof-suggestions'});
   const enabled=new Set(revisionReport.changes.map(x=>x.index));
   const originalBox=el('details',null,{class:'sc-proof-original'});
   originalBox.append(el('summary','Consultar texto original'),el('p',original));
   report.append(list,originalBox);
   for(const change of revisionReport.changes){
    const li=el('li'),label=el('label'),check=el('input',null,{type:'checkbox','data-proof-rule':change.index});
    check.checked=true;
    const details=el('span');details.append(el('strong',change.reason+' ('+change.count+'×)'));
    for(const pair of change.examples){const example=el('span',null,{class:'sc-proof-example'});example.append(el('del',pair.before),el('span',' → '),el('ins',pair.after));details.append(example);}
    label.append(check,details);li.append(label);list.append(li);
    check.addEventListener('change',()=>{
     if(edited.value!==lastReview&&!window.confirm('Recalcular as sugestões substituirá suas edições manuais. Continuar?')){check.checked=enabled.has(change.index);return;}
     if(check.checked)enabled.add(change.index);else enabled.delete(change.index);
     lastReview=proof(original,enabled).text;edited.value=lastReview;measure();
     message('Sugestões atualizadas.');
    });
   }
   let lastReview=revisionReport.text;
  }
 }
 if(variants.length){
  const formats=el('div',null,{class:'sc-writing-formats','aria-label':'Formatos do texto'});
  report.append(el('p','Escolha um formato. O texto usa apenas as informações preenchidas.'),formats);
  let selected=0;
  const drafts=variants.map(variant=>variant.text.replace(/\r\n?/g,'\n'));
  drafts[0]=edited.value;
  report.append(el('small','As edições de cada formato são mantidas enquanto você alterna entre eles, até alterar os dados de entrada.'));
  const choices=variants.map((variant,index)=>{
   const choice=button(variant.label,()=>{
    if(index===selected)return;
    drafts[selected]=edited.value;
    selected=index;
    edited.value=drafts[index];
    choices.forEach((node,i)=>node.setAttribute('aria-pressed',String(i===selected)));
    measure();message('Formato atualizado.');
   });
   choice.setAttribute('aria-pressed',String(index===0));formats.append(choice);return choice;
  });
 }
 const stats=el('p',null,{class:'sc-writing-stats','aria-label':'Contagem do resultado'});
 const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('pt-BR',{granularity:'word'}):null;
 function measure(){const value=edited.value,words=segmenter?[...segmenter.segment(value)].filter(x=>x.isWordLike).length:(value.trim().match(/\S+/g)||[]).length;stats.textContent=words+' palavras · '+[...value].length+' caracteres (pontos de código)';}
 edited.addEventListener('input',measure);measure();
 output(report,el('h3','Seu texto editável'),edited,stats,toolbar(button('Baixar texto',()=>saveText(edited.value,slug+'.txt')),button('Copiar texto',async()=>{try{await navigator.clipboard.writeText(edited.value);message('Texto copiado.');}catch{edited.focus();edited.select();message('Texto selecionado para cópia manual.');}})));message('Resultado pronto para revisar.');
},id===82?'Revisar texto':id===83?'Resumir texto':'Gerar resultado');
if(specs[id])specs[id].forEach((name,i)=>field(fields,'abcd'[i],name,i===2?'textarea':'text',{required:true,maxlength:i===2?2000:300}));
else field(fields,'text',id===90?'Anotações, uma por linha':'Texto em português','textarea',{maxlength:16000,rows:7,required:true});
if(id===83)field(fields,'count','Número máximo de frases','number',{min:1,max:10,value:3,required:true});
if(globalThis.LanguageModel)field(fields,'engine','Método',[['local','Elaboração local'],['device','Modelo do dispositivo (pode exigir download)']]);
if(id===82)fields.append(el('small','A revisão local cobre grafias e concordâncias comuns. Cada sugestão pode ser editada.'));
const examples={
 81:{a:'Confirmação de orçamento',b:'Olá, equipe',c:'Segue a proposta revisada para conferência',d:'Por favor, confirmem o recebimento'},
 82:{text:'Concerteza o atendimento foi bom. Os cliente aguardam a resposta.'},
 83:{text:'A equipe revisou o orçamento. O prazo foi confirmado para sexta-feira. A proposta será enviada por e-mail. Os materiais serão separados após a aprovação.',count:'2'},
 84:{a:'Agenda semanal',b:'profissionais autônomos',c:'Organização das tarefas por dia e horário',d:'Consulte os compromissos em um único lugar'},
 85:{a:'Organização da semana',b:'Pequenos negócios',c:'Reserve um horário para planejar as próximas entregas',d:'Compartilhe sua dica de organização'},
 86:{a:'Cliente',b:'o orçamento solicitado',c:'O orçamento está disponível para conferência',d:'Informe se deseja ajustar algum item'},
 88:{a:'Organizar os atendimentos',b:'sexta-feira',c:'lista de contatos e agenda',d:'todos os horários confirmados'},
 90:{text:'Hoje confirmar atendimento\nAté sexta enviar orçamento\nOrganizar arquivos'}
};
const example=el('div',null,{class:'sc-writing-example'});
example.append(el('strong','Experimente com um exemplo'),el('small','Substitui os campos atuais por um exemplo editável. Nenhuma mensagem será enviada.'),button('Preencher exemplo',()=>{
  if([...f.querySelectorAll('input[type=text],textarea')].some(n=>n.value.trim())&&!window.confirm('Substituir os campos atuais pelo exemplo?'))return;
  for(const [key,value] of Object.entries(examples[id])){const node=f.elements.namedItem(key);if(node)node.value=value;}
  if(f.elements.namedItem('engine'))f.elements.namedItem('engine').value='local';
  epoch++;resetOutput();message('');f.requestSubmit();
}));
fields.prepend(example);
f.addEventListener('input',()=>{epoch++;resetOutput();message('');});
