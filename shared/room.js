// Oda: bağlantılar, şifre, kurucu, kapasite ve paket yayını. Cloudflare ve LAN aynı sınıfı kullanır.
import { GameCore } from './core.js';
import { VERSION, MAX_PLAYERS, clamp, cleanName } from './util.js';
import { unpackState, packSnap, patchEcho, STATE_LEN, SNAP_HEAD, SNAP_ITEM } from './protocol.js';

export const RATES = {
  lan: { tick: 60, snap: 60, send: 60 },
  net: { tick: 30, snap: 30, send: 15 }, // giden paket Cloudflare kotasından yemez, gelen yer
};

const cleanCos = (c) => {
  const o = {};
  for (const k of ['color', 'hat', 'glasses', 'neck', 'back']) o[k] = clamp(parseInt(c?.[k], 10) || 0, 0, 40);
  return o;
};

export class RoomHost {
  constructor(cfg, hooks = {}) {
    this.name = cfg.name; this.max = clamp(cfg.max | 0 || 8, 1, MAX_PLAYERS); this.pass = cfg.pass || ''; this.hostKey = cfg.hostKey || '';
    this.rate = RATES[cfg.rate] || RATES.net;
    this.hooks = hooks;
    this.core = new GameCore({ bots: clamp(cfg.bots ?? 6, 0, 16), cats: clamp(cfg.cats ?? 0, 0, 6) });
    this.clients = new Set();
    this.host = null; this.hostSeen = false; this.hostGone = 0; this.hostName = cleanName(cfg.host || '');
    this.saved = new Map();
    this.closed = false; this.last = 0; this.snapAcc = 0; this.born = 0;
    this.buf = new ArrayBuffer(SNAP_HEAD + SNAP_ITEM * MAX_PLAYERS);
    this.dv = new DataView(this.buf);
    this.buf2 = new ArrayBuffer(this.buf.byteLength); this.dv2 = new DataView(this.buf2); // görünmez kediler çıkarılmış kopya
    this.sent = new Map(); this.full = 0;
  }

  info() { return { name: this.name, n: this.core.players.size, max: this.max, locked: !!this.pass, host: this.hostName }; }

  open(conn) { const c = { conn, p: null, echo: 0, echoAt: 0, t0: Date.now() }; this.clients.add(c); return c; }

  message(c, data) {
    if (this.closed) return;
    if (typeof data !== 'string') {
      if (!c.p) return;
      const dv = data instanceof ArrayBuffer ? new DataView(data) : new DataView(data.buffer, data.byteOffset, data.byteLength);
      if (dv.byteLength < STATE_LEN || dv.getUint8(0) !== 1) return;
      const s = unpackState(dv);
      c.echo = dv.getUint32(2); c.echoAt = Date.now();
      this.core.onState(c.p, s);
      return;
    }
    if (data.length > 2000) return;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (!c.p) { if (m.t === 'hello') this.hello(c, m); return; }
    if (m.t === 'rtt') { c.p.rtt = clamp(m.v | 0, 0, 9999); return; }
    if (m.t === 'bye') { c.bye = true; return this.leave(c, true); }
    this.core.onMessage(c.p, m);
  }

  hello(c, m) {
    const no = (code, why) => { c.conn.close(code, why); this.clients.delete(c); };
    if (m.v !== VERSION) return no(4003, 'Sürüm farklı. Oyunu güncelle ya da sayfayı yenile.');
    const isHost = !!this.hostKey && m.key === this.hostKey;
    if (this.pass && !isHost && m.pass !== this.pass) return no(4001, 'Şifre yanlış.');
    if (!isHost && this.core.players.size >= this.max) return no(4002, 'Sunucu dolu.');
    const tok = String(m.tok || '').slice(0, 40);
    // aynı oyuncu koptuğu gibi geri geldiyse eski bağlantıyı düşür
    if (tok) for (const o of this.clients) if (o !== c && o.p && o.tok === tok) { this.leave(o, false); o.conn.close(4005, 'Başka yerden bağlandın.'); }
    c.tok = tok;
    c.p = this.core.addPlayer({ name: cleanName(m.name), cos: cleanCos(m.cos), cat: m.cat === true }, this.saved.get(tok));
    this.saved.delete(tok);
    if (isHost) { this.host = c; this.hostSeen = true; this.hostGone = 0; this.hostName = c.p.name; }
    this.flush(c);
    c.conn.send(JSON.stringify([{ e: 'welcome', you: c.p.i, name: this.name, max: this.max, host: isHost, rate: this.rate, ...this.core.snapshotAll() }]));
    this.core.spawn(c.p);
    this.full = 0;
    this.hooks.onChange?.();
  }

