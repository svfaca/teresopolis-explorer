# v10.3 front entrance (Street View "1309 R. Sebastiao Lacerda", jul/2024): reusable glTF/PBR modules + placement data.
# Run with /workspace/unifeso-explorer/venv/bin/python after pipeline/terrain.py and before pipeline/scene.py.
# Position: OSM has no gate/entrance node here. The campus internal road (OSM way/822525951, service=parking_aisle) is the
# only one that leaves the campus polygon (way/208794812) onto R. Sebastiao Lacerda between the school pitch (way/560309418,
# fenced) and the 4-storey block way/548866230; that matches the photo (block on the left, fenced pitch on the right).
# The gate is put where that road crosses the back edge of the modelled sidewalk (street axis + 3 m half width + 2 m sidewalk).
# Sizes are estimates read off the photo (no survey); they are recorded as such in the data file.
import json, math, struct, base64, io, xml.etree.ElementTree as ET, numpy as np
from shapely.geometry import LineString, Point
from pyproj import Transformer
from PIL import Image, ImageDraw
W='/workspace/te-v10/'
E0,N0=707973,7517736
T=Transformer.from_crs(4326,31983,always_xy=True)
root=ET.parse(W+'raw/osm_map.osm').getroot()
nodes={n.get('id'):tuple(np.subtract(T.transform(float(n.get('lon')),float(n.get('lat'))),(E0,N0))) for n in root.iter('node')}
ways={w.get('id'):[nd.get('ref') for nd in w.iter('nd')] for w in root.iter('way')}
sl=LineString([nodes[i] for i in ways['165212520']])
svc=LineString([nodes[i] for i in ways['822525951']])
camp=LineString([nodes[i] for i in ways['208794812']])
j=Point(nodes[ways['822525951'][0]])                       # junction node on the street axis
assert j.distance(sl)<0.01
s=sl.project(j); a=sl.interpolate(s-5); b=sl.interpolate(s+5)
d=np.array([b.x-a.x,b.y-a.y]); d/=np.linalg.norm(d)      # street direction (south -> north) = asset +X (u)
inw=np.array([d[1],-d[0]])                               # right of north-going direction = east = into campus = asset +Z (v)
SETBACK=3.0+2.0
gate=np.array([j.x,j.y])+inw*SETBACK
# keep the gate on the service road: slide along u to the road's crossing of the setback line
off=LineString([tuple(np.array([j.x,j.y])+inw*SETBACK-d*30),tuple(np.array([j.x,j.y])+inw*SETBACK+d*30)])
x_=off.intersection(svc)
if not x_.is_empty: gate=np.array([x_.x,x_.y])
camp_edge=camp.distance(Point(*gate))
print('gate',gate.round(2),'u dir',d.round(4),'campus polygon edge at',round(camp_edge,2),'m')

# ---------------- textures (ambientCG CC0, resized like the other v10 textures) ----------------
TEX={'cobble':'PavingStones119','plaster':'Plaster001','grass':'Grass004','metal':'PaintedMetal004'}
for k,a_ in TEX.items():
    for kind,size,q in (('Color',1024,85),('NormalGL',512,90)):
        if k=='metal' and kind=='Color': continue
        im=Image.open(W+'raw/tex/%s/%s_1K-JPG_%s.jpg'%(a_,a_,kind)).convert('RGB').resize((size,size),Image.LANCZOS)
        im.save(W+'assets/tex/%s_%s.jpg'%(k,'color' if kind=='Color' else 'normal'),quality=q)
# welded wire mesh (own procedural texture): 64 px = 0.20 m, 10 x 5 cm cells, blue wires on transparent background
import os; os.makedirs(W+'assets/entrada',exist_ok=True)
m=Image.new('RGBA',(64,64),(0,0,0,0)); g=ImageDraw.Draw(m)
for xx in (0,32): g.rectangle((xx,0,xx+3,63),fill=(255,255,255,255))
for yy in range(0,64,16): g.rectangle((0,yy,63,yy+3),fill=(255,255,255,255))
m.save(W+'assets/entrada/tela.png')

