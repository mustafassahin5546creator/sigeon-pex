// Oyun oturumu: ağ, saat eşitleme, kendi uçuşun, kamera, silah, kaka, ölüm sahneleri
import * as THREE from 'three';
import { World } from './world.js';
import { Flight } from './flight.js';
import { Prowl } from './prowl.js';
import { Pigeon } from './render/pigeon.js';
import { Cat } from './render/cat.js';
import { Heat } from './render/heat.js';
import { buildCage } from './render/scenes.js';
import { buildKitchen, buildVet } from './render/rooms.js';
import { LocalTransport, WsTransport } from './net.js';
import { packState, unpackSnap, STATE_LEN } from '../shared/protocol.js';
import { VERSION, FREE, ROAD, CAUGHT, DEAD, F_GUN, F_AIM, F_FLY, F_WALK, K_SNIPE, K_CLIMB, POOP_G, POOP_CD, SHOT_CD, SNIPE_CD, CLAW_CD, HEAT_ON, HEAT_OFF, JET_T, clamp, lerp } from '../shared/util.js';
import { CURB } from '../shared/city.js';
import { levelOf, CATBACKS } from './cosmetics.js';
import { sendScore } from './board.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), LOOK = new THREE.Vector3();
const LIVE = matchMedia('(prefers-reduced-motion: reduce)');
const DESK = !!window.sigeonApp;
const ROOMS = { cage: buildCage, home: buildKitchen, vet: buildVet }; // gözünü açtığın yerler
const MAG = [0, 8, 5], RELOAD = [0, 1.15, 2.1], JETXP = CATBACKS[1].xp;