  leave(c, clean) {
    this.clients.delete(c);
    if (!c.p) return;
    const p = c.p; c.p = null;
    if (c.tok) { this.saved.set(c.tok, { xp: p.xp, kills: p.kills, deaths: p.deaths }); if (this.saved.size > 60) this.saved.delete(this.saved.keys().next().value); }
    this.core.removePlayer(p);
    this.sent.delete(p.i);
    if (c === this.host) {
      this.host = null;
      if (clean) return this.close('Kurucu çıktı, sunucu kapandı.');
      this.hostGone = Date.now(); // bağlantı koptuysa kısa bir süre bekle
    }
    this.hooks.onChange?.();
  }

  close(why) {
    if (this.closed) return;
    this.closed = true;
    for (const c of this.clients) c.conn.close(4000, why);
    this.clients.clear();
    this.hooks.onClose?.(why);
  }

  // olayları gönder (yeni gelen "skip" hariç: ona tam durum gidiyor)
  flush(skip) {
    const ev = this.core.drain();
    if (!ev.length) return;
    const s = JSON.stringify(ev);
    for (const c of this.clients) if (c.p && c !== skip) c.conn.send(s);
  }

  tick(nowMs) {
    if (this.closed) return;
    if (!this.last) { this.last = nowMs; this.born = nowMs; return; }
    let dt = (nowMs - this.last) / 1000;
    this.last = nowMs;
    if (dt <= 0) return;
    dt = Math.min(dt, 0.5);
    const n = Math.max(1, Math.ceil(dt / 0.05));
    for (let i = 0; i < n; i++) this.core.tick(dt / n);
    this.flush();
    this.snapAcc += dt;
    if (this.snapAcc >= 1 / this.rate.snap - 0.002) { this.snapAcc = Math.min(this.snapAcc - 1 / this.rate.snap, 0.02); this.snapshot(); }
    this.slow = (this.slow || 0) + dt;
    if (this.slow > 1) { this.slow = 0; this.house(nowMs); }
  }

  snapshot() {
    const core = this.core, now = core.time, list = [];
    this.full++;
    const all = this.full % this.rate.snap === 1;
    // değişmeyeni gönderme (saniyede bir tam liste)
    for (const p of core.players.values()) if (all || this.sent.get(p.i) !== p.ts * 8 + p.st) { list.push(p); this.sent.set(p.i, p.ts * 8 + p.st); }
    const len = packSnap(this.dv, now, list), wall = Date.now(), hid = list.some((p) => p.hid), len2 = hid ? packSnap(this.dv2, now, list.filter((p) => !p.hid)) : 0;
    for (const c of this.clients) {
      if (!c.p || (c.conn.buffered && c.conn.buffered() > 32768)) continue; // tıkanan hatta kuyruk şişmesin
      const cut = hid && !c.p.cat; // görünmez kedinin yeri güvercinlere hiç gönderilmez
      patchEcho(cut ? this.dv2 : this.dv, c.echo, wall - c.echoAt);
      c.conn.send(cut ? this.buf2.slice(0, len2) : this.buf.slice(0, len));
    }
  }

  house(nowMs) {
    const wall = Date.now();
    for (const c of this.clients) {
      if (!c.p && wall - c.t0 > 6000) { c.conn.close(4006, 'Zaman aşımı'); this.clients.delete(c); }
      else if (c.p && this.core.time - c.p.active > 600) { c.conn.close(4007, 'Uzun süre hareketsiz kaldın.'); this.leave(c, true); }
    }
    if (this.closed) return;
    if (this.hostKey) {
      if (this.hostGone && wall - this.hostGone > 9000) return this.close('Kurucunun bağlantısı koptu, sunucu kapandı.');
      if (!this.hostSeen && nowMs - this.born > 30000) return this.close('Kurucu gelmedi.');
    }
    const r = [...this.core.players.values()].map((p) => [p.i, p.rtt]);
    if (r.length) { this.core.emit({ e: 'pings', l: r }); }
  }
}
