# v10.3 scene data: roads, sidewalks (+curbs), paths, parking, pools, lane marks, procedural car slots, trees.
# Run with /workspace/unifeso-explorer/venv/bin/python. Inputs: raw/osm_map.osm (OSM API 0.6 /map, ODbL), data/buildings_v10.json,
# v9 terrain grid convention, Sentinel-2 NDVI (v9 fontes), v9 vegetacao.json OSM outlines.
import json, math, random, struct, base64, xml.etree.ElementTree as ET, numpy as np, shapely, rasterio
from shapely.geometry import LineString, Polygon, Point, MultiPolygon, box
from shapely.ops import unary_union
from pyproj import Transformer
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
from scipy import ndimage
W='/workspace/te-v10/'; V9='/workspace/unifeso-explorer/v9/'
E0,N0=707973,7517736; RAD=640.0
T=Transformer.from_crs(4326,31983,always_xy=True)
random.seed(10); np.random.seed(10)
# ---------- OSM ----------
root=ET.parse(W+'raw/osm_map.osm').getroot()
nodes={}; ntags={}
for n in root.iter('node'):
    e,nn=T.transform(float(n.get('lon')),float(n.get('lat'))); nodes[n.get('id')]=(e-E0,nn-N0)
    t={x.get('k'):x.get('v') for x in n.iter('tag')}
    if t: ntags[n.get('id')]=t
ways={}
for w in root.iter('way'):
    ways[w.get('id')]=([nd.get('ref') for nd in w.iter('nd')],{x.get('k'):x.get('v') for x in w.iter('tag')})
osm_ts=root.find('bounds') is not None
V7=json.load(open(V9+'data/v7_campus.json'))['larguras']
BASEW=dict(primary=10,primary_link=6.5,secondary=9,secondary_link=6.5,tertiary=8,tertiary_link=6,unclassified=6,residential=6.5,living_street=5,service=4,road=6)
SIDEWALK={'primary','secondary','tertiary','primary_link','secondary_link','tertiary_link','residential','unclassified','living_street'}
PATHS={'footway','pedestrian','path','steps','cycleway'}
SW_W=2.0
circle=Point(0,0).buffer(RAD,64)
roads=[]; paths=[]
for wid,(nds,t) in ways.items():
    h=t.get('highway')
    if not h or t.get('area')=='yes' or t.get('tunnel') in ('yes','culvert'): continue
    pts=[nodes[i] for i in nds if i in nodes]
    if len(pts)<2: continue
    ln=LineString(pts)
    if not ln.intersects(circle): continue
    if h in BASEW:
        w=None; src='regra por tipo'
        try: w=float(t['width']); src='tag width'
        except Exception: pass
        if w is None and t.get('name') in V7: w=V7[t['name']]['largura_m']; src='medida na ortofoto (v7)'
        if w is None: w=BASEW[h]
        roads.append(dict(id=wid,h=h,w=w,src=src,ln=ln,nds=nds,t=t))
    elif h in PATHS: paths.append(dict(id=wid,h=h,ln=ln))
print('roads',len(roads),'paths',len(paths))
# junction nodes: shared by >=2 road ways, or interior use
cnt={}
for r in roads:
    for i,n in enumerate(r['nds']): cnt[n]=cnt.get(n,0)+(2 if 0<i<len(r['nds'])-1 else 1)
junc=[Point(nodes[n]) for n,c in cnt.items() if c>=2 and n in nodes]
juncU=unary_union([p.buffer(1) for p in junc])
road_poly=unary_union([r['ln'].buffer(r['w']/2,quad_segs=6) for r in roads]).intersection(circle)
B=json.load(open(W+'data/buildings_v10.json'))
bpolys=[Polygon(b['ring']).buffer(0) for b in B['buildings']]+[Polygon(k['ring']).buffer(0) for k in B['known']]
bU=unary_union(bpolys)
sw_src=[r for r in roads if r['h'] in SIDEWALK and r['t'].get('sidewalk')!='no' and r['t'].get('sidewalk')!='none']
sidewalk=unary_union([r['ln'].buffer(r['w']/2+SW_W,quad_segs=6) for r in sw_src]).difference(road_poly).difference(bU).intersection(circle)
sidewalk=sidewalk.buffer(0)
path_poly=unary_union([p['ln'].buffer(1.2 if p['h']!='pedestrian' else 2.5,quad_segs=4) for p in paths]).difference(road_poly).difference(sidewalk).difference(bU).intersection(circle) if paths else Polygon()
def osm_area(pred):
    out=[]
    for wid,(nds,t) in ways.items():
        if pred(t) and len(nds)>3 and nds[0]==nds[-1] and all(i in nodes for i in nds):
            out.append(Polygon([nodes[i] for i in nds]).buffer(0))
    return unary_union(out).intersection(circle) if out else Polygon()
