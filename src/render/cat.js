// Kedi modeli: üç parçalı gövde (kabarınca yay olur), kafa, kuyruk zinciri, dört bacak, tabanca, sniper, jetpack (ileri = -Z)
import * as THREE from 'three';
import { Geo, vmat } from './geo.js';
import { gunGeo, hatGeo, glassGeo, neckGeo, splatTexture } from './pigeon.js';
import { COATS } from '../cosmetics.js';
import { clamp, lerp, F_GUN, F_FAST, F_WALK, K_JET, K_DUCK, K_SNIPE, K_CLIMB } from '../../shared/util.js';

const cache = new Map(), SEG = 6;

// desen: tüyün o noktadaki rengi
function coat(c, part, x, y, z) {
  const low = y < -0.06;
  if (c.pat === 'tux') return part === 'chest' && (low || z < -0.07) ? c.b2 : part === 'mid' && low ? c.b2 : c.b;
  if (c.pat === 'calico') { const n = Math.sin(x * 23 + z * 17 + (part === 'hip' ? 2 : part === 'mid' ? 4 : 0)) + Math.cos(z * 21 - y * 19); return low ? c.b2 : n > 0.75 ? c.s : n < -0.7 ? c.b : c.b2; }
  if (c.pat === 'plain') return low ? c.b2 : c.b;
  return low ? c.b2 : Math.sin((z + (part === 'chest' ? 0.1 : part === 'hip' ? 0.05 : 0)) * 74 + Math.abs(x) * 12) > 0.45 ? c.s : c.b;
}

