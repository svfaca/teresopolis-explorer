# v10.3 terrain: v9 grid (GLO-30 refined with IBGE BC25 10 m contours) + smooth longitudinal profile for road corridors.
# Run with /workspace/unifeso-explorer/venv/bin/python. Writes data/terrain_v10.json and data/perfis_v10.json.
# Why: GLO-30 is a radar surface model (DSM). Along R. Sebastiao Lacerda the campus blocks (12.8-17 m tall) and the
# trees lift it by several metres; only one 10 m contour (910 m) crosses the street, so the v9 refinement could not
# remove a ~9 m step between the school pitch and the campus (y -95..-55). Here the street gets a profile fitted to the
# IBGE contours (and their single crossing on the street), smoothed, and the terrain around it is blended into it.
import json, base64, math, xml.etree.ElementTree as ET, numpy as np, shapely
from shapely.geometry import LineString, Point, shape
from shapely.ops import unary_union
from pyproj import Transformer
W='/workspace/te-v10/'; V9='/workspace/unifeso-explorer/v9/'
E0,N0=707973,7517736
T=Transformer.from_crs(4326,31983,always_xy=True)
t9=json.load(open(V9+'data/terrain.json')); var=t9['variantes']['glo30_refinado']
K=dict(t9['nucleo']); C=dict(t9['contexto'])
def dec(s): return 800+np.frombuffer(base64.b64decode(s),'<i2').astype(float)/10
def enc(z): return base64.b64encode(np.round((z-800)*10).astype('<i2').tobytes()).decode()
n=K['nx']; Z0=dec(var['nucleo']).reshape(n,n); Z=Z0.copy()
def tri(G,x,y):
    fi=(x+700)/5; fj=(700-y)/5; i=int(fi); j=int(fj); fx=fi-i; fy=fj-j
    z00,z10,z01,z11=G[j,i],G[j,i+1],G[j+1,i],G[j+1,i+1]
    return z00+fx*(z10-z00)+fy*(z11-z10) if fx>=fy else z00+fy*(z01-z00)+fx*(z11-z01)
# --- OSM street axis ---
root=ET.parse(W+'raw/osm_map.osm').getroot()
nodes={n_.get('id'):tuple(np.subtract(T.transform(float(n_.get('lon')),float(n_.get('lat'))),(E0,N0))) for n_ in root.iter('node')}
ways={w.get('id'):[nd.get('ref') for nd in w.iter('nd')] for w in root.iter('way')}
# --- IBGE BC25 contours (terrain, orthometric) ---
def loc(g): return shapely.transform(g, lambda c: np.column_stack(np.subtract(np.array(T.transform(c[:,0],c[:,1])).T,(E0,N0)).T))
byz={}
for f in json.load(open(V9+'fontes/ibge_bc25_rj_curvas10m_recorte.geojson'))['features']:
    byz.setdefault(f['properties']['cota_m'],[]).append(loc(shape(f['geometry'])))
byz={z:unary_union(v) for z,v in byz.items()}
def smoothstep(a): a=np.clip(a,0,1); return a*a*(3-2*a)

CORR=[dict(nome='Rua Sebastião Lacerda', ways=['165212520','165212519'], y0=-174.0, y1=160.0, core=7.0, blend=15.0, ends=25.0, lam=3000.0, stats=True),
      # campus internal road from the gate: same method; starts on the street profile, ends on the old grid at the far end
      dict(nome='Acesso interno do campus (way/822525951)', ways=['822525951'], s0=0.0, s1=None, core=3.5, blend=8.0, ends=12.0, lam=3000.0, stats=False)]
