// Mahallenin görüntüsü: cepheler, dükkânlar, balkonlar, merdivenler, çatılar, yollar, park, okul, pazar, saha
import * as THREE from 'three';
import { Geo, vmat, tex, noise } from './geo.js';
import { BLOCK, HALF, CURB, FH, DIRS, PITCH } from '../../shared/city.js';
import { rng } from '../../shared/util.js';

const SIGNS = ['BAKKAL', 'BERBER', 'SİMİTÇİ', 'TERLİKÇİ', 'KASAP', 'ECZANE', 'KIRTASİYE', 'ÇAY OCAĞI', 'PİDECİ', 'TOST EVİ', 'MANAV', 'KUŞ YEMİ', 'TERZİ', 'ÇİĞ KÖFTE', 'OTO YIKAMA', 'KURU TEMİZLEME'];
const SIGN_BG = ['#b3261e', '#1d4e89', '#d98e04', '#5b2a86', '#8c1c13', '#0b7a4b', '#1a6f8f', '#7a3e1d', '#a8322a', '#c65d00', '#2f7d32', '#3b4a9c', '#6b2d5c', '#99201c', '#0f6ea8', '#19647e'];
const AWN = ['#c8382e', '#2c6e9b', '#2f8a5b', '#d99a1c', '#7c3b8c', '#c96b2c'];

function facadeTex(style) {
  return tex(512, 512, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); noise(g, w, h, 1800, 0.045);
    if (style === 2) { g.strokeStyle = 'rgba(80,60,50,.13)'; g.lineWidth = 1; for (let i = 0; i <= 512; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); } }
    const CUR = ['#f7f2e6', '#e9d6d0', '#d6e2ea', '#f3e3b8', '#e4e0f0'];
    for (let r = 0; r < 2; r++) {
      const y0 = r * 256;
      g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(0, y0 + 248, w, 8);
      if (style === 1) { g.fillStyle = 'rgba(120,70,40,.16)'; g.fillRect(0, y0 + 214, w, 34); }
      for (let c = 0; c < 2; c++) {
        const x0 = c * 256, W = style === 4 ? 176 : style === 1 ? 150 : 128, H = style === 3 ? 176 : 136, x = x0 + 128 - W / 2, y = y0 + (style === 3 ? 48 : 52);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x - 6, y - 4, W + 18, H + 16);
        g.fillStyle = '#fbfaf5'; g.fillRect(x - 9, y - 9, W + 18, H + 18);
        const gr = g.createLinearGradient(0, y, 0, y + H); gr.addColorStop(0, '#5d83a0'); gr.addColorStop(0.5, '#87abbf'); gr.addColorStop(1, '#4c6a80');
        g.fillStyle = gr; g.fillRect(x, y, W, H);
        const k = (r * 2 + c + style) % 5;
        g.fillStyle = CUR[k];
        if (k === 0 || k === 3) { g.fillRect(x, y, W * 0.27, H); g.fillRect(x + W * 0.73, y, W * 0.27, H); } else if (k === 1) g.fillRect(x, y, W, H * 0.42); else if (k === 2) g.fillRect(x, y, W * 0.5, H);
        g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.moveTo(x + W * 0.55, y); g.lineTo(x + W * 0.75, y); g.lineTo(x + W * 0.45, y + H); g.lineTo(x + W * 0.25, y + H); g.fill();
        g.fillStyle = '#fbfaf5'; g.fillRect(x + W / 2 - 4, y, 8, H); if (style !== 1) g.fillRect(x, y + H * 0.36, W, 6);
        g.fillStyle = '#d9d2c4'; g.fillRect(x - 14, y + H + 8, W + 28, 9);
        if (style === 0 && c === 1 && r === 0) { g.fillStyle = '#eceae4'; g.fillRect(x0 + 196, y0 + 168, 52, 36); g.fillStyle = '#9aa0a3'; g.beginPath(); g.arc(x0 + 216, y0 + 186, 13, 0, 7); g.fill(); }
        if (style === 3) { g.fillStyle = '#3b3f45'; for (let i = 0; i <= 10; i++) g.fillRect(x - 6 + i * (W + 8) / 10, y + H * 0.62, 3, H * 0.38 + 6); g.fillRect(x - 8, y + H * 0.62, W + 16, 5); }
        if (style === 2 && c === 0) { g.fillStyle = '#b4552d'; g.fillRect(x + 4, y + H - 8, W - 8, 16); g.fillStyle = '#4f8a3c'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x + 12 + i * (W - 22) / 8, y + H - 12, 9, 0, 7); g.fill(); } g.fillStyle = '#e2435a'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(x + 16 + i * (W - 30) / 6, y + H - 16, 4, 0, 7); g.fill(); } }
      }
    }
  });
}