function geos(i) {
  if (cache.has(i)) return cache.get(i);
  const c = COATS[i] || COATS[0], g = {}, pt = c.pt || c.b, paw = c.paw || c.b2;
  const f = (part) => (x, y, z) => coat(c, part, x, y, z);
  g.chest = new Geo().sph(f('chest'), 0.15, 0, 0, 0.02, 0.83, 0.95, 1.3, 18).sph(f('chest'), 0.108, 0, 0.085, -0.1, 0.9, 1, 1, 14).build();
  g.mid = new Geo().sph(f('mid'), 0.146, 0, -0.002, 0, 0.84, 0.95, 1.62, 18).build();
  g.hip = new Geo().sph(f('hip'), 0.152, 0, 0, -0.012, 0.88, 0.97, 1.24, 18).build();
  const face = (x, y, z) => (c.mask && z < -0.03 && y < 0.05 ? c.mask : c.pat === 'tabby' && y > 0.06 && Math.sin(x * 95) > 0.35 ? c.s : c.pat === 'calico' ? (x > 0.02 ? c.s : x < -0.04 ? c.b : c.b2) : c.b);
  const h = new Geo().sph(face, 0.135, 0, 0, 0, 1.03, 0.92, 0.96, 20).sph(c.mz || c.b2, 0.046, -0.03, -0.042, -0.108, 1, 0.82, 0.9, 10).sph(c.mz || c.b2, 0.046, 0.03, -0.042, -0.108, 1, 0.82, 0.9, 10).sph(c.mz || c.b2, 0.036, 0, -0.07, -0.098, 1, 0.8, 0.9, 8).cone('#e58a94', 0.018, 0.02, 0, -0.018, -0.146, Math.PI, 0, 0, 5);
  for (const s of [-1, 1]) {
    h.cone(pt, 0.056, 0.115, s * 0.08, 0.128, 0.004, 0, s * 0.35, s * -0.26, 4).cone('#eaa3ab', 0.034, 0.078, s * 0.08, 0.12, -0.018, 0.06, s * 0.35, s * -0.26, 4);
    for (const q of [-1, 0, 1]) h.box('#fdfdf8', 0.13, 0.0035, 0.0035, s * 0.115, -0.038 + q * 0.014, -0.112, 0, s * 0.3, s * q * 0.16);
  }
  g.head = h.build();
  const eye = (big) => { const e = new Geo(); for (const s of [-1, 1]) { const k = c.odd && s > 0 ? c.odd : c.eye; e.sph(k, big ? 0.047 : 0.034, s * 0.057, 0.022, big ? -0.103 : -0.106, 1, 1.02, 0.55, 14).sph('#0a0a0c', big ? 0.034 : 0.026, s * 0.06, 0.022, big ? -0.123 : -0.119, big ? 0.95 : 0.36, 1, 0.4, 10).sph('#ffffff', big ? 0.009 : 0.007, s * 0.06 - 0.01, big ? 0.037 : 0.034, big ? -0.136 : -0.13, 1, 1, 0.6, 6); } return e.build(); };
  g.eyes = eye(false); g.wide = eye(true);
  g.lid = new Geo().sph(c.b, 0.037, -0.057, 0.024, -0.106, 1.03, 1.03, 0.6, 12).sph(c.b, 0.037, 0.057, 0.024, -0.106, 1.03, 1.03, 0.6, 12).box('#1c1512', 0.05, 0.005, 0.01, -0.057, 0.012, -0.128).box('#1c1512', 0.05, 0.005, 0.01, 0.057, 0.012, -0.128).build();
  // kuyruk: düz ve kabarık hali
  g.tail = []; g.puff = [];
  for (let k = 0; k < SEG; k++) {
    const col = c.tail || (c.pat === 'tabby' ? (k % 2 ? c.s : c.b) : c.pat === 'calico' ? (k < 2 ? c.b2 : k < 4 ? c.s : c.b) : k > 4 && c.pat !== 'plain' ? c.b2 : pt), r = 0.033 - k * 0.0018, B = () => new Geo().cyl(col, r - 0.0015, r, 0.09, 0, 0, 0.045, Math.PI / 2, 0, 0, 9).sph(col, r - 0.001, 0, 0, 0.09, 1, 1, 1, 8);
    g.tail.push(B().build()); const P = B().sph(col, 0.056 - k * 0.003, 0, 0, 0.045, 1, 1, 1.1, 10);
    for (let q = 0; q < 14; q++) { const a = q * 2.4, z = 0.005 + (q % 5) * 0.02; P.cone(q % 3 ? col : c.s, 0.011, 0.075, Math.cos(a) * 0.066, Math.sin(a) * 0.066, z, 0.5 * Math.sin(a), 0, a - Math.PI / 2, 4); } g.puff.push(P.build());
  }
  const leg = (front) => new Geo().cyl(pt, 0.044, 0.028, 0.29, 0, -0.145, 0, 0, 0, 0, 9).sph(c.b, front ? 0.05 : 0.066, 0, 0, front ? 0 : 0.01, 0.85, 1.25, 1, 10).sph(paw, 0.036, 0, -0.31, -0.016, 0.95, 0.72, 1.35, 10).build();
  g.legF = leg(true); g.legB = leg(false);
  g.claws = new Geo(); for (const q of [-1, 0, 1]) g.claws.cone('#f7f3e8', 0.006, 0.04, q * 0.018, -0.318, -0.07, -Math.PI / 2 - 0.4, 0, 0, 5); g.claws = g.claws.build();
  // diken diken tüyler
  const sp = (n, r, l) => { const q = new Geo(); for (let k = 0; k < n; k++) { const a = -1.15 + (k % 6) / 5 * 2.3, z = -l + Math.floor(k / 6) / Math.max(1, Math.floor((n - 1) / 6)) * 2 * l; q.cone(k % 2 ? c.b : c.s, 0.014, 0.1, Math.sin(a) * r, Math.cos(a) * r, z, 0.35, 0, -a, 4); } return q.build(); };
  g.sC = sp(18, 0.15, 0.09); g.sM = sp(30, 0.142, 0.14); g.sH = sp(18, 0.158, 0.1);
  cache.set(i, g); return g;
}