perfis={}
for cd in CORR:
    pts=[]
    for w in cd['ways']:
        p=[nodes[i] for i in ways[w]]
        pts+= p if not pts else p[1:]
    full=LineString(pts); Zb=Z.copy()   # each corridor works on the grid left by the previous ones
    # cut the axis between y0 and y1 (axis runs south -> north)
    if 'y0' in cd:
        ss=np.arange(0,full.length,0.5); ys=np.array([full.interpolate(s).y for s in ss])
        a=ss[np.argmin(np.abs(ys-cd['y0']))]; b=ss[np.argmin(np.abs(ys-cd['y1']))]
    else: a=cd['s0']; b=cd['s1'] or full.length
    ax=shapely.ops.substring(full,a,b); L=ax.length
    st=np.arange(0,L+0.01,5.0); st[-1]=min(st[-1],L)
    P=[ax.interpolate(s) for s in st]
    zold=np.array([tri(Zb,p.x,p.y) for p in P])
    # contour crossings on the axis
    cross=[]
    for z,g in byz.items():
        it=g.intersection(ax)
        for q in getattr(it,'geoms',[it]):
            if not it.is_empty and q.geom_type=='Point': cross.append((ax.project(q),z))
    cross.sort()
    # band of each station (between consecutive crossings the 10 m band is constant; pick the one matching the old grid)
    edges=[0]+[c[0] for c in cross]+[L+1]; band=np.zeros(len(st))
    for k in range(len(edges)-1):
        m=(st>=edges[k])&(st<edges[k+1])
        if not m.any(): continue
        cand=set()
        if k>0: cand|={cross[k-1][1]-10,cross[k-1][1]} if False else {cross[k-1][1]}
        if k<len(cross): cand|={cross[k][1]-10}
        if k>0: cand|={cross[k-1][1]}
        med=np.median(zold[m]); lo=min(cand,key=lambda c:abs(c+5-med)) if cand else 10*math.floor(med/10)
        band[m]=lo
    tgt=np.array([lo+10*byz[lo].distance(p)/(byz[lo].distance(p)+byz[lo+10].distance(p)) for lo,p in zip(band,P)])
    # penalised least squares: data + lam * curvature, crossings as (near) hard constraints
    N=len(st); A=[np.eye(N)]; bb=[tgt]
    D2=np.zeros((N-2,N))
    for i in range(N-2): D2[i,i:i+3]=[1,-2,1]
    A.append(math.sqrt(cd['lam'])*D2); bb.append(np.zeros(N-2))
    for sc,zc in cross:
        r=np.zeros(N); i=min(int(sc//5),N-2); f=(sc-st[i])/(st[i+1]-st[i]); r[i]=1-f; r[i+1]=f
        A.append(100*r[None]); bb.append(np.array([100*zc]))
    if not cross: A=[np.eye(N)*0.05]+A[1:]; bb=[tgt*0.05]+bb[1:]   # no contour crosses: contour band only weakly informative
    for i in (0,N-1):   # ends pinned to the old grid so the corridor meets the rest of the street without a step
        r=np.zeros(N); r[i]=1; A.append(30*r[None]); bb.append(np.array([30*zold[i]]))
    zfit=np.linalg.lstsq(np.vstack(A),np.concatenate(bb),rcond=None)[0]
    wl=smoothstep(np.minimum(st,L-st)/cd['ends'])
    zf=zold*(1-wl)+zfit*wl
    # apply to grid nodes
    shapely.prepare(ax)
    xs=-700+5*np.arange(n); ys_=700-5*np.arange(n)
    bx0,by0,bx1,by1=ax.bounds; R=cd['core']+cd['blend']
    changed=0
    for j in range(n):
        y=ys_[j]
        if y<by0-R or y>by1+R: continue
        for i in range(n):
            x=xs[i]
            if x<bx0-R or x>bx1+R: continue
            p=Point(x,y); d=ax.distance(p)
            if d>=R: continue
            s=ax.project(p); zp=np.interp(s,st,zf); wlong=smoothstep(min(s,L-s)/cd['ends'])
            w=(1.0 if d<=cd['core'] else smoothstep((R-d)/cd['blend']))*wlong
            if w>0: Z[j,i]=Zb[j,i]+(zp-Zb[j,i])*w; changed+=1
    znew=np.array([tri(Z,p.x,p.y) for p in P])
    def grades(z,yrange=None):
        g=np.diff(z)/np.diff(st)*100
        m=np.ones(len(g),bool) if yrange is None else np.array([(yrange[0]<=(P[i].y+P[i+1].y)/2<=yrange[1]) for i in range(len(g))])
        # 50 m windows
        w50=[(z[i+10]-z[i])/(st[i+10]-st[i])*100 for i in range(len(z)-10) if yrange is None or (yrange[0]<=P[i].y and P[i+10].y<=yrange[1])]
        return dict(max_5m_pct=round(float(np.max(np.abs(g[m]))),1), max_50m_pct=round(float(np.max(np.abs(w50))),1) if w50 else None)
    def frontage(z,ya,yb):
        ia=int(np.argmin([abs(p.y-ya) for p in P])); ib=int(np.argmin([abs(p.y-yb) for p in P]))
        return dict(y=[round(P[ia].y,1),round(P[ib].y,1)], z=[round(float(z[ia]),1),round(float(z[ib]),1)], comprimento_m=round(float(st[ib]-st[ia]),1), media_pct=round(float((z[ib]-z[ia])/(st[ib]-st[ia])*100),1), **grades(z[ia:ib+1] if False else z, (ya,yb)))
    if not cd['stats']:
        perfis[cd['nome']]=dict(osm_ways=cd['ways'],metodo='mesmo método da R. Sebastião Lacerda; começa no perfil da rua e termina no terreno antigo',cruzamentos_curvas=[[round(s,1),z] for s,z in cross],
            estacoes=[[round(p.x,2),round(p.y,2),round(float(z),2)] for p,z in zip(P,znew)],nos_alterados=changed)
        print(cd['nome'],'L',round(L,1),'old',np.round(zold[::3],1).tolist(),'new',np.round(znew[::3],1).tolist()); continue
    FR=(-70.8,74.0)   # campus polygon west edge (OSM way/208794812)
    perfis[cd['nome']]=dict(
        osm_ways=cd['ways'], metodo='perfil longitudinal ajustado às curvas de nível IBGE BC25 10 m (interpolação por distância entre a curva inferior e a superior da faixa, cruzamento da curva 910 m fixado), suavizado (mínimos quadrados com penalidade de curvatura, lambda=%g, estações de 5 m) e emendado ao terreno antigo nas pontas (%g m); faixa de %g m para cada lado do eixo nivelada no perfil, transição suave de %g m'%(cd['lam'],cd['ends'],cd['core'],cd['blend']),
        cruzamentos_curvas=[[round(s,1),z] for s,z in cross],
        estacoes=[[round(p.x,2),round(p.y,2),round(float(z),2)] for p,z in zip(P,znew)],
        antes=dict(fonte='GLO-30 + curvas IBGE (v9 glo30_refinado)', frente_campus=frontage(zold,*FR), trecho_rampa=frontage(zold,-100,-50), eixo_todo=grades(zold)),
        alvo_curvas=dict(frente_campus=frontage(tgt,*FR)),
        depois=dict(frente_campus=frontage(znew,*FR), trecho_rampa=frontage(znew,-100,-50), eixo_todo=grades(znew)),
        nos_alterados=changed)
    print(cd['nome'],'L',round(L,1),'cross',cross,'nodes',changed)
    for k in ('antes','alvo_curvas','depois'): print(' ',k,json.dumps(perfis[cd['nome']][k],ensure_ascii=False))
    print('  s y old tgt new:'); [print('   ',int(s),round(p.y),round(o,1),round(t_,1),round(z_,1)) for s,p,o,t_,z_ in list(zip(st,P,zold,tgt,znew))[::4]]
out=dict(fonte='GLO-30 + curvas IBGE (padrão) + perfil suavizado das ruas (v10.3)', codificacao=t9['codificacao'] if 'codificacao' in t9 else 'z = 800.0 + int16_LE(base64)/10  (decímetros)', triangulacao=t9.get('triangulacao'), imagem=None,
         corredores={k:dict(metodo=v['metodo'],osm_ways=v['osm_ways']) for k,v in perfis.items()},
         nucleo=dict(nx=n,ny=n,dx=K.get('dx',5),xmin=-700,ymax=700,z=enc(Z.reshape(-1))),
         contexto=dict(nx=C.get('nx',161),ny=C.get('ny',161),dx=C.get('dx',25),xmin=-2000,ymax=2000,z=var['contexto']))
old=json.load(open(W+'data/terrain_v10.json'))
for k in ('codificacao','triangulacao'): out[k]=old[k]
json.dump(out,open(W+'data/terrain_v10.json','w'),separators=(',',':'),ensure_ascii=False)
json.dump(dict(_leia='Perfis longitudinais (cotas IBGE ortométricas, m) gravados junto com os dados das vias; o terreno do núcleo foi ajustado a eles por pipeline/terrain.py.', perfis=perfis),open(W+'data/perfis_v10.json','w'),ensure_ascii=False,indent=1)
print('max |dz| grid', round(float(np.abs(Z-Z0).max()),2))
