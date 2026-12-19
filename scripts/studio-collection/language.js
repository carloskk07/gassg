import {el,field,form,message,output,resetOutput,button,saveText} from './ui.js';
const langs=[['pt','Português'],['es','Espanhol'],['en','Inglês']];
const phrases=[
 ['Olá','Hola','Hello'],['Bom dia','Buenos días','Good morning'],['Boa tarde','Buenas tardes','Good afternoon'],['Boa noite','Buenas noches','Good evening'],['Até amanhã','Hasta mañana','See you tomorrow'],['Até logo','Hasta luego','See you later'],['Por favor','Por favor','Please'],['Muito obrigado','Muchas gracias','Thank you very much'],['De nada','De nada','You are welcome'],['Com licença','Con permiso','Excuse me'],['Quanto custa?','¿Cuánto cuesta?','How much does it cost?'],['Posso pagar com cartão?','¿Puedo pagar con tarjeta?','Can I pay by card?'],['Onde fica a estação?','¿Dónde está la estación?','Where is the station?'],['Preciso de ajuda','Necesito ayuda','I need help'],['Você pode repetir?','¿Puede repetir?','Could you repeat that?'],['Qual é o horário de atendimento?','¿Cuál es el horario de atención?','What are your opening hours?'],['Gostaria de agendar um horário','Quisiera reservar una cita','I would like to book an appointment'],['Meu pedido já foi enviado?','¿Ya se ha enviado mi pedido?','Has my order been shipped?'],['Envie o orçamento por e-mail','Envíe el presupuesto por correo electrónico','Please email the quote'],['Tem acesso à internet?','¿Hay acceso a internet?','Is internet access available?'],['Bom trabalho','Buen trabajo','Good job'],['Feliz aniversário','Feliz cumpleaños','Happy birthday'],['Entrada gratuita','Entrada gratuita','Free admission'],['Aberto hoje','Abierto hoy','Open today']
];
const fold=s=>s.normalize('NFKC').toLocaleLowerCase().replace(/[¿¡.!?,]+/g,'').replace(/\s+/g,' ').trim();
let revision=0;const labels=Object.fromEntries(langs);
const {fields,f}=form(async d=>{
 const rev=revision,text=d.text.trim();if(!text)throw Error('Escreva um trecho para traduzir.');if(d.from===d.to)throw Error('Escolha idiomas diferentes.');
 const a=langs.findIndex(([k])=>k===d.from),b=langs.findIndex(([k])=>k===d.to);
 const parts=text.split(/(?:\r?\n|(?<=[.!?])\s+)/).filter(Boolean),matches=parts.map(p=>phrases.find(row=>fold(row[a])===fold(p)));
 let value='',method='';
 if(matches.every(Boolean)){value=matches.map(row=>row[b]).join('\n');method='Expressões do dicionário local';}
 else if(globalThis.Translator){let translator;
  try{const opts={sourceLanguage:d.from,targetLanguage:d.to};
   const available=await Translator.availability(opts);if(available!=='unavailable'){message('Preparando o tradutor do dispositivo…');translator=await Translator.create(opts);value=await translator.translate(text);method='Tradução pelo modelo do dispositivo';}
  }catch{value='';}finally{translator?.destroy();}
 }
 if(rev!==revision)return;
 if(value){output(el('small',method+' · '+labels[d.to]),el('p',value,{class:'sc-text'}),button('Baixar tradução',()=>saveText(value,'traducao.txt')));message('Tradução pronta.');return;}
 const url=new URL('https://translate.google.com/');url.searchParams.set('sl',d.from);url.searchParams.set('tl',d.to);url.searchParams.set('text',text);url.searchParams.set('op','translate');
 output(el('p','Este trecho está fora do dicionário local e o modelo deste navegador está indisponível. Ao abrir o Google Tradutor, o texto será enviado ao Google.'),el('a','Traduzir este trecho no Google Tradutor',{href:url.href,rel:'noreferrer noopener',target:'_blank',class:'sc-link'}));message('Escolha se deseja usar o serviço externo.');
},'Traduzir trecho');
const from=field(fields,'from','De',langs),to=field(fields,'to','Para',langs,{value:'es'}),input=field(fields,'text','Texto','textarea',{required:true,maxlength:1500,rows:5});
const library=el('details');library.append(el('summary','Expressões disponíveis sem download'));const list=el('div',null,{class:'sc-toolbar'});library.append(list);fields.append(library);
function examples(){list.replaceChildren();const i=langs.findIndex(([k])=>k===from.value);for(const row of phrases)list.append(button(row[i],()=>{input.value=row[i];revision++;resetOutput();input.focus();}));}
examples();from.addEventListener('change',examples);f.addEventListener('input',()=>{revision++;resetOutput();});
