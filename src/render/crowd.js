// İnsanlar, çocuklar ve arabalar: hepsi örneklenmiş (instanced), toplam ~25 çizim çağrısı
import * as THREE from 'three';
import { Geo, vmat } from './geo.js';
import { CAR_TYPES, carAt, legAt } from '../../shared/city.js';
import { rng, clamp } from '../../shared/util.js';

const M = new THREE.Matrix4(), R0 = new THREE.Matrix4(), J = new THREE.Matrix4(), T = new THREE.Matrix4(), C = new THREE.Color();
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const inst = (geo, n, mat = vmat) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, C.set('#fff')); } return m; };

// sıra: yayalar, çocuklar, anneler, kedi taşıyan yardımcılar
const KIND = { ped: 'p', kid: 'k', mom: 'm', aid: 'h' };
export class Crowd {
  constructor(scene, N = { p: 48, k: 16, m: 16, h: 6 }) {
    this.off = {}; this.kind = []; for (const k of ['p', 'k', 'm', 'h']) { this.off[k] = this.kind.length; for (let i = 0; i < N[k]; i++) this.kind.push(k); }
    this.n = this.kind.length; this.mark = []; this.far = 14400;
    const n = this.n, B = () => new Geo();
    const g = this.g = {
      torso: B().cyl('#fff', 0.17, 0.215, 0.6, 0, 0.3, 0, 0, 0, 0, 9).cyl('#ddd', 0.215, 0.2, 0.1, 0, 0, 0, 0, 0, 0, 9).sph('#fff', 0.17, 0, 0.58, 0, 1.15, 0.5, 0.9, 8).build(),
      leg: B().cyl('#fff', 0.095, 0.075, 0.74, 0, -0.38, 0, 0, 0, 0, 7).box('#3a3a3a', 0.13, 0.1, 0.26, 0, -0.79, -0.05).build(),
      sleeve: B().cyl('#fff', 0.062, 0.058, 0.34, 0, -0.15, 0, 0, 0, 0, 7).sph('#fff', 0.075, 0, 0, 0, 1, 1, 1, 7).build(),
      hand: B().cyl('#fff', 0.048, 0.042, 0.24, 0, -0.42, 0, 0, 0, 0, 6).sph('#fff', 0.065, 0, -0.56, 0, 1, 1, 1, 6).build(),
      head: B().sph('#fff', 0.2, 0, 0.18, 0, 0.95, 1.08, 0.98, 12).cyl('#eee', 0.07, 0.08, 0.12, 0, -0.03, 0).sph('#f3e3dc', 0.042, 0, 0.16, -0.2, 1, 1.1, 1.2, 6).sph('#111', 0.028, -0.075, 0.215, -0.176, 1, 1.5, 0.6, 6).sph('#111', 0.028, 0.075, 0.215, -0.176, 1, 1.5, 0.6, 6).sph('#eee', 0.045, -0.195, 0.18, 0, 0.5, 1.2, 1, 5).sph('#eee', 0.045, 0.195, 0.18, 0, 0.5, 1.2, 1, 5).build(),
      mouth: B().sph('#5b1717', 0.055, 0, 0.075, -0.176, 1, 1, 0.5, 7).build(),
      hair0: B().sph('#fff', 0.213, 0, 0.225, 0.028, 0.98, 1, 0.98, 10).build(),
      hair1: B().sph('#fff', 0.218, 0, 0.21, 0.035, 1.02, 1.08, 1, 10).box('#fff', 0.34, 0.36, 0.13, 0, 0.03, 0.12).build(),
      hair2: B().cyl('#fff', 0.2, 0.215, 0.09, 0, 0.35, 0, 0, 0, 0, 12).cyl('#fff', 0.14, 0.2, 0.05, 0, 0.41, 0, 0, 0, 0, 12).box('#ddd', 0.24, 0.02, 0.14, 0, 0.32, -0.23, -0.12).box('#5a4030', 0.13, 0.03, 0.03, 0, 0.115, -0.195).build(),
      pack: B().box('#fff', 0.3, 0.36, 0.16, 0, 0.32, 0.23).box('#222', 0.2, 0.12, 0.05, 0, 0.25, 0.32).box('#fff', 0.05, 0.36, 0.3, -0.12, 0.38, 0.06).box('#fff', 0.05, 0.36, 0.3, 0.12, 0.38, 0.06).build(),
      brow: B().box('#3a1c10', 0.1, 0.024, 0.03, -0.075, 0.285, -0.18, 0, 0, -0.45).box('#3a1c10', 0.1, 0.024, 0.03, 0.075, 0.285, -0.18, 0, 0, 0.45).build(),
      tear: B().sph('#6fc4f5', 0.026, -0.085, 0.13, -0.19, 1, 1.9, 0.6, 7).sph('#6fc4f5', 0.026, 0.085, 0.13, -0.19, 1, 1.9, 0.6, 7).sph('#a8defc', 0.018, -0.1, 0.03, -0.185, 1, 1.7, 0.6, 6).sph('#a8defc', 0.018, 0.1, 0.03, -0.185, 1, 1.7, 0.6, 6).build(),
      scr: B().box('#d5162a', 0.014, 0.2, 0.012, -0.035, -0.46, -0.088, 0, 0, 0.3).box('#d5162a', 0.014, 0.23, 0.012, 0.004, -0.46, -0.092, 0, 0, 0.3).box('#d5162a', 0.014, 0.2, 0.012, 0.043, -0.46, -0.088, 0, 0, 0.3).build(),
    };
    this.m = {
      torso: inst(g.torso, n), legL: inst(g.leg, n), legR: inst(g.leg, n), slL: inst(g.sleeve, n), slR: inst(g.sleeve, n), haL: inst(g.hand, n), haR: inst(g.hand, n),
      head: inst(g.head, n), mouth: inst(g.mouth, n), hair0: inst(g.hair0, n), hair1: inst(g.hair1, n), hair2: inst(g.hair2, n), pack: inst(g.pack, n), brow: inst(g.brow, n), slip: inst(slipperGeo(), n), tear: inst(g.tear, 24), scr: inst(g.scr, 40),
    };
    for (const k in this.m) { this.m[k].layers.enable(1); scene.add(this.m[k]); }
    const r = rng(41), SKIN = ['#e8b48e', '#d79b72', '#f0c4a0', '#c68a5f', '#eebc98'], SH = ['#c0392b', '#2f6db0', '#3c9d63', '#e0a526', '#7f4a9e', '#e8e4da', '#37474f', '#d8708a', '#5fb1b7'], PA = ['#39424e', '#5b4a3a', '#2c3e67', '#6d6d6d', '#8a6f52'], HA = ['#2c1b12', '#4a2f1c', '#1b1b1f', '#8a5a2c', '#9a9a9a'];
    this.look = [];
    for (let i = 0; i < n; i++) {
      const K = this.kind[i], kid = K === 'k', L = { skin: r.pick(SKIN), sh: kid ? r.pick(['#1f6fd0', '#d8342b', '#f0a41c', '#25a05a']) : r.pick(SH), pa: kid ? '#4b5563' : r.pick(PA), hair: r.pick(kid ? HA.slice(0, 4) : HA), h: kid ? 0 : r.int(0, 2), s: kid ? 0.76 : r.range(0.94, 1.06), kid };
      if (!kid && L.h === 1 && r() < 0.4) L.hair = r.pick(['#c44569', '#3b6ea5', '#6a994e', '#e1b12c']);
      if (!kid && L.h === 2) L.hair = r.pick(['#4a4a4a', '#6b5b45', '#2f3640']);
      if (K === 'm') Object.assign(L, { mom: true, h: 1, s: 0.99, sh: r.pick(['#c2185b', '#8e24aa', '#d84315', '#00897b', '#b03a5b']), hair: r.pick(['#3a2114', '#5b2f17', '#c44569', '#1f1a1a', '#7a4a22']) });
      if (K === 'h') Object.assign(L, { h: i % 2, sh: r.pick(['#e8eef2', '#8fd0c4', '#f2c94c']), pa: '#37474f', hair: r.pick(HA) });
      this.look.push(L);
      const q = (v) => new THREE.Color(v), sh = q(L.sh), pa = q(L.pa), sk = q(L.skin), ha = q(L.hair);
      L.head = sk.clone(); L.col = { torso: sh, legL: pa, legR: pa, slL: sh, slR: sh, haL: sk, haR: sk, head: L.head, hair0: ha, hair1: ha, hair2: ha, pack: q(r.pick(['#e74c3c', '#8e44ad', '#16a085', '#f39c12'])) };
    }
    this.out = Array.from({ length: n }, () => ({}));
    this.red = new Float32Array(n);
  }

