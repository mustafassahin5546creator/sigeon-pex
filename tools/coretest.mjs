// Çekirdek kural testleri (ağ yok, sahte bağlantı): node tools/coretest.mjs
import assert from 'node:assert/strict';
import { RoomHost } from '../shared/room.js';
import { packState, STATE_LEN, unpackSnap } from '../shared/protocol.js';
import { legAt, carAt, loopPoint, CAR_TYPES, ringPoint } from '../shared/city.js';
import { VERSION, FREE, ROAD, CAUGHT, THROWN, DEAD, F_GUN, F_GROUND, F_FLY } from '../shared/util.js';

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
  for (const s of ['', '{', 'null', '[]', '{"t":"poop"}', '{"t":"shot","o":[1,2],"d":"x"}', '{"t":"poop","p":[null,1,2],"v":[1,2,3]}', '{"t":"__proto__"}']) r.message(a.h, s);
  r.message(a.h, new ArrayBuffer(3)); run(r, 1); assert(a.snap);
};
T['uzun koşu: 10 dk, 8 oyuncu rastgele'] = () => {
  const r = mk({ max: 8 }), ps = [];
  for (let i = 0; i < 8; i++) ps.push(join(r, 'P' + i, i ? {} : { key: 'K' }));
  let n = 0, bytes = 0; const t0 = performance.now();
  for (let i = 0; i < 600 * 30; i++) {
    ms += 1000 / 30; r.tick(ms);
    for (const a of ps) {
      bytes = 0;
      if (a.p.st === DEAD) { a.say({ t: 'spawn' }); continue; }
      if (a.p.st === FREE) { a.q = a.q || [0, 20, 0]; a.q = a.q.map((v, k) => Math.max(k === 1 ? 0.2 : -112, Math.min(k === 1 ? 30 : 112, v + (Math.random() - 0.52) * 2))); a.state(a.q, { flags: (Math.random() < 0.5 ? F_GUN : 0) | (a.q[1] < 0.3 ? F_GROUND : F_FLY) }); }
      if (Math.random() < 0.05) a.say({ t: 'poop', p: a.p.pos, v: [0, -2, 0], ts: r.core.time });
      if (Math.random() < 0.03) a.say({ t: 'shot', o: a.p.pos, d: [Math.random() - 0.5, -0.4, Math.random() - 0.5], ts: r.core.time });
      n += a.log.length; a.log.length = 0;
    }
  }
  for (const k of r.core.kids) { const o = legAt(k.leg, r.core.time, {}); assert(Number.isFinite(o.x + o.y + o.z)); }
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
