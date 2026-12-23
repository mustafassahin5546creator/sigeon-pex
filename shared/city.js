// Mahalle: tohumdan üretilir, sunucu ve istemci birebir aynı haritayı kurar (ağdan harita inmez).
import { rng, clamp, mod } from './util.js';

export const N = 4, BLOCK = 46, ROADW = 10, PITCH = 56, HALF = 117, RING = 21, INNER = 19, CURB = 0.15, FH = 3;
export const BOUND = 115, CEIL = 58;
// yüz normalleri: K, D, G, B. Teğet = (-nz, nx)
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export const CAR_TYPES = [
  { id: 'sedan', l: 4.4, w: 1.8, h: 1.45 },
  { id: 'hatch', l: 3.8, w: 1.75, h: 1.5 },
  { id: 'taksi', l: 4.4, w: 1.8, h: 1.45 },
  { id: 'dolmus', l: 5.6, w: 2.05, h: 2.45 },
  { id: 'karpuz', l: 5.0, w: 1.9, h: 1.85 },
];

const WALLS = ['#f2c9a1', '#f4dd9c', '#cfe3c4', '#f0b9ae', '#efe7d8', '#bfd9e6', '#e8d2b8', '#d9c8e4', '#f6efe2', '#e9b98a'];
const CARC = ['#d8d8d8', '#c23b30', '#2f5d9b', '#e8e2d0', '#3c3f45', '#6f8f5a', '#8a2f45', '#5aa3b8', '#f2f2f2', '#b98a4a'];

// ---------- kaldırım halkası ----------
export function ringPoint(b, u, R = RING) {
  u = mod(u, 4);
  const s = Math.floor(u), f = (u - s) * 2 - 1;
  if (s === 0) return [b.x + f * R, b.z - R];
  if (s === 1) return [b.x + R, b.z + f * R];
  if (s === 2) return [b.x - f * R, b.z + R];
  return [b.x - R, b.z - f * R];
}
export function ringU(b, x, z, R = RING) {
  const lx = x - b.x, lz = z - b.z;
  let s, f;
  if (Math.abs(lx) >= Math.abs(lz)) { s = lx > 0 ? 1 : 3; f = (lx > 0 ? lz : -lz) / R; }
  else { s = lz > 0 ? 2 : 0; f = (lz > 0 ? -lx : lx) / R; }
  return s + (clamp(f, -1, 1) + 1) / 2;
}
export function ringRoute(b, u1, u2, dir, R = RING) {
  const pts = [ringPoint(b, u1, R)];
  let left = dir > 0 ? mod(u2 - u1, 4) : mod(u1 - u2, 4);
  if (left < 1e-3) left = 4;
  let u = u1;
  for (let k = 0; k < 6; k++) {
    const next = dir > 0 ? Math.floor(u + 1e-6) + 1 : Math.ceil(u - 1e-6) - 1;
    const step = Math.abs(next - u);
    if (step >= left - 1e-6) break;
    pts.push(ringPoint(b, next, R));
    u = next; left -= step;
  }
  pts.push(ringPoint(b, u2, R));
  return pts;
}
export const ringDist = (a, b) => { const d = mod(a - b, 4); return Math.min(d, 4 - d); };

// ---------- araba yolu: köşeleri yuvarlak kare; hep sağa dönülür, şeritler hiç kesişmez ----------
export function loopPoint(L, s, out) {
  let q = mod(s, L.len);
  if (L.dir < 0) q = L.len - q;
  const st = 2 * (L.half - L.r), arc = L.r * Math.PI / 2, side = st + arc;
  let k = Math.floor(q / side);
  if (k > 3) k = 3;
  const d = q - k * side;
  let x, z, hx, hz;
  if (d < st) { x = -L.half + L.r + d; z = -L.half; hx = 1; hz = 0; }
  else {
    const a = (d - st) / L.r;
    x = L.half - L.r + Math.sin(a) * L.r; z = -L.half + L.r - Math.cos(a) * L.r;
    hx = Math.cos(a); hz = Math.sin(a);
  }
  for (let i = 0; i < k; i++) { let t = x; x = -z; z = t; t = hx; hx = -hz; hz = t; }
  if (L.dir < 0) { hx = -hx; hz = -hz; }
  out.x = L.x + x; out.z = L.z + z; out.hx = hx; out.hz = hz;
  return out;
}

