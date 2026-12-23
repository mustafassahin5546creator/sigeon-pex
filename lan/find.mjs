// Ağdaki sunucuları bulma: tüm ağ kartlarından yayın sorusu, gelen cevaptan ping ölçümü
import dgram from 'node:dgram';
import http from 'node:http';
import { addresses, PORT, UDP, ASK, ANS } from './server.mjs';

const tidy = (j) => ({ name: String(j.name || 'LAN').slice(0, 24), n: j.n | 0, max: j.max | 0, locked: !!j.locked, host: String(j.host || '').slice(0, 16) });

export function discover(wait = 650) {
  return new Promise((ok) => {
    const s = dgram.createSocket('udp4'), found = new Map(), sent = new Map(); let end = false;
    const own = new Set(['127.0.0.1', ...addresses().map((a) => a.ip)]);
    const finish = () => { if (end) return; end = true; try { s.close(); } catch { /* kapalı */ } ok([...found.values()].sort((a, b) => a.ms - b.ms)); };
    s.on('error', finish);
    s.on('message', (m, r) => {
      if (m.length > 1000) return; const t = m.toString(); if (!t.startsWith(ANS)) return; const b = t.slice(ANS.length), i = b.indexOf(' '), t0 = sent.get(b.slice(0, i)); if (t0 === undefined) return;
      let j; try { j = JSON.parse(b.slice(i + 1)); } catch { return; } if (j?.g !== 'sigeon' || !(j.port > 0 && j.port < 65536)) return;
      // kendi bilgisayarımız birden çok adresten cevap verebilir: tek satır olsun
      const me = own.has(r.address), id = (me ? 'ben' : r.address) + ':' + j.port, ms = Math.max(0, performance.now() - t0), old = found.get(id);
      found.set(id, { ...tidy(j), ms: Math.round(Math.min(ms, old?.ms ?? 1e9)), url: `ws://${me ? '127.0.0.1' : r.address}:${j.port}/ws` });
    });
    s.bind(0, '0.0.0.0', () => {
      try { s.setBroadcast(true); } catch { /* izin yok */ }
      const ask = () => { if (end) return; const n = Math.random().toString(36).slice(2, 10); sent.set(n, performance.now()); for (const ip of new Set(['255.255.255.255', '127.0.0.1', ...addresses().map((a) => a.bc)])) s.send(ASK + n, UDP, ip, () => {}); };
      ask(); setTimeout(ask, 120); setTimeout(ask, 300); setTimeout(finish, wait);
    });
  });
}

// "192.168.1.20", "192.168.1.20:47801", "http://..." biçimlerinin hepsi olur
export async function probe(address) {
  const m = String(address).trim().replace(/^\w+:\/\//, '').replace(/\/.*$/, '').match(/^([a-z0-9.-]{1,60})(?::(\d{1,5}))?$/i);
  if (!m) return { error: 'Adres şöyle olmalı: 192.168.1.20' };
  const get = (port) => new Promise((ok) => {
    const t0 = performance.now(), rq = http.get({ host: m[1], port, path: '/lan-info', timeout: 2500 }, (r) => { let d = ''; r.setEncoding('utf8'); r.on('data', (x) => { d += x; if (d.length > 2000) rq.destroy(); }); r.on('end', () => { try { const j = JSON.parse(d); ok(j?.g === 'sigeon' ? { ...tidy(j), ms: Math.round(performance.now() - t0), url: `ws://${m[1]}:${port}/ws` } : null); } catch { ok(null); } }); });
    rq.on('timeout', () => rq.destroy()); rq.on('error', () => ok(null));
  });
  const r = await Promise.all((m[2] ? [+m[2]] : [PORT, PORT + 1, PORT + 2]).filter((p) => p > 0 && p < 65536).map(get)), hit = r.find(Boolean);
  return hit || { error: 'Bu adreste sunucu bulunamadı. Kurucunun güvenlik duvarı izni vermesi gerekebilir.' };
}
