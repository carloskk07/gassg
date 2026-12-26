import assert from 'node:assert/strict';
import {removeColor,sharpen} from '../scripts/studio-collection/image-pixels.js';

function raster(rows){
  return {width:rows[0].length,height:rows.length,
    data:Uint8ClampedArray.from(rows.flatMap(row=>row.flatMap(v=>Array.isArray(v)?v:[v,v,v,255])))};
}
const line=values=>raster([values,values,values]);
const at=(image,x,y=1)=>Array.from(image.data.slice((y*image.width+x)*4,(y*image.width+x+1)*4));
const alpha=(image,x,y)=>at(image,x,y)[3];
const ring=[
 [255,255,255,255,255,255,255],
 [255,150,150,150,150,150,255],
 [255,150,45,45,45,150,255],
 [255,150,45,255,45,150,255],
 [255,150,45,45,45,150,255],
 [255,150,150,150,150,150,255],
 [255,255,255,255,255,255,255]
];
const basic=raster(ring);
removeColor(basic,'#ffffff',40,true);
assert.equal(alpha(basic,0,0),0);
assert.deepEqual(at(basic,3),[150,150,150,255],'off by default');
assert.equal(alpha(basic,3,3),255,'protected island');
const clean=raster(ring);
removeColor(clean,'#ffffff',40,true,0,100);
for(const [x,y] of [[3,1],[3,5],[1,3],[5,3]])assert.deepEqual(at(clean,x,y),[45,45,45,128]);
assert.deepEqual(at(clean,3,2),[45,45,45,255]);
assert.deepEqual(at(clean,3,3),[255,255,255,255]);
const global=raster(ring);
removeColor(global,'#ffffff',40,false);
assert.equal(alpha(global,3,3),0,'global match');
const green=line([[0,255,0,255],[100,135,5,255],[200,15,10,255],[200,15,10,255]]);
removeColor(green,'#00ff00',20,true,0,100);
assert.deepEqual(at(green,1),[200,15,10,128],'green spill');
const art=line([255,[50,90,10,255],45,45,45,[45,45,45,90],255]);
removeColor(art,'#ffffff',20,true,100,100);
assert.deepEqual(at(art,1),[50,90,10,255],'genuine colour');
assert.deepEqual(at(art,5),[45,45,45,90],'native transparency');
const hole=line([255,45,200,[0,0,0,0],200,45,255]);
removeColor(hole,'#ffffff',40,true,100,100);
assert.equal(alpha(hole,2),255,'transparent holes do not seed feathering');
const soft=line([255,195,15,15,195,255]);
removeColor(soft,'#ffffff',40,true,100,100);
assert.equal(alpha(soft,1),64,'no double attenuation');
const tiny=line([255]);
removeColor(tiny,'#ffffff',0,true,100,100);
assert.equal(alpha(tiny,0),0);
const opaque=line([10,10,45,180,215,215,215]);
const initial=opaque.data.slice();
sharpen(opaque,0);
assert.deepEqual(opaque.data,initial);
sharpen(opaque,1);
assert.ok(at(opaque,2)[0]<45&&at(opaque,3)[0]>180,'sharpen transition');
assert.ok([0,1,2,3,4,5,6].every(x=>at(opaque,x)[0]>=10&&at(opaque,x)[0]<=215&&alpha(opaque,x)===255),'no overshoot');
for(const values of [[80,82,79,81,82],[0,0,255,255,255],[0,0,90,[30,30,30,40],210,210],[23]]){
  const sample=line(values),before=sample.data.slice();
  sharpen(sample,1);
  assert.deepEqual(sample.data,before,'protect noise, hard steps, small images and alpha');
}
console.log('STUDIO_IMAGE_PIXELS_OK · cutout, spill, feather, detail, local range and transparency');
