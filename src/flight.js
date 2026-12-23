// Güvercinin kendi fiziği: çatıda yürüme, atlayıp süzülme, boşlukla yükselme, ctrl ile alçalma
import { BOUND, CEIL } from '../shared/city.js';
import { clamp, F_FLY, F_FAST, F_WALK, F_BRAKE, F_GROUND } from '../shared/util.js';

const HR = 0.24, HH = 0.5, STEP = 0.62;
export const near = []; // çevredeki kutular (kedi de kullanır)

export class Flight {
  constructor(city) { this.city = city; this.pos = [0, 30, 0]; this.vel = [0, 0, 0]; this.fly = true; this.ground = false; this.flags = 0; this.landed = 0; this.jump = 0; }
  reset(p, fly = false, up = 0) { this.pos = [...p]; this.vel = [0, up, 0]; this.fly = fly; this.ground = false; this.landed = 0; this.grace = fly ? 0.5 : 0; }

  hit(b) { const p = this.pos; return p[0] + HR > b.x0 && p[0] - HR < b.x1 && p[1] + HH > b.y0 && p[1] < b.y1 && p[2] + HR > b.z0 && p[2] - HR < b.z1; }
  freeAt(y) { const p = this.pos, o = p[1]; p[1] = y; let ok = true; for (const b of near) if (this.hit(b)) { ok = false; break; } p[1] = o; return ok; }

  move(ax, d) {
    const p = this.pos, v = this.vel; p[ax] += d;
    for (const b of near) {
      if (!this.hit(b)) continue;
      if (ax !== 1) {
        const up = b.y1 - p[1];
        if (up > 0 && up <= STEP && v[1] < 3 && this.freeAt(b.y1 + 0.001)) { p[1] = b.y1 + 0.001; if (v[1] < 0) v[1] = 0; continue; }
        const lo = ax ? b.z0 : b.x0, hi = ax ? b.z1 : b.x1;
        p[ax] = d > 0 ? lo - HR - 1e-3 : hi + HR + 1e-3; v[ax] = 0;
      } else if (d <= 0) { p[1] = b.y1; this.landed = Math.max(0.01, -v[1]); if (this.fly && !this.up) this.fly = false; v[1] = Math.max(0, v[1]); } else { p[1] = b.y0 - HH - 1e-3; v[1] = Math.min(0, v[1]); }
    }
  }

  step(dt, k, yaw, pitch, slow) {
    const n = Math.max(1, Math.ceil(dt / (1 / 120))); this.landed = 0; this.took = false;
    for (let i = 0; i < n; i++) this.sub(dt / n, k, yaw, pitch, slow);
    const sp = Math.hypot(this.vel[0], this.vel[2]);
    this.flags = (this.fly ? F_FLY : F_WALK) | (k.fast && this.fly && k.f ? F_FAST : 0) | (k.b && this.fly ? F_BRAKE : 0) | (this.ground ? F_GROUND : 0); this.speed = sp;
  }

  sub(dt, k, yaw, pitch, slow) {
    const p = this.pos, v = this.vel, c = this.city, sy = Math.sin(yaw), cy = Math.cos(yaw);
    if (this.grace > 0) this.grace -= dt;
    this.up = k.up;
    const ix = (k.r ? 1 : 0) - (k.l ? 1 : 0), iz = (k.f ? 1 : 0) - (k.b ? 1 : 0);
    if (this.fly) {
      const cp = Math.cos(pitch), fx = -sy * cp, fy = Math.sin(pitch), fz = -cy * cp;
      let sp = k.b ? 1.2 : k.f ? (k.fast ? 21 : 15) : 8.5; if (slow) sp *= 0.6;
      let tx = fx * sp + cy * ix * 6.5, ty = fy * sp, tz = fz * sp - sy * ix * 6.5;
      if (k.up) ty = Math.max(ty * 0.5, 0) + 8.5; else if (k.down) ty = Math.min(ty * 0.5, 0) - 10; else if (!k.b) ty -= 0.5;
      const a = 1 - Math.exp(-(k.b ? 3.6 : 2.7) * dt); v[0] += (tx - v[0]) * a; v[1] += (ty - v[1]) * a * 1.15; v[2] += (tz - v[2]) * a;
      if (p[1] > CEIL - 6) v[1] = Math.min(v[1], (CEIL - p[1]) * 0.8);
    } else {
      const l = Math.hypot(ix, iz) || 1, sp = (k.fast ? 6 : 3.6) * (slow ? 0.6 : 1), tx = (cy * ix - sy * iz) / l * sp, tz = (-sy * ix - cy * iz) / l * sp, a = 1 - Math.exp(-14 * dt);
      v[0] += (tx - v[0]) * a; v[2] += (tz - v[2]) * a; v[1] -= 18 * dt;
      if (k.up) { this.fly = true; this.took = true; v[1] = 6.5; v[0] += -sy * 3; v[2] += -cy * 3; }
    }
    // mahalle sınırı: yumuşak geri itme
    for (const ax of [0, 2]) { const o = Math.abs(p[ax]) - (BOUND - 4); if (o > 0) v[ax] -= Math.sign(p[ax]) * o * 14 * dt * 4; }
    const m = Math.hypot(v[0], v[1], v[2]) * dt + 1; c.near(p[0], p[2], m + HR, near);
    this.move(0, v[0] * dt); this.move(2, v[2] * dt); this.move(1, v[1] * dt);
    p[0] = clamp(p[0], -BOUND, BOUND); p[2] = clamp(p[2], -BOUND, BOUND);
    const g = c.groundY(p[0], p[2]);
    this.ground = p[1] <= g + 0.03 && !(this.grace > 0);
    if (p[1] < g) { p[1] = g; if (v[1] < 0) v[1] = 0; }
    if (!this.fly && !this.ground) { // çatının kenarından aşağı: uçuş başlar
      p[1] -= 0.12; let sup = false; for (const b of near) if (this.hit(b)) { sup = true; break; } p[1] += 0.12;
      if (!sup) { this.fly = true; this.took = true; }
    }
  }
}
