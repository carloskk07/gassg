import assert from 'node:assert/strict';
import {pdfFixture,attachPdfFixtures} from './studio-pdf-fixtures.mjs';
import {exerciseEverydayTool} from './studio-everyday-browser.mjs';
import { PUBLIC_COLLECTION, STUDIO_SUSPENDED_SLUGS } from '../scripts/studio-collection/catalog.mjs';

// Same viewer for the five collection workspaces and the five older photo
// tools. Exercise the real output so a broken lazy import cannot pass silently.
export async function checkImageInspector(evaluate,compare=true){
  const check=async compare=>{
    const trigger=document.querySelector('#image-compare,.sc-photo-open');
    const output=document.querySelector('#sc-result canvas,#image-result');
    const pixels=output.toDataURL();
    const until=async(fn,msg)=>{
      for(let n=0;n<180;n++){if(fn())return;await new Promise(ok=>setTimeout(ok,25));}
      throw Error(location.pathname+' '+msg);
    };
    if(!trigger||trigger.hidden||trigger.disabled)throw Error('Conferência indisponível');
    trigger.click();
    const modal=()=>document.querySelector('dialog.ts-proof[open]');
    await until(()=>modal()?.querySelector('canvas')?.width>0&&!trigger.disabled,'abrir conferência');
    const root=modal(),canvas=root.querySelector('canvas');
    if(!canvas.clientHeight||root.scrollWidth>root.clientWidth+1)throw Error('Conferência sem espaço');
    const click=text=>[...root.querySelectorAll('button')].find(n=>n.textContent===text).click();
    if(!!root.querySelector('input[type=range]')!==compare)throw Error('Comparação inadequada à ferramenta');
    if(compare){
      click('Original');
      if(root.querySelector('input').value!=='100')throw Error('Mostrar original');
      click('Resultado');
      if(root.querySelector('input').value!=='0')throw Error('Mostrar resultado');
    }
    click('400%');
    if(!root.querySelector('small').textContent.includes('400%'))throw Error('Zoom incorreto');
    const matte=root.querySelector('select');
    matte.selectedIndex=2;matte.dispatchEvent(new Event('change'));
    if(document.body.dataset.studioId==='14'){
      // At 400% the test image is 200 x 120, centered in the viewport.
      const ctx=canvas.getContext('2d'),x=Math.round((canvas.width-200)/2),y=Math.round((canvas.height-120)/2);
      if(ctx.getImageData(x+5,y+5,1,1).data[0]!==17||ctx.getImageData(x+62,y+50,1,1).data[0]!==200)
        throw Error('Transparência ou objeto incorreto na comparação');
    }
    root.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    await until(()=>!root.isConnected,'fechar conferência');
    if(output.toDataURL()!==pixels||document.activeElement!==trigger)throw Error('A conferência alterou o arquivo ou perdeu o foco');
    return true;
  };
  assert.equal(await evaluate('('+check.toString()+')('+compare+')'),true);
}

