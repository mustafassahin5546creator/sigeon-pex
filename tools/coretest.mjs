// Çekirdek kural testleri (ağ yok, sahte bağlantı): node tools/coretest.mjs
import assert from 'node:assert/strict';
import { RoomHost } from '../shared/room.js';
import { packState, STATE_LEN, unpackSnap } from '../shared/protocol.js';
import { legAt, botAt, carAt, loopPoint, CAR_TYPES, ringPoint } from '../shared/city.js';
import { VERSION, FREE, ROAD, CAUGHT, THROWN, DEAD, F_GUN, F_GROUND, F_FLY, F_WALK, F_AIM, K_DUCK, K_SNIPE } from '../shared/util.js';

let ms = 1;
const mk = (o = {}) => new RoomHost({ name: 'T', max: 4, bots: 3, rate: 'lan', hostKey: 'K', ...o });
function join(r, name, extra = {}) {
  const log = [], c = { log, closed: null };
  const conn = { send: (d) => { if (typeof d === 'string') log.push(...JSON.parse(d)); else c.snap = unpackSnap(new DataView(d)); }, close: (code, why) => { c.closed = [code, why]; } };
  c.h = r.open(conn);
  r.message(c.h, JSON.stringify({ t: 'hello', v: VERSION, name, ...extra }));
  c.p = c.h.p;
  c.state = (pos, o = {}) => { const dv = new DataView(new ArrayBuffer(STATE_LEN)); packState(dv, { ep: c.p.ep, t: r.core.time, pos, vel: o.vel || [0, 0, 0], yaw: 0, pitch: 0, flags: o.flags ?? F_FLY }); r.message(c.h, dv.buffer); };
  c.say = (m) => r.message(c.h, JSON.stringify(m));
  c.has = (e, f = () => true) => log.find((x) => x.e === e && f(x));
  return c;
}
const run = (r, sec, each) => { for (let i = 0; i < sec * 60; i++) { ms += 1000 / 60; r.tick(ms); if (each && each() === false) return; } };
const T = {};

