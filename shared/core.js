// Oyunun kuralları. Hem Cloudflare odasında, hem LAN sunucusunda, hem de tarayıcıda (antrenman) aynen çalışır.
import { buildCity, CAR_TYPES, CURB, RING, ringPoint, ringU, ringRoute, ringDist, carAt, carS, boostOffset, prepLeg, legAt, botAt, parked } from './city.js';
import { XP, FREE, ROAD, CAUGHT, THROWN, DEAD, F_GUN, F_AIM, F_GROUND, K_SNIPE, POOP_G, POOP_CD, SHOT_CD, SNIPE_CD, SLIP_G, MASH_TIME, clamp, lerp, mod, rng, r2, r3 } from './util.js';
import { catRules } from './cat.js';

const KID_H = 1.3, PED_H = 1.75;
const v2 = (a) => a.map(r2);

export class GameCore {
  constructor({ bots = 6, cats = 0, seed = 1923, rand } = {}) {
    this.city = buildCity(seed);
    this.rand = rand || rng((Math.random() * 1e9) | 0);
    this.time = 0;
    this.ev = [];
    this.players = new Map();
    this.timers = [];
    this.poops = [];
    this.slips = [];
    this.boosts = new Map();
    this.nid = 1;
    this.peds = [];
    this.kids = [];
    this.bots = [];
    this.o = {}; this.o2 = {};
    for (const b of this.city.blocks) {
      for (let k = 0; k < 3; k++) this.peds.push({ i: this.peds.length, b, in: true, door: k % b.doors.length, off: this.rand() * 1.2 - 0.6, leg: null, tok: 0 });
      this.kids.push({ i: this.kids.length, b, st: 'walk', leg: null, tok: 0, held: null, target: null, bld: null });
    }
    for (const p of this.peds) this.pedOut(p, true);
    for (const k of this.kids) this.kidWander(k, true);
    this.initCats(cats);
    for (let i = 0; i < bots; i++) { const B = { i, l: null, tok: 0 }; this.bots.push(B); this.botPerch(B, this.perch(), true); }
    this.ev.length = 0;
  }

  // ---------- zamanlayıcı ----------
  at(t, fn) { this.timers.push({ t, fn }); }
  emit(e) { this.ev.push(e); }

  tick(dt) {
    this.time += dt;
    const now = this.time;
    if (this.timers.length) {
      const due = this.timers.filter((q) => q.t <= now);
      if (due.length) { this.timers = this.timers.filter((q) => q.t > now); due.sort((a, b) => a.t - b.t); for (const q of due) q.fn(); }
    }
    this.stepPoops(now);
    this.catTick(now);
    if (this.slips.length) this.slips = this.slips.filter((s) => now < s.end + 0.4);
    for (const [c, list] of this.boosts) { const l = list.filter((b) => now < b.t + b.T + 8.5); if (l.length) this.boosts.set(c, l); else this.boosts.delete(c); }
    for (const p of this.players.values()) if (p.st === FREE && p.hp < 100 && now - p.hurtT > 5) p.hp = Math.min(100, p.hp + 15 * dt);
  }

  drain() { const e = this.ev; this.ev = []; return e; }

  // ---------- yayalar ----------
  setLeg(kind, n, l) {
    for (let i = 0; i < l.p.length; i++) l.p[i] = r2(l.p[i]);
    l.t = r3(l.t); l.v = r2(l.v); if (l.f !== undefined) l.f = r2(l.f);
    const wire = { m: l.m, t: l.t, v: l.v, p: l.p };
    if (l.f !== undefined) wire.f = l.f;
    if (l.g) wire.g = 1;
    if (l.h) wire.h = 1;
    n.leg = prepLeg({ ...wire }); n.wire = wire;
    this.emit({ e: 'leg', k: kind, i: n.i, l: wire });
    return n.leg;
  }

  pedPath(p, from, u1, u2, dir, to) {
    const pts = [];
    if (from) pts.push(from[0], from[1], from[2]);
    for (const q of ringRoute(p.b, u1, u2, dir, RING + p.off)) pts.push(q[0], CURB, q[1]);
    if (to) pts.push(to.x, CURB, to.z);
    return pts;
  }

  pedOut(p, init) {
    const doors = p.b.doors, tok = ++p.tok;
    const a = doors[p.door % doors.length];
    let bi = Math.floor(this.rand() * doors.length);
    if (doors.length > 1 && bi === p.door) bi = (bi + 1) % doors.length;
    const b = doors[bi];
    const dir = this.rand() < 0.5 ? 1 : -1, v = 1.15 + this.rand() * 0.7;
    const pts = this.pedPath(p, [a.x, CURB, a.z], a.u, b.u, dir, b);
    const start = this.time + (init ? this.rand() * 6 : 2 + this.rand() * 7);
    p.door = bi; p.in = false;
    const l = this.setLeg('p', p, { m: 0, t: start, v, p: pts, g: 1 });
    if (init) { l.t = p.wire.t = r3(this.time - this.rand() * l.T * 0.8); }
    this.at(l.t + l.T, () => { if (p.tok === tok) this.pedOut(p); });
  }

