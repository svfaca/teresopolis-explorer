// v10.1: modo "Andar" — personagem em terceira pessoa (Kenney Mini Characters, CC0) sobre o terreno próprio.
// Coordenadas: (x, y) locais (leste, norte) em metros; cena: X = x, Y = altitude − zRef, Z = −y.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const WALK = 1.6, RUN = 9.5, RADIUS = 0.32, HEIGHT = 1.75, JUMP_V = 4.2, G = 9.81;
const CELL = 8, key = (i, j) => i * 65536 + j;

export async function createWalk({ scene, camera, controls, renderer, zAt, layers, bodies, carRects, ownMeshes, pickMeshes, onMode }) {
  // ---------- spatial hash: building edges (with roof height) and car boxes ----------
  const hash = new Map();
  const add = (x0, y0, x1, y1, item) => { for (let i = Math.floor(Math.min(x0, x1) / CELL); i <= Math.floor(Math.max(x0, x1) / CELL); i++) for (let j = Math.floor(Math.min(y0, y1) / CELL); j <= Math.floor(Math.max(y0, y1) / CELL); j++) { const k = key(i, j); let a = hash.get(k); if (!a) hash.set(k, a = []); a.push(item); } };
  bodies.forEach((b, bi) => { const r = b.ring; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } add(x0, y0, x1, y1, { t: 2, bi, x0, y0, x1, y1 }); for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; add(x1, y1, x2, y2, { t: 0, x1, y1, x2, y2, zt: b.zt, bi }); } });
  for (const [x, y, hd, hl, hw] of carRects) { const R = Math.hypot(hl, hw); add(x - R, y - R, x + R, y + R, { t: 1, x, y, c: Math.cos(hd), s: Math.sin(hd), hl, hw }); }
  function near(x0, y0, x1, y1) { const out = new Set(); for (let i = Math.floor(Math.min(x0, x1) / CELL); i <= Math.floor(Math.max(x0, x1) / CELL); i++) for (let j = Math.floor(Math.min(y0, y1) / CELL); j <= Math.floor(Math.max(y0, y1) / CELL); j++) { const a = hash.get(key(i, j)); if (a) for (const e of a) out.add(e); } return out; }
  function inside(bi, x, y) { const r = bodies[bi].ring; let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
  function resolve(p, feetY) {   // pushes p = {x, y} out of building walls and car boxes
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const e of near(p.x - 1, p.y - 1, p.x + 1, p.y + 1)) {
        if (e.t === 0) {
          if (feetY > e.zt - 0.1) continue;   // standing above the roof (should not happen; no climbing)
          const dx = e.x2 - e.x1, dy = e.y2 - e.y1, L2 = dx * dx + dy * dy || 1; let t = ((p.x - e.x1) * dx + (p.y - e.y1) * dy) / L2; t = Math.max(0, Math.min(1, t));
          const qx = e.x1 + dx * t, qy = e.y1 + dy * t; let ox = p.x - qx, oy = p.y - qy, d = Math.hypot(ox, oy);
          const L = Math.sqrt(L2), nx = dy / L, ny = -dx / L;   // outward normal (rings are CCW)
          if (inside(e.bi, p.x, p.y)) { p.x = qx + nx * (RADIUS + 0.02); p.y = qy + ny * (RADIUS + 0.02); moved = true; continue; }
          if (d < RADIUS) { if (d < 1e-6) { ox = nx; oy = ny; d = 1; } p.x = qx + ox / d * RADIUS; p.y = qy + oy / d * RADIUS; moved = true; }
        } else if (e.t === 1) {
          const lx = p.x - e.x, ly = p.y - e.y, u = lx * e.c + ly * e.s, v = -lx * e.s + ly * e.c, eu = e.hl + RADIUS - Math.abs(u), ev = e.hw + RADIUS - Math.abs(v);
          if (eu > 0 && ev > 0) { let nu = u, nv = v; if (eu < ev) nu = Math.sign(u || 1) * (e.hl + RADIUS); else nv = Math.sign(v || 1) * (e.hw + RADIUS); p.x = e.x + nu * e.c - nv * e.s; p.y = e.y + nu * e.s + nv * e.c; moved = true; }
        }
      }
      if (!moved) break;
    }
    return p;
  }
  // free = not inside a building, not touching a wall, not inside a car box
  function isFree(x, y) {
    for (const e of near(x - 1, y - 1, x + 1, y + 1)) {
      if (e.t === 0) {
        const dx = e.x2 - e.x1, dy = e.y2 - e.y1, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - e.x1) * dx + (y - e.y1) * dy) / L2));
        if (Math.hypot(x - (e.x1 + dx * t), y - (e.y1 + dy * t)) < RADIUS + 0.05) return false;
      } else if (e.t === 2) {
        if (x >= e.x0 && x <= e.x1 && y >= e.y0 && y <= e.y1 && inside(e.bi, x, y)) return false;
      } else {
        const lx = x - e.x, ly = y - e.y, u = lx * e.c + ly * e.s, v = -lx * e.s + ly * e.c;
        if (Math.abs(u) < e.hl + RADIUS && Math.abs(v) < e.hw + RADIUS) return false;
      }
    }
    return true;
  }
  function freeSpot(x, y) {   // nearest free spot (expanding rings, 0.75 m apart)
    if (isFree(x, y)) return { x, y };
    for (let r = 0.75; r <= 45; r += 0.75) { const n = Math.max(8, Math.round(r * 2.6)); for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832 + r, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (isFree(px, py)) return { x: px, y: py }; } }
    return resolve({ x, y }, -1e9);
  }
  // ---------- ground raster (0.5 m): 1 = road (+3 cm), 2 = sidewalk (+15 cm), 3 = path (+5 cm) ----------
  const GR = 0.5, GH = 660, GN = Math.round(2 * GH / GR), grid = new Uint8Array(GN * GN), LIFT = [0, 0.03, 0.15, 0.05];
  for (const [code, a] of layers) for (let t = 0; t < a.length; t += 6) {
    const ax = a[t], ay = a[t + 1], bx = a[t + 2], by = a[t + 3], cx = a[t + 4], cy = a[t + 5];
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) + GH) / GR)), i1 = Math.min(GN - 1, Math.floor((Math.max(ax, bx, cx) + GH) / GR));
    const j0 = Math.max(0, Math.floor((Math.min(ay, by, cy) + GH) / GR)), j1 = Math.min(GN - 1, Math.floor((Math.max(ay, by, cy) + GH) / GR));
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-9) continue;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = -GH + (i + 0.5) * GR, py = -GH + (j + 0.5) * GR, l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den, l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den;
      if (l1 >= -0.02 && l2 >= -0.02 && 1 - l1 - l2 >= -0.02) grid[j * GN + i] = code;
    }
  }
  const ground = (x, y) => { const i = Math.floor((x + GH) / GR), j = Math.floor((y + GH) / GR); const c = (i >= 0 && j >= 0 && i < GN && j < GN) ? grid[j * GN + i] : 0; return zAt(x, y) + LIFT[c]; };

  // ---------- character ----------
  const gl = await new GLTFLoader().loadAsync('assets/character/character-male-a.glb');
  const model = gl.scene; model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  const bb = new THREE.Box3().setFromObject(model), s = HEIGHT / Math.max(0.01, bb.max.y - bb.min.y);
  model.scale.setScalar(s); model.position.y = -bb.min.y * s;
  const body = new THREE.Group(); body.add(model); body.visible = false; scene.add(body);
  const mixer = new THREE.AnimationMixer(model), act = {};
  for (const c of gl.animations) act[c.name] = mixer.clipAction(c);
  for (const n of ['jump', 'fall']) if (act[n]) { act[n].setLoop(THREE.LoopOnce); act[n].clampWhenFinished = true; }
  let cur = null;
  function play(n, fade = 0.2) { const a = act[n] || act.idle; if (!a || a === cur) return; a.reset().fadeIn(fade).play(); if (cur) cur.fadeOut(fade); cur = a; }

  // ---------- state, input ----------
  const st = { active: false, x: 0, y: 0, Y: 0, vy: 0, grounded: true, yaw: 0, pitch: 0.32, dist: 5.5, face: 0, speed: 0, look: 1, focus: new THREE.Vector3(), blocked: 0 };
  const keys = new Set();
  const typing = (e) => { const t = e.target || {}; return /TEXTAREA|SELECT/.test(t.tagName || '') || (t.tagName === 'INPUT' && !/range|checkbox|button/.test(t.type)); };
  addEventListener('keydown', (e) => { if (typing(e)) return; if (e.code === 'KeyF') { toggle(); e.preventDefault(); return; } if (!st.active) return; keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  const el = renderer.domElement; let drag = null;
  el.addEventListener('pointerdown', (e) => { if (st.active) { drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); } });
  el.addEventListener('pointermove', (e) => { if (!st.active || !drag) return; st.yaw -= (e.clientX - drag.x) * 0.005 * st.look; st.pitch = Math.min(1.35, Math.max(-0.15, st.pitch + (e.clientY - drag.y) * 0.004 * st.look)); drag = { x: e.clientX, y: e.clientY }; });
  el.addEventListener('pointerup', () => { drag = null; });
  el.addEventListener('wheel', (e) => { if (st.active) { st.dist = Math.min(25, Math.max(1.8, st.dist * (e.deltaY > 0 ? 1.12 : 1 / 1.12))); e.preventDefault(); } }, { passive: false });

  const ray = new THREE.Raycaster(), V3 = new THREE.Vector3(), V3b = new THREE.Vector3(), MAXR = 610;
  // heading of the camera on the ground plane (scene x, z); looking straight down -> use the screen-up direction
  function heading() {
    camera.getWorldDirection(V3); let hx = V3.x, hz = V3.z;
    if (Math.hypot(hx, hz) < 0.3) { V3b.set(0, 1, 0).applyQuaternion(camera.quaternion); hx = V3b.x; hz = V3b.z; if (Math.hypot(hx, hz) < 1e-3) { hx = 0; hz = -1; } }
    return Math.atan2(hx, hz);
  }
  // where the camera is looking: centre-of-screen ray vs terrain (and buildings); fallback = ground below the camera
  function spawnPoint() {
    camera.updateMatrixWorld(); ray.setFromCamera(new THREE.Vector2(0, 0), camera); ray.far = 20000;
    const core = ownMeshes.slice(0, -1), t1 = ray.intersectObjects(core, false)[0] || ray.intersectObject(ownMeshes[ownMeshes.length - 1], false)[0];
    const b = pickMeshes ? ray.intersectObjects(pickMeshes, true)[0] : null;
    let x = camera.position.x, y = -camera.position.z, how = 'abaixo da câmera';
    if (t1 && Math.hypot(t1.point.x, t1.point.z) < MAXR) { x = t1.point.x; y = -t1.point.z; how = 'ponto do terreno no centro da tela'; }
    if (b && (!t1 || b.distance < t1.distance - 0.3) && Math.hypot(b.point.x, b.point.z) < MAXR) {   // a building is in the way
      const roof = b.face && Math.abs(b.face.normal.y) > 0.5, hx = camera.position.x - b.point.x, hz = camera.position.z - b.point.z, hl = Math.hypot(hx, hz) || 1;
      const o = roof ? 0 : 1.2; x = b.point.x + hx / hl * o; y = -(b.point.z + hz / hl * o); how = roof ? 'telhado no centro da tela: vaga livre mais próxima' : 'em frente ao prédio no centro da tela';
    }
    const rr = Math.hypot(x, y); if (rr > MAXR) { x *= MAXR / rr; y *= MAXR / rr; how += ' (limitado à área do mapa)'; }
    const p = freeSpot(x, y); st.spawnInfo = { how, wanted: [+x.toFixed(1), +y.toFixed(1)], nudged: +Math.hypot(p.x - x, p.y - y).toFixed(1) };
    return p;
  }
  function toggle(force) {
    const on = force !== undefined ? force : !st.active;
    if (on === st.active) return;
    st.active = on;
    if (on) {
      const h = heading(), p = spawnPoint(); st.x = p.x; st.y = p.y; st.Y = ground(p.x, p.y); st.vy = 0; st.grounded = true; st.speed = 0;
      st.face = h; st.yaw = h + Math.PI; st.pitch = 0.3; st.dist = 5.5;
      controls.enabled = false; body.visible = true; model.visible = true; play('idle', 0);
    } else {
      controls.enabled = true; body.visible = false; keys.clear();
      const d = 30; controls.target.set(st.x, st.Y + 1, -st.y); camera.position.set(st.x + Math.sin(st.yaw) * d, st.Y + 24, -st.y + Math.cos(st.yaw) * d); controls.update();
    }
    onMode(on);
  }
  function update(dt) {
    dt = Math.min(dt, 0.05);
    const k = (c) => keys.has(c);
    const fwd = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0), side = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    const run = k('ShiftLeft') || k('ShiftRight');
    // camera forward on the ground plane, in local (x, y): scene (−sin yaw, −cos yaw) -> local (−sin yaw, +cos yaw)
    const fx = -Math.sin(st.yaw), fy = Math.cos(st.yaw), rx = Math.cos(st.yaw), ry = Math.sin(st.yaw);
    let mx = fx * fwd + rx * side, my = fy * fwd + ry * side; const ml = Math.hypot(mx, my);
    const target = ml > 0 ? (run ? RUN : WALK) : 0; if (ml > 0) { mx /= ml; my /= ml; }
    st.speed += (target - st.speed) * Math.min(1, dt * (target > st.speed ? 5 : 10));
    if (ml > 0) { const want = Math.atan2(mx, -my); let d = want - st.face; d = Math.atan2(Math.sin(d), Math.cos(d)); st.face += d * Math.min(1, dt * 12); }
    const vx = Math.sin(st.face) * st.speed, vy = -Math.cos(st.face) * st.speed;   // scene facing -> local velocity
    const steps = Math.max(1, Math.ceil(st.speed * dt / 0.15)); const p = { x: st.x, y: st.y };
    for (let i = 0; i < steps; i++) { p.x += vx * dt / steps; p.y += -vy * dt / steps * -1; resolve(p, st.Y); }
    const want = Math.hypot(vx, vy) * dt, got = Math.hypot(p.x - st.x, p.y - st.y); st.blocked = want > 1e-4 && got < want * 0.3 ? st.blocked + dt : 0;
    st.x = p.x; st.y = p.y;
    const g = ground(st.x, st.y);
    if (st.grounded && k('Space')) { st.vy = JUMP_V; st.grounded = false; play('jump', 0.1); }
    if (!st.grounded) { st.vy -= G * dt; st.Y += st.vy * dt; if (st.Y <= g && st.vy <= 0) { st.Y = g; st.vy = 0; st.grounded = true; } }
    else st.Y += (g - st.Y) * Math.min(1, dt * 24);   // follows terrain; steps up the 15 cm curb smoothly
    if (st.grounded) { if (st.speed > 4.0) { play('sprint'); cur.timeScale = Math.min(1.7, Math.max(1.0, st.speed / RUN * 1.6)); } else if (st.speed > 0.25) { play('walk'); cur.timeScale = Math.min(1.6, Math.max(0.5, st.speed / 1.4)); } else play('idle'); }
    else if (st.vy < -1 && act.fall) play('fall', 0.25);
    mixer.update(dt);
    body.position.set(st.x, st.Y, -st.y); body.rotation.y = st.face;
    // follow camera with 2D pull-in against building walls
    const hx = st.x, hy = st.y, hY = st.Y + 1.55; st.focus.set(hx, hY, -hy);
    const cp = Math.cos(st.pitch), sx = Math.sin(st.yaw) * cp * st.dist, sz = Math.cos(st.yaw) * cp * st.dist, sy = Math.sin(st.pitch) * st.dist;
    const cx = hx + sx, cy = hy - sz, cY = hY + sy; let tmin = 1;
    for (const e of near(hx, hy, cx, cy)) {
      if (e.t !== 0) continue;
      const d1x = cx - hx, d1y = cy - hy, d2x = e.x2 - e.x1, d2y = e.y2 - e.y1, den = d1x * d2y - d1y * d2x; if (Math.abs(den) < 1e-9) continue;
      const t = ((e.x1 - hx) * d2y - (e.y1 - hy) * d2x) / den, u = ((e.x1 - hx) * d1y - (e.y1 - hy) * d1x) / den;
      if (t > 0 && t < tmin && u >= 0 && u <= 1 && hY + (cY - hY) * t < e.zt + 0.3) tmin = t;
    }
    const f = Math.max(0.6 / st.dist, tmin - 0.35 / st.dist);
    model.visible = f * st.dist > 1.1;   // camera squeezed against a wall: hide the body (first-person fallback)
    let X = hx + sx * f, Zl = hy - sz * f, Y = hY + sy * f; Y = Math.max(Y, zAt(X, Zl) + 0.4);
    camera.position.set(X, Y, -Zl); camera.lookAt(st.focus);
  }
  return { st, toggle, update, keys, ground, speeds: { walk: WALK, run: RUN }, get active() { return st.active; }, get focus() { return st.focus; } };
}
