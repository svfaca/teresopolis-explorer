// Teresópolis Explorer v10.3 (protótipo). Eixos da cena: X = leste (m), Y = altitude − zRef, Z = −norte. Origem EPSG:31983 E 707973 / N 7517736.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createTiles, tokenOk } from './tiles3d.js';
import { createWalk } from './walk.js';
import { splitGeo, treeProxies, carProxy, createInstanced } from './lod.js';

const $ = (id) => document.getElementById(id);
const TILES_T = {"origem":{"E":707973,"N":7517736},"ondulacao_geoidal_egm2008_m":-4.346,"P0_ecef_h0":[4315210.260312815,-4021078.845847261,-2418901.3119531553],"eixo_x_ecef_por_m_utm_leste":[0.6853385637514293,0.7279336844244972,0.012443010481074452],"eixo_norte_ecef_por_m_utm_norte":[0.2699522449728102,-0.26995236191898586,0.9241118612885475],"normal_up_ecef":[0.6762329269632883,-0.6301398433550113,-0.381618666088526],"asset_ion":2275207};
const b64f = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Float32Array(u.buffer); };
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

main().catch((e) => { $('loading').textContent = 'Erro: ' + (e && e.message || e); console.error(e); });

async function main() {
  const [TER, SC, BL, ENT] = await Promise.all(['data/terrain_v10.json', 'data/scene_v10.json', 'data/buildings_v10.json', 'data/entrada_v10.json'].map((u) => fetch(u).then((r) => r.json())));
  // ---------- terrain ----------
  function dec(s) { const b = atob(s), n = b.length >> 1, o = new Float32Array(n); for (let i = 0; i < n; i++) { let v = b.charCodeAt(2 * i) | (b.charCodeAt(2 * i + 1) << 8); if (v & 0x8000) v -= 0x10000; o[i] = 800 + v / 10; } return o; }
  const K = TER.nucleo, C = TER.contexto; K.z = dec(K.z); C.z = dec(C.z);
  let zmin = Infinity; for (const v of C.z) zmin = Math.min(zmin, v);
  const zRef = Math.floor(zmin);
  function tri(G, x, y) {
    let fi = (x - G.xmin) / G.dx, fj = (G.ymax - y) / G.dx;
    fi = Math.min(Math.max(fi, 0), G.nx - 1.0001); fj = Math.min(Math.max(fj, 0), G.ny - 1.0001);
    const i = Math.floor(fi), j = Math.floor(fj), fx = fi - i, fy = fj - j, n = G.nx, Z = G.z;
    const z00 = Z[j * n + i], z10 = Z[j * n + i + 1], z01 = Z[(j + 1) * n + i], z11 = Z[(j + 1) * n + i + 1];
    return fx >= fy ? z00 + fx * (z10 - z00) + fy * (z11 - z10) : z00 + fy * (z01 - z00) + fx * (z11 - z01);
  }
  const zAt = (x, y) => ((Math.abs(x) <= 700 && Math.abs(y) <= 700) ? tri(K, x, y) : tri(C, x, y)) - zRef;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: /shot/.test(location.search) });
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  $('view').appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#cfdde3', 1500, 6000);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 20000);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.495;
  scene.add(new THREE.HemisphereLight('#dfeaf2', '#5b6347', 1.15));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.7); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 1, far: 1500 }); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.4;
  const SUN_DIR = new THREE.Vector3(-0.35, 0.75, -0.5).normalize();   // vindo do norte-noroeste (ilustrativo)
  scene.add(sun, sun.target);
  const own = new THREE.Group(), objs = new THREE.Group(); scene.add(own, objs);
  const L = { pred: new THREE.Group(), vias: new THREE.Group(), car: new THREE.Group(), arv: new THREE.Group() };
  for (const g of Object.values(L)) objs.add(g);

  const texL = new THREE.TextureLoader(), allTex = [];
  const tex = (u, srgb = true, rep = true) => { const t = texL.load(u); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; allTex.push(t); return t; };
  function gridMesh(G, step, s, img, drop, tilesN = 1) {   // terrain grid; the 5 m core is split into tilesN x tilesN tiles (frustum culling, cheaper raycasts)
    const n = Math.floor((G.nx - 1) / step) + 1, pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = G.xmin + i * step * G.dx, y = G.ymax - j * step * G.dx, k = j * n + i;
      pos.set([x, G.z[j * step * G.nx + i * step] - zRef - drop, -y], k * 3); uv.set([(x + s) / (2 * s), (y + s) / (2 * s)], k * 2);
    }
    const t = tex(img, true, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; const mat = new THREE.MeshLambertMaterial({ map: t });
    const full = new THREE.BufferGeometry(); full.setAttribute('position', new THREE.BufferAttribute(pos, 3)); full.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const cells = [], per = Math.ceil((n - 1) / tilesN), grp = new THREE.Group();
    for (let ty = 0; ty < tilesN; ty++) for (let tx = 0; tx < tilesN; tx++) {
      const id = []; for (let j = ty * per; j < Math.min(n - 1, (ty + 1) * per); j++) for (let i = tx * per; i < Math.min(n - 1, (tx + 1) * per); i++) { const a = j * n + i, b = a + 1, d = a + n, c = d + 1; id.push(a, c, b, a, d, c); }
      cells.push(id);
    }
    const all = []; for (const id of cells) for (let q = 0; q < id.length; q++) all.push(id[q]);
    full.setIndex(all); full.computeVertexNormals();    // normals over the whole grid (no seams between tiles)
    for (const id of cells) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', full.attributes.position); g.setAttribute('normal', full.attributes.normal); g.setAttribute('uv', full.attributes.uv); g.setIndex(id);
      const bb = new THREE.Box3(), v = new THREE.Vector3(); for (const q of id) bb.expandByPoint(v.fromBufferAttribute(full.attributes.position, q));
      g.boundingBox = bb; g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; grp.add(m);
    }
    return grp.children;
  }
  own.add(...gridMesh(K, 1, 700, 'assets/ibge2006_nucleo_1m.jpg', 0, 4), ...gridMesh(C, 1, 2000, 'assets/ibge2006_contexto_4m.jpg', 2.5, 1));

  // ---------- roads / sidewalks / paths / pools (triangles already clipped to the terrain triangle grid) ----------
  function flatLayer(b64, lift, mat) {
    const a = b64f(b64), n = a.length / 2, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let t = 0; t < n; t += 3) {
      const ord = ((a[2 * t + 2] - a[2 * t]) * (a[2 * t + 5] - a[2 * t + 1]) - (a[2 * t + 3] - a[2 * t + 1]) * (a[2 * t + 4] - a[2 * t])) > 0 ? [0, 1, 2] : [0, 2, 1];
      for (let q = 0; q < 3; q++) { const k = t + ord[q], x = a[2 * k], y = a[2 * k + 1], o = t + q; pos.set([x, zAt(x, y) + lift, -y], o * 3); uv.set([x, y], o * 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals();
    return splitGeo(g, 320, mat, { receive: true });
  }
  function pbr(name, rep, color, po) {
    const map = tex('assets/tex/' + name + '_color.jpg'), nm = tex('assets/tex/' + name + '_normal.jpg', false);
    for (const t of [map, nm]) t.repeat.set(1 / rep, 1 / rep);
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(0.8, 0.8), color, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: po, polygonOffsetUnits: po });
  }
  const SW = SC.calcada_altura_m;
  const matRoad = pbr('asphalt', 5, '#e6e6e6', -2), matSide = pbr('concrete', 2.5, '#d9d6cf', -3), matPath = pbr('paving', 3, '#ffffff', -2);
  L.vias.add(flatLayer(SC.layers.road, 0.03, matRoad), flatLayer(SC.layers.sidewalk, SW, matSide), flatLayer(SC.layers.path, 0.05, matPath));
  if (SC.layers.parking) L.vias.add(flatLayer(SC.layers.parking, 0.03, matRoad));
  // v10.3: paralelepípedo (granite setts) where Street View shows it: R. Sebastião Lacerda + entrance apron
  if (SC.layers.cobble) L.vias.add(flatLayer(SC.layers.cobble, 0.03, pbr('cobble', 2.2, '#cfd2d4', -2)));
  L.vias.add(flatLayer(SC.layers.pool, 0.04, new THREE.MeshStandardMaterial({ color: '#3fa6c6', roughness: 0.15, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  function curbLayer(b64, cm) { // curbs: vertical faces from road level to sidewalk top, only where the sidewalk faces a road
    const s = b64f(b64), pos = [], uv = [];
    for (let k = 0; k < s.length; k += 4) {
      const [x1, y1, x2, y2] = [s[k], s[k + 1], s[k + 2], s[k + 3]], z1 = zAt(x1, y1), z2 = zAt(x2, y2), d = Math.hypot(x2 - x1, y2 - y1);
      pos.push(x1, z1, -y1, x2, z2, -y2, x2, z2 + SW, -y2, x1, z1, -y1, x2, z2 + SW, -y2, x1, z1 + SW, -y1);
      uv.push(0, 0, d, 0, d, SW, 0, 0, d, SW, 0, SW);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    cm.side = THREE.DoubleSide; cm.polygonOffset = false;
    L.vias.add(splitGeo(g, 320, cm));
  }
  curbLayer(SC.layers.curb, pbr('concrete', 1, '#c8c5be', 0));
  if (SC.layers.curb_amarelo) curbLayer(SC.layers.curb_amarelo, pbr('concrete', 1, '#f2c230', 0));   // yellow-painted curb at the gate (photo)
  { // dashed centre lines (yellow, as on Brazilian two-way roads)
    const s = b64f(SC.layers.mark), pos = [], W = 0.12;
    for (let k = 0; k < s.length; k += 4) {
      const [x1, y1, x2, y2] = [s[k], s[k + 1], s[k + 2], s[k + 3]], d = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / d * W / 2, ny = (x2 - x1) / d * W / 2, N = 3;
      for (let q = 0; q < N; q++) {
        const ta = q / N, tb = (q + 1) / N, ax = x1 + (x2 - x1) * ta, ay = y1 + (y2 - y1) * ta, bx = x1 + (x2 - x1) * tb, by = y1 + (y2 - y1) * tb;
        const P = [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]].map(([x, y]) => [x, zAt(x, y) + 0.06, -y]);
        pos.push(...P[0], ...P[2], ...P[1], ...P[0], ...P[3], ...P[2]);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    L.vias.add(splitGeo(g, 320, new THREE.MeshStandardMaterial({ color: '#e0b43a', roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
  }

  // ---------- buildings ----------
  const ortho = await new Promise((res) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 1400; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); res(g.getImageData(0, 0, 1400, 1400).data); }; im.onerror = () => res(null); im.src = 'assets/ibge2006_nucleo_1m.jpg'; });
  function roofColor(ring, cx, cy) {   // mean ortho colour (IBGE 2006) at points between centroid and vertices
    if (!ortho) return null; let r = 0, g = 0, b = 0, n = 0;
    for (const [x, y] of ring) for (const f of [0.25, 0.55]) { const px = Math.round(cx + (x - cx) * f + 700), py = Math.round(700 - (cy + (y - cy) * f)); if (px < 0 || py < 0 || px >= 1400 || py >= 1400) continue; const o = (py * 1400 + px) * 4; r += ortho[o]; g += ortho[o + 1]; b += ortho[o + 2]; n++; }
    if (!n) return null; const c = new THREE.Color(r / n / 255, g / n / 255, b / n / 255); c.convertSRGBToLinear();
    const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, Math.min(1, hsl.s * 1.15), Math.min(0.75, Math.max(0.12, hsl.l * 1.1))); return c;
  }
  const WALLS = ['#efe9dc', '#f3efe6', '#e6dcc7', '#ddd8cf', '#efe2b8', '#e9d2c0', '#d7dfe0', '#f1f1ee', '#e3cfa6', '#cfd5cc'].map((c) => new THREE.Color(c));
  const facade = (() => { // one 3 m x 3 m bay: wall + window (multiplied by the vertex colour)
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#e7e7e7'; g.fillRect(0, 118, 128, 10);
    g.fillStyle = '#d0d0d0'; g.fillRect(30, 34, 68, 56); g.fillStyle = '#3b4a55'; g.fillRect(34, 38, 60, 48); g.fillStyle = '#56697a'; g.fillRect(34, 38, 60, 14); g.fillStyle = '#cfcfcf'; g.fillRect(63, 38, 3, 48);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })();
  const wp = [], wu = [], wc = [], rp = [], rc = [], info = [];
  const bodies = [], carRects = [];
  const all = [...BL.known.map((b) => ({ ...b, known: 1 })), ...BL.buildings];
  for (const b of all) {
    let ring = b.ring.slice(); let A = 0; for (let i = 0; i < ring.length; i++) { const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length]; A += x1 * y2 - x2 * y1; }
    if (A < 0) ring.reverse();
    const zs = ring.map(([x, y]) => zAt(x, y)), zb = Math.min(...zs) - 0.6, zm = zs.reduce((a, c) => a + c, 0) / zs.length;
    const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length, cy = ring.reduce((a, p) => a + p[1], 0) / ring.length;
    const zt = Math.max(Math.max(...zs) + 2.4, zm + b.h);
    const wcol = b.known ? new THREE.Color('#ecebe6') : WALLS[hashStr(b.id) % WALLS.length];
    let u = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length], d = Math.hypot(x2 - x1, y2 - y1);
      const v0 = (zb - zt) / 3, u0 = u / 3, u1 = (u + d) / 3; u += d;
      wp.push(x1, zb, -y1, x2, zb, -y2, x2, zt, -y2, x1, zb, -y1, x2, zt, -y2, x1, zt, -y1);
      wu.push(u0, v0, u1, v0, u1, 0, u0, v0, u1, 0, u0, 0);
      for (let q = 0; q < 6; q++) wc.push(wcol.r, wcol.g, wcol.b);
    }
    const rcol = roofColor(ring, cx, cy) || new THREE.Color('#8a8580');
    const tris = THREE.ShapeUtils.triangulateShape(ring.map(([x, y]) => new THREE.Vector2(x, y)), []);
    for (const t of tris) for (const k of [t[0], t[2], t[1]]) { rp.push(ring[k][0], zt, -ring[k][1]); rc.push(rcol.r, rcol.g, rcol.b); }
    info.push(b); bodies.push({ ring, zt });
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2)); wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3)); wg.computeVertexNormals();
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); rg.computeVertexNormals();
  const wm = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ map: facade, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  const rm = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  for (const [g, mt] of [[wg, wm.material], [rg, rm.material]]) L.pred.add(splitGeo(g, 250, mt, { cast: true, receive: true }));

  // ---------- v10.3: front entrance (reusable glTF modules in assets/entrada, placed by data/entrada_v10.json) ----------
  const entrance = await (async () => {
    const ldr = new GLTFLoader(), mods = {}, byMat = new Map(), G = ENT.portao, U = ENT.u_dir, Vd = ENT.v_dir;
    const ITEMS = ENT.itens.concat(ENT.frente ? ENT.frente.itens : []);   // v10.3b: front wall continuation + back gate
    for (const it of ITEMS) if (!mods[it.asset]) mods[it.asset] = await ldr.loadAsync('assets/entrada/' + it.asset + '.glb');
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(U[0], 0, -U[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(Vd[0], 0, -Vd[1]));
    const BOX = { portal: [[2.5, 3.0, -0.25, 0.25, 3.5], [-3.0, -2.5, -0.25, 0.25, 3.5], [-5.6, -3.0, 0, 2.8, 2.85]], muro_talude: [[0, 4, 0, 1.5, 2.6]], muro: [[0, 4, 0, 0.25, 2.0]], portao_fundos: [[-2.4, -2.0, -0.2, 0.2, 2.2], [2.0, 2.4, -0.2, 0.2, 2.2], [-2.03, -1.97, 0, 2.0, 1.9], [1.97, 2.03, 0, 2.0, 1.9]], cerca_painel: [[0, 2.5, -0.08, 0.08, 2.3]] };
    for (const it of ITEMS) {
      const len = it.asset === 'cerca_painel' ? 2.5 : (it.asset === 'portal' || it.asset === 'portao_fundos') ? 0 : 4, um = it.u + len / 2, iv = it.v || 0;
      const ox = G[0] + U[0] * it.u + Vd[0] * iv, oy = G[1] + U[1] * it.u + Vd[1] * iv;
      const z0 = zAt(G[0] + U[0] * um + Vd[0] * iv, G[1] + U[1] * um + Vd[1] * iv) + (it.asset === 'portal' || it.asset === 'portao_fundos' ? 0.03 : 0);
      const rot = it.rot || 0, sc = it.s || 1;   // v10.3b items follow the sidewalk back edge: rotated and stretched along the module
      const M = basis.clone().multiply(new THREE.Matrix4().makeRotationY(-rot)).multiply(new THREE.Matrix4().makeScale(sc, 1, 1)).setPosition(ox, z0, -oy);
      mods[it.asset].scene.updateMatrixWorld(true);
      mods[it.asset].scene.traverse((o) => { if (!o.isMesh) return; const k = o.material.name; if (!byMat.has(k)) byMat.set(k, { mat: o.material, geos: [] });
        byMat.get(k).geos.push(o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, o.matrixWorld))); });
      const ca = Math.cos(rot), sa = Math.sin(rot);
      for (const [a, b, c, d, h] of BOX[it.asset] || []) {   // collision boxes for walk mode
        const ring = [[a * sc, c], [b * sc, c], [b * sc, d], [a * sc, d]].map(([u, v]) => [u * ca - v * sa, u * sa + v * ca]).map(([u, v]) => [ox + U[0] * u + Vd[0] * v, oy + U[1] * u + Vd[1] * v]);
        bodies.push({ ring, zt: z0 + h });
      }
    }
    const grp = new THREE.Group(); grp.name = 'entrada'; let tris = 0;
    for (const { mat, geos } of byMat.values()) {
      for (const t of ['map', 'normalMap']) if (mat[t]) { mat[t].anisotropy = 8; }
      const g = mergeGeometries(geos, false); tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; grp.add(m);
    }
    L.pred.add(grp); return { group: grp, tris, calls: grp.children.length };
  })();

  // ---------- instanced models (cars, trees) ----------
  const gltf = new GLTFLoader();
  async function loadMerged(url) {   // all meshes of a glTF merged into one geometry (groups = materials)
    const g = await gltf.loadAsync(url); g.scene.updateMatrixWorld(true);
    const geos = [], mats = [];
    g.scene.traverse((o) => { if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material];
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      const gs = geo.groups.length ? geo.groups : [{ start: 0, count: geo.index ? geo.index.count : geo.attributes.position.count, materialIndex: 0 }];
      const part = geo.index ? geo.toNonIndexed() : geo; for (const gr of gs) { const sub = new THREE.BufferGeometry(); for (const k of Object.keys(part.attributes)) { const a = part.attributes[k]; sub.setAttribute(k, new THREE.BufferAttribute(a.array.slice(gr.start * a.itemSize, (gr.start + gr.count) * a.itemSize), a.itemSize)); }
        let mi = mats.indexOf(ms[gr.materialIndex]); if (mi < 0) { mats.push(ms[gr.materialIndex]); mi = mats.length - 1; } sub.userData.mi = mi; geos.push(sub); } });
    const byMat = mats.map((_, i) => mergeGeometries(geos.filter((q) => q.userData.mi === i)));
    const geo = mergeGeometries(byMat, true); geo.computeBoundingBox(); return { geo, mats };
  }
  const CARS = ['sedan', 'hatchback-sports', 'suv', 'sedan', 'van', 'suv-luxury', 'sedan-sports', 'delivery'];
  const TREES = ['tree_default', 'tree_oak', 'tree_detailed', 'tree_fat', 'tree_tall', 'tree_simple'], BUSH = ['plant_bush', 'plant_bushLarge'];
  const carM = await Promise.all([...new Set(CARS)].map(async (n) => [n, await loadMerged('assets/cars/' + n + '.glb')])).then(Object.fromEntries);
  const sedanLen = (() => { const s = carM.sedan.geo.boundingBox.getSize(new THREE.Vector3()); return Math.max(s.x, s.z); })(), carScale = 4.4 / sedanLen;
  const carData = b64f(SC.cars), CAR_TINT = ['#ffffff', '#ffffff', '#d9d9d9', '#bfc3c7', '#8e9296', '#ffffff', '#f0f0f0', '#a8b0b8'].map((c) => new THREE.Color(c));
  const carAxisX = (() => { const s = carM.sedan.geo.boundingBox.getSize(new THREE.Vector3()); return s.x > s.z; })();
  const dummy = new THREE.Object3D(), R = rng(7);
  // each instanced category keeps flat arrays (matrix, tint, bounding sphere); lod.js culls and buckets them by distance
  const mkData = (n) => ({ mats: new Float32Array(n * 16), cols: new Float32Array(n * 3), type: new Uint8Array(n), px: new Float32Array(n), py: new Float32Array(n), pz: new Float32Array(n), rad: new Float32Array(n) });
  const CAR_NAMES = [...new Set(CARS)], nCars = carData.length / 5, cd = mkData(nCars); let ci = 0;
  const carModels = CAR_NAMES.map((name) => { const { geo, mats } = carM[name], px = carProxy(geo, mats[0]); return { lods: [{ geo, mat: mats.length > 1 ? mats : mats[0] }, { geo: px.geo, mat: px.mat }, null] }; });
  CAR_NAMES.forEach((name, t) => {
    const { geo } = carM[name], y0 = geo.boundingBox.min.y, bsz = geo.boundingBox.getSize(new THREE.Vector3()), hl = Math.max(bsz.x, bsz.z) * carScale / 2, hw = Math.min(bsz.x, bsz.z) * carScale / 2;
    for (let k = 0; k < carData.length; k += 5) if (CARS[carData[k + 3]] === name) {
      const x = carData[k], y = carData[k + 1], hd = carData[k + 2]; carRects.push([x, y, hd, hl, hw]);
      dummy.position.set(x, zAt(x, y) + 0.03 - y0 * carScale, -y); dummy.rotation.set(0, hd + (carAxisX ? 0 : -Math.PI / 2), 0); dummy.scale.setScalar(carScale); dummy.updateMatrix(); dummy.matrix.toArray(cd.mats, ci * 16);
      CAR_TINT[Math.floor(R() * CAR_TINT.length)].toArray(cd.cols, ci * 3); cd.type[ci] = t; cd.px[ci] = x; cd.py[ci] = dummy.position.y + 0.8; cd.pz[ci] = -y; cd.rad[ci] = hl * 1.1 + 14; ci++;
    }
  });
  const treeM = await Promise.all([...TREES, ...BUSH].map(async (n) => [n, await loadMerged('assets/trees/' + n + '.glb')])).then(Object.fromEntries);
  const TREE_TINT = ['#6f9a5a', '#5e8a4e', '#7aa463', '#557f47', '#8aae6a'].map((c) => new THREE.Color(c));
  const treeData = b64f(SC.trees), bushData = b64f(SC.bushes), ALLP = [...TREES, ...BUSH], nT = treeData.length / 5, nB = bushData.length / 5, td = mkData(nT + nB); let ti = 0;
  const treeModels = ALLP.map((name, mi) => { const { geo, mats } = treeM[name], pr = treeProxies(geo, mats); return { noShadow: mi >= TREES.length, lods: [{ geo, mat: mats.map((m) => m.clone()) }, { geo: pr[0].geo, mat: pr[0].mat }, { geo: pr[1].geo, mat: pr[1].mat }] }; });
  for (const [data, names, off] of [[treeData, TREES, 0], [bushData, BUSH, TREES.length]]) names.forEach((name, mi) => {
    const { geo } = treeM[name], bb = geo.boundingBox, H = bb.max.y - bb.min.y, ext = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z, H);
    for (let k = 0; k < data.length; k += 5) if (data[k + 3] % names.length === mi) {
      const x = data[k], y = data[k + 1], h = data[k + 2], sc = h / H;
      dummy.position.set(x, zAt(x, y) - bb.min.y * sc - 0.1, -y); dummy.rotation.set(0, R() * 6.283, 0); dummy.scale.set(sc * (0.85 + 0.3 * R()), sc, sc * (0.85 + 0.3 * R())); dummy.updateMatrix(); dummy.matrix.toArray(td.mats, ti * 16);
      TREE_TINT[Math.floor(R() * TREE_TINT.length)].toArray(td.cols, ti * 3); td.type[ti] = off + mi; td.px[ti] = x; td.py[ti] = dummy.position.y + h * 0.5; td.pz[ti] = -y; td.rad[ti] = ext * sc * 0.6 + 14; ti++;
    }
  });
  const carLod = createInstanced({ group: L.car, models: carModels, data: cd, dist: [60, 1e9], castLod: [true, true, false] });
  const treeLod = createInstanced({ group: L.arv, models: treeModels, data: td, dist: [70, 250], castLod: [true, true, false] });

  // ---------- quality presets (saved in localStorage; Média is the default) ----------
  const QUALITY = {
    baixa: { label: 'Baixa', pr: 0.75, prCap: 1, shadow: 0, aniso: 2, tree: [35, 130], thin: 2, car: [30, 1e9], sMax: 0, sMin: 0 },
    media: { label: 'Média', pr: 1, prCap: 1, shadow: 2048, aniso: 4, tree: [70, 250], thin: 1, car: [60, 1e9], sMax: 300, sMin: 90, shType: THREE.PCFShadowMap },
    alta: { label: 'Alta', pr: 1, prCap: 2, shadow: 4096, aniso: 16, tree: [140, 450], thin: 1, car: [130, 1e9], sMax: 450, sMin: 120, shType: THREE.PCFSoftShadowMap },
  };
  let quality = 'media', Q = QUALITY.media, lodForce = true, shadowForce = true, lastCam = new THREE.Vector3(1e9, 0, 0), lastQuat = new THREE.Quaternion(), lastLod = 0;
  function setQuality(name, save = true) {
    if (!QUALITY[name]) return; quality = name; Q = QUALITY[name];
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.prCap) * Q.pr); renderer.setSize(innerWidth, innerHeight);
    const wasOn = renderer.shadowMap.enabled, on = Q.shadow > 0, tChanged = on && renderer.shadowMap.type !== Q.shType;
    renderer.shadowMap.enabled = on; sun.castShadow = on; sun.shadow.bias = name === 'alta' ? -0.0003 : -0.0007;
    if (on) { renderer.shadowMap.type = Q.shType; if (sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } }
    if (wasOn !== on || tChanged) scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); });
    for (const t of allTex) { t.anisotropy = Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; }
    treeLod.state.dist = Q.tree.slice(); treeLod.state.thin = Q.thin; carLod.state.dist = Q.car.slice();
    const castCfg = on ? [true, true, false] : [false, false, false]; treeLod.setCast(castCfg); carLod.setCast(castCfg); L.pred.traverse((o) => { if (o.isMesh) o.castShadow = on; });
    lodForce = shadowForce = true;
    document.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === name));
    if (save) try { localStorage.setItem('te.quality', name); } catch (e) {}
  }
  document.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => setQuality(b.dataset.q));
  function refreshLod() { carLod.rebuild(camera); treeLod.rebuild(camera); lodForce = false; shadowForce = true; renderer.shadowMap.needsUpdate = true; }

  // ---------- views ----------
  const zc = zAt(0, 0);
  const P = (x, y, h) => [x, zAt(x, y) + h, -y];
  const V = { aerea: [P(380, -420, 560), P(0, 0, 0)], obliqua: [P(-260, -260, 150), P(20, 0, 0)],
    rua: [P(-53, -118, 3.2), P(-50, 10, 3)], avenida: [P(69, -40, 4.5), P(65, 100, 2)], perto: [P(42, 104, 5), P(5, 109, 0.5)],
    // v10.3: from about where the Street View photo "1309 R. Sebastião Lacerda" was taken (street, west half), facing the gate
    entrada: [P(ENT.portao[0] - 8.5, ENT.portao[1] - 3.5, 2.5), P(ENT.portao[0], ENT.portao[1] + 0.5, 2.4)] };
  if (ENT.frente) {   // v10.3b: back gate, from the street side
    const PF = ENT.frente.portao_fundos, gx = ENT.portao[0] + ENT.u_dir[0] * PF.u + ENT.v_dir[0] * PF.v, gy = ENT.portao[1] + ENT.u_dir[1] * PF.u + ENT.v_dir[1] * PF.v;
    V.fundos = [P(gx - ENT.v_dir[0] * 11 + ENT.u_dir[0] * 1.5, gy - ENT.v_dir[1] * 11 + ENT.u_dir[1] * 1.5, 2.6), P(gx + ENT.v_dir[0] * 1.5, gy + ENT.v_dir[1] * 1.5, 1.6)];
  }
  function setView(k, eye, tgt) { const [e, t] = eye ? [eye, tgt] : V[k]; camera.position.set(...e); controls.target.set(...t); controls.update(); }
  setView('obliqua');
  document.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => setView(b.dataset.v));
  for (const [id, g] of [['cPred', L.pred], ['cVias', L.vias], ['cCar', L.car], ['cArv', L.arv]]) $(id).onchange = (e) => { g.visible = e.target.checked; };

  // ---------- Google 3D base (optional) ----------
  let tiles = null, base = 'own';
  const credOwn = 'Prédios: Overture Maps (ODbL) · alturas: Google Open Buildings 2.5D (CC BY 4.0) · vias: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · relevo: Copernicus GLO-30 + IBGE · ortofoto IBGE 2006 · modelos/texturas CC0: Kenney, ambientCG';
  $('credits').innerHTML = credOwn;
  function setBase(b) {
    base = b; $('bOwn').classList.toggle('on', b === 'own'); $('bGoogle').classList.toggle('on', b === 'google');
    own.visible = b === 'own';
    if (b === 'google') {
      if (!tokenOk()) { alert('Sem token do Cesium ion nesta cópia.'); return setBase('own'); }
      if (!tiles) { const r = createTiles({ T: TILES_T, zRef, camera, renderer, isMobile: false, draco: 'assets/draco/', onNeeds: () => {}, onError: (e) => console.warn(e) }); tiles = r.tiles; scene.add(tiles.group); }
      tiles.group.visible = true;
      $('credits').innerHTML = credOwn + ' · base: Google Photorealistic 3D Tiles via Cesium ion';
    } else if (tiles) { tiles.group.visible = false; $('credits').innerHTML = credOwn; }
  }
  $('bOwn').onclick = () => setBase('own'); $('bGoogle').onclick = () => setBase('google');
  if (/google/.test(location.search)) setBase('google');

  // ---------- v10.1: walk mode ----------
  const walk = await createWalk({ scene, camera, controls, renderer, zAt, bodies, carRects, ownMeshes: own.children, pickMeshes: L.pred.children,
    layers: [[1, b64f(SC.layers.road)], [1, SC.layers.parking ? b64f(SC.layers.parking) : new Float32Array(0)], [1, SC.layers.cobble ? b64f(SC.layers.cobble) : new Float32Array(0)], [3, b64f(SC.layers.path)], [2, b64f(SC.layers.sidewalk)]],
    onMode: (on) => { $('bWalk').classList.toggle('on', on); $('bFly').classList.toggle('on', !on); $('walkHint').style.display = on ? 'block' : 'none'; } });
  $('bWalk').onclick = () => walk.toggle(true); $('bFly').onclick = () => walk.toggle(false);
  document.querySelectorAll('[data-v]').forEach((b) => { const f = b.onclick; b.onclick = () => { walk.toggle(false); f(); }; });
  // sensitivity sliders (saved in localStorage)
  const ls = (k, d) => { try { const v = parseFloat(localStorage.getItem(k)); return isFinite(v) ? v : d; } catch (e) { return d; } };
  function sens(id, k, apply) { const el = $(id), out = $(id + 'V'); const set = (v) => { el.value = v; out.textContent = (+v).toFixed(1) + '×'; apply(+v); try { localStorage.setItem(k, v); } catch (e) {} }; el.oninput = () => set(el.value); set(ls(k, 1)); }
  sens('sFly', 'te.sens.voar', (v) => { controls.rotateSpeed = v; controls.panSpeed = v; controls.zoomSpeed = v; });
  sens('sWalk', 'te.sens.andar', (v) => { walk.st.look = v; });
  const st = SC.stats;
  $('stats').textContent = all.length + ' prédios · ' + st.roads + ' vias OSM · ' + (carData.length / 5) + ' carros · ' + (st.trees + st.bushes).toLocaleString('pt-BR') + ' árvores/arbustos';
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); lodForce = true; });
  let frames = 0, perfT = 0, lastS = -1, lastSt = new THREE.Vector3(1e9, 0, 0);
  let tPrev = performance.now(); const perfEl = $('perf');
  function loop() {
    const tNow = performance.now(), dt = Math.min(0.25, (tNow - tPrev) / 1000); tPrev = tNow;
    if (walk.active) walk.update(dt); else controls.update();
    const t = walk.active ? walk.focus : controls.target; sun.position.copy(t).addScaledVector(SUN_DIR, 700); sun.target.position.copy(t); sun.target.updateMatrixWorld();
    if (Q.shadow) {
      const dist = camera.position.distanceTo(t), S = Math.min(Q.sMax, Math.max(Q.sMin, dist * 0.9)); Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S }); sun.shadow.camera.updateProjectionMatrix();
      if (shadowForce || walk.active || t.distanceTo(lastSt) > 2 || Math.abs(S - lastS) > S * 0.05) { renderer.shadowMap.needsUpdate = true; lastSt.copy(t); lastS = S; shadowForce = false; }
    }
    camera.updateMatrixWorld();
    const now = performance.now();
    if (lodForce || (now - lastLod > 60 && (camera.position.distanceToSquared(lastCam) > 9 || camera.quaternion.angleTo(lastQuat) > 0.05))) {
      carLod.rebuild(camera); treeLod.rebuild(camera); lastCam.copy(camera.position); lastQuat.copy(camera.quaternion); lastLod = now; lodForce = false; if (Q.shadow) renderer.shadowMap.needsUpdate = true;
    }
    if (tiles && tiles.group.visible) { camera.updateMatrixWorld(); tiles.update(); }
    renderer.render(scene, camera); frames++;
    if (perfEl && now - perfT > 1000) { perfT = now; const r = renderer.info.render; perfEl.textContent = 'quadro: ' + (r.triangles / 1e6).toFixed(2) + ' M triângulos · ' + r.calls + ' chamadas · árvores ' + (treeLod.state.stats.join('/')) + ' · carros ' + carLod.state.stats.slice(0, 2).join('/'); }
    requestAnimationFrame(loop);
  }
  setQuality((() => { try { const q = localStorage.getItem('te.quality'); return QUALITY[q] ? q : 'media'; } catch (e) { return 'media'; } })(), false);
  $('loading').remove(); loop();
  window.__TE = { entrance, walk, bodies, THREE, setQuality, refreshLod, get quality() { return quality; }, carLod, treeLod, renderer, scene, camera, controls, setView, setBase, zAt, L, get frames() { return frames; }, get tiles() { return tiles; }, ready: true };
}