T['araba yolu sürekli ve sağ şeritte'] = () => {
  const r = mk(), C = r.core.city, o = {}, q = {};
  for (const L of C.loops) for (let s = 0; s < L.len; s += 0.5) {
    loopPoint(L, s, o); loopPoint(L, s + 0.5, q);
    const d = Math.hypot(o.x - q.x, o.z - q.z);
    assert(d > 0.45 && d < 0.51, 'kopukluk ' + d);
    assert((q.x - o.x) * o.hx + (q.z - o.z) * o.hz > 0.4, 'yön ters');
    assert(!C.blockAt(o.x, o.z), 'araba kaldırımda');
  }
  for (let t = 0; t < 60; t += 0.5) for (const c of C.cars) { carAt(C, c, t, null, o); for (const e of C.cars) if (e.i > c.i) { carAt(C, e, t, null, q); assert(Math.hypot(o.x - q.x, o.z - q.z) > 1.9, `araba çakıştı ${c.i} ${e.i}`); } }
};
T['kapılar ve merdivenler geçerli'] = () => {
  const C = mk().core.city;
  assert.equal(C.blocks.length, 16);
  for (const b of C.blocks) assert(b.doors.length >= 1, 'kapısız blok');
  for (const B of C.buildings) { const s = B.stairs.pts; assert(Math.abs(s[s.length - 2] - B.y1) < 1e-6); assert(Math.abs(s[s.length - 3] - B.x) < B.w / 2 && Math.abs(s[s.length - 1] - B.z) < B.d / 2, 'merdiven çatıya çıkmıyor'); }
  console.log('   bina', C.buildings.length, 'kutu', C.boxes.length, 'araba', C.cars.length, 'ağaç', C.trees.length);
};
T['yola düşünce araba ezer'] = () => {
  for (let k = 0; k < 25; k++) {
    const r = mk(), a = join(r, 'A', { key: 'K' });
    run(r, 3.2 + k * 0.13);
    const o = loopPoint(r.core.city.loops[k % 17], k * 9.1, {});
    a.state([o.x, 0.1, o.z], { flags: F_GROUND });
    if (a.p.st === DEAD) continue; // tam o anda araba geçiyordu
    assert.equal(a.p.st, ROAD);
    const ev0 = r.core.ev.find((x) => x.e === 'road');
    let min = 99;
    run(r, 4, () => { if (a.p.st === DEAD) return false; });
    assert.equal(a.p.st, DEAD, 'ezilmedi');
    const e = a.has('die'); assert.equal(e.c, 'car');
    const c = r.core.city.cars[ev0.c], q = carAt(r.core.city, c, ev0.t + ev0.T, r.core.boosts.get(c.i), {});
    min = Math.hypot(q.x - ev0.p[0], q.z - ev0.p[2]) - CAR_TYPES[c.type].l / 2; // araba gövdesi kuşun üstünde olmalı
    assert(min < 1.2, 'araba tam üstünde değil: ' + min.toFixed(2));
    assert(ev0.T >= 0.3 && ev0.T <= 7, 'süre ' + ev0.T);
  }
};
T['kaldırım: çocuk tutar, E ile kurtulunur'] = () => {
  for (let k = 0; k < 16; k++) {
    const r = mk(), a = join(r, 'A', { key: 'K' });
    run(r, 3.2);
    const [x, z] = ringPoint(r.core.city.blocks[k], k * 0.37, 21.5);
    a.state([x, 0.2, z], { flags: F_GROUND });
    assert.equal(a.p.st, CAUGHT);
    const e = r.core.ev.find((q) => q.e === 'catch');
    assert(e.t - r.core.time < 2 && e.t - r.core.time > 0.5);
    run(r, 2.2);
    const o = legAt(r.core.kids[e.k].leg, r.core.time, {});
    assert(Math.hypot(o.x - x, o.z - z) < 0.1, 'çocuk yanında değil');
    a.say({ t: 'esc' });
    assert.equal(a.p.st, FREE);
    run(r, 0.1); assert(a.has('free', (q) => q.w === 'esc'));
  }
};
T['kaldırım: kurtulamazsa yola fırlatılır ve ezilir'] = () => {
  for (let k = 0; k < 16; k++) {
    const r = mk(), a = join(r, 'A', { key: 'K' });
    run(r, 3.2);
    const [x, z] = ringPoint(r.core.city.blocks[k], k * 0.61, 20);
    a.state([x, 0.2, z], { flags: F_GROUND });
    const seen = new Set();
    run(r, 20, () => { seen.add(a.p.st); if (a.p.st === DEAD) return false; });
    assert(seen.has(CAUGHT) && seen.has(THROWN) && seen.has(ROAD) && seen.has(DEAD), [...seen].join());
    assert.equal(a.has('die').c, 'car');
  }
};
const above = (r, a, o, h) => { a.p.lastPoop = -9; a.state([o.x, h, o.z]); a.say({ t: 'poop', p: [o.x, h, o.z], v: [0, -2, 0], ts: r.core.time }); };
T['insana kaka: 10 XP, bağırıp en yakın binaya girer'] = () => {
  const r = mk(), a = join(r, 'A', { key: 'K' }); run(r, 3.2);
  const ped = r.core.peds.find((p) => { const o = legAt(p.leg, r.core.time, {}); return !o.hid && o.mv; });
  above(r, a, legAt(ped.leg, r.core.time, {}), 2.6);
  run(r, 0.6);
  assert.equal(a.p.xp, 10); assert(a.has('splat', (e) => e.k === 'ped'));
  assert(a.has('leg', (e) => e.k === 'p' && e.i === ped.i && e.l.m === 1), 'kaçmıyor');
  run(r, 16); assert(legAt(ped.leg, r.core.time, {}).hid || ped.leg.m === 0, 'binaya girmedi');
};
T['arabaya kaka: 5 XP'] = () => {
  const r = mk(), a = join(r, 'A', { key: 'K' }); run(r, 3.2);
  const C = r.core.city, c = C.cars[5], o = carAt(C, c, r.core.time + 0.2, null, {});
  above(r, a, o, 2.6); run(r, 0.6);
  assert.equal(a.p.xp, 5); assert(a.has('splat', (e) => e.k === 'car'));
};
T['çocuğa kaka: 30 XP, çatıya çıkıp terlik fırlatır'] = () => {
  let hits = 0;
  for (let k = 0; k < 16; k++) {
    const r = mk(), a = join(r, 'A', { key: 'K' }); run(r, 3.2);
    const kid = r.core.kids[k]; let o; // altından yetişkin geçmeyen bir an seç
    run(r, 60, () => { o = { ...legAt(kid.leg, r.core.time, {}) }; return r.core.peds.some((p) => { const q = legAt(p.leg, r.core.time, {}); return !q.hid && Math.hypot(q.x - o.x, q.z - o.z) < 3; }); });
    above(r, a, o, 2.3); run(r, 0.5);
    assert.equal(a.p.xp, 30); assert(a.has('angry'));
    run(r, 45, () => { a.state([o.x + 3, 14, o.z + 3]); return a.p.st === FREE; });
    assert(a.has('slip'), 'terlik yok');
    if (a.p.st === DEAD) { run(r, 0.1); hits++; assert.equal(a.has('die').c, 'slip'); }
    run(r, 40); assert(legAt(kid.leg, r.core.time, {}).y < 1, 'çocuk aşağı inmedi');
  }
  console.log('   duran hedefi vurma', hits, '/ 16'); assert(hits >= 9);
};
T['güvercine kaka: 20 XP'] = () => {
  const r = mk(), a = join(r, 'A', { key: 'K' }), b = join(r, 'B'); run(r, 3.2);
  b.state([0, 40, 0]); a.state([0, 43, 0]); a.say({ t: 'poop', p: [0, 43, 0], v: [0, -2, 0], ts: r.core.time });
  run(r, 1); assert.equal(a.p.xp, 20);
};
T['silah: güvercin ölür, insana ateş kafes'] = () => {
  const r = mk({ bots: 0 }), a = join(r, 'A', { key: 'K' }), b = join(r, 'B'); run(r, 3.2);
  for (let i = 0; i < 3; i++) { a.state([0, 40, 0], { flags: F_GUN | F_FLY }); b.state([10, 40, 0]); a.say({ t: 'shot', o: [0, 40.28, 0], d: [1, 0, 0], ts: r.core.time }); run(r, 0.4); }
  assert.equal(b.p.st, DEAD); assert.equal(b.has('die').c, 'gun'); assert.equal(a.p.kills, 1);
  const ped = r.core.peds.find((p) => !legAt(p.leg, r.core.time, {}).hid), o = { ...legAt(ped.leg, r.core.time, {}) };
  a.state([o.x, 6, o.z], { flags: F_GUN | F_FLY }); a.say({ t: 'shot', o: [o.x, 6, o.z], d: [0, -1, 0], ts: r.core.time });
  run(r, 0.1); assert.equal(a.has('die', (e) => e.i === a.p.i).c, 'cage');
  run(r, 2); a.say({ t: 'spawn' }); assert.equal(a.p.st, FREE);
};
T['çocuk tutarken üstüne kaka → arkadaşın kurtulur'] = () => {
  const r = mk(), a = join(r, 'A', { key: 'K' }), b = join(r, 'B'); run(r, 3.2);
  const [x, z] = ringPoint(r.core.city.blocks[0], 1.4, 21);
  b.state([x, 0.2, z], { flags: F_GROUND }); run(r, 2.4); assert.equal(b.p.st, CAUGHT);
  above(r, a, { x, z }, 2.6); run(r, 0.6);
  assert(b.p.st === FREE || a.p.xp === 20, 'kurtulmadı'); // pay: güvercinin kendisine de denk gelebilir
};