  put(m, L, mat) { const q = this.m[m], n = q.count++; q.setMatrixAt(n, mat); const c = L.col[m]; if (c) q.setColorAt(n, c); }
  set(m, L, x, y, z, rx, ry, rz) { J.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(1, 1, 1)); this.put(m, L, T.multiplyMatrices(R0, J)); }

  id(kind, i) { return this.off[KIND[kind] || kind] + i; }
  update(legs, t, cam, see) {
    for (const k in this.m) this.m[k].count = 0;
    for (let i = 0; i < this.n; i++) {
      const o = this.out[i], l = legs[i], L = this.look[i];
      if (l) legAt(l, t, o); else o.hid = true;
      const dx = o.x - cam.x, dz = o.z - cam.z, dd = dx * dx + dz * dz;
      if (o.hid || dd > this.far || (see && !see(o.x, o.y + 0.9, o.z, 1.5))) continue;
      const age = t - l.t, m = o.m, run = m === 1 || m === 2, ph = o.d * (run ? 2.6 : 3.9) / L.s, sw = o.mv ? Math.sin(ph) * (run ? 0.95 : 0.55) : 0;
      let bob = o.mv ? Math.abs(Math.cos(ph)) * (run ? 0.09 : 0.035) : Math.sin(t * 2 + i) * 0.006, lean = o.mv && run ? 0.2 : 0, aL = -sw, aR = sw, zL = 0.1, zR = -0.1, hx = 0, hz = 0, mouth = false, brow = false, yaw = o.yaw, slip = false, tear = false, kL = 0, kR = 0;
      if (m === 1) { aL = 2.9 + Math.sin(t * 17 + i) * 0.35; aR = 2.9 + Math.cos(t * 15 + i) * 0.35; zL = 0.35; zR = -0.35; hx = 0.3; mouth = true; }
      else if (m === 2) { brow = mouth = true; aR = 2.6 + Math.sin(t * 14) * 0.4; slip = L.mom || o.y > 1; }
      else if (m === 3) { aL = aR = 1.65 + Math.sin(t * 24) * 0.08; zL = -0.25; zR = 0.25; hx = -0.15; mouth = true; bob += Math.abs(Math.sin(t * 9)) * 0.03; }
      else if (m === 4) { hz = Math.sin(t * 5) * 0.25; brow = true; }
      else if (m === 5) { brow = mouth = slip = true; const k = clamp(age / 0.55, 0, 1); aR = age < 0.55 ? 1 + k * 2.3 : 3.3 - clamp((age - 0.55) / 0.12, 0, 1) * 2.4; aL = 1.2; lean = age < 0.55 ? -0.25 * k : 0.3; slip = age < 0.55; }
      else if (m === 6) { bob += Math.abs(Math.sin(t * 11)) * 0.08; aL = aR = 2.4; zL = -0.5; zR = 0.5; mouth = true; hx = 0.25; }
      else if (m === 7) { const k = clamp(age / 0.25, 0, 1); aL = aR = 1.2 + k * 2; lean = 0.15; mouth = true; }
      else if (m === 8) { const R = l.h; lean = 0.68; if (R) kR = -1.02; else kL = 1.02; aL = aR = 0.22; zL = R ? -0.52 : -0.18; zR = R ? 0.18 : 0.52; hx = 0.45; hz = Math.sin(t * 13) * 0.12; bob += Math.abs(Math.sin(t * 8)) * 0.08; mouth = brow = true; }
      else if (m === 9) { const R = l.h; lean = 0.5; if (R) kR = -0.85; else kL = 0.85; if (R) { aR = 0.2; zR = 0.1; aL = 2.35; zL = -0.55; } else { aL = 0.2; zL = -0.1; aR = 2.35; zR = 0.55; } hx = 0.5 + Math.sin(t * 9) * 0.06; hz = Math.sin(t * 4) * 0.13; bob += Math.abs(Math.sin(t * 7)) * 0.025; mouth = tear = true; }
      else if (m === 11) { aL = aR = 1.22 + sw * 0.05; zL = -0.38; zR = 0.38; lean = -0.07; hx = -0.18; }
      else if (m === 12) { const k = Math.sin(clamp(age / 0.75, 0, 1) * Math.PI); lean = 1.25 * k; aL = aR = 0.35 + (1 - k) * 0.8; zL = -0.15; zR = 0.15; hx = -0.2; }
      if (m === 8 || m === 9) this.mark[i] = { t, h: l.h };
      const s = L.s;
      R0.compose(P.set(o.x, o.y + bob * s, o.z), Q.setFromEuler(E.set(0, yaw, 0)), S.set(s, s, s));
      const hs = L.kid ? 1.22 : 1;
      this.set('legL', L, -0.1, 0.86, 0, sw + kL, 0, 0); this.set('legR', L, 0.1, 0.86, 0, -sw - kR, 0, 0);
      const mk = this.mark[i]; if (mk && t - mk.t < 25 && this.m.scr.count < 40) this.set('scr', L, mk.h ? 0.1 : -0.1, 0.86, 0, mk.h ? -sw - kR : sw + kL, 0, 0);
      this.set('torso', L, 0, 0.84, 0, -lean, 0, 0);
      const ay = 0.84 + 0.55 * Math.cos(lean), az = -0.55 * Math.sin(lean);
      this.set('slL', L, -0.235, ay, az, aL, 0, -zL); this.set('haL', L, -0.235, ay, az, aL, 0, -zL);
      this.set('slR', L, 0.235, ay, az, aR, 0, -zR); this.set('haR', L, 0.235, ay, az, aR, 0, -zR);
      J.compose(P.set(0, ay + 0.1, az), Q.setFromEuler(E.set(hx - lean * 0.4, 0, hz)), S.set(hs, hs, hs)); T.multiplyMatrices(R0, J);
      const want = (L.kid || L.mom) && (m === 2 || m === 5) ? (L.kid ? 1 : 0.6) : m === 9 ? 0.45 : 0;
      if (Math.abs(this.red[i] - want) > 0.01) { this.red[i] += (want - this.red[i]) * 0.12; L.head.copy(L.col.haL).lerp(RED, this.red[i] * 0.65); }
      this.put('head', L, T); this.put('hair' + L.h, L, T); if (mouth) this.put('mouth', L, T); if (brow) this.put('brow', L, T); if (tear && this.m.tear.count < 24) this.put('tear', L, T);
      if (L.kid) this.set('pack', L, 0, 0.84, 0, -lean, 0, 0);
      if (slip) { J.compose(P.set(0.235, ay, az), Q.setFromEuler(E.set(aR, 0, -zR)), S.set(1, 1, 1)); T.multiplyMatrices(R0, J); J.compose(P.set(0, -0.66, 0), Q.setFromEuler(E.set(0.6, 0, 0)), S.set(1, 1, 1)); T.multiply(J); this.put('slip', L, T); }
    }
    for (const k in this.m) { this.m[k].instanceMatrix.needsUpdate = true; if (this.m[k].instanceColor) this.m[k].instanceColor.needsUpdate = true; }
  }
}
const RED = new THREE.Color('#e02a1a');

