import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../scripts/portal-mobile-performance.mjs',import.meta.url),'utf8');
const start=source.indexOf('let ws=null,target=null,seq=0,blockedExternal=0;');
const end=source.indexOf('async function evaluate(',start);
assert.ok(start>=0&&end>start);
let n=0;
const calls=[],sockets=[],commands=[];
class FakeSocket {
 static OPEN=1;readyState=1;listeners=new Map();
 constructor(url){this.url=String(url);sockets.push(this);queueMicrotask(()=>this.emit('open',{}));}
 addEventListener(name,cb){this.listeners.set(name,cb);}
 emit(name,event){this.listeners.get(name)?.(event);}
 send(raw){const m=JSON.parse(raw);commands.push(m);queueMicrotask(()=>this.emit('message',{data:JSON.stringify({id:m.id,result:{}})}));}
 close(){this.readyState=3;this.emit('close',{});}
}
const fetchMock=async(url,options)=>{
 calls.push({url:String(url),method:options?.method||'GET'});
 if(url.pathname==='/json/new')return {ok:true,json:async()=>({id:'target-'+(++n),webSocketDebuggerUrl:'ws://127.0.0.1:9226/devtools/page/target-'+n})};
 return {ok:true};
};
const f=vm.runInNewContext(source.slice(start,end)+'\n({open:openSampleTarget,close:closeSampleTarget,send,blocked:()=>blockedExternal})',{
 assert,URL,WebSocket:FakeSocket,fetch:fetchMock,DEBUG:new URL('http://127.0.0.1:9226'),BASE:new URL('http://127.0.0.1:4187/'),setTimeout,clearTimeout
});
await f.open();
assert.equal(calls[0].method,'PUT');
assert.match(calls[0].url,/\/json\/new\?about:blank$/);
const first=sockets[0];
const paused=(url,method,id)=>first.emit('message',{data:JSON.stringify({method:'Fetch.requestPaused',params:{request:{url,method},requestId:id}})});
paused('http://127.0.0.1:4187/customer/','GET','local');
paused('http://127.0.0.1:4187/customer/','POST','write');
paused('https://example.com','GET','external');
paused('invalid','GET','invalid');
await new Promise(resolve=>setImmediate(resolve));
assert.equal(f.blocked(),3);
assert.deepEqual(commands.filter(x=>x.method.startsWith('Fetch.')).map(x=>[x.method,x.params.requestId]),[
 ['Fetch.continueRequest','local'],['Fetch.failRequest','write'],['Fetch.failRequest','external'],['Fetch.failRequest','invalid']
]);
await f.close('observer');
assert.ok(calls.some(x=>x.url.endsWith('/json/close/target-1')));
await f.open();
assert.equal(sockets.length,2);
assert.notEqual(sockets[1].url,first.url);
paused('https://stale.example','GET','stale');
assert.equal(f.blocked(),3);
await f.send('Page.enable');
await f.close(null);
assert.ok(calls.some(x=>x.url.endsWith('/json/close/target-2')));
assert.match(source,/Page\.bringToFront/);
assert.match(source,/await closeSampleTarget\(observerId\);observerId=null/);
console.log('Mobile diagnostic target lifecycle and local-only interception: OK');