# ---------------- tiny glTF 2.0 writer ----------------
MATS={
 'concreto':dict(c=[0.62,0.62,0.60,1],r=0.9,m=0,tex='concrete',tile=1.5),
 'reboco':dict(c=[0.93,0.93,0.91,1],r=0.85,m=0,tex='plaster',tile=2.0),
 'placa':dict(c=[0.07,0.50,0.53,1],r=0.45,m=0.1),            # teal panel, deliberately blank (no logo/text)
 'placa_borda':dict(c=[0.05,0.38,0.40,1],r=0.5,m=0.1),
 'aviso':dict(c=[0.95,0.95,0.93,1],r=0.6,m=0),               # small plates on the wall, blank
 'aviso_faixa':dict(c=[0.75,0.12,0.10,1],r=0.6,m=0),
 'metal':dict(c=[0.17,0.18,0.19,1],r=0.45,m=0.6,nrm='metal',tile=1.0),
 'grama':dict(c=[0.75,0.85,0.65,1],r=0.95,m=0,tex='grass',tile=2.0),
 'tela':dict(c=[0.13,0.36,0.72,1],r=0.5,m=0.3,png='entrada/tela.png',tile=0.2,mask=True),
 'poste_azul':dict(c=[0.13,0.33,0.66,1],r=0.5,m=0.35),
}
class Mesh:
    def __init__(s): s.p={}
    def quad(s,mat,P,want=None):
        # P: 4 corners (counter-clockwise seen from the front); want: outward normal hint (order flipped if needed)
        P=np.array(P,float); n=np.cross(P[1]-P[0],P[3]-P[0]); n/=np.linalg.norm(n)
        if want is not None and np.dot(n,want)<0: P=P[::-1]; n=-n
        e1=P[1]-P[0]; L1=np.linalg.norm(e1); e1/=L1; e2=np.cross(n,e1)
        uv=[[np.dot(q-P[0],e1),np.dot(q-P[0],e2)] for q in P]
        t=MATS[mat].get('tile',1.0); uv=np.array(uv)/t
        d_=s.p.setdefault(mat,dict(v=[],n=[],t=[],i=[])); b=len(d_['v'])
        d_['v']+=P.tolist(); d_['n']+=[n.tolist()]*4; d_['t']+=uv.tolist(); d_['i']+=[b,b+1,b+2,b,b+2,b+3]
    def tri(s,mat,P,want=None):
        P=np.array(P,float); n=np.cross(P[1]-P[0],P[2]-P[0]); n/=np.linalg.norm(n)
        if want is not None and np.dot(n,want)<0: P=P[::-1]; n=-n
        d_=s.p.setdefault(mat,dict(v=[],n=[],t=[],i=[])); b=len(d_['v']); t=MATS[mat].get('tile',1.0)
        d_['v']+=P.tolist(); d_['n']+=[n.tolist()]*3; d_['t']+=[[q[0]/t,q[1]/t] for q in P[:,[2,1]]]; d_['i']+=[b,b+1,b+2]
    def box(s,mat,u0,u1,y0,y1,v0,v1,skip=()):
        # asset axes: X=u (along street, north), Y=up, Z=v (into campus)
        c=lambda u,y,v:[u,y,v]
        F={'-z':[c(u1,y0,v0),c(u0,y0,v0),c(u0,y1,v0),c(u1,y1,v0)],
           '+z':[c(u0,y0,v1),c(u1,y0,v1),c(u1,y1,v1),c(u0,y1,v1)],
           '-x':[c(u0,y0,v0),c(u0,y0,v1),c(u0,y1,v1),c(u0,y1,v0)],
           '+x':[c(u1,y0,v1),c(u1,y0,v0),c(u1,y1,v0),c(u1,y1,v1)],
           '+y':[c(u0,y1,v0),c(u0,y1,v1),c(u1,y1,v1),c(u1,y1,v0)],
           '-y':[c(u0,y0,v0),c(u1,y0,v0),c(u1,y0,v1),c(u0,y0,v1)]}
        for k,P in F.items():
            if k not in skip: s.quad(mat,P)