  pedPanic(p) {
    const o = legAt(p.leg, this.time, this.o), tok = ++p.tok;
    const u = ringU(p.b, o.x, o.z, RING + p.off);
    let best = 0, bd = 9;
    p.b.doors.forEach((d, i) => { const q = ringDist(d.u, u); if (q < bd) { bd = q; best = i; } });
    const d = p.b.doors[best], dir = mod(d.u - u, 4) <= 2 ? 1 : -1;
    const same = bd < 0.04;
    const pts = same ? [o.x, o.y, o.z, d.x, CURB, d.z] : this.pedPath(p, [o.x, o.y, o.z], u, d.u, dir, d);
    p.door = best;
    const l = this.setLeg('p', p, { m: 1, t: this.time + 0.25, v: 5.6, p: pts });
    // koşarken görünür kalsın, kapıda kaybolsun
    this.at(l.t + l.T, () => { if (p.tok === tok) { this.setLeg('p', p, { m: 0, t: this.time + 999, v: 1, p: [d.x, CURB, d.z, d.x, CURB, d.z], g: 1 }); this.at(this.time + 5 + this.rand() * 6, () => { if (p.tok === tok) this.pedOut(p); }); } });
  }

  // ---------- çocuk ----------
  kidPos(k, o = this.o) { return legAt(k.leg, this.time, o); }

  kidWander(k, init) {
    const tok = ++k.tok, b = k.b;
    k.st = 'walk'; k.target = null; k.held = null; k.bld = null;
    let from = null, u;
    if (k.leg) { const o = this.kidPos(k); from = [o.x, o.y, o.z]; u = ringU(b, o.x, o.z); } else u = this.rand() * 4;
    const dir = this.rand() < 0.5 ? 1 : -1, u2 = mod(u + dir * (0.5 + this.rand() * 1.6), 4);
    const pts = [];
    if (from) pts.push(...from);
    for (const q of ringRoute(b, u, u2, dir)) pts.push(q[0], CURB, q[1]);
    const l = this.setLeg('k', k, { m: 0, t: this.time + (init ? 0 : 0.3), v: 1.7 + this.rand() * 0.8, p: pts });
    this.at(l.t + l.T + 1 + this.rand() * 3, () => { if (k.tok === tok) this.kidWander(k); });
  }

  // kaldırıma düşen güvercini kapar
  kidGrab(k, p, x, z) {
    const tok = ++k.tok, ptok = p.tok, b = k.b, city = this.city;
    k.st = 'grab'; k.held = p;
    // düşülen yere açık bir yaklaşma noktası bul
    const lx = x - b.x, lz = z - b.z;
    const cand = [[lx, -RING], [RING, lz], [lx, RING], [-RING, lz]].map(([a, c]) => [b.x + clamp(a, -RING, RING), b.z + clamp(c, -RING, RING)]);
    let best = null;
    for (const c of cand) {
      const d = Math.hypot(c[0] - x, c[1] - z);
      let clear = true;
      for (let q = 0.1; q < 1; q += 0.1) if (city.hitPoint(lerp(c[0], x, q), 0.8, lerp(c[1], z, q))) clear = false;
      const w = d + (clear ? 0 : 500);
      if (!best || w < best.w) best = { c, w };
    }
    const ua = ringU(b, best.c[0], best.c[1]);
    const o = this.kidPos(k);
    let from = [o.x, o.y, o.z], u = ringU(b, o.x, o.z);
    if (ringDist(u, ua) * 42 > 20) { // uzaktaysa en yakın kapıdan fırlar
      let bd = 9, dd = null;
      for (const d of b.doors) { const q = ringDist(d.u, ua); if (q < bd) { bd = q; dd = d; } }
      if (bd < ringDist(u, ua)) { from = [dd.x, CURB, dd.z]; u = dd.u; }
    }
    const pts = [...from];
    if (ringDist(u, ua) > 0.02) for (const q of ringRoute(b, u, ua, mod(ua - u, 4) <= 2 ? 1 : -1)) pts.push(q[0], CURB, q[1]);
    else pts.push(best.c[0], CURB, best.c[1]);
    pts.push(x, CURB, z);
    const len = prepLeg({ p: pts, v: 1 }).L;
    const T = clamp(len / 14, 0.7, 1.9);
    const l = this.setLeg('k', k, { m: 2, t: this.time, v: Math.max(len / T, 0.1), p: pts });
    const tg = l.t + l.T, te = tg + MASH_TIME;
    p.st = CAUGHT; p.kid = k; p.pin = [x, CURB, z]; p.mashEnd = te;
    this.emit({ e: 'catch', i: p.i, k: k.i, p: v2(p.pin), t: r3(tg), T: r3(te) });
    const alive = () => k.tok === tok && p.tok === ptok && p.st === CAUGHT;
    this.at(tg, () => { if (alive()) this.setLeg('k', k, { m: 3, t: this.time, v: 0, p: [x, CURB, z] }); });
    this.at(te + 0.15, () => { if (alive()) this.kidToss(k, p, best.c); });
  }

