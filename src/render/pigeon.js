// Güvercin modeli: gövde, boyun, kafa, iki parçalı kanatlar, kuyruk, ayaklar, tabanca ve kozmetikler (ileri = -Z)
import * as THREE from 'three';
import { Geo, vmat, vmat2, tex } from './geo.js';
import { COLORS } from '../cosmetics.js';
import { clamp, lerp, F_FLY, F_GUN, F_AIM, F_FAST, F_WALK, F_BRAKE } from '../../shared/util.js';

const cache = new Map();
const mixc = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1)).getHexString();

function wingShape(outer) {
  // x: omuzdan dışa, y: öne doğru
  return outer
    ? [[0, 0.1], [0.16, 0.085], [0.32, 0.02], [0.45, -0.09], [0.47, -0.13], [0.4, -0.115], [0.41, -0.165], [0.33, -0.145], [0.335, -0.2], [0.25, -0.17], [0.245, -0.225], [0.165, -0.19], [0.15, -0.24], [0.08, -0.2], [0, -0.23]]
    : [[0, 0.09], [0.12, 0.125], [0.3, 0.1], [0.3, -0.23], [0.24, -0.2], [0.2, -0.24], [0.14, -0.205], [0.09, -0.235], [0.03, -0.2], [0, -0.19]];
}

function bodyGeos(ci) {
  if (cache.has(ci)) return cache.get(ci);
  const c = COLORS[ci] || COLORS[0], g = {};
  const iq = (h, x) => mixc(c.n2, c.n1, (h - 0.24) / 0.14 + Math.abs(x) * 2.2), irid = (x, y) => iq(0.4 + y, x);
  g.body = new Geo()
    .sph((x, y) => mixc(c.b2, c.b, (y + 0.17) / 0.24), 0.17, 0, 0.2, 0.03, 0.86, 0.84, 1.42, 16, 0.12)
    .sph((x, y, z) => mixc(iq(0.235 + y, x), c.b, (z + 0.05) / 0.16), 0.145, 0, 0.235, -0.13, 0.9, 0.95, 0.95, 14)
    .sph((x, y) => iq(0.3 + y, x), 0.122, 0, 0.3, -0.165, 0.9, 1, 0.95, 14).sph((x, y) => iq(0.36 + y, x), 0.102, 0, 0.36, -0.192, 0.92, 1.05, 0.98, 14).sph((x, y) => mixc(iq(0.415 + y, x), c.b, (y - 0.01) / 0.07), 0.088, 0, 0.415, -0.212, 0.94, 1.1, 1, 14)
    .build();
  g.tail = new Geo();
  for (let i = -3; i <= 3; i++) g.tail.box((x, y, z) => (z > 0.05 ? c.bar : c.b), 0.055, 0.012, 0.26, i * 0.03, 0.002 * -Math.abs(i), 0.13, 0, i * 0.1).box(c.bar, 0.06, 0.013, 0.05, i * 0.042, 0.002 * -Math.abs(i), 0.235, 0, i * 0.1);
  g.tail = g.tail.build();
  g.head = new Geo()
    .sph((x, y, z) => mixc(c.b, irid(x, y), (-y - 0.01) / 0.07 * 0.6), 0.088, 0, 0, 0, 0.92, 0.98, 1.08, 14)
    .cone('#3f3a3a', 0.026, 0.085, 0, -0.018, -0.128, -Math.PI / 2 - 0.18, 0, 0, 7).sph('#f4f1ea', 0.022, -0.01, 0.008, -0.092, 1, 0.8, 1.1, 7).sph('#f4f1ea', 0.022, 0.01, 0.008, -0.092, 1, 0.8, 1.1, 7);
  for (const s of [-1, 1]) g.head.sph('#fffaf0', 0.03, s * 0.066, 0.022, -0.038, 0.45, 1, 1, 10).sph('#ef7f1a', 0.0235, s * 0.0725, 0.022, -0.041, 0.45, 1, 1, 10).sph('#0d0d0d', 0.0135, s * 0.0795, 0.022, -0.044, 0.42, 1, 1, 8);
  g.head = g.head.build();
  const w = (sgn, outer) => {
    const G = new Geo(), pts = wingShape(outer).map(([x, y]) => [x * sgn, y]);
    if (sgn < 0) pts.reverse();
    G.shape((x, y) => (outer ? (y < -0.03 + (Math.abs(x) * -0.18) ? c.bar : c.b) : (y < -0.045 && y > -0.1) || y < -0.15 ? c.bar : c.b2), pts, 0.016, 0, 0, 0, -Math.PI / 2);
    if (!outer) G.box(c.bar, 0.27, 0.02, 0.035, sgn * 0.155, 0.009, 0.075).box(c.bar, 0.25, 0.02, 0.035, sgn * 0.15, 0.009, 0.14);
    return G.build();
  };
  g.wIL = w(-1, false); g.wIR = w(1, false); g.wOL = w(-1, true); g.wOR = w(1, true);
  const fold = (s) => new Geo().sph((x, y, z) => ((z > 0.03 && z < 0.055) || (z > 0.075 && z < 0.1) ? c.bar : z > 0.115 ? c.bar : c.b2), 0.13, 0, 0, 0, 0.3, 0.72, 1.55, 14).cone(c.bar, 0.045, 0.2, s * -0.02, 0.0, 0.24, Math.PI / 2, 0, 0, 6).build();
  g.fL = fold(-1); g.fR = fold(1);
  cache.set(ci, g);
  return g;
}