export function boostOffset(b, t) {
  const a = t - b.t;
  if (a <= 0) return 0;
  if (a < b.T) return b.D * Math.pow(a / b.T, 1.3);
  const k = (a - b.T) / 8;
  if (k >= 1) return 0;
  return b.D * (1 - k * k * (3 - 2 * k));
}
// kediye çarpan araba durur: o yolun bütün arabaları birlikte bekler, sonra yavaşça eski düzenine yetişir
const HB = 0.8, HA = 1.2, HR = 22;
export function haltOffset(h, t, v) {
  if (!h) return 0;
  const a = t - h.t;
  if (a <= 0) return h.o;
  if (a < HB) return h.o - v * a * a / (2 * HB);
  if (a < h.T) return h.o - v * (a - HB / 2);
  if (a < h.T + HA) { const q = a - h.T; return h.o - v * (h.T - HB / 2 + q - q * q / (2 * HA)); }
  const k = (a - h.T - HA) / HR;
  return k >= 1 ? 0 : (h.o - v * (h.T - HB / 2 + HA / 2)) * (1 - k * k * (3 - 2 * k));
}
export const parked = (h, t) => !!h && t > h.t + HB * 0.6 && t < h.t + h.T + 0.3;
export function carS(city, c, t, boosts) {
  const L = city.loops[c.loop];
  let s = c.s0 + L.v * t + haltOffset(city.halts[c.loop], t, L.v);
  if (boosts) for (const b of boosts) s += boostOffset(b, t);
  return s;
}
export function carAt(city, c, t, boosts, out) {
  return loopPoint(city.loops[c.loop], carS(city, c, t, boosts), out);
}