  kidToss(k, p, ringPt) {
    const tok = ++k.tok, ptok = p.tok, a = p.pin;
    const dx = ringPt[0] - k.b.x, dz = ringPt[1] - k.b.z;
    // halkanın dışına, en yakın şeride
    const out = Math.abs(dx) > Math.abs(dz) ? [ringPt[0] + Math.sign(dx) * 5, ringPt[1]] : [ringPt[0], ringPt[1] + Math.sign(dz) * 5];
    const L = this.city.nearestLane(out[0], out[1]);
    const T = 1.15;
    p.st = THROWN; p.kid = null; k.held = null; k.st = 'toss';
    this.setLeg('k', k, { m: 7, t: this.time, v: 0, p: [a[0], CURB, a[2]], f: Math.atan2(a[0] - L.x, a[2] - L.z) });
    this.emit({ e: 'thrown', i: p.i, k: k.i, a: v2([a[0], a[1] + 1.2, a[2]]), b: v2([L.x, 0, L.z]), t: r3(this.time), T });
    this.at(this.time + T, () => { if (p.tok === ptok && p.st === THROWN) this.toRoad(p, L.x, L.z); });
    this.at(this.time + 2, () => { if (k.tok === tok) this.kidWander(k); });
  }

  release(p, why, up = 7) {
    const k = p.kid;
    p.kid = null; p.st = FREE; p.ep = (p.ep + 1) & 255; p.safe = this.time + 1.6; p.hist.length = 0;
    const a = p.pin || p.pos;
    p.pos = [a[0], a[1] + 1.4, a[2]]; p.vel = [0, up, 0];
    this.emit({ e: 'free', i: p.i, ep: p.ep, p: v2(p.pos), up, w: why });
    if (k && k.held === p) k.held = null;
    return k;
  }

  // çocuk kızdı: merdivenden çatıya çıkıp terlik fırlatır
  kidAngry(k, p) {
    if (k.held) this.release(k.held, 'rescue');
    k.target = p;
    if (k.st === 'climb' || k.st === 'roof') { this.emit({ e: 'angry', k: k.i, i: p.i }); return; }
    const tok = ++k.tok, city = this.city, o = this.kidPos(k), pos = [o.x, o.y, o.z];
    let B = null, bd = 1e9;
    for (const bi of k.b.blds) {
      const q = city.buildings[bi], s = q.stairs.pts;
      const d = Math.hypot(q.x - p.pos[0], q.z - p.pos[2]) + 0.6 * Math.hypot(s[0] - pos[0], s[2] - pos[2]) + (q.floors < 2 ? 25 : 0);
      if (d < bd) { bd = d; B = q; }
    }
    k.st = 'climb'; k.bld = B;
    const s = B.stairs.pts, u = ringU(k.b, pos[0], pos[2]), u2 = ringU(k.b, s[0], s[2]);
    const pts = [...pos];
    if (ringDist(u, u2) > 0.02) for (const q of ringRoute(k.b, u, u2, mod(u2 - u, 4) <= 2 ? 1 : -1)) pts.push(q[0], CURB, q[1]);
    pts.push(...s);
    this.emit({ e: 'angry', k: k.i, i: p.i });
    const l = this.setLeg('k', k, { m: 2, t: this.time + 0.7, v: 6.4, p: pts });
    k.throws = 0;
    this.at(l.t + l.T, () => { if (k.tok === tok) { k.st = 'roof'; this.kidHunt(k, tok); } });
  }

  roofU(B, x, z) { return ringU({ x: 0, z: 0 }, (x - B.x) / (B.w / 2 - 1.4), (z - B.z) / (B.d / 2 - 1.4), 1); }
  roofPt(B, u) { const q = ringPoint({ x: 0, z: 0 }, u, 1); return [B.x + q[0] * (B.w / 2 - 1.4), B.z + q[1] * (B.d / 2 - 1.4)]; }
  roofPath(B, x, z, u2) {
    const u = this.roofU(B, x, z), pts = [x, B.y1, z];
    if (ringDist(u, u2) > 0.02) for (const q of ringRoute({ x: 0, z: 0 }, u, u2, mod(u2 - u, 4) <= 2 ? 1 : -1, 1)) pts.push(B.x + q[0] * (B.w / 2 - 1.4), B.y1, B.z + q[1] * (B.d / 2 - 1.4));
    return pts;
  }

  kidHunt(k, tok) {
    const p = k.target, B = k.bld, now = this.time, o = this.kidPos(k);
    const ok = p && this.players.get(p.i) === p && p.st === FREE;
    if (!ok || k.throws >= 4 || Math.hypot(p.pos[0] - o.x, p.pos[1] - o.y, p.pos[2] - o.z) > 75) return this.kidDown(k, tok, !ok);
    const u2 = this.roofU(B, p.pos[0], p.pos[2]);
    const pts = this.roofPath(B, o.x, o.z, u2);
    let wait = 0;
    if (pts.length > 3) {
      const l = this.setLeg('k', k, { m: 2, t: now, v: 7, p: pts });
      wait = Math.min(l.T, 2.2);
    }
    this.at(now + wait + 0.02, () => { if (k.tok === tok) this.kidThrow(k, tok); });
  }