let legG, gunG;
const legGeo = () => legG || (legG = new Geo().cyl('#e0604e', 0.012, 0.012, 0.13, 0, -0.065, 0, 0, 0, 0, 5).box('#e0604e', 0.012, 0.012, 0.09, 0, -0.128, -0.04).box('#e0604e', 0.012, 0.012, 0.075, 0.018, -0.128, -0.03, 0, -0.55).box('#e0604e', 0.012, 0.012, 0.075, -0.018, -0.128, -0.03, 0, 0.55).box('#e0604e', 0.012, 0.012, 0.045, 0, -0.128, 0.025).build());
export const gunGeo = () => gunG || (gunG = new Geo().box('#2b2e33', 0.035, 0.055, 0.26, 0, 0.03, -0.09).box('#4a4f57', 0.037, 0.03, 0.25, 0, 0.055, -0.09).box('#6b4a30', 0.034, 0.12, 0.055, 0, -0.04, 0.015, -0.25).box('#1d1f22', 0.012, 0.035, 0.05, 0, -0.012, -0.045).box('#111', 0.01, 0.016, 0.012, 0, 0.077, -0.2).build());

// ---------- kozmetikler ----------
const hats = [
  null,
  () => new Geo().cyl('#6d5a44', 0.075, 0.1, 0.04, 0, 0.075, 0.005, 0, 0, 0, 14).cyl('#7d6850', 0.03, 0.08, 0.02, 0, 0.1, 0.005, 0, 0, 0, 14).box('#5a4937', 0.11, 0.01, 0.07, 0, 0.058, -0.105, -0.15),
  () => new Geo().cyl('#8a5a2c', 0.17, 0.17, 0.012, 0, 0.065, 0, 0, 0, 0, 18).cyl('#9a6835', 0.062, 0.085, 0.1, 0, 0.115, 0, 0, 0, 0, 14).cyl('#3b2412', 0.087, 0.088, 0.02, 0, 0.08, 0, 0, 0, 0, 14),
  () => new Geo().cyl('#1c1c22', 0.135, 0.135, 0.012, 0, 0.066, 0, 0, 0, 0, 18).cyl('#24242c', 0.09, 0.082, 0.17, 0, 0.15, 0, 0, 0, 0, 16).cyl('#b3261e', 0.085, 0.084, 0.03, 0, 0.09, 0, 0, 0, 0, 16),
  () => new Geo().cone((x, y) => (Math.sin(y * 90) > 0 ? '#f2436b' : '#ffd23f'), 0.075, 0.2, 0, 0.165, 0, 0, 0, 0, 14).sph('#4fc3f7', 0.026, 0, 0.27, 0, 1, 1, 1, 7),
  () => { const g = new Geo().cyl('#f7f5ef', 0.075, 0.075, 0.09, 0, 0.11, 0, 0, 0, 0, 14); for (let i = 0; i < 6; i++) g.sph('#fff', 0.055, Math.cos(i * 1.05) * 0.055, 0.18, Math.sin(i * 1.05) * 0.055, 1, 1, 1, 8); return g.sph('#fff', 0.065, 0, 0.205, 0, 1, 1, 1, 8); },
  () => new Geo().sph('#f6b61c', 0.1, 0, 0.055, 0, 1, 0.85, 1.08, 14).cyl('#f6b61c', 0.125, 0.13, 0.012, 0, 0.055, -0.012, 0, 0, 0, 16).box('#e09f10', 0.025, 0.02, 0.2, 0, 0.138, 0),
  () => new Geo().cyl('#1d2333', 0.07, 0.085, 0.05, 0, 0.075, 0, 0, 0, 0, 12).box('#1d2333', 0.24, 0.012, 0.24, 0, 0.108, 0, 0, 0.78).cyl('#f0c040', 0.004, 0.004, 0.09, 0.13, 0.065, 0, 0, 0, 0, 4).sph('#f0c040', 0.016, 0.13, 0.015, 0, 1, 1.6, 1, 6),
  () => new Geo().sph('#c0392b', 0.1, 0, 0.045, 0.006, 1, 0.95, 1.05, 14).tor('#ecf0f1', 0.088, 0.02, 0, 0.055, 0, Math.PI / 2).sph('#ecf0f1', 0.034, 0, 0.15, 0, 1, 1, 1, 8),
  () => new Geo().sph('#8f959c', 0.098, 0, 0.045, 0, 1, 0.95, 1.05, 14).tor('#c9a227', 0.093, 0.012, 0, 0.055, 0, Math.PI / 2).cone('#f3ead6', 0.026, 0.13, -0.125, 0.11, 0, 0, 0, 0.75, 8).cone('#f3ead6', 0.026, 0.13, 0.125, 0.11, 0, 0, 0, -0.75, 8),
  () => { const g = new Geo().cyl('#f2c230', 0.08, 0.075, 0.05, 0, 0.085, 0, 0, 0, 0, 14); for (let i = 0; i < 6; i++) { const a = i * 1.047; g.cone('#f2c230', 0.024, 0.075, Math.sin(a) * 0.07, 0.14, Math.cos(a) * 0.07, 0, 0, 0, 5).sph(i % 2 ? '#e0304e' : '#2f7fe0', 0.013, Math.sin(a) * 0.079, 0.088, Math.cos(a) * 0.079, 1, 1, 1, 6); } return g; },
];
const eye = (fn) => { const g = new Geo(); for (const s of [-1, 1]) fn(g, s); return g; };
const glasses = [
  null,
  () => eye((g, s) => g.sph('#121418', 0.043, s * 0.079, 0.024, -0.042, 0.35, 0.85, 1.05, 10).box('#121418', 0.008, 0.01, 0.1, s * 0.084, 0.036, 0.012)).box('#121418', 0.13, 0.012, 0.012, 0, 0.042, -0.088),
  () => eye((g, s) => g.tor('#3a2a1c', 0.036, 0.006, s * 0.088, 0.024, -0.042, 0, Math.PI / 2 - s * 0.25).box('#3a2a1c', 0.006, 0.008, 0.09, s * 0.084, 0.034, 0.02)).box('#3a2a1c', 0.13, 0.008, 0.008, 0, 0.032, -0.09),
  () => eye((g, s) => g.box(s < 0 ? '#e0242f' : '#1c6fe0', 0.012, 0.055, 0.075, s * 0.086, 0.022, -0.042, 0, s * -0.2).box('#fff', 0.01, 0.066, 0.086, s * 0.083, 0.022, -0.042, 0, s * -0.2)).box('#fff', 0.15, 0.016, 0.01, 0, 0.04, -0.088),
  () => eye((g, s) => g.sph('#ff3d6e', 0.026, s * 0.086, 0.036, -0.058, 0.4, 1, 1, 8).sph('#ff3d6e', 0.026, s * 0.086, 0.036, -0.026, 0.4, 1, 1, 8).cone('#ff3d6e', 0.04, 0.05, s * 0.085, 0.004, -0.042, Math.PI, 0, 0, 4)).box('#ff3d6e', 0.13, 0.01, 0.01, 0, 0.04, -0.088),
  () => eye((g, s) => { for (const [a, b, c] of [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0], [0.5, -1, 0], [1.5, -1, 1], [2.5, -1, 0], [1, -2, 0], [2, -2, 0]]) g.box(c ? '#fff' : '#0b0b0b', 0.014, 0.019, 0.022, s * 0.09, 0.046 + b * 0.018, -0.082 + a * 0.021); g.box('#0b0b0b', 0.012, 0.014, 0.1, s * 0.088, 0.048, 0.03); }).box('#0b0b0b', 0.16, 0.014, 0.014, 0, 0.048, -0.094),
];
const necks = [
  null,
  () => new Geo().tor('#1f3f7a', 0.092, 0.012, 0, 0.31, -0.175, Math.PI / 2 - 0.35).box('#c22b3a', 0.04, 0.035, 0.03, 0, 0.29, -0.282).shape('#c22b3a', [[-0.016, 0], [0.016, 0], [0.034, -0.15], [0, -0.19], [-0.034, -0.15]], 0.012, 0, 0.275, -0.298, 0.1),
  () => new Geo().tor('#222', 0.088, 0.008, 0, 0.32, -0.18, Math.PI / 2 - 0.35).cone('#d62839', 0.045, 0.075, -0.036, 0.3, -0.287, 0, 0, -Math.PI / 2, 4).cone('#d62839', 0.045, 0.075, 0.036, 0.3, -0.287, 0, 0, Math.PI / 2, 4).sph('#a01a28', 0.017, 0, 0.3, -0.29, 1, 1, 1, 6),
  () => new Geo().tor((x) => (Math.sin(x * 120) > 0 ? '#f0b429' : '#a3222f'), 0.092, 0.032, 0, 0.32, -0.18, Math.PI / 2 - 0.35, 0, 0, 6.29, 24).box('#a3222f', 0.055, 0.2, 0.022, 0.055, 0.22, -0.275, 0.14).box('#f0b429', 0.057, 0.03, 0.024, 0.055, 0.17, -0.268, 0.14),
  () => new Geo().tor('#e8e2cf', 0.093, 0.007, 0, 0.31, -0.178, Math.PI / 2 - 0.35).cyl('#1546b0', 0.046, 0.046, 0.014, 0, 0.245, -0.285, Math.PI / 2 - 0.1, 0, 0, 16).cyl('#fff', 0.03, 0.03, 0.018, 0, 0.245, -0.286, Math.PI / 2 - 0.1, 0, 0, 14).cyl('#4fb4ea', 0.02, 0.02, 0.022, 0, 0.245, -0.287, Math.PI / 2 - 0.1, 0, 0, 12).cyl('#0b0f1c', 0.01, 0.01, 0.026, 0, 0.245, -0.288, Math.PI / 2 - 0.1, 0, 0, 10),
  () => new Geo().tor('#f2c230', 0.1, 0.015, 0, 0.295, -0.185, Math.PI / 2 - 0.55, 0, 0, 6.29, 20).cyl('#f2c230', 0.05, 0.05, 0.016, 0, 0.2, -0.3, Math.PI / 2 - 0.15, 0, 0, 16).box('#b8860b', 0.045, 0.012, 0.01, 0, 0.215, -0.312).box('#b8860b', 0.012, 0.045, 0.01, 0, 0.195, -0.312),
];
const backs = [
  null,
  () => new Geo().tor('#8c1023', 0.095, 0.014, 0, 0.31, -0.17, Math.PI / 2 - 0.35).shape('#c81e3a', [[-0.085, 0], [0.085, 0], [0.17, -0.5], [0.08, -0.47], [0, -0.51], [-0.08, -0.47], [-0.17, -0.5]], 0.01, 0, 0.335, -0.1, 1.38),
  () => new Geo().box('#e6542f', 0.17, 0.15, 0.2, 0, 0.4, 0.03).box('#c23f1e', 0.13, 0.05, 0.09, 0, 0.4, 0.16).box('#ffd23f', 0.172, 0.02, 0.202, 0, 0.44, 0.03).box('#333', 0.2, 0.012, 0.03, 0, 0.32, -0.06),
  () => { const g = new Geo().tor('#c77a2c', 0.1, 0.034, 0, 0.385, 0.04, Math.PI / 2 - 0.1, 0, 0, 6.29, 20); for (let i = 0; i < 26; i++) { const a = i * 0.72, r = 0.1 + Math.sin(i * 2.3) * 0.016; g.sph('#f6e6b8', 0.008, Math.cos(a) * r, 0.417, 0.04 + Math.sin(a) * r, 1.6, 0.7, 1, 4); } return g; },
  () => eye((g, s) => g.cyl('#c9ced4', 0.045, 0.045, 0.2, s * 0.06, 0.38, 0.05, Math.PI / 2, 0, 0, 12).cone('#d62839', 0.045, 0.075, s * 0.06, 0.38, -0.088, -Math.PI / 2, 0, 0, 12).cone('#ff9f1c', 0.035, 0.13, s * 0.06, 0.38, 0.215, Math.PI / 2, 0, 0, 8).cone('#ffe066', 0.02, 0.08, s * 0.06, 0.38, 0.2, Math.PI / 2, 0, 0, 8)).box('#333', 0.16, 0.03, 0.05, 0, 0.35, 0.03),
];
const cosG = new Map();
const cos = (n, list, i) => { if (!list[i]) return null; const k = n + i; if (!cosG.has(k)) cosG.set(k, list[i]().build()); return cosG.get(k); };