let snG, jetG;
export const sniperGeo = () => snG || (snG = new Geo().box('#4d5b3c', 0.05, 0.075, 0.34, 0, 0.01, 0.12).box('#3c4830', 0.044, 0.12, 0.09, 0, -0.03, 0.27, 0.12).box('#2a2d31', 0.04, 0.05, 0.36, 0, 0.035, -0.17).cyl('#24272b', 0.0135, 0.0155, 0.62, 0, 0.04, -0.6, Math.PI / 2, 0, 0, 10).cyl('#17191c', 0.025, 0.025, 0.09, 0, 0.04, -0.94, Math.PI / 2, 0, 0, 10)
  .cyl('#1b1d20', 0.028, 0.028, 0.2, 0, 0.115, -0.04, Math.PI / 2, 0, 0, 12).cyl('#1b1d20', 0.04, 0.03, 0.06, 0, 0.115, -0.165, Math.PI / 2, 0, 0, 12).cyl('#6fc7e8', 0.035, 0.035, 0.005, 0, 0.115, -0.197, Math.PI / 2, 0, 0, 12).box('#1b1d20', 0.02, 0.05, 0.03, 0, 0.078, -0.09).box('#1b1d20', 0.02, 0.05, 0.03, 0, 0.078, 0.02).box('#1f2225', 0.03, 0.09, 0.06, 0, -0.035, -0.05).cyl('#b9bec4', 0.007, 0.007, 0.07, 0.045, 0.045, 0.05, 0, 0, Math.PI / 2, 6).sph('#b9bec4', 0.013, 0.08, 0.045, 0.05, 1, 1, 1, 6).box('#1f2225', 0.012, 0.16, 0.012, -0.045, -0.035, -0.45, 0, 0, -0.35).box('#1f2225', 0.012, 0.16, 0.012, 0.045, -0.035, -0.45, 0, 0, 0.35).build());
export const jetGeo = () => { if (jetG) return jetG; const g = new Geo(); for (const s of [-1, 1]) g.cyl('#d9dde2', 0.058, 0.062, 0.24, s * 0.072, 0, 0, Math.PI / 2, 0, 0, 14).sph('#d62839', 0.058, s * 0.072, 0, -0.12, 1, 1, 0.95, 12).cyl('#d62839', 0.0635, 0.0635, 0.035, s * 0.072, 0, 0.02, Math.PI / 2, 0, 0, 14).cyl('#3a3f46', 0.036, 0.054, 0.06, s * 0.072, 0, 0.145, -Math.PI / 2, 0, 0, 12); jetG = g.box('#3a3f46', 0.1, 0.05, 0.16, 0, 0.005, 0).sph('#ffc93c', 0.02, 0, 0.034, -0.03, 1, 0.6, 1, 8).tor('#2b2e33', 0.155, 0.011, 0, -0.13, -0.05, 0, 0, 0, 6.29, 22).tor('#2b2e33', 0.155, 0.011, 0, -0.13, 0.07, 0, 0, 0, 6.29, 22).build(); return jetG; };
const flameG = new Geo().cone('#ff8a1c', 0.05, 0.3, 0, 0, 0.15, Math.PI / 2, 0, 0, 9).build(), flameI = new Geo().cone('#fff2a8', 0.028, 0.2, 0, 0, 0.1, Math.PI / 2, 0, 0, 8).build();
const flameM = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false });

