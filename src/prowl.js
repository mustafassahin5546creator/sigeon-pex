// Kedinin kendi fiziği: yürüme, koşma, zıplama, duvara tırmanma, eğilme ve jetpack
import { BOUND, CEIL } from '../shared/city.js';
import { clamp, F_WALK, F_FAST, K_JET, K_DUCK, K_CLIMB, JET_T } from '../shared/util.js';
import { Flight, near } from './flight.js';

export class Prowl extends Flight {
  constructor(city) { super(city); this.hasJet = false; this.fuel = JET_T; }
  reset(p) { super.reset(p, false, 0); this.on = true; this.air = 0; this.climb = false; this.jet = false; this.duck = false; this.held = true; this.fuel = JET_T; this.fast = false; }

  step(dt, k, yaw, pitch, slow, arch) {
    const n = Math.max(1, Math.ceil(dt / (1 / 120))); this.landed = 0; this.took = false; this.arch = arch;
    for (let i = 0; i < n; i++) this.sub(dt / n, k, yaw, pitch, slow);
    if (!this.jet) this.fuel = Math.min(JET_T, this.fuel + dt); // uçmadığı sürece depo dolar
    this.speed = Math.hypot(this.vel[0], this.vel[2]); this.fast = !!k.fast && this.on && this.speed > 5;
    this.flags = (this.on ? F_WALK : 0) | (this.fast ? F_FAST : 0) | (this.jet ? K_JET : 0) | (this.duck ? K_DUCK : 0) | (this.climb ? K_CLIMB : 0);
  }

  sub(dt, k, yaw, pitch, slow) {
    const p = this.pos, v = this.vel, c = this.city, sy = Math.sin(yaw), cy = Math.cos(yaw), ix = (k.r ? 1 : 0) - (k.l ? 1 : 0), iz = (k.f ? 1 : 0) - (k.b ? 1 : 0), l = Math.hypot(ix, iz) || 1;
    const wx = (cy * ix - sy * iz) / l, wz = (-sy * ix - cy * iz) / l;
    this.duck = !!k.down && this.on; if (!k.up) this.held = false;
    let sp = this.duck ? 1.7 : k.fast ? 8.4 : 4.6; if (this.arch) sp = Math.min(sp, 1.8); if (slow) sp *= 0.5; if (this.jet) sp = k.fast ? 14 : 10.5;
    const a = 1 - Math.exp(-(this.on ? 13 : this.jet ? 3.5 : 4) * dt), mv = ix || iz ? 1 : 0; v[0] += (wx * sp * mv - v[0]) * a; v[2] += (wz * sp * mv - v[2]) * a;

    // Boşluk: yerdeyken zıpla, duvara dayalıyken tırman, havada basılı tutunca jetpack
    this.air = this.on ? 0 : this.air + dt;
    const jump = k.up && this.on && !this.held && !this.arch;
    if (jump) { v[1] = 7.4; this.on = false; this.held = true; this.took = true; this.air = 0; v[0] += wx * mv * 1.2; v[2] += wz * mv * 1.2; }
    this.jet = !!(this.hasJet && k.up && !this.on && !this.climb && this.fuel > 0 && (this.jet || this.air > 0.24));
    if (this.jet) { // baktığın yöne uçar: aşağı bakınca süzülür
      this.fuel = Math.max(0, this.fuel - dt); let ty = clamp(5.4 + Math.sin(pitch) * 14, -6, 9.5); if (p[1] > CEIL - 6) ty = Math.min(ty, (CEIL - p[1]) * 0.8); v[1] += (ty - v[1]) * (1 - Math.exp(-4.5 * dt));
    } else if (this.climb) v[1] = 5; else v[1] = Math.max(v[1] - 19 * dt, -26);

    for (const ax of [0, 2]) { const o = Math.abs(p[ax]) - (BOUND - 1.5); if (o > 0) v[ax] -= Math.sign(p[ax]) * o * 60 * dt; }
    c.near(p[0], p[2], Math.hypot(v[0], v[1], v[2]) * dt + 1.3, near);
    // balkon ve tenteye yalnızca üstten konulur, alttan geçilir
    for (let i = near.length - 1; i >= 0; i--) if ((near[i].tag === 'k' || near[i].tag === 't') && p[1] < near[i].y1 - 0.08) near.splice(i, 1);
    const px = p[0], pz = p[2], ex = v[0], ez = v[2];
    this.move(0, v[0] * dt); this.move(2, v[2] * dt);
    const wall = (mv && wx && !v[0] && ex) || (mv && wz && !v[2] && ez), was = this.climb;
    this.climb = !!(k.up && wall && !this.arch && (was || this.air > 0.08));
    if (was && !this.climb && k.up && mv) { v[1] = Math.min(v[1], 3.4); this.held = true; } // tepeye vardı
    this.move(1, v[1] * dt); void px; void pz;
    p[0] = clamp(p[0], -BOUND, BOUND); p[2] = clamp(p[2], -BOUND, BOUND);
    const g = c.groundY(p[0], p[2]), fall = v[1];
    let on = p[1] <= g + 0.02 && v[1] <= 0.01; if (p[1] < g) { if (!this.on && fall < -4) this.landed = -fall; p[1] = g; }
    if (!on && v[1] <= 0.01 && !this.climb) { p[1] -= 0.06; for (const b of near) if (this.hit(b)) { on = true; break; } p[1] += 0.06; }
    if (on) { v[1] = Math.max(v[1], 0); this.jet = false; if (!this.on) this.held = this.held || k.up; }
    this.on = on;
  }
}