export const hatGeo = (i) => cos('h', hats, i), glassGeo = (i) => cos('g', glasses, i), neckGeo = (i) => cos('n', necks, i);

const splatTex = tex(128, 128, (g) => { g.clearRect(0, 0, 128, 128); g.fillStyle = '#fbfbf2'; g.beginPath(); for (let i = 0; i <= 28; i++) { const a = i / 28 * 6.283, r = 34 + (i % 2 ? 18 : 0) + Math.sin(i * 7.7) * 9; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill(); g.fillStyle = '#5b5a45'; g.beginPath(); g.ellipse(60, 66, 13, 9, 0.6, 0, 7); g.fill(); g.beginPath(); g.arc(80, 52, 5, 0, 7); g.fill(); }, false);
export const splatTexture = splatTex;

export class Pigeon {
  constructor(c) {
    this.group = new THREE.Group(); this.rig = new THREE.Group(); this.group.add(this.rig);
    this.m = {};
    const mk = (k, par, mat = vmat) => { const m = new THREE.Mesh(undefined, mat); m.castShadow = false; this.m[k] = m; par.add(m); return m; };
    mk('body', this.rig);
    this.tail = new THREE.Group(); this.tail.position.set(0, 0.21, 0.22); this.rig.add(this.tail); mk('tail', this.tail);
    this.head = new THREE.Group(); this.head.position.set(0, 0.475, -0.235); this.rig.add(this.head);
    mk('head', this.head); mk('hat', this.head); mk('glasses', this.head); mk('neck', this.rig); mk('back', this.rig);
    this.wL = new THREE.Group(); this.wR = new THREE.Group(); this.oL = new THREE.Group(); this.oR = new THREE.Group();
    this.wL.position.set(-0.1, 0.28, -0.05); this.wR.position.set(0.1, 0.28, -0.05); this.oL.position.x = -0.3; this.oR.position.x = 0.3;
    this.rig.add(this.wL, this.wR); mk('wIL', this.wL, vmat2); mk('wIR', this.wR, vmat2); this.wL.add(this.oL); this.wR.add(this.oR); mk('wOL', this.oL, vmat2); mk('wOR', this.oR, vmat2);
    mk('fL', this.rig).position.set(-0.13, 0.225, 0.055); mk('fR', this.rig).position.set(0.13, 0.225, 0.055);
    this.lL = new THREE.Group(); this.lR = new THREE.Group(); this.lL.position.set(-0.055, 0.135, 0.01); this.lR.position.set(0.055, 0.135, 0.01); this.rig.add(this.lL, this.lR);
    this.lL.add(new THREE.Mesh(legGeo(), vmat)); this.lR.add(new THREE.Mesh(legGeo(), vmat));
    this.gun = new THREE.Group(); this.gun.add(new THREE.Mesh(gunGeo(), vmat)); this.rig.add(this.gun);
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffd76a' })); this.flash.position.set(0, 0.035, -0.27); this.flash.scale.set(0.7, 0.7, 1.7); this.flash.visible = false; this.gun.add(this.flash);
    this.dirt = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshLambertMaterial({ map: splatTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })); this.dirt.rotation.x = -Math.PI / 2; this.dirt.position.set(0, 0.352, 0.03); this.dirt.visible = false; this.rig.add(this.dirt);
    this.ph = Math.random() * 6; this.amp = 0; this.fly = 0; this.bank = 0; this.gunK = 0; this.kick = 0; this.sq = 0; this.wd = 0; this.lastYaw = null; this.dirtT = -99; this.look = 0;
    this.group.traverse((o) => o.layers.enable(1)); // ısı görüşünde parlasın
    this.setCos(c || {});
  }

  setCos(c) {
    this.cos = c;
    const g = bodyGeos(c.color | 0);
    for (const k of ['body', 'tail', 'head', 'wIL', 'wIR', 'wOL', 'wOR', 'fL', 'fR']) this.m[k].geometry = g[k];
    const set = (k, n, l, i) => { const q = cos(n, l, i | 0); this.m[k].visible = !!q; if (q) this.m[k].geometry = q; };
    set('hat', 'h', hats, c.hat); set('glasses', 'g', glasses, c.glasses); set('neck', 'n', necks, c.neck); set('back', 'b', backs, c.back);
  }
  shoot() { this.kick = 1; this.flashT = 0.05; }
  squeeze() { this.sq = 1; }

  // s: {yaw, pitch, flags, vx, vy, vz}  ·  struggle: yakalandı, limp: serilmiş
  update(dt, t, s, mode) {
    const fl = s.flags, flying = !!(fl & F_FLY) && !mode, gun = !!(fl & F_GUN) && !mode;
    const k = (r) => 1 - Math.exp(-r * dt), sp = Math.hypot(s.vx, s.vz);
    this.fly = lerp(this.fly, flying || mode ? 1 : 0, k(12)); this.gunK = lerp(this.gunK, gun ? 1 : 0, k(12));
    this.kick *= Math.exp(-14 * dt); this.sq *= Math.exp(-7 * dt);
    if (this.flashT > 0) this.flashT -= dt; this.flash.visible = this.flashT > 0;
    const dy = this.lastYaw === null ? 0 : ((s.yaw - this.lastYaw + 9.4248) % 6.2832) - 3.1416; this.lastYaw = s.yaw;
    this.bank = lerp(this.bank, flying ? clamp(dy / Math.max(dt, 0.004) * 0.22, -0.9, 0.9) : 0, k(6));
    // kanat çırpma: yükselirken/hızlanırken kuvvetli, süzülürken durgun
    const eff = flying ? clamp(0.32 + (s.vy > 0.5 ? 0.6 : 0) + (fl & F_FAST ? 0.5 : 0) + (fl & F_BRAKE ? 0.65 : 0) + (sp < 5 ? 0.5 : 0) - (s.vy < -4 ? 0.6 : 0), 0.04, 1) : mode ? 1 : 0;
    this.amp = lerp(this.amp, eff, k(5));
    this.ph += dt * (mode ? 34 : 9 + this.amp * 17);
    const f = Math.sin(this.ph) * this.amp, f2 = Math.sin(this.ph - 0.9) * this.amp, dive = clamp(-s.vy / 16, 0, 1) * (1 - this.amp);
    const open = this.fly > 0.4;
    this.m.fL.visible = !open; this.m.fR.visible = !open && this.gunK < 0.3; this.wL.visible = open; this.wR.visible = open || this.gunK >= 0.3;
    this.wL.rotation.set(0, dive * 0.5, -(f * 0.95 + 0.12)); this.oL.rotation.set(0, dive * 0.7, -(f2 * 0.75 - 0.05));
    if (this.gunK > 0.3) { // sağ kanat tabancayı tutuyor
      const g = this.gunK; this.wR.rotation.set(0, 1.25 * g, -0.12 + this.kick * 0.25); this.oR.rotation.set(0, 0.45, 0.1);
    } else { this.wR.rotation.set(0, -dive * 0.5, f * 0.95 + 0.12); this.oR.rotation.set(0, -dive * 0.7, f2 * 0.75 - 0.05); }
    this.gun.visible = this.gunK > 0.05;
    const ap = s.pitch - (flying ? this.rig.rotation.x : 0);
    this.gun.position.set(0.25, 0.3 + this.kick * 0.03, -0.5 + this.kick * 0.07); this.gun.rotation.set(ap + this.kick * 0.5, 0, 0); this.gun.scale.setScalar(this.gunK * 1.15 + 0.001);
    // gövde
    let px = 0, pz = 0, y = 0;
    if (mode === 'held') { px = 0.5 + Math.sin(t * 21) * 0.15; pz = Math.sin(t * 27) * 0.3; } else if (mode === 'limp') { pz = Math.PI; y = 0.38; px = Math.sin(t * 18) * 0.06; } else if (flying) { px = clamp(s.pitch * 0.75 + (fl & F_BRAKE ? 0.45 : 0), -1.1, 0.9); pz = this.bank; y = -f * 0.03; }
    this.rig.rotation.x = lerp(this.rig.rotation.x, px, mode ? 1 : k(10)); this.rig.rotation.z = lerp(this.rig.rotation.z, pz, mode ? k(16) : k(10));
    const q = this.sq; this.rig.scale.set(1 + q * 0.12, 1 - q * 0.18, 1 + q * 0.05);
    this.tail.rotation.set((flying && fl & F_BRAKE ? -0.5 : -0.12) + q * 0.9 + (flying ? 0 : 0.05), 0, 0); this.m.tail.scale.set(flying ? (fl & F_BRAKE ? 1.7 : 1.25) : 0.8, 1, 1);
    // yürüyüş: meşhur kafa sallama
    let hz = 0, hy = 0;
    if (!flying && !mode) {
      this.wd += sp * dt; const w = this.wd * 9;
      if (sp > 0.3) { const c = (w % 6.2832) / 6.2832; hz = c < 0.7 ? 0.05 - c / 0.7 * 0.1 : -0.05 + (c - 0.7) / 0.3 * 0.1; y = Math.abs(Math.sin(w)) * 0.012; this.lL.rotation.x = Math.sin(w) * 0.6; this.lR.rotation.x = -Math.sin(w) * 0.6; }
      else { this.lL.rotation.x = this.lR.rotation.x = 0; if (Math.random() < dt * 0.8) this.look = (Math.random() - 0.5) * 1.6; }
      y -= q * 0.05;
    } else { this.lL.rotation.x = this.lR.rotation.x = mode === 'limp' ? Math.sin(t * 26) * 0.5 : 1.25; this.look = 0; }
    this.rig.position.y = lerp(this.rig.position.y, y, mode ? 1 : k(20));
    hy = !flying && !mode && sp <= 0.3 && !gun ? this.look : 0;
    this.head.position.z = -0.235 - hz; this.head.rotation.y = lerp(this.head.rotation.y, hy, k(9)); this.head.rotation.x = clamp((flying ? -this.rig.rotation.x * 0.6 : 0) + (gun ? s.pitch * 0.5 : 0), -0.8, 0.8); this.head.rotation.z = mode === 'held' ? Math.sin(t * 33) * 0.4 : 0;
    if (this.m.back.visible && this.cos.back === 1) this.m.back.rotation.x = clamp(-sp * 0.012, -0.25, 0) + Math.sin(t * 9) * 0.03 * (sp > 2);
    this.dirt.visible = t - this.dirtT < 12;
    void F_AIM; void F_WALK;
  }
}
