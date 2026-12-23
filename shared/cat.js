// Kedi kuralları: tırmık, görünmezlik, kabarma, anne, veteriner ve eve götürülme. GameCore'a eklenir (core.js sonu).
import { CAR_TYPES, CURB, RING, ringPoint, ringU, ringRoute, ringDist, carAt, haltOffset, legAt, botAt } from './city.js';
import { XP, FREE, SLIP_G, K_DUCK, CLAW_CD, HIDE_ON, HIDE_OFF, ARCH_T, clamp, mod, r2, r3 } from './util.js';

const AIDS = 6, WALK = 0.75; // yardımcı sayısı, kedinin yürüdüğü halkanın kaldırım ortasından uzaklığı
const v2 = (a) => a.map(r2);
const turn = (from, to) => (mod(to - from, 4) <= 2 ? 1 : -1);

export const catRules = {
  // ---------- kurulum ----------
  initCats(n) {
    this.moms = this.city.blocks.map((b) => ({ i: b.i, b, st: 'in', tok: 0, target: null, kid: null, throws: 0, tries: 0, leg: null }));
    this.aids = Array.from({ length: AIDS }, (_, i) => ({ i, busy: 0, tok: 0, leg: null }));
    this.cats = [];
    for (const M of this.moms) { const d = M.b.doors[0]; this.hideMan('m', M, [d.x, CURB, d.z]); }
    for (const A of this.aids) this.hideMan('h', A, [0, 0, 0]);
    for (let i = 0; i < n; i++) { const C = { i, b: this.city.blocks[Math.floor(this.rand() * 16)], st: 'walk', hp: 100, tok: 0, leg: null }; this.cats.push(C); this.catWander(C, true); }
  },
  hideMan(kind, n, p) { return this.setLeg(kind, n, { m: 0, t: this.time + 999, v: 1, p: [...p, ...p], g: 1 }); },
  nearDoor(b, u, min = 0) {
    let best = null, bd = 1e9;
    for (const d of b.doors) { const q = ringDist(d.u, u), w = q < min ? 50 - q : q; if (w < bd) { bd = w; best = d; } }
    return best;
  },
  // kaldırımdan yürüyüş yolu: bulunduğu yer → halka → hedef nokta
  walkPath(b, from, u, u2, to) {
    const pts = [...from];
    if (ringDist(u, u2) > 0.02) for (const q of ringRoute(b, u, u2, turn(u, u2))) pts.push(q[0], CURB, q[1]);
    if (to) pts.push(to[0], CURB, to[1]);
    if (pts.length < 6) pts.push(...from);
    return pts;
  },

  // ---------- mahalle kedisi (antrenman) ----------
  catWander(C, init) {
    const tok = ++C.tok, b = C.b, R = RING + WALK;
    C.st = 'walk';
    let from = null, u;
    if (C.leg && !init) { const o = legAt(C.leg, this.time, this.o); from = [o.x, o.y, o.z]; u = ringU(b, o.x, o.z, R); } else u = this.rand() * 4;
    const dir = this.rand() < 0.5 ? 1 : -1, u2 = mod(u + dir * (0.25 + this.rand() * 0.9), 4), pts = from ? [...from] : [];
    for (const q of ringRoute(b, u, u2, dir, R)) pts.push(q[0], CURB, q[1]);
    const l = this.setLeg('c', C, { m: 0, t: this.time, v: 1.5 + this.rand() * 0.6, p: pts });
    this.at(l.t + l.T + 3 + this.rand() * 5, () => { if (C.tok === tok) this.catWander(C); });
  },
  catFlee(C) {
    const tok = ++C.tok, b = C.b, R = RING + WALK, o = { ...legAt(C.leg, this.time, this.o) }, u = ringU(b, o.x, o.z, R), dir = this.rand() < 0.5 ? 1 : -1;
    C.st = 'flee';
    const pts = [o.x, o.y, o.z];
    for (const q of ringRoute(b, u, mod(u + dir * (0.8 + this.rand() * 0.6), 4), dir, R)) pts.push(q[0], CURB, q[1]);
    const l = this.setLeg('c', C, { m: 1, t: this.time + 0.12, v: 7.5, p: pts });
    this.at(l.t + l.T + 2, () => { if (C.tok === tok) this.catWander(C); });
  },
  // oyuncu uzakta doğduysa mahalle kedisi de o bloğa gelir, aramak gerekmez
  catNear(p) {
    const B = [...this.city.blocks].sort((a, b) => Math.hypot(a.x - p.pos[0], a.z - p.pos[2]) - Math.hypot(b.x - p.pos[0], b.z - p.pos[2]));
    this.cats.forEach((C, k) => {
      if (C.st !== 'walk') return;
      const o = legAt(C.leg, this.time, this.o);
      for (const q of this.players.values()) if (q.st === FREE && Math.hypot(q.pos[0] - o.x, q.pos[2] - o.z) < 55) return;
      C.b = B[k % B.length]; this.catWander(C, true);
    });
  },
  // yay gibi kabarır, rakibinin çevresinde yan yan döner
  catArch(C, foe) {
    const tok = ++C.tok, o = { ...legAt(C.leg, this.time, this.o) }, d = clamp(Math.hypot(o.x - foe[0], o.z - foe[2]), 1.5, 3), a0 = Math.atan2(o.z - foe[2], o.x - foe[0]), s = this.rand() < 0.5 ? 1 : -1, pts = [o.x, o.y, o.z];
    C.st = 'arch';
    for (let i = 1; i <= 8; i++) {
      const a = a0 + s * i * 0.16, x = foe[0] + Math.cos(a) * d, z = foe[2] + Math.sin(a) * d;
      if (!this.city.blockAt(x, z) || this.city.hitPoint(x, o.y + 0.3, z)) break;
      pts.push(x, o.y, z);
    }
    this.setLeg('c', C, pts.length > 3 ? { m: 3, t: this.time, v: 0.34, p: pts } : { m: 3, t: this.time, v: 0, p: pts, f: o.yaw });
    this.at(this.time + ARCH_T, () => { if (C.tok === tok) this.catWander(C); });
  },
  catHurt(C, dmg, p, cause, xp, kind) {
    C.hp -= dmg;
    if (C.hp > 0) { this.emit({ e: 'cathurt', i: C.i }); return false; }
    const tok = ++C.tok, o = legAt(C.leg, this.time, this.o), at = [o.x, o.y, o.z];
    C.st = 'dead';
    this.emit({ e: 'catdie', i: C.i, p: v2(at), y: r2(o.yaw), c: cause });
    this.setLeg('c', C, { m: 4, t: this.time + 999, v: 1, p: [...at, ...at], g: 1 });
    this.award(p, xp, kind);
    this.at(this.time + 12, () => { if (C.tok !== tok) return; C.hp = 100; C.b = this.city.blocks[Math.floor(this.rand() * 16)]; this.catWander(C, true); for (const q of this.players.values()) if (q.st === FREE) { C.st = 'walk'; this.catNear(q); break; } });
    return true;
  },

  // iki kedi kapıştı: 10 saniye kimse saldırmazsa düzelirler
  arch(A, B) {
    const T = r3(this.time + ARCH_T);
    this.emit({ e: 'arch', a: [A.k, A.q.i], b: [B.k, B.q.i], T });
    const pos = (X) => { if (X.k === 'P') return X.q.pos; const o = legAt(X.q.leg, this.time, this.o); return [o.x, o.y, o.z]; };
    if (B.k === 'C') this.catArch(B.q, pos(A));
    if (A.k === 'C') this.catArch(A.q, pos(B));
  },

  // ---------- her adım ----------
  catTick(now) {
    let cats = false;
    for (const p of this.players.values()) {
      if (!p.cat) continue;
      cats = true;
      const h = p.hide, duck = p.st === FREE && !!(p.flags & K_DUCK); let ch = false;
      if (h.s === 0 && duck) { h.s = 1; h.T = r3(now + HIDE_ON); ch = true; }
      else if (h.s === 1 && now >= h.T) { h.s = 2; h.T = r3(h.T + HIDE_OFF); ch = true; }
      else if (h.s === 2 && now >= h.T) { h.s = 0; h.T = 0; ch = true; }
      const hid = h.s === 1 && duck;
      if (ch || hid !== p.hid) { p.hid = hid; this.emit({ e: 'hide', i: p.i, s: h.s, T: h.T, h: hid ? 1 : 0 }); }
    }
    this.hasCat = cats;
    // yabani güvercinler gördükleri kediden kaçar, görünmez olandan kaçmaz
    if (cats && now > (this.scareT || 0)) {
      this.scareT = now + 0.2;
      for (const B of this.bots) {
        if (B.l.k !== 0 || B.scared === B.tok) continue;
        for (const p of this.players.values()) if (p.cat && p.st === FREE && !p.hid && Math.hypot(p.pos[0] - B.l.a[0], p.pos[1] - B.l.a[1], p.pos[2] - B.l.a[2]) < 4.6) {
          const tok = B.scared = B.tok; this.at(now + 0.35 + this.rand() * 0.3, () => { if (B.tok === tok) this.botFly(B); }); break;
        }
      }
    }
  },
  catSpot() {
    let best = null, bd = -1;
    for (let k = 0; k < 10; k++) {
      const b = this.city.blocks[Math.floor(this.rand() * 16)], u = this.rand() * 4, [x, z] = ringPoint(b, u);
      if (this.city.hitPoint(x, CURB + 0.3, z)) continue;
      let d = 60;
      for (const q of this.players.values()) if (q.st === FREE) d = Math.min(d, Math.hypot(q.pos[0] - x, q.pos[2] - z));
      if (d > bd) { bd = d; best = { x, y: CURB, z, b: { x: b.x, z: b.z } }; }
    }
    return best || { x: this.city.blocks[0].x + RING, y: CURB, z: this.city.blocks[0].z, b: this.city.blocks[0] };
  },

  // ---------- tırmık ----------
  claw(p, m) {
    const now = this.time;
    if (!p.cat || p.st !== FREE || now - p.lastClaw < CLAW_CD * 0.8) return;
    p.lastClaw = now; p.active = now;
    const yaw = Number.isFinite(m.y) ? m.y : p.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), P = p.pos, rt = clamp(+m.rt || now, now - 0.7, now);
    let best = null, bd = 1e9;
    const see = (x, y, z, reach, up, hit) => {
      const dx = x - P[0], dy = y - P[1], dz = z - P[2], d = Math.hypot(dx, dz);
      if (d > reach || Math.abs(dy) > up || (d > 0.45 && (dx * fx + dz * fz) / d < 0.2)) return;
      const w = d + Math.abs(dy) * 0.5; if (w >= bd) return;
      if (d > 0.3) { const l = Math.hypot(d, dy), r = this.city.ray(P[0], P[1] + 0.35, P[2], dx / l, dy / l, dz / l, l); if (r && r.t < l - 0.4 && r.q.tag !== 'g') return; }
      bd = w; best = { ...hit, p: v2([x, y, z]) };
    };
    for (const q of this.players.values()) if (q !== p && q.st === FREE && now >= q.safe) { const c = this.posAt(q, rt); see(c[0], c[1], c[2], 1.9, 1.5, { k: q.cat ? 'cat' : 'pig', q }); }
    for (const B of this.bots) { const o = botAt(B.l, now, this.o); if (!o.hid) see(o.x, o.y, o.z, 1.9, 1.5, { k: 'bot', B }); }
    for (const C of this.cats) if (C.st !== 'dead') { const o = legAt(C.leg, now, this.o); see(o.x, o.y, o.z, 1.8, 1.1, { k: 'npc', C }); }
    for (const [k, list] of [['kid', this.kids], ['ped', this.peds], ['mom', this.moms]]) for (const n of list) { const o = legAt(n.leg, now, this.o); if (!o.hid) see(o.x, o.y, o.z, 1.6, 0.9, { k, n, o: { ...o } }); }
    this.emit({ e: 'claw', i: p.i, k: best ? best.k : 'n', p: best ? best.p : undefined });
    if (!best) return;
    // tırmık kişinin hangi bacağına geldi
    const side = (o) => ((P[0] - o.x) * Math.cos(o.yaw) - (P[2] - o.z) * Math.sin(o.yaw) > 0 ? 1 : 0);
    if (best.k === 'pig') { p.kills++; this.die(best.q, 'claw', p.i); this.award(p, XP.claw, 'claw'); }
    else if (best.k === 'bot') { this.emit({ e: 'botdie', i: best.B.i, p: best.p }); this.botDie(best.B); this.award(p, XP.claw, 'claw'); }
    else if (best.k === 'cat') {
      const q = best.q; q.hp -= 20; q.hurtT = now;
      if (q.hp <= 0) { p.kills++; this.die(q, 'claw', p.i); this.award(p, XP.claw, 'claw'); }
      else { this.emit({ e: 'hurt', i: q.i, hp: Math.round(q.hp), b: p.i }); this.arch({ k: 'P', q: p }, { k: 'P', q }); }
    } else if (best.k === 'npc') { if (!this.catHurt(best.C, 20, p, 'claw', XP.claw, 'claw')) this.arch({ k: 'P', q: p }, { k: 'C', q: best.C }); }
    else if (best.k === 'ped') { if (best.n.leg.m !== 8) { this.pedOuch(best.n, best.o, side(best.o)); this.award(p, XP.scr, 'scr'); } }
    else if (best.k === 'kid') { if (best.n.st !== 'hurt' && best.n.leg.m !== 9) { if (this.kidHurt(best.n, p, best.o, side(best.o))) this.award(p, XP.scr, 'scr'); } }
    else if (best.k === 'mom' && now - (best.n.ouch || -9) > 3) { best.n.ouch = now; this.emit({ e: 'ouch', k: 'm', i: best.n.i }); this.award(p, XP.scr, 'scr'); }
  },

  // yetişkin tırmalandığı yeri tutup bağırır, sonra yoluna devam eder
  pedOuch(n, o, h) {
    const tok = ++n.tok, w = n.leg, d = w.v > 0 ? clamp((this.time - w.t) * w.v, 0, w.L) : 0, rest = [o.x, o.y, o.z];
    for (let i = 1; i < w.c.length; i++) if (w.c[i] > d + 0.3) rest.push(w.p[i * 3], w.p[i * 3 + 1], w.p[i * 3 + 2]);
    this.setLeg('p', n, { m: 8, t: this.time, v: 0, p: [o.x, o.y, o.z], f: o.yaw, h });
    this.at(this.time + 2.2, () => {
      if (n.tok !== tok) return;
      if (rest.length < 6) { const D = n.b.doors[n.door % n.b.doors.length]; rest.push(D.x, CURB, D.z); }
      const l = this.setLeg('p', n, { m: 0, t: this.time - 0.01, v: 1.5, p: rest, g: 1 });
      this.at(l.t + l.T, () => { if (n.tok === tok) this.pedOut(n); });
    });
  },

  // çocuk tırmalandığı yeri tutup ağlar, annesi koşarak gelir
  kidHurt(k, p, o, h) {
    const roof = k.st === 'roof';
    if (!roof && o.y > 0.6) return false; // merdivende: yetişemezsin
    if (k.held) this.release(k.held, 'rescue');
    const tok = ++k.tok;
    k.target = null; if (!roof) { k.st = 'hurt'; k.bld = null; }
    this.setLeg('k', k, { m: 9, t: this.time, v: 0, p: [o.x, o.y, o.z], f: o.yaw, h });
    this.momCome(k, p, o.x, o.z);
    this.at(this.time + (roof ? 3 : 24), () => { if (k.tok === tok) { if (roof) this.kidDown(k, tok, false); else this.kidWander(k); } });
    return true;
  },

  // ---------- anne ----------
  momCome(k, p, x, z) {
    const M = this.moms[k.b.i], b = k.b;
    M.target = p; M.kid = k;
    this.emit({ e: 'mom', m: M.i, k: k.i, i: p.i });
    if (M.st === 'home') { const tok = ++M.tok; M.st = 'out'; M.throws = 1; M.tries = 0; this.momHunt(M, tok); return; } // eve dönüyordu
    if (M.st !== 'in') { M.tries = 0; M.throws = Math.min(M.throws, 2); return; } // zaten dışarıda
    const tok = ++M.tok, u = ringU(b, x, z), d = this.nearDoor(b, u, 0.06), u2 = mod(u - turn(d.u, u) * 0.035, 4);
    M.st = 'out'; M.throws = 0; M.tries = 0;
    const l = this.setLeg('m', M, { m: 2, t: this.time, v: 7.2, p: this.walkPath(b, [d.x, CURB, d.z], d.u, u2, ringPoint(b, u2)) });
    this.at(l.t + l.T, () => { if (M.tok === tok) this.momHunt(M, tok); });
  },
  momSees(x, z, p) {
    const dx = p.pos[0] - x, dy = p.pos[1] + 0.3 - 1.7, dz = p.pos[2] - z, l = Math.hypot(dx, dy, dz) || 1, r = this.city.ray(x, 1.7, z, dx / l, dy / l, dz / l, l);
    return !r || r.t > l - 0.5;
  },
  momHunt(M, tok) {
    const p = M.target, now = this.time, o = { ...legAt(M.leg, now, this.o) }, ok = p && this.players.get(p.i) === p && p.st === FREE;
    if (!ok || M.throws >= 6 || M.tries >= 10 || Math.hypot(p.pos[0] - o.x, p.pos[2] - o.z) > 65) return this.momHome(M, tok, !ok);
    M.tries++;
    // kediyi gören en yakın kaldırım noktasına koşar
    const b = M.b, u = ringU(b, o.x, o.z), uc = ringU(b, p.pos[0], p.pos[2]);
    let best = null, bw = 1e9;
    for (const c of [u, uc, uc + 0.12, uc - 0.12, uc + 0.35, uc - 0.35, uc + 0.8, uc - 0.8]) {
      const [x, z] = c === u ? [o.x, o.z] : ringPoint(b, c), w = ringDist(u, c) * 6 + (this.momSees(x, z, p) ? 0 : 9) + Math.hypot(x - p.pos[0], z - p.pos[2]) / 14;
      if (w < bw) { bw = w; best = c; }
    }
    let wait = 0;
    if (ringDist(u, best) > 0.03) { const l = this.setLeg('m', M, { m: 2, t: now, v: 7.2, p: this.walkPath(b, [o.x, o.y, o.z], u, mod(best, 4)) }); wait = Math.min(l.T, 1.6); }
    this.at(now + wait + 0.03, () => {
      if (M.tok !== tok) return;
      const q = legAt(M.leg, this.time, this.o);
      if (this.players.get(p.i) === p && p.st === FREE && this.momSees(q.x, q.z, p)) this.momThrow(M, tok);
      else this.at(this.time + 0.35, () => { if (M.tok === tok) this.momHunt(M, tok); });
    });
  },
  momThrow(M, tok) {
    const p = M.target, q = { ...legAt(M.leg, this.time, this.o) };
    this.setLeg('m', M, { m: 5, t: this.time, v: 0, p: [q.x, q.y, q.z], f: Math.atan2(q.x - p.pos[0], q.z - p.pos[2]) });
    this.at(this.time + 0.55, () => {
      if (M.tok !== tok) return;
      if (this.players.get(p.i) === p && p.st === FREE) this.throwSlip([q.x, q.y + 1.65, q.z], p, { m: M.i });
      M.throws++;
      this.at(this.time + 0.7, () => { if (M.tok === tok) this.momHunt(M, tok); });
    });
  },
  momHome(M, tok, happy) {
    const o = legAt(M.leg, this.time, this.o), at = [o.x, o.y, o.z], k = M.kid, b = M.b;
    this.setLeg('m', M, { m: happy ? 6 : 4, t: this.time, v: 0, p: at });
    M.target = null; M.kid = null;
    if (k && k.st === 'hurt') {
      const kt = ++k.tok, q = this.kidPos(k);
      this.setLeg('k', k, { m: happy ? 6 : 4, t: this.time, v: 0, p: [q.x, q.y, q.z] });
      this.at(this.time + 2, () => { if (k.tok === kt) this.kidWander(k); });
    }
    this.at(this.time + 1.7, () => {
      if (M.tok !== tok) return;
      if (M.target) { M.throws = 2; M.tries = 0; return this.momHunt(M, tok); } // bu arada çocuk yine tırmalandı
      const u = ringU(b, at[0], at[2]), d = this.nearDoor(b, u);
      M.st = 'home';
      const l = this.setLeg('m', M, { m: 0, t: this.time, v: 2.4, p: this.walkPath(b, at, u, d.u, [d.x, d.z]) });
      this.at(l.t + l.T, () => {
        if (M.tok !== tok) return;
        this.hideMan('m', M, [d.x, CURB, d.z]); M.st = 'in';
      });
    });
  },

  // çocuk da anne de aynı terliği fırlatır
  throwSlip(o, p, by) {
    const lag = clamp(this.time - p.ts, 0, 0.3), base = p.pos.map((v, i) => v + p.vel[i] * lag);
    let T = 0.3, tg = base;
    for (let i = 0; i < 4; i++) { tg = base.map((v, j) => v + p.vel[j] * T); T = clamp(Math.hypot(tg[0] - o[0], tg[1] - o[1], tg[2] - o[2]) / 27, 0.12, 3); }
    const e = Math.min(0.55, T * 0.45), j = () => (this.rand() * 2 - 1) * e;
    const v = [(tg[0] + j() - o[0]) / T, (tg[1] + j() - o[1]) / T + 0.5 * SLIP_G * T, (tg[2] + j() - o[2]) / T];
    const s = { id: this.nid++, p: v2(o), v: v2(v), t: r3(this.time), ...by };
    s.end = s.t + 3.2;
    // duvara çarpıyorsa orada biter
    for (let a = 0.05; a < 3.2; a += 0.025) {
      const y = s.p[1] + s.v[1] * a - 0.5 * SLIP_G * a * a;
      if (y < 0.1 || this.city.hitPoint(s.p[0] + s.v[0] * a, y, s.p[2] + s.v[2] * a)) { s.end = s.t + a; break; }
    }
    this.slips.push(s);
    this.emit({ e: 'slip', id: s.id, ...by, i: p.i, p: s.p, v: s.v, t: s.t, x: r3(s.end) });
  },

  // ---------- insana ateş eden hayvan kucakta eve götürülür (diğer oyuncular bunu görür) ----------
  takeHome(p, hit) {
    const now = this.time, from = v2(p.pos), h = hit.o; let kind = 'p', n = hit.kind === 'p' ? hit.n : null;
    if (hit.kind === 'k' && hit.n.st === 'walk') { kind = 'k'; n = hit.n; }
    if (!n) { // merdivendeki çocuk, anne ya da yardımcı: en yakın komşu alır
      let bd = 1e9;
      for (const q of this.peds) { const o = legAt(q.leg, now, this.o), d = Math.hypot(o.x - h.x, o.z - h.z); if (d < bd) { bd = d; n = q; } }
    }
    const tok = ++n.tok, b = n.b, o = legAt(n.leg, now, this.o), at = [o.x, o.y, o.z], u = ringU(b, at[0], at[2], RING + (n.off || 0)), d = this.nearDoor(b, u, 0.14);
    const tp = now + (Math.hypot(from[0] - at[0], from[1] - at[1], from[2] - at[2]) < 40 ? 0.9 : 0.05);
    if (kind === 'k') n.st = 'carry';
    const l = this.setLeg(kind, n, { m: 11, t: tp + 0.25, v: 2.2, p: this.walkPath(b, at, u, d.u, [d.x, d.z]) });
    this.emit({ e: 'carry', i: p.i, k: kind, n: n.i, f: from, t: r3(now), q: r3(tp), T: r3(l.t + l.T) });
    this.at(l.t + l.T, () => {
      if (n.tok !== tok) return;
      this.hideMan(kind, n, [d.x, CURB, d.z]);
      if (kind === 'p') n.door = b.doors.indexOf(d);
      this.at(this.time + 6 + this.rand() * 6, () => { if (n.tok === tok) { if (kind === 'k') this.kidWander(n); else this.pedOut(n); } });
    });
  },

  // ---------- araba çarptı: araba durur, yolcu iner, kediyi arabaya taşır ----------
  vetRide(p, c) {
    const city = this.city, L = city.loops[c.loop], now = this.time, D = CAR_TYPES[c.type], A = this.aids.find((a) => now > a.busy), h = { t: r3(now), T: 6.4, o: r3(haltOffset(city.halts[c.loop], now, L.v)) };
    city.halts[c.loop] = h; this.emit({ e: 'halt', l: c.loop, ...h });
    if (!A) return;
    const o = carAt(city, c, now + 1.3, this.boosts.get(c.i), {}), rx = -o.hz, rz = o.hx, off = D.w / 2 + 0.42;
    const door = [o.x + rx * off + o.hx * 0.3, 0, o.z + rz * off + o.hz * 0.3], w = D.l / 2 + 0.7, body = [door[0] + rx * 0.35 + o.hx * w, 0, door[2] + rz * 0.35 + o.hz * w];
    for (const q of [door, body]) q[1] = city.groundY(q[0], q[2]);
    const stop = [body[0] - o.hx * 0.5, body[1], body[2] - o.hz * 0.5], l = this.setLeg('h', A, { m: 0, t: now + 1.25, v: 2.4, p: [...door, ...stop], g: 0 }), t1 = l.t + l.T;
    A.busy = now + 9;
    const tok = ++A.tok, ok = () => A.tok === tok;
    this.at(t1, () => { if (ok()) this.setLeg('h', A, { m: 12, t: this.time, v: 0, p: stop, f: Math.atan2(-o.hx, -o.hz) }); });
    const t2 = t1 + 0.75, T = t2 + l.T * 1.1;
    this.at(t2, () => { if (ok()) this.setLeg('h', A, { m: 11, t: this.time, v: l.L / (T - t2), p: [...stop, ...door] }); });
    this.at(T, () => { if (ok()) this.hideMan('h', A, door); });
    this.emit({ e: 'carry', i: p.i, k: 'h', n: A.i, f: v2(p.pos), b: v2(body), t: r3(now), q: r3(t1 + 0.45), T: r3(T), v: c.i });
  },
};
