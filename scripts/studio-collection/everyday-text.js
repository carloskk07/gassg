import { safeUrl } from './ui.js';
import { id, workspace, listLines, quantityLabel } from './everyday-ui.js';

function campaign(data) {
  const url = new URL(safeUrl(data.url));
  for (const key of ['source','medium','campaign','content','term']) {
    const value = data[key].trim();
    if (!value && ['source','medium','campaign'].includes(key)) throw Error('Informe a origem, a mídia e a campanha.');
    if (value) url.searchParams.set('utm_'+key,value);
    else url.searchParams.delete('utm_'+key);
  }
  if (url.href.length>4096) throw Error('Encurte os parâmetros para o link final ter até 4.096 caracteres.');
  return {title:'Link da campanha',lines:[url.href],copy:url.href,
    note:'O link mantém os demais parâmetros e o trecho depois de #. A medição depende do serviço de análise do destino.'};
}

function grouped(text,mode) {
  const map = new Map();
  for (const value of listLines(text,5000)) {
    let key = value.normalize('NFC');
    if (mode!=='exact') key=key.toLocaleLowerCase('pt-BR');
    if (mode==='fold') key=key.normalize('NFD').replace(/\p{M}/gu,'');
    const entry = map.get(key) ?? {value,count:0};
    entry.count++;
    map.set(key,entry);
  }
  return map;
}

function unique(data) {
  const groups = [...grouped(data.left,data.mode).values()];
  const lines = groups.map(item=>item.value);
  const repeated = groups.filter(item=>item.count>1);
  const removed = groups.reduce((n,item)=>n+item.count-1,0);
  const clean = lines.join('\n');
  return {title:quantityLabel(groups.length,'linha única','linhas únicas')+' · '+quantityLabel(removed,'repetição removida','repetições removidas'),
    lines:[clean,...(repeated.length?['Contagem das repetições',repeated.map(r=>r.value+' · '+r.count+' vezes').join('\n')]:[])],
    copy:clean,note:'A cópia preserva a primeira grafia de cada linha.'};
}

function compare(data) {
  const first = grouped(data.left,data.mode);
  const second = grouped(data.right,data.mode);
  function section(title,source,other,common) {
    const entries = [...source].filter(([key])=>other.has(key)===common).map(([,item])=>item.value);
    return title+' ('+entries.length+')\n'+(entries.join('\n')||'Nenhuma entrada.');
  }
  return {title:'Comparação concluída',lines:[
    section('Em ambas',first,second,true),
    section('Só na lista A',first,second,false),
    section('Só na lista B',second,first,false)
  ]};
}

if (id===116) {
  const add = workspace('Montar link',campaign);
  add('url','Endereço de destino','url',{maxlength:2000,placeholder:'https://exemplo.com/oferta'});
  add('source','Origem','text',{maxlength:100,placeholder:'instagram'});
  add('medium','Mídia','text',{maxlength:100,placeholder:'social'});
  add('campaign','Nome da campanha','text',{maxlength:150,placeholder:'campanha-de-verao'});
  add('content','Conteúdo ou variação','text',{maxlength:100,required:false});
  add('term','Palavra-chave','text',{maxlength:100,required:false,hint:'Os cinco parâmetros UTM são substituídos pelos dados deste formulário.'});
} else {
  const add = workspace(id===117?'Remover duplicados':'Comparar listas',id===117?unique:compare);
  const options = {maxlength:100000,rows:6,hint:'Uma entrada por linha, até 5.000 linhas. Espaços nas pontas e linhas vazias serão ignorados.'};
  add('left',id===117?'Cole sua lista':'Lista A','textarea',options);
  if (id===118) add('right','Lista B','textarea',options);
  add('mode','Critério de comparação',[['exact','Grafia idêntica'],['case','Ignorar maiúsculas e minúsculas'],['fold','Ignorar maiúsculas e acentos']]);
}
