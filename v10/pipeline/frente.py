#! /usr/bin/env python
# v10.3b: continuation of the campus front boundary on R. Sebastiao Lacerda, from the v10.3 wall/fence ends to near R. Maranhao,
# plus the back gate. Run AFTER pipeline/entrance.py and pipeline/scene.py (it reads the modelled sidewalk from data/scene_v10.json),
# with /workspace/unifeso-explorer/venv/bin/python. Adds assets/entrada/portao_fundos.glb and the "frente" block to data/entrada_v10.json.
# Line: back edge of the modelled sidewalk on the campus side (the v10.3 entrance modules sit on the same line, v ~ 0..0.2).
# Back gate: OSM node 7927263556 (barrier=gate) on the parking aisle way/822525950, which leaves the street and crosses the
# campus west boundary (way/208794812) ~3 m south of the Ceso polygon (way/208795606). The modelled sidewalk is interrupted by
# that aisle over u 128.0..132.0; the gate is centred there.
import json, struct, numpy as np, base64
import xml.etree.ElementTree as ET
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
from pyproj import Transformer
W='/workspace/te-v10/'
src=open(W+'pipeline/entrance.py').read()
ns={'np':np,'json':json,'struct':struct}
exec(src[src.index("MATS={"):src.index("# ---- portal:")], ns)   # Mesh, write_glb, MATS (same writer and materials as v10.3)
Mesh=ns['Mesh']; write_glb=ns['write_glb']

# ---- back gate module: two concrete posts, two metal leaves swung open 90 degrees into the campus, no signage ----
GW=4.0; PH=2.2; LH=1.9
G=Mesh()
for s in (-1,1):
    uc=s*(GW/2+0.2)
    G.box('concreto',uc-0.2,uc+0.2,-0.8,PH,-0.2,0.2)
    G.box('concreto',uc-0.24,uc+0.24,PH,PH+0.08,-0.24,0.24)
    # leaf: hinge at the inner face of the post, open inwards (along +v), length GW/2
    ui=s*GW/2
    a,b=sorted([ui-0.03,ui+0.03])
    G.box('metal',a,b,0.05,0.13,0.0,GW/2)
    G.box('metal',a,b,LH-0.08,LH,0.0,GW/2)
    n=7
    for k in range(n+1):
        vv=GW/2*k/n
        G.box('metal',a,b,0.13,LH-0.08,max(0.0,vv-0.02),min(GW/2,vv+0.02))
tG=write_glb(W+'assets/entrada/portao_fundos.glb',G,'portao_fundos')
print('tris portao_fundos',tG)

E=json.load(open(W+'data/entrada_v10.json'))
Gp=np.array(E['portao']); U=np.array(E['u_dir']); V=np.array(E['v_dir'])
def uv(x,y):
    q=np.array([x,y])-Gp; return np.array([q@U,q@V])
S=json.load(open(W+'data/scene_v10.json'))
A=np.frombuffer(base64.b64decode(S['layers']['sidewalk']),'<f4').reshape(-1,3,2)
sw=unary_union([Polygon(t).buffer(0.001) for t in A])
pts=[]
for p in getattr(sw,'geoms',[sw]):
    for x,y in p.exterior.coords:
        u,v=uv(x,y)
        if 12<u<163 and 1.0<v<3: pts.append((u,v))
pts=sorted(pts)
back=LineString(pts)
def vb(u): return float(back.interpolate(back.project(Point(u,0))).y) if back.bounds[0]<=u<=back.bounds[2] else float(np.interp(u,[p[0] for p in pts],[p[1] for p in pts]))

# OSM gate node, in u
T=Transformer.from_crs(4326,31983,always_xy=True)
r=ET.parse(W+'raw/osm_map.osm').getroot()
gn=[n for n in r.iter('node') if n.get('id')=='7927263556'][0]
gu,gv=uv(*np.subtract(T.transform(float(gn.get('lon')),float(gn.get('lat'))),(707973,7517736)))
# aisle opening in the sidewalk
UC=130.0; OPEN=(UC-GW/2-0.4, UC+GW/2+0.4)   # outer faces of the posts
NORTH_END=161.0                              # sidewalk back edge ends at u ~161, where R. Maranhao sidewalk starts (u ~162)

def line_pts(u0,v0,u1):
    P=[(u0,v0)]
    for u,v in pts:
        if u0+0.5<u<u1-0.5: P.append((u,v))
    P.append((u1,vb(u1))); return P
def lay(P,asset,L,skip_end=False):
    ln=LineString(P); Lt=ln.length; n=max(1,int(round(Lt/L))); seg=Lt/n; out=[]
    for k in range(n):
        a=ln.interpolate(k*seg); b=ln.interpolate((k+1)*seg)
        d=np.array([b.x-a.x,b.y-a.y]); ang=float(np.arctan2(d[1],d[0]))
        out.append(dict(asset=asset,u=round(a.x,3),v=round(a.y,3),rot=round(ang,5),s=round(float(np.hypot(*d)/L),4)))
    return out, Lt
south,Ls=lay(line_pts(15.0,0.0,OPEN[0]),'muro_talude',4.0)
north,Ln=lay(line_pts(OPEN[1],vb(OPEN[1]),NORTH_END),'muro',4.0)
vg=vb(UC-4)
itens=south+[dict(asset='portao_fundos',u=UC,v=round(vg,3),rot=0.0,s=1.0)]+north
fr=dict(
  _leia='v10.3b: muro da frente continuado ate perto da R. Maranhao + portao dos fundos. Mesmo sistema u,v da entrada. Cada item: u,v do inicio do modulo (portao_fundos: centro), rot = giro em radianos no plano (0 = eixo u), s = escala ao longo do modulo.',
  linha='borda de tras da calcada modelada do lado do campus (data/scene_v10.json), a mesma linha dos modulos da entrada v10.3; segue a direcao da frente do poligono do campus (way/208794812) e do Ceso (way/208795606), ~1,5 m para dentro dele',
  trechos=[
    dict(u=[15.0,round(OPEN[0],2)],modulo='muro_talude',comprimento_m=round(Ls,1),estilo='suposicao: repetido o muro branco com talude verde ao norte do portao principal (foto jul/2024); sem foto deste trecho'),
    dict(u=[round(OPEN[0],2),round(OPEN[1],2)],modulo='portao_fundos',obs='vao livre 4,0 m entre postes'),
    dict(u=[round(OPEN[1],2),NORTH_END],modulo='muro',comprimento_m=round(Ln,1),estilo='suposicao: muro branco liso (modulo muro), sem talude, na frente do Ceso; sem foto')],
  portao_fundos=dict(u=UC,v=round(vg,3),no_osm='7927263556',no_osm_uv=[round(float(gu),2),round(float(gv),2)],via_osm='way/822525950 (service=parking_aisle)',
    evidencia='no OSM barrier=gate 7927263556 sobre a via de servico way/822525950, que sai da R. Sebastiao Lacerda e cruza a borda oeste do campus ~3 m ao sul do poligono do Ceso; a calcada modelada e interrompida por essa via em u 128..132',
    estado='aberto: duas folhas de grade giradas 90 graus para dentro do campus, vao livre para o modo Andar'),
  itens=itens,
  comprimento_adicionado_m=round(Ls+Ln,1))
E['frente']=fr
json.dump(E,open(W+'data/entrada_v10.json','w'),ensure_ascii=False,indent=1)
print('south',len(south),round(Ls,1),'north',len(north),round(Ln,1),'gate uv',round(float(gu),2),round(float(gv),2),'vg',round(vg,2))
print([ (i['asset'],i['u'],i['v'],i['rot'],i['s']) for i in itens])
