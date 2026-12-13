import { el, form, field, button, output, toolbar, resetOutput, message, saveText, printResult } from './ui.js';

export const id = Number(document.body.dataset.studioId);
const slug = document.body.dataset.studioSlug;

export function workspace(caption, run) {
  let revision = 0;
  const { f, fields } = form(async data => {
    const current = ++revision;
    resetOutput();
    const report = await run(data);
    if (current !== revision) return;
    const { title, lines, file, preview = [], note = '' } = report;
    const summary = el('div', null, {class:'sc-report'});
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
    message('Resultado pronto.');
  }, caption);
  function invalidate() {
    revision++;
    resetOutput();
    message('');
  }
  f.addEventListener('input',invalidate);
  f.addEventListener('change',invalidate);
  f.append(button('Limpar', () => {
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