export class Cat {
  constructor(c, mat) {
    this.group = new THREE.Group(); this.rig = new THREE.Group(); this.group.add(this.rig); this.isCat = true;
    this.mat = mat || vmat.clone(); this.m = {}; this.alpha = 1;
    const mk = (k, par, geo) => { const m = new THREE.Mesh(geo, this.mat); this.m[k] = m; par.add(m); return m; }, gp = (x, y, z, par = this.rig) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
    this.gC = gp(0, 0.4, -0.17); this.gM = gp(0, 0.4, 0.02); this.gH = gp(0, 0.4, 0.2);
    mk('chest', this.gC); mk('mid', this.gM); mk('hip', this.gH); mk('sC', this.gC); mk('sM', this.gM); mk('sH', this.gH);
    this.head = gp(0, 0.575, -0.32); mk('head', this.head); mk('eyes', this.head); mk('wide', this.head); mk('lid', this.head); mk('hat', this.head).scale.setScalar(1.42); mk('glasses', this.head).scale.setScalar(1.42); mk('neck', this.rig).scale.setScalar(1.3); this.m.hat.position.y = -0.004; this.m.neck.position.set(0, 0.075, -0.015);
    this.tail = []; let par = gp(0, 0.45, 0.32); for (let i = 0; i < SEG; i++) { const s = new THREE.Mesh(undefined, this.mat); par.add(s); this.tail.push({ g: par, s }); par = gp(0, 0, 0.088, par); }
    this.legs = [[-0.072, 0.335, -0.19, 1], [0.072, 0.335, -0.19, 1], [-0.08, 0.335, 0.22, 0], [0.08, 0.335, 0.22, 0]].map(([x, y, z, f]) => { const g = gp(x, y, z), q = new THREE.Mesh(undefined, this.mat); g.add(q); return { g, q, f }; });
    this.claw = new THREE.Mesh(undefined, this.mat); this.legs[1].g.add(this.claw);
    this.jet = gp(0, 0.565, 0.02); this.jetM = new THREE.Mesh(jetGeo(), this.mat); this.jet.add(this.jetM); this.fl = [-1, 1].map((s) => { const g = gp(s * 0.072, 0, 0.17, this.jet); g.add(new THREE.Mesh(flameG, flameM), new THREE.Mesh(flameI, flameM)); g.visible = false; return g; });
    this.gun = gp(0.1, 0.43, -0.5); this.gP = new THREE.Mesh(gunGeo(), this.mat); this.gS = new THREE.Mesh(sniperGeo(), this.mat); this.gun.add(this.gP, this.gS);
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffd76a' })); this.flash.scale.set(0.7, 0.7, 1.8); this.flash.visible = false; this.gun.add(this.flash);
    this.dirt = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshLambertMaterial({ map: splatTexture, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })); this.dirt.rotation.x = -Math.PI / 2; this.dirt.position.y = 0.142; this.dirt.visible = false; this.gM.add(this.dirt);
    this.ph = Math.random() * 6; this.archK = 0; this.duckK = 0; this.gunK = 0; this.kick = 0; this.sw = 9; this.sitK = 0; this.idle = 0; this.dirtT = -99; this.look = 0; this.blink = 2; this.amp = 0;
    this.group.traverse((o) => o.layers.enable(1)); this.setCos(c || {});
  }

  setCos(c) {
    this.cos = c; const g = this.g = geos(c.color | 0), M = this.m;
    for (const k of ['chest', 'mid', 'hip', 'sC', 'sM', 'sH', 'head', 'eyes', 'wide', 'lid']) M[k].geometry = g[k];
    const set = (k, q) => { M[k].visible = !!q; if (q) M[k].geometry = q; }; set('hat', hatGeo(c.hat | 0)); set('glasses', glassGeo(c.glasses | 0)); set('neck', neckGeo(c.neck | 0));
    this.tail.forEach((t, i) => { t.s.geometry = g.tail[i]; }); this.legs.forEach((l) => { l.q.geometry = l.f ? g.legF : g.legB; }); this.claw.geometry = g.claws; this.hasJet = (c.back | 0) === 1; this.jet.visible = this.hasJet; this.puffed = false;
  }
  setAlpha(a) { if (Math.abs(a - this.alpha) < 0.01) return; const was = this.alpha < 1; this.alpha = a; const m = this.mat; m.opacity = a; if (was !== a < 1) { m.transparent = a < 1; m.needsUpdate = true; } }
  shoot() { this.kick = 1; this.flashT = 0.05; }
  swipe() { this.sw = 0; }
  squeeze() {}

  // s: {yaw, pitch, flags, vx, vy, vz} · mode: held kucakta, limp yerde yatıyor, sit oturuyor · arch: kabarma 0..1
  update(dt, t, s, mode, arch) {
    const fl = s.flags, k = (r) => 1 - Math.exp(-r * dt), sp = Math.hypot(s.vx, s.vz), jet = !!(fl & K_JET) && !mode, climb = !!(fl & K_CLIMB) && !mode, ground = !!(fl & F_WALK), air = !ground && !jet && !climb && !mode, gun = !!(fl & F_GUN) && !mode && !climb, sn = !!(fl & K_SNIPE), duck = !!(fl & K_DUCK) && !mode, run = !!(fl & F_FAST) || sp > 5.4;
    this.archK = lerp(this.archK, arch && !mode ? 1 : 0, k(9)); this.duckK = lerp(this.duckK, duck ? 1 : 0, k(11)); this.gunK = lerp(this.gunK, gun ? 1 : 0, k(13)); this.kick *= Math.exp(-(sn ? 7 : 14) * dt); this.sw += dt; if (this.flashT > 0) this.flashT -= dt;
    this.idle = ground && sp < 0.2 && !gun && !duck && !arch && !mode ? this.idle + dt : 0; this.sitK = lerp(this.sitK, mode === 'sit' || this.idle > 2.6 ? 1 : 0, k(5));
    const A = this.archK, D = this.duckK, S = this.sitK, L = this.legs, puff = A > 0.35;
    if (puff !== this.puffed) { this.puffed = puff; this.tail.forEach((q, i) => { q.s.geometry = puff ? this.g.puff[i] : this.g.tail[i]; }); }
    this.m.sC.visible = this.m.sM.visible = this.m.sH.visible = puff; const pf = clamp(A * 1.1, 0.01, 1); this.m.sC.scale.setScalar(pf); this.m.sM.scale.setScalar(pf); this.m.sH.scale.setScalar(pf);
    // adım
    if (ground || mode === undefined) this.ph += dt * (run ? 5 + sp * 1.25 : 3 + sp * 3.1) * (sp > 0.15 || climb ? 1 : 0) + (climb ? dt * 13 : 0);
    this.amp = lerp(this.amp, ground || climb ? clamp(sp * 0.4 + (climb ? 0.8 : 0), 0, run ? 1 : 0.62) : 0, k(12)); const w = this.ph, a = this.amp;
    let bob = 0, px = 0, pz = 0, y = 0, z = 0;
    const sw = run && !climb ? [Math.sin(w), Math.sin(w + 0.5), -Math.sin(w + 0.35), -Math.sin(w + 0.85)] : [Math.sin(w), -Math.sin(w), -Math.sin(w), Math.sin(w)];
    L.forEach((q, i) => { q.g.rotation.set(sw[i] * a, 0, 0); q.g.position.y = 0.335; q.g.position.z = i < 2 ? -0.19 : 0.22; q.g.scale.y = 1; });
    if (ground) bob = run ? Math.sin(w * 2) * 0.03 * a : Math.abs(Math.sin(w)) * 0.012 * a;
    if (air) { const u = clamp(s.vy / 7, -1, 1); px = u * 0.5; L[0].g.rotation.x = L[1].g.rotation.x = 0.9 + u * 0.3; L[2].g.rotation.x = L[3].g.rotation.x = -0.9; }
    if (jet) { px = 0.75 - clamp(sp * 0.05, 0, 0.55); y = 0.05; L.forEach((q, i) => { q.g.rotation.x = -0.5 + Math.sin(t * 7 + i * 1.6) * 0.16; }); }
    if (climb) { px = 1.42; y = -0.02; z = -0.26; }
    if (mode === 'held') { px = -0.05; pz = 0.12 + Math.sin(t * 2.6) * 0.04; L.forEach((q, i) => { q.g.rotation.set(0.5 + Math.sin(t * 3 + i) * 0.12, 0, i % 2 ? 0.25 : -0.25); }); }
    if (mode === 'limp') { pz = 1.5; y = 0.12; L.forEach((q, i) => { q.g.rotation.x = (i < 2 ? 0.35 : -0.3) + Math.sin(t * 2 + i) * 0.02; }); }
    // gövde parçaları: kabarınca ortası yukarı kalkar, eğilince yere yapışır, oturunca kalça iner
    const dn = D * 0.135, gal = run && ground ? Math.sin(w) * 0.05 * a : 0;
    this.gC.position.set(0, 0.4 - dn + A * 0.05 + S * 0.03 + bob, -0.17 + A * 0.055); this.gM.position.set(0, 0.4 - dn * 1.05 + A * 0.2 - S * 0.045 + bob + gal, 0.02 + A * 0.005); this.gH.position.set(0, 0.4 - dn * 0.8 + A * 0.055 - S * 0.185 + bob, 0.2 - A * 0.06 - S * 0.03);
    this.gC.rotation.x = A * 0.75 + S * 0.55 + gal * 3; this.gM.rotation.x = S * 0.62; this.gH.rotation.x = -A * 0.75 + S * 0.35 - gal * 3; this.m.mid.scale.set(1, 1 + A * 0.12, 1 - A * 0.12);
    if (D > 0.02) L.forEach((q, i) => { q.g.position.y = 0.335 - dn; q.g.rotation.x += (i < 2 ? 0.55 : -0.6) * D; q.g.scale.y = 1 - 0.27 * D; });
    if (A > 0.02) L.forEach((q, i) => { q.g.position.z += (i < 2 ? 0.055 : -0.055) * A; q.g.position.y = 0.335 + 0.045 * A; q.g.rotation.z = Math.sin(w * 1.1 + (i % 2) * Math.PI) * 0.28 * A * clamp(sp + 0.35, 0, 1); q.g.scale.y = 1 + 0.12 * A; });
    if (S > 0.02) { for (const i of [2, 3]) { L[i].g.position.y = 0.335 - 0.2 * S; L[i].g.position.z = 0.22 - 0.02 * S; L[i].g.rotation.x = lerp(L[i].g.rotation.x, 1.3, S); L[i].g.scale.y = 1 - 0.3 * S; } for (const i of [0, 1]) { L[i].g.position.z = -0.19 + 0.02 * S; } }
    this.jet.position.set(0, this.gM.position.y + 0.165, 0.02); this.jet.rotation.x = this.gM.rotation.x; const jm = jet ? 1 : 0; this.fl.forEach((f, i) => { f.visible = !!jm; f.scale.setScalar(0.8 + Math.sin(t * 61 + i * 2) * 0.22); f.scale.z = 1 + Math.sin(t * 47 + i) * 0.35; });
    // silah: sağ ön pati uzanır
    const aim = s.pitch - (gun ? 0 : this.rig.rotation.x), G = this.gunK; this.gun.visible = G > 0.05; this.gP.visible = !sn; this.gS.visible = sn;
    if (G > 0.05) { L[1].g.rotation.x = lerp(L[1].g.rotation.x, 1.45 + aim * 0.7 + this.kick * 0.25, G); L[1].g.scale.y = 1 - (sn ? 0.12 : 0) * G; this.gun.position.set(sn ? 0.115 : 0.085, (sn ? 0.5 : 0.41) - dn + this.kick * 0.03, (sn ? -0.36 : -0.5) + this.kick * (sn ? 0.13 : 0.06)); this.gun.rotation.set(s.pitch + this.kick * (sn ? 0.22 : 0.5), 0, 0); this.gun.scale.setScalar(G * (sn ? 1.05 : 1.2) + 0.001); this.flash.position.set(0, 0.04, sn ? -1.05 : -0.27); }
    this.flash.visible = this.flashT > 0 && G > 0.3;
    // tırmık
    const cl = this.sw < 0.32; this.claw.visible = cl; if (cl) { const q = this.sw / 0.32, u = Math.sin(q * Math.PI); L[1].g.rotation.x = lerp(0.6, 2.2, Math.min(1, q * 2.4)) - Math.max(0, q - 0.42) * 3; L[1].g.rotation.z = -0.55 + q * 1.2; L[1].g.position.y += 0.05 * u; px += 0.16 * u; }
    this.rig.rotation.x = lerp(this.rig.rotation.x, px, mode ? 1 : k(climb ? 16 : 11)); this.rig.rotation.z = lerp(this.rig.rotation.z, pz, mode ? 1 : k(10)); this.rig.position.y = lerp(this.rig.position.y, y, mode ? 1 : k(14)); this.rig.position.z = lerp(this.rig.position.z, z, k(14));
    // kafa
    if (ground && sp < 0.3 && !gun && !arch && Math.random() < dt * 0.5) this.look = (Math.random() - 0.5) * 1.5; if (gun || sp > 0.3 || arch || mode === 'held') this.look = arch && !gun ? s.glare || 0 : 0;
    this.head.position.set(0, 0.575 - dn * 1.25 + S * 0.075 + bob - A * 0.09, -0.32 + S * 0.035 - A * 0.015 - D * 0.04); if (mode === 'limp') this.head.position.y -= 0.03;
    this.head.rotation.y = lerp(this.head.rotation.y, this.look, k(6)); this.head.rotation.x = lerp(this.head.rotation.x, clamp(-this.rig.rotation.x * 0.7 + (gun ? s.pitch * 0.6 : 0) - (climb ? 0.1 : 0) - A * 0.12, -0.9, 0.9), k(12)); this.head.rotation.z = lerp(this.head.rotation.z, mode === 'limp' ? 0.25 : sn && gun ? -0.2 : 0, k(9));
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.5 + Math.random() * 4; const shut = mode === 'limp' || (mode === 'held' && t % 3 < 2.4) || (this.blink < 0 && !arch); this.m.eyes.visible = !puff && !shut; this.m.wide.visible = puff; this.m.lid.visible = shut && !puff; this.m.neck.position.y = 0.075 - dn * 1.1 + S * 0.05 - A * 0.03;
    // kuyruk
    const T = this.tail; T[0].g.position.set(0, 0.45 - dn * 0.8 + A * 0.075 - S * 0.25, 0.32 - A * 0.05);
    const base = mode === 'held' ? 0.95 : mode === 'limp' ? 0.1 : jet || air || climb ? 0.15 : D > 0.4 ? 0.12 : S > 0.5 ? 0.25 : run ? -0.25 : -0.75, bend = mode === 'held' ? 0.05 : mode === 'limp' ? 0.12 : D > 0.4 || jet || air || climb ? 0.02 : S > 0.5 ? -0.06 : run ? 0.05 : -0.2;
    T.forEach((q, i) => { const sway = Math.sin(t * (D > 0.4 ? 3.2 : 1.9) - i * 0.55) * (0.1 + i * 0.028) * (1 - A * 0.75); q.g.rotation.set(lerp(q.g.rotation.x, i ? lerp(bend + Math.sin(t * 1.3 - i * 0.6) * 0.05, -0.03, A) : lerp(base, -1.42 - this.rig.rotation.x, A), k(9)), S > 0.5 ? 0.33 : sway, 0); });
    if (A > 0.3) this.rig.position.x = Math.sin(t * 38) * 0.004 * A; else this.rig.position.x = 0;
    this.dirt.visible = t - this.dirtT < 12;
  }
  dispose() { this.mat.dispose(); }
}

