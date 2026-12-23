// Worldwide sunucusu: Worker (yönlendirme) + Lobby (sunucu listesi) + Room (her sunucu ayrı bir Durable Object)
import { RoomHost } from '../../shared/room.js';
import { VERSION, MAX_PLAYERS, cleanName } from '../../shared/util.js';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS } });
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHA[b % ALPHA.length]).join('');
const int = (v, a, b, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const MAX_ROOMS = 100, BEAT = 20000, STALE = 65000;

const clean = (b) => ({
  name: String(b?.name ?? '').replace(/[<>\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Çatılar',
  max: int(b?.max, 2, MAX_PLAYERS, 8), pass: String(b?.pass ?? '').slice(0, 20), bots: int(b?.bots, 0, 12, 6), host: cleanName(b?.host),
});

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const { pathname: p } = new URL(req.url);
    try {
      if (p === '/') return json({ ok: true, game: 'sigeon-pex', v: VERSION });
      if (p === '/rooms') {
        const lobby = env.LOBBY.get(env.LOBBY.idFromName('main'));
        if (req.method === 'GET') return lobby.fetch('https://do/list');
        if (req.method === 'POST') {
          const raw = await req.text(); if (raw.length > 2000) return json({ error: 'İstek çok büyük.' }, 413);
          let body; try { body = JSON.parse(raw); } catch { return json({ error: 'İstek bozuk.' }, 400); }
          const ok = await lobby.fetch('https://do/reserve', { method: 'POST', body: req.headers.get('cf-connecting-ip') || '' });
          if (!ok.ok) return ok;
          const id = rand(8), key = rand(28), room = env.ROOM.get(env.ROOM.idFromName(id));
          const r = await room.fetch('https://do/init', { method: 'POST', body: JSON.stringify({ id, key, ...clean(body) }) });
          return r.ok ? json({ id, key }) : json({ error: 'Sunucu kurulamadı, tekrar dene.' }, 500);
        }
      }
      const m = p.match(/^\/ws\/([a-z0-9]{8})$/);
      if (m) {
        if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'WebSocket bekleniyor.' }, 426);
        return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
      }
    } catch (e) { console.error(e); return json({ error: 'Sunucu şu an cevap vermiyor, biraz sonra dene.' }, 503); }
    return json({ error: 'Bulunamadı.' }, 404);
  },
};

// Açık sunucuların listesi. Her oda 20 saniyede bir kendini bildirir; susan oda listeden düşer.
export class Lobby {
  constructor() { this.rooms = new Map(); this.hits = new Map(); }
  async fetch(req) {
    const { pathname: p } = new URL(req.url), now = Date.now();
    for (const [id, r] of this.rooms) if (now - r.t > STALE) this.rooms.delete(id);
    if (p === '/list') return json([...this.rooms.values()].sort((a, b) => b.n - a.n || a.born - b.born).map(({ id, name, n, max, locked, host }) => ({ id, name, n, max, locked, host })));
    if (p === '/reserve') { // okulda herkes aynı IP'den çıkabilir: sınır bol tutuldu
      if (this.rooms.size >= MAX_ROOMS) return json({ error: 'Şu an çok fazla sunucu açık. Listeden birine katıl.' }, 503);
      const ip = await req.text(); let h = this.hits.get(ip); if (!h || now - h.t > 60000) { h = { t: now, n: 0 }; this.hits.set(ip, h); }
      if (this.hits.size > 500) for (const [k, v] of this.hits) if (now - v.t > 60000) this.hits.delete(k);
      return ++h.n > 40 ? json({ error: 'Çok hızlı sunucu kuruyorsun, bir dakika bekle.' }, 429) : json({ ok: true });
    }
    if (p === '/update') { const r = await req.json(); if (r.closed) this.rooms.delete(r.id); else this.rooms.set(r.id, { born: now, ...this.rooms.get(r.id), ...r, t: now }); return json({ ok: true }); }
    return json({ error: 'yok' }, 404);
  }
}

export class Room {
  constructor(state, env) { this.state = state; this.env = env; this.room = null; this.timer = 0; }

  start(cfg) {
    this.cfg = cfg;
    this.room = new RoomHost({ name: cfg.name, max: cfg.max, pass: cfg.pass, bots: cfg.bots, hostKey: cfg.key, host: cfg.host, rate: 'net' }, { onChange: () => this.report(), onClose: () => this.stop() });
    const room = this.room; room.tick(Date.now());
    this.timer = setInterval(() => {
      const now = Date.now(); try { room.tick(now); } catch (e) { console.error('tick', e.stack || e); }
      if (!room.closed && now - (this.beat || 0) > BEAT) this.report();
    }, 33);
  }

  report() {
    if (!this.room || this.room.closed || !this.room.hostSeen) return; this.beat = Date.now();
    return this.tell({ id: this.cfg.id, ...this.room.info() });
  }
  async tell(o) { try { await this.env.LOBBY.get(this.env.LOBBY.idFromName('main')).fetch('https://do/update', { method: 'POST', body: JSON.stringify(o) }); } catch (e) { console.error('lobi', e); } }

  stop() {
    clearInterval(this.timer); const id = this.cfg.id; this.room = null; this.cfg = null;
    this.state.waitUntil(Promise.all([this.tell({ id, closed: true }), this.state.storage.deleteAlarm(), this.state.storage.deleteAll()]));
  }
  // yarım kalmış oda kaydı kalmasın
  async alarm() { if (this.room) await this.state.storage.setAlarm(Date.now() + 43200000); else await this.state.storage.deleteAll(); }

  async fetch(req) {
    if (new URL(req.url).pathname === '/init') {
      const cfg = await req.json(); if (this.room) return json({ error: 'var' }, 409);
      await this.state.storage.put('cfg', cfg); await this.state.storage.setAlarm(Date.now() + 43200000);
      this.start(cfg); return json({ ok: true });
    }
    // Cloudflare odayı taşırsa ya da yeni sürüm yüklenirse oda aynı ayarla devam eder
    if (!this.room) { const cfg = await this.state.storage.get('cfg'); if (cfg && !this.room) this.start(cfg); }
    const [client, ws] = Object.values(new WebSocketPair()); ws.accept();
    const res = new Response(null, { status: 101, webSocket: client });
    if (!this.room) { ws.close(4004, 'Bu sunucu kapanmış.'); return res; }
    const room = this.room, shut = (code, why) => { try { ws.close(code, why); } catch { /* kapalı */ } };
    const c = room.open({ send: (d) => { try { ws.send(d); } catch { /* kapalı */ } }, close: shut });
    ws.addEventListener('message', (e) => { try { room.message(c, e.data); } catch (x) { console.error('mesaj', x.stack || x); } });
    ws.addEventListener('close', (e) => { if (!room.closed) room.leave(c, e.code === 1000 || e.code === 1001); shut(1000); });
    ws.addEventListener('error', () => { if (!room.closed) room.leave(c, false); });
    return res;
  }
}
