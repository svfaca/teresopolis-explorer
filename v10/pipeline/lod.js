// v10.2: instancing with per-frame (throttled) CPU culling + 3 levels of detail, and helpers to split geometry into culling chunks.
import * as THREE from 'three';

// ---- split a non-indexed triangle geometry into square cells (frustum culling per chunk) ----
export function splitGeo(geo, cell, material, { cast = false, receive = true } = {}) {
  const pos = geo.attributes.position, nt = pos.count / 3, P = pos.array, buckets = new Map();
  for (let t = 0; t < nt; t++) {
    const o = t * 9, cx = (P[o] + P[o + 3] + P[o + 6]) / 3, cz = (P[o + 2] + P[o + 5] + P[o + 8]) / 3;
    const key = (Math.floor(cx / cell) + 512) * 1024 + Math.floor(cz / cell) + 512;
    let a = buckets.get(key); if (!a) buckets.set(key, a = []); a.push(t);
  }
  const g = new THREE.Group(), names = Object.keys(geo.attributes);
  for (const list of buckets.values()) {
    const sub = new THREE.BufferGeometry();
    for (const nm of names) {
      const a = geo.attributes[nm], s = a.itemSize, out = new Float32Array(list.length * 3 * s);
      list.forEach((t, i) => out.set(a.array.subarray(t * 3 * s, t * 3 * s + 3 * s), i * 3 * s));
      sub.setAttribute(nm, new THREE.BufferAttribute(out, s));
    }
    sub.computeBoundingSphere();
    const m = new THREE.Mesh(sub, material); m.castShadow = cast; m.receiveShadow = receive; g.add(m);
  }
  return g;
}

// ---- LOD proxies built from a merged model geometry (model space, same instance matrix as the full model) ----
const tmp = new THREE.Vector3();
export function treeProxies(geo, mats) {
  const idx = mats.findIndex((m) => /leaf/i.test(m.name || '')), g = geo.groups.find((q) => q.materialIndex === Math.max(0, idx)) || { start: 0, count: geo.attributes.position.count };
  const P = geo.attributes.position, b = new THREE.Box3();
  for (let i = g.start; i < g.start + g.count; i++) b.expandByPoint(tmp.fromBufferAttribute(P, i));
  const c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const mk = (base) => { const q = base.index ? base.toNonIndexed() : base.clone(); q.scale(r.x, r.y, r.z); q.translate(c.x, c.y, c.z); q.computeVertexNormals(); return q; };
  const col = idx >= 0 ? mats[idx].color : new THREE.Color('#5e8a4e');
  const mat = new THREE.MeshLambertMaterial({ color: col.clone().multiplyScalar(0.8), flatShading: true });
  return [{ geo: mk(new THREE.IcosahedronGeometry(1, 0)), mat }, { geo: mk(new THREE.OctahedronGeometry(1, 0)), mat }];
}
export function carProxy(geo, mat) {
  const bb = geo.boundingBox, s = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3()), P = geo.attributes.position, U = geo.attributes.uv;
  // dominant palette colour by area -> flat UV for the whole proxy
  const acc = new Map(), a = new THREE.Vector3(), b2 = new THREE.Vector3(), c2 = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i); b2.fromBufferAttribute(P, i + 1); c2.fromBufferAttribute(P, i + 2);
    const area = b2.sub(a).cross(c2.sub(a)).length() / 2, k = U.getX(i).toFixed(3) + ',' + U.getY(i).toFixed(3);
    acc.set(k, (acc.get(k) || 0) + area);
  }
  let best = null, bv = -1; for (const [k, v] of acc) if (v > bv) { bv = v; best = k; }
  const [u, v] = best.split(',').map(Number), lenX = s.x > s.z;
  const box = (w, h, d, x, y, z) => { const q = new THREE.BoxGeometry(w, h, d).toNonIndexed(); q.translate(x, y, z); return q; };
  const lowH = s.y * 0.42, cabH = s.y * 0.4, y0 = bb.min.y + s.y * 0.14;
  const parts = [box(s.x, lowH, s.z, c.x, y0 + lowH / 2, c.z), lenX ? box(s.x * 0.5, cabH, s.z * 0.92, c.x - s.x * 0.04, y0 + lowH + cabH / 2 - s.y * 0.02, c.z) : box(s.x * 0.92, cabH, s.z * 0.5, c.x, y0 + lowH + cabH / 2 - s.y * 0.02, c.z - s.z * 0.04)];
  for (const q of parts) { const n = q.attributes.uv.count; for (let i = 0; i < n; i++) q.attributes.uv.setXY(i, u, v); }
  const out = parts.length > 1 ? (() => { const m = new THREE.BufferGeometry(); for (const nm of ['position', 'normal', 'uv']) { const arr = parts.map((p) => p.attributes[nm].array), len = arr.reduce((t, x) => t + x.length, 0), o = new Float32Array(len); let off = 0; for (const x of arr) { o.set(x, off); off += x.length; } m.setAttribute(nm, new THREE.BufferAttribute(o, parts[0].attributes[nm].itemSize)); } return m; })() : parts[0];
  return { geo: out, mat: new THREE.MeshLambertMaterial({ map: mat.map || null, color: 0xffffff }) };
}

