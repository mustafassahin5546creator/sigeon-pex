// Ölüm sahneleri: 2D kâğıda dönüşüp rüzgârla uçan güvercin ve evdeki kuş kafesi
import * as THREE from 'three';
import { Geo, vmat, vmat2, tex, noise } from './geo.js';
import { COLORS, COATS } from '../cosmetics.js';

// yamyassı kedi: yukarıdan görünüş, dört pati açık
function catPaper(c) {
  return tex(512, 384, (g) => {
    g.clearRect(0, 0, 512, 384); g.lineJoin = g.lineCap = 'round';
    const pt = c.pt || c.b, paw = c.paw || c.b2;
    for (const stroke of [true, false]) {
      const done = (col) => { if (stroke) { g.lineWidth = 26; g.strokeStyle = '#fffdf5'; g.stroke(); } else { g.fillStyle = col; g.fill(); g.lineWidth = 5; g.strokeStyle = '#23262c'; g.stroke(); } };
      const el = (x, y, a, b, col, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); done(col); }, p = (pts, col) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); done(col); };
      const line = (w, col, pts) => { g.beginPath(); g.moveTo(pts[0], pts[1]); g.bezierCurveTo(...pts.slice(2)); g.lineWidth = stroke ? w + 24 : w + 9; g.strokeStyle = stroke ? '#fffdf5' : '#23262c'; g.stroke(); if (!stroke) { g.lineWidth = w; g.strokeStyle = col; g.stroke(); } };
      line(22, c.tail || pt, [256, 318, 262, 372, 340, 376, 372, 330]);
      for (const s of [-1, 1]) { el(256 + s * 98, 146, 62, 21, pt, s * -0.42); el(256 + s * 148, 122, 25, 21, paw); el(256 + s * 92, 288, 60, 24, pt, s * 0.42); el(256 + s * 140, 312, 27, 22, paw); }
      el(256, 222, 66, 108, c.b);
      if (!stroke) { g.save(); g.beginPath(); g.ellipse(256, 222, 62, 104, 0, 0, 7); g.clip(); if (c.pat === 'tabby') { g.strokeStyle = c.s; g.lineWidth = 11; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(188, 148 + i * 32); g.quadraticCurveTo(256, 128 + i * 32, 324, 148 + i * 32); g.stroke(); } } else if (c.pat === 'calico') { g.fillStyle = c.s; g.beginPath(); g.ellipse(226, 184, 40, 34, 0.4, 0, 7); g.fill(); g.fillStyle = c.b2; g.beginPath(); g.ellipse(288, 262, 40, 46, 0.2, 0, 7); g.fill(); } else if (c.pat === 'tux') { g.fillStyle = c.b2; g.beginPath(); g.ellipse(256, 156, 30, 48, 0, 0, 7); g.fill(); } g.restore(); }
      for (const s of [-1, 1]) p([[256 + s * 60, 78], [256 + s * 62, 8], [256 + s * 18, 42]], pt);
      el(256, 88, 66, 55, c.mask || c.b); el(256, 110, 30, 20, c.mz || c.b2);
      if (!stroke) { g.lineWidth = 8; g.strokeStyle = c.pat === 'plain' && c.b === '#26262b' || c.pat === 'tux' ? '#ffe36b' : '#15161a'; for (const x of [230, 282]) { g.beginPath(); g.moveTo(x - 11, 68); g.lineTo(x + 11, 88); g.moveTo(x + 11, 68); g.lineTo(x - 11, 88); g.stroke(); } g.fillStyle = '#e58a94'; g.beginPath(); g.moveTo(247, 100); g.lineTo(265, 100); g.lineTo(256, 111); g.fill(); g.fillStyle = '#e8566c'; g.beginPath(); g.ellipse(262, 128, 9, 14, -0.2, 0, 7); g.fill(); g.strokeStyle = '#fffdf5'; g.lineWidth = 4; for (const s of [-1, 1]) for (const q of [-9, 0, 9]) { g.beginPath(); g.moveTo(256 + s * 30, 108 + q * 0.5); g.lineTo(256 + s * 92, 104 + q * 1.8); g.stroke(); } }
    }
    g.globalCompositeOperation = 'source-atop'; g.strokeStyle = 'rgba(36,86,184,.85)'; g.lineWidth = 9; g.beginPath(); g.ellipse(262, 214, 58, 112, 0.25, 0, 7); g.stroke(); g.lineWidth = 6; for (let i = -4; i < 5; i++) { g.beginPath(); g.moveTo(218, 214 + i * 22); g.lineTo(308, 208 + i * 22); g.stroke(); } g.globalCompositeOperation = 'source-over';
  }, false);
}