const shopTex = () => tex(512, 256, (g, w, h) => {
  g.fillStyle = '#2b3138'; g.fillRect(0, 0, w, h);
  for (let c = 0; c < 2; c++) {
    const x = c * 256 + 10;
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffe7b0'); gr.addColorStop(1, '#c98f4e');
    g.fillStyle = gr; g.fillRect(x, 14, 236, 218);
    for (let r = 0; r < 3; r++) { g.fillStyle = '#6b4326'; g.fillRect(x, 82 + r * 56, 236, 7); for (let i = 0; i < 9; i++) { g.fillStyle = ['#c0392b', '#2e86ab', '#e3b505', '#3f8f4f', '#8e4585', '#f2f0e6'][(i * 7 + r * 3 + c) % 6]; const hh = 18 + ((i * 13 + r * 5) % 20); g.fillRect(x + 8 + i * 25, 82 + r * 56 - hh, 18, hh); } }
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(x + 130, 14); g.lineTo(x + 190, 14); g.lineTo(x + 100, 232); g.lineTo(x + 40, 232); g.fill();
  }
});

const signTex = () => tex(1024, 1024, (g) => {
  SIGNS.forEach((s, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128;
    g.fillStyle = SIGN_BG[i]; g.fillRect(x, y, 512, 128);
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, 494, 110);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let f = 84; g.font = `800 ${f}px "Barlow Condensed", Impact, sans-serif`;
    while (g.measureText(s).width > 450) { f -= 4; g.font = `800 ${f}px "Barlow Condensed", Impact, sans-serif`; }
    g.fillText(s, x + 256, y + 70);
  });
}, false, 8);

class QB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  // a: sol alt, b: sağ alt, c: sağ üst, d: sol üst (dışarıdan bakınca)
  quad(a, b, c, d, n, u0, v0, u1, v1, col) {
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) { this.n.push(...n); this.c.push(col.r, col.g, col.b); }
    this.u.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true;
    return m;
  }
}

