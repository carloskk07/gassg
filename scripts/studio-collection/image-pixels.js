// All edits happen on the local output buffer. Only pixels removed in this
// pass can seed an edge; existing transparent holes are never matte samples.
export function removeColor({data:a,width:w,height:h},hex,tolerance,edges,feather=0,spill=0){
  const [r,g,b]=hex.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16));
  const n=w*h, seen=1, removed=2, boundary=3;
  const mask=edges||feather||spill?new Uint8Array(n):null;
  const distance=i=>Math.max(Math.abs(a[4*i]-r),Math.abs(a[4*i+1]-g),Math.abs(a[4*i+2]-b));
  if(edges){
    // Transparent space connects the outside; opaque islands remain protected.
    const queue=new Uint32Array(n);
    let take=0,add=0;
    function visit(i){
      if(mask[i])return;
      mask[i]=seen;
      if(a[4*i+3]){
        if(distance(i)>tolerance)return;
        mask[i]=removed;
        a[4*i+3]=0;
      }
      queue[add++]=i;
    }
    for(let x=0;x<w;x++){visit(x);visit(n-w+x);}
    for(let y=0;y<n;y+=w){visit(y);visit(y+w-1);}
    while(take<add){
      const i=queue[take++],x=i%w;
      if(x)visit(i-1);
      if(x<w-1)visit(i+1);
      if(i>=w)visit(i-w);
      if(i+w<n)visit(i+w);
    }
  }else{
    for(let i=0;i<n;i++)if(a[4*i+3]&&distance(i)<=tolerance){
      a[4*i+3]=0;
      if(mask)mask[i]=removed;
    }
  }
  if(!feather&&!spill)return;

  // Mark the whole one-pixel rim before editing so no result can depend on
  // traversal order. Never unmix already translucent artwork or a thin line
  // without a reliable opaque interior sample.
  for(let i=0;i<n;i++){
    if(a[4*i+3]!==255)continue;
    const x=i%w;
    if((x&&mask[i-1]===removed)||(x<w-1&&mask[i+1]===removed)||
       (i>=w&&mask[i-w]===removed)||(i+w<n&&mask[i+w]===removed))mask[i]=boundary;
  }

  // P = background + coverage * (foreground - background). Reject low
  // contrast and off-axis colours so genuine coloured outlines survive.
  function estimate(p,j){
    const k=4*j;
    if(mask[j]===boundary||a[k+3]!==255)return 1;
    const x=a[k]-r,y=a[k+1]-g,z=a[k+2]-b,energy=x*x+y*y+z*z;
    if(energy<48*48)return 1;
    const dr=a[p]-r,dg=a[p+1]-g,db=a[p+2]-b;
    const t=(dr*x+dg*y+db*z)/energy;
    if(t<0.15||t>0.96)return 1;
    const residual=Math.max(Math.abs(dr-t*x),Math.abs(dg-t*y),Math.abs(db-t*z));
    return residual<12?1-(1-t)*(1-residual/12):1;
  }
  for(let i=0;i<n;i++){
    if(mask[i]!==boundary)continue;
    const p=i*4,x=i%w;
    const soft=feather?Math.max(0,Math.min(1,(distance(i)-tolerance)/(feather*.8))):1;
    let coverage=1;
    if(spill){
      if(x&&x<w-1){
        if(mask[i-1]===removed)coverage=estimate(p,i+1);
        if(mask[i+1]===removed)coverage=Math.min(coverage,estimate(p,i-1));
      }
      if(i>=w&&i+w<n){
        if(mask[i-w]===removed)coverage=Math.min(coverage,estimate(p,i+w));
        if(mask[i+w]===removed)coverage=Math.min(coverage,estimate(p,i-w));
      }
      coverage=1-(1-coverage)*spill/100;
      if(coverage<1){
        a[p]=r+(a[p]-r)/coverage;
        a[p+1]=g+(a[p+1]-g)/coverage;
        a[p+2]=b+(a[p+2]-b)/coverage;
      }
    }
    // Combining controls must not attenuate the same edge twice.
    a[p+3]=Math.round(255*Math.min(soft,coverage));
  }
}

// Three scanlines of immutable luminance replace a second full RGBA buffer.
// Skip transparency, suppress noise and keep detail inside the local range.
export function sharpen({data:a,width:w,height:h},amount){
  if(!amount||w<3||h<3)return;
  let top=new Float32Array(w),mid=new Float32Array(w),bottom=new Float32Array(w);
  function read(row,y){
    for(let x=0,p=4*y*w;x<w;x++,p+=4){
      row[x]=a[p+3]===255?(54*a[p]+183*a[p+1]+19*a[p+2])/256:-1;
    }
  }
  read(top,0);read(mid,1);
  for(let y=1;y<h-1;y++){
    read(bottom,y+1);
    for(let x=1;x<w-1;x++){
      const l=mid[x-1],c=mid[x],r=mid[x+1],u=top[x],d=bottom[x];
      const ul=top[x-1],ur=top[x+1],dl=bottom[x-1],dr=bottom[x+1];
      const low=Math.min(l,r,u,d,ul,ur,dl,dr);
      if(c<0||low<0)continue;
      const high=Math.max(l,r,u,d,ul,ur,dl,dr);
      if(high-low<6)continue;
      const detail=c-((l+r+u+d)*2+ul+ur+dl+dr)/12;
      const gain=amount*1.8*Math.min(1,Math.max(0,(Math.abs(detail)-1.5)/5));
      if(!gain)continue;
      const p=4*(y*w+x);
      const step=Math.max(low-c,-a[p],-a[p+1],-a[p+2],
        Math.min(high-c,255-a[p],255-a[p+1],255-a[p+2],detail*gain));
      a[p]+=step;a[p+1]+=step;a[p+2]+=step;
    }
    const swap=top;top=mid;mid=bottom;bottom=swap;
  }
}
