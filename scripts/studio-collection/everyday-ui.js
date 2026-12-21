import { el, form, field, button, output, toolbar, resetOutput, message, saveText, printResult } from './ui.js';

export const id = Number(document.body.dataset.studioId);
const slug = document.body.dataset.studioSlug;

const examples={
  108:{start:'2024-02-28',end:'2024-03-01',include:'Sim'},
  109:{start:'2026-12-24',direction:'Somar',units:'Segunda a sexta',days:1,excluded:'25/12/2026'},
  110:{shifts:'08:00-17:00;60\n22:00-02:00;15'},
  111:{birth:'2000-02-29',reference:'2025-02-28'},
  112:{name:'Atendimento',phone:'',email:'contato@example.org',company:'Loja Exemplo'},
  113:{name:'Reunião de equipe',start:'2027-03-15T09:00',end:'2027-03-15T10:00',alarm:'30',place:'Sala A',details:'Planejamento da semana'},
  115:{ink:'#104e3b',background:'#ffdb8a',sample:'Conheça a coleção'},
  116:{url:'https://example.org/oferta',source:'instagram',medium:'social',campaign:'Verão',content:'stories',term:''},
  117:{left:'João\njoao\nAna',mode:'fold'},
  118:{left:'Ana\nJoão',right:'joao\nBia',mode:'fold'}
};
export function workspace(caption, run, {example=examples[id]}={}) {
  let revision = 0,timer;
  async function render(data, automatic=false) {
    clearTimeout(timer);
    const current = ++revision;
    resetOutput();
    let report;
    try{report=await run(data);}catch(error){if(current===revision)message(error.message||'Confira os valores e tente novamente.',true);return;}
    if (current !== revision) return;
    const { title, lines, file, preview = [], note = '' } = report;
    const summary = el('div', null, {class:'sc-report'});
    if(id<=107)summary.classList.add('sc-math-report');
    summary.append(el('h3', title));
    for (const line of lines) summary.append(el('p', line, {class:'sc-text'}));
    const text = [title, ...lines, note].filter(Boolean).join('\n');
    const actions = toolbar();
    if (file) {
      actions.append(button('Baixar '+file.ext.toUpperCase(), () => {
        saveText(file.data, slug+'.'+file.ext, file.type);
      }, true));
    }
    actions.append(button('Copiar resultado', async () => {
      const value = report.copy ?? text;
      try {
        await navigator.clipboard.writeText(value);
        message('Resultado copiado.');
      } catch {
        let manual = summary.querySelector('textarea');
        if (!manual) {
          manual = el('textarea', null, {readonly:true, 'aria-label':'Resultado para copiar',rows:5});
          summary.append(manual);
        }
        manual.value = value;
        manual.focus();
        manual.select();
        message('Use a opção Copiar no texto selecionado.');
      }
    }), button('Baixar TXT', () => saveText(text,slug+'.txt')), button('Imprimir', printResult));
    output(...preview, summary, ...(note ? [el('small',note)] : []), actions);
    message(automatic?'Resultado atualizado.':'Resultado pronto.');
  }
  const { f, fields }=form(data=>render(data),caption);
  function invalidate() {
    clearTimeout(timer);
    revision++;
    resetOutput();
    message('');
  }
  function schedule(){
    invalidate();
    if(f.checkValidity())timer=setTimeout(()=>{if(f.isConnected)render(Object.fromEntries(new FormData(f)),true);},200);
  }
  f.addEventListener('input',schedule);
  f.addEventListener('change',schedule);
  let saved=null,restore;
  if(example){
    const bar=el('div',null,{class:'sc-preview-mode'});
    function apply(values){
      for(const [key,value] of Object.entries(values)){
        const node=f.elements.namedItem(key);
        if(node)node.value=String(value);
      }
      schedule();
    }
    const load=button('Experimentar exemplo',()=>{
      // File-based tools don't offer sample data. Keep the original draft only in memory.
      saved??=Object.fromEntries(new FormData(f));
      restore.hidden=false;
      apply(example);
    });
    restore=button('Voltar aos meus dados',()=>{
      if(!saved)return;
      apply(saved);
      saved=null;
      restore.hidden=true;
      load.focus();
    });
    restore.hidden=true;
    if(id<=107)load.dataset.mathExample='true';
    load.dataset.example='true';
    bar.append(el('p',id<=107?'Cálculo automático · altere os valores':'Prévia automática ao editar'),load,restore);
    f.prepend(bar);
  }
  f.append(button('Limpar', () => {
    saved=null;
    if(restore)restore.hidden=true;
    f.reset();
    invalidate();
    f.querySelector('input, select, textarea')?.focus();
  }));
  return (key,label,type='text',options={}) => {
    const node = field(fields,key,label,type,{required:true,...options});
    if (options.value!==undefined) {
      if (node.tagName==='SELECT') node.selectedOptions[0].defaultSelected=true;
      else node.defaultValue=node.value;
    }
    return node;
  };
}

export function decimal(value, label, zero=false) {
  const raw = String(value).trim();
  if (!/^\d{1,8}(?:[.,]\d{1,5})?$/.test(raw)) throw Error('Revise '+label+'. Use até cinco casas decimais.');
  const number = Number(raw.replace(',','.'));
  if (!zero && number===0) throw Error('Informe um valor maior que zero em '+label+'.');
  return number;
}

export function quantityLabel(value,singular,plural=singular+'s') {
  return value.toLocaleString('pt-BR')+' '+(value===1?singular:plural);
}

export function formatNumber(value) {
  if (value !== 0 && Math.abs(value)<0.00001) {
    return value.toLocaleString('pt-BR',{maximumSignificantDigits:5});
  }
  return value.toLocaleString('pt-BR',{maximumFractionDigits:5});
}

export function listLines(data,limit=1000) {
  const lines = data.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  if (!lines.length || lines.length>limit) throw Error('Informe de 1 a '+limit+' linhas preenchidas.');
  return lines;
}