export function buildCityMesh(C) {
  const root = new THREE.Group();
  const R = rng(77);
  const white = new THREE.Color('#fff'), col = new THREE.Color();
  const fac = Array.from({ length: 5 }, () => new QB()), shop = new QB(), sign = new QB(), roof = new QB(), pave = new QB(), road = new QB(), grass = new QB();
  const mark = new QB();
  const geos = C.blocks.map(() => new Geo());

  // ---- zemin ----
  const flat = (q, x0, z0, x1, z1, y, s, c = white) => q.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], x0 / s, -z1 / s, x1 / s, -z0 / s, c);
  flat(road, -HALF, -HALF, HALF, HALF, 0, 12);
  flat(grass, -420, -420, 420, 420, -0.12, 14, new THREE.Color('#c9c08e'));
  for (const b of C.blocks) {
    const h = BLOCK / 2;
    flat(pave, b.x - h, b.z - h, b.x + h, b.z + h, CURB, 4);
    for (const [nx, nz] of DIRS) {
      const tx = -nz, tz = nx, cx = b.x + nx * h, cz = b.z + nz * h;
      pave.quad([cx + tx * h, 0, cz + tz * h], [cx - tx * h, 0, cz - tz * h], [cx - tx * h, CURB, cz - tz * h], [cx + tx * h, CURB, cz + tz * h], [nx, 0, nz], 0, 0, 12, 0.05, col.set('#cfc8ba'));
    }
    if (b.kind === 'park') flat(grass, b.x - 18.5, b.z - 18.5, b.x + 18.5, b.z + 18.5, CURB + 0.02, 6, col.set('#9ccb6a'));
  }
  // yol çizgileri ve yaya geçitleri
  const W = new THREE.Color('#f4efe0');
  for (let k = 0; k <= 4; k++) {
    const m = -HALF + 5 + k * PITCH;
    for (let s = -HALF + 4; s < HALF - 4; s += 6) {
      const near = Math.abs(((s + 1.5 + HALF - 5 + PITCH / 2) % PITCH) - PITCH / 2) < 8.5;
      if (near) continue;
      flat(mark, m - 0.09, s, m + 0.09, s + 3, 0.02, 1, W); flat(mark, s, m - 0.09, s + 3, m + 0.09, 0.02, 1, W);
    }
    for (let j = 0; j <= 4; j++) {
      const n = -HALF + 5 + j * PITCH;
      for (let i = -4; i <= 4; i++) {
        const o = i * 1.02;
        for (const e of [-6.6, 6.6]) {
          if (Math.abs(n + e) < HALF - 9) flat(mark, m + o - 0.3, n + e - 1.1, m + o + 0.3, n + e + 1.1, 0.022, 1, W);
          if (Math.abs(m + e) < HALF - 9) flat(mark, m + e - 1.1, n + o - 0.3, m + e + 1.1, n + o + 0.3, 0.022, 1, W);
        }
      }
    }
  }

  // ---- binalar ----
  const at = (f, u, o) => [f.cx + f.tx * u + f.nx * o, f.cz + f.tz * u + f.nz * o];
  for (const B of C.buildings) {
    const g = geos[B.block], y0 = CURB, y1 = B.y1, wall = new THREE.Color(B.color), trim = '#' + wall.clone().multiplyScalar(0.72).getHexString();
    for (const f of B.faces) {
      const a = at(f, f.width / 2, 0), b = at(f, -f.width / 2, 0);
      const shade = col.copy(wall);
      fac[B.style].quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [f.nx, 0, f.nz], 0, 0, f.nb / 2, B.floors / 2, shade);
    }
    // kat silmeleri
    for (let fl = 1; fl < B.floors; fl += 2) g.box(trim, B.w + 0.14, 0.16, B.d + 0.14, B.x, y0 + fl * FH, B.z);
    // çatı ve korkuluk
    roof.quad([B.x - B.w / 2, y1, B.z + B.d / 2], [B.x + B.w / 2, y1, B.z + B.d / 2], [B.x + B.w / 2, y1, B.z - B.d / 2], [B.x - B.w / 2, y1, B.z - B.d / 2], [0, 1, 0], 0, 0, B.w / 5, B.d / 5, col.set(R.pick(['#c98a6a', '#b9b3a6', '#c4a184', '#a9adb0'])));
    const cap = '#efe9dc', pw = 0.3, ph = 0.45;
    g.box(cap, B.w + 0.12, ph, pw + 0.06, B.x, y1 + ph / 2, B.z - B.d / 2 + pw / 2).box(cap, B.w + 0.12, ph, pw + 0.06, B.x, y1 + ph / 2, B.z + B.d / 2 - pw / 2);
    g.box(cap, pw + 0.06, ph, B.d - 0.6, B.x - B.w / 2 + pw / 2, y1 + ph / 2, B.z).box(cap, pw + 0.06, ph, B.d - 0.6, B.x + B.w / 2 - pw / 2, y1 + ph / 2, B.z);
    // kapı
    {
      const f = B.faces[B.door.face], u = B.door.off, ry = Math.atan2(f.nx, f.nz);
      const p = at(f, u, 0.05), q = at(f, u, 0.12), s = at(f, u, 0.35), k = at(f, u - 0.42, 0.2);
      g.box('#f4efe2', 1.75, 2.55, 0.14, p[0], y0 + 1.27, p[1], 0, ry).box('#5a3420', 1.35, 2.25, 0.14, q[0], y0 + 1.12, q[1], 0, ry).box('#d9cfbd', 2, 0.12, 0.7, s[0], y0 + 0.05, s[1], 0, ry).sph('#e8c14a', 0.05, k[0], y0 + 1.05, k[1], 1, 1, 1, 6);
      const r = at(f, u, 0.45); g.box(trim, 2.2, 0.12, 0.95, r[0], y0 + 2.68, r[1], 0, ry);
      const no = at(f, u + 1.15, 0.03); g.box('#1f4fa3', 0.34, 0.26, 0.05, no[0], y0 + 1.9, no[1], 0, ry); g.box('#c22b25', 0.34, 0.07, 0.055, no[0], y0 + 2.05, no[1], 0, ry);
    }
    // merdiven
    {
      const f = B.faces[B.stairs.face], uc = B.stairs.uc, ry = Math.atan2(f.nx, f.nz), IR = '#4a4f57', ang = Math.atan2(FH, 4), run = Math.hypot(FH, 4);
      let dir = 1;
      for (let fl = 0; fl < B.floors; fl++) {
        const y = y0 + fl * FH, m = at(f, uc, 0.75);
        // yüzün yerel x'i = -teğet
        for (let i = 0; i < 9; i++) { const q = at(f, uc - dir * (2 - (i + 0.5) * 4 / 9), 0.75); g.box('#8b929b', 0.46, 0.06, 1, q[0], y + (i + 1) * FH / 9 - 0.03, q[1], 0, ry); }
        for (const o of [0.24, 1.28]) { const q = at(f, uc, o); g.box(IR, run, 0.16, 0.05, q[0], y + FH / 2, q[1], 0, ry, -dir * ang); }
        for (const o of [0.25, 1.27]) { const r = at(f, uc, o); g.box(IR, run, 0.05, 0.05, r[0], y + FH / 2 + 0.8, r[1], 0, ry, -dir * ang); }
        const l = at(f, uc + dir * 2.15, 0.75); g.box('#6b717a', 0.75, 0.1, 1.15, l[0], y + FH - 0.05, l[1], 0, ry);
        for (let i = 0; i < 5; i++) { const s = at(f, uc - dir * (2 - i), 1.27); g.box(IR, 0.04, 0.85, 0.04, s[0], y + (i / 4) * FH + 0.4, s[1]); }
        dir = -dir;
      }
      for (const u of [uc - 2.55, uc + 2.55]) for (const o of [0.22, 1.3]) { const p = at(f, u, o); g.box(IR, 0.08, y1 - y0, 0.08, p[0], (y0 + y1) / 2, p[1]); }
    }
    // balkonlar
    for (const b of B.balconies) {
      const f = B.faces[b.face], ry = Math.atan2(f.nx, f.nz), m = at(f, b.u, 0.5), fr = at(f, b.u, 0.98);
      g.box('#ded6c6', b.hw * 2, 0.14, 1, m[0], b.y - 0.05, m[1], 0, ry).box(trim, b.hw * 2, 0.08, 0.08, fr[0], b.y + 0.82, fr[1], 0, ry).box(cap, b.hw * 2, 0.5, 0.06, fr[0], b.y + 0.3, fr[1], 0, ry);
      for (const s of [-1, 1]) { const p = at(f, b.u + s * (b.hw - 0.04), 0.5); g.box(trim, 0.07, 0.07, 1, p[0], b.y + 0.82, p[1], 0, ry).box(cap, 0.05, 0.5, 1, p[0], b.y + 0.3, p[1], 0, ry); }
      if (b.laundry) {
        const L = rng(b.laundry), li = at(f, b.u, 1.12); g.box('#777', b.hw * 2, 0.02, 0.02, li[0], b.y + 0.95, li[1], 0, ry);
        for (let i = 0; i < 4; i++) { const p = at(f, b.u + (i - 1.5) * 0.52, 1.12), h = L.range(0.4, 0.8); g.box(L.pick(['#f7f7f2', '#d9534f', '#4f86c6', '#f2c14e', '#8cc084', '#e6a4b4']), L.range(0.28, 0.44), h, 0.03, p[0], b.y + 0.94 - h / 2, p[1], 0, ry); }
      }
    }
    // dükkânlar
    for (const s of B.shops) {
      const f = B.faces[s.face], ry = Math.atan2(f.nx, f.nz), o = 0.04;
      const a = at(f, s.u + s.hw, o), b = at(f, s.u - s.hw, o);
      shop.quad([a[0], y0 + 0.1, a[1]], [b[0], y0 + 0.1, b[1]], [b[0], y0 + 2.4, b[1]], [a[0], y0 + 2.4, a[1]], [f.nx, 0, f.nz], 0, 0, Math.round(s.hw * 2 / 3) / 2, 1, white);
      const c = SIGNS.length, sw = Math.min(s.hw, 2.2), sa = at(f, s.u + sw, 0.2), sb = at(f, s.u - sw, 0.2), x = (s.sign % 2) * 0.5, v = 1 - (Math.floor(s.sign / 2) + 1) / 8;
      sign.quad([sa[0], 2.75, sa[1]], [sb[0], 2.75, sb[1]], [sb[0], 2.75 + sw / 2, sb[1]], [sa[0], 2.75 + sw / 2, sa[1]], [f.nx, 0, f.nz], x, v, x + 0.5, v + 1 / 8, white);
      const m = at(f, s.u, 0.1); g.box('#3a3f46', sw * 2 + 0.1, sw / 2 + 0.08, 0.16, m[0], 2.75 + sw / 4, m[1], 0, ry);
      const n = Math.round(s.hw * 2 / 0.5), w = s.hw * 2 / n;
      for (let i = 0; i < n; i++) { const p = at(f, s.u - s.hw + (i + 0.5) * w, 0.63), q = at(f, s.u - s.hw + (i + 0.5) * w, 1.25), cc = i % 2 ? '#f7f1e3' : AWN[s.color]; g.box(cc, w, 0.05, 1.32, p[0], 2.6, p[1], 0.17, ry); g.box(cc, w, 0.24, 0.04, q[0], 2.4, q[1], 0, ry); }
      if (c && s.sign === 10) for (let i = 0; i < 4; i++) { const p = at(f, s.u - s.hw + 0.7 + i * 1.1, 0.5); g.box('#8a5a34', 0.9, 0.5, 0.7, p[0], y0 + 0.3, p[1], 0, ry); for (let k = 0; k < 4; k++) g.sph(['#d9402f', '#f0a12a', '#5fa043', '#7d3c98'][i], 0.15, p[0] + (k % 2 - 0.5) * 0.34, y0 + 0.62, p[1] + (k > 1 ? 0.15 : -0.15), 1, 1, 1, 6); }
    }
    // çatı eşyaları
    for (const o of B.roof) {
      const y = o.y;
      if (o.t === 'hut') { g.box('#e9dfcb', o.w, o.h, o.d, o.x, y + o.h / 2, o.z).box('#a5553a', o.w + 0.3, 0.16, o.d + 0.3, o.x, y + o.h, o.z).box('#6a7f8c', 0.9, 1.9, 0.08, o.x - 0.5, y + 0.95, o.z + o.d / 2 + 0.02); }
      else if (o.t === 'solar') { g.box('#27405e', 1.9, 0.08, 1.7, o.x, y + 0.55, o.z + 0.1, 0.6).box('#8fa6b8', 0.05, 0.1, 1.7, o.x, y + 0.58, o.z + 0.1, 0.6).cyl('#e9eef0', 0.32, 0.32, 1.9, o.x, y + 1.18, o.z - 0.6, 0, 0, Math.PI / 2).box('#666', 0.07, 1.1, 0.07, o.x - 0.8, y + 0.5, o.z - 0.6).box('#666', 0.07, 1.1, 0.07, o.x + 0.8, y + 0.5, o.z - 0.6); }
      else if (o.t === 'tank') g.cyl('#3f78a8', 0.8, 0.8, 1.3, o.x, y + 0.9, o.z, 0, 0, 0, 12).cyl('#2f5f88', 0.35, 0.8, 0.25, o.x, y + 1.6, o.z, 0, 0, 0, 12).box('#777', 1.6, 0.22, 1.6, o.x, y + 0.12, o.z);
      else if (o.t === 'ac') g.box('#e6e6e0', o.w, o.h, o.d, o.x, y + o.h / 2, o.z).cyl('#8f979c', 0.36, 0.36, 0.06, o.x, y + 0.5, o.z + o.d / 2, Math.PI / 2, 0, 0, 12);
      else if (o.t === 'chim') g.box('#b2654a', o.w, o.h, o.d, o.x, y + o.h / 2, o.z).box('#8d4c37', o.w + 0.16, 0.14, o.d + 0.16, o.x, y + o.h, o.z);
      else if (o.t === 'coop') { g.box('#9a6b3f', o.w, o.h - 0.3, o.d, o.x, y + (o.h - 0.3) / 2 + 0.2, o.z).box('#c7472f', o.w + 0.3, 0.1, o.d + 0.4, o.x, y + o.h, o.z, 0.14); for (let i = 0; i < 6; i++) g.box('#3b2817', 0.24, 0.24, 0.05, o.x + (i % 3 - 1) * 0.62, y + 0.6 + (i > 2 ? 0.42 : 0), o.z + o.d / 2); }
      else if (o.t === 'dish') g.cyl('#888', 0.03, 0.03, 0.9, o.x, y + 0.45, o.z, 0, 0, 0, 5).add(new THREE.SphereGeometry(0.5, 12, 5, 0, 6.29, 0, 0.8), '#f0f0ec', o.x, y + 0.75, o.z, -2.1, o.rot).box('#777', 0.03, 0.03, 0.45, o.x, y + 1, o.z, 0, o.rot);
    }
  }

  // ---- ağaçlar, lambalar, eşyalar ----
  const blockOf = (x, z) => { let k = 0, d = 1e9; C.blocks.forEach((b, i) => { const q = Math.max(Math.abs(b.x - x), Math.abs(b.z - z)); if (q < d) { d = q; k = i; } }); return geos[k]; };
  for (const t of C.trees) {
    const g = blockOf(t.x, t.z), s = t.s, G1 = t.k ? '#5d9a45' : '#79a83c', G2 = t.k ? '#4b8439' : '#8fb84a';
    g.cyl('#7a5437', 0.1 * s, 0.17 * s, 2.2 * s, t.x, CURB + 1.1 * s, t.z, 0, 0, 0, 6);
    if (t.k) g.cone(G2, 1.25 * s, 2.6 * s, t.x, CURB + 2.9 * s, t.z, 0, 0, 0, 7).cone(G1, 0.95 * s, 2 * s, t.x, CURB + 4 * s, t.z, 0, 1, 0, 7);
    else g.sph(G1, 1.2 * s, t.x, CURB + 3 * s, t.z, 1, 0.9, 1, 8).sph(G2, 0.85 * s, t.x + 0.6 * s, CURB + 3.6 * s, t.z + 0.3 * s, 1, 1, 1, 7).sph(G1, 0.8 * s, t.x - 0.65 * s, CURB + 3.4 * s, t.z - 0.35 * s, 1, 1, 1, 7);
  }
  for (const l of C.lamps) {
    const g = blockOf(l.x, l.z), [nx, nz] = DIRS[l.r];
    g.cyl('#3d4650', 0.05, 0.08, 4.6, l.x, 2.4, l.z, 0, 0, 0, 6).box('#3d4650', nx ? 1.3 : 0.07, 0.07, nz ? 1.3 : 0.07, l.x + nx * 0.6, 4.65, l.z + nz * 0.6).box('#ffeebb', 0.32, 0.1, 0.32, l.x + nx * 1.15, 4.58, l.z + nz * 1.15);
  }
  for (const p of C.props) {
    const g = blockOf(p.x, p.z), y = CURB;
    if (p.t === 'fountain') g.cyl('#cfc6b4', 2.6, 2.7, 0.6, p.x, y + 0.3, p.z, 0, 0, 0, 16).cyl('#69b6d6', 2.3, 2.3, 0.05, p.x, y + 0.6, p.z, 0, 0, 0, 16).cyl('#cfc6b4', 0.25, 0.4, 1.4, p.x, y + 0.9, p.z).cyl('#cfc6b4', 0.95, 0.3, 0.25, p.x, y + 1.6, p.z, 0, 0, 0, 12).sph('#bfe6f2', 0.3, p.x, y + 1.85, p.z);
    else if (p.t === 'kamelya') { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box('#7b5233', 0.18, 2.7, 0.18, p.x + a * 1.9, y + 1.3, p.z + b * 1.9); g.add(new THREE.ConeGeometry(3.3, 1.1, 4), '#b5472f', p.x, y + 3.15, p.z, 0, Math.PI / 4); g.box('#8d6240', 1.5, 0.1, 1.5, p.x, y + 0.8, p.z).box('#7b5233', 0.2, 0.8, 0.2, p.x, y + 0.4, p.z); }
    else if (p.t === 'slide') g.box('#e2b32a', 1, 0.1, 3.4, p.x, y + 1.05, p.z + 1, 0.62).box('#d6402f', 1.2, 0.1, 1.2, p.x, y + 2.05, p.z - 1).box('#2c73b5', 0.1, 2, 0.1, p.x - 0.5, y + 1, p.z - 1.5).box('#2c73b5', 0.1, 2, 0.1, p.x + 0.5, y + 1, p.z - 1.5).box('#2c73b5', 0.1, 2, 0.1, p.x - 0.5, y + 1, p.z - 0.5).box('#2c73b5', 0.1, 2, 0.1, p.x + 0.5, y + 1, p.z - 0.5);
    else if (p.t === 'bench') g.box('#8d6240', 1.8, 0.08, 0.5, p.x, y + 0.45, p.z, 0, p.r).box('#8d6240', 1.8, 0.4, 0.07, p.x + Math.sin(p.r) * 0.25, y + 0.8, p.z + Math.cos(p.r) * 0.25, 0, p.r).box('#444', 1.5, 0.42, 0.08, p.x, y + 0.21, p.z, 0, p.r);
    else if (p.t === 'flag') g.cyl('#d9d9d9', 0.05, 0.07, 8, p.x, y + 4, p.z, 0, 0, 0, 6).box('#d5202a', 2.1, 1.35, 0.03, p.x + 1.1, y + 7.2, p.z);
    else if (p.t === 'hoop') g.cyl('#555', 0.08, 0.1, 3.4, p.x, y + 1.7, p.z, 0, 0, 0, 6).box('#f5f5f0', 1.6, 1, 0.06, p.x + Math.sin(p.r) * 0.3, y + 3.4, p.z + Math.cos(p.r) * 0.3, 0, p.r).tor('#d9541e', 0.25, 0.03, p.x + Math.sin(p.r) * 0.62, y + 3.05, p.z + Math.cos(p.r) * 0.62, Math.PI / 2);
    else if (p.t === 'court' || p.t === 'pitch') {
      const pc = p.t === 'pitch'; flat(grass, p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2, y + 0.025, 5, col.set(pc ? '#58a545' : '#c4694a'));
      const L = (x0, z0, x1, z1) => flat(mark, p.x + x0, p.z + z0, p.x + x1, p.z + z1, y + 0.04, 1, W), a = p.w / 2 - 0.6, b = p.d / 2 - 0.6;
      L(-a, -b, a, -b + 0.12); L(-a, b - 0.12, a, b); L(-a, -b, -a + 0.12, b); L(a - 0.12, -b, a, b); L(-0.06, -b, 0.06, b);
      if (pc) for (const s of [-1, 1]) { const x = p.x + s * a; g.box('#fff', 0.1, 2, 0.1, x, y + 1, p.z - 2.5).box('#fff', 0.1, 2, 0.1, x, y + 1, p.z + 2.5).box('#fff', 0.1, 0.1, 5.1, x, y + 2, p.z); }
    } else if (p.t === 'flood') g.cyl('#5b636b', 0.09, 0.14, 8, p.x, y + 4, p.z, 0, 0, 0, 6).box('#5b636b', 1.4, 0.6, 0.2, p.x, y + 8, p.z).box('#fff3c4', 1.2, 0.4, 0.24, p.x, y + 8, p.z);
    else if (p.t === 'stall') {
      const c = AWN[p.c];
      for (let i = 0; i < 6; i++) g.box(i % 2 ? '#f7f1e3' : c, 5.2 / 6, 0.07, 3.9, p.x - 2.6 + (i + 0.5) * 5.2 / 6, 2.52, p.z);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box('#8a8f94', 0.06, 2.4, 0.06, p.x + a * 2.5, y + 1.2, p.z + b * 1.8);
      g.box('#8a5a34', 4.4, 0.75, 1.5, p.x, y + 0.4, p.z);
      for (let i = 0; i < 12; i++) g.sph(['#d9402f', '#f0a12a', '#5fa043', '#7d3c98', '#f3d34a', '#c0562c'][(p.c + Math.floor(i / 3)) % 6], 0.24, p.x - 1.9 + (i % 6) * 0.76, y + 0.88, p.z + (i > 5 ? 0.35 : -0.35), 1, 0.8, 1, 6);
    }
  }

  // ---- uzak siluet: mahallenin dışındaki binalar ve tepeler ----
  const far = new Geo();
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * Math.PI * 2 + R() * 0.05, d = 150 + R() * 70, w = R.range(9, 18), h = R.range(8, 26);
    const x = Math.cos(a) * d * 1.05, z = Math.sin(a) * d * 1.05;
    if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 14) continue;
    far.box(R.pick(['#e2bf9d', '#d9cbb0', '#c7b8ae', '#dcae97', '#b9c4c4']), w, h, w, x, h / 2, z, 0, R() * 3).box('#a86a50', w + 0.6, 0.6, w + 0.6, x, h, z, 0, 0);
  }
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, d = 340; far.sph(i % 2 ? '#9fb08a' : '#b3b48d', 95, Math.cos(a) * d, -55, Math.sin(a) * d, 1.3, 0.95, 1, 9); }
  const fm = new THREE.Mesh(far.build(), vmat); root.add(fm);

  // ---- malzemeler ----
  const lam = (map, o = {}) => new THREE.MeshLambertMaterial({ map, vertexColors: true, ...o });
  fac.forEach((q, i) => { if (q.p.length) root.add(q.mesh(lam(facadeTex(i)))); });
  root.add(shop.mesh(lam(shopTex(), { emissive: '#5a3c14', emissiveIntensity: 0.35 })));
  root.add(sign.mesh(lam(signTex(), { emissive: '#ffffff', emissiveIntensity: 0.08 })));
  root.add(roof.mesh(lam(tex(256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); noise(g, w, h, 2600, 0.05); g.strokeStyle = 'rgba(60,40,30,.22)'; g.lineWidth = 3; for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } }))));
  const pv = pave.mesh(lam(tex(256, 256, (g, w, h) => { g.fillStyle = '#d9d0bf'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { g.fillStyle = ['#d6ccba', '#cfc4b0', '#dbd3c4', '#c9bca8'][(x * 3 + y * 5) % 4]; g.fillRect(x * 64 + (y % 2) * 32 + 1, y * 32 + 1, 62, 30); g.fillRect(x * 64 + (y % 2) * 32 - 255, y * 32 + 1, 62, 30); } noise(g, w, h, 900, 0.08); })));
  pv.castShadow = false; root.add(pv);
  const rd = road.mesh(lam(tex(512, 512, (g, w, h) => { g.fillStyle = '#6d6a68'; g.fillRect(0, 0, w, h); noise(g, w, h, 9000, 0.07); g.strokeStyle = 'rgba(30,28,28,.35)'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 8; k++) g.lineTo(x += (Math.random() - 0.5) * 60, y += Math.random() * 40); g.stroke(); } })));
  rd.castShadow = false; root.add(rd);
  const gr = grass.mesh(lam(tex(256, 256, (g, w, h) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h); noise(g, w, h, 5000, 0.2); })));
  gr.castShadow = false; root.add(gr);
  const mk = mark.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mk.castShadow = false; root.add(mk);
  for (const g of geos) { const m = new THREE.Mesh(g.build(), vmat); m.castShadow = m.receiveShadow = true; root.add(m); }
  root.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  return root;
}