export function slipperGeo() {
  return new Geo().sph('#2456b8', 0.1, 0, 0, -0.1, 0.62, 0.22, 1.1, 10).sph('#2456b8', 0.1, 0, 0, 0.08, 0.52, 0.22, 1, 10).box('#2456b8', 0.1, 0.042, 0.2, 0, 0, 0).tor('#f1c232', 0.055, 0.018, 0, 0.012, -0.09, 0, 0, 0, Math.PI, 8).build();
}

// ---------- arabalar (ileri = -Z) ----------
const GL = '#26323c', TI = '#1d1d1f', LI = '#fff3c0', BR = '#e02c22';
function carGeo(type) {
  const D = CAR_TYPES[type], l = D.l, w = D.w, body = new Geo(), det = new Geo();
  const wheels = (r, a) => { for (const z of [-a, a]) for (const x of [-1, 1]) det.cyl(TI, r, r, 0.24, x * (w / 2 - 0.1), r, z, 0, 0, Math.PI / 2, 12).cyl('#b9bec2', r * 0.55, r * 0.55, 0.26, x * (w / 2 - 0.1), r, z, 0, 0, Math.PI / 2, 8); };
  const lights = (y, f = l / 2) => { for (const x of [-1, 1]) det.box(LI, 0.34, 0.16, 0.05, x * (w / 2 - 0.3), y, -f - 0.005).box(BR, 0.3, 0.16, 0.05, x * (w / 2 - 0.26), y, l / 2 + 0.005); det.box('#e9e9e9', 0.5, 0.12, 0.04, 0, y - 0.24, -f - 0.02).box('#e9e9e9', 0.5, 0.12, 0.04, 0, y - 0.24, l / 2 + 0.02); };
  const cabin = (pts, cw) => { const a = pts.map(([z, y]) => [z, y]); body.shape('#fff', a, cw, cw / 2, 0, 0, 0, -Math.PI / 2); };
  if (type < 3) {
    const hb = type === 1;
    cabin([[l / 2, 0.32], [l / 2, 0.82], [l / 2 - 0.1, 0.92], [-l / 2 + 0.2, 0.86], [-l / 2, 0.7], [-l / 2, 0.32]].map(([z, y]) => [z, y]), w);
    const c0 = hb ? l / 2 - 0.12 : l / 2 - 0.75, c1 = hb ? l / 2 - 0.4 : l / 2 - 1.25;
    cabin([[c0, 0.88], [c1, D.h], [-0.35, D.h], [-1.05, 0.86]], w - 0.3);
    const gz = (c1 - 0.35) / 2, gl = c1 + 0.35;
    for (const x of [-1, 1]) det.box(GL, 0.02, 0.34, gl - 0.12, x * (w / 2 - 0.145), 1.15, gz).box('#fff', 0.03, 0.36, 0.07, x * (w / 2 - 0.145), 1.15, gz);
    det.box(GL, w - 0.5, 0.52, 0.03, 0, 1.15, -0.72, 0.87).box(GL, w - 0.5, 0.48, 0.03, 0, 1.16, (c0 + c1) / 2 + 0.03, -0.72);
    if (type === 2) det.box('#222', 0.62, 0.05, 0.26, 0, D.h + 0.02, 0.2).box('#ffd84a', 0.55, 0.2, 0.2, 0, D.h + 0.13, 0.2);
    wheels(0.33, l / 2 - 0.8); lights(0.66);
    body.box('#fff', 0.12, 0.12, 0.18, -w / 2 - 0.03, 0.98, -0.85).box('#fff', 0.12, 0.12, 0.18, w / 2 + 0.03, 0.98, -0.85);
  } else if (type === 3) {
    cabin([[l / 2, 0.35], [l / 2, D.h - 0.1], [l / 2 - 0.12, D.h], [-l / 2 + 0.75, D.h], [-l / 2 + 0.3, 1.35], [-l / 2, 1.15], [-l / 2, 0.35]], w);
    for (const x of [-1, 1]) { det.box(GL, 0.03, 0.62, l - 1.5, x * w / 2, 1.72, 0.3); for (let i = 0; i < 4; i++) det.box('#fff', 0.04, 0.64, 0.08, x * w / 2, 1.72, -1.2 + i * 1); }
    det.box(GL, w - 0.3, 1.0, 0.03, 0, 1.86, -l / 2 + 0.5, 0.42).box(GL, w - 0.4, 0.6, 0.03, 0, 1.75, l / 2 + 0.005).box('#c22b25', w + 0.01, 0.14, l - 0.4, 0, 1.1, 0.15).box('#f5f1e0', 1.2, 0.24, 0.06, 0, D.h - 0.2, -l / 2 + 0.72);
    wheels(0.38, l / 2 - 1); lights(0.8);
  } else {
    cabin([[0.2, 0.4], [0.2, D.h], [-0.95, D.h], [-1.4, 1.15], [-l / 2, 1.0], [-l / 2, 0.4]], w);
    body.box('#fff', w, 0.12, l / 2 - 0.2, 0, 0.72, l / 4 + 0.1).box('#fff', 0.08, 0.5, l / 2 - 0.2, -w / 2 + 0.04, 1, l / 4 + 0.1).box('#fff', 0.08, 0.5, l / 2 - 0.2, w / 2 - 0.04, 1, l / 4 + 0.1).box('#fff', w, 0.5, 0.08, 0, 1, l / 2 - 0.04);
    det.box(GL, w - 0.3, 0.74, 0.03, 0, 1.5, -1.2, 0.55).box(GL, 0.02, 0.42, 0.8, -w / 2 - 0.005, 1.5, -0.35).box(GL, 0.02, 0.42, 0.8, w / 2 + 0.005, 1.5, -0.35).box('#333', w - 0.2, 0.3, l - 0.4, 0, 0.5, 0);
    for (let i = 0; i < 14; i++) det.sph(i % 3 ? '#3e8e41' : '#2f6e35', 0.27, -0.6 + (i % 3) * 0.6, 1.02 + (i > 8 ? 0.36 : 0), 0.55 + (i % 9 - i % 3) / 3 * 0.68 + (i > 8 ? 0.2 : 0), 1, 1, 1.2, 7);
    wheels(0.36, l / 2 - 0.85); lights(0.8);
  }
  return [body.build(), det.build()];
}

