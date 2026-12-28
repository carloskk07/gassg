import {fiscalRules} from './rules.mjs';
const {brl,pct,...calc}=fiscalRules();
const diff=n=>n===0?'Igual':(n>0?'+':'−')+brl(Math.abs(n));
export function present(id,values){
 const r=calc[id](values),rows=[];
 const add=(name,value)=>rows.push([name,typeof value==='number'?brl(value):value]);
 const out=(label,value,note,flag='')=>({label,value:typeof value==='number'?brl(value):value,note,rows,flag});
 if(id==='invoice'){
  add('Base informada',r.base);add('CBS calculada',r.cbs);add('IBS calculado',r.ibs);
  add('Destaque total',r.sum);add('Base com acréscimo estimado',r.total);
  const different=r.dc!==null&&(r.dc!==0||r.di!==0);
  if(r.dc!==null){add('CBS na nota menos cálculo',diff(r.dc));add('IBS na nota menos cálculo',diff(r.di));}
  return out(r.test?'Acréscimo pelo teste':'IBS e CBS sobre a base',r.increase,
   (r.test?'Até 28/02/2027 o destaque é de teste. Preserve os tributos anteriores conforme o regime.':'Estimativa por item. O total da nota pode incluir outras parcelas.')+
   (different?' Há diferença. Confira base, redução e arredondamento de cada item.':r.dc!==null?' Os dois destaques conferem com a simulação.':''),different?'Confira a diferença':'');
 }
 if(id==='price'){
  add('Custo líquido',r.net);add('Outras despesas',r.charges);add('Margem em reais',r.profit);
  add('Venda antes de IBS e CBS',r.base);add('CBS',r.cbs);add('IBS',r.ibs);
  if(r.delta!==null)add('Diferença para o preço de hoje',diff(r.delta));
  return out('Preço final estimado',r.total,'Dividimos o custo líquido por 100% menos a margem e as outras despesas. À base arredondada para cima em centavos somamos CBS e IBS. Confira encargos que ficaram fora do custo.');
 }
 if(id==='mei'){
  add('Meses no ano de atividade',String(r.months));add('Teto considerado',r.limit);add('Receita informada',r.revenue);
  if(r.monthly!==null)add('Média disponível por mês restante',r.monthly);
  if(r.months>r.elapsed)add('Projeção no ritmo atual',r.forecast);
  let warning=r.forecast>r.limit?'Mantendo a média, a receita vai passar do teto. Confira as próximas vendas.':'A projeção usa a média dos meses apurados. Confira a receita acumulada a cada fechamento.';
  if(r.months===r.elapsed)warning='Ano completo. Confira se todas as receitas de vendas e serviços estão no total informado.';
  if(r.rest<0){
   warning='Confira o desenquadramento e os efeitos tributários com um contador. ';
   if(!r.next)warning+=r.band==='up20'?'A orientação de dezembro prevê reenquadramento automático em 2027 se o único motivo comunicado for o excesso de até 20% e os demais requisitos forem atendidos.':
   r.revenue<=(r.months===12?11000000:916667*r.months)?'Confira se pode solicitar reenquadramento de 4 a 29/01/2027. A orientação exige observar também o limite proporcional.':'O valor supera a faixa de reenquadramento indicada em dezembro de 2026.';
  }
  return out(r.rest<0?'Excesso sobre o teto':'Saldo até o teto',Math.abs(r.rest),warning,r.band==='over20'?'Excesso superior a 20%':r.band==='up20'?'Excesso de até 20%':r.forecast>r.limit?'Atenção ao ritmo':'');
 }
 if(id==='cash'){
  add('Renda mensal por pessoa',r.perPerson);add('Teto por pessoa',87150);add('Teto para a família',r.threshold);
  if(r.eligible&&!r.test){add('Serviços domiciliares · 100%',r.services);add('Botijão de GLP · 100%',r.gas);add('Outras compras · 20%',r.other);}
  const note=r.test?'Janeiro e fevereiro ainda são meses de teste. O comunicado prevê compras elegíveis a partir de março.':
   !r.within?'A renda informada supera meio salário mínimo por pessoa. Confira os valores considerados no CadÚnico.':
   r.status==='no'?'Há requisito pendente. Confira a situação do responsável familiar no CadÚnico.':
   r.status==='unknown'?'A renda está na faixa. Confirme os três requisitos do responsável antes de estimar a devolução.':
   !r.potential?'A renda está na faixa. Para simular, informe os valores de CBS dos itens elegíveis.':'Estimativa bruta pelos percentuais básicos. O benefício oficial depende da validação do cadastro, das compras e dos limites aplicáveis.';
  return out('Devolução estimada de CBS',r.total===null?'A confirmar':r.total,note);
 }
 add('Deduções legais',r.legal);add('Desconto simplificado',60720);
 add('Dedução usada',r.simplified?'Simplificada':'Legal');add('Base tributável',r.base);
 add('Alíquota da faixa',pct(r.bp));add('Parcela a deduzir',r.subtract);
 add('Imposto pela tabela',r.before);add('Redução aplicada',r.reduction);
 return out('Imposto calculado no mês',r.total,r.gross<=500000?'O redutor é limitado ao imposto calculado e a R$ 312,89.':r.gross>=735000?'O redutor chega a zero a partir de R$ 7.350 de rendimento tributável.':'A redução é R$ 978,62 menos 0,133145 vezes o rendimento tributável do mês, limitada ao imposto pela tabela.');
}