// ---- instanced category with three LODs ----
// models: [{ lods: [{ geo, mat }, { geo, mat }, { geo, mat }], cast: [bool, bool, bool] }]  (lods[2] may be null = hidden)
export function createInstanced({ group, models, data, dist, thin = 1, castLod = [true, true, false] }) {
  const n = data.type.length, cap = new Array(models.length).fill(0); for (let i = 0; i < n; i++) cap[data.type[i]]++;
  const meshes = models.map((m, t) => m.lods.map((l, k) => {
    if (!l || !cap[t]) return null;
    const im = new THREE.InstancedMesh(l.geo, l.mat, cap[t]); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap[t] * 3), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = !m.noShadow && !!castLod[k]; im.visible = false; group.add(im); return im;
  }));
  const state = { dist: dist.slice(), thin, stats: [0, 0, 0] }, pl = new Array(6).fill(0).map(() => new THREE.Plane());
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), cullCam = new THREE.PerspectiveCamera();
  function rebuild(camera, widen = 1.35) {
    camera.updateMatrixWorld(); cullCam.aspect = camera.aspect; cullCam.near = camera.near; cullCam.far = camera.far; cullCam.fov = Math.min(150, camera.fov * widen); cullCam.updateProjectionMatrix();
    pm.multiplyMatrices(cullCam.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert()); fr.setFromProjectionMatrix(pm);
    const planes = fr.planes, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, d0 = state.dist[0] ** 2, d1 = state.dist[1] ** 2, M = data.mats, C = data.cols, th = state.thin;
    const cnt = meshes.map((a) => a.map(() => 0)); state.stats[0] = state.stats[1] = state.stats[2] = 0;
    for (let i = 0; i < n; i++) {
      const px = data.px[i], py = data.py[i], pz = data.pz[i], r = data.rad[i];
      let out = false; for (let p = 0; p < 6; p++) { const q = planes[p], d = q.normal.x * px + q.normal.y * py + q.normal.z * pz + q.constant; if (d < -r) { out = true; break; } }
      if (out) continue;
      const dx = px - cx, dy = py - cy, dz = pz - cz, d2 = dx * dx + dy * dy + dz * dz, lod = d2 < d0 ? 0 : d2 < d1 ? 1 : 2;
      if (lod > 0 && th > 1 && (i % th) !== 0) continue;
      const t = data.type[i], im = meshes[t][lod]; if (!im) continue;
      const k = cnt[t][lod]++; im.instanceMatrix.array.set(M.subarray(i * 16, i * 16 + 16), k * 16); im.instanceColor.array.set(C.subarray(i * 3, i * 3 + 3), k * 3); state.stats[lod]++;
    }
    meshes.forEach((a, t) => a.forEach((im, k) => { if (!im) return; const c = cnt[t][k]; im.count = c; im.visible = c > 0; if (c) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, c * 16); im.instanceMatrix.needsUpdate = true; im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, c * 3); im.instanceColor.needsUpdate = true; } }));
  }
  function setCast(flags) { meshes.forEach((a, t) => a.forEach((im, k) => { if (im) im.castShadow = !models[t].noShadow && !!flags[k]; })); }
  return { rebuild, state, setCast, meshes, count: n };
}