// ölen kedinin yukarı süzülen ruhu
export class Soul {
  constructor(scene, p, yaw, cos, t) {
    this.scene = scene; this.t0 = t; this.p = [...p]; this.mat = new THREE.MeshBasicMaterial({ color: '#e6f5ff', transparent: true, opacity: 0.7, depthWrite: false });
    this.cat = new Cat({ ...cos, back: 0 }, this.mat); this.cat.group.traverse((o) => { if (o.isMesh) o.material = this.mat; }); this.cat.gun.visible = false; this.g = this.cat.group; this.g.rotation.y = yaw; this.pos = this.g.position;
    this.haloM = new THREE.MeshBasicMaterial({ color: '#ffd95a', transparent: true, depthWrite: false }); const halo = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.014, 8, 28), this.haloM); halo.rotation.x = Math.PI / 2 - 0.2; halo.position.y = 0.27; this.cat.head.add(halo);
    this.wings = [-1, 1].map((s) => { const w = new THREE.Group(); w.position.set(s * 0.1, 0.5, 0); const m = new THREE.Mesh(new Geo().shape('#fff', [[0, 0], [0.16, 0.14], [0.36, 0.17], [0.44, 0.08], [0.34, 0.05], [0.36, -0.02], [0.25, -0.02], [0.24, -0.09], [0.12, -0.07], [0, -0.08]].map(([x, y]) => [x * s, y]), 0.01, 0, 0, 0).build(), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide })); w.add(m); this.cat.rig.add(w); return w; });
    this.g.traverse((o) => { o.renderOrder = 6; }); scene.add(this.g);
  }
  update(t, dt) {
    const a = t - this.t0, k = Math.max(0, a - 0.55), o = clamp(a < 0.55 ? 0 : a > 4 ? 1 - (a - 4) / 1.2 : Math.min(1, k * 2.5), 0, 1);
    this.pos.set(this.p[0] + Math.sin(k * 1.7) * 0.18, this.p[1] + 0.15 + k * 0.9 + k * k * 0.22, this.p[2]); this.g.rotation.y += dt * 0.5; this.g.visible = o > 0.01;
    this.cat.update(dt, t, { yaw: 0, pitch: 0, flags: 0, vx: 0, vy: 0, vz: 0 }, 'soul'); this.cat.m.lid.visible = true; this.cat.m.eyes.visible = false; this.cat.legs.forEach((l, i) => { l.g.rotation.x = 0.35 + Math.sin(t * 2 + i) * 0.12; });
    this.wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (0.15 + Math.sin(t * 9) * 0.45); w.children[0].material.opacity = o * 0.8; }); this.mat.opacity = o * 0.62; this.haloM.opacity = o; return a;
  }
  dispose() { this.scene.remove(this.g); this.mat.dispose(); this.haloM.dispose(); this.wings.forEach((w) => { w.children[0].geometry.dispose(); w.children[0].material.dispose(); }); }
}