export function buildSky() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: new THREE.Vector3(0.55, 0.42, 0.35).normalize() } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun;
      void main(){ vec3 n = normalize(d); float h = clamp(n.y, -0.1, 1.);
        vec3 c = mix(vec3(1.0,.80,.55), vec3(.60,.80,.93), smoothstep(-.02,.28,h)); c = mix(c, vec3(.20,.47,.78), smoothstep(.2,.95,h));
        float s = max(dot(n, sun), 0.); c += vec3(1.,.75,.4) * pow(s, 24.) * .35 + vec3(1.,.93,.75) * smoothstep(.9985,.9992,s);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = -10; g.add(m);
  const cl = new Geo(), R = rng(5);
  for (let i = 0; i < 22; i++) {
    const a = R() * 6.28, d = R.range(260, 480), x = Math.cos(a) * d, z = Math.sin(a) * d, y = R.range(95, 175), s = R.range(9, 20);
    for (let k = 0; k < 5; k++) cl.sph('#fff', s * R.range(0.6, 1), x + (k - 2) * s * 0.95, y + R.range(-0.1, 0.25) * s, z + R.range(-0.4, 0.4) * s, 1.25, 0.55, 1, 7);
  }
  const c = new THREE.Mesh(cl.build(), new THREE.MeshBasicMaterial({ color: '#fff4e4', transparent: true, opacity: 0.92, fog: false, depthWrite: false, toneMapped: false }));
  c.renderOrder = -9; g.add(c); g.userData.clouds = c;
  return g;
}