// ---------- kedi ----------
const W = F_WALK, KEDI = { key: 'K', cat: true };
const near = (r, a, o, y = o.y) => { a.p.lastClaw = -9; a.state([o.x, y, o.z + 1], { flags: W }); a.say({ t: 'claw', y: 0, rt: r.core.time }); };
const pos = (r, l) => ({ ...legAt(l, r.core.time, {}) });
const openPed = (r) => { let p; run(r, 60, () => { p = r.core.peds.find((q) => { const o = pos(r, q.leg); return !o.hid && o.mv && q.leg.m === 0 && !r.core.city.hitPoint(o.x, 0.5, o.z + 1) && ![...r.core.kids, ...r.core.peds].some((k) => { const w = pos(r, k.leg); return k !== q && Math.hypot(w.x - o.x, w.z - o.z) < 3.5; }); }); return !p; }); return p; };
T['kedi: kaldırımda doğar, çocuk tutmaz, sıçamaz'] = () => {
  const r = mk(), a = join(r, 'K', KEDI); assert.equal(a.p.cat, true); assert(a.p.pos[1] < 1 && r.core.city.blockAt(a.p.pos[0], a.p.pos[2]), 'yerde değil');
  run(r, 3.2); a.state(a.p.pos, { flags: W }); run(r, 1); assert.equal(a.p.st, FREE);
  a.say({ t: 'poop', p: a.p.pos, v: [0, -2, 0], ts: r.core.time }); run(r, 0.2); assert(!a.has('poop'));
};
T['kediye kaka 100 XP: hem mahalle kedisi hem kedi oyuncu'] = () => {
  const r = mk({ cats: 1, bots: 0 }), a = join(r, 'A', { key: 'K' }), b = join(r, 'K', { cat: true }); run(r, 3.2);
  const C = r.core.cats[0], o = pos(r, C.leg); assert(Math.hypot(o.x - a.p.pos[0], o.z - a.p.pos[2]) < 90 || Math.hypot(o.x - b.p.pos[0], o.z - b.p.pos[2]) < 90, 'kedi uzakta');
  let ok = false; run(r, 30, () => { const q = pos(r, C.leg); ok = ![...r.core.peds, ...r.core.kids].some((k) => { const w = pos(r, k.leg); return !w.hid && Math.hypot(w.x - q.x, w.z - q.z) < 3; }); return !ok; });
  above(r, a, pos(r, C.leg), 1.6); run(r, 0.6); assert.equal(a.p.xp, 100); assert(a.has('xp', (e) => e.k === 'cat')); assert.equal(C.leg.m, 1, 'kaçmıyor');
  b.state([0, 40, 0], { flags: W }); a.p.lastPoop = -9; a.state([0, 42, 0]); a.say({ t: 'poop', p: [0, 42, 0], v: [0, -2, 0], ts: r.core.time }); run(r, 0.8); assert.equal(a.p.xp, 200);
};
T['tırmık: güvercin 15, yetişkin 5 ve yoluna devam'] = () => {
  const r = mk({ bots: 3 }), a = join(r, 'K', KEDI), b = join(r, 'B'); run(r, 3.2);
  b.state([0, 40, 0]); a.p.lastClaw = -9; a.state([0, 40, 1], { flags: W }); a.say({ t: 'claw', y: 0, rt: r.core.time }); assert.equal(b.p.st, DEAD); assert.equal(a.p.xp, 15);
  run(r, 0.1); assert.equal(b.has('die').c, 'claw');
  const B = r.core.bots.find((q) => q.l.k === 0) || (run(r, 20, () => !r.core.bots.some((q) => q.l.k === 0)), r.core.bots.find((q) => q.l.k === 0)), o = botAt(B.l, r.core.time, {});
  a.p.lastClaw = -9; a.p.pos = [o.x, o.y, o.z + 0.4]; a.p.yaw = 0; a.say({ t: 'claw', y: 0, rt: r.core.time }); assert.equal(a.p.xp, 30); assert.equal(B.l.k, 2);
  // arkası dönükken tırmalayamaz
  const ped = openPed(r), q0 = pos(r, ped.leg); a.p.lastClaw = -9; a.state([q0.x, q0.y, q0.z + 1], { flags: W }); a.say({ t: 'claw', y: Math.PI, rt: r.core.time }); assert.equal(a.p.xp, 30);
  near(r, a, q0); assert.equal(a.p.xp, 35); assert.equal(ped.leg.m, 8, 'tutup bağırmıyor');
  a.p.lastClaw = -9; a.say({ t: 'claw', y: 0 }); assert.equal(a.p.xp, 35, 'aynı anda iki kez XP');
  a.state([0, 40, 0], { flags: W }); run(r, 2.5); assert.equal(ped.leg.m, 0); const q1 = pos(r, ped.leg); run(r, 1); const q2 = pos(r, ped.leg); assert(q2.hid || Math.hypot(q2.x - q1.x, q2.z - q1.z) > 0.5, 'yoluna devam etmiyor');
};
T['çocuğu tırmala: ağlar, anne koşar, terlik kediyi kâğıt yapar'] = () => {
  let hits = 0, late = 0;
  for (let i = 0; i < 16; i++) {
    const r = mk({ bots: 0 }), a = join(r, 'K', KEDI); run(r, 3.2);
    const k = r.core.kids[i]; let o; run(r, 90, () => { o = pos(r, k.leg); return k.st !== 'walk' || r.core.city.hitPoint(o.x, 0.5, o.z + 1) || !r.core.city.blockAt(o.x, o.z + 1) || r.core.peds.some((p) => { const w = pos(r, p.leg); return !w.hid && Math.hypot(w.x - o.x, w.z - o.z) < 3; }); });
    near(r, a, o); assert.equal(a.p.xp, 5); assert.equal(k.leg.m, 9); assert.equal(k.st, 'hurt');
    const t0 = r.core.time; run(r, 0.05); assert(a.has('mom', (e) => e.i === a.p.i)); assert(!pos(r, r.core.moms[i].leg).hid, 'anne çıkmadı');
    run(r, 40, () => { a.state([o.x, o.y, o.z + 1], { flags: W }); return a.p.st === FREE; });
    if (a.p.st === DEAD) { hits++; late = Math.max(late, r.core.time - t0); run(r, 0.1); assert.equal(a.has('die').c, 'slip'); assert(a.has('slip', (e) => e.m === i)); }
    run(r, 60); assert.equal(r.core.moms[i].st, 'in', 'anne eve dönmedi'); assert(pos(r, r.core.moms[i].leg).hid); assert(k.st !== 'hurt', 'çocuk takıldı');
  }
  console.log('   terlik isabeti', hits, '/ 16, en geç', late.toFixed(1), 'sn'); assert(hits >= 14);
};
T['kedi silahları: sniper 5, nişansız 10, nişanlı 5'] = () => {
  const r = mk({ bots: 0, max: 6 }), a = join(r, 'K', KEDI), sh = (w, ai, fl) => { a.state([0, 40, 0], { flags: F_GUN | fl | W }); a.say({ t: 'shot', w, a: ai, o: [0, 40.28, 0], d: [1, 0, 0], ts: r.core.time }); };
  let xp = 0; const duel = (w, ai, fl, n, add) => { const b = join(r, 'B' + n + add + w); run(r, 3.2); for (let i = 0; i < n; i++) { a.p.lastShot = -9; b.state([w === 2 ? 90 : 10, 40, 0]); assert.equal(b.p.st, FREE); sh(w, ai, fl); run(r, 0.1); } assert.equal(b.p.st, DEAD); xp += add; assert.equal(a.p.xp, xp); b.say({ t: 'bye' }); };
  duel(2, true, K_SNIPE | F_AIM, 1, 5); duel(1, false, 0, 3, 10); duel(1, true, F_AIM, 3, 5);
  a.p.lastShot = r.core.time; a.p.sn = true; r.core.ev.length = 0; run(r, 0.4); sh(2, true, K_SNIPE); assert(!r.core.ev.some((e) => e.e === 'shot'), 'sniper çok hızlı');
};
T['insana ateş eden: kedi mutfakta, güvercin kafeste; kucakta binaya götürülür'] = () => {
  for (const cat of [true, false]) {
    const r = mk({ bots: 0 }), a = join(r, 'K', { key: 'K', cat }), s = join(r, 'S'); run(r, 3.2);
    const ped = openPed(r), o = pos(r, ped.leg);
    a.state([o.x, 6, o.z], { flags: F_GUN | W }); a.say({ t: 'shot', w: 1, o: [o.x, 6, o.z], d: [0, -1, 0], ts: r.core.time }); run(r, 0.05);
    assert.equal(s.has('die').c, cat ? 'home' : 'cage'); const c = s.has('carry'); assert(c && c.k === 'p' && c.n === ped.i); assert.equal(ped.leg.m, 11);
    assert(c.T - c.q > 1.5 && c.T - c.q < 40, 'taşıma süresi ' + (c.T - c.q)); run(r, c.T - r.core.time + 0.1); assert(pos(r, ped.leg).hid, 'binaya girmedi');
    const e = pos(r, ped.leg); assert(ped.b.doors.some((d) => Math.hypot(d.x - e.x, d.z - e.z) < 0.1), 'kapıda değil'); run(r, 14); assert(ped.leg.m === 0 && !(ped.leg.t > r.core.time + 20));
  }
};
T['araba kediye çarpar: durur, yolcu kediyi arabaya taşır, trafik karışmaz'] = () => {
  for (let k = 0; k < 17; k++) {
    const r = mk({ bots: 0 }), a = join(r, 'K', KEDI), C = r.core.city; run(r, 3.2);
    const o = {}, q = {}, p = loopPoint(C.loops[k], k * 11.7 + 6, {}); run(r, 60, () => { a.state([p.x, 0, p.z], { flags: W }); return a.p.st === FREE; }); run(r, 0.05);
    assert.equal(a.has('die')?.c, 'vet', 'çarpmadı'); const h = a.has('halt'), c = a.has('carry'); assert.equal(h.l, k); assert.equal(c.k, 'h'); assert(c.t < c.q && c.q < c.T);
    const car = C.cars[c.v], pr = {}; carAt(C, car, h.t, null, pr); let back = 0;
    for (let t = h.t; t < h.t + 36; t += 0.1) {
      carAt(C, car, t, null, o); carAt(C, car, t + 0.1, null, q); const mv = (q.x - o.x) * o.hx + (q.z - o.z) * o.hz; back = Math.min(back, mv); assert(mv < 1.9, 'araba zıpladı ' + mv);
      if (t > h.t + 1 && t < h.t + h.T - 0.2) assert(Math.abs(mv) < 0.01, 'araba durmadı');
    }
    assert(back > -0.02, 'araba geri gitti ' + back);
    // taşıma bitince araba hâlâ yerinde, yolcu kapıda kaybolur
    assert(c.T < h.t + h.T, 'araba erken kalktı ' + (c.T - h.t)); carAt(C, car, c.T, null, o); const w = legAt(r.core.aids[c.n].leg, r.core.time, {}); void w;
    run(r, c.T - r.core.time - 0.05); const m = pos(r, r.core.aids[c.n].leg); assert(Math.hypot(m.x - o.x, m.z - o.z) < 1.9, 'yolcu arabada değil'); run(r, 0.3); assert(pos(r, r.core.aids[c.n].leg).hid);
    a.say({ t: 'spawn' }); assert.equal(a.p.st, FREE);
  }
};
T['görünmezlik: 10 sn sürer, 5 sn sonra açılır, yeri güvercine gönderilmez'] = () => {
  const r = mk({ bots: 0 }), a = join(r, 'K', KEDI), b = join(r, 'B'), c = join(r, 'C', { cat: true }); run(r, 3.2); const P = [...a.p.pos]; let duck = true;
  const step = (s) => run(r, s, () => { a.state(P, { flags: duck ? W | K_DUCK : W }); b.snap = c.snap = null; });
  const sees = (x) => { let n = 0; run(r, 1.2, () => { x.snap = null; a.state(P, { flags: duck ? W | K_DUCK : W }); if (x.snap?.list.some((q) => q.i === a.p.i)) n++; }); return n > 0; };
  const at = (x) => { let n = false; x.h.conn.send = ((f) => (d) => { f(d); if (typeof d !== 'string' && unpackSnap(new DataView(d)).list.some((q) => q.i === a.p.i)) n = true; })(x.h.conn.send); return () => { const v = n; n = false; return v; }; };
  void sees; const gb = at(b), gc = at(c);
  step(0.3); assert(a.p.hid); assert(b.has('hide', (e) => e.i === a.p.i && e.h === 1 && e.s === 1)); gb(); gc(); step(2); assert(!gb(), 'güvercin görüyor'); assert(gc(), 'kedi görmüyor');
  duck = false; step(0.3); assert(!a.p.hid); gb(); step(1.1); assert(gb(), 'kalkınca görünmüyor'); duck = true; step(0.3); assert(a.p.hid, 'süre bitmeden yeniden eğildi');
  step(7); assert(!a.p.hid); assert.equal(a.p.hide.s, 2); step(3); assert(!a.p.hid, 'erken açıldı'); step(3); assert(a.p.hid, '5 sn sonra açılmadı');
};
T['kedi kediye: kabarır, 10 sn sonra geçer; silahla ruhu çıkar'] = () => {
  const r = mk({ cats: 1, bots: 0 }), a = join(r, 'K', KEDI), b = join(r, 'L', { cat: true }); run(r, 3.2); const C = r.core.cats[0], o = pos(r, C.leg);
  near(r, a, o); run(r, 0.05); let e = a.has('arch'); assert.deepEqual([e.a, e.b], [['P', a.p.i], ['C', 0]]); assert.equal(C.st, 'arch'); assert.equal(C.leg.m, 3); assert.equal(a.p.xp, 0);
  a.state([0, 40, 0], { flags: W }); run(r, 9.5); assert.equal(C.st, 'arch'); run(r, 1); assert.equal(C.st, 'walk', 'düzelmedi');
  b.state([0, 40, -1], { flags: W }); a.p.lastClaw = -9; a.state([0, 40, 0], { flags: W }); a.say({ t: 'claw', y: 0, rt: r.core.time }); run(r, 0.05); assert.equal(Math.round(b.p.hp), 80); assert(a.has('arch', (x) => x.b[0] === 'P' && x.b[1] === b.p.i));
  b.state([10, 40, 0], { flags: W }); a.state([0, 40, 0], { flags: W | F_GUN | K_SNIPE }); a.say({ t: 'shot', w: 2, o: [0, 40.28, 0], d: [1, 0, 0], ts: r.core.time }); assert.equal(b.p.st, DEAD); run(r, 0.05); assert.equal(b.has('die').c, 'gun');
  const q = pos(r, C.leg); for (let i = 0; i < 9 && C.st !== 'dead'; i++) { const w = pos(r, C.leg); a.p.lastShot = -9; a.state([w.x, 8, w.z], { flags: W | F_GUN | K_SNIPE }); a.say({ t: 'shot', w: 2, o: [w.x, 8, w.z], d: [0, -1, 0], ts: r.core.time }); if (a.p.st === DEAD) break; run(r, 0.1); } void q;
  if (a.p.st === FREE) { assert.equal(C.st, 'dead'); assert(a.has('catdie')); run(r, 13); assert.notEqual(C.st, 'dead'); assert.equal(C.hp, 100); }
};
T['yabani güvercin görünür kediden kaçar, görünmezden kaçmaz'] = () => {
  for (const hid of [false, true]) {
    const r = mk({ bots: 1 }), a = join(r, 'K', KEDI); run(r, 3.2); const B = r.core.bots[0]; run(r, 60, () => B.l.k !== 0 || r.core.time - B.l.t > 0.2); const tok = B.tok, at = B.l.a; let n = 0;
    run(r, 1.6, () => { a.state([at[0] + 2, at[1], at[2]], { flags: hid ? W | K_DUCK : W }); n++; }); assert(n); if (hid) assert.equal(B.tok, tok, 'görünmez kediden kaçtı'); else assert.notEqual(B.tok, tok, 'kaçmadı');
  }
};
T['şifre, kapasite, sürüm, kurucu çıkınca kapanma'] = () => {
  const r = mk({ pass: '123', max: 2 });
  const a = join(r, 'A', { key: 'K' });
  assert.equal(join(r, 'X', { pass: 'yok' }).closed[0], 4001);
  const b = join(r, '<b>B</b>', { pass: '123' }); assert.equal(b.p.name, 'bB/b');
  assert.equal(join(r, 'C', { pass: '123' }).closed[0], 4002);
  const w = r.open({ send() {}, close(c) { w.x = c; } }); r.message(w, JSON.stringify({ t: 'hello', v: 99 })); assert.equal(w.x, 4003);
  run(r, 1); assert.equal(r.info().n, 2);
  a.say({ t: 'bye' }); assert(r.closed); assert.equal(b.closed[0], 4000);
};
T['bozuk paketler sunucuyu düşürmez'] = () => {
  const r = mk(), a = join(r, 'A', { key: 'K' });
  for (const s of ['', '{', 'null', '[]', '{"t":"poop"}', '{"t":"shot","o":[1,2],"d":"x"}', '{"t":"poop","p":[null,1,2],"v":[1,2,3]}', '{"t":"__proto__"}', '{"t":"claw"}', '{"t":"claw","y":"x","rt":{}}']) { r.message(a.h, s); a.p.cat = !a.p.cat; } a.p.cat = false;
  r.message(a.h, new ArrayBuffer(3)); run(r, 1); assert(a.snap);
};
T['uzun koşu: 10 dk, 8 oyuncu rastgele'] = () => {
  const r = mk({ max: 8, cats: 2 }), ps = [];
  for (let i = 0; i < 8; i++) ps.push(join(r, 'P' + i, { cat: i % 2 === 1, ...(i ? {} : { key: 'K' }) }));
  let n = 0, bytes = 0; const t0 = performance.now();
  for (let i = 0; i < 600 * 30; i++) {
    ms += 1000 / 30; r.tick(ms);
    for (const a of ps) {
      bytes = 0;
      if (a.p.st === DEAD) { a.say({ t: 'spawn' }); continue; }
      if (a.p.st === FREE) { a.q = a.q || [0, 20, 0]; a.q = a.q.map((v, k) => Math.max(k === 1 ? 0.2 : -112, Math.min(k === 1 ? 30 : 112, v + (Math.random() - 0.52) * 2))); a.state(a.q, { flags: (Math.random() < 0.5 ? F_GUN : 0) | (a.q[1] < 0.3 ? F_GROUND : F_FLY) }); }
      if (a.p.cat && a.p.st === FREE && Math.random() < 0.1) { const m = r.core.kids[(Math.random() * 16) | 0], o = legAt((Math.random() < 0.5 ? m : r.core.peds[(Math.random() * 48) | 0]).leg, r.core.time, {}); a.p.pos = [o.x, o.y, o.z + 0.8]; a.say({ t: 'claw', y: 0 }); }
      if (Math.random() < 0.05) a.say({ t: 'poop', p: a.p.pos, v: [0, -2, 0], ts: r.core.time });
      if (Math.random() < 0.03) a.say({ t: 'shot', o: a.p.pos, d: [Math.random() - 0.5, -0.4, Math.random() - 0.5], ts: r.core.time });
      n += a.log.length; a.log.length = 0;
    }
  }
  for (const k of [...r.core.kids, ...r.core.moms, ...r.core.cats, ...r.core.peds]) { const o = legAt(k.leg, r.core.time, {}); assert(Number.isFinite(o.x + o.y + o.z)); }
  console.log(`   ${n} olay, adım başına ${((performance.now() - t0) / 18000).toFixed(3)} ms, zamanlayıcı ${r.core.timers.length}`);
  assert(r.core.timers.length < 600);
};

// testler üç süreçte aynı anda koşar; ad vererek tek test de çalıştırılabilir
const [only, part] = process.argv.slice(2);
if (!only) {
  const { spawn } = await import('node:child_process');
  const codes = await Promise.all([0, 1, 2].map((n) => new Promise((ok) => { let o = ''; const p = spawn(process.execPath, [process.argv[1], '*', String(n)]); p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { o += d; }); p.on('close', (c) => { console.log(o.trimEnd()); ok(c); }); })));
  const bad = codes.filter(Boolean).length; console.log(bad ? 'HATA VAR' : 'Hepsi geçti'); process.exit(bad ? 1 : 0);
}
let bad = 0;
Object.entries(T).forEach(([k, f], i) => {
  if (only === '*' ? i % 3 !== +part : !k.includes(only)) return; const t0 = performance.now();
  try { f(); console.log('✔', k, `(${((performance.now() - t0) / 1000).toFixed(1)} sn)`); } catch (e) { bad++; console.log('✘', k, '\n  ', e.stack.split('\n').slice(0, 4).join('\n   ')); }
});
process.exit(bad ? 1 : 0);
