// public/icon.svg dosyasını ek paket kurmadan PNG'ye çevirir (yalnızca o dosyada kullanılan şekiller)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function flat(d) { // yol → çokgenler
  const t = d.match(/[a-zA-Z]|-?\d*\.?\d+/g), polys = []; let i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0, lx = 0, ly = 0, p = null; const n = () => parseFloat(t[i++]);
  const cub = (a, b, e, f, g, h) => { for (let k = 1; k <= 16; k++) { const u = k / 16, v = 1 - u; p.push([v * v * v * x + 3 * v * v * u * a + 3 * v * u * u * e + u * u * u * g, v * v * v * y + 3 * v * v * u * b + 3 * v * u * u * f + u * u * u * h]); } lx = e; ly = f; x = g; y = h; };
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) c = t[i++]; const r = c === c.toLowerCase(), X = r ? x : 0, Y = r ? y : 0;
    switch (c.toLowerCase()) {
      case 'm': x = X + n(); y = Y + n(); sx = x; sy = y; p = [[x, y]]; polys.push(p); c = r ? 'l' : 'L'; lx = x; ly = y; break;
      case 'l': x = X + n(); y = Y + n(); p.push([x, y]); lx = x; ly = y; break;
      case 'h': x = X + n(); p.push([x, y]); lx = x; ly = y; break;
      case 'v': y = Y + n(); p.push([x, y]); lx = x; ly = y; break;
      case 'c': cub(X + n(), Y + n(), X + n(), Y + n(), X + n(), Y + n()); break;
      case 's': cub(2 * x - lx, 2 * y - ly, X + n(), Y + n(), X + n(), Y + n()); break;
      case 'a': { const R = n(); i += 4; const ex = X + n(), ey = Y + n(), k = R * 0.5523, up = ey < y; if (up) cub(x, y - k, ex - k, ey, ex, ey); else cub(x + k, y, ex, ey - k, ex, ey); break; } // çeyrek köşe
      case 'z': x = sx; y = sy; break;
      default: throw new Error('ikon: ' + c);
    }
  }
  return polys;
}
const round = (x, y, w, h, r) => { const p = []; for (const [cx, cy, a] of [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]]) for (let k = 0; k <= 16; k++) { const q = (a + k * 90 / 16) * Math.PI / 180; p.push([cx + Math.cos(q) * r, cy + Math.sin(q) * r]); } return [p]; };

export function makeIcon(size = 512) {
  const svg = fs.readFileSync(path.resolve(import.meta.dirname, '../public/icon.svg'), 'utf8'), at = (s, k) => s.match(new RegExp(`\\s${k}="([^"]+)"`))?.[1], shapes = [];
  for (const [s, tag] of [...svg.matchAll(/<(rect|path|circle)[^>]*>/g)].map((m) => [m[0], m[1]])) {
    if (tag === 'path') shapes.push([flat(at(s, 'd')), at(s, 'fill')]);
    if (tag === 'circle') { const r = +at(s, 'r'); shapes.push([round(+at(s, 'cx') - r, +at(s, 'cy') - r, 2 * r, 2 * r, r), at(s, 'fill')]); }
    if (tag === 'rect') { const [x, y, w, h, r, b] = ['x', 'y', 'width', 'height', 'rx', 'stroke-width'].map((k) => +at(s, k)); shapes.push([round(x - b / 2, y - b / 2, w + b, h + b, r + b / 2), at(s, 'stroke')], [round(x + b / 2, y + b / 2, w - b, h - b, r - b / 2), at(s, 'fill')]); }
  }
  const S = 4, W = size * S, f = W / 64, acc = new Float32Array(size * size * 4), px = new Uint8Array(W * W * 4);
  for (const [polys, col] of shapes) {
    const rgb = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16));
    for (let y = 0; y < W; y++) {
      const Y = (y + 0.5) / f, xs = []; for (const p of polys) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if ((a[1] <= Y) !== (b[1] <= Y)) xs.push(a[0] + (Y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, Math.ceil(xs[i] * f - 0.5)); x < Math.min(W, xs[i + 1] * f - 0.5); x++) { const o = (y * W + x) * 4; px[o] = rgb[0]; px[o + 1] = rgb[1]; px[o + 2] = rgb[2]; px[o + 3] = 255; }
    }
  }
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, q = ((y >> 2) * size + (x >> 2)) * 4; if (px[o + 3]) { for (let k = 0; k < 3; k++) acc[q + k] += px[o + k]; acc[q + 3]++; } }
  const raw = Buffer.alloc((size * 4 + 1) * size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const q = (y * size + x) * 4, o = y * (size * 4 + 1) + 1 + x * 4, n = acc[q + 3]; if (n) { for (let k = 0; k < 3; k++) raw[o + k] = acc[q + k] / n; raw[o + 3] = n * 255 / 16; } }
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), h = Buffer.alloc(4), c = Buffer.alloc(4); h.writeUInt32BE(d.length); c.writeUInt32BE(zlib.crc32(b)); return Buffer.concat([h, b, c]); }, ih = Buffer.alloc(13); ih.writeUInt32BE(size, 0); ih.writeUInt32BE(size, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