export class Game {
  constructor(canvas, store, sound, ui) {
    this.store = store; this.sound = sound; this.ui = ui; this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: store.set.quality !== 'low', powerPreference: 'high-performance', stencil: false });
    this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 0.95;
    this.cam = new THREE.PerspectiveCamera(70, 1, 0.08, 900); this.world = new World(sound); this.world.scene.add(this.cam); this.world.on = (e) => this.event(e);
    this.birdF = new Flight(this.world.city); this.catF = new Prowl(this.world.city); this.flight = this.birdF; this.heat = new Heat(); this.am = [...MAG]; this.gun = 0; this.sz = 13; this.keys = {}; this.yaw = 0; this.pitch = -0.15; this.dist = 4; this.mode = 'menu'; this.locked = false; this.scale = 1; this.fps = 60; this.slowT = 0; this.auto = 0; this.echo = new Map(); this.rtts = []; this.zoom = 4;
    this.dv = new DataView(new ArrayBuffer(STATE_LEN)); this.camP = new THREE.Vector3(0, 30, 0); this.camL = new THREE.Vector3();
    this.applyQuality(); this.resize(); addEventListener('resize', () => this.resize()); this.bind(); this.preview = null;
  }

  // ---------- görüntü ----------
  applyQuality() {
    const q = this.store.set.quality, lv = q === 'low' ? 0 : q === 'mid' ? 1 : q === 'high' ? 2 : 1; this.scale = [0.75, 1, Math.min(devicePixelRatio, 1.6)][lv]; this.auto = q === 'auto' ? 1 : 0;
    if (this.lv !== lv) { this.lv = lv; this.world.shadows(this.r, [0, 1024, 2048][lv]); } this.resize();
  }
  resize() { const w = innerWidth || 1, h = innerHeight || 1; this.r.setPixelRatio(this.scale); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.cage) { this.cage.cam.aspect = w / h; this.cage.cam.updateProjectionMatrix(); } }
  tune(dt) { // otomatik kalite: yavaşsa önce çözünürlük, sonra gölge
    this.fps = lerp(this.fps, 1 / Math.max(dt, 0.001), 0.04); if (!this.auto || document.hidden) return; this.slowT += dt; if (this.slowT < 2.5) return; this.slowT = 0;
    if (this.fps < 42) { if (this.scale > 0.6) { this.scale = Math.max(0.6, this.scale - 0.15); this.resize(); } else if (this.lv) { this.lv = 0; this.world.shadows(this.r, 0); } } else if (this.fps > 57 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.05); this.resize(); }
  }

  // ---------- girdi ----------
  bind() {
    const down = (e, on) => {
      if (e.target.matches?.('input,select,textarea')) return;
      if (this.mode !== 'play') return; const c = e.code;
      if (['Tab', 'Space', 'ControlLeft', 'AltLeft', 'F1', 'F3', 'Slash', 'Quote'].includes(c) || e.ctrlKey) e.preventDefault();
      if (c === 'Tab') { this.ui.score(on); return; }
      if (this.paused) return;
      if (on && !e.repeat) this.press(c); this.keys[c] = on;
    };
    addEventListener('keydown', (e) => down(e, true)); addEventListener('keyup', (e) => down(e, false));
    addEventListener('blur', () => { this.keys = {}; this.aim = this.fire = false; });
    addEventListener('mousemove', (e) => { if (!this.locked) return; if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; const s = this.store.set.sens * 0.0011 * (this.scoped ? this.cam.fov / 62 : this.aim ? 0.55 : 1); this.yaw -= e.movementX * s; this.pitch = clamp(this.pitch - e.movementY * s * (this.store.set.invert ? -1 : 1), -1.5, 1.35); });
    this.canvas.addEventListener('mousedown', (e) => { if (this.mode !== 'play' || this.paused) return; if (!this.locked) { if (!this.ui.modal()) this.focus(); return; } if (e.button === 0) { this.fire = true; if (this.gun) this.shoot(); else this.act(); } if (e.button === 2) this.aim = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; });
    addEventListener('contextmenu', (e) => { if (this.mode === 'play') e.preventDefault(); });
    addEventListener('wheel', (e) => { if (this.mode === 'play' && this.locked && this.scoped) this.sz = clamp(this.sz + Math.sign(e.deltaY) * 2.5, 5, 26); else if (this.mode === 'play' && this.locked) this.zoom = clamp((this.zoom || 4) + Math.sign(e.deltaY) * 0.5, 2.2, 8); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === this.canvas; if (!this.locked && this.mode === 'play' && !this.ui.modal() && !this.lost) this.pause(true); });
    addEventListener('beforeunload', (e) => { if (this.mode === 'play' && this.net && !DESK) { e.preventDefault(); e.returnValue = ''; } });
    addEventListener('pagehide', () => { if (this.net && this.mode === 'play') this.net.close(); });
  }
  press(c) {
    const me = this.world.mine(); if (!me) return;
    if (this.lost) { if (c === 'Space' || c === 'Enter') this.respawn(); return; }
    if (c === 'KeyE' && me.st === CAUGHT && this.world.time > me.ev.t) { this.mash = Math.min(1, (this.mash || 0) + 0.085); this.sound.play('mash', null, this.mash); this.ui.mashHit(); if ((this.mashN = (this.mashN || 0) + 1) % 4 === 0) this.net.send({ t: 'mash' }); if (this.mash >= 1 && !this.escSent) { this.escSent = true; this.net.send({ t: 'esc' }); } }
    if (me.st !== FREE) return;
    if (c === 'Digit1' || c === 'Numpad1') this.draw(1);
    if ((c === 'Digit2' || c === 'Numpad2') && me.cat) this.draw(2);
    if (c === 'KeyF' && me.cat) this.heatUp(); else if (c === 'KeyQ' || c === 'KeyF') this.act();
    if (c === 'KeyR' && this.gun) this.reload();
    if (c === 'KeyG') this.net.send({ t: 'coo' });
  }
  draw(w) { this.gun = this.gun === w ? 0 : w; this.aim = false; if (this.gun && this.rel && this.relW !== this.gun) this.rel = 0; this.sound.play(this.gun ? 'reload' : 'click'); this.gunUi(); if (this.gun && !this.am[this.gun]) this.reload(); }
  gunUi() { this.ui.gun(this.gun, this.am, this.rel ? this.relW : 0); }
  act() { if (this.world.mine()?.cat) this.claw(); else this.poop(); }
  async focus() {
    this.sound.start();
    try { const p = this.canvas.requestPointerLock({ unadjustedMovement: true }); if (p?.catch) await p.catch((e) => { if (e.name === 'NotSupportedError') return this.canvas.requestPointerLock(); }); } catch { /* tarayıcı izin vermedi: tıklayınca tekrar denenir */ }
    if (this.store.set.full && !DESK && !document.fullscreenElement) { try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { /* izin yok */ } }
    // tam ekranda Ctrl+W sekmeyi kapatmasın
    try { await navigator.keyboard?.lock?.(['ControlLeft', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyR', 'KeyE', 'KeyF', 'KeyG', 'KeyC', 'Digit1', 'Digit2', 'Space', 'Tab', 'ShiftLeft']); } catch { /* desteklenmiyor */ }
  }
  pause(on) { this.paused = on; this.keys = {}; this.fire = this.aim = false; this.ui.pause(on); if (!on) this.focus(); }

  // ---------- oturum ----------
  hello(x = {}) { const s = this.store; return { t: 'hello', v: VERSION, name: s.name, cos: s.cat ? s.ccos : s.cos, cat: !!s.cat, tok: s.tok, ...x }; }
  // menüdeki hayvan: güvercin ya da kedi
  setKind() {
    const s = this.store; if (this.preview && this.preview.kind !== !!s.cat) { this.world.scene.remove(this.preview.group); this.preview.dispose?.(); this.preview = null; }
    if (!this.preview) { this.preview = s.cat ? new Cat(s.ccos) : new Pigeon(s.cos); this.preview.kind = !!s.cat; this.world.scene.add(this.preview.group); } else this.preview.setCos(s.cat ? s.ccos : s.cos);
    this.preview.group.visible = this.mode === 'menu' || this.mode === 'join';
  }
  menu() {
    this.net?.close(); this.net = new LocalTransport(null, 9); this.mode = 'menu'; this.lost = false; this.paused = false; this.cageOn = false; this.world.hideMe = false; this.scoped = false; this.ui.scope(false); this.off = null; this.offT = undefined; this.echo.clear(); this.rtts = []; this.ui.lids(0); this.rate = null;
    this.setKind();
    const B = this.world.city.buildings.filter((b) => b.floors >= 4 && b.floors <= 5 && b.stairs.face !== 1 && b.stairs.face !== 2)[1] || this.world.city.buildings[0]; this.stage = { x: B.x + B.w / 2 - 0.16, y: B.y1 + 0.45, z: B.z + B.d / 2 - 0.16 };
    if (document.pointerLockElement) document.exitPointerLock(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); this.fovK = 0;
  }
  play(o) {
    this.net?.close(); this.opt = o; this.net = o.solo ? new LocalTransport(this.hello(), 10) : new WsTransport(o.url, this.hello({ pass: o.pass || '', key: o.key || '' }));
    this.mode = 'join'; this.tries = 0; this.off = null; this.best = this.store.best; this.rtts = []; this.echo = new Map(); this.sendAcc = 0; this.rtt = 0; this.ui.joining(true);
  }
  leave(why) { sendScore(this.store, true); const o = this.opt; this.opt = null; this.menu(); this.ui.left(why, o); o?.onLeave?.(); }

  clock(s, at) {
    const st = this.echo.get(s.echo), loc = at / 1000; let rtt = 0;
    if (st !== undefined) { rtt = Math.max(0, at - st - s.hold); this.echo.forEach((v, k) => { if (at - v > 3000) this.echo.delete(k); }); this.rtts.push([loc, rtt, s.t + rtt / 2000 - loc]); while (this.rtts.length > 60) this.rtts.shift(); this.rtt = this.rtt ? lerp(this.rtt, rtt, 0.08) : rtt; }
    if (this.rtts.length) { let b = this.rtts[0]; for (const q of this.rtts) if (q[1] < b[1]) b = q; this.offT = b[2]; } else this.offT = Math.max(this.offT ?? -1e9, s.t - loc);
    // diğer oyuncular için yumuşatma payı: hattın gerçek titremesine göre en kısa süre
    const now = this.time(loc); for (const q of s.list) if (q.i !== this.world.me) { const l = now - q.t; this.lat = this.lat === undefined ? l : lerp(this.lat, l, 0.05); this.dev = lerp(this.dev ?? 0.01, Math.abs(l - this.lat), 0.05); }
    const I = this.rate ? 1 / Math.min(this.rate.send, this.rate.snap) : 0.05; const want = clamp((this.lat ?? I) + I + 2.2 * (this.dev ?? 0.01) + 0.004, 0.02, 0.45); this.world.delay = lerp(this.world.delay, want, 0.06);
  }
  time(loc) { return loc + (this.off ?? this.offT ?? 0); }

  event(e) {
    const w = this.world, mine = e.i === w.me && w.me >= 0, ui = this.ui, S = this.sound;
    switch (e.e) {
      case 'spawn': if (mine) { const me = w.mine(); this.ep = e.ep; this.flight = me.cat ? this.catF : this.birdF; this.catF.hasJet = me.cat && me.cos.back === 1; this.heatT = -99; this.heatOn = false; this.heatOk = true; this.flight.reset(e.p); this.yaw = e.y; this.pitch = -0.2; this.lost = false; this.dead = null; this.gun = 0; this.am = [...MAG]; this.rel = 0; this.wait = 0; this.runXp = 0; this.gunUi(); ui.lose(null); ui.lids(0); this.cageOn = false; ui.warn(null); ui.hp(100); if (this.paper) this.paper = null; this.jumpCam = true; } break;
      case 'free': if (mine) { this.ep = e.ep; this.flight.reset(e.p, true, e.up); this.wait = 0; ui.mash(null); ui.warn(null); if (e.w === 'rescue') ui.toast('Arkadaşın çocuğun kafasına sıçtı, kurtuldun!'); else if (e.w === 'esc') ui.toast('Kurtuldun, uç!'); } break;
      case 'catch': if (mine) { this.mash = 0; this.escSent = false; this.gun = 0; this.gunUi(); ui.warn('Çocuk seni gördü!', 1.2); S.play('alarm'); } break;
      case 'thrown': if (mine) { ui.mash(null); ui.warn('Çocuk seni yola fırlattı!', 1.4); } break;
      case 'road': if (mine) { ui.mash(null); this.gun = 0; this.gunUi(); ui.warn('ARABA GELİYOR!', e.T); S.play('alarm'); } break;
      case 'angry': if (e.i === w.me) { ui.warn('Çocuk çatıya çıkıyor, elinde terlik var!', 3); this.hunter = { kind: 'kid', k: e.k, t: w.time }; S.play('alarm'); } break;
      case 'mom': if (e.i === w.me) { ui.warn('ANNESİ GELİYOR, ELİNDE TERLİK VAR!', 3); this.hunter = { kind: 'mom', k: e.m, t: w.time }; S.play('alarm'); } break;
      case 'arch': { const F = e.a[0] === 'P' && e.a[1] === w.me ? e.b : e.b[0] === 'P' && e.b[1] === w.me ? e.a : null; if (F) ui.warn(`${F[0] === 'P' ? w.players.get(F[1])?.name || 'Kedi' : 'Mahalle kedisi'} ile kabardınız!`, 2.2); break; }
      case 'hide': if (mine) { if (e.s !== this.hs) { this.hs = e.s; if (e.s === 1) S.play('hide'); else S.play(e.s ? 'click' : 'ready'); } } break;
      case 'cathurt': S.play('hit'); ui.hitmark(); break;
      case 'slip': if (e.i === w.me) ui.warn('TERLİK!', 0.9); break;
      case 'hurt': if (mine) { ui.hp(e.hp); ui.hurt(); } else if (e.b === w.me) { S.play('hit'); ui.hitmark(); } break;
      case 'xp': if (mine) { const s = this.store, l0 = levelOf(s.xp); s.xp += e.a; this.runXp += e.a; s.save(); ui.xp(e.a, e.k); S.play('xp', null, e.a); if (s.cat && s.xp >= JETXP && s.xp - e.a < JETXP) ui.toast('Jetpack açıldı! Menüde KOZMETİK → Sırt', 6000); if (levelOf(s.xp) > l0) { S.play('level'); ui.toast(`Seviye ${levelOf(s.xp)}!`); } } ui.dirty = true; break;
      case 'splat': if (e.k === 'pig' && e.i === w.me) ui.splatted(w.players.get(e.o)?.name); else if (e.k === 'cat' && e.o === w.me) S.play('hit'); break;
      case 'die': {
        const r = w.players.get(e.i), by = w.players.get(e.b); if (r) ui.feed(r.name, e.c, by?.name, mine || e.b === w.me); if (e.b === w.me && !mine) { S.play('hit'); ui.hitmark(true); }
        if (mine) { this.dead = { c: e.c, t: w.time, by: by?.name, cat: r.cat, run: this.runXp, p: [r.x, r.y, r.z] }; this.gun = 0; this.gunUi(); this.scoped = false; ui.scope(false); ui.powers(null); ui.mash(null); ui.warn(null); this.hunter = null; if (this.runXp > this.store.best) { this.store.best = this.runXp; this.store.save(); this.dead.rec = this.runXp > 0; } this.paper = r.paper || r.soul; sendScore(this.store); } break;
      }
      case 'join': if (this.mode === 'play' && e.p.i !== w.me) ui.toast(`${e.p.n} ${e.p.ct ? 'sokağa indi, miyav' : 'çatıya kondu'}`); ui.dirty = true; break;
      case 'leave': ui.dirty = true; break;
      default:
    }
  }

  poop() {
    const w = this.world, me = w.mine(), now = performance.now() / 1000; if (!me || me.st !== FREE || this.wait || now - (this.pT || 0) < POOP_CD) return; this.pT = now;
    const f = this.flight, p = [f.pos[0] + Math.sin(this.yaw) * 0.12, f.pos[1] + 0.1, f.pos[2] + Math.cos(this.yaw) * 0.12], v = this.poopV(), c = (this.pc = (this.pc || 0) + 1);
    w.fx.poop('m' + c, p, v, w.time); me.pig.squeeze(); this.sound.play('poop'); this.net.send({ t: 'poop', p, v, c, ts: w.time });
  }
  poopV() { const v = this.flight.vel; return this.flight.fly ? [v[0] * 0.6, Math.min(v[1] * 0.4, 1) - 2.2, v[2] * 0.6] : [Math.sin(this.yaw) * -1.4, 0.6, Math.cos(this.yaw) * -1.4]; }
  // tırmık: baktığın yöne
  claw() {
    const w = this.world, me = w.mine(), now = performance.now() / 1000; if (!me || me.st !== FREE || now - (this.cT || 0) < CLAW_CD) return; this.cT = now;
    me.pig.swipe(); this.sound.play('claw'); this.net.send({ t: 'claw', y: this.yaw, rt: w.time - w.delay });
  }
  reload() { const g = this.gun; if (this.rel || !g || this.am[g] === MAG[g]) return; this.rel = RELOAD[g]; this.relW = g; this.sound.play('reload'); this.gunUi(); }
  shoot() {
    const w = this.world, me = w.mine(), now = performance.now() / 1000; if (!me || me.st !== FREE || this.wait || this.rel || now - (this.sT || 0) < (this.sW === 2 ? SNIPE_CD : SHOT_CD)) return; const g = this.gun, sn = g === 2;
    if (!this.am[g]) { this.sound.play('click'); this.reload(); return; } this.sT = now; this.sW = g; this.am[g]--;
    const s = sn ? (this.aim ? 0 : 0.06) : this.aim ? 0.003 : 0.022, far = sn ? 300 : 160, eye = me.cat ? 0.5 : 0.3, d = this.cam.getWorldDirection(V).clone(); d.x += (Math.random() - 0.5) * s; d.y += (Math.random() - 0.5) * s; d.z += (Math.random() - 0.5) * s; d.normalize();
    const c = this.cam.position, a = Math.max(0, (me.x - c.x) * d.x + (me.y + eye - c.y) * d.y + (me.z - c.z) * d.z) + 0.1, o = [c.x + d.x * a, c.y + d.y * a, c.z + d.z * a];
    const h = w.city.ray(o[0], o[1], o[2], d.x, d.y, d.z, far), l = h ? h.t : far; me.pig.shoot(); this.sound.play(sn ? 'snipe' : 'shot');
    const gx = me.x - Math.sin(this.yaw) * 0.6 + Math.cos(this.yaw) * 0.25, gz = me.z - Math.cos(this.yaw) * 0.6 - Math.sin(this.yaw) * 0.25; w.fx.tracer([gx, me.y + eye + 0.06, gz], [o[0] + d.x * l, o[1] + d.y * l, o[2] + d.z * l]);
    this.pitch = Math.min(1.35, this.pitch + (sn ? (this.scoped ? 0.02 : 0.07) : this.aim ? 0.012 : 0.022)); this.yaw += (Math.random() - 0.5) * 0.012; this.net.send({ t: 'shot', w: g, a: !!this.aim, o, d: [d.x, d.y, d.z], ts: w.time, rt: w.time - w.delay }); this.gunUi(); if (!this.am[g]) this.reload();
  }
  respawn() { if (!this.lost) return; this.net.send({ t: 'spawn' }); this.focus(); }

  // ---------- kare ----------
  frame(dt) {
    if (dt > 0.5) this.rtts.length = 0; // sekme arkada kaldıysa saat baştan eşitlenir
    dt = Math.min(dt, 0.1); const w = this.world, now = performance.now(), loc = now / 1000; this.tune(dt); this.net?.tick(dt); this.pump(loc);
    if (this.offT !== undefined) { if (this.off === null || Math.abs(this.offT - this.off) > 0.3) this.off = this.offT; else this.off += clamp(this.offT - this.off, -dt * 0.06, dt * 0.06); w.time = this.time(loc); }
    if (this.mode === 'menu' || this.mode === 'join') this.menuFrame(dt, loc); else this.playFrame(dt, loc);
  }
  pump(loc) {
    const n = this.net; if (!n) return; const q = n.poll();
    for (let i = 0; i < q.length; i++) {
      const m = q[i];
      if (m instanceof ArrayBuffer) { const s = unpackSnap(new DataView(m)); this.clock(s, q[++i]); this.world.snap(s); continue; }
      if (m.e === 'welcome') { this.offT = m.t - loc; this.off = null; this.lat = undefined; this.rtts = []; this.rate = m.rate; this.info = m; this.world.time = m.t; this.world.reset(m); if (m.you >= 0) { this.mode = 'play'; this.tries = 0; if (this.preview) this.preview.group.visible = false; this.paused = false; this.lost = false; this.dead = null; this.ui.playing(this.opt, m); } continue; }
      this.world.apply(m);
    }
    if (n.state === 'closed' && this.net === n && this.opt) {
      const fatal = n.code >= 4000 || n.code === 1000 || (this.mode === 'join' && !this.tries); if (fatal || this.tries >= 5) return this.leave(n.reason || 'Sunucuya bağlanılamadı.');
      if (!this.retry) { this.tries++; this.ui.toast('Bağlantı koptu, tekrar bağlanıyor…'); this.retry = setTimeout(() => { this.retry = 0; if (this.net === n && this.opt) n.open(); }, 900); }
    }
  }

  menuFrame(dt, loc) {
    const w = this.world, s = this.stage, p = this.preview, c = this.cam, k = this.ui.dress ? 1 : 0; this.fovK = lerp(this.fovK || 0, k, 1 - Math.exp(-5 * dt)); if (!s) return;
    const a = 0.72 + (LIVE.matches ? 0 : Math.sin(loc * 0.23) * 0.09) + this.fovK * 0.35, d = 2.15 - this.fovK * 0.75, side = innerWidth > 900 ? 0.62 - this.fovK * 0.24 : 0;
    c.position.set(s.x + Math.sin(a) * d, s.y + 0.62 + Math.sin(loc * 0.31) * 0.04, s.z + Math.cos(a) * d); LOOK.set(s.x - Math.cos(a) * side, s.y + 0.3, s.z + Math.sin(a) * side); c.lookAt(LOOK); c.fov = 58; c.updateProjectionMatrix();
    p.group.position.set(s.x, s.y, s.z); p.group.rotation.y = -Math.PI * 0.75 + 0.5 + (this.ui.spin || 0); p.update(dt, w.time, { yaw: 0, pitch: 0, flags: p.isCat ? F_WALK : 0, vx: 0, vy: 0, vz: 0 }); w.fx.ring.visible = false;
    w.update(dt, c); this.r.render(w.scene, c); this.sound.amb(0, 20, false);
  }

  playFrame(dt, loc) {
    const w = this.world, me = w.mine(), S = this.store.set, f = this.flight, K = this.keys, ui = this.ui; if (!me) return;
    if (this.rel) { this.rel -= dt; if (this.rel <= 0) { this.rel = 0; this.am[this.relW] = MAG[this.relW]; this.gunUi(); } }
    const free = me.st === FREE && !this.dead; const active = this.locked && !this.paused;
    const k = active ? { f: K.KeyW || K.ArrowUp, b: K.KeyS || K.ArrowDown, l: K.KeyA || K.ArrowLeft, r: K.KeyD || K.ArrowRight, up: K.Space, down: K.ControlLeft || K.ControlRight || K.KeyC, fast: K.ShiftLeft } : { b: f.fly }; // molada: havadaysa fren, yerdeyse dur
    if (free) {
      if (this.wait) { this.wait += dt; if (this.wait > 1.5) { this.wait = 0; f.reset([f.pos[0], CURB + 1.2, f.pos[2]], true, 5); } me.x = f.pos[0]; me.z = f.pos[2]; me.y = f.pos[1] + Math.abs(Math.sin(loc * 9)) * 0.1; }
      else {
        const was = me.cat ? !f.on : f.fly, foe = me.cat && w.foe('P' + me.i); f.step(dt, k, this.yaw, this.pitch, this.aim && this.gun, !!foe); if (f.landed > 2.5 && was && !f.fly) this.sound.play('land'); if (f.ground) { this.wait = 0.001; f.vel = [0, 0, 0]; }
        me.x = f.pos[0]; me.y = f.pos[1]; me.z = f.pos[2]; me.vx = f.vel[0]; me.vy = f.vel[1]; me.vz = f.vel[2];
        if (me.cat) { // yürüdüğü yöne döner; silah, tırmık ve jetpack baktığın yöne
          const ix = (k.r ? 1 : 0) - (k.l ? 1 : 0), iz = (k.f ? 1 : 0) - (k.b ? 1 : 0), mv = ix || iz, face = this.gun || f.jet || loc - (this.cT || 0) < 0.35, ty = face || f.climb && !mv ? this.yaw : mv ? this.yaw + Math.atan2(-ix, iz) : me.yaw, dy = ((ty - me.yaw + 9.42478) % 6.283185 + 6.283185) % 6.283185 - 3.141593; me.yaw += dy * (1 - Math.exp(-(face ? 18 : 11) * dt)); me.pitch = this.pitch; me.flags = f.flags | (this.gun ? F_GUN : 0) | (this.gun === 2 ? K_SNIPE : 0) | (this.aim && this.gun ? F_AIM : 0);
          if (f.took) this.sound.play('land');
        } else {
        const face = this.gun || f.fly || Math.hypot(f.vel[0], f.vel[2]) < 0.5; let ty = face ? this.yaw : Math.atan2(-f.vel[0], -f.vel[2]); if (!f.fly && face && !this.gun) ty = me.yaw; const dy = ((ty - me.yaw + 9.42478) % 6.283185 + 6.283185) % 6.283185 - 3.141593; me.yaw += dy * (1 - Math.exp(-(f.fly || this.gun ? 16 : 12) * dt)); me.pitch = this.pitch; me.flags = f.flags | (this.gun ? F_GUN : 0) | (this.aim && this.gun ? F_AIM : 0); }
      }
      if (this.gun && this.fire) this.shoot();
    }
    this.sendState(dt, me, free); this.camera(dt, me, free, loc);
    // iniş halkası
    const ring = w.fx.ring; let tgt = null; if (free && !this.wait && !this.gun && !me.cat) { tgt = w.predict([f.pos[0], f.pos[1] + 0.1, f.pos[2]], this.poopV(), POOP_G); } ring.visible = !!tgt && f.pos[1] - tgt.y > 1.2;
    if (ring.visible) { ring.position.set(tgt.p[0], tgt.y + 0.05, tgt.p[2]); ring.rotation.x = -Math.PI / 2; const h = tgt.k !== 'w', s = clamp(this.cam.position.distanceTo(ring.position) * 0.055, 0.7, 2.6) * (h ? 1.35 : 1); ring.scale.set(s, s, 1); ring.material.color.set(h ? (tgt.k === 'kid' ? '#ff5a3c' : tgt.k === 'cat' ? '#59ff8a' : '#ffd23f') : '#ffffff'); ring.material.opacity = h ? 1 : 0.6; }
    if (me.st === CAUGHT && me.ev && w.time > me.ev.t) { this.mash = Math.max(0, (this.mash || 0) - 0.22 * dt); ui.mash(this.escSent ? 1 : this.mash, clamp((me.ev.T - w.time) / (me.ev.T - me.ev.t), 0, 1)); }
    const heat = me.cat && free && !this.cageOn ? this.power(me, f) : 0; w.crowd.far = heat ? 90000 : 14400;
    // kızgın çocuğun ya da annenin yönü
    if (this.hunter) { const o = w.man(this.hunter.kind, this.hunter.k), l = w.legOf(this.hunter.kind, this.hunter.k); if (!l || (l.m !== 2 && l.m !== 5) || w.time - this.hunter.t > 60) { if (w.time - this.hunter.t > 2) { this.hunter = null; ui.arrow(null); } } else if (o?.x !== undefined) { const a = Math.atan2(o.x - me.x, o.z - me.z) - this.yaw + Math.PI; ui.arrow(-a, Math.hypot(o.x - me.x, o.z - me.z), o.y > 2); } } else ui.arrow(null);
    this.deathFlow(dt, loc); const L = this.sound.lis; L.x = this.cam.position.x; L.y = this.cam.position.y; L.z = this.cam.position.z; L.yaw = this.yaw; this.sound.amb(free ? Math.hypot(...f.vel) : 0, me.y, !this.cageOn);
    w.update(dt, this.cam); ui.tick(this, me);
    if (this.cageOn) { this.cage.update(loc, clamp(this.yaw * 0.4, -1.1, 1.1), clamp(this.pitch * 0.4, -0.4, 0.4)); this.r.render(this.cage.scene, this.cage.cam); } else if (me.cat) this.heat.render(this.r, w.scene, this.cam, heat, dt); else this.r.render(w.scene, this.cam);
    void S;
  }

  // ısı görüşü yalnız F'ye basınca açılır: 5 sn sürer, bitince 10 sn'de dolar
  heatUp() { const t = this.world.time; if (this.dead || t - this.heatT < HEAT_ON + HEAT_OFF) return; this.heatT = t; }
  // kedinin süreleri: görünmezlik sunucudan gelir
  power(me, f) {
    const w = this.world, c = w.time - this.heatT, on = c >= 0 && c < HEAT_ON, ok = c >= HEAT_ON + HEAT_OFF; if (ok && !this.heatOk) this.sound.play('ready'); this.heatOk = ok; if (on !== this.heatOn) { this.heatOn = on; this.sound.play(on ? 'heat' : 'click'); }
    const h = me.hide, a = w.arches.get('P' + me.i);
    this.ui.powers({ heat: { on, ok, left: on ? HEAT_ON - c : HEAT_ON + HEAT_OFF - c, k: ok ? 1 : on ? 1 - c / HEAT_ON : (c - HEAT_ON) / HEAT_OFF }, hide: { s: h.s, left: Math.max(0, h.T - w.time), hid: me.hid }, jet: f.hasJet ? { on: f.jet, v: f.fuel, k: f.fuel / JET_T } : null, arch: a && w.foe('P' + me.i) ? Math.max(0, a.T - w.time) : 0 }); return on ? 1 : 0;
  }

  sendState(dt, me, free) {
    this.sendAcc += dt; const f = this.flight, still = !free || (!f.fly && Math.hypot(f.vel[0], f.vel[2]) < 0.05 && Math.abs(f.vel[1]) < 0.05 && Math.abs(this.yaw - (this.ly ?? 9)) < 0.03 && !this.wait && me.flags === this.lf), I = still ? 0.25 : 1 / (this.rate?.send || 15); if (this.sendAcc < I - 0.002) return; this.sendAcc = Math.min(this.sendAcc - I, I * 0.5); this.ly = this.yaw; this.lf = me.flags;
    const t = this.world.time; packState(this.dv, { ep: this.ep || 0, t, pos: free ? f.pos : [me.x, me.y, me.z], vel: free ? f.vel : [0, 0, 0], yaw: me.yaw, pitch: this.pitch, flags: me.flags | (this.wait ? 8 : 0) }); if (this.net.sendBin(this.dv.buffer)) this.echo.set(this.dv.getUint32(2), performance.now());
    if (!this.rttT || performance.now() - this.rttT > 4000) { this.rttT = performance.now(); if (this.rtt) this.net.send({ t: 'rtt', v: Math.round(this.rtt) }); }
  }

  camera(dt, me, free, loc) {
    const c = this.cam, w = this.world, cp = Math.cos(this.pitch), dir = V.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp), aim = this.aim && this.gun && free, sn = aim && this.gun === 2, e = me.ev; let hard = true;
    this.dist = lerp(this.dist, sn ? 0 : aim ? 1.5 : (this.zoom || 4) * (me.cat ? 0.82 : 1) + (this.flight.fly && free ? 0.6 : 0), 1 - Math.exp(-12 * dt)); this.aimK = lerp(this.aimK || 0, aim ? 1 : this.gun ? 0.55 : 0, 1 - Math.exp(-12 * dt));
    const sc = sn && this.dist < 0.55; if (sc !== !!this.scoped) { this.scoped = sc; this.ui.scope(sc); if (sc) this.sound.play('click'); }
    const cut = (tx, ty, tz) => { const d = V2.set(this.camP.x - tx, this.camP.y - ty, this.camP.z - tz), l = d.length(); if (l < 0.01) return; d.divideScalar(l); const h = w.city.ray(tx, ty, tz, d.x, d.y, d.z, l + 0.25); if (h) { const q = Math.max(0.25, h.t - 0.25); this.camP.set(tx + d.x * q, ty + d.y * q, tz + d.z * q); } if (this.camP.y < 0.3) this.camP.y = 0.3; };
    if (this.dead) {
      const D = this.dead, a = w.time - D.t, p = this.paper, G = w.carries.find((q) => q.who === me.i); hard = false; const tgt = p ? LOOK.copy(p.pos).setY(p.pos.y + (p.cat ? 0.45 : 0)) : G && G.x !== undefined ? LOOK.set(G.x, G.y + 0.3, G.z) : LOOK.set(me.x, me.y, me.z);
      const q = V2.set(tgt.x - Math.sin(this.yaw + a * 0.12) * -4.2, tgt.y + 1.7 - Math.min(a, 3) * 0.35, tgt.z - Math.cos(this.yaw + a * 0.12) * -4.2); this.camP.lerp(q, 1 - Math.exp(-(a < 0.7 ? 7 : 2.4) * dt)); this.camL.lerp(tgt, 1 - Math.exp(-9 * dt)); if (a < 1.2) cut(tgt.x, tgt.y + 0.4, tgt.z); if (this.camP.y < 0.4) this.camP.y = 0.4;
    } else if (me.st === ROAD && e) { // arabanın geldiği yöne bak
      const o = w.traffic.pos[e.c], L = w.city.loops[w.city.cars[e.c].loop], ox = o.x - e.p[0], oz = o.z - e.p[2], d = Math.hypot(ox, oz) || 1; void L; if (d > 6) this.rd = [ox / d, oz / d]; const h = this.rd || [0, 1]; hard = false; const q = V2.set(e.p[0] - h[0] * 3 + h[1] * 1.7, 1.15, e.p[2] - h[1] * 3 - h[0] * 1.7); this.camP.lerp(q, 1 - Math.exp(-9 * dt)); LOOK.set(e.p[0] + h[0] * 3, 0.55, e.p[2] + h[1] * 3); this.camL.lerp(LOOK, 1 - Math.exp(-10 * dt));
    } else if (me.st === CAUGHT && e && w.time > e.t + 0.1) {
      const k = w.man('kid', e.k), y = k.yaw; hard = false; const q = V2.set(k.x - Math.sin(y) * 2.6 + Math.cos(y) * 0.9, k.y + 1.55, k.z - Math.cos(y) * 2.6 - Math.sin(y) * 0.9); this.camP.lerp(q, 1 - Math.exp(-7 * dt)); cut(k.x, k.y + 1.2, k.z); LOOK.set(k.x, k.y + 1.12, k.z); this.camL.lerp(LOOK, 1 - Math.exp(-9 * dt));
    } else {
      const ty = me.y + 0.55 + this.aimK * 0.12 + (sn ? 0.02 : me.cat && this.catF.duck ? -0.12 : 0), o = this.aimK * 0.55 * (sn ? clamp(this.dist / 2, 0, 1) : 1), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw), tx = me.x + rx * o, tz = me.z + rz * o; if (free) this.camP.set(tx - dir.x * this.dist, ty - dir.y * this.dist, tz - dir.z * this.dist); else { V2.set(me.x - dir.x * 5, Math.max(me.y + 1.4 - dir.y * 5, 1), me.z - dir.z * 5); this.camP.lerp(V2, 1 - Math.exp(-8 * dt)); }
      cut(me.x, ty, me.z); if (free) this.camL.set(this.camP.x + dir.x * 20, this.camP.y + dir.y * 20, this.camP.z + dir.z * 20); else this.camL.lerp(LOOK.set(me.x, me.y + 0.3, me.z), 1 - Math.exp(-10 * dt));
    }
    if (hard && free && !this.jumpCam && this.blend > 0) { this.blend -= dt * 3; const k = clamp(this.blend, 0, 1); c.position.lerpVectors(this.camP, this.from, k * k); } else c.position.copy(this.camP); this.jumpCam = false; if (!hard || !free) { this.from = (this.from || new THREE.Vector3()).copy(this.camP); this.blend = 1; }
    c.lookAt(this.camL); w.hideMe = free && c.position.distanceTo(V2.set(me.x, me.y + 0.35, me.z)) < (me.cat ? 0.95 : 0.75); const sp = free ? Math.hypot(...this.flight.vel) : 0, fov = sc ? this.sz : aim ? 42 : this.store.set.fov + (LIVE.matches ? 0 : clamp((sp - 9) * 0.9, 0, 12)); if (Math.abs(c.fov - fov) > 0.05) { c.fov = lerp(c.fov, fov, 1 - Math.exp(-(sc ? 22 : 9) * dt)); c.updateProjectionMatrix(); } void loc; void F_FLY; void DEAD;
  }

  deathFlow(dt, loc) {
    const D = this.dead, ui = this.ui; if (!D) return; D.a = (D.a || 0) + dt; const T = D.a, room = ROOMS[D.c], a = T - (D.c === 'vet' ? 1 : 0);
    if (room) { // göz kırp, aç: kafestesin, mutfaktasın ya da veterinerdesin
      const k = a < 0 ? 0 : a < 0.22 ? a / 0.22 : a < 0.42 ? 1 - (a - 0.22) / 0.2 : a < 0.75 ? (a - 0.42) / 0.33 : a < 1.35 ? 1 : a < 1.8 ? 1 - (a - 1.35) / 0.45 * 0.75 : a < 2 ? 0.25 + (a - 1.8) / 0.2 * 0.75 : a < 2.5 ? 1 - (a - 2) / 0.5 : 0; ui.lids(clamp(k, 0, 1));
      if (a > 0.8 && !this.cageOn) { const id = D.c + (D.cat ? this.store.ccos.color : ''), R = this.rooms = this.rooms || {}; this.cage = R[id] = R[id] || room(this.store.ccos); this.cageOn = true; this.yaw = 0; this.pitch = 0; this.resize(); }
    }
    const wait = D.c === 'vet' ? 7 : room ? 5.6 : D.cat && (D.c === 'gun' || D.c === 'claw') ? 4.2 : D.c === 'gun' || D.c === 'claw' ? 2.2 : 3.6;
    if (T > wait && !this.lost) { this.lost = true; this.sound.play('lose'); if (document.pointerLockElement) document.exitPointerLock(); ui.lose({ ...D, total: this.store.xp, best: this.store.best }); } void loc;
  }
}