  kidThrow(k, tok) {
    const p = k.target;
    if (!p || this.players.get(p.i) !== p || p.st !== FREE) return this.kidDown(k, tok, true);
    const q = { ...this.kidPos(k) }, yaw = Math.atan2(q.x - p.pos[0], q.z - p.pos[2]);
    this.setLeg('k', k, { m: 5, t: this.time, v: 0, p: [q.x, q.y, q.z], f: yaw });
    this.at(this.time + 0.55, () => {
      if (k.tok !== tok) return;
      if (this.players.get(p.i) === p && p.st === FREE) this.throwSlip([q.x, q.y + 1.25, q.z], p, { k: k.i });
      k.throws++;
      this.at(this.time + 0.75, () => { if (k.tok === tok) this.kidHunt(k, tok); });
    });
  }

  kidDown(k, tok, happy) {
    const o = this.kidPos(k);
    this.setLeg('k', k, { m: happy ? 6 : 4, t: this.time, v: 0, p: [o.x, o.y, o.z] });
    this.at(this.time + 1.6, () => {
      if (k.tok !== tok) return;
      const B = k.bld, s = B.stairs.pts, n = s.length;
      const q = { ...this.kidPos(k) };
      const pts = this.roofPath(B, q.x, q.z, this.roofU(B, s[n - 3], s[n - 1]));
      for (let i = n - 3; i >= 0; i -= 3) pts.push(s[i], s[i + 1], s[i + 2]);
      k.st = 'down'; k.target = null;
      const l = this.setLeg('k', k, { m: 0, t: this.time, v: 3.6, p: pts });
      this.at(l.t + l.T, () => { if (k.tok === tok) this.kidWander(k); });
    });
  }

  // ---------- yabani güvercinler ----------
  perch() {
    if (this.hasCat && this.rand() < 0.45) { // kedi varsa bazıları kaldırıma konar, avlanacak kuş olsun
      for (let k = 0; k < 8; k++) {
        const q = ringPoint(this.city.blocks[Math.floor(this.rand() * 16)], this.rand() * 4, 19.9 + this.rand() * 0.6);
        if (!this.city.hitPoint(q[0], CURB + 0.2, q[1])) return { p: v2([q[0], CURB, q[1]]), f: r2(this.rand() * 6.28) };
      }
    }
    const B = this.city.buildings[Math.floor(this.rand() * this.city.buildings.length)], n = Math.floor(this.rand() * 4);
    const s = this.rand() * 1.6 - 0.8, w = B.w / 2 - 0.15, d = B.d / 2 - 0.15;
    const p = n === 0 ? [B.x + s * w, B.z - d] : n === 1 ? [B.x + w, B.z + s * d] : n === 2 ? [B.x + s * w, B.z + d] : [B.x - w, B.z + s * d];
    return { p: v2([p[0], B.y1 + 0.45, p[1]]), f: r2([0, -Math.PI / 2, Math.PI, Math.PI / 2][n]) };
  }
  botLeg(B, l) { B.l = l; this.emit({ e: 'bot', i: B.i, l }); }
  botPerch(B, s) {
    const tok = ++B.tok;
    this.botLeg(B, { k: 0, a: s.p, f: s.f, t: r3(this.time) });
    this.at(this.time + (s.p[1] < 1 ? 14 : 4) + this.rand() * 10, () => { if (B.tok === tok) this.botFly(B); });
  }
  botFly(B) {
    const tok = ++B.tok, o = botAt(B.l, this.time, {}), s = this.perch();
    const a = v2([o.x, o.y, o.z]), dist = Math.hypot(s.p[0] - a[0], s.p[2] - a[2]);
    const top = 27 + this.rand() * 9, T = r2(Math.max(3, dist / 10 + 2));
    this.botLeg(B, { k: 1, a, b: s.p, f: s.f, h: r2(Math.max(3, top - (a[1] + s.p[1]) / 2)), c: r2((this.rand() * 2 - 1) * Math.min(25, dist * 0.4)), t: r3(this.time), T });
    this.at(this.time + T, () => { if (B.tok === tok) this.botPerch(B, s); });
  }
  botDie(B) {
    const tok = ++B.tok;
    this.botLeg(B, { k: 2, t: r3(this.time) });
    this.at(this.time + 8, () => { if (B.tok === tok) this.botPerch(B, this.perch()); });
  }

