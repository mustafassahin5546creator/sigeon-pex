// Görünen dünya: sunucudan gelen olayları sahneye çevirir
import * as THREE from 'three';
import { buildCity, prepLeg, legAt, botAt, carAt, CURB } from '../shared/city.js';
import { FREE, ROAD, CAUGHT, THROWN, DEAD, F_FLY, F_GUN, F_WALK, F_FAST, K_JET, clamp, lerp, smooth } from '../shared/util.js';
import { buildCityMesh, buildSky } from './render/citymesh.js';
import { Crowd, Traffic, Blobs } from './render/crowd.js';
import { Pigeon } from './render/pigeon.js';
import { Cat, Soul } from './render/cat.js';
import { Effects, nameTag } from './render/effects.js';
import { Paper } from './render/scenes.js';
import { COLORS, COATS } from './cosmetics.js';

const SAY = {
  ped: ['ÜSTÜME SIÇTI!', 'İĞRENÇ!', 'AAAA!', 'YENİ GÖMLEĞİM!', 'PİS KUŞ!', 'SAÇIM!', 'KISMETTİR DERLER AMA…', 'IYYY!'],
  car: ['YENİ YIKATMIŞTIM!', 'ARABAM!', 'DÜT DÜÜÜT!', 'CAMIM BATTI!', 'ULAN GÜVERCİN!'],
  kid: ['GÖRÜRSÜN SEN!', 'TERLİK GELİYOR!', 'BİTTİN SEN!', 'YAKALARSAM…'],
  grab: ['YAKALADIM!', 'KUŞ TUTTUM!', 'ANNE KUŞ BULDUM!'], toss: ['UÇ BAKALIM!', 'HADİ YOLA!'], cry: ['KAÇTI YAAA!', 'ELİMİ GAGALADI!'], laugh: ['HAHAHA!', 'OH OLSUN!'],
  leg: ['AAAH BACAĞIM!', 'TIRMALADI BENİ!', 'KUDUZ İĞNESİ LAZIM!', 'PANTOLONUM!', 'PİST PİST!'], mum: ['ANNEEE!', 'ANNE TIRMALADI!', 'ÜÜÜÜ ANNEE!'],
  mom: ['KİM TIRMALADI ÇOCUĞUMU?', 'GEL BURAYA PİS KEDİ!', 'TERLİĞİMİ GÖRÜRSÜN!'], hush: ['GEÇTİ KUZUM GEÇTİ', 'KAÇTI HAİN KEDİ'], good: ['BİR DAHA GELMESİN!', 'TAM İSABET!'], ouch: ['BANA MI TIRMIK?', 'ŞİMDİ BİTTİN!'],
  vet: ['VETERİNERE YETİŞELİM!', 'DAYAN KEDİCİK!'], home: ['VAH YAVRUM, EVE GEL', 'SENİ EVE ALALIM'],
};
const coat = (r) => { const c = COATS[r.cos.color] || COATS[0]; return [c.b, c.s, c.b2]; }, plume = (r) => { if (r.cat) return coat(r); const c = COLORS[r.cos.color] || COLORS[0]; return [c.b, c.b2, c.bar]; };
const turnTo = (a, b, k) => a + (((b - a + Math.PI) % 6.283185 + 6.283185) % 6.283185 - Math.PI) * k;
const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), SP = new THREE.Sphere();
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class World {
  constructor(sound) {
    this.sound = sound; this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog('#f2d9b6', 110, 430);
    this.city = buildCity(1923); this.time = 0;
    this.scene.add(new THREE.HemisphereLight('#d6e8fb', '#d3a781', 2.35));
    this.sun = new THREE.DirectionalLight('#ffe0b3', 2.5); this.sunDir = new THREE.Vector3(0.55, 0.62, 0.35).normalize(); this.scene.add(this.sun, this.sun.target);
    this.cityMesh = buildCityMesh(this.city); this.scene.add(this.cityMesh); this.sky = buildSky(); this.scene.add(this.sky);
    this.crowd = new Crowd(this.scene); this.traffic = new Traffic(this.scene, this.city); this.blobs = new Blobs(this.scene); this.fx = new Effects(this.scene);
    this.players = new Map(); this.bots = []; this.legs = []; this.boosts = new Map(); this.papers = []; this.cats = []; this.carries = []; this.souls = []; this.arches = new Map(); this.o = {}; this.me = -1; this.delay = 0.1; this.on = () => {};
    this.sunAt = new THREE.Vector3(1e9, 0, 0);
  }

  // yalnızca oyuncu epey yer değiştirince gölge haritası yeniden çizilir (zayıf bilgisayar dostu)
  shadows(renderer, size) {
    const on = size > 0; renderer.shadowMap.enabled = on; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFShadowMap; this.sun.castShadow = on; this.renderer = renderer;
    if (on) { const c = this.sun.shadow.camera, r = size > 1500 ? 85 : 65; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 330; c.updateProjectionMatrix(); this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.2; }
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); this.sunAt.x = 1e9;
  }

  reset(w) {
    for (const r of this.players.values()) this.drop(r); this.players.clear(); for (const b of this.bots) this.scene.remove(b.pig.group); for (const p of this.papers) p.dispose(); this.papers = []; this.fx.clear(); for (const s of this.souls) s.dispose(); this.souls = []; for (const c of this.carries) this.uncarry(c); this.carries = []; this.arches.clear(); this.crowd.mark = [];
    for (const c of this.cats) { this.scene.remove(c.cat.group, c.tag); c.cat.dispose(); c.tag.material.map.dispose(); c.tag.material.dispose(); } this.city.halts = []; for (const h of w.halts || []) this.city.halts[h.l] = h;
    this.me = w.you; this.time = w.t; this.boosts.clear(); for (const b of w.boosts) this.boost(b.c, b);
    this.legs = [...w.peds, ...w.kids, ...(w.moms || []), ...(w.aids || [])].map((l) => prepLeg({ ...l }));
    this.cats = (w.cats || []).map((l, i) => { const cos = { color: [1, 5, 0, 6][i % 4], neck: 4 }, cat = new Cat(cos), tag = nameTag('KEDİ'); this.scene.add(cat.group, tag); return { i, l: prepLeg({ ...l }), cat, tag, cos, x: 0, y: -50, z: 0, vx: 0, vz: 0, yaw: 0, ak: 0 }; });
    this.bots = w.bots.map((l, i) => { const pig = new Pigeon({ color: [0, 0, 1, 3, 0, 8][i % 6] }); this.scene.add(pig.group); return { l, pig, px: 0, py: 0, pz: 0, col: [0, 0, 1, 3, 0, 8][i % 6] }; });
    for (const p of w.players) this.join(p);
  }
  boost(c, b) { const l = this.boosts.get(c) || []; l.push(b); this.boosts.set(c, l.filter((q) => this.time < q.t + q.T + 9)); }

  join(p) {
    if (this.players.has(p.i)) this.drop(this.players.get(p.i));
    const r = { i: p.i, name: p.n, cat: !!p.ct, hid: false, gone: p.i !== this.me, hide: { s: 0, T: 0 }, ak: 0, cos: p.c, xp: p.x, k: p.k, d: p.d, st: p.st === FREE ? FREE : DEAD, hp: p.hp, rtt: 0, buf: [], x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, flags: 0, ev: null, me: p.i === this.me, flapT: 0 };
    r.pig = r.cat ? new Cat(p.c) : new Pigeon(p.c); r.pig.group.visible = false; this.scene.add(r.pig.group);
    if (!r.me) { r.tag = nameTag(p.n); this.scene.add(r.tag); r.tag.visible = false; }
    this.players.set(p.i, r); return r;
  }
  drop(r) { this.scene.remove(r.pig.group); r.pig.dispose?.(); this.calm('P' + r.i); if (r.tag) { this.scene.remove(r.tag); r.tag.material.map.dispose(); r.tag.material.dispose(); } this.players.delete(r.i); }
  mine() { return this.players.get(this.me); }

  snap(s) {
    for (const q of s.list) {
      const r = this.players.get(q.i); if (!r || r.me) continue;
      const l = r.buf[r.buf.length - 1]; if (l && q.t <= l.t) continue;
      r.buf.push(q); if (!r.hid || this.mine()?.cat) r.gone = false; if (r.buf.length > 40) r.buf.shift();
    }
  }

  man(kind, i) { return this.crowd.out[this.crowd.id(kind, i)]; }
  legOf(kind, i) { return this.legs[this.crowd.id(kind, i)]; }
  manPos(kind, i) { return () => { const o = this.man(kind, i); return o && !o.hid && o.x !== undefined ? [o.x, o.y + (kind === 'kid' || kind === 'k' ? 1.75 : 2.15), o.z] : null; }; }

  // kabarmış kedinin rakibi: k 'P' oyuncu, 'C' mahalle kedisi
  foe(id) { const a = this.arches.get(id); if (!a || this.time > a.T) return null; const q = a.k === 'P' ? this.players.get(a.i) : this.cats[a.i]; return q && (a.k === 'C' || (q.st === FREE && !q.gone)) ? q : null; }
  calm(id) { const a = this.arches.get(id); this.arches.delete(id); if (a) this.arches.delete(a.k + a.i); }
  uncarry(c) { this.scene.remove(c.pig.group); c.pig.dispose?.(); }
  rp(i) { const r = this.players.get(i); return r ? [r.x, r.y, r.z] : null; }

  apply(e) {
    const S = this.sound, r = e.i !== undefined ? this.players.get(e.i) : null;
    switch (e.e) {
      case 'join': if (!this.players.has(e.p.i)) this.join(e.p); break;
      case 'leave': if (r) this.drop(r); break;
      case 'leg': {
        if (e.k === 'c') { const C = this.cats[e.i]; if (C) C.l = prepLeg({ ...e.l }); break; }
        const kid = e.k === 'k', m = e.l.m, at = [e.l.p[0], e.l.p[1] + 1.4, e.l.p[2]], was = this.legOf(e.k, e.i)?.m; this.legs[this.crowd.id(e.k, e.i)] = prepLeg({ ...e.l });
        if (m === 8) { this.fx.bubble(pick(SAY.leg), this.manPos('ped', e.i), 2.4); S.play('scream', at); }
        else if (e.k === 'm' && (m === 4 || m === 6)) this.fx.bubble(pick(m === 4 ? SAY.hush : SAY.good), this.manPos('mom', e.i), 2);
        else if (e.k === 'h' && m === 12) this.fx.bubble(pick(SAY.vet), this.manPos('aid', e.i), 2.2);
        else if (kid && m === 9) { this.fx.bubble(pick(SAY.mum), this.manPos('kid', e.i), 3); S.play('cry', at); }
        if (kid) { const f = this.manPos('kid', e.i); if (e.l.m === 7) this.fx.bubble(pick(SAY.toss), f, 1.8); else if (e.l.m === 6) this.fx.bubble(pick(was === 9 || this.man('kid', e.i)?.y > 1 ? SAY.laugh : SAY.cry), f, 1.8); else if (e.l.m === 3) this.fx.bubble(pick(SAY.grab), f, 2); }
        break;
      }
      case 'bot': { const b = this.bots[e.i]; if (b) b.l = e.l; break; }
      case 'botdie': { const b = this.bots[e.i]; if (b) { const c = COLORS[b.col]; this.fx.feathers(e.p[0], e.p[1], e.p[2], 26, [c.b, c.b2, c.bar]); S.play('hurt', e.p); } break; }
      case 'boost': this.boost(e.c, { t: e.t, T: e.T, D: e.D }); break;
      case 'poop': if (e.o !== this.me) { this.fx.poop(e.id, e.p, e.v, e.t); S.play('poop', e.p); } else this.fx.poops.delete('m' + e.c), this.fx.poop(e.id, e.p, e.v, e.t); break;
      case 'splat': this.splat(e); break;
      case 'slip': this.fx.slip(e.id, e.p, e.v, e.t, e.x); S.play('whoosh', e.p); break;
      case 'angry': { S.play('scream', this.manPos('kid', e.k)(), -1); this.fx.bubble(pick(SAY.kid), this.manPos('kid', e.k), 2.6, '#fff', '#cf2027'); break; }
      case 'xp': if (r) { r.xp = e.x; } break;
      case 'pings': for (const [i, v] of e.l) { const q = this.players.get(i); if (q) q.rtt = v; } break;
      case 'coo': if (r && !(r.gone && r.cat)) S.play(r.cat ? 'meow' : 'coo', this.rp(e.i)); break;
      // ---------- kedi olayları ----------
      case 'claw': { if (r && !r.me) { r.pig.swipe?.(); S.play('claw', r.gone ? e.p : this.rp(e.i)); } if (e.p) { this.fx.slash([e.p[0], e.p[1] + (e.k === 'ped' || e.k === 'kid' || e.k === 'mom' ? 0.5 : 0.35), e.p[2]]); S.play('rip', e.p); } break; }
      case 'hide': if (r) { r.hide = { s: e.s, T: e.T }; const h = !!e.h; if (h !== r.hid) { r.hid = h; if (!r.me) { r.buf.length = 0; if (h && !this.mine()?.cat) r.gone = true; } } } break;
      case 'arch': { const [a, b] = [e.a, e.b]; this.arches.set(a[0] + a[1], { k: b[0], i: b[1], T: e.T }); this.arches.set(b[0] + b[1], { k: a[0], i: a[1], T: e.T }); const q = b[0] === 'P' ? this.players.get(b[1]) : this.cats[b[1]]; if (q) S.play('hiss', [q.x, q.y, q.z]); break; }
      case 'cathurt': { const C = this.cats[e.i]; if (C) { this.fx.feathers(C.x, C.y + 0.4, C.z, 9, coat(C), 2); S.play('yowl', [C.x, C.y, C.z]); } break; }
      case 'catdie': { const C = this.cats[e.i]; if (C) { this.calm('C' + e.i); this.fx.feathers(e.p[0], e.p[1] + 0.4, e.p[2], 22, coat(C)); S.play('yowl', e.p); S.play('soul', e.p); this.souls.push(new Soul(this.scene, e.p, e.y, C.cos, this.time)); C.fall = { t: this.time, p: e.p, y: e.y }; } break; }
      case 'mom': { this.fx.bubble(pick(SAY.mom), this.manPos('mom', e.m), 3, '#fff', '#cf2027'); S.play('scream', this.manPos('kid', e.k)()); break; }
      case 'ouch': { const p = this.manPos('mom', e.i); this.fx.bubble(pick(SAY.ouch), p, 2, '#fff', '#cf2027'); S.play('scream', p()); break; }
      case 'halt': this.city.halts[e.l] = { t: e.t, T: e.T, o: e.o }; break;
      case 'carry': if (r) { const pig = r.cat ? new Cat(r.cos) : new Pigeon(r.cos); pig.group.visible = false; this.scene.add(pig.group); this.carries.push({ e, pig, cat: r.cat, who: r.i }); if (e.k !== 'h') this.fx.bubble(pick(r.cat ? SAY.home : ['KAFESİN HAZIR!', 'EVE GİDİYORUZ KUŞUM']), this.manPos(e.k, e.n), 2.6); } break;
      case 'mash': if (r && !r.me) S.play('flap', this.rp(e.i), 1.4); break;
      case 'shot': { if (e.o !== this.me) { const q = this.players.get(e.o); this.fx.tracer(q && !q.gone ? [q.x, q.y + (q.cat ? 0.5 : 0.35), q.z] : e.a, e.b); S.play(e.w === 2 ? 'snipe' : 'shot', e.a); q?.pig.shoot(); } if (e.k === 'w') { this.fx.burst(e.b[0], e.b[1], e.b[2], 6, '#cbbd9e', 2, 0.7, 0.45); } break; }
      case 'hurt': if (r) { r.hp = e.hp; const p = this.rp(e.i); if (!r.gone) this.fx.feathers(p[0], p[1] + 0.3, p[2], 7, plume(r)); S.play(r.cat ? 'yowl' : 'hurt', p); } break;
      case 'spawn': if (r) { r.gone = r.hid = false; r.hide = { s: 0, T: 0 }; r.pig.setAlpha?.(1); this.calm('P' + r.i); r.st = FREE; r.hp = 100; r.ev = null; r.buf.length = 0; r.fall = null; r.x = e.p[0]; r.y = e.p[1]; r.z = e.p[2]; r.yaw = e.y; r.vx = r.vy = r.vz = 0; r.flags = 0; r.pig.dirtT = -99; r.safe = e.t; } break;
      case 'free': if (r) { r.st = FREE; r.ev = null; r.buf.length = 0; r.x = e.p[0]; r.y = e.p[1]; r.z = e.p[2]; if (e.w !== 'busy') S.play('free', e.p); } break;
      case 'road': if (r) { r.st = ROAD; r.ev = { ...e, f: [r.x, r.y, r.z] }; S.play('engine', e.p, e.T); S.play('horn', e.p); } break;
      case 'catch': if (r) { r.st = CAUGHT; r.ev = { ...e, f: [r.x, r.y, r.z] }; S.play('grab', e.p); } break;
      case 'thrown': if (r) { r.st = THROWN; r.ev = e; S.play('whoosh', e.a); } break;
      case 'die': if (r) this.die(r, e); break;
      default:
    }
    this.on(e);
  }

  splat(e) {
    const S = this.sound, [x, y, z] = e.p; this.fx.poops.delete(e.id); S.play('splat', e.p);
    this.fx.burst(x, y + 0.05, z, 9, '#fbfbf0', 2.2, 0.8, 0.45);
    if (e.k === 'w') this.fx.splat(x, y, z, e.n, 0.75);
    else if (e.k === 'car') { this.fx.attach('car', e.i, e.l, this.time, 0.8); this.traffic.honk.set(e.i, this.time); S.play('horn', e.p); this.fx.bubble(pick(SAY.car), () => { const o = this.traffic.pos[e.i]; return [o.x, 2.5, o.z]; }, 2.2); }
    else if (e.k === 'cat') { const C = this.cats[e.i]; if (C) C.cat.dirtT = this.time; S.play('yowl', e.p); }
    else if (e.k === 'ped' || e.k === 'kid' || e.k === 'mom') { this.fx.attach(e.k, e.i, e.l, this.time, 0.42); S.play('scream', e.p, e.k === 'kid' ? -1 : 1); if (e.k === 'ped') this.fx.bubble(pick(SAY.ped), this.manPos('ped', e.i), 2.4); } else if (e.k === 'pig') { const r = this.players.get(e.i); if (r) r.pig.dirtT = this.time; S.play(r?.cat ? 'yowl' : 'coo', e.p); } else if (e.k === 'bot') { const b = this.bots[e.i]; if (b) b.pig.dirtT = this.time; S.play('coo', e.p); }
  }

  die(r, e) {
    r.paper = r.soul = null; const S = this.sound, c = plume(r), p = r.me && r.st === FREE ? [r.x, r.y, r.z] : e.p; r.d = e.d;
    r.st = DEAD; r.ev = null; r.fall = null;
    this.calm('P' + r.i); r.hid = false; r.pig.setAlpha?.(1);
    const by = this.players.get(e.b); if (by && (e.c === 'gun' || e.c === 'claw')) by.k++;
    if (e.c === 'car' || e.c === 'slip') { S.play(e.c === 'car' ? 'crush' : 'slap', p); S.play('paper', p); this.fx.feathers(p[0], p[1] + 0.3, p[2], 14, c); const q = new Paper(this.scene, p, r.yaw, r.cos.color, e.c, this.time, r.cat); q.who = r.i; this.papers.push(q); r.paper = q; }
    else if (e.c === 'gun' || e.c === 'claw') {
      S.play(r.cat ? 'yowl' : 'hurt', p); this.fx.feathers(p[0], p[1] + 0.3, p[2], r.cat ? 18 : 30, c, r.cat ? 2.5 : 4); r.fall = { p: [...p], v: [r.vx * 0.5, 3, r.vz * 0.5], t: this.time };
      if (r.cat) { r.fall.v = [r.vx * 0.3, 1.5, r.vz * 0.3]; S.play('soul', p); r.soul = new Soul(this.scene, p, r.yaw, r.cos, this.time); this.souls.push(r.soul); } // ruhu yukarı süzülür
    } else if (e.c === 'vet') { S.play('crush', p); S.play('yowl', p); this.fx.feathers(p[0], p[1] + 0.3, p[2], 10, c, 2); } else this.fx.feathers(p[0], p[1] + 0.3, p[2], 6, c, 1.5); // kafes, ev: 'carry' olayı taşır
  }

  // oyuncunun bu karede nerede olduğu (kendi serbest uçuşu hariç)
  place(r, dt) {
    const t = this.time, e = r.ev;
    if (r.st === ROAD && e) { const k = smooth((t - e.t) / 0.4); r.x = lerp(e.f[0], e.p[0], k); r.z = lerp(e.f[2], e.p[2], k); r.y = lerp(e.f[1], 0.02, k) + Math.sin(k * Math.PI) * 0.5; r.vx = r.vy = r.vz = 0; return 'limp'; }
    if (r.st === CAUGHT && e) {
      const kd = this.man('kid', e.k), k = smooth((t - e.t) / 0.25);
      if (t < e.t || !kd || kd.x === undefined) { r.x = lerp(r.x, e.p[0], 1 - Math.exp(-12 * dt)); r.z = lerp(r.z, e.p[2], 1 - Math.exp(-12 * dt)); r.y = CURB + Math.abs(Math.sin(t * 9)) * 0.12; return 'limp'; }
      r.yaw = kd.yaw + Math.PI; r.x = lerp(e.p[0], kd.x - Math.sin(kd.yaw) * 0.5, k); r.z = lerp(e.p[2], kd.z - Math.cos(kd.yaw) * 0.5, k); r.y = lerp(CURB, kd.y + 0.92, k); return 'held';
    }
    if (r.st === THROWN && e) { const k = clamp((t - e.t) / e.T, 0, 1); r.x = lerp(e.a[0], e.b[0], k); r.z = lerp(e.a[2], e.b[2], k); r.y = lerp(e.a[1], e.b[1], k) + Math.sin(k * Math.PI) * 4.2; r.yaw += dt * 14; return 'held'; }
    if (r.st !== FREE) return null;
    if (r.me) return ''; if (r.gone) return null;
    // ağdaki diğer güvercinler: gecikmeli ve yumuşatılmış
    const b = r.buf, rt = t - this.delay; if (!b.length) return '';
    while (b.length > 2 && b[1].t <= rt) b.shift();
    const a = b[0], c = b[1];
    if (c && rt >= a.t) {
      const d = c.t - a.t, k = clamp((rt - a.t) / d, 0, 1), k2 = k * k, k3 = k2 * k, h1 = 2 * k3 - 3 * k2 + 1, h2 = k3 - 2 * k2 + k, h3 = -2 * k3 + 3 * k2, h4 = k3 - k2, sm = d < 0.3 ? d : 0;
      r.x = h1 * a.x + h2 * sm * a.vx + h3 * c.x + h4 * sm * c.vx; r.y = h1 * a.y + h2 * sm * a.vy + h3 * c.y + h4 * sm * c.vy; r.z = h1 * a.z + h2 * sm * a.vz + h3 * c.z + h4 * sm * c.vz;
      let dy = (c.yaw - a.yaw + 9.42478) % 6.283185 - 3.141593; r.yaw = a.yaw + dy * k; r.pitch = lerp(a.pitch, c.pitch, k); r.vx = lerp(a.vx, c.vx, k); r.vy = lerp(a.vy, c.vy, k); r.vz = lerp(a.vz, c.vz, k); r.flags = k > 0.5 ? c.flags : a.flags;
    } else { const x = clamp(rt - a.t, -0.1, 0.22); r.x = a.x + a.vx * x; r.y = a.y + a.vy * x; r.z = a.z + a.vz * x; r.yaw = a.yaw; r.pitch = a.pitch; r.vx = a.vx; r.vy = a.vy; r.vz = a.vz; r.flags = a.flags; }
    return '';
  }

  update(dt, cam) {
    const t = this.time, B = this.blobs, cp = cam.position; B.begin(); cam.updateMatrixWorld();
    FR.setFromProjectionMatrix(PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert())); const see = (x, y, z, r) => { SP.center.set(x, y, z); SP.radius = r; return FR.intersectsSphere(SP); };
    this.traffic.update(t, this.boosts, see); this.crowd.update(this.legs, t, cp, see);
    for (const o of this.traffic.pos) if ((o.x - cp.x) ** 2 + (o.z - cp.z) ** 2 < 9000) B.put(o.x, 0, o.z, 2.5, 5.4, Math.atan2(-o.hx, -o.hz));
    for (const o of this.crowd.out) if (!o.hid && o.x !== undefined && (o.x - cp.x) ** 2 + (o.z - cp.z) ** 2 < 4000) B.put(o.x, o.y, o.z, 0.8, 0.8);
    const drop = (x, y, z) => { const h = this.city.ray(x, y + 0.2, z, 0, -1, 0, 70); if (h) { const d = h.t - 0.2, s = 0.5 + Math.min(d, 30) * 0.02; B.put(x, y - d, z, s, s); } };
    for (const b of this.bots) {
      const o = botAt(b.l, t, this.o), g = b.pig.group; g.visible = !o.hid; if (o.hid) continue;
      const vx = (o.x - b.px) / Math.max(dt, 0.001), vy = (o.y - b.py) / Math.max(dt, 0.001), vz = (o.z - b.pz) / Math.max(dt, 0.001); b.px = o.x; b.py = o.y; b.pz = o.z;
      g.position.set(o.x, o.y, o.z); g.rotation.y = o.yaw;
      if ((o.x - cp.x) ** 2 + (o.z - cp.z) ** 2 < 8000) { b.pig.update(dt, t, { yaw: o.yaw, pitch: o.pitch, flags: o.fly ? F_FLY : 0, vx: clamp(vx, -20, 20), vy: clamp(vy, -20, 20), vz: clamp(vz, -20, 20) }); drop(o.x, o.y, o.z); }
    }
    const mc = !!this.mine()?.cat;
    for (const C of this.cats) this.npcCat(C, dt, t, cp, drop);
    for (const r of this.players.values()) {
      const mode = this.place(r, dt), g = r.pig.group;
      if (r.fall && mode === null) { const f = r.fall; f.v[1] -= 13 * dt; for (let i = 0; i < 3; i++) f.p[i] += f.v[i] * dt; const gy = this.city.groundY(f.p[0], f.p[2]), h = this.city.hitPoint(f.p[0], f.p[1], f.p[2]); if (f.p[1] < gy || h) { f.p[1] = h ? h.y1 : gy; f.v = [0, 0, 0]; } r.x = f.p[0]; r.y = f.p[1]; r.z = f.p[2]; g.visible = t - f.t < (r.cat ? 2.6 : 6); if (r.cat) r.pig.setAlpha(clamp((2.6 - t + f.t) / 1.2, 0, 1)); g.position.set(r.x, r.y, r.z); g.rotation.set(f.v[1] && !r.cat ? t * 9 : 0, r.yaw + (f.v[1] && !r.cat ? t * 5 : 0), 0); r.pig.update(dt, t, r, 'limp'); if (r.tag) r.tag.visible = false; continue; }
      g.visible = mode !== null && (!r.me || !this.hideMe); if (r.tag) r.tag.visible = false; if (mode === null) continue;
      const foe = r.cat && !mode ? this.foe('P' + r.i) : null; if (r.cat) { r.pig.setAlpha(r.hid ? 0.36 : 1); r.ak = lerp(r.ak, foe && !(r.flags & F_GUN) ? 1 : 0, 1 - Math.exp(-9 * dt)); if (foe) { r.fy = Math.atan2(r.x - foe.x, r.z - foe.z); r.glare = -1.1; } if (r.flags & K_JET && t > (r.jT || 0)) { r.jT = t + 0.11; this.sound.play('jet', r.me ? null : [r.x, r.y, r.z]); this.fx.burst(r.x + Math.sin(r.yaw) * 0.3, r.y + 0.35, r.z + Math.cos(r.yaw) * 0.3, 1, '#e4e4e4', 0.6, 1.5, 0.5, -0.5); } }
      g.position.set(r.x, r.y, r.z); g.rotation.set(0, r.ak > 0.01 ? turnTo(r.yaw, r.fy + 1.1, r.ak) : r.yaw, 0);
      r.pig.update(dt, t, r, mode || undefined, !!foe); if (!r.hid || mc) drop(r.x, r.y, r.z);
      if (r.safe > t) g.visible = g.visible && Math.sin(t * 22) > -0.4;
      const fl = !r.cat && !mode && r.flags & F_FLY; if (fl && r.pig.amp > 0.35) { const c = Math.floor(r.pig.ph / 6.283); if (c !== r.flapT) { r.flapT = c; this.sound.play('flap', r.me ? null : [r.x, r.y, r.z], r.me ? r.pig.amp * 0.7 : r.pig.amp); } }
      if (r.tag) { const d = Math.hypot(r.x - cp.x, r.y - cp.y, r.z - cp.z); r.tag.visible = d < 70; const s = Math.max(1.3, d * 0.09); r.tag.position.set(r.x, r.y + 0.85 + s * 0.06, r.z); r.tag.scale.set(s, s * 0.1875, 1); r.tag.material.opacity = clamp((70 - d) / 20, 0, 1); }
    }
    B.end();
    this.carries = this.carries.filter((c) => { if (this.carry(c, dt, t, drop)) return true; this.uncarry(c); return false; });
    this.souls = this.souls.filter((s) => { if (s.update(t, dt) > 5.3) { s.dispose(); return false; } return true; });
    this.papers = this.papers.filter((p) => { if (p.update(t) > 9) { p.dispose(); return false; } return true; });
    this.fx.update(dt, { time: t, cam: cp, car: (i) => this.traffic.pos[i], man: (k, i) => this.man(k, i) });
    this.sky.position.set(cp.x, 0, cp.z); this.sky.userData.clouds.rotation.y = t * 0.0016;
    if (this.sun.castShadow && Math.hypot(this.sunAt.x - cp.x, this.sunAt.z - cp.z) > 9) { this.sunAt.set(Math.round(cp.x / 6) * 6, 0, Math.round(cp.z / 6) * 6); this.sun.target.position.copy(this.sunAt); this.sun.position.copy(this.sunAt).addScaledVector(this.sunDir, 150); this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld(); this.renderer.shadowMap.needsUpdate = true; } else if (!this.sun.castShadow) { this.sun.target.position.set(0, 0, 0); this.sun.position.copy(this.sunDir).multiplyScalar(100); }
  }

  // mahalle kedisi: yolunda yürür, durunca oturur, kızınca kabarır
  npcCat(C, dt, t, cp, drop) {
    const g = C.cat.group, f = C.fall, tag = C.tag; tag.visible = false;
    if (f) { const a = t - f.t; if (a < 2.6) { g.visible = true; C.cat.setAlpha(clamp((2.6 - a) / 1.2, 0, 1)); g.position.set(f.p[0], f.p[1], f.p[2]); g.rotation.y = f.y; C.cat.update(dt, t, { yaw: 0, pitch: 0, flags: 0, vx: 0, vy: 0, vz: 0 }, 'limp'); return; } C.fall = null; C.cat.setAlpha(1); }
    const o = legAt(C.l, t, this.o); if (o.m === 4 || o.hid) { g.visible = false; C.y = -50; return; }
    const { x, y, z, m, yaw } = o, jump = C.y < -9, k = 1 - Math.exp(-12 * dt), d = Math.max(dt, 0.001); C.vx = jump ? 0 : lerp(C.vx, clamp((x - C.x) / d, -9, 9), k); C.vz = jump ? 0 : lerp(C.vz, clamp((z - C.z) / d, -9, 9), k); C.x = x; C.y = y; C.z = z; g.visible = true;
    const foe = m === 3 ? this.foe('C' + C.i) : null, arch = m === 3; C.yaw = jump ? yaw : turnTo(C.yaw, foe ? Math.atan2(x - foe.x, z - foe.z) + 1.1 : yaw, 1 - Math.exp(-(arch ? 9 : 14) * dt)); C.glare = foe ? -1.1 : 0; C.pitch = 0; C.flags = F_WALK | (m === 1 ? F_FAST : 0); C.vy = 0;
    g.position.set(x, y, z); g.rotation.y = C.yaw; const dd = Math.hypot(x - cp.x, y - cp.y, z - cp.z); if (dd < 90) { C.cat.update(dt, t, C, undefined, arch); drop(x, y, z); }
    tag.visible = dd < 110 && dd > 2.5; const s = Math.max(1.3, dd * 0.09); tag.position.set(x, y + 0.95 + s * 0.06, z); tag.scale.set(s, s * 0.1875, 1); tag.material.opacity = clamp((110 - dd) / 25, 0, 1);
  }

  // kucakta taşınan hayvan: önce yere düşer (araba) ya da eline süzülür, sonra kucakta gider
  carry(c, dt, t, drop) {
    const e = c.e, o = this.man(e.k, e.n), g = c.pig.group; if (t > e.T || !o || o.x === undefined) return false;
    const kid = e.k === 'k', F = kid ? 0.42 : 0.36, h = [o.x - Math.sin(o.yaw) * F, o.y + (kid ? 0.72 : 1.02) - (c.cat ? 0.27 : 0.02), o.z - Math.cos(o.yaw) * F]; let mode = 'held', from = e.f, k, up = 0, yaw = o.yaw + Math.PI / 2;
    if (e.b && t < e.q) { k = smooth((t - e.t) / 0.55); up = Math.sin(k * Math.PI) * 1.1; for (let i = 0; i < 3; i++) h[i] = e.b[i]; mode = 'limp'; yaw = o.yaw + 1.2 + (1 - k) * 5; } else if (e.b) { k = smooth((t - e.q) / 0.3); from = e.b; } else k = smooth((t - e.t) / Math.max(0.05, e.q - e.t));
    const x = lerp(from[0], h[0], k), y = lerp(from[1], h[1], k) + up, z = lerp(from[2], h[2], k); g.visible = !(o.hid && !(e.b && t < e.q)); g.position.set(x, y, z); g.rotation.y = yaw; c.x = x; c.y = y; c.z = z;
    c.pig.update(dt, t, { yaw, pitch: 0, flags: 0, vx: 0, vy: 0, vz: 0 }, mode); if (mode === 'limp') drop(x, y, z); return true;
  }

  // kaka nereye düşer? hareketli hedefler dahil öngörü (iniş halkası)
  predict(p, v, g) {
    const c = this.city, t0 = this.time, o = this.o; let L = null;
    for (let a = 0.04; a < 5; a += 0.04) {
      const x = p[0] + v[0] * a, y = p[1] + v[1] * a - 0.5 * g * a * a, z = p[2] + v[2] * a, gy = c.groundY(x, z), t = t0 + a; L = [x, y, z];
      if (y < 2.6) {
        for (const q of c.cars) { carAt(c, q, t, this.boosts.get(q.i), o); const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz < 9 && Math.abs(dx * o.hx + dz * o.hz) < 2.2 && Math.abs(-dx * o.hz + dz * o.hx) < 1 && y < (q.type === 3 ? 2.5 : 1.5)) return { p: L, y, k: 'car' }; }
      }
      if (y < 1.1) for (const q of [...this.cats, ...this.players.values()]) if (!q.me && q.y > -9 && (q.cat && q.cat !== true ? !q.fall : q.cat && q.st === FREE && !q.gone) && (x - q.x) ** 2 + (z - q.z) ** 2 < 0.45 && y > q.y && y < q.y + 0.85) return { p: L, y, k: 'cat' };
      if (y < 24) for (let i = 0; i < this.legs.length; i++) { const kd = this.crowd.kind[i], kid = kd === 'k'; if ((!kid && y > 2) || kd === 'h') continue; legAt(this.legs[i], t, o); if (!o.hid && (x - o.x) ** 2 + (z - o.z) ** 2 < 0.36 && y > o.y && y < o.y + (kid ? 1.5 : 1.95)) return { p: L, y, k: kid ? 'kid' : 'ped' }; }
      const h = y > gy && c.hitPoint(x, y, z); if (h) return { p: [x, h.y1, z], y: h.y1, k: 'w' }; if (y <= gy) return { p: [x, gy, z], y: gy, k: 'w' };
    }
    return null;
  }
  gunOf(r) { return !!(r.flags & F_GUN); }
}
