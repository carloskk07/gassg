/* TAMÃO • local distance estimates, not turn-by-turn navigation.
   The only input data is the versioned ODbL graph in assets/mobility. */
(function(){
 'use strict';
 const city='RS/sao-gabriel';
 const xy=(p)=>[p.lon*96000,p.lat*111195];
 const distance=(a,b)=>Math.hypot((a.lat-b.lat)*111195,(a.lon-b.lon)*96000);
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
   .replace(/[^a-z0-9]+/g,' ').trim();
 const check=(ok)=>{if(!ok)throw Error('Malha viária inválida');};
 const modeBit=mode=>mode==='moto'?4:mode==='carro'?1:0;
 function point(lat,lon){
  check(Number.isInteger(lat)&&Number.isInteger(lon)&&lat>=-3041700&&lat<=-3026300&&lon>=-5441700&&lon<=-5424500);
  return {lat:lat/1e5,lon:lon/1e5};
 }
 function heapPush(queue,row){
  let k=queue.length;
  while(k>0){
   const up=(k-1)>>1;
   if(queue[up].cost<=row.cost)break;
   queue[k]=queue[up];k=up;
  }
  queue[k]=row;
 }
 function heapPop(queue){
  const first=queue[0],last=queue.pop();
  if(!queue.length)return first;
  let i=0;
  while(2*i+1<queue.length){
   let child=i*2+1;
   if(child+1<queue.length&&queue[child+1].cost<queue[child].cost)child++;
   if(queue[child].cost>=last.cost)break;
   queue[i]=queue[child];i=child;
  }
  queue[i]=last;
  return first;
 }
 function load(data){
  check(data?.version===1&&data.city===city&&Array.isArray(data.nodes)&&data.nodes.length>1&&data.nodes.length<150000&&
   Array.isArray(data.ways)&&data.ways.length<80000&&Array.isArray(data.names)&&data.names.every(s=>typeof s==='string'&&s.length<=110)&&
   Array.isArray(data.turns)&&Array.isArray(data.places)&&/^\d{4}-\d{2}-\d{2}$/.test(data.asOf));
  const nodes=data.nodes.map(([lat,lon])=>point(lat,lon)),adj=nodes.map(()=>[]),labels=nodes.map(()=>new Set());
  const edges=[],rules=new Map(),valid=i=>Number.isInteger(i)&&i>=0&&i<nodes.length;
  data.ways.forEach(([name,flags,...chain],way)=>{
   check(Number.isInteger(name)&&name>=0&&name<data.names.length&&Number.isInteger(flags)&&flags>0&&flags<16&&chain.length>=2&&chain.every(valid));
   for(let n=1;n<chain.length;n++){
    const a=chain[n-1],b=chain[n],m=distance(nodes[a],nodes[b]);
    if(a===b||m<0.1)continue;
    edges.push({a,b,m,way,flags});
    if(flags&5)adj[a].push({to:b,m,way,bits:flags&5});
    if(flags&10)adj[b].push({to:a,m,way,bits:(flags>>1)&5});
    if(name){labels[a].add(name);labels[b].add(name);}
   }
  });
  for(const [via,from,to,mask,only] of data.turns){
   check(valid(via)&&data.ways[from]&&data.ways[to]&&[1,2].includes(mask)&&[0,1].includes(only));
   if(!rules.has(via))rules.set(via,[]);
   rules.get(via).push({from,to,bit:mask===1?1:4,only});
  }
  function allowed(at,from,to,bit){
   if(from<0||!rules.has(at))return true;
   let constrained=false,permitted=false;
   for(const rule of rules.get(at))if(rule.from===from&&rule.bit===bit){
    if(!rule.only&&rule.to===to)return false;
    if(rule.only){constrained=true;if(rule.to===to)permitted=true;}
   }
   return !constrained||permitted;
  }
  const locations=[],seen=new Map();
  function add(label,p,place){
   if(label.length>115)return;
   const key=normalize(label);
   if(!key)return;
   const same=seen.get(key)||[];
   if(same.some(x=>distance(x,p)<60))return;
   const suffix=same.length?' ('+(same.length+1)+')':'';
   same.push(p);seen.set(key,same);
   locations.push({id:locations.length,label:label+suffix,lat:p.lat,lon:p.lon,place,search:normalize(label+suffix)});
  }
  for(const [name,lat,lon] of data.places){
   check(typeof name==='string'&&name.length<=92);
   add(name,point(lat,lon),true);
  }
  labels.forEach((names,index)=>{
   const streets=[...names].map(i=>data.names[i]).filter(Boolean).sort();
   for(let a=0;a<streets.length;a++)for(let b=a+1;b<streets.length;b++)
    add(streets[a]+' × '+streets[b],nodes[index],false);
  });
  function find(value,limit=7){
   const term=normalize(value).slice(0,120);
   const words=term.split(' ').filter(x=>!['r','av','rua','avenida','de','da','do','dos','das'].includes(x));
   const matches=[];
   for(const p of locations){
    if(!term){if(p.place)matches.push([1,p]);continue;}
    if(!words.length||!words.every(x=>p.search.includes(x)))continue;
    const rank=p.search===term?0:p.search.startsWith(term)?1:p.place?2:3;
    matches.push([rank,p]);
   }
   return matches.sort((a,b)=>a[0]-b[0]||a[1].label.localeCompare(b[1].label,'pt-BR')).slice(0,limit).map(x=>x[1]);
  }
  function snap(p,bit){
   if(!bit||!Number.isFinite(p?.lat)||!Number.isFinite(p?.lon))return null;
   const [x,y]=xy(p);
   let best=null;
   for(const edge of edges){
    if(!(edge.flags&(bit*3)))continue;
    const a=nodes[edge.a],b=nodes[edge.b];
    const [ax,ay]=xy(a),[bx,by]=xy(b),dx=bx-ax,dy=by-ay;
    const f=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
    const gap=Math.hypot(ax+dx*f-x,ay+dy*f-y);
    if(gap>140||best&&gap>=best.gap)continue;
    best={edge,f,gap,p:{lat:a.lat+(b.lat-a.lat)*f,lon:a.lon+(b.lon-a.lon)*f}};
    if(gap<0.01)break;
   }
   return best;
  }
  function route(a,b,mode){
   const bit=modeBit(mode),start=snap(a,bit),end=snap(b,bit);
   if(!start||!end||distance(start.p,end.p)<15)return null;
   const q=[],best=new Map(),last=end.edge,first=start.edge;
   let winner=null;
   const finish=(prev,cost)=>{if(!winner||cost<winner.cost)winner={prev,cost}};
   function push(to,way,cost,prev){
    const key=rules.has(to)?to+':'+way:to;
    if(cost>60000||(best.get(key)??Infinity)<=cost)return;
    best.set(key,cost);heapPush(q,{to,way,cost,prev,key});
   }
   // Snap to segments, never round the journey to a pair of intersection nodes.
   if(first===last&&first.flags&(start.f<end.f?bit:bit*2))finish(null,first.m*Math.abs(end.f-start.f));
   if(start.f<1e-6)push(first.a,-1,0,null);
   else if(start.f>1-1e-6)push(first.b,-1,0,null);
   else{
    if(first.flags&bit)push(first.b,first.way,first.m*(1-start.f),null);
    if(first.flags&(bit*2))push(first.a,first.way,first.m*start.f,null);
   }
   while(q.length){
    const row=heapPop(q),{to,way,cost,key}=row;
    if(winner&&cost>=winner.cost)break;
    if(best.get(key)!==cost)continue;
    if(to===last.a&&end.f<1e-6||to===last.b&&end.f>1-1e-6)finish(row,cost);
    if(allowed(to,way,last.way,bit)){
     if(to===last.a&&last.flags&bit)finish(row,cost+last.m*end.f);
     if(to===last.b&&last.flags&(bit*2))finish(row,cost+last.m*(1-end.f));
    }
    for(const edge of adj[to]){
     if(!(bit&edge.bits)||!allowed(to,way,edge.way,bit)||edge.to===row.prev?.to)continue;
     push(edge.to,edge.way,cost+edge.m,row);
    }
   }
   if(!winner||winner.cost>60000)return null;
   const path=[end.p];
   for(let r=winner.prev;r;r=r.prev)path.push(nodes[r.to]);
   path.push(start.p);
   return {km:winner.cost/1000,road:true,line:false,path:path.reverse(),gap:Math.ceil(Math.max(start.gap,end.gap))};
  }
  // Project just the local street segments behind the result. No tile requests.
  function drawing(path){
   const projected=path.map(xy);
   const xs=projected.map(p=>p[0]),ys=projected.map(p=>p[1]);
   const west=Math.min(...xs),east=Math.max(...xs),south=Math.min(...ys),north=Math.max(...ys);
   const centreX=(west+east)/2,centreY=(north+south)/2;
   const scale=Math.min(384/Math.max(60,east-west),192/Math.max(60,north-south));
   const project=([x,y])=>[Math.round(224+scale*(x-centreX)),Math.round(128-scale*(centreY-y))];
   const roadPoints=nodes.map(p=>project(xy(p)));
   const lines=[];
   for(const {a,b} of edges){
    const [x1,y1]=roadPoints[a],[x2,y2]=roadPoints[b];
    if(Math.min(x1,x2)>448||Math.max(x1,x2)<0||Math.min(y1,y2)>256||Math.max(y1,y2)<0)continue;
    lines.push('M'+x1+','+y1+'L'+x2+','+y2);
   }
   const dots=projected.map(project);
   return {streets:lines.join(''),route:'M'+dots.join('L'),start:dots[0],end:dots[dots.length-1]};
  }
  return {city,asOf:data.asOf,locations,find,route,drawing};
 }
 globalThis.tamaoStreetGraph=Object.freeze({load});
})();