  // ---------- oyuncular ----------
  addPlayer(info, saved) {
    let i = 0;
    while ([...this.players.values()].some((p) => p.i === i)) i++;
    const p = {
      i, name: info.name, cos: info.cos, cat: !!info.cat, hid: false, hide: { s: 0, T: 0 }, lastClaw: -9, xp: saved?.xp || 0, kills: saved?.kills || 0, deaths: saved?.deaths || 0, run: 0, st: DEAD, hp: 100, ep: 0, tok: 0,
      pos: [0, 30, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, flags: 0, ts: 0, hist: [], safe: 0, lastPoop: -9, lastShot: -9, hurtT: -9, dieT: -9, active: this.time, rtt: 0, kid: null, pin: null,
    };
    this.players.set(i, p);
    this.emit({ e: 'join', p: this.pub(p) });
    return p;
  }
  pub(p) { return { i: p.i, n: p.name, c: p.cos, ct: p.cat ? 1 : 0, x: p.xp, k: p.kills, d: p.deaths, st: p.st, hp: Math.round(p.hp) }; }

  removePlayer(p) {
    p.tok++;
    if (p.kid) { const k = p.kid; k.held = null; this.kidWander(k); }
    for (const k of this.kids) if (k.target === p) k.target = null;
    this.players.delete(p.i);
    this.emit({ e: 'leave', i: p.i });
  }

  spawn(p) {
    let best = p.cat ? this.catSpot() : null, bd = -1;
    for (let k = 0; k < 6 && !p.cat; k++) {
      const s = this.city.roofSpot(this.rand);
      let d = 60;
      for (const q of this.players.values()) if (q !== p && q.st === FREE) d = Math.min(d, Math.hypot(q.pos[0] - s.x, q.pos[2] - s.z));
      if (d > bd) { bd = d; best = s; }
    }
    p.tok++; p.st = FREE; p.hp = 100; p.run = 0; p.ep = (p.ep + 1) & 255; p.kid = null; p.pin = null; p.hist.length = 0; p.hid = false; p.hide = { s: 0, T: 0 };
    p.pos = [best.x, best.y, best.z]; p.vel = [0, 0, 0]; p.safe = this.time + 3; p.ts = this.time; p.flags = 0;
    p.yaw = Math.atan2(best.x - best.b.x, best.z - best.b.z) + Math.PI;
    if (p.cat) p.yaw = Math.atan2(best.b.x - best.x, best.b.z - best.z) + Math.PI / 2;
    this.emit({ e: 'spawn', i: p.i, ep: p.ep, p: v2(p.pos), y: r2(p.yaw), t: r3(p.safe) });
    if (this.cats.length) this.catNear(p);
  }

  award(p, amt, kind) {
    p.xp += amt; p.run += amt;
    this.emit({ e: 'xp', i: p.i, a: amt, k: kind, x: p.xp });
  }

  die(p, cause, by) {
    if (p.st === DEAD) return;
    const k = p.kid;
    p.tok++; p.st = DEAD; p.kid = null; p.deaths++; p.dieT = this.time;
    if (k) { k.held = null; this.kidWander(k); }
    this.emit({ e: 'die', i: p.i, c: cause, b: by ?? -1, p: v2(p.pos), y: r2(p.yaw), t: r3(this.time), r: p.run, d: p.deaths });
  }

  // yola düştü: arkadan gelen araba gazlar ve ezer
  toRoad(p, x, z) {
    const city = this.city, now = this.time, L = city.nearestLane(x, z), loop = city.loops[L.loop], ptok = p.tok;
    let car = null, gap = 1e9;
    for (const c of city.cars) if (c.loop === L.loop) { const g = mod(L.s - carS(city, c, now, this.boosts.get(c.i)), loop.len); if (g < gap) { gap = g; car = c; } }
    const g = Math.max(gap - CAR_TYPES[car.type].l / 2, 0.4);
    const T = r3(clamp(g / 24, 0.85, 2.5)), list = this.boosts.get(car.i) || [];
    let drift = 0;
    for (const b of list) drift += boostOffset(b, now + T) - boostOffset(b, now);
    const D = r2(Math.max(0, g - loop.v * T - drift)), hit = D > 0 ? T : Math.max(0.3, g / loop.v);
    if (D > 0) { const b = { t: r3(now), T, D }; this.boosts.set(car.i, [...list, b]); this.emit({ e: 'boost', c: car.i, ...b }); }
    p.st = ROAD; p.pin = [L.x, 0, L.z]; p.pos = [...p.pin];
    this.emit({ e: 'road', i: p.i, p: v2(p.pin), t: r3(now), T: r3(hit), c: car.i });
    this.at(now + hit, () => { if (p.tok === ptok && p.st === ROAD) this.die(p, 'car'); });
  }

  touchGround(p) {
    const [x, , z] = p.pos, b = this.city.blockAt(x, z);
    if (!b) { p.pin = [x, 0, z]; return this.toRoad(p, x, z); }
    const k = this.kids[b.i];
    if (k.st === 'walk') return this.kidGrab(k, p, x, z);
    p.pin = [x, CURB - 1.2, z];
    this.release(p, 'busy', 5.5);
  }

  // istemciden gelen durum (kendi hareketinin sahibi istemcidir → sıfır gecikme hissi)
  onState(p, s) {
    p.active = this.time;
    if (s.ep !== p.ep || p.st !== FREE) return;
    const t = clamp(s.t, this.time - 0.6, this.time + 0.1);
    if (t <= p.ts && p.hist.length) return;
    const last = p.hist[p.hist.length - 1];
    p.pos = s.pos; p.vel = s.vel; p.yaw = s.yaw; p.pitch = s.pitch; p.flags = s.flags; p.ts = t;
    p.hist.push({ t, x: s.pos[0], y: s.pos[1], z: s.pos[2] });
    if (p.hist.length > 70) p.hist.splice(0, 20);
    if (this.time < p.safe) { if (!p.cat && p.flags & F_GROUND) this.touchGround(p); return; }
    // terlik ve araba teması, oyuncunun kendi zaman damgasıyla
    if (last && t - last.t < 0.5) {
      for (const q of this.slips) {
        if (t < q.t || last.t > q.end) continue;
        const n = Math.max(1, Math.ceil((t - last.t) / 0.012));
        for (let i = 1; i <= n; i++) {
          const tt = lerp(last.t, t, i / n), a = tt - q.t;
          if (a < 0 || tt > q.end) continue;
          const dx = q.p[0] + q.v[0] * a - lerp(last.x, p.pos[0], i / n), dy = q.p[1] + q.v[1] * a - 0.5 * SLIP_G * a * a - lerp(last.y, p.pos[1], i / n) - 0.25, dz = q.p[2] + q.v[2] * a - lerp(last.z, p.pos[2], i / n);
          if (dx * dx + dy * dy + dz * dz < 0.5) { this.die(p, 'slip'); return; }
        }
      }
    }
    if (p.pos[1] < 2.7) {
      const h = this.carHit(p.pos[0], p.pos[1] + 0.2, p.pos[2], t, 0.1);
      if (h && !parked(this.city.halts[h.c.loop], t)) { if (p.cat) { this.die(p, 'vet'); this.vetRide(p, h.c); } else this.die(p, 'car'); return; }
    }
    if (!p.cat && p.flags & F_GROUND) this.touchGround(p);
  }

  carHit(x, y, z, t, pad) {
    const o = this.o2;
    for (const c of this.city.cars) {
      const L = this.city.loops[c.loop];
      if (Math.abs(x - L.x) > L.half + 3 || Math.abs(z - L.z) > L.half + 3) continue;
      const D = CAR_TYPES[c.type];
      if (y > D.h + pad) continue;
      carAt(this.city, c, t, this.boosts.get(c.i), o);
      const dx = x - o.x, dz = z - o.z, f = dx * o.hx + dz * o.hz, s = -dx * o.hz + dz * o.hx;
      if (Math.abs(f) < D.l / 2 + pad && Math.abs(s) < D.w / 2 + pad) return { c, f, s };
    }
    return null;
  }

  posAt(p, t) {
    const h = p.hist;
    for (let i = h.length - 1; i > 0; i--) if (h[i - 1].t <= t) {
      const a = h[i - 1], b = h[i], k = clamp((t - a.t) / (b.t - a.t || 1), 0, 1.6);
      return [lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k)];
    }
    return p.pos;
  }