function paperTex(c, cause) {
  return tex(512, 384, (g) => {
    g.clearRect(0, 0, 512, 384); g.lineJoin = 'round';
    const draw = (stroke) => {
      const p = (pts, col) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (stroke) { g.lineWidth = 26; g.strokeStyle = '#fffdf5'; g.stroke(); } else { g.fillStyle = col; g.fill(); g.lineWidth = 5; g.strokeStyle = '#23262c'; g.stroke(); } };
      const el = (x, y, a, b, col, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); if (stroke) { g.lineWidth = 26; g.strokeStyle = '#fffdf5'; g.stroke(); } else { g.fillStyle = col; g.fill(); g.lineWidth = 5; g.strokeStyle = '#23262c'; g.stroke(); } };
      for (const s of [-1, 1]) { const m = (x, y) => [256 + s * x, y]; p([m(40, 150), m(120, 96), m(205, 104), m(236, 150), m(206, 156), m(222, 196), m(184, 186), m(186, 226), m(146, 206), m(140, 240), m(104, 214), m(50, 232)], c.b2); if (!stroke) { g.lineWidth = 15; g.strokeStyle = c.bar; g.beginPath(); g.moveTo(...m(78, 150)); g.lineTo(...m(84, 216)); g.moveTo(...m(116, 138)); g.lineTo(...m(126, 210)); g.stroke(); } }
      p([[226, 270], [286, 270], [318, 356], [286, 344], [256, 362], [226, 344], [194, 356]], c.bar);
      el(256, 200, 58, 92, c.b); el(256, 128, 44, 40, c.n1);
      el(256, 78, 44, 42, c.b); p([[242, 42], [270, 42], [256, 8]], '#4a4444');
      if (!stroke) { g.lineWidth = 8; g.strokeStyle = '#15161a'; for (const x of [236, 276]) { g.beginPath(); g.moveTo(x - 9, 62); g.lineTo(x + 9, 80); g.moveTo(x + 9, 62); g.lineTo(x - 9, 80); g.stroke(); } g.strokeStyle = '#e0604e'; g.lineWidth = 7; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(256 + s * 24, 278); g.lineTo(256 + s * 62, 306); g.lineTo(256 + s * 84, 296); g.moveTo(256 + s * 62, 306); g.lineTo(256 + s * 78, 322); g.stroke(); } }
    };
    draw(true); draw(false);
    g.globalCompositeOperation = 'source-atop';
    if (cause === 'car') { g.fillStyle = 'rgba(25,25,28,.6)'; for (let i = 0; i < 16; i++) for (const x of [192, 292]) { g.save(); g.translate(x, i * 25); g.rotate(i % 2 ? 0.5 : -0.5); g.fillRect(-20, 0, 40, 10); g.restore(); } }
    if (cause === 'slip') { g.strokeStyle = 'rgba(36,86,184,.85)'; g.lineWidth = 9; g.beginPath(); g.ellipse(262, 196, 60, 118, 0.25, 0, 7); g.stroke(); g.lineWidth = 6; for (let i = -4; i < 5; i++) { g.beginPath(); g.moveTo(216, 196 + i * 23); g.lineTo(310, 190 + i * 23); g.stroke(); } }
    g.globalCompositeOperation = 'source-over';
  }, false);
}

