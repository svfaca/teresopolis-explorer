# v10 buildings: Overture outlines + Google Open Buildings 2.5D Temporal (2023) heights, corrected; 8 known campus/v8 buildings kept.
# Run with /workspace/teresopolis-3d-research/venv/bin/python (pyarrow). Output: data/buildings_v10.json (local metres, EPSG:31983 minus origin)
import json, pickle, math, numpy as np, pyarrow.parquet as pq, shapely
from shapely import wkb
from shapely.geometry import shape, Polygon
from pyproj import Transformer
R3D='/workspace/teresopolis-3d-research/'; V9='/workspace/unifeso-explorer/v9/data/'
E0,N0=707973,7517736; RAD=620.0
T=Transformer.from_crs(4326,31983,always_xy=True)
obt={x[0]:x for x in pickle.load(open(R3D+'obt_heights.pkl','rb'))}
tab=pq.read_table(R3D+'ov_buildings.parquet').to_pylist()
FLOOR=3.0; ROOF=0.6
def corr(h):
    # OBT 2.5D over-estimates low buildings (1-floor houses measured 6.5-9.1 m) -> about +1 floor of bias.
    if h is None: return None
    if h<=9.5: return 1
    return max(1, round(h/FLOOR)-1)
known=[]
kb=json.load(open(V9+'buildings.geojson'))
AND=json.load(open(V9+'andares_predios_v7.json'))
for f in kb['features']:
    p=f['properties']; ring=f['geometry']['coordinates'][0]
    t=AND['predios'].get(p['osm_id'],{})
    if t.get('andares'): h=round(t['andares']*AND['m_por_andar'],1); src='andares (informado pelo Sávio): %d x %.1f m'%(t['andares'],AND['m_por_andar']); fl=t['andares']
    else: h=p['height_m']; src='estimada (v8: '+p['height_detalhe']+')'; fl=max(1,round(h/3.2))
    known.append(dict(id=p['osm_id'],ring=[[round(a,2),round(b,2)] for a,b in ring],h=h,floors=fl,src=src,name=p.get('name'),kind='campus' if p['tags'].get('building')=='university' else 'conhecido'))
kpolys=[Polygon(k['ring']) for k in known]
out=[]; stats=dict(total=0,obt=0,ovh=0,default=0,dropped_dup=0)
pending=[]
for r in tab:
    g=wkb.loads(r['geometry'])
    if g.geom_type=='MultiPolygon': g=max(g.geoms,key=lambda q:q.area)
    if g.geom_type!='Polygon': continue
    c=g.centroid; e,n=T.transform(c.x,c.y)
    if math.hypot(e-E0,n-N0)>RAD: continue
    ex=np.array(g.exterior.coords); xs,ys=T.transform(ex[:,0],ex[:,1]); xs=np.array(xs)-E0; ys=np.array(ys)-N0
    pl=Polygon(np.column_stack([xs,ys])).buffer(0)
    if pl.is_empty or pl.area<6: continue
    if pl.geom_type=='MultiPolygon': pl=max(pl.geoms,key=lambda q:q.area)
    if any(kp.intersection(pl).area>0.3*pl.area for kp in kpolys): stats['dropped_dup']+=1; continue
    pl=pl.simplify(0.25)
    ring=[[round(a,2),round(b,2)] for a,b in list(pl.exterior.coords)[:-1]]
    o=obt.get(r['id']); hobt=o[5] if o else None
    rec=dict(id=r['id'],ring=ring,cx=pl.centroid.x,cy=pl.centroid.y,area=round(pl.area,1))
    if r.get('height'): rec.update(h=round(float(r['height']),1),floors=max(1,round(r['height']/FLOOR)),src='Overture/OSM height'); stats['ovh']+=1
    elif r.get('num_floors'): fl=int(r['num_floors']); rec.update(h=fl*FLOOR+ROOF,floors=fl,src='Overture/OSM num_floors'); stats['ovh']+=1
    elif hobt is not None: fl=corr(hobt); rec.update(h=round(fl*FLOOR+ROOF,1),floors=fl,src='OBT2.5D %.1f m -> %d andar(es)'%(hobt,fl),obt=round(hobt,1)); stats['obt']+=1
    else: rec['h']=None
    stats['total']+=1; out.append(rec)
# default for missing: median floors of the 8 nearest buildings that have a height (data-derived, flagged)
have=[b for b in out if b['h'] is not None]; P=np.array([[b['cx'],b['cy']] for b in have])
for b in out:
    if b['h'] is None:
        d=np.hypot(P[:,0]-b['cx'],P[:,1]-b['cy']); idx=np.argsort(d)[:8]
        fl=int(np.median([have[i]['floors'] for i in idx])); b.update(h=fl*FLOOR+ROOF,floors=fl,src='sem altura: mediana dos 8 vizinhos (%d andar(es))'%fl,default=1); stats['default']+=1
for b in out: b.pop('cx'); b.pop('cy')
fl=[b['floors'] for b in out]
stats['floors_hist']={str(k):fl.count(k) for k in sorted(set(fl))}
json.dump(dict(regra='OBT 2.5D (p75 dentro da pegada): <=9.5 m -> 1 andar; acima -> round(h/3)-1 andares; altura = andares x 3,0 m + 0,6 m. Sem OBT: mediana dos 8 vizinhos. Campus: tabela de andares v7 (3,2 m/andar) ou estimativa v8.',raio_m=RAD,stats=stats,known=known,buildings=out),open('/workspace/te-v10/data/buildings_v10.json','w'),separators=(',',':'),ensure_ascii=False)
print(stats)