  // ---------- kaka ----------
  poop(p, m) {
    const now = this.time;
    if (p.cat || p.st !== FREE || now - p.lastPoop < POOP_CD * 0.75) return;
    if (!Array.isArray(m.p) || !Array.isArray(m.v) || [...m.p, ...m.v].some((v) => !Number.isFinite(v)) || m.p.length !== 3 || m.v.length !== 3) return;
    if (Math.hypot(m.p[0] - p.pos[0], m.p[1] - p.pos[1], m.p[2] - p.pos[2]) > 12) return;
    p.lastPoop = now; p.active = now;
    const t = r3(clamp(+m.ts || now, now - 0.3, now + 0.05));
    const q = { id: this.nid++, o: p, p: v2(m.p), v: v2(m.v.map((v) => clamp(v, -25, 25))), t, at: t };
    this.poops.push(q);
    this.emit({ e: 'poop', id: q.id, o: p.i, p: q.p, v: q.v, t, c: m.c | 0 });
  }

  stepPoops(now) {
    if (!this.poops.length) return;
    const keep = [];
    for (const q of this.poops) {
      let done = false;
      while (!done && q.at < now) {
        const t = Math.min(now, q.at + 0.02), a = t - q.t;
        q.at = t;
        const x = q.p[0] + q.v[0] * a, y = q.p[1] + q.v[1] * a - 0.5 * POOP_G * a * a, z = q.p[2] + q.v[2] * a;
        done = this.poopHit(q, x, y, z, t, a);
        if (a > 8) done = true;
      }
      if (!done) keep.push(q);
    }
    this.poops = keep;
  }

  splat(q, k, i, x, y, z, n, extra) { this.emit({ e: 'splat', id: q.id, o: q.o.i, k, i, p: v2([x, y, z]), n: n || [0, 1, 0], t: r3(q.at), ...extra }); }