async function exerciseTool(attachPdfs,fixtures) {
  const id=Number(document.body.dataset.studioId),root=document.querySelector('#sc-controls'),out=document.querySelector('#sc-output');
  const get=name=>root.querySelector('[name="'+name+'"]'),status=()=>document.querySelector('#sc-status').textContent;
  const tick=()=>new Promise(done=>setTimeout(done,20));
  async function wait(check,why){for(let i=0;i<220;i++){if(check())return;await tick();}throw Error(id+' '+why+' · '+status());}
  const check=(test,msg)=>{if(!test)throw Error(id+' '+msg+' · '+status());};
  const set=(node,v)=>{node.value=v;node.dispatchEvent(new Event('input',{bubbles:true}));};
  function attach(node,files){const bag=new DataTransfer();for(const file of files)bag.items.add(file);node.files=bag.files;node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));}
  async function imageFile(name){
    const canvas=document.createElement('canvas');canvas.width=50;canvas.height=30;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,50,30);ctx.fillStyle='#c80000';ctx.fillRect(12,8,20,12);
    return new File([await new Promise(ok=>canvas.toBlob(ok))],name,{type:'image/png'});
  }
  if([91,92,93,94,95].includes(id)){
    const list=root.querySelectorAll('article');check(list.length===(id===91?9:3),'quantidade de materiais');
    list[0].querySelector('button').click();await wait(()=>!out.hidden,'detalhes do material');check(/Baixar (HTML|SVG|XLSX)/.test(out.innerText),'download de material');return;
  }
  if(id===99||id===100){
    const menu=root.querySelector('nav.sc-directory-actions');
    check(menu?.getAttribute('aria-label')==='Acessos oficiais da Rede TAMÃO','menu de acesso direto');
    const cards=[...menu.querySelectorAll('article')],links=[...menu.querySelectorAll('a')];
    check(cards.length===3&&links.length===3,'três opções diretas');
    check(links.map(a=>a.getAttribute('href')).join('|')==='/#refer|/#earn|/rede-regulamento-2026-11-22.html','destinos oficiais');
    check(!root.querySelector('form')&&out.hidden,'sem formulário ou resultado intermediário');
    check(cards[0].innerText.includes('Área da conta')&&cards.slice(1).every(c=>c.innerText.includes('Consulta pública')),'separação entre conta e informação pública');
    check(document.querySelector('.ts-trust').innerText.includes('Conta para dados pessoais'),'limite de acesso explícito');
    return;
  }
  const f=root.querySelector('form');
  const empty=document.querySelector('.sc-empty-preview');
  check(empty&&!empty.hidden&&empty.getBoundingClientRect().height>0&&out.hidden,'área de prévia inicial visível');
  if(id>=41&&id<=49){
    check(root.querySelector('.sc-preview-mode'),'modo de prévia automática');
    check(root.querySelectorAll('[data-art-palette]').length===6,'seis paletas visuais');
    root.querySelector('.sc-preview-mode button').click();
    await wait(()=>!out.hidden&&out.querySelector('canvas'),'prévia do exemplo sem enviar formulário');
    const sample=out.querySelector('canvas');
    const title=get('title');title.value=id===46?'AB':'Novo título de teste';title.dispatchEvent(new Event('input',{bubbles:true}));
    await wait(()=>!out.hidden&&out.querySelector('canvas')!==sample,'prévia atualizada sem clique');
    check(empty.getBoundingClientRect().height===0,'área vazia substituída pelo resultado');
    const oldCanvas=out.querySelector('canvas'),oldPixels=oldCanvas.toDataURL();
    root.querySelector('[data-art-palette="Azul editorial"]').click();
    await wait(()=>!out.hidden&&out.querySelector('canvas')!==oldCanvas,'prévia atualizada pela paleta');
    check(get('color').value==='#17335a'&&get('accent').value==='#89c5e5'&&out.querySelector('canvas').toDataURL()!==oldPixels,'paleta altera os pixels reais');
    if(id!==46&&id!==48){
      const solid=out.querySelector('canvas'),pixels=solid.toDataURL();
      set(get('finish'),'Degradê suave');
      await wait(()=>!out.hidden&&out.querySelector('canvas')!==solid,'prévia de acabamento');
      check(out.querySelector('canvas').toDataURL()!==pixels,'acabamento altera a arte real');
    }
  }
  if([52,53,54,55,56,57,58,60].includes(id)){
    root.querySelector('.sc-presence-example button').click();
    await wait(()=>!out.hidden&&out.querySelector('.studio-page-cards'),'exemplo em cartões');
    check(out.querySelectorAll('.studio-page-cards article').length===2,'dois itens reais');
    set(get('layout'),'list');f.requestSubmit();
    await wait(()=>!out.hidden&&out.querySelector('.studio-page-list'),'layout editorial');
    check(out.querySelectorAll('.studio-page-list article').length===2,'layout preserva itens');
    check(out.textContent.includes('Baixar página HTML'),'exportação disponível');
    return;
  }
  if([81,82,83,84,85,86,88,90].includes(id)){
    check(root.querySelector('.sc-writing-example button'),'exemplo de escrita disponível');
    root.querySelector('.sc-writing-example button').click();
    await wait(()=>!out.hidden&&out.querySelector('textarea'),'exemplo produz resultado');
    const edited=out.querySelector('textarea');
    check(edited.value.length>12&&out.querySelector('.sc-writing-stats').textContent.includes('palavras'),'texto editável e contagem');
    if([81,84,85,86].includes(id)){
      const choices=[...out.querySelectorAll('.sc-writing-formats button')];
      check(choices.length===3&&choices[0].getAttribute('aria-pressed')==='true','três formatos reais');
      const inputs=['c','d'].map(key=>get(key).value.trim().toLocaleLowerCase('pt-BR'));
      const variants=[];
      const selectFormat=async choice=>{choice.click();await wait(()=>!choice.disabled,'formato pronto para nova seleção');};
      for(const choice of choices){
        await selectFormat(choice);variants.push(edited.value);
        check(choice.getAttribute('aria-pressed')==='true','formato selecionado');
        check(choices.filter(n=>n.getAttribute('aria-pressed')==='true').length===1,'seleção exclusiva');
        check(inputs.every(value=>edited.value.toLocaleLowerCase('pt-BR').includes(value)),'informações e próximo passo preservados');
      }
      check(new Set(variants).size===3,'formatos realmente distintos');
      await selectFormat(choices[0]);check(edited.value===variants[0],'restauração do formato inicial');
      edited.value+='\n\nComplemento manual do primeiro formato.';edited.dispatchEvent(new Event('input',{bubbles:true}));
      const firstDraft=edited.value;
      await selectFormat(choices[1]);check(edited.value===variants[1],'segundo formato preservado');
      edited.value+='\n\nComplemento manual do segundo formato.';edited.dispatchEvent(new Event('input',{bubbles:true}));
      const secondDraft=edited.value;
      await selectFormat(choices[0]);check(edited.value===firstDraft,'edição do primeiro formato preservada');
      await selectFormat(choices[1]);check(edited.value===secondDraft,'edição do segundo formato preservada');
      await selectFormat(choices[2]);check(edited.value===variants[2],'terceiro formato independente');
    }
    if(id===82){
      check(edited.value.includes('Com certeza')&&!edited.value.includes('Sugestões aplicadas'),'sugestões separadas do texto');
      check(out.querySelector('.sc-writing-report li'),'motivo da correção');
      const original=out.querySelector('.sc-proof-original p').textContent;
      check(original.includes('Concerteza')&&original.includes('Os cliente'),'texto original disponível');
      const rules=[...out.querySelectorAll('[data-proof-rule]')];
      check(rules.length===2&&rules.every(n=>n.checked),'duas sugestões selecionáveis');
      check(out.querySelector('.sc-proof-example del').textContent==='Concerteza'&&out.querySelector('.sc-proof-example ins').textContent==='Com certeza','comparação concreta');
      rules[0].click();
      check(edited.value.includes('Concerteza')&&edited.value.includes('Os clientes'),'desativação independente');
      rules[1].click();
      check(edited.value===original,'todas desativadas restauram o texto original');
      rules[0].click();
      check(edited.value.includes('Com certeza')&&!edited.value.includes('Os clientes'),'reativação individual');
      rules[1].click();
      check(edited.value.includes('Com certeza')&&edited.value.includes('Os clientes'),'reativação das duas regras');
      set(get('text'),'Bom dia. O orçamento está pronto.');
      f.requestSubmit();await wait(()=>!out.hidden,'texto sem correções');
      check(out.querySelector('textarea').value==='Bom dia. O orçamento está pronto.','texto original preservado');
    }
    const result=out.querySelector('textarea');result.value='Texto editado';result.dispatchEvent(new Event('input',{bubbles:true}));
    check(out.querySelector('.sc-writing-stats').textContent.startsWith('2 palavras'),'contagem do texto editado');
    return;
  }
  if(id===10||id===70){
    [...root.querySelectorAll('button')].find(b=>b.textContent==='Preencher exemplo').click();
    check(root.querySelectorAll('.sc-survey-preview article').length===2&&out.hidden,'prévia das perguntas sem criar convite');
    if(id===70)check(root.querySelectorAll('.sc-survey-scale span').length===10,'escala visível');
    set(get('questions'),'Pergunta de teste');
    check(root.querySelectorAll('.sc-survey-preview article').length===1&&root.querySelector('.sc-survey-preview').textContent.includes('Pergunta de teste'),'prévia acompanha edição');
  }
  for(const node of f.querySelectorAll('input, textarea, select')){
    if(node.type==='file'||node.type==='color'||node.type==='hidden')continue;
    const name=node.name;
    if(node.tagName==='SELECT'){if(!node.value)set(node,node.options[1]?.value);continue;}
    if(node.type==='date')set(node,id===97||id===98?'2099-06-05':'2024-02-29');
    else if(node.type==='month')set(node,'2024-02');
    else if(node.type==='time')set(node,name==='end'?'10:30':'09:15');
    else if(node.type==='url')set(node,'https://example.org/contato');
    else if(node.type==='email')set(node,'exemplo@example.org');
    else if(node.type==='number'){if(!node.value)set(node,name==='done'?'2':'4');}
    else if(['amount','price','pay'].includes(name))set(node,'12,50');
    else if(name==='notes'&&id===9)set(node,'29 - Encontro');
    else if(name==='code')set(node,'400638133393');
    else if(name==='interval')set(node,'2, 1');
    else if(name==='questions')set(node,'Como foi o serviço?\nO que podemos melhorar?');
    else if(name==='prompt')set(node,'Praia ao entardecer');
    else if(name==='title'&&id===46)set(node,'RS');
    else if(name==='text')set(node,id===87?'Bom dia':id===82?'Concerteza o atendimento foi bom.':id===90?'Hoje revisar proposta\nAté sexta enviar orçamento':'O projeto precisa de revisão. A revisão do projeto foi agendada para sexta. A equipe acompanhará o prazo.');
    else if(node.required||node.tagName==='TEXTAREA')set(node,'Projeto de São Gabriel');
  }
  if(id===79||id===50)set(get('period'),'2024-02');
  if(id>=14&&id<=20){
    attach(get('photos'),[await imageFile('foto.png'),...([17,20].includes(id)?[await imageFile('segunda.png')]:[])]);
    await wait(()=>!root.querySelector('canvas').hidden,'prévia da imagem original');
    if(id===15){set(get('brightness'),'50');get('brightness').dispatchEvent(new Event('change',{bubbles:true}));}
    if([14,15,17,19,20].includes(id)){
      await wait(()=>!root.querySelectorAll('.sc-image-live')[1]?.hidden,'prévia reduzida sem gerar arquivo');
      const live=root.querySelectorAll('.sc-image-live canvas')[1];
      check(live.width<=600&&live.height<=450,'prévia limitada em pixels');
      check(out.hidden,'prévia não oferece download antes da geração');
      check(empty.getBoundingClientRect().height===0,'foto real substitui o exemplo ao selecionar');
      const preview=root.querySelector('#sc-photo-preview'),jump=root.querySelector('.sc-photo-jump');
      if(innerWidth<840){
        check(jump.offsetWidth>0,'atalho da prévia no celular');
        jump.click();check(document.activeElement===preview,'foco na prévia da foto');
        preview.querySelector('.sc-photo-jump').click();
        check(document.activeElement===jump,'volta aos ajustes da foto');
      }else{
        check(preview.getBoundingClientRect().left>=f.getBoundingClientRect().right,'prévia ao lado dos ajustes');
      }
      const dial=root.querySelector('.sc-photo-dial');
      const number=dial.querySelector('input[type=number]'),range=dial.querySelector('input[type=range]');
      const [undo,redo,reset]=root.querySelectorAll('.sc-photo-history button');
      const base=number.value;
      set(range,String(Number(base)+1));range.dispatchEvent(new Event('change',{bubbles:true}));
      check(number.value===range.value&&!undo.disabled,'controle deslizante sincronizado');
      undo.click();check(number.value===base&&range.value===base&&!redo.disabled,'desfazer sem perder a foto');
      redo.click();check(number.value===String(Number(base)+1),'refazer ajuste');
      reset.click();check(reset.disabled,'restaurar ajustes');
      undo.click();undo.click();
      check(number.value===base&&get('photos').files.length,'restaurar também permite desfazer');
      await wait(()=>!root.querySelectorAll('.sc-image-live')[1].hidden,'prévia após desfazer');
      if(id===14)check(live.getContext('2d').getImageData(1,1,1,1).data[3]===0,'transparência da prévia');
      if(id===15){const pixel=live.getContext('2d').getImageData(15,12,1,1).data;check(pixel[0]>=96&&pixel[0]<=104,'brilho imediato');}
      check(root.querySelector('.sc-image-comparison').innerText.includes('50 × 30 px'),'dimensões da imagem original');
      if(id===19)check(root.querySelector('.sc-image-comparison').innerText.includes('100 × 60 px'),'dimensões ampliadas');
      if(id===17){
        set(get('framing'),'contain');
        await wait(()=>!root.querySelectorAll('.sc-image-live')[1].hidden,'enquadrar fotos inteiras');
        set(get('framing'),'cover');
        await wait(()=>!root.querySelectorAll('.sc-image-live')[1].hidden,'restaurar corte');
        check(root.querySelector('.sc-image-comparison').innerText.includes('876 × 444 px'),'geometria final da colagem');
        const before=live.width/live.height;
        set(get('columns'),'1');
        await wait(()=>!root.querySelectorAll('.sc-image-live')[1].hidden&&live.width/live.height<before,'colagem muda orientação sem gerar');
        check(root.querySelector('.sc-image-comparison').innerText.includes('444 × 876 px'),'dimensões recalculadas');
        set(get('columns'),'2');
        await wait(()=>!root.querySelectorAll('.sc-image-live')[1].hidden&&live.width>live.height,'colagem restaurada');
      }
      if(id===20){
        check(root.querySelectorAll('.sc-image-dimensions small').length===2,'dimensões individuais do lote');
        check(root.querySelector('.sc-image-dimensions').innerText.includes('segunda.png'),'nomes dos arquivos');
      }

    }
  }
  if(id>=27&&id<=29){
    attachPdfs(fixtures);
    if(id===28)root.querySelector('ol li button').click();
  }
  if(id===30){
    set(get('title'),'Relatório de São Gabriel');
    set(get('subtitle'),'Resultados do mês');
    set(get('author'),'Equipe TAMÃO');
    set(get('body'),'Primeiro parágrafo.\n\n# Indicadores\n\nSegundo parágrafo.');
    set(get('fontSize'),'18');
    set(get('accent'),'#17335a');
    const draft=root.querySelector('.sc-document-live');
    check(!draft.hidden&&draft.querySelector('h1').textContent==='Relatório de São Gabriel','documento com prévia antes de formatar');
    check(draft.querySelector('h2').textContent==='Indicadores'&&draft.querySelector('.sc-document-subtitle').textContent==='Resultados do mês','hierarquia real');
    check(draft.querySelector('.sc-document-author').textContent==='Equipe TAMÃO'&&draft.querySelector('article').style.fontSize==='18px','autor e tamanho');
    check(root.querySelector('.sc-document-stats').textContent.includes('2 parágrafo(s)')&&out.hidden,'contagem e nenhuma exportação prematura');
  }
  check(f.checkValidity(),'formulário preenchido inválido: '+[...f.elements].filter(n=>n.validity&&!n.validity.valid).map(n=>n.name));
  f.requestSubmit();await wait(()=>!out.hidden,'resultado não apareceu');
  check(empty.getBoundingClientRect().height===0,'área vazia some após gerar');
  if(id===3){check(out.textContent.includes('4006381333931'),'dígito EAN');const c=out.querySelector('canvas'),ctx=c.getContext('2d');check(c.width===476&&ctx.getImageData(3,30,1,1).data[0]===255&&ctx.getImageData(48,30,1,1).data[0]===0,'margem e barras');}
  if(id===9){check(out.textContent.includes('Encontro')&&out.querySelectorAll('td b').length===29,'fevereiro bissexto');}
  if(id===14){const ctx=out.querySelector('canvas').getContext('2d');check(ctx.getImageData(1,1,1,1).data[3]===0&&ctx.getImageData(15,12,1,1).data[3]===255,'remoção seletiva');}
  if(id===15){const pixel=out.querySelector('canvas').getContext('2d').getImageData(15,12,1,1).data;check(pixel[0]>=96&&pixel[0]<=104,'brilho calculado');}
  if(id===17)check(out.querySelector('canvas').width===876,'largura da colagem');
  if(id===19)check(out.querySelector('canvas').width===100,'ampliação');
  if(id===20)check(out.textContent.includes('2 arquivo(s)')&&out.textContent.includes('ZIP')&&out.querySelector('canvas')?.height===360,'prévia e exportação em lote');
  if(id===27)check(out.textContent.includes('Economia:'),'comparação do PDF');
  if(id===28||id===29)check(out.textContent.includes((id===28?'4':'2')+' página(s)'),'páginas do PDF');
  if(id===30){
    check(out.querySelector('article p')&&out.textContent.includes('Baixar documento'),'documento editado');
    check(out.querySelector('.sc-document-sheet').outerHTML===root.querySelector('.sc-document-live .sc-document-sheet').outerHTML,'prévia igual ao documento final');
    set(get('title'),'Relatório revisado');check(out.hidden&&root.querySelector('.sc-document-live h1').textContent==='Relatório revisado','edição invalida exportação anterior');
    f.requestSubmit();await wait(()=>!out.hidden,'documento revisado disponível');
  }
  if(id>=41&&id<=49)check(out.querySelector('canvas').width>=200&&out.textContent.includes('Baixar PNG'),'arte pronta');
  if(id>=52&&id<=60||id===96){const preview=out.querySelector('.sc-page-preview');check(preview?.innerText.includes('Projeto de São Gabriel')&&out.textContent.includes('Baixar página HTML'),'prévia e HTML exportável');}
  if(id===10||id===70||id===97||id===98)check(out.querySelector('textarea[readonly]').value.includes('#convite='),'convite compartilhável');
  if(id===50||id>=61&&id<=80&&id!==70){
    check(out.querySelector('article')&&out.textContent.includes('Editar'),'registro editável');
    if(id===64)check(out.textContent.includes('50,00'),'quantidade vezes preço');
    if(id===63)check(out.textContent.includes('4 un.'),'saldo do estoque');
    if(id===61)check(root.querySelector('a[href="/agenda/"]'),'rota oficial de reservas');
    if(id===79||id===50)check(out.querySelectorAll('td b').length===29,'grade mensal');
    if(id===80)check(out.textContent.includes('50%'),'percentual da meta');
    if(get('date')){const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');check(get('date').value===today,'data padrão restaurada para próximo registro');}
    if([67,77,78].includes(id))check(get('amount').value==='0,00','valor opcional inicial restaurado');
    const filter=get('filter');
    check(filter&&filter.getBoundingClientRect().height>0&&out.querySelector('.sc-ledger-summary strong').textContent==='1 de 1','consulta visível e resumo');
    set(filter,'não existe xyz');check(out.textContent.includes('Nenhum registro corresponde aos filtros.')&&out.querySelector('.sc-ledger-summary strong').textContent==='0 de 1','estado vazio sem apagar dados');
    [...out.querySelectorAll('button')].find(b=>b.textContent==='Mostrar todos os registros').click();
    check(out.querySelector('article')&&out.querySelector('.sc-ledger-summary strong').textContent==='1 de 1','limpar filtros recupera registro');
    const find=(node,label)=>[...node.querySelectorAll('button')].find(n=>n.textContent===label);
    const subject=out.querySelector('article h3').textContent;
    find(out,'Usar como modelo').click();
    check(get('subject').value===subject&&out.querySelectorAll('article').length===1,'modelo não lança uma cópia');
    check(!root.querySelector('.sc-ledger-draft').hidden&&(!get('status')||get('status').selectedIndex===0),'prévia nova com situação inicial');
    find(root,'Cancelar edição').click();
    check(!get('subject').value&&root.querySelector('.sc-ledger-draft').hidden,'cancelar remove o rascunho');
    find(root,'Desfazer última alteração').click();
    check(out.hidden&&find(root,'Desfazer última alteração').hidden,'desfazer a primeira inclusão volta à lista vazia');
  }
  if(id>=81&&id<=90&&![87,89].includes(id)){const v=out.querySelector('textarea')?.value;check(v?.length>=12,'texto editável');if(id===82)check(v.includes('Com certeza'),'correção e explicação');}
  if(id===90){
    const buckets=[
      ['Responder hoje','Ligar agora','Sem prazo, mas urgente'],
      ['Entregar amanhã','Revisar até 17h','Reunião sábado','Visita na terça-feira','Fechar 29/02/2028','Imprimir 1/3','Não é urgente, entregar sexta'],
      ['Anotar sem prazo','Não é urgente','Pagar 31/02','Rever 29/02/2027','Pedir segunda via','Guardar 99/99','Não é para hoje']
    ];
    set(get('text'),buckets.flat().join('\n')+'\nResponder hoje');
    f.requestSubmit();
    const expected=buckets.map((rows,i)=>[['Prioridade imediata','Com prazo indicado','Demais próximos passos'][i],...rows.map(x=>'☐ '+x)].join('\n')).join('\n\n');
    await wait(()=>out.querySelector('textarea')?.value===expected,'prioridades com acentos, negações, duplicatas e dias válidos');
  }
  if(id===87)check(out.textContent.includes('Buenos días'),'tradução ES');
  if(id===89)check(out.querySelector('canvas').width===1080,'ilustração gerada');
  if(id===15){
    attach(get('photos'),[new File(['not an image'],'invalida.png',{type:'image/png'})]);
    await wait(()=>document.querySelector('#sc-status').dataset.error==='true','arquivo inválido com erro legível');
    check(out.hidden&&root.querySelector('canvas').hidden,'resultado e imagem inválidos não permanecem na tela');
    attach(get('photos'),[await imageFile('recuperada.png')]);
    await wait(()=>!root.querySelector('canvas').hidden,'recuperação após arquivo inválido');
    check(document.querySelector('#sc-status').dataset.error==='false','erro anterior removido');
    f.requestSubmit();await wait(()=>!out.hidden,'edição volta a funcionar');
  }
}
export async function checkStudioFocus(evaluate){
  const check=()=>{
    const q=s=>document.querySelector(s),b=q('#ts-focus'),editor=q('#sc-input,.studio-editor,.workspace,.composer-grid');
    const input=editor?.querySelector('input,textarea,select');
    const value=input?.value;
    if(!editor||!b||b.disabled)throw Error('Modo foco indisponível em '+location.pathname);
    b.click();
    if(b.getAttribute('aria-pressed')!=='true'||q('.ts-header').offsetHeight||!editor.offsetWidth||
        document.documentElement.scrollWidth>innerWidth+1)throw Error('Falha no modo foco em '+location.pathname);
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    if(b.getAttribute('aria-pressed')!=='false'||document.activeElement!==b||!editor.isConnected||
       !q('.ts-header').offsetHeight||(input&&(!input.isConnected||input.value!==value)))return false;
    const starter=q('#page-starter');
    if(starter){
      starter.open=true;
      const choice=q('#page-kind');choice.focus();
      q('.ts-guide-link').click();q('.ts-return').click();
      if(document.activeElement!==choice)throw Error('Voltar ao seletor de modelos aberto');
      starter.open=false;
      b.click();
      if(document.activeElement!==b||starter.open)throw Error('Seletor recolhido voltou ao foco');
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    }
    const field=[...editor.querySelectorAll('input,textarea,select')].find(n=>
      !n.matches(':disabled,[readonly],[type=hidden],[type=file],[type=password],[type=submit],[type=button],[type=reset],[type=image]')&&
      !n.closest('[hidden],[inert],details:not([open])')&&n.getClientRects().length&&getComputedStyle(n).visibility==='visible');
    if(!field)return true;
    const initial=field.value,url=location.href;
    field.focus({preventScroll:true});
    if(document.activeElement!==field)throw Error('Campo sem foco em '+location.pathname+' '+(field.id||field.name));
    q('.ts-guide-link').click();
    if(document.activeElement!==q('#ts-search-intent-title'))throw Error('Guia sem foco em '+location.pathname);
    q('.ts-return').click();
    if(document.activeElement!==field||location.href!==url)throw Error('Retorno ao campo em '+location.pathname+' '+(field.id||field.name)+' → '+document.activeElement.id+' '+(location.href===url));
    b.click();
    if(document.activeElement!==field)throw Error('Entrada no modo foco perdeu o campo em '+location.pathname);
    field.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    if(document.activeElement!==field||field.value!==initial||b.getAttribute('aria-pressed')!=='false')
      throw Error('Saída do modo foco perdeu o campo em '+location.pathname);
    const rect=field.getBoundingClientRect();
    if(rect.bottom<=0||rect.top>=innerHeight)throw Error('Campo fora da tela em '+location.pathname);
    b.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});
    return true;
  };
  assert.equal(await evaluate('('+check.toString()+')()'),true,'Voltar mantém o editor e recupera a navegação');
}
export async function testCollection({origin,navigate,evaluate,viewport}){
  for(const width of [360,1280]){
    await viewport(width);
    for(const tool of PUBLIC_COLLECTION){
      const url=origin+'/ferramentas/'+tool.slug+'/';
      await navigate(url);
      await checkStudioFocus(evaluate);
      const expectedService=tool.engine==='presence'?'/#studio':['gerenciar-clientes','emitir-ordem-servico'].includes(tool.slug)?'/agenda/':null;
      const services=await evaluate("Array.from(document.querySelectorAll('[data-studio-service]'),a=>({slug:a.dataset.studioService,href:a.getAttribute('href'),visible:a.getBoundingClientRect().width>0&&a.getBoundingClientRect().height>0}))");
      assert.deepEqual(services,expectedService?[{slug:tool.slug,href:expectedService,visible:true}]:[],tool.slug+' serviços contextuais '+width);
      const exercise=tool.id>=101?exerciseEverydayTool:exerciseTool;
      if(tool.id>=27&&tool.id<=29){
        const inputs=[await pdfFixture('primeiro.pdf',[[120,200],[130,200]])];
        if(tool.id===28)inputs.push(await pdfFixture('segundo.pdf',[[230,200],[240,200]]));
        await evaluate('('+exercise.toString()+')('+attachPdfFixtures.toString()+','+JSON.stringify(inputs)+')');
      }else await evaluate('('+exercise.toString()+')()');
      if(tool.engine==='image')await checkImageInspector(evaluate,tool.id!==17);
      assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),tool.slug+' estourou a largura '+width);
    }
  }
  for(const slug of STUDIO_SUSPENDED_SLUGS){
    await navigate(origin+'/ferramentas/'+slug+'/');
    assert.equal(await evaluate("Boolean(document.querySelector('[data-studio-suspended=true]'))&&!document.querySelector('form, canvas, #sc-controls, script')"),true,slug+' suspended');
    assert.match(await evaluate("document.querySelector('meta[name=robots]').content"),/noindex/);
  }
  console.log('STUDIO_COLLECTION_BROWSER_OK: 74 fluxos gratuitos em 360 e 1280 px; 11 páginas suspensas sem gerador');
}