parking=osm_area(lambda t:t.get('amenity')=='parking' and t.get('parking') not in ('underground','multi-storey')).difference(bU).difference(road_poly).difference(sidewalk)
pools=osm_area(lambda t:t.get('leisure')=='swimming_pool').difference(bU)
print('areas m2 road %.0f sidewalk %.0f path %.0f parking %.0f pools %.0f'%(road_poly.area,sidewalk.area,path_poly.area,parking.area,pools.area))
# ---------- clip to terrain triangles (v9 nucleus grid: 5 m, x=-700+5i, y=700-5j, diagonal (i,j)-(i+1,j+1)) ----------
DX=5.0
def tri_grid(bounds):
    x0,y0,x1,y1=bounds; i0=max(0,int((x0+700)//DX)); i1=min(279,int((x1+700)//DX)); j0=max(0,int((700-y1)//DX)); j1=min(279,int((700-y0)//DX))
    out=[]
    for j in range(j0,j1+1):
        for i in range(i0,i1+1):
            xa=-700+DX*i; xb=xa+DX; ya=700-DX*j; yb=ya-DX
            out.append(Polygon([(xa,ya),(xb,ya),(xb,yb)])); out.append(Polygon([(xa,ya),(xb,yb),(xa,yb)]))
    return np.array(out,dtype=object)
def drape_tris(geom):
    if geom.is_empty: return np.zeros((0,),np.float32)
    shapely.prepare(geom)
    tg=tri_grid(geom.bounds); hit=tg[shapely.intersects(geom,tg)]
    pieces=shapely.intersection(hit,geom)
    tris=[]
    for pc in pieces:
        for g in getattr(pc,'geoms',[pc]):
            if g.geom_type!='Polygon' or g.area<1e-3: continue
            if len(g.exterior.coords)==4 and not g.interiors: tris.append(list(g.exterior.coords)[:3]); continue
            for tr in shapely.constrained_delaunay_triangles(g).geoms: tris.append(list(tr.exterior.coords)[:3])
    a=np.array(tris,np.float32).reshape(-1)
    return a
def curb_lines(geom, step=2.5):
    segs=[]
    for g in getattr(geom,'geoms',[geom]):
        if g.geom_type!='Polygon': continue
        for ring in [g.exterior,*g.interiors]:
            c=np.array(ring.coords)
            for k in range(len(c)-1):
                a,b=c[k],c[k+1]; L=np.hypot(*(b-a)); n=max(1,int(math.ceil(L/step)))
                for s in range(n): segs.append([*(a+(b-a)*s/n),*(a+(b-a)*(s+1)/n)])
    return np.array(segs,np.float32).reshape(-1)
# only curbs facing a road (not facing buildings or the outer clip): keep segments whose midpoint is within 0.6 m of road_poly
def road_curbs(geom):
    s=curb_lines(geom).reshape(-1,4); mid=np.column_stack([(s[:,0]+s[:,2])/2,(s[:,1]+s[:,3])/2])
    shapely.prepare(road_poly)
    d=shapely.distance(road_poly,shapely.points(mid)); return s[d<0.6].reshape(-1)
# ---------- v10.3: cobblestone (paralelepipedo) and the front entrance ----------
# Cobblestone only where Street View (jul/2024, real_1..real_4) shows it: R. Sebastiao Lacerda from Praca Nilo Pecanha
# (y -174) to R. Maranhao (y +106), plus the entrance apron. Other streets stay asphalt (no source for their surface).
ENT=json.load(open(W+'data/entrada_v10.json')); GT=np.array(ENT['portao']); UD=np.array(ENT['u_dir']); VD=np.array(ENT['v_dir'])
def uv_of(x,y): q=np.array([x,y])-GT; return float(q@UD),float(q@VD)
def from_uv(u,v): return tuple(GT+UD*u+VD*v)
slw=next(r for r in roads if r['id']=='165212520'); sl_ax=slw['ln']
ys=[(s_,sl_ax.interpolate(s_).y) for s_ in np.arange(0,sl_ax.length,0.5)]
sa=min(ys,key=lambda t:abs(t[1]+174))[0]; sb=sl_ax.length
cob_ax=shapely.ops.substring(sl_ax,sa,sb)
svc=next(r for r in roads if r['id']=='822525951')
apron=shapely.ops.substring(svc['ln'],0,14).buffer(svc['w']/2+0.6,cap_style='flat')
GWH=ENT['calcada_portao']['u']
rebaixo=Polygon([from_uv(GWH[0],-2.05),from_uv(GWH[1],-2.05),from_uv(GWH[1],0.0),from_uv(GWH[0],0.0)])
cobble=unary_union([road_poly.intersection(cob_ax.buffer(slw['w']/2+0.05,cap_style='flat')),road_poly.intersection(apron),sidewalk.intersection(rebaixo)]).buffer(0)
road_asph=road_poly.difference(cobble).buffer(0); sidewalk_l=sidewalk.difference(rebaixo).buffer(0)
layers={}
for name,g in [('road',road_asph),('cobble',cobble),('sidewalk',sidewalk_l),('path',path_poly),('parking',parking),('pool',pools)]:
    layers[name]=drape_tris(g); print(name,'tris',len(layers[name])//6)
_c=road_curbs(sidewalk_l).reshape(-1,4)
_uv=np.array([uv_of((a[0]+a[2])/2,(a[1]+a[3])/2) for a in _c])
YU=ENT['meio_fio_amarelo']['u']; ym=(_uv[:,0]>=YU[0])&(_uv[:,0]<=YU[1])&(_uv[:,1]>-3.5)&(_uv[:,1]<0.5)
layers['curb']=_c[~ym].reshape(-1); layers['curb_amarelo']=_c[ym].reshape(-1)
print('curb segs',len(_c),'yellow',int(ym.sum()),'cobble m2',round(cobble.area))
# ---------- lane marks: dashed centre line on two-way roads >= 7 m, skipped near junctions ----------
marks=[]
for r in roads:
    if r['w']<7 or r['t'].get('oneway') in ('yes','-1') or r['h'] in ('service','living_street'): continue
    ln=r['ln'].intersection(circle)
    for part in getattr(ln,'geoms',[ln]):
        if part.geom_type!='LineString': continue
        L=part.length; s=0.0
        while s+3<L:
            a=part.interpolate(s); b=part.interpolate(s+3)
            if a.distance(juncU)>r['w'] and b.distance(juncU)>r['w']: marks.append([a.x,a.y,b.x,b.y])
            s+=7.0
layers['mark']=np.array(marks,np.float32).reshape(-1); print('marks',len(marks))
# ---------- procedural cars (NOT real positions) ----------
cars=[]  # x,y,heading(rad, scene: angle of travel dir from +x towards +y local),model,kind
blocked=unary_union([juncU.buffer(9)]); shapely.prepare(blocked)
NMOD=8
for r in roads:
    if r['h'] not in SIDEWALK or r['h']=='living_street': continue
    ln=r['ln'].intersection(circle)
    for part in getattr(ln,'geoms',[ln]):
        if part.geom_type!='LineString' or part.length<10: continue
        L=part.length
        for side in (-1,1):
            s=random.uniform(2,6)
            while s<L-3:
                a=part.interpolate(s); b=part.interpolate(min(L,s+0.5)); dx,dy=b.x-a.x,b.y-a.y; n=math.hypot(dx,dy) or 1; dx/=n; dy/=n
                off=r['w']/2-1.15
                px,py=a.x-dy*off*side,a.y+dx*off*side
                if random.random()<(0.42 if r['h']=='residential' else 0.3) and not blocked.contains(Point(px,py)) and not bU.contains(Point(px,py)):
                    hd=math.atan2(dy,dx)+(0 if side<0 else math.pi)  # parked in direction of traffic on its side (Brazil: right-hand traffic)
                    cars.append([px,py,hd,random.randrange(NMOD),0])
                s+=random.uniform(5.6,7.5)
        # a few cars "driving" in lanes on main roads
        if r['h'] in ('primary','secondary','tertiary') and r['w']>=8:
            s=random.uniform(5,40)
            while s<L-3:
                a=part.interpolate(s); b=part.interpolate(min(L,s+0.5)); dx,dy=b.x-a.x,b.y-a.y; n=math.hypot(dx,dy) or 1; dx/=n; dy/=n
                side=random.choice((-1,1)); off=1.9
                px,py=a.x-dy*off*side,a.y+dx*off*side
                hd=math.atan2(dy,dx)+(0 if side<0 else math.pi)
                if not blocked.contains(Point(px,py)): cars.append([px,py,hd,random.randrange(NMOD),1])
                s+=random.uniform(25,70)
# parking lots: rows 2.6 m apart, 5.5 m deep, ~60 % filled
for g in getattr(parking,'geoms',[parking]):
    if g.geom_type!='Polygon' or g.area<60: continue
    mrr=g.minimum_rotated_rectangle; c=np.array(mrr.exterior.coords)[:4]
    e1=c[1]-c[0]; e2=c[3]-c[0]
    if np.hypot(*e1)<np.hypot(*e2): e1,e2=e2,e1
    ang=math.atan2(e1[1],e1[0]); u=e1/np.hypot(*e1); v=e2/np.hypot(*e2)
    inner=g.buffer(-1.2)
    for a in np.arange(1.3,np.hypot(*e1),2.6):
        for b in np.arange(2.8,np.hypot(*e2),6.0):
            p=c[0]+u*a+v*b
            if inner.contains(Point(p)) and random.random()<0.6: cars.append([p[0],p[1],ang+math.pi/2+(math.pi if random.random()<.5 else 0),random.randrange(NMOD),2])
cars=[c for c in cars if math.hypot(c[0],c[1])<RAD-5]
def _ent_block(x,y,umin=-6,umax=6,vmin=-5.2,vmax=20):
    u,v=uv_of(x,y); return umin<u<umax and vmin<v<vmax
cars=[c for c in cars if not _ent_block(c[0],c[1])]   # keep the gate and its apron clear
print('cars',len(cars),'parked',sum(c[4]==0 for c in cars),'driving',sum(c[4]==1 for c in cars),'lot',sum(c[4]==2 for c in cars))
# ---------- trees ----------
SID='S2C_T23KQR_20260820T130311_L2A'; TR=from_origin(E0-800,N0+800,5,5); NPX=320
def rd(p):
    d=np.zeros((NPX,NPX),np.float32)
    with rasterio.open(p) as s: reproject(rasterio.band(s,1),d,dst_transform=TR,dst_crs='EPSG:31983',resampling=Resampling.bilinear)
    return d*1e-4-0.1
red=rd(V9+f'fontes/sentinel2_{SID}_recorte_rgb.tif'); nir=rd(V9+f'fontes/sentinel2_{SID}_recorte_b08.tif')
ndvi=(nir-red)/(nir+red+1e-6)
def ndvi_at(x,y):
    c=(x+800)/5-0.5; rr=(800-y)/5-0.5; return float(ndimage.map_coordinates(ndvi,[[rr],[c]],order=1)[0])
VG=json.load(open(V9+'data/vegetacao.json'))
def ringsgeom(an):
    g=Polygon()
    for rg in an:
        if len(rg)>=4: g=g.symmetric_difference(Polygon(rg).buffer(0))
    return g
wood=unary_union([ringsgeom(c['aneis']) for c in VG['contornos_osm'] if c['classe'] in ('mata','arbusto','pomar','reserva')])
openg=unary_union([ringsgeom(c['aneis']) for c in VG['contornos_osm'] if c['classe']=='aberta'])
excl=unary_union([road_poly.buffer(1.0),sidewalk,path_poly,parking,pools.buffer(1),bU.buffer(1.5)]); shapely.prepare(excl); shapely.prepare(wood)
RT=900.0  # trees go a bit beyond the 640 m detail radius to dress the horizon
trees=[]  # x,y,height,model,src(0 osm node,1 osm wood,2 ndvi,3 entrance photo)
for nid,t in ntags.items():
    if t.get('natural')=='tree' and nid in nodes: x,y=nodes[nid]; trees.append([x,y,random.uniform(7,11),random.randrange(6),0])
step=3.0
xs=np.arange(-RT,RT,step)
G=np.array([(x+random.uniform(-1.3,1.3),y+random.uniform(-1.3,1.3)) for x in xs for y in xs])
G=G[np.hypot(G[:,0],G[:,1])<RT]
nd=ndimage.map_coordinates(ndvi,[(800-G[:,1])/5-0.5,(G[:,0]+800)/5-0.5],order=1)
pts=shapely.points(G); inw=shapely.contains(wood,pts); ex=shapely.contains(excl,pts)
far=np.hypot(G[:,0],G[:,1])>RAD
for k in range(len(G)):
    if ex[k] and not far[k]: continue
    v=nd[k]
    if inw[k] or v>=0.75: p=0.55 if v>=0.75 else 0.35
    elif v>=0.6: p=0.22
    elif v>=0.5: p=0.06
    else: continue
    if far[k]: p*=0.45
    if random.random()<p:
        trees.append([G[k,0],G[k,1],random.uniform(7,13) if v>=0.7 else random.uniform(4.5,8),random.randrange(6),1 if inw[k] else 2])
# entrance: no generated trees on the walls/fence/booth or in the driveway; one tree seen in the photo behind the booth
trees=[t for t in trees if not _ent_block(t[0],t[1],-38,17,-0.8,4.0) and not _ent_block(t[0],t[1],-3.5,3.5,-0.8,16)]
_at=ENT['arvore']; _ax,_ay=from_uv(_at['u'],_at['v']); trees.append([_ax,_ay,_at['h'],0,3])
# bushes: medium NDVI, near (not inside) buildings/roads
bushes=[]
for k in range(0,len(G),2):
    if far[k] or ex[k]: continue
    if 0.45<=nd[k]<0.62 and random.random()<0.08: bushes.append([G[k,0],G[k,1],random.uniform(0.8,1.6),random.randrange(2),2])
print('trees',len(trees),'bushes',len(bushes))
def b64(a,dt=np.float32): return base64.b64encode(np.asarray(a,dt).tobytes()).decode()
out=dict(
  _leia='Coordenadas locais EPSG:31983 menos origem (E 707973, N 7517736), metros. Triangulos ja recortados na grade de triangulos do terreno v9 (5 m, diagonal (i,j)-(i+1,j+1)), entao ficam coplanares com o terreno. Carros: posicoes PROCEDURAIS (ilustrativas). Arvores: posicoes derivadas de NDVI Sentinel-2 2026 + mata OSM (ilustrativas, alturas sorteadas), exceto natural=tree do OSM.',
  osm_fonte='OpenStreetMap API 0.6 /map bbox -42.9860,-22.4405,-42.9726,-22.4275 (baixado 13/12/2026), ODbL',
  raio_m=RAD, calcada_m=SW_W, calcada_altura_m=0.15,
  larguras={r['id']:[r['h'],r['w'],r['src'],r['t'].get('name')] for r in roads},
  layers={k:b64(v) for k,v in layers.items()},
  cars=b64(np.array(cars,np.float32).reshape(-1)), trees=b64(np.array(trees,np.float32).reshape(-1)), bushes=b64(np.array(bushes,np.float32).reshape(-1)),
  paralelepipedo=dict(ruas=['Rua Sebastião Lacerda (y -174 a +106) + entrada'],fonte='Google Street View jul/2024 (real_1..real_4): ruas sem essa fonte continuam em asfalto'),
  perfis=json.load(open(W+'data/perfis_v10.json'))['perfis'],
  stats=dict(roads=len(roads),paths=len(paths),cars=len(cars),trees=len(trees),bushes=len(bushes),area_m2=dict(road=round(road_poly.area),sidewalk=round(sidewalk.area),path=round(path_poly.area),parking=round(parking.area),pools=round(pools.area)),tris={k:len(v)//6 for k,v in layers.items() if k not in('curb','mark')}))
json.dump(out,open(W+'data/scene_v10.json','w'),separators=(',',':'),ensure_ascii=False)
print(out['stats'])