  poopHit(q, x, y, z, t, age) {
    const me = q.o, live = this.players.get(me.i) === me;
    // diğer güvercinler
    if (age > 0.05) {
      for (const p of this.players.values()) {
        if (p === me || p.st === DEAD || p.st === THROWN) continue;
        for (const w of p.st === FREE ? [p.pos, this.posAt(p, t - 0.1)] : [p.pin || p.pos]) {
          const dy = y - w[1] - 0.3;
          if ((x - w[0]) ** 2 + dy * dy + (z - w[2]) ** 2 < 0.5) { this.splat(q, 'pig', p.i, x, y, z); if (live) { if (p.cat) this.award(me, XP.cat, 'cat'); else this.award(me, XP.pig, 'pig'); } return true; }
        }
      }
      for (const B of this.bots) {
        const o = botAt(B.l, t, this.o);
        if (!o.hid && (x - o.x) ** 2 + (y - o.y - 0.25) ** 2 + (z - o.z) ** 2 < 0.45) {
          this.splat(q, 'bot', B.i, x, y, z); if (live) this.award(me, XP.pig, 'pig');
          if (B.l.k === 0) this.botFly(B);
          return true;
        }
      }
    }
    for (const C of this.cats) {
      if (C.st === 'dead') continue;
      const o = legAt(C.leg, t, this.o);
      if ((x - o.x) ** 2 + (z - o.z) ** 2 < 0.42 && y > o.y && y < o.y + 0.85) {
        this.splat(q, 'cat', C.i, x, y, z); if (live) this.award(me, XP.cat, 'cat');
        this.catFlee(C);
        return true;
      }
    }
    if (y < 24) {
      for (const k of this.kids) {
        const o = legAt(k.leg, t, this.o);
        if ((x - o.x) ** 2 + (z - o.z) ** 2 < 0.3 && y > o.y && y < o.y + KID_H + 0.15) {
          this.splat(q, 'kid', k.i, x, y, z, null, { l: v2([x - o.x, y - o.y, z - o.z]) });
          if (live) { this.award(me, XP.kid, 'kid'); this.kidAngry(k, me); }
          return true;
        }
      }
    }
    if (y < 2.4) {
      for (const p of this.peds) {
        const o = legAt(p.leg, t, this.o);
        if (!o.hid && (x - o.x) ** 2 + (z - o.z) ** 2 < 0.32 && y > 0 && y < PED_H + 0.2) {
          this.splat(q, 'ped', p.i, x, y, z, null, { l: v2([x - o.x, y - o.y, z - o.z]) });
          if (live) this.award(me, XP.ped, 'ped');
          this.pedPanic(p);
          return true;
        }
      }
      for (const n of this.moms) { // terlikli anne: aldırmaz, işine bakar
        const o = legAt(n.leg, t, this.o);
        if (!o.hid && (x - o.x) ** 2 + (z - o.z) ** 2 < 0.32 && y > 0 && y < PED_H + 0.2) { this.splat(q, 'mom', n.i, x, y, z, null, { l: v2([x - o.x, y - o.y, z - o.z]) }); if (live) this.award(me, XP.ped, 'ped'); return true; }
      }
      const h = this.carHit(x, y, z, t, 0.12);
      if (h) {
        this.splat(q, 'car', h.c.i, x, y, z, null, { l: v2([h.f, Math.min(y, CAR_TYPES[h.c.type].h), h.s]) });
        if (live) this.award(me, XP.car, 'car');
        return true;
      }
    }
    const g = this.city.groundY(x, z);
    if (y <= g) { this.splat(q, 'w', 0, x, g, z, [0, 1, 0]); return true; }
    const b = this.city.hitPoint(x, y, z);
    if (b) {
      const d = [x - b.x0, b.x1 - x, y - b.y0, b.y1 - y, z - b.z0, b.z1 - z];
      let k = 3, m = d[3] * 0.6;
      for (let i = 0; i < 6; i++) if (d[i] < m) { m = d[i]; k = i; }
      const n = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]][k];
      this.splat(q, 'w', 0, k === 0 ? b.x0 : k === 1 ? b.x1 : x, k === 2 ? b.y0 : k === 3 ? b.y1 : y, k === 4 ? b.z0 : k === 5 ? b.z1 : z, n);
      return true;
    }
    return false;
  }

  // ---------- silah ----------
  shot(p, m) {
    const now = this.time, sn = p.cat && m.w === 2 && !!(p.flags & K_SNIPE), far = sn ? 300 : 160;
    if (p.st !== FREE || !(p.flags & F_GUN) || now - p.lastShot < (p.sn ? SNIPE_CD : SHOT_CD) * 0.8) return;
    if (!Array.isArray(m.o) || !Array.isArray(m.d) || m.o.length !== 3 || m.d.length !== 3 || [...m.o, ...m.d].some((v) => !Number.isFinite(v))) return;
    if (Math.hypot(m.o[0] - p.pos[0], m.o[1] - p.pos[1], m.o[2] - p.pos[2]) > 14) return;
    const l = Math.hypot(...m.d); if (l < 0.5) return;
    p.lastShot = now; p.active = now; p.sn = sn;
    const o = m.o, d = m.d.map((v) => v / l), ts = clamp(+m.ts || now, now - 0.4, now + 0.05), rt = clamp(+m.rt || ts, now - 0.7, now);
    const w = this.city.ray(o[0], o[1], o[2], d[0], d[1], d[2], far);
    let best = w ? w.t : far, hit = null;
    const near = (x, y, z) => { const a = (x - o[0]) * d[0] + (y - o[1]) * d[1] + (z - o[2]) * d[2]; return [a, Math.hypot(o[0] + d[0] * a - x, o[1] + d[1] * a - y, o[2] + d[2] * a - z)]; };
    for (const q of this.players.values()) {
      if (q === p || q.st === DEAD) continue;
      const c = q.st === FREE ? this.posAt(q, rt) : [q.pin[0], q.pin[1] + (q.st === CAUGHT ? 1.1 : 0.1), q.pin[2]];
      const [a, r] = near(c[0], c[1] + 0.28, c[2]);
      if (a > 0.3 && a < best && r < 0.42) { best = a; hit = { k: 'pig', q, head: near(c[0], c[1] + 0.48, c[2])[1] < 0.15 }; }
    }
    for (const B of this.bots) {
      const c = botAt(B.l, ts, this.o);
      if (c.hid) continue;
      const [a, r] = near(c.x, c.y + 0.28, c.z);
      if (a > 0.3 && a < best && r < 0.42) { best = a; hit = { k: 'bot', B }; }
    }
    for (const C of this.cats) {
      if (C.st === 'dead') continue;
      const c = legAt(C.leg, ts, this.o), [a, r] = near(c.x, c.y + 0.32, c.z);
      if (a > 0.3 && a < best && r < 0.45) { best = a; hit = { k: 'npc', C }; }
    }
    // insana ateş etmeye kalkarsan güvercin kafeste, kedi bir evin mutfağında uyanır
    const human = (kind, n, h) => {
      const c = legAt(n.leg, ts, this.o);
      if (c.hid) return;
      for (let y = 0.2; y <= h; y += 0.35) { const [a, r] = near(c.x, c.y + y, c.z); if (a > 0 && a < best + 0.4 && r < 0.6) { best = Math.min(best, a); hit = { k: 'human', kind, n, o: { ...c } }; return; } }
    };
    for (const q of this.peds) human('p', q, PED_H);
    for (const q of this.kids) human('k', q, KID_H);
    for (const q of this.moms) human('m', q, PED_H);
    for (const q of this.aids) human('h', q, PED_H);
    const e = [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best];
    this.emit({ e: 'shot', o: p.i, a: v2(o), b: v2(e), k: hit ? hit.k : w ? 'w' : 'n', n: w && !hit ? w.n : undefined, w: sn ? 2 : undefined });
    if (!hit) return;
    if (hit.k === 'human') { this.die(p, p.cat ? 'home' : 'cage'); this.takeHome(p, hit); return; }
    // kedi: sniper 5, tabancayla nişansız 10, nişan alarak 5
    const kind = !p.cat ? 'kill' : sn ? 'snipe' : (m.a ?? p.flags & F_AIM) ? 'aim' : 'hip', xp = XP[kind];
    if (hit.k === 'bot') { this.emit({ e: 'botdie', i: hit.B.i, p: v2(e) }); this.botDie(hit.B); this.award(p, xp, kind); return; }
    if (hit.k === 'npc') { if (!this.catHurt(hit.C, sn ? 100 : 40, p, 'gun', xp, kind)) { if (p.cat) this.arch({ k: 'P', q: p }, { k: 'C', q: hit.C }); else this.catFlee(hit.C); } return; }
    const q = hit.q;
    if (now < q.safe) return;
    q.hp -= hit.head || sn ? 100 : 40; q.hurtT = now;
    if (q.hp <= 0) { p.kills++; this.die(q, 'gun', p.i); this.award(p, xp, kind); return; }
    this.emit({ e: 'hurt', i: q.i, hp: Math.round(q.hp), b: p.i });
    if (p.cat && q.cat) this.arch({ k: 'P', q: p }, { k: 'P', q });
  }

  onMessage(p, m) {
    switch (m.t) {
      case 'poop': return this.poop(p, m);
      case 'shot': return this.shot(p, m);
      case 'claw': return this.claw(p, m);
      case 'esc': if (p.st === CAUGHT && this.time < p.mashEnd + 0.15) { const k = this.release(p, 'esc'); if (k) { const tok = ++k.tok; k.st = 'cry'; const o = this.kidPos(k); this.setLeg('k', k, { m: 6, t: this.time, v: 0, p: [o.x, o.y, o.z] }); this.at(this.time + 2.4, () => { if (k.tok === tok) this.kidWander(k); }); } } return;
      case 'mash': if (p.st === CAUGHT) this.emit({ e: 'mash', i: p.i }); return;
      case 'spawn': if (p.st === DEAD && this.time - p.dieT > 1) this.spawn(p); return;
      case 'coo': if (this.time - (p.cooT || -9) > 0.8) { p.cooT = this.time; this.emit({ e: 'coo', i: p.i }); } return;
      default:
    }
  }

  // yeni gelen için tam durum
  snapshotAll() {
    return {
      seed: this.city.seed, t: r3(this.time), players: [...this.players.values()].map((p) => this.pub(p)),
      peds: this.peds.map((p) => p.wire), kids: this.kids.map((k) => k.wire), bots: this.bots.map((b) => b.l),
      boosts: [...this.boosts].flatMap(([c, l]) => l.map((b) => ({ c, ...b }))),
      moms: this.moms.map((q) => q.wire), aids: this.aids.map((q) => q.wire), cats: this.cats.map((q) => q.wire),
      halts: this.city.halts.map((h, l) => h && { l, ...h }).filter(Boolean),
    };
  }
}
Object.assign(GameCore.prototype, catRules);
