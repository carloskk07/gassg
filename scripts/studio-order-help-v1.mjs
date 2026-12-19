// Paid storefront only. A request goes to the support queue, never to a payment endpoint.
const el=(tag,text)=>{
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  return n;
};
function button(label,fn){
  const n=el('button',label);n.type='button';n.onclick=fn;return n;
}
async function digest(text){
  const raw=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(raw),v=>v.toString(16).padStart(2,'0')).join('');
}
function download(name,text){
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const a=el('a');a.href=url;a.download=name;document.body.append(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);}
}
export async function orderHelpRequest(orderId,contactName,contactValue,acknowledged){
  const name=typeof contactName==='string'?contactName.trim().replace(/\s+/g,' '):'';
  const email=typeof contactValue==='string'?contactValue.trim().toLowerCase():'';
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(orderId)||acknowledged!==true||
    name.length<2||name.length>120||/[\u0000-\u001f\u007f]/.test(name)||email.length>180||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('INVALID_CONTACT');
  const payload={requestKind:'support',acknowledged:true,contactName:name,contactChannel:'email',contactValue:email,
    message:'TAMÃO Studio · Solicito o cancelamento do pedido '+orderId+' e, se já houve pagamento, a análise do reembolso.'};
  // Stable across reloads. Neither the address nor the order ID is sent as a header.
  return {payload,key:'studio-'+await digest(JSON.stringify(payload))};
}
export function mountOrderTools(box,{order,current,submit}){
  const active=()=>box.isConnected&&current()===true;
  const id=order.id;
  const price=(order.grossCents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  let record=null;
  const save=button('Baixar condições em TXT',()=>{
    if(!active()||!record)return;
    const lines=['TAMÃO Studio · Condições aceitas','Pedido '+id,'Produto '+order.productKey,
      'Valor do pedido '+price,'Aceite registrado em '+record.registeredAt,
      'SHA-256 do texto em UTF-8 '+record.digest,'Este documento não comprova pagamento.','',record.text];
    download('tamao-condicoes-'+id+'.txt',lines.join('\n'));
  });
  save.hidden=true;box.append(save);
  const setTerms=data=>{
    record=data?{text:data.text,registeredAt:data.registeredAt,digest:data.digest}:null;
    save.hidden=!record;
  };
  const panel=el('details'),hint=el('p','Pedido '+id+' · '+price);
  panel.style.overflowWrap='anywhere';panel.style.marginBlock='1rem';
  panel.append(el('summary','Solicitar cancelamento ou reembolso'),hint);
  const link=el('a','Outros assuntos e atendimento do TAMÃO');
  link.href='https://tamao.com.br/#contact';link.target='_blank';link.rel='noopener noreferrer';
  if(typeof submit!=='function'){panel.append(link);box.append(panel);return setTerms;}
  const form=el('form'),notice=el('p'),receipt=el('div');
  notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
  form.append(el('p','O atendimento receberá o número deste pedido, seu nome e e-mail para responder. A equipe conferirá a titularidade. Este pedido de atendimento não executa um estorno automático.'));
  function field(title,type,max,autocomplete){
    const label=el('label',title),input=el('input');input.type=type;input.maxLength=max;
    input.autocomplete=autocomplete;input.required=true;
    Object.assign(input.style,{width:'100%',boxSizing:'border-box'});
    label.append(input);form.append(label);return input;
  }
  const name=field('Seu nome','text',120,'name'),email=field('E-mail para resposta','email',180,'email');
  const agree=el('input'),label=el('label');agree.type='checkbox';agree.required=true;
  agree.style.width='auto';label.append(agree,document.createTextNode(' Confirmo a solicitação e o uso destes dados para atendimento.'));form.append(label);
  const send=el('button','Enviar solicitação de cancelamento');send.type='submit';
  form.append(send);panel.append(form,notice,receipt,link);box.append(panel);
  let busy=false,done=false;
  const lock=value=>{for(const n of [name,email,agree,send])n.disabled=value;};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!active()||busy||done)return;
    busy=true;lock(true);notice.textContent='Registrando solicitação…';
    try{
      const {payload,key}=await orderHelpRequest(id,name.value,email.value,agree.checked);
      if(!active())return;
      const response=await submit(payload,{key,current:active});
      if(!active())return;
      const code=response?.protocol;
      if(response?.ok!==true||response.accepted!==true||typeof code!=='string'||!/^[0-9A-F]{8}$/.test(code))throw Error('NO_PROTOCOL');
      done=true;name.value='';email.value='';agree.checked=false;form.remove();
      const status='Solicitação recebida pelo atendimento · Protocolo '+code+'. A confirmação do reembolso é separada.';
      notice.textContent=status;
      receipt.append(button('Baixar protocolo',()=>{
        if(active())download('tamao-atendimento-'+code+'.txt',['TAMÃO Studio · Solicitação de cancelamento e análise de reembolso','Pedido '+id,status].join('\n'));
      }));
    }catch(error){
      if(!active())return;
      notice.textContent=error.message==='INVALID_CONTACT'?'Confira o nome, o e-mail e a confirmação.':
        error.status===429?'Limite de envios atingido. Use o atendimento abaixo ou tente mais tarde.':
        'Ainda não foi possível confirmar o protocolo. Tente novamente com os mesmos dados ou use o atendimento abaixo.';
    }finally{busy=false;if(!done&&active())lock(false);}
  };
  return setTerms;
}
