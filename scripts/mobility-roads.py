"""Build TAMÃO's public street graph from a *fixed* urban OSM extract.

No user locations, house numbers, accounts or vehicle traces are inputs.
Input: OSM XML for the São Gabriel area. Output: a reviewable ODbL database.
"""
import sys
import json
from pathlib import Path
from datetime import date
import xml.etree.ElementTree as ET

BOUNDS = (-54.416, -30.416, -54.246, -30.264)
ROADS = {'motorway','motorway_link','trunk','trunk_link','primary','primary_link',
         'secondary','secondary_link','tertiary','tertiary_link','residential',
         'unclassified','living_street','service','road'}
ALLOWED = {'yes','permissive','designated','official'}
PUBLIC = {'school','university','hospital','bus_station','clinic','townhall','theatre',
          'library','police','college','courthouse','marketplace','fire_station','arts_centre',
          'post_office','community_centre','fuel','bank','pharmacy','museum'}
def clean(value):
    return ' '.join((value or '').split())[:100]

def flags(tags, node=False):
    highway = tags.get('highway')
    if not node and (highway not in ROADS or tags.get('area')=='yes' or
                     tags.get('service') in ('driveway','parking_aisle','drive-through','emergency_access') or
                     tags.get('construction') or tags.get('proposed') or tags.get('ford')=='yes' or
                     tags.get('access:conditional') or tags.get('motor_vehicle:conditional') or tags.get('oneway:conditional')):
        return 0
    bits = 0
    for vehicle, offset in [('motorcar',0),('motorcycle',2)]:
        access = next((tags[k] for k in (vehicle,'motor_vehicle','vehicle','access') if k in tags),None)
        if access and access not in ALLOWED:
            continue
        if node and tags.get('barrier') not in (None,'no','entrance','toll_booth','cattle_grid','border_control') and not access:
            continue
        if not node and tags.get(vehicle+':conditional'):
            continue
        default = 'yes' if highway in ('motorway','motorway_link') or tags.get('junction')=='roundabout' else 'no'
        one = tags.get('oneway:'+vehicle,tags.get('oneway:motor_vehicle',tags.get('oneway',default)))
        direction = {'yes':1,'true':1,'1':1,'-1':2,'reverse':2,'no':3,'0':3,'false':3}.get(one,0)
        for suffix,bit in [('forward',1),('backward',2)]:
            if any(tags.get(k+':'+suffix,'yes') not in ALLOWED for k in (vehicle,'vehicle','motor_vehicle','access')):
                direction &= ~bit
        bits |= direction << offset
    return bits

def inside(p):
    lat,lon=p
    return BOUNDS[0]<lon<BOUNDS[2] and BOUNDS[1]<lat<BOUNDS[3]

def generate(root):
    pts, masks, poi = {}, {}, {}
    def landmark(t,p):
        name=clean(t.get('name'))
        if not 3<=len(name)<=82 or not inside(p):
            return
        if (t.get('amenity') in PUBLIC or t.get('leisure') in ('park','stadium','sports_centre') or
            t.get('place')=='square' or t.get('tourism') in ('museum','attraction') or
            t.get('shop') in ('supermarket','mall') or t.get('public_transport')=='station'):
            poi[name,round(p[0],4),round(p[1],4)]=[name,round(p[0]*1e5),round(p[1]*1e5)]
    for node in root.iter('node'):
        n=node.get('id')
        p=(float(node.get('lat')),float(node.get('lon')))
        if not inside(p):
            continue
        pts[n]=p
        if node.find('tag') is not None:
            tags={a.get('k'):a.get('v') for a in node.findall('tag')}
            masks[n]=flags(tags,True)
            landmark(tags,p)
    names={'':0}
    refs={}
    ways=[]
    way_ids={}
    def index(n):
        return refs.setdefault(n,len(refs))
    for way in root.iter('way'):
        tags={a.get('k'):a.get('v') for a in way.findall('tag')}
        seq=[a.get('ref') for a in way.findall('nd')]
        if 'name' in tags and seq and all(n in pts for n in seq):
            landmark(tags,tuple(sum(pts[n][i] for n in seq)/len(seq) for i in (0,1)))
        mask=flags(tags)
        if not mask:
            continue
        name=clean(tags.get('name') or tags.get('ref'))
        path=[]
        prev_mask=0
        for a,b in zip(seq,seq[1:]):
            m=mask & masks.get(a,15) & masks.get(b,15) if a in pts and b in pts and a!=b else 0
            if not m:
                path=[]
                continue
            if not path or prev_mask!=m:
                path=[names.setdefault(name,len(names)),m,index(a)]
                way_ids.setdefault(way.get('id'),[]).append(len(ways))
                ways.append(path)
            path.append(index(b))
            prev_mask=m
    turns=set()
    for rel in root.iter('relation'):
        t={a.get('k'):a.get('v') for a in rel.findall('tag')}
        if t.get('type')!='restriction':
            continue
        members=rel.findall('member')
        via=[refs[z.get('ref')] for z in members if z.get('role')=='via' and z.get('type')=='node' and z.get('ref') in refs]
        if len(via)!=1:
            continue
        def indices(role):
            return [w for m in members if m.get('role')==role for w in way_ids.get(m.get('ref'),[]) if via[0] in ways[w][2:]]
        exceptions=t.get('except','').replace(';',' ').split()
        for mode,bit in [('motorcar',1),('motorcycle',2)]:
            k=t.get('restriction:'+mode,t.get('restriction:motor_vehicle',t.get('restriction','')))
            if mode in exceptions or 'motor_vehicle' in exceptions or not k.startswith(('only_','no_')):
                continue
            for a in indices('from'):
                for b in indices('to'):
                    if a==b and k=='no_u_turn':
                        continue
                    turns.add((via[0],a,b,bit,int(k.startswith('only_'))))
    return dict(version=1,city='RS/sao-gabriel',attribution='© OpenStreetMap contributors',
                source='https://download.geofabrik.de/south-america/brazil/sul.html',
                copyright='https://www.openstreetmap.org/copyright',
                license='https://opendatacommons.org/licenses/odbl/1-0/',
                bounds=BOUNDS,names=list(names),
                nodes=[[round(v*1e5) for v in pts[n]] for n in refs],
                ways=ways,turns=sorted(turns),places=sorted(poi.values()))

if __name__=='__main__':
    root=ET.parse(sys.argv[1]).getroot()
    if root.tag!='osm' or root.find('remark') is not None:
        raise ValueError('OSM extract unavailable or incomplete')
    data=generate(root)
    stamp=sys.argv[2]
    if stamp=='overpass':
        stamp=root.find('meta').attrib['osm_base']
        data['source']='https://overpass-api.de/'
    data['asOf']=date.fromisoformat(stamp[:10]).isoformat()
    assert 250<len(data['nodes'])<150000 and len(data['names'])>50 and data['places']
    dest=Path(sys.argv[3])
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    print('São Gabriel',data['asOf'],{key:len(data[key]) for key in ('nodes','ways','turns','names','places')},dest.stat().st_size,'bytes')
