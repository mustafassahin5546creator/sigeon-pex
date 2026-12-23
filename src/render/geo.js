// Köşe renkli geometri birleştirici: çok parça → tek çizim çağrısı
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();

export class Geo {
  constructor() { this.parts = []; }

  add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.attributes.position.count, a = new Float32Array(n * 3), p = g.attributes.position;
    if (typeof color === 'function') {
      for (let i = 0; i < n; i++) { C.set(color(p.getX(i), p.getY(i), p.getZ(i))); a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; }
    } else { C.set(color); for (let i = 0; i < n; i++) { a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; } }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz)));
    this.parts.push(g);
    return this;
  }
  box(color, w, h, d, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(color, r0, r1, h, x, y, z, rx, ry, rz, n = 10) { return this.add(new THREE.CylinderGeometry(r0, r1, h, n), color, x, y, z, rx, ry, rz); }
  sph(color, r, x, y, z, sx = 1, sy = sx, sz = sx, n = 12, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.SphereGeometry(r, n, Math.max(5, Math.round(n * 0.7))), color, x, y, z, rx, ry, rz, sx, sy, sz); }
  cone(color, r, h, x, y, z, rx, ry, rz, n = 8) { return this.add(new THREE.ConeGeometry(r, h, n), color, x, y, z, rx, ry, rz); }
  tor(color, r, t, x, y, z, rx, ry, rz, arc = Math.PI * 2, n = 16) { return this.add(new THREE.TorusGeometry(r, t, 6, n, arc), color, x, y, z, rx, ry, rz); }
  shape(color, pts, depth, x, y, z, rx, ry, rz) {
    const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    return this.add(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }), color, x, y, z, rx, ry, rz);
  }
  build() {
    if (!this.parts.length) return new THREE.BufferGeometry();
    const g = mergeGeometries(this.parts, false);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

export const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });
export const vmat2 = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

export function canvas(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h);
  return c;
}
export function tex(w, h, fn, repeat = true, aniso = 4) {
  const t = new THREE.CanvasTexture(canvas(w, h, fn));
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export function noise(g, w, h, n, a, dark = '0,0,0', light = '255,255,255') {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? dark : light},${Math.random() * a})`; const s = 1 + Math.random() * 3; g.fillRect(Math.random() * w, Math.random() * h, s, s); }
}
