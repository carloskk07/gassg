/** Runs in a fresh document through the public browser harness. */
export async function exerciseEverydayTool() {
  const id = Number(document.body.dataset.studioId);
  const form = document.querySelector('#sc-controls form');
  const out = document.querySelector('#sc-output');
  const status = document.querySelector('#sc-status');
  const examples = {
    101: [{bill:'100,00',people:3,fee:'0'},'1 pessoa paga','33,34','2 pessoas pagam','33,33'],
    102: [{priceA:'9,00',amountA:'500',unitA:'g',priceB:'16,00',amountB:'1',unitB:'kg'},'embalagem B','por kg'],
    103: [{oldCount:4,newCount:6,ingredients:'250 g de farinha\n1/2 xícara de leite'},'375 g de farinha','0,75 xícara'],
    104: [{mode:'Inversa',a:2,b:12,c:3},'Resultado · 8'],
    105: [{income:'3000,00',costs:'300,00',hours:100,minutes:0},'33,00 por hora'],
    106: [{fixed:'500,00',price:'35,00',cost:'15,00'},'25 unidade','875,00'],
    107: [{prices:'10,00\n10,00\n10,00',discount:'1,00'},'29,00','9,66','9,67'],
    108: [{start:'2024-02-28',end:'2024-03-01',include:'Sim'},'3 dias de segunda a sexta'],
    109: [{start:'2026-12-24',direction:'Somar',units:'Segunda a sexta',days:1,excluded:'25/12/2026'},'28/12/2026','Datas ignoradas · 3'],
    110: [{shifts:'08:00-17:00;60\n22:00-02:00;15'},'11 h 45 min'],
    111: [{birth:'2000-02-29',reference:'2025-02-28'},'25 anos, 0 meses e 0 dias'],
    112: [{name:'Ana; Silva',phone:'+55 55 99999-9999',email:'ana@example.org',company:'TAMÃO'},'Baixar VCF','+5555999999999'],
    113: [{name:'Reunião',start:'2026-12-14T09:00',end:'2026-12-14T10:00',alarm:'30',place:'Sala A',details:'Pauta'},'Baixar ICS','30 minutos antes'],
    114: [{limit:'5'},'#FF0000','Baixar CSS','100% da amostra'],
    115: [{ink:'#000000',background:'#ffffff',sample:'Oi'},'21,00','AAA atende'],
    116: [{url:'https://example.org/oferta?origem=1&utm_source=old#detalhes',source:'loja',medium:'social',campaign:'Dia das mães'},'origem=1&utm_source=loja','utm_campaign=Dia+das+m%C3%A3es#detalhes'],
    117: [{left:'João\njoao\nAna',mode:'fold'},'2 linhas únicas','1 repetição','João\nAna'],
    118: [{left:'Ana\nJoão',right:'joao\nBia',mode:'fold'},'Em ambas (1)\nJoão','Só na lista A (1)\nAna','Só na lista B (1)\nBia']
  };
  const [fields,...expected] = examples[id];
  const check = (ok, message) => {
    if (!ok) throw Error(id+' · '+message+' · '+status.textContent+' · '+out.textContent.slice(0,250));
  };
  if(id>=101&&id<=107){
    check(out.hidden,'sem resultado antes da entrada');
    const example=form.querySelector('[data-math-example]');
    check(example&&example.getBoundingClientRect().height>0,'exemplo editável disponível');
    example.click();
    for(let i=0;i<200&&out.hidden;i++)await new Promise(done=>setTimeout(done,20));
    check(!out.hidden,'resultado automático do exemplo');
    for(const value of expected)check(out.textContent.includes(value),'exemplo automático: '+value);
    if([101,102,106,107].includes(id)){
      const bars=out.querySelectorAll('.sc-math-comparison progress');
      check(bars.length===2&&Array.from(bars).every(b=>b.value>=0&&b.value<=b.max),'comparações baseadas no cálculo');
    }
    const invalid=form.querySelector('input[type=text],textarea');
    invalid.value='valor inválido';invalid.dispatchEvent(new Event('input',{bubbles:true}));
    check(out.hidden,'resultado inválido não permanece disponível');
    for(let i=0;i<200&&status.dataset.error!=='true';i++)await new Promise(done=>setTimeout(done,20));
    check(status.dataset.error==='true','erro na entrada inválida');
    example.click();
    for(let i=0;i<200&&out.hidden;i++)await new Promise(done=>setTimeout(done,20));
    check(!out.hidden&&status.dataset.error==='false','recuperação automática');
    [...form.querySelectorAll('button')].find(n=>n.textContent==='Voltar aos meus dados').click();
    check(out.hidden,'retorno aos valores iniciais do formulário');
  }
  if (id===114) {
    const canvas = document.createElement('canvas');
    canvas.width=canvas.height=10;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle='#ff0000';
    ctx.fillRect(0,0,10,10);
    const transfer = new DataTransfer();
    transfer.items.add(new File([await new Promise(done=>canvas.toBlob(done))],'cor.png',{type:'image/png'}));
    form.elements.namedItem('photo').files = transfer.files;
  }
  for (const [name,value] of Object.entries(fields)) {
    const node = form.elements.namedItem(name);
    node.value=value;
    node.dispatchEvent(new Event('input',{bubbles:true}));
  }
  const empty=document.querySelector('.sc-empty-preview');
  check(empty?.getBoundingClientRect().height>0&&out.hidden,'área de resultado inicial visível');
  check(form.checkValidity(),'campos inválidos');
  form.requestSubmit();
  for (let i=0;i<200 && out.hidden && status.dataset.error!=='true';i++) {
    await new Promise(done=>setTimeout(done,20));
  }
  check(!out.hidden,'resultado não apareceu');
  check(empty.getBoundingClientRect().height===0,'área inicial substituída pelo resultado');
  for (const value of [...expected,'Copiar resultado','Baixar TXT','Imprimir']) {
    check(out.textContent.includes(value),'faltou '+value);
  }
  check(document.documentElement.scrollWidth<=innerWidth+1,'resultado com rolagem horizontal');
  form.elements.namedItem(Object.keys(fields)[0]).dispatchEvent(new Event('input',{bubbles:true}));
  check(out.hidden && !document.querySelector('#sc-result').childElementCount,'resultado desatualizado');
  check(empty.getBoundingClientRect().height>0,'área de resultado retorna ao editar');
  if(id!==114){
    const earlier=JSON.stringify(Object.fromEntries(new FormData(form)));
    form.querySelector('[data-example]').click();
    for(let i=0;i<200&&out.hidden;i++)await new Promise(done=>setTimeout(done,20));
    check(!out.hidden&&status.dataset.error==='false','exemplo produz resultado');
    [...form.querySelectorAll('button')].find(n=>n.textContent==='Voltar aos meus dados').click();
    check(JSON.stringify(Object.fromEntries(new FormData(form)))===earlier,'exemplo preserva os campos originais');
  }
  for(let i=0;i<200&&out.hidden;i++)await new Promise(done=>setTimeout(done,20));
  check(!out.hidden&&expected.every(value=>out.textContent.includes(value)),'atualização automática após edição');
}
