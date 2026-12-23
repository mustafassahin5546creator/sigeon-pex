// Efektler: kaka damlaları, lekeler, tüyler, parçacıklar, terlikler, konuşma balonları, mermi izi, iniş halkası
import * as THREE from 'three';
import { Geo, vmat, tex } from './geo.js';
import { slipperGeo } from './crowd.js';
import { splatTexture } from './pigeon.js';
import { POOP_G, SLIP_G } from '../../shared/util.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), UP = new THREE.Vector3(0, 0, 1), N = new THREE.Vector3();
const imesh = (g, m, n) => { const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; q.count = 0; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return q; };

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.poops = new Map(); this.slips = new Map(); this.parts = []; this.splats = []; this.att = []; this.bubbles = []; this.tracers = []; this.cuts = [];
    this.pm = imesh(new Geo().sph('#fdfdf5', 0.09, 0, 0, 0, 1, 1.35, 1, 8).sph('#6d6b50', 0.045, 0.04, -0.06, 0.05, 1, 1, 1, 6).build(), vmat, 60);
    this.sm = imesh(slipperGeo(), vmat, 30);
    const pg = new THREE.PlaneGeometry(1, 1);
    this.spm = imesh(pg, new THREE.MeshLambertMaterial({ map: splatTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }), 260);
    this.spm.renderOrder = 2;
    this.fe = imesh(new Geo().sph('#fff', 0.07, 0, 0, 0, 0.35, 0.06, 1, 6).build(), vmat, 220); this.fe.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(220 * 3), 3);
    this.bl = imesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshLambertMaterial(), 260); this.bl.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(260 * 3), 3);
    scene.add(this.pm, this.sm, this.spm, this.fe, this.bl);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.4, 28), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.85, depthTest: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    this.ring.renderOrder = 3; this.ring.visible = false; scene.add(this.ring);
    this.lineG = new THREE.BufferGeometry(); this.lineP = new Float32Array(24 * 6); this.lineG.setAttribute('position', new THREE.BufferAttribute(this.lineP, 3));
    this.lines = new THREE.LineSegments(this.lineG, new THREE.LineBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.9 })); this.lines.frustumCulled = false; scene.add(this.lines);
  }
  clear() { this.poops.clear(); this.slips.clear(); this.parts.length = 0; this.splats.length = 0; this.att.length = 0; this.tracers.length = 0; for (const b of this.bubbles) this.scene.remove(b.s); this.bubbles.length = 0; for (const c of this.cuts) this.scene.remove(c.s); this.cuts.length = 0; }

  poop(key, p, v, t) { this.poops.set(key, { p, v, t }); }
  slip(id, p, v, t, end) { this.slips.set(id, { p, v, t, end }); }
  splat(x, y, z, n, s = 0.7) { this.splats.push({ x, y, z, n, s: s * (0.8 + Math.random() * 0.5), r: Math.random() * 6.3 }); if (this.splats.length > 170) this.splats.shift(); }
  // hareketli hedefe yapışan leke: kind car|ped|kid
  attach(kind, i, l, t, s) { this.att.push({ kind, i, l, t, s, r: Math.random() * 6.3 }); if (this.att.length > 80) this.att.shift(); }

  feathers(x, y, z, n, colors, pw = 3) { for (let i = 0; i < n; i++) this.parts.push({ f: true, x, y, z, vx: (Math.random() - 0.5) * pw * 2, vy: Math.random() * pw, vz: (Math.random() - 0.5) * pw * 2, t: 0, l: 2 + Math.random() * 1.6, s: 0.8 + Math.random(), c: colors[i % colors.length], a: Math.random() * 6, w: 2 + Math.random() * 4 }); }
  burst(x, y, z, n, color, pw = 2.6, size = 1, life = 0.7, g = 9) { for (let i = 0; i < n; i++) this.parts.push({ f: false, x, y, z, vx: (Math.random() - 0.5) * pw * 2, vy: Math.random() * pw, vz: (Math.random() - 0.5) * pw * 2, t: 0, l: life * (0.6 + Math.random() * 0.7), s: size * (0.5 + Math.random()), c: color, g }); }
  // havada üç pençe izi
  slash(p, big = 1) {
    this.slT = this.slT || tex(256, 256, (g) => { g.lineCap = 'round'; for (const [w, c] of [[30, 'rgba(120,8,22,.95)'], [15, '#fff3e8']]) for (let i = 0; i < 3; i++) { g.strokeStyle = c; g.lineWidth = w - i * 1.5; g.beginPath(); g.moveTo(70 + i * 62, 34 + i * 6); g.quadraticCurveTo(92 + i * 50, 130, 34 + i * 58, 222 - i * 8); g.stroke(); } }, false);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.slT, transparent: true, depthTest: false })); s.position.set(p[0], p[1], p[2]); s.renderOrder = 18; s.material.rotation = Math.random() * 0.8 - 0.4; this.scene.add(s); this.cuts.push({ s, t: 0, k: big });
  }
  tracer(a, b) { this.tracers.push({ a, b, t: 0 }); if (this.tracers.length > 20) this.tracers.shift(); }

  bubble(text, follow, dur = 2.2, color = '#1b1b1f', bg = '#fffdf6') {
    if (this.bubbles.length > 9) this.scene.remove(this.bubbles.shift().s);
    const t = tex(512, 128, (g) => {
      let f = 62; g.font = `800 ${f}px "Barlow Condensed", Impact, sans-serif`; while (g.measureText(text).width > 440) { f -= 3; g.font = `800 ${f}px "Barlow Condensed", Impact, sans-serif`; }
      const w = g.measureText(text).width + 52, x = 256 - w / 2;
      g.fillStyle = bg; g.beginPath(); g.roundRect(x, 8, w, 88, 26); g.fill(); g.beginPath(); g.moveTo(236, 94); g.lineTo(276, 94); g.lineTo(250, 124); g.fill();
      g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 55);
    }, false);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.renderOrder = 20; this.scene.add(s);
    this.bubbles.push({ s, follow, t: 0, dur, tx: t });
  }

  // ctx: {time, car(i), man(kind,i), cam}
  update(dt, ctx) {
    const t = ctx.time; let k = 0;
    for (const [id, q] of this.poops) {
      const a = t - q.t; if (a > 8) { this.poops.delete(id); continue; }
      const b = Math.max(a, 0), y = q.p[1] + q.v[1] * b - 0.5 * POOP_G * b * b; if (y < -1) { this.poops.delete(id); continue; }
      if (k < 60) this.pm.setMatrixAt(k++, M.compose(P.set(q.p[0] + q.v[0] * b, y, q.p[2] + q.v[2] * b), Q.identity(), S.setScalar(Math.min(1, 0.4 + b * 4))));
    }
    this.pm.count = k; this.pm.instanceMatrix.needsUpdate = true; k = 0;
    for (const [id, q] of this.slips) {
      const a = t - q.t; if (t > q.end) { const e = q.end - q.t; if (t < q.end + 0.5) this.burst(q.p[0] + q.v[0] * e, q.p[1] + q.v[1] * e - 0.5 * SLIP_G * e * e, q.p[2] + q.v[2] * e, 6, '#2456b8', 2); this.slips.delete(id); continue; }
      const b = Math.max(a, 0);
      if (k < 30) this.sm.setMatrixAt(k++, M.compose(P.set(q.p[0] + q.v[0] * b, q.p[1] + q.v[1] * b - 0.5 * SLIP_G * b * b, q.p[2] + q.v[2] * b), Q.setFromEuler(E.set(b * 17, b * 5, 0)), S.setScalar(1.7)));
    }
    this.sm.count = k; this.sm.instanceMatrix.needsUpdate = true; k = 0;
    for (const s of this.splats) {
      N.set(s.n[0], s.n[1], s.n[2]); Q.setFromUnitVectors(UP, N); Q2.setFromAxisAngle(UP, s.r); Q.multiply(Q2);
      this.spm.setMatrixAt(k++, M.compose(P.set(s.x + s.n[0] * 0.03, s.y + s.n[1] * 0.03, s.z + s.n[2] * 0.03), Q, S.setScalar(s.s)));
    }
    this.att = this.att.filter((a) => t - a.t < 25);
    for (const a of this.att) {
      let x, y, z, yaw;
      if (a.kind === 'car') { const o = ctx.car(a.i); if (!o) continue; x = o.x + o.hx * a.l[0] - o.hz * a.l[2]; z = o.z + o.hz * a.l[0] + o.hx * a.l[2]; y = a.l[1] + 0.05; yaw = Math.atan2(-o.hx, -o.hz); } else { const o = ctx.man(a.kind, a.i); if (!o || o.hid) continue; x = o.x; y = o.y + (a.kind === 'kid' ? 1.52 : 1.87); z = o.z; yaw = o.yaw; }
      Q.setFromEuler(E.set(-Math.PI / 2, 0, a.r + yaw, 'YXZ')); this.spm.setMatrixAt(k++, M.compose(P.set(x, y, z), Q, S.setScalar(a.s)));
    }
    this.spm.count = Math.min(k, 260); this.spm.instanceMatrix.needsUpdate = true;
    // parçacıklar
    let f = 0, b = 0; const keep = [];
    for (const p of this.parts) {
      p.t += dt; if (p.t > p.l) continue; keep.push(p);
      if (p.f) { const d = Math.exp(-2.4 * dt); p.vx = p.vx * d + 0.9 * dt; p.vz *= d; p.vy = p.vy * d - 1.7 * dt; p.x += (p.vx + Math.sin(p.t * p.w + p.a) * 0.6) * dt; p.z += p.vz * dt; p.y += p.vy * dt; if (f < 220) { this.fe.setColorAt(f, C.set(p.c)); this.fe.setMatrixAt(f++, M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E.set(Math.sin(p.t * p.w) * 0.8, p.a + p.t, Math.cos(p.t * p.w) * 0.8)), S.setScalar(p.s * Math.min(1, (p.l - p.t) * 3)))); } }
      else { p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (b < 260) { this.bl.setColorAt(b, C.set(p.c)); this.bl.setMatrixAt(b++, M.compose(P.set(p.x, p.y, p.z), Q.identity(), S.setScalar(p.s * (1 - p.t / p.l)))); } }
    }
    this.parts = keep; this.fe.count = f; this.bl.count = b;
    this.fe.instanceMatrix.needsUpdate = this.bl.instanceMatrix.needsUpdate = this.fe.instanceColor.needsUpdate = this.bl.instanceColor.needsUpdate = true;
    // mermi izleri
    this.lineP.fill(0); this.tracers = this.tracers.filter((q) => (q.t += dt) < 0.09);
    this.tracers.forEach((q, i) => { const e = q.t / 0.09; for (let j = 0; j < 3; j++) { this.lineP[i * 6 + j] = q.a[j] + (q.b[j] - q.a[j]) * e * 0.6; this.lineP[i * 6 + 3 + j] = q.a[j] + (q.b[j] - q.a[j]) * Math.min(1, e * 0.6 + 0.4); } });
    this.lineG.attributes.position.needsUpdate = true; this.lines.visible = this.tracers.length > 0;
    this.cuts = this.cuts.filter((q) => { q.t += dt; const k = q.t / 0.34; if (k >= 1) { this.scene.remove(q.s); q.s.material.dispose(); return false; } const s = q.k * (0.55 + Math.min(1, k * 3.4) * 0.4); q.s.scale.set(s, s, 1); q.s.material.opacity = k < 0.45 ? 1 : (1 - k) / 0.55; return true; });
    // balonlar
    this.bubbles = this.bubbles.filter((q) => {
      q.t += dt; const o = q.follow();
      if (q.t > q.dur || !o) { this.scene.remove(q.s); q.tx.dispose(); q.s.material.dispose(); return false; }
      const d = Math.hypot(o[0] - ctx.cam.x, o[1] - ctx.cam.y, o[2] - ctx.cam.z), s = Math.max(2, d * 0.19) * Math.min(1, q.t * 9);
      q.s.position.set(o[0], o[1] + s * 0.18, o[2]); q.s.scale.set(s, s / 4, 1); q.s.material.opacity = d > 95 ? 0 : Math.min(1, (q.dur - q.t) * 3); return true;
    });
  }
}

export function nameTag(name) {
  const t = tex(512, 96, (g) => { g.font = '700 58px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.strokeStyle = 'rgba(16,28,52,.85)'; g.lineJoin = 'round'; g.strokeText(name, 256, 50); g.fillStyle = '#fff'; g.fillText(name, 256, 50); }, false);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.renderOrder = 15; return s;
}