// ---------- mahalle üretimi ----------
export function buildCity(seed = 1923) {
  const R = rng(seed);
  const C = { seed, blocks: [], buildings: [], boxes: [], trees: [], lamps: [], props: [], loops: [], cars: [], halts: [] };
  const box = (x0, y0, z0, x1, y1, z1, tag) => { C.boxes.push({ x0, y0, z0, x1, y1, z1, tag }); };

  const KIND = { '1,2': 'park', '2,1': 'okul', '0,1': 'pazar', '3,2': 'saha' };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    C.blocks.push({ i: C.blocks.length, gx: i, gz: j, x: -84 + i * PITCH, z: -84 + j * PITCH, kind: KIND[i + ',' + j] || 'apt', blds: [], doors: [] });
  }

  const addBuilding = (b, lx, lz, w, d, floors, kind = 'apt') => {
    const B = {
      i: C.buildings.length, block: b.i, x: b.x + lx, z: b.z + lz, w, d, floors, y1: CURB + floors * FH, kind,
      color: kind === 'okul' ? '#f1d9a4' : R.pick(WALLS), style: kind === 'okul' ? 4 : R.int(0, 4), faces: [], balconies: [], shops: [], roof: [], door: null, stairs: null,
    };
    const y0 = CURB, y1 = B.y1;
    box(B.x - w / 2, 0, B.z - d / 2, B.x + w / 2, y1, B.z + d / 2, 'b');
    // yüzler
    for (let k = 0; k < 4; k++) {
      const [nx, nz] = DIRS[k];
      const width = k % 2 === 0 ? w : d;
      const reach = nx ? lx * nx + w / 2 : lz * nz + d / 2;
      const nb = Math.max(1, Math.round(width / 3));
      B.faces.push({ k, nx, nz, tx: -nz, tz: nx, cx: B.x + nx * w / 2, cz: B.z + nz * d / 2, width, nb, bw: width / nb, outer: reach >= INNER - 0.1, used: new Set() });
    }
    const outers = B.faces.filter((f) => f.outer);
    const df = R.pick(outers);
    const others = outers.filter((f) => f !== df);
    const sf = others.length ? R.pick(others) : df;
    const at = (f, u, out) => [f.cx + f.tx * u + f.nx * out, f.cz + f.tz * u + f.nz * out];

    // yangın merdiveni (çocuk buradan çatıya çıkar)
    {
      const uc = sf.width / 2 - 3;
      const a = uc - 2, c = uc + 2;
      const pts = [];
      const p0 = at(sf, a, 0.75);
      pts.push(p0[0], y0, p0[1]);
      let side = false;
      for (let f = 0; f < floors; f++) {
        side = !side;
        const p = at(sf, side ? c : a, 0.75);
        pts.push(p[0], y0 + (f + 1) * FH, p[1]);
      }
      const top = at(sf, side ? c : a, -1.4);
      pts.push(top[0], y1, top[1]);
      B.stairs = { face: sf.k, uc, pts };
      const q0 = at(sf, uc - 2.6, 0), q1 = at(sf, uc + 2.6, 1.35);
      box(Math.min(q0[0], q1[0]), y0, Math.min(q0[1], q1[1]), Math.max(q0[0], q1[0]), y1, Math.max(q0[1], q1[1]), 's');
      for (let i = 0; i < sf.nb; i++) { const u = (i + 0.5) * sf.bw - sf.width / 2; if (Math.abs(u - uc) < 2.6 + sf.bw / 2) sf.used.add(i); }
    }
    // kapı
    {
      const free = [];
      for (let i = 0; i < df.nb; i++) if (!df.used.has(i)) free.push(i);
      const bay = free[Math.floor(free.length / 2)] ?? 0;
      const u = (bay + 0.5) * df.bw - df.width / 2;
      const p = at(df, u, 0);
      B.door = { x: p[0], z: p[1], nx: df.nx, nz: df.nz, u: ringU(b, p[0], p[1]), face: df.k, off: u };
      df.doorBay = bay;
      b.doors.push({ x: p[0], z: p[1], u: B.door.u, b: B.i });
    }
    // balkonlar + dükkânlar
    if (kind === 'apt') {
      for (const f of outers) {
        for (let i = 0; i < f.nb; i++) {
          if (f.used.has(i) || floors < 3 || R() > 0.42) continue;
          const u = (i + 0.5) * f.bw - f.width / 2, hw = f.bw / 2 - 0.25;
          for (let fl = 1; fl < floors; fl++) {
            const y = y0 + fl * FH;
            B.balconies.push({ face: f.k, u, hw, y, laundry: R() < 0.35 ? R.int(1, 1e6) : 0 });
            const q0 = at(f, u - hw, 0), q1 = at(f, u + hw, 1);
            box(Math.min(q0[0], q1[0]), y - 0.12, Math.min(q0[1], q1[1]), Math.max(q0[0], q1[0]), y + 0.85, Math.max(q0[1], q1[1]), 'k');
          }
        }
        // dükkân: kapı ve merdiven dışındaki en uzun boşluk
        let best = null, run = null;
        for (let i = 0; i <= f.nb; i++) {
          const ok = i < f.nb && !f.used.has(i) && i !== f.doorBay;
          if (ok) { run = run || { a: i, n: 0 }; run.n++; if (!best || run.n > best.n) best = { ...run }; } else run = null;
        }
        if (best && best.n >= 2 && R() < 0.85) {
          const n = Math.min(best.n, 3);
          const u = (best.a + n / 2) * f.bw - f.width / 2, hw = n * f.bw / 2 - 0.15;
          B.shops.push({ face: f.k, u, hw, sign: R.int(0, 15), color: R.int(0, 5) });
          const q0 = at(f, u - hw, 0), q1 = at(f, u + hw, 1.25);
          box(Math.min(q0[0], q1[0]), 2.45, Math.min(q0[1], q1[1]), Math.max(q0[0], q1[0]), 2.7, Math.max(q0[1], q1[1]), 't');
        }
      }
    }
    // çatı korkuluğu
    const pw = 0.3, ph = y1 + 0.45;
    box(B.x - w / 2, y1, B.z - d / 2, B.x + w / 2, ph, B.z - d / 2 + pw, 'p');
    box(B.x - w / 2, y1, B.z + d / 2 - pw, B.x + w / 2, ph, B.z + d / 2, 'p');
    box(B.x - w / 2, y1, B.z - d / 2, B.x - w / 2 + pw, ph, B.z + d / 2, 'p');
    box(B.x + w / 2 - pw, y1, B.z - d / 2, B.x + w / 2, ph, B.z + d / 2, 'p');
    // çatı eşyaları
    const placed = [];
    const put = (t, ow, od, oh) => {
      const mx = w / 2 - 2.6 - ow / 2, mz = d / 2 - 2.6 - od / 2;
      if (mx <= 0 || mz <= 0) return;
      for (let k = 0; k < 12; k++) {
        const ox = B.x + R.range(-mx, mx), oz = B.z + R.range(-mz, mz);
        if (placed.some((q) => Math.abs(q.x - ox) < (q.w + ow) / 2 + 0.7 && Math.abs(q.z - oz) < (q.d + od) / 2 + 0.7)) continue;
        const o = { t, x: ox, z: oz, w: ow, d: od, h: oh, y: y1 };
        placed.push(o); B.roof.push(o);
        box(ox - ow / 2, y1, oz - od / 2, ox + ow / 2, y1 + oh, oz + od / 2, 'r');
        return;
      }
    };
    if (floors > 1) put('hut', 3, 2.6, 2.4);
    const extra = Math.max(1, Math.round(w * d / 95));
    const DIM = { solar: [2, 1.7, 1.5], tank: [1.7, 1.7, 1.7], ac: [1.4, 0.8, 1], chim: [0.8, 0.8, 1.7], coop: [2.2, 1.4, 1.5] };
    for (let k = 0; k < extra; k++) { const t = R.pick(['solar', 'solar', 'tank', 'ac', 'chim', 'coop']); put(t, ...DIM[t]); }
    for (let k = 0; k < 2; k++) if (R() < 0.7) B.roof.push({ t: 'dish', x: B.x + (R() < 0.5 ? -1 : 1) * (w / 2 - 0.7), z: B.z + R.range(-d / 2 + 2, d / 2 - 2), y: y1, rot: R.range(0, 6.28) });
    C.buildings.push(B); b.blds.push(B.i);
    return B;
  };

  for (const b of C.blocks) {
    if (b.kind === 'apt') {
      const v = R.int(0, 3), fl = () => R.int(3, 7);
      if (v === 0 || v === 3) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) addBuilding(b, sx * 10.5, sz * 10.5, 17, 17, fl());
      else if (v === 1) { addBuilding(b, 0, -11, 38, 16, fl()); addBuilding(b, -10.5, 10.5, 17, 17, fl()); addBuilding(b, 10.5, 10.5, 17, 17, fl()); }
      else { addBuilding(b, -11, 0, 16, 38, fl()); addBuilding(b, 10.5, -10.5, 17, 17, fl()); addBuilding(b, 10.5, 10.5, 17, 17, fl()); }
    } else if (b.kind === 'park') {
      addBuilding(b, 0, -13, 13, 12, 1, 'cafe');
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2, rr = 13 + (k % 3) * 1.8;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        if (z < -5 && Math.abs(x) < 9) continue;
        C.trees.push({ x: b.x + x, z: b.z + z, s: R.range(1.1, 1.7), k: R.int(0, 1) });
      }
      C.props.push({ t: 'fountain', x: b.x, z: b.z + 3 }, { t: 'kamelya', x: b.x - 9, z: b.z + 6 }, { t: 'slide', x: b.x + 9, z: b.z + 6 }, { t: 'bench', x: b.x - 4, z: b.z + 10, r: 0 }, { t: 'bench', x: b.x + 4, z: b.z + 10, r: 0 }, { t: 'bench', x: b.x - 6, z: b.z - 2, r: Math.PI / 2 }, { t: 'bench', x: b.x + 6, z: b.z - 2, r: -Math.PI / 2 });
      box(b.x - 2.6, 0, b.z + 0.4, b.x + 2.6, 0.75, b.z + 5.6, 'o');
      box(b.x - 11.2, 2.7, b.z + 3.8, b.x - 6.8, 3.3, b.z + 8.2, 'o');
    } else if (b.kind === 'okul') {
      addBuilding(b, 0, -11.5, 38, 15, 4, 'okul');
      C.props.push({ t: 'flag', x: b.x, z: b.z + 1 }, { t: 'hoop', x: b.x - 15, z: b.z + 9, r: Math.PI / 2 }, { t: 'hoop', x: b.x + 15, z: b.z + 9, r: -Math.PI / 2 }, { t: 'court', x: b.x, z: b.z + 9, w: 32, d: 15 });
      for (const x of [-17, -9, 9, 17]) C.trees.push({ x: b.x + x, z: b.z - 1.4, s: 1.05, k: 0 });
    } else if (b.kind === 'pazar') {
      addBuilding(b, 0, 12.5, 38, 13, 3);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
        const x = b.x - 14.4 + c * 7.2, z = b.z - 15 + r * 7;
        C.props.push({ t: 'stall', x, z, c: (r * 5 + c) % 6 });
        box(x - 2.6, 2.35, z - 1.9, x + 2.6, 2.6, z + 1.9, 't');
      }
    } else if (b.kind === 'saha') {
      addBuilding(b, -12, -13, 14, 12, 2, 'cafe');
      C.props.push({ t: 'pitch', x: b.x + 2, z: b.z + 6, w: 32, d: 22 });
      for (const [x, z] of [[-14, -5], [18, -5], [-14, 17], [18, 17]]) C.props.push({ t: 'flood', x: b.x + x, z: b.z + z });
      for (const x of [2, 8, 14]) C.trees.push({ x: b.x + x, z: b.z - 13, s: 1.35, k: 1 });
    }
    // kaldırım ağaçları ve lambalar
    for (let s = 0; s < 4; s++) for (let q = 0; q < 3; q++) {
      const u = s + 0.2 + q * 0.3;
      const [x, z] = ringPoint(b, u, 22.3);
      if (q === 1) C.lamps.push({ x, z, r: s }); else if (R() < 0.72) C.trees.push({ x, z, s: R.range(0.75, 1.05), k: R.int(0, 1) });
    }
  }

  // arabalar
  const mk = (x, z, half, r, dir, n, v) => {
    const L = { x, z, half, r, dir, v, len: 8 * (half - r) + 2 * Math.PI * r };
    const li = C.loops.length;
    C.loops.push(L);
    for (let k = 0; k < n; k++) {
      const t = R() < 0.18 ? 2 : R.pick([0, 0, 1, 1, 3, 4]);
      C.cars.push({ i: C.cars.length, loop: li, type: t, color: t === 2 ? '#f5b81c' : t === 3 ? R.pick(['#f0f0ea', '#4f8fc0']) : R.pick(CARC), s0: L.len * (k + R.range(-0.18, 0.18)) / n });
    }
  };
  for (const b of C.blocks) mk(b.x, b.z, 25.5, 4, 1, R.int(3, 4), R.range(7.5, 10));
  mk(0, 0, 114.5, 6, -1, 13, 11);

  // çarpışma ızgarası
  const G = 8, GN = Math.ceil((HALF * 2 + 16) / G), grid = Array.from({ length: GN * GN }, () => []);
  const gi = (v) => clamp(Math.floor((v + HALF + 8) / G), 0, GN - 1);
  C.boxes.forEach((q) => { for (let a = gi(q.x0); a <= gi(q.x1); a++) for (let c = gi(q.z0); c <= gi(q.z1); c++) grid[c * GN + a].push(q); });

  C.near = (x, z, r, out) => {
    out.length = 0;
    const a0 = gi(x - r), a1 = gi(x + r), c0 = gi(z - r), c1 = gi(z + r);
    for (let c = c0; c <= c1; c++) for (let a = a0; a <= a1; a++) for (const q of grid[c * GN + a]) if (q.x1 > x - r && q.x0 < x + r && q.z1 > z - r && q.z0 < z + r && !out.includes(q)) out.push(q);
    return out;
  };
  C.hitPoint = (x, y, z) => {
    for (const q of grid[gi(z) * GN + gi(x)]) if (x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1 && z > q.z0 && z < q.z1) return q;
    return null;
  };
  C.blockAt = (x, z) => {
    for (const b of C.blocks) if (Math.abs(x - b.x) <= BLOCK / 2 && Math.abs(z - b.z) <= BLOCK / 2) return b;
    return null;
  };
  C.groundY = (x, z) => (C.blockAt(x, z) ? CURB : 0);
  C.ray = (ox, oy, oz, dx, dy, dz, max) => {
    let best = max, hit = null, ax = 0, sg = 0;
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    for (const q of C.boxes) {
      let a = (q.x0 - ox) * ix, b = (q.x1 - ox) * ix; let lo = Math.min(a, b), hi = Math.max(a, b), axis = 0;
      a = (q.y0 - oy) * iy; b = (q.y1 - oy) * iy; let l = Math.min(a, b), h = Math.max(a, b);
      if (l > lo) { lo = l; axis = 1; } if (h < hi) hi = h;
      if (lo > hi) continue;
      a = (q.z0 - oz) * iz; b = (q.z1 - oz) * iz; l = Math.min(a, b); h = Math.max(a, b);
      if (l > lo) { lo = l; axis = 2; } if (h < hi) hi = h;
      if (lo > hi || lo < 0 || lo >= best) continue;
      best = lo; hit = q; ax = axis; sg = axis === 0 ? -Math.sign(dx) : axis === 1 ? -Math.sign(dy) : -Math.sign(dz);
    }
    if (dy < 0) { const t = -oy / dy; if (t < best) { best = t; hit = { tag: 'g' }; ax = 1; sg = 1; } }
    return hit ? { t: best, q: hit, n: [ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0] } : null;
  };
  // yola en yakın şerit noktası
  const samples = C.loops.map((L) => { const a = [], o = {}; for (let s = 0; s < L.len; s += 1.5) { loopPoint(L, s, o); a.push([o.x, o.z, s]); } return a; });
  C.nearestLane = (x, z) => {
    let bd = 1e9, bl = 0, bp = null;
    samples.forEach((a, li) => { for (const p of a) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; bl = li; bp = p; } } });
    return { loop: bl, x: bp[0], z: bp[1], s: bp[2] };
  };
  // çatıda boş bir nokta
  C.roofSpot = (rand) => {
    for (let k = 0; k < 40; k++) {
      const B = C.buildings[Math.floor(rand() * C.buildings.length)];
      if (B.floors < 3) continue;
      const x = B.x + (rand() * 2 - 1) * (B.w / 2 - 1.5), z = B.z + (rand() * 2 - 1) * (B.d / 2 - 1.5);
      if (!C.hitPoint(x, B.y1 + 0.3, z) && !C.hitPoint(x + 0.4, B.y1 + 0.3, z) && !C.hitPoint(x - 0.4, B.y1 + 0.3, z)) return { x, y: B.y1, z, b: B };
    }
    const B = C.buildings[0];
    return { x: B.x - B.w / 2 + 1.5, y: B.y1, z: B.z - B.d / 2 + 1.5, b: B };
  };
  return C;
}

