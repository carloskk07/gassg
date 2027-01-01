import assert from 'node:assert/strict';
import fs from 'node:fs';
import '../js/mobility-roads.js';

const file=new URL('../assets/mobility/rs-sao-gabriel-v1.json',import.meta.url);
const data=JSON.parse(fs.readFileSync(file,'utf8'));
const {load}=globalThis.tamaoStreetGraph;
assert.match(data.attribution,/OpenStreetMap contributors/);
assert.equal(data.license,'https://opendatacommons.org/licenses/odbl/1-0/');
assert.ok(data.ways.length>1000&&data.names.length>350&&data.places.length>80);
assert.ok(data.turns.length>10&&data.ways.some(w=>w[1]===5));
const streets=load(data);
const plaza=streets.find('praca fernando')[0],station=streets.find('rodoviaria de sao')[0];
assert.match(plaza.label,/Praça Fernando Abbott/);
assert.match(station.label,/Rodoviária de São Gabriel/);
assert.ok(streets.find('fernando',50).some(p=>p.label.includes(' × ')));
assert.equal(streets.find('cidade que nao existe').length,0);
for(const mode of ['moto','carro']){
 const outward=streets.route(plaza,station,mode);
 const inbound=streets.route(station,plaza,mode);
 assert.ok([outward,inbound].every(r=>r.road&&!r.line&&r.km>2&&r.km<4&&r.gap<=140&&r.path.length>10));
 assert.notEqual(inbound.km.toFixed(2),outward.km.toFixed(2),'Directed distance in the city centre');
 const drawing=streets.drawing(outward.path);
 assert.match(drawing.route,/^M[0-9,L]+$/);
 assert.ok(drawing.streets.length>200&&drawing.start.every(Number.isFinite));
 assert.equal(streets.route(plaza,plaza,mode),null);
 assert.equal(streets.route({lat:-30.2,lon:-54.32},station,mode),null);
 assert.equal(streets.route({lat:null,lon:0},station,mode),null);
}
assert.equal(streets.route(plaza,station,'bike'),null);
assert.throws(()=>load({...data,version:2}));
assert.throws(()=>load({...data,ways:[[1,15,0,-1]]}));
assert.throws(()=>load({...data,nodes:[[0,0],[4,5]]}));

// A one-way block, a two-way motorcycle exception, a longer south detour,
// a disconnected island and a banned turn. All pass/fail without a network.
const nodes=[[-3033000,-5432000],[-3033000,-5431800],[-3033000,-5431600],
 [-3033200,-5431800],[-3033200,-5431600],[-3032600,-5431200],[-3032600,-5431000]];
const points=nodes.map(([lat,lon])=>({lat:lat/1e5,lon:lon/1e5}));
const [a,b,c,d,e,f]=points;
const sample={version:1,city:data.city,asOf:'2026-02-01',nodes,names:['','Rua A','Rua B'],
 ways:[[1,15,0,1],[2,13,1,2],[1,15,1,3,4,2],[2,15,5,6]],places:[],turns:[]};
const unrestricted=load(sample);
assert.ok(unrestricted.route(c,b,'carro').km>0.6);
assert.ok(unrestricted.route(c,b,'moto').km<0.2);
assert.equal(unrestricted.route(a,f,'carro'),null);
const half={lat:a.lat,lon:(a.lon+b.lon)/2};
assert.ok(Math.abs(unrestricted.route(half,b,'moto').km-0.096)<0.0001);
const banned=load({...sample,turns:[[1,0,1,1,0]]});
assert.ok(banned.route(a,c,'carro').km>0.8);
assert.ok(banned.route(a,c,'moto').km<0.4);
const only=load({...sample,turns:[[1,0,2,2,1]]});
assert.ok(only.route(a,c,'moto').km>0.8);
assert.ok(only.route(a,c,'carro').km<0.4);
const noExit=load({...sample,ways:[[1,5,0,1,2],[2,15,5,6]]});
assert.equal(noExit.route(c,a,'moto'),null);
assert.equal(noExit.route(half,a,'carro'),null);
assert.ok(noExit.route(a,half,'carro'));
console.log('São Gabriel ·',streets.asOf,streets.locations.length,'locais e cruzamentos · sentidos, retornos, conversões, projeção, cobertura e dois veículos OK');
