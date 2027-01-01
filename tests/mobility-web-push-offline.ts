// Run after the Edge type check with --cached-only --deny-net. Generate a
// fresh application key and browser subscription. Only HTTP is replaced.
function check(value:unknown,label:string){
 if(!value)throw Error("Offline Web Push: "+label);
}
const b64=(a:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(a)))
 .replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const app=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
const device=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
const credentials={
 publicKey:b64(await crypto.subtle.exportKey("raw",app.publicKey)),
 privateKey:(await crypto.subtle.exportKey("jwk",app.privateKey)).d!,
 subject:"https://tamao.com.br",
};
const subscription={
 endpoint:"https://fcm.googleapis.com/fcm/send/isolated-no-such-registration",
 keys:{p256dh:b64(await crypto.subtle.exportKey("raw",device.publicKey)),
  auth:b64(crypto.getRandomValues(new Uint8Array(16)).buffer)}
};
const notice={kind:"mobility_request",title:"Nova solicitação no TAMÃO",
 body:"Abra seus atendimentos para consultar uma nova chamada.",
 tag:"tamao-mobility-pending",url:"/?mobility=1#mobility"};
const options={ttl:90,timeoutMs:8000,urgency:"high" as const};
let packets=0;
const original=globalThis.fetch;
try{
 globalThis.fetch=async (input,init)=>{
  const req=new Request(input,init);
  check(req.url===subscription.endpoint&&req.method==="POST","unexpected destination");
  check(req.headers.get("Content-Encoding")==="aes128gcm","encoding");
  check(req.headers.get("TTL")==="90"&&req.headers.get("Urgency")==="high","expiry or priority");
  check(req.headers.get("Authorization")?.startsWith("vapid "),"missing application signature");
  const bytes=await req.arrayBuffer();
  check(bytes.byteLength>100&&!new TextDecoder().decode(bytes).includes(notice.kind),"plaintext");
  packets++;
  return new Response(null,{status:packets===1?201:410});
 };
 const {sendPushNotification,WebPushError}=await import("npm:@mmmike/web-push@1.0.1/send");
 check(await sendPushNotification(subscription,notice,credentials,options),"acceptance");
 let gone=false;
 try{gone=!(await sendPushNotification(subscription,notice,credentials,options));}
 catch(error){gone=error instanceof WebPushError&&Number(error.statusCode)===410;}
 check(packets===2&&gone,"expired device");
 console.log("PASS: actual Web Push library, ephemeral keys, signed and encrypted requests, simulated 201 / 410, no network");
}finally{globalThis.fetch=original;}
