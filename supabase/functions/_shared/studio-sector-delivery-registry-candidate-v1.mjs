// Candidate registry of exact product-specific fulfillment contracts, not offers or grants.
// Keep this server-local registry independent of browser modules; CI verifies profile coverage.
const sectors=Object.freeze(["restaurante","confeitaria","barbearia","laboratorio-protese","oficina","comercio","eventos","fotografia","artesanato","jardinagem","limpeza","reforma","educacao","rural","loja-online","assistencia","grafica","estetica-auto","entregas","freelancer","padaria","pizzaria","lancheria","sorveteria","floricultura","petshop","banho-tosa","salao-beleza","manicure","costura","marcenaria","serralheria","eletricista","encanador","pintor","vidracaria","hotelaria","turismo","locacao","transportadora","mudancas","estacionamento","lavanderia","papelaria","produtor-conteudo","marketing","associacao","feirante","reparos-celular","personalizados"]);
const kinds=Object.freeze([
 Object.freeze({kind:'suite',prefix:'studio_suite',resourcePrefix:'suite',unit:'package',maxUnits:1,deliverables:Object.freeze(['marketing ZIP','customer ZIP','internal ZIP','operations ZIP','HTML guide'])}),
 Object.freeze({kind:'planner',prefix:'studio_planner',resourcePrefix:'planner',unit:'package',maxUnits:1,deliverables:Object.freeze(['planning HTML','planning CSV','integrity manifest'])}),
 Object.freeze({kind:'campaign',prefix:'studio_campaign',resourcePrefix:'campaign',unit:'package',maxUnits:1,deliverables:Object.freeze(['3 SVG','3 PNG','printable HTML','caption JSON','integrity manifest'])})
]);
export const STUDIO_SECTOR_DELIVERY_SPECS=Object.freeze(sectors.flatMap(sector=>kinds.map(k=>Object.freeze({productKey:k.prefix+'_'+sector.replaceAll('-','_'),resource:k.resourcePrefix+':'+sector,unit:k.unit,maxUnits:k.maxUnits,version:'v1',kind:k.kind,sector,deliverables:k.deliverables}))));
const index=new Map(STUDIO_SECTOR_DELIVERY_SPECS.map(s=>[s.productKey,s]));
if(index.size!==STUDIO_SECTOR_DELIVERY_SPECS.length)throw Error('DUPLICATE_STUDIO_PRODUCT');
export function studioSectorDeliverySpec(productKey){return index.get(productKey)||null;}