export class Paper {
  constructor(scene, p, yaw, color, cause, t, cat) {
    this.scene = scene; this.t0 = t; this.p = [p[0], Math.max(p[1], 0.05), p[2]]; this.yaw = yaw; this.ground = p[1] < 1;
    const g = new THREE.PlaneGeometry(1.5, 1.12, 12, 9); this.base = g.attributes.position.array.slice();
    this.map = cat ? catPaper(COATS[color] || COATS[0]) : paperTex(COLORS[color] || COLORS[0], cause);
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: this.map, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: this.map, emissiveIntensity: 0.18 }));
    this.mesh.rotation.order = 'YXZ'; this.mesh.renderOrder = 5; scene.add(this.mesh);
    this.pos = this.mesh.position; this.dir = Math.random() * 6.28;
  }
  // 0-0.8 sn yapışık, sonra rüzgâr kaldırır
  update(t) {
    const a = t - this.t0, k = Math.max(0, a - (this.ground ? 0.85 : 0.25)), m = this.mesh, arr = m.geometry.attributes.position.array, b = this.base;
    const w = Math.min(1, k * 1.6), dx = Math.cos(this.dir), dz = Math.sin(this.dir), s = 1.2 * k + 1.5 * k * k * 0.55;
    m.position.set(this.p[0] + dx * s + Math.sin(k * 2.3) * w * 1.1, this.p[1] + 0.06 + k * 2.1 + Math.sin(k * 3.1) * w * 0.7 + k * k * 0.32, this.p[2] + dz * s + Math.cos(k * 1.9) * w * 0.9 - w * 0.9);
    m.rotation.set(-Math.PI / 2 + w * (Math.sin(k * 2.7) * 0.9 + 0.3), this.yaw + k * 1.3, w * Math.sin(k * 3.9) * 0.9);
    const sq = a < 0.16 ? 0.4 + a / 0.16 * 0.85 : 1.25 - Math.min(0.25, (a - 0.16) * 1.6); m.scale.set(sq, sq, sq);
    for (let i = 0; i < arr.length; i += 3) arr[i + 2] = w * (Math.sin(b[i] * 3.2 + a * 7) * 0.13 + Math.cos(b[i + 1] * 4 + a * 5.4) * 0.08);
    m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals();
    return a;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.map.dispose(); }
}