// ---------- hareket ayakları (leg): konum = f(zaman) ----------
export function prepLeg(l) {
  const p = l.p, c = [0];
  for (let i = 3; i < p.length; i += 3) c.push(c[c.length - 1] + Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]));
  l.c = c; l.L = c[c.length - 1]; l.T = l.v > 0 ? l.L / l.v : 0;
  return l;
}
// l: {m: kip, t: başlangıç, v: hız, p: [x,y,z,...], f: son bakış yönü, g: sonunda kaybol}
export function legAt(l, t, out) {
  const p = l.p, a = t - l.t;
  out.m = l.m; out.hid = false;
  if (a <= 0 || p.length < 6 || l.v <= 0) {
    out.x = p[0]; out.y = p[1]; out.z = p[2]; out.mv = 0; out.d = 0;
    out.yaw = l.f ?? (p.length >= 6 ? Math.atan2(p[0] - p[3], p[2] - p[5]) : 0);
    if (a < 0 && l.g) out.hid = true;
    return out;
  }
  let d = a * l.v;
  const n = l.c.length;
  if (d >= l.L) {
    const k = p.length - 3;
    out.x = p[k]; out.y = p[k + 1]; out.z = p[k + 2]; out.mv = 0; out.d = l.L;
    out.yaw = l.f ?? Math.atan2(p[k - 3] - p[k], p[k - 1] - p[k + 2]);
    if (l.g) out.hid = true;
    return out;
  }
  let i = 1;
  while (i < n - 1 && l.c[i] < d) i++;
  const seg = l.c[i] - l.c[i - 1] || 1e-6, f = (d - l.c[i - 1]) / seg, k = i * 3;
  out.x = p[k - 3] + (p[k] - p[k - 3]) * f; out.y = p[k - 2] + (p[k + 1] - p[k - 2]) * f; out.z = p[k - 1] + (p[k + 2] - p[k - 1]) * f;
  out.yaw = Math.atan2(p[k - 3] - p[k], p[k - 1] - p[k + 2]); out.mv = 1; out.d = d;
  return out;
}