export class Traffic {
  constructor(scene, city) {
    this.city = city; this.pos = city.cars.map(() => ({ x: 0, z: 0, hx: 0, hz: 1 }));
    this.kinds = CAR_TYPES.map((_, t) => {
      const list = city.cars.filter((c) => c.type === t); if (!list.length) return null;
      const [b, d] = carGeo(t), mb = inst(b, list.length), md = inst(d, list.length);
      scene.add(mb, md);
      return { list, mb, md, col: list.map((c) => new THREE.Color(c.color)) };
    });
    this.honk = new Map();
  }
  update(t, boosts, see) {
    for (const k of this.kinds) {
      if (!k) continue;
      let n = 0;
      k.list.forEach((c, i) => {
        const o = carAt(this.city, c, t, boosts.get(c.i), this.pos[c.i]); if (see && !see(o.x, 1, o.z, 3.2)) return;
        const h = this.honk.get(c.i);
        const j = h && t - h < 0.8 ? Math.sin((t - h) * 40) * 0.05 * (0.8 - (t - h)) : 0;
        M.compose(P.set(o.x, Math.abs(j), o.z), Q.setFromEuler(E.set(j * 0.6, Math.atan2(-o.hx, -o.hz), j)), S.set(1, 1, 1));
        k.mb.setColorAt(n, k.col[i]); k.mb.setMatrixAt(n, M); k.md.setMatrixAt(n++, M);
      });
      k.mb.count = k.md.count = n; k.mb.instanceColor.needsUpdate = true;
      k.mb.instanceMatrix.needsUpdate = k.md.instanceMatrix.needsUpdate = true;
    }
  }
}

// hareketliler için ucuz gölge lekeleri
export class Blobs {
  constructor(scene, n = 160) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 4, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(0.6, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    this.m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), n);
    this.m.frustumCulled = false; this.m.renderOrder = 1; this.k = 0; this.n = n; scene.add(this.m);
  }
  begin() { this.k = 0; }
  put(x, y, z, w, l, yaw = 0) { if (this.k >= this.n) return; M.compose(P.set(x, y + 0.03, z), Q.setFromEuler(E.set(0, yaw, 0)), S.set(w, 1, l)); this.m.setMatrixAt(this.k++, M); }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; }
}
