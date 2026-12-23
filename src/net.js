// Taşıyıcılar: WebSocket (Cloudflare ya da LAN) ve tarayıcı içi oda (antrenman, menü arka planı)
import { RoomHost } from '../shared/room.js';

const Q = new URLSearchParams(location.search);
export const API = (Q.get('server') || 'https://sigeon-pex.blockcraft-signal.workers.dev').replace(/\/$/, '');

export async function api(path, opt = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
  try {
    const r = await fetch(API + path, { ...opt, signal: c.signal });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(j?.error || (r.status === 429 || r.status >= 500 ? 'Sunucu şu an cevap vermiyor, biraz sonra dene.' : 'Hata ' + r.status));
    return j;
  } catch (e) { throw e.name === 'AbortError' || e instanceof TypeError ? new Error('Worldwide sunucusuna ulaşılamadı. İnternetini ya da okul filtresini kontrol et.') : e; } finally { clearTimeout(t); }
}

export class WsTransport {
  constructor(url, hello) { this.url = url; this.hello = hello; this.in = []; this.state = 'connecting'; this.code = 0; this.reason = ''; this.open(); }
  open() {
    this.state = 'connecting';
    let ws; try { ws = new WebSocket(this.url); } catch { this.state = 'closed'; this.reason = 'Adres geçersiz.'; return; }
    ws.binaryType = 'arraybuffer'; this.ws = ws;
    const to = setTimeout(() => { if (ws.readyState === 0) { this.reason = 'Sunucu cevap vermedi.'; ws.close(); this.state = 'closed'; } }, 8000);
    ws.onopen = () => { clearTimeout(to); if (this.ws !== ws) return; this.state = 'open'; ws.send(JSON.stringify(this.hello)); };
    ws.onmessage = (e) => { if (this.ws !== ws) return; if (typeof e.data === 'string') { for (const m of JSON.parse(e.data)) this.in.push(m); } else this.in.push(e.data, performance.now()); };
    ws.onclose = (e) => { clearTimeout(to); if (this.ws !== ws) return; this.state = 'closed'; this.code = e.code; this.reason = e.reason || this.reason; };
  }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  // hat tıkalıysa eski konumu kuyruğa yığma
  sendBin(b) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 2000) { this.ws.send(b); return true; } return false; }
  poll() { const m = this.in; this.in = []; return m; }
  tick() {}
  close() { const ws = this.ws; this.ws = null; this.state = 'closed'; if (!ws) return; try { ws.send(JSON.stringify({ t: 'bye' })); } catch { /* kapalı */ } try { ws.close(1000); } catch { /* kapalı */ } }
}

export class LocalTransport {
  constructor(hello, bots = 8) {
    this.in = []; this.state = 'open'; this.code = 0; this.reason = '';
    this.room = new RoomHost({ name: 'Antrenman', max: 1, bots, cats: 1, rate: 'lan' });
    this.c = this.room.open({ send: (d) => { if (typeof d === 'string') { for (const m of JSON.parse(d)) this.in.push(m); } else this.in.push(d, performance.now()); }, close: () => {} });
    this.now = 1; this.room.tick(this.now);
    if (hello) this.room.message(this.c, JSON.stringify(hello));
    else { const core = this.room.core; this.in.push({ e: 'welcome', you: -1, name: '', max: 0, rate: this.room.rate, ...core.snapshotAll() }); this.c.p = { i: -1, ts: 0, rtt: 0, active: 1e12 }; } // menü: seyirci
  }
  send(m) { this.room.message(this.c, JSON.stringify(m)); }
  sendBin(b) { this.room.message(this.c, b.slice(0)); return true; }
  poll() { const m = this.in; this.in = []; return m; }
  tick(dt) { this.now += dt * 1000; this.room.tick(this.now); }
  close() { this.state = 'closed'; }
}
