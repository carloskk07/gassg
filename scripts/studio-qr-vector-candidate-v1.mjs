// Internal QR vector rendering primitive, not a grant, delivery or checkout service.
// Caller must use the existing QR encoder and, in a commercial service, verify a server-side entitlement.
// Do not ship a client flag as authorization. The free PNG tool stays unchanged.
const colors=Object.freeze({black:'#000000',forest:'#12382c',navy:'#102440'});
export function renderStudioQrVector(matrix,{palette='black',quiet=4}={}){
 if(!Array.isArray(matrix)||matrix.length<21||matrix.length>177||(matrix.length-21)%4!==0)throw Error('INVALID_QR_SIZE');
 if(!Object.hasOwn(colors,palette)||!Number.isInteger(quiet)||quiet<4||quiet>12)throw Error('INVALID_QR_STYLE');
 const n=matrix.length,commands=[];
 for(let y=0;y<n;y++){
  if(!Array.isArray(matrix[y])||matrix[y].length!==n)throw Error('INVALID_QR_MATRIX');
  let start=-1;
  for(let x=0;x<=n;x++){
   if(x<n&&typeof matrix[y][x]!=='boolean')throw Error('INVALID_QR_MATRIX');
   const dark=x<n&&matrix[y][x];
   if(dark&&start<0)start=x;
   if(!dark&&start>=0){const len=x-start;commands.push('M'+(start+quiet)+' '+(y+quiet)+'h'+len+'v1h-'+len+'z');start=-1;}
  }
 }
 if(!commands.length)throw Error('EMPTY_QR_MATRIX');
 const size=n+2*quiet;
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+size+' '+size+'" shape-rendering="crispEdges"><rect width="'+size+'" height="'+size+'" fill="#ffffff"/><path fill="'+colors[palette]+'" d="'+commands.join('')+'"/></svg>';
}
