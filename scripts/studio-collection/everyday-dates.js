import { asDate, today } from './ui.js';
import { id, workspace, listLines, quantityLabel } from './everyday-ui.js';

const day = 86400000;
const limits = {min:'1900-01-01',max:'2199-12-31'};
const iso = date => date.toISOString().slice(0,10);
const dateAt = value => new Date(value+'T00:00:00Z');

function range(data) {
  const start = dateAt(data.start), end = dateAt(data.end);
  if (end<start) throw Error('A data final deve coincidir com a inicial ou vir depois dela.');
  const include = data.include==='Sim';
  const total = (end-start)/day+Number(include);
  const weeks = Math.floor(total/7);
  let weekdays = weeks*5;
  const first = start.getUTCDay()+Number(!include);
  for (let i=0;i<total%7;i++) {
    const weekday = (first+i)%7;
    if (weekday>=1 && weekday<=5) weekdays++;
  }
  return {title:quantityLabel(total,'dia'),lines:[
    quantityLabel(weeks,'semana')+' e '+quantityLabel(total%7,'dia')+'.',
    quantityLabel(weekdays,'dia')+' de segunda a sexta e '+quantityLabel(total-weekdays,'dia')+' no fim de semana.'
  ],note:'A contagem considera todos os feriados como datas comuns.'};
}

function exceptions(text) {
  const dates = new Set();
  for (const item of text.trim().split(/[\s,;]+/).filter(Boolean)) {
    const match = item.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!match) throw Error('Use o formato DD/MM/AAAA em cada data a excluir.');
    const date = match[3]+'-'+match[2]+'-'+match[1];
    const parsed = dateAt(date);
    if (!Number.isFinite(+parsed)||iso(parsed)!==date) throw Error('Data inexistente · '+item);
    dates.add(date);
  }
  return dates;
}

function deadline(data) {
  const cursor = dateAt(data.start);
  const direction = data.direction==='Somar'?1:-1;
  const skipWeekends = data.units==='Segunda a sexta';
  const excluded = exceptions(data.excluded);
  let remaining = Number(data.days),skipped = 0;
  while (remaining>0) {
    cursor.setUTCDate(cursor.getUTCDate()+direction);
    if (cursor.getUTCFullYear()>2199||cursor.getUTCFullYear()<1900) throw Error('O resultado está fora do intervalo de 1900 a 2199.');
    const weekend = [0,6].includes(cursor.getUTCDay());
    if ((skipWeekends&&weekend)||excluded.has(iso(cursor))) skipped++;
    else remaining--;
  }
  const weekday = cursor.toLocaleDateString('pt-BR',{weekday:'long',timeZone:'UTC'});
  return {title:asDate(iso(cursor))+' · '+weekday,lines:[
    'Partida · '+asDate(data.start),
    'Dias contados · '+data.days,
    'Datas ignoradas · '+skipped
  ],note:'A data de partida é o dia zero. Só são excluídos os fins de semana selecionados e as datas informadas.'};
}

function shifted(date,months){
  const first = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+months,1));
  const last = new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  first.setUTCDate(Math.min(date.getUTCDate(),last));
  return first;
}

function age(data) {
  const birth = dateAt(data.birth), now = dateAt(data.reference);
  if (birth>now) throw Error('A data de nascimento precisa vir antes da referência ou coincidir com ela.');
  let months = 12*(now.getUTCFullYear()-birth.getUTCFullYear())+now.getUTCMonth()-birth.getUTCMonth();
  if (shifted(birth,months)>now) months--;
  const days = (now-shifted(birth,months))/day;
  const years = Math.floor(months/12);
  const next = shifted(birth,12*(years+1));
  return {title:quantityLabel(years,'ano')+', '+quantityLabel(months%12,'mês','meses')+' e '+quantityLabel(days,'dia'),lines:[
    'Dias completos · '+((now-birth)/day).toLocaleString('pt-BR'),
    'Próximo aniversário · '+asDate(iso(next))+' (em '+quantityLabel((next-now)/day,'dia')+')'
  ],note:'Quando o dia de nascimento não existe no mês de referência, a contagem usa o último dia desse mês.'};
}

function hours(data) {
  const rows = listLines(data.shifts,200);
  const duration = minutes => Math.floor(minutes/60)+' h '+String(minutes%60).padStart(2,'0')+' min';
  const minutes = (h,m)=>Number(h)*60+Number(m);
  let total = 0, breaks = 0;
  const lines = rows.map((row,index)=>{
    const match = row.match(/^([01]?\d|2[0-3]):([0-5]\d)\s*[-–]\s*([01]?\d|2[0-3]):([0-5]\d)(?:\s*;\s*(\d{1,4}))?$/);
    if (!match) throw Error('Revise a linha '+(index+1)+'. Exemplo válido · 08:00-17:00;60');
    const start = minutes(match[1],match[2]);
    const end = minutes(match[3],match[4]);
    const pause = Number(match[5]||0);
    const span = (end-start+1440)%1440;
    if (span<=pause) throw Error('O turno da linha '+(index+1)+' deve ser maior que o intervalo. Horários iguais são ambíguos.');
    total += span-pause;
    breaks += pause;
    return 'Turno '+(index+1)+' · '+duration(span-pause)+(end<start?' · dia seguinte':'');
  });
  lines.push('Intervalos descontados · '+duration(breaks));
  return {title:duration(total)+' trabalhados',lines};
}

if (id===108) {
  const add = workspace('Contar dias',range);
  add('start','Data inicial','date',{...limits,value:today()});
  add('end','Data final','date',limits);
  add('include','Incluir o dia inicial?',['Não','Sim']);
}
if (id===109) {
  const add = workspace('Encontrar data',deadline);
  add('start','Data de partida','date',{...limits,value:today()});
  add('direction','Operação',['Somar','Subtrair']);
  add('days','Quantidade de dias','number',{min:0,max:50000,value:10});
  add('units','Dias a considerar',['Segunda a sexta','Dias corridos']);
  add('excluded','Feriados e outras datas a excluir','textarea',{required:false,maxlength:4000,placeholder:'25/12/2026\n01/01/2027',hint:'O calendário de feriados é manual. Digite uma data por linha em DD/MM/AAAA.'});
}
if (id===110) {
  const add = workspace('Somar turnos',hours);
  add('shifts','Turnos e intervalos','textarea',{rows:6,maxlength:5500,placeholder:'08:00-17:00;60\n22:00-02:00;15',hint:'Um turno por linha. Após o ponto e vírgula, indique o intervalo em minutos. Um fim anterior ao início significa virada de dia.'});
}
if (id===111) {
  const add = workspace('Calcular idade',age);
  add('birth','Nascimento','date',limits);
  add('reference','Data de referência','date',{...limits,value:today()});
}