// ---------- kafes: bir evin salonu ----------
export function buildCage() {
  const s = new THREE.Scene(); s.background = new THREE.Color('#3a2a20');
  s.add(new THREE.HemisphereLight('#ffe6c4', '#6b4a36', 1.7)); const l = new THREE.PointLight('#ffc87a', 26, 14, 1.6); l.position.set(0.6, 2.7, -1.6); s.add(l); const l2 = new THREE.DirectionalLight('#bfe0ff', 0.9); l2.position.set(-3, 2, -1); s.add(l2);
  const wall = tex(256, 256, (g) => { g.fillStyle = '#e8cfa6'; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(176,96,62,.35)'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const X = x * 64 + (y % 2) * 32, Y = y * 64 + 32; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(X + Math.cos(k * 1.256) * 9, Y + Math.sin(k * 1.256) * 9, 7, 5, k * 1.256, 0, 7); g.fill(); } } noise(g, 256, 256, 300, 0.05); });
  wall.repeat.set(4, 2);
  const kilim = tex(512, 256, (g) => { g.fillStyle = '#9b2226'; g.fillRect(0, 0, 512, 256); const K = ['#e9c46a', '#1d3557', '#f1e3c6', '#2a6f5e']; for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const x = 43 + i * 85, y = 48 + r * 80; [34, 24, 13].forEach((q, j) => { g.fillStyle = K[(i + r + j) % 4]; g.beginPath(); g.moveTo(x, y - q); g.lineTo(x + q, y); g.lineTo(x, y + q); g.lineTo(x - q, y); g.fill(); }); } g.strokeStyle = '#f1e3c6'; g.lineWidth = 9; g.strokeRect(8, 8, 496, 240); }, false);
  const add = (g, m, x, y, z, rx = 0, ry = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.set(rx, ry, 0); s.add(q); return q; };
  const wm = new THREE.MeshLambertMaterial({ map: wall });
  add(new THREE.PlaneGeometry(9, 4), wm, 0, 1.6, -4.2); add(new THREE.PlaneGeometry(9, 4), wm, -3.8, 1.6, 0, 0, Math.PI / 2); add(new THREE.PlaneGeometry(9, 4), wm, 3.8, 1.6, 0, 0, -Math.PI / 2); add(new THREE.PlaneGeometry(9, 4), wm, 0, 1.6, 3, 0, Math.PI);
  add(new THREE.PlaneGeometry(9, 9), new THREE.MeshLambertMaterial({ color: '#8a5a38' }), 0, -0.4, 0, -Math.PI / 2); add(new THREE.PlaneGeometry(9, 9), new THREE.MeshLambertMaterial({ color: '#f3ead8' }), 0, 3.2, 0, Math.PI / 2);
  add(new THREE.PlaneGeometry(4.4, 2.3), new THREE.MeshLambertMaterial({ map: kilim }), 0, -0.38, -2, -Math.PI / 2);
  const sky = tex(128, 128, (g) => { const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, '#6fb2e6'); q.addColorStop(1, '#ffe2b4'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); g.fillStyle = '#c58a6a'; g.fillRect(0, 88, 40, 40); g.fillRect(52, 74, 34, 54); g.fillRect(94, 94, 34, 34); }, false);
  const g = new Geo();
  // koltuk + dantel, televizyon, sehpa, vitrin, pencere
  g.box('#7b2d3b', 2.4, 0.5, 0.9, -1.1, 0, -3.5).box('#7b2d3b', 2.4, 0.95, 0.25, -1.1, 0.5, -3.95).box('#6a2432', 0.28, 0.75, 0.9, -2.35, 0.15, -3.5).box('#6a2432', 0.28, 0.75, 0.9, 0.15, 0.15, -3.5).box('#f6f1e2', 0.7, 0.4, 0.03, -1.6, 0.82, -3.8).box('#f6f1e2', 0.7, 0.4, 0.03, -0.5, 0.82, -3.8).box('#d9a441', 0.42, 0.42, 0.14, -2, 0.42, -3.55, 0.3, 0.3);
  g.box('#5b3a22', 1.7, 0.6, 0.55, 1.95, -0.1, -3.8).box('#17181b', 1.5, 0.9, 0.09, 1.95, 0.72, -3.85).box('#4d8fc4', 1.38, 0.78, 0.02, 1.95, 0.72, -3.79).box('#f6f1e2', 0.8, 0.02, 0.35, 1.95, 1.18, -3.83).sph('#e9e4d2', 0.09, 1.95, 1.27, -3.83);
  g.box('#6b4528', 1.2, 0.06, 0.6, -0.4, 0.1, -2.1).box('#6b4528', 0.06, 0.45, 0.06, -0.92, -0.15, -1.9).box('#6b4528', 0.06, 0.45, 0.06, 0.12, -0.15, -1.9).cyl('#c0392b', 0.06, 0.04, 0.13, -0.6, 0.2, -2.05).cyl('#c0392b', 0.06, 0.04, 0.13, -0.2, 0.2, -2.15).cyl('#eee', 0.1, 0.1, 0.015, -0.6, 0.14, -2.05).cyl('#eee', 0.1, 0.1, 0.015, -0.2, 0.14, -2.15).cyl('#c9ced4', 0.13, 0.16, 0.2, 0.0, 0.23, -2.2);
  g.box('#fbf7ea', 1.5, 1.5, 0.05, -2.5, 1.75, -4.17).box('#a63d40', 0.42, 1.8, 0.1, -3.25, 1.65, -4.08).box('#a63d40', 0.42, 1.8, 0.1, -1.75, 1.65, -4.08).box('#7a5130', 2.2, 0.06, 0.08, -2.5, 2.6, -4.05);
  g.box('#7a5130', 0.8, 0.62, 0.04, 1.0, 2.0, -4.16).box('#cfe0c3', 0.7, 0.52, 0.045, 1.0, 2.0, -4.155).sph('#5b7a4a', 0.16, 0.9, 1.88, -4.14, 1.5, 0.7, 0.1).cyl('#d9b26a', 0.24, 0.3, 0.3, 0.6, 2.95, -1.6);
  s.add(new THREE.Mesh(g.build(), vmat)); add(new THREE.PlaneGeometry(1.36, 1.36), new THREE.MeshBasicMaterial({ map: sky }), -2.5, 1.75, -4.13);
  // kafes: kamera içeride
  const c = new Geo(); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; c.cyl('#d8b24a', 0.0065, 0.0065, 1.1, Math.cos(a) * 0.62, 0.85, Math.sin(a) * 0.62, 0, 0, 0, 5); c.tor('#d8b24a', 0.62, 0.0065, 0, 1.4, 0, 0, a / 2, 0, Math.PI, 14); }
  for (const y of [0.34, 0.85, 1.38]) c.tor('#c9a23c', 0.62, 0.011, 0, y, 0, Math.PI / 2, 0, 0, 6.29, 36); c.cyl('#b88a2c', 0.65, 0.65, 0.05, 0, 0.3, 0, 0, 0, 0, 28).cyl('#8a5a34', 0.014, 0.014, 1.2, 0, 0.6, -0.22, 0, 0, Math.PI / 2, 6).box('#e8e4d8', 0.17, 0.1, 0.09, -0.4, 0.62, -0.42, 0, 0.75).box('#7fc4e8', 0.15, 0.02, 0.07, -0.4, 0.67, -0.42, 0, 0.75);
  s.add(new THREE.Mesh(c.build(), vmat));
  // kafese bakan teyze ve çocuk
  const face = (x, y, z, k, kid) => { const h = new Geo().sph('#ecb48c', 0.3, 0, 0, 0, 0.92, 1.08, 0.95, 18).sph('#e8a47c', 0.075, 0, -0.03, 0.29, 1, 1, 1, 8).box('#7c1f1f', 0.17, 0.035, 0.03, 0, -0.155, 0.255).sph('#f1a08a', 0.06, -0.16, -0.08, 0.21, 1, 0.7, 0.5, 7).sph('#f1a08a', 0.06, 0.16, -0.08, 0.21, 1, 0.7, 0.5, 7);
    for (const q of [-1, 1]) h.sph('#fff', 0.062, q * 0.105, 0.055, 0.238, 1, 1.1, 0.6, 10).sph('#2b1a10', 0.031, q * 0.1, 0.05, 0.27, 1, 1, 0.6, 8).box('#4a2c18', 0.13, 0.024, 0.03, q * 0.108, 0.155, 0.25, 0, 0, q * (kid ? 0.35 : -0.15));
    if (kid) h.sph('#2b1a10', 0.32, 0, 0.08, -0.05, 0.98, 0.96, 0.95, 14).box('#ecb48c', 0.001, 0.001, 0.001, 0, 0, 0); else h.sph('#c44569', 0.345, 0, 0.055, -0.075, 1, 1.12, 0.98, 16).cone('#c44569', 0.17, 0.2, 0, -0.33, 0.08, 0, 0, 0, 10);
    h.cyl(kid ? '#1f6fd0' : '#5f7a8c', 0.2, 0.42, 0.75, 0, -0.68, -0.02, 0, 0, 0, 14); const m = new THREE.Mesh(h.build(), vmat); m.position.set(x, y, z); m.scale.setScalar(k); m.lookAt(0, 0.95, 0); m.userData.b = [x, y, z]; s.add(m); return m; };
  const A = face(0.5, 1.2, -1.5, 1.05, false), B = face(-0.55, 0.82, -1.35, 0.85, true);
  const cam = new THREE.PerspectiveCamera(72, 1, 0.02, 20); cam.position.set(0, 0.92, 0.2);
  void vmat2;
  return { scene: s, cam, update(t, yaw, pitch) { A.position.y = 1.2 + Math.sin(t * 1.7) * 0.02; A.rotation.z = Math.sin(t * 1.1) * 0.07; B.position.y = 0.82 + Math.abs(Math.sin(t * 6)) * 0.05; B.position.x = -0.55 + Math.sin(t * 2.1) * 0.04; cam.rotation.set(pitch - 0.03, yaw, Math.sin(t * 0.9) * 0.025, 'YXZ'); } };
}
