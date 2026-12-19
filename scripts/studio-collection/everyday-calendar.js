import { today, asDate } from './ui.js';
import { id, workspace } from './everyday-ui.js';

function escapeValue(text) {
  return text.trim().replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,c=>'\\'+c);
}

function portableFile(lines) {
  const encoder = new TextEncoder();
  const physical = [];
  for (const line of lines) {
    let part = '', bytes = 0;
    for (const char of line) {
      const size = encoder.encode(char).length;
      if (bytes+size>75) {
        physical.push(part);
        part = ' ';
        bytes = 1;
      }
      part += char;
      bytes += size;
    }
    physical.push(part);
  }
  return physical.join('\r\n')+'\r\n';
}

function contact(data) {
  const name = data.name.trim();
  if (!name) throw Error('Informe o nome do contato.');
  const number = data.phone.trim().replace(/[\s().-]/g,'');
  if (number && !/^\+?\d{8,15}$/.test(number)) throw Error('Informe um telefone com DDD e até 15 dígitos.');
  if (!number && !data.email) throw Error('Inclua um telefone ou e-mail para identificar o contato.');
  const vcf = ['BEGIN:VCARD','VERSION:4.0','FN:'+escapeValue(name)];
  if (number) vcf.push('TEL;VALUE=text;TYPE=cell:'+number);
  if (data.email) vcf.push('EMAIL:'+escapeValue(data.email));
  if (data.company.trim()) vcf.push('ORG:'+escapeValue(data.company));
  vcf.push('END:VCARD');
  return {title:name,lines:[data.company.trim(),number,data.email].filter(Boolean),
    file:{data:portableFile(vcf),ext:'vcf',type:'text/vcard;charset=utf-8'},
    note:'Abra o VCF no aplicativo de contatos para revisar e salvar.'};
}

function event(data) {
  const name = data.name.trim();
  const start = data.start.replace(/[-:]/g,'');
  const end = data.end.replace(/[-:]/g,'');
  if (!name) throw Error('Dê um nome ao compromisso.');
  if (end<=start) throw Error('O término deve ser posterior ao início.');
  const stamp = new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TAMAO//Studio//PT-BR','CALSCALE:GREGORIAN','BEGIN:VEVENT',
    'UID:'+crypto.randomUUID()+'@tamao.com.br','DTSTAMP:'+stamp,
    'DTSTART:'+start+'00','DTEND:'+end+'00','SUMMARY:'+escapeValue(name)];
  if (data.place.trim()) lines.push('LOCATION:'+escapeValue(data.place));
  if (data.details.trim()) lines.push('DESCRIPTION:'+escapeValue(data.details));
  if (data.alarm!=='0') lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+escapeValue(name),'TRIGGER:-PT'+data.alarm+'M','END:VALARM');
  lines.push('END:VEVENT','END:VCALENDAR');
  const display = iso => asDate(iso.slice(0,10))+' às '+iso.slice(11,16);
  return {title:name,lines:['Início · '+display(data.start),'Término · '+display(data.end),data.place.trim(),data.details.trim(),data.alarm==='0'?'Sem lembrete':'Lembrete · '+data.alarm+' minutos antes'].filter(Boolean),
    file:{data:portableFile(lines),ext:'ics',type:'text/calendar;charset=utf-8'},
    note:'O evento usa o horário local do calendário de quem importar o arquivo.'};
}

if (id===112) {
  const add = workspace('Criar contato',contact);
  add('name','Nome do contato','text',{maxlength:120});
  add('phone','Celular com DDD','tel',{maxlength:32,required:false,placeholder:'+55 55 99999-9999'});
  add('email','E-mail','email',{required:false,maxlength:180});
  add('company','Empresa ou organização','text',{required:false,maxlength:150});
}
if (id===113) {
  const add = workspace('Preparar evento',event);
  add('name','Título do compromisso','text',{maxlength:150});
  const range = {min:'1900-01-01T00:00',max:'2199-12-31T23:59',step:60};
  add('start','Início no horário local','datetime-local',{...range,value:today()+'T09:00'});
  add('end','Término no horário local','datetime-local',{...range,value:today()+'T10:00'});
  add('alarm','Lembrete',[['0','Sem lembrete'],['10','10 minutos antes'],['30','30 minutos antes'],['60','Uma hora antes'],['1440','Um dia antes']]);
  add('place','Local','text',{required:false,maxlength:200});
  add('details','Observações','textarea',{required:false,maxlength:1500});
}