def write_glb(path,mesh,name):
    bin_=bytearray(); views=[]; acc=[]; prims=[]; mats=[]; texs=[]; imgs=[]; matidx={}; imgidx={}
    def add(arr,comp,typ,target,minmax=False):
        a=np.asarray(arr,np.float32 if comp==5126 else np.uint32); off=len(bin_); bin_.extend(a.tobytes())
        while len(bin_)%4: bin_.append(0)
        views.append(dict(buffer=0,byteOffset=off,byteLength=a.nbytes,target=target))
        A=dict(bufferView=len(views)-1,componentType=comp,count=len(a),type=typ)
        if minmax: A['min']=a.min(0).tolist(); A['max']=a.max(0).tolist()
        acc.append(A); return len(acc)-1
    def tex(uri):
        if uri not in imgidx: imgs.append(dict(uri=uri)); texs.append(dict(source=len(imgs)-1,sampler=0)); imgidx[uri]=len(texs)-1
        return imgidx[uri]
    for mat,d_ in mesh.p.items():
        M=MATS[mat]
        if mat not in matidx:
            pm=dict(baseColorFactor=M['c'],metallicFactor=M['m'],roughnessFactor=M['r'])
            md=dict(name=mat,pbrMetallicRoughness=pm)
            if 'tex' in M: pm['baseColorTexture']=dict(index=tex('../tex/%s_color.jpg'%M['tex'])); md['normalTexture']=dict(index=tex('../tex/%s_normal.jpg'%M['tex']),scale=0.8)
            if 'nrm' in M: md['normalTexture']=dict(index=tex('../tex/%s_normal.jpg'%M['nrm']),scale=0.6)
            if 'png' in M: pm['baseColorTexture']=dict(index=tex('../'+M['png'])); md['alphaMode']='MASK'; md['alphaCutoff']=0.5; md['doubleSided']=True
            mats.append(md); matidx[mat]=len(mats)-1
        v=np.array(d_['v'],np.float32)
        prims.append(dict(attributes=dict(POSITION=add(v,5126,'VEC3',34962,True),NORMAL=add(d_['n'],5126,'VEC3',34962),TEXCOORD_0=add(d_['t'],5126,'VEC2',34962)),indices=add(d_['i'],5125,'SCALAR',34963),material=matidx[mat]))
    G=dict(asset=dict(version='2.0',generator='Teresopolis Explorer v10.3 pipeline/entrance.py'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(name=name,mesh=0)],
           meshes=[dict(name=name,primitives=prims)],materials=mats,accessors=acc,bufferViews=views,buffers=[dict(byteLength=len(bin_))])
    if texs: G.update(textures=texs,images=imgs,samplers=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)])
    js=json.dumps(G,separators=(',',':')).encode()
    while len(js)%4: js+=b' '
    out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(bin_))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bin_),0x004E4942)+bytes(bin_)
    open(path,'wb').write(out); return sum(len(d_['i'])//3 for d_ in mesh.p.values())

# ---- portal: two grey posts, blank teal sign panel, guard booth with dark metal door (origin = gate centre, ground) ----
GW=5.0     # clear opening between posts (photo estimate)
P_=Mesh()
for uc in (GW/2+0.25,-GW/2-0.25):
    P_.box('concreto',uc-0.25,uc+0.25,-1.0,3.5,-0.25,0.25)
P_.box('placa',-3.1,3.1,3.3,4.9,-0.30,0.05)             # panel (front face towards the street, -Z)
P_.box('placa_borda',-3.15,3.15,3.25,3.33,-0.33,0.08)
# booth (south / right of the gate as seen from the street)
u0,u1=-GW/2-0.5,-GW/2-0.5-2.6
P_.box('reboco',u1,u0,-1.0,2.7,0.0,2.8,skip=('-z',))
P_.quad('reboco',[[u0,-1.0,0.0],[u0-0.35,-1.0,0.0],[u0-0.35,2.7,0.0],[u0,2.7,0.0]],want=(0,0,-1))
P_.quad('reboco',[[u1+0.25,-1.0,0.0],[u1,-1.0,0.0],[u1,2.7,0.0],[u1+0.25,2.7,0.0]],want=(0,0,-1))
P_.quad('reboco',[[u0-0.35,2.35,0.0],[u1+0.25,2.35,0.0],[u1+0.25,2.7,0.0],[u0-0.35,2.7,0.0]],want=(0,0,-1))
P_.box('metal',u1+0.25,u0-0.35,-0.2,2.35,0.03,0.08)      # dark metal door, slightly recessed
P_.box('concreto',u1-0.2,u0+0.2,2.7,2.85,-0.35,3.0)      # roof slab with overhang
tP=write_glb(W+'assets/entrada/portal.glb',P_,'portal')
# ---- white plaster wall module, 4 m, with the green slope behind it and a blank warning plate ----
def wall(h,with_slope,plate):
    M=Mesh(); M.box('reboco',0,4.0,-1.0,h,0,0.25)
    if with_slope:
        hb=h+0.9   # bank rises behind the wall towards the block (photo)
        M.quad('grama',[[0,h,0.25],[0,hb,1.5],[4,hb,1.5],[4,h,0.25]],want=(0,1,-1))
        M.quad('grama',[[0,-1,1.5],[4,-1,1.5],[4,hb,1.5],[0,hb,1.5]],want=(0,0,1))
        for uu,ww in ((0,(-1,0,0)),(4,(1,0,0))):
            M.tri('grama',[[uu,h,0.25],[uu,-1,0.25],[uu,hb,1.5]],want=ww); M.tri('grama',[[uu,-1,0.25],[uu,-1,1.5],[uu,hb,1.5]],want=ww)
    if plate:
        M.box('aviso',1.8,2.3,0.95,1.55,-0.03,0.0); M.box('aviso_faixa',1.8,2.3,1.42,1.55,-0.035,0.0)
    return M
tW=write_glb(W+'assets/entrada/muro_talude.glb',wall(1.7,True,True),'muro_talude')
tW2=write_glb(W+'assets/entrada/muro.glb',wall(2.0,False,False),'muro')
# ---- blue welded-mesh fence panel, 2.5 m, post at u=0, low concrete base ----
F=Mesh()
F.box('concreto',0,2.5,-0.6,0.25,-0.08,0.08)
F.box('poste_azul',-0.03,0.03,0.0,2.3,-0.03,0.03)
F.box('poste_azul',0,2.5,2.22,2.27,-0.02,0.02)
F.quad('tela',[[0,0.25,0],[2.5,0.25,0],[2.5,2.22,0],[0,2.22,0]][::-1])
tF=write_glb(W+'assets/entrada/cerca_painel.glb',F,'cerca_painel')
print('tris portal',tP,'muro_talude',tW,'muro',tW2,'cerca',tF)

# ---------------- placement (u along street from the gate, + = north; v into the campus) ----------------
school_s=-97.0   # south end of the school frontage (OSM way/208791324 west edge, y -97.1)
u_end=float(np.dot(np.array([gate[0],school_s])-gate,d))
items=[dict(asset='portal',u=0.0)]
items+=[dict(asset='muro_talude',u=GW/2+0.5+4*k) for k in range(3)]                  # u 3.0 .. 15.0
items+=[dict(asset='muro',u=-GW/2-0.5-2.6-4.0)]                                        # u -6.1 .. -10.1
u=-GW/2-0.5-2.6-4.0
while u-2.5>=u_end: u-=2.5; items.append(dict(asset='cerca_painel',u=round(u,2)))
out=dict(
  _leia='Entrada frontal (Street View jul/2024, "1309 R. Sebastião Lacerda"). Coordenadas locais EPSG:31983 menos (707973, 7517736). u = ao longo da rua (+ norte), v = para dentro do campus; cada item é um glTF em assets/entrada/ com origem no chão, eixo X = u, Z = v.',
  localizacao=dict(metodo='OSM não marca portão aqui. Usado o cruzamento da via interna do campus (way/822525951, service=parking_aisle) com a borda de trás da calçada modelada (eixo da R. Sebastião Lacerda + 3 m de meia pista + 2 m de calçada). É a única via que sai do polígono do campus (way/208794812) nessa rua entre a quadra cercada da escola (way/560309418) e o bloco de 4 andares way/548866230, como na foto.',
     no_juncao=ways['822525951'][0], borda_poligono_campus_m=round(camp_edge,2)),
  portao=[round(float(gate[0]),2),round(float(gate[1]),2)], u_dir=[round(float(d[0]),5),round(float(d[1]),5)], v_dir=[round(float(inw[0]),5),round(float(inw[1]),5)],
  medidas='estimadas pela foto (vão 5 m, placa 6.2 x 1.6 m a 3.3 m, guarita 2.6 x 2.8 x 2.7 m, muro 1.7 m com talude verde, tela azul 2.3 m); não medidas em campo',
  itens=items,
  arvore=dict(u=-7.5,v=4.0,h=7.0,obs='árvore atrás da guarita na foto; posição aproximada'),
  calcada_portao=dict(u=[-GW/2-0.6,GW/2+0.6],obs='rebaixo da calçada no vão do portão'),
  meio_fio_amarelo=dict(u=[-10.0,12.0],obs='meio-fio pintado de amarelo dos dois lados do portão (foto)'))
json.dump(out,open(W+'data/entrada_v10.json','w'),ensure_ascii=False,indent=1)
print('items',len(items),'u_end',round(u_end,1))