// yabani güvercin: 0 tüner, 1 uçar, 2 yok
export function botAt(l, t, out) {
  if (l.k === 2) { out.hid = true; return out; }
  out.hid = false;
  if (l.k === 0) { out.x = l.a[0]; out.y = l.a[1]; out.z = l.a[2]; out.yaw = l.f; out.fly = false; out.pitch = 0; return out; }
  const q = clamp((t - l.t) / l.T, 0, 1), e = q * q * (3 - 2 * q);
  const dx = l.b[0] - l.a[0], dz = l.b[2] - l.a[2], len = Math.hypot(dx, dz) || 1, s = Math.sin(Math.PI * e);
  const pos = (k, o) => { const sn = Math.sin(Math.PI * k); o[0] = l.a[0] + dx * k - dz / len * sn * l.c; o[2] = l.a[2] + dz * k + dx / len * sn * l.c; o[1] = l.a[1] + (l.b[1] - l.a[1]) * k + l.h * Math.pow(Math.max(sn, 0), 0.55); };
  const o = botAt.o, w = botAt.w;
  pos(e, o); pos(Math.min(1, e + 0.01), w);
  out.x = o[0]; out.y = o[1]; out.z = o[2]; out.fly = q < 1;
  out.yaw = q > 0.985 ? l.f : Math.atan2(o[0] - w[0], o[2] - w[2]);
  out.pitch = clamp(Math.atan2(w[1] - o[1], Math.hypot(w[0] - o[0], w[2] - o[2]) + 1e-6), -0.9, 0.9) * (s > 0.02 ? 1 : 0);
  return out;
}
botAt.o = [0, 0, 0]; botAt.w = [0, 0, 0];
