// LAN sunucusu: oyunu sunar (http), odayı çalıştırır (ws) ve ağda kendini bulundurur (udp).
// Gecikmeyi düşüren kararlar: Nagle kapalı, sıkıştırma yok, 60 Hz, tıkanan hatta eski paket biriktirilmez.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import dgram from 'node:dgram';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { RoomHost } from '../shared/room.js';
import { MAX_PLAYERS, cleanName } from '../shared/util.js';

export const PORT = 47800, UDP = 47801, ASK = 'SIGEON?1 ', ANS = 'SIGEON!1 ';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
const int = (v, a, b, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };

// gerçek ağ kartları önce, sanal olanlar (VirtualBox, WSL, VPN) sonda
export function addresses() {
  const out = [];
  for (const [name, l] of Object.entries(os.networkInterfaces())) for (const a of l || []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) {
    const m = a.netmask.split('.').map(Number), bc = a.address.split('.').map((v, i) => (v | (~m[i] & 255))).join('.');
    out.push({ name, ip: a.address, bc, v: /virtual|vmware|vbox|vethernet|wsl|hyper-v|docker|tailscale|zerotier|vpn|tap|tun|loopback/i.test(name) ? 2 : /ethernet|eth|en/i.test(name) ? 0 : 1 });
  }
  return out.sort((a, b) => a.v - b.v);
}

export async function startLan(cfg, { dist, port = PORT, log = () => {}, onClose = () => {} }) {
  const key = crypto.randomBytes(18).toString('hex');
  const c = { name: String(cfg.name ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 24) || 'LAN', max: int(cfg.max, 2, MAX_PLAYERS, 8), pass: String(cfg.pass ?? '').slice(0, 20), bots: int(cfg.bots, 0, 12, 6), host: cleanName(cfg.host) };
  let done = false, timer = 0, udp = null;
  const room = new RoomHost({ ...c, hostKey: key, rate: 'lan' }, { onClose: (why) => { log(why); setTimeout(stop, 250); } });
  const info = () => ({ g: 'sigeon', ...room.info() });

  // ---------- http ----------
  const root = path.resolve(dist), cache = new Map();
  const srv = http.createServer({ noDelay: true, keepAlive: true }, (req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    if (p === '/lan-info') { res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store', 'access-control-allow-origin': '*' }).end(JSON.stringify(info())); return; }
    if (p === '/') p = '/index.html';
    const f = path.join(root, path.normalize(p)); if (!f.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const send = (b) => res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'content-length': b.length, 'x-content-type-options': 'nosniff', 'cache-control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }).end(req.method === 'HEAD' ? undefined : b);
    const hit = cache.get(f); if (hit) { send(hit); return; }
    fs.readFile(f, (e, b) => { if (e) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Bulunamadı'); return; } cache.set(f, b); send(b); });
  });

  // ---------- oyun ----------
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 4096, clientTracking: true });
  srv.on('upgrade', (req, sock, head) => {
    if (done || !/^\/ws(\?|$)/.test(req.url) || wss.clients.size > 60) { sock.destroy(); return; }
    sock.setNoDelay(true); sock.setKeepAlive(true, 5000);
    wss.handleUpgrade(req, sock, head, (ws) => {
      const shut = (code, why) => { try { ws.close(code, why); } catch { /* kapalı */ } setTimeout(() => ws.terminate(), 1500).unref?.(); };
      const p = room.open({ send: (d) => { if (ws.readyState === 1) ws.send(d); }, close: shut, buffered: () => ws.bufferedAmount });
      ws.on('message', (d, bin) => { ws.seen = Date.now(); try { room.message(p, bin ? d : d.toString()); } catch (e) { log('mesaj: ' + (e.stack || e)); } });
      ws.on('close', (code) => { if (!room.closed) room.leave(p, code === 1000 || code === 1001); });
      ws.on('error', () => {});
      ws.seen = Date.now();
    });
  });

  // sıradaki boş kapıyı bul (başka biri 47800'ü kullanıyorsa +1..+9)
  let used = 0;
  for (let i = 0; i < 10 && !used; i++) used = await new Promise((ok, no) => {
    const bad = (e) => { srv.off('listening', good); if (e.code === 'EADDRINUSE' || e.code === 'EACCES') ok(0); else no(e); }, good = () => { srv.off('error', bad); ok(srv.address().port); };
    srv.once('error', bad); srv.once('listening', good); srv.listen({ port: port ? port + i : 0, host: '0.0.0.0' });
  });
  if (!used) throw new Error('Boş bağlantı noktası bulunamadı. Başka bir Sigeon Pex sunucusu açık olabilir.');
  srv.on('error', (e) => log('http: ' + e.message));

  // ---------- ağda görünme: soruyu soran bilgisayara doğrudan cevap ----------
  try {
    udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('error', (e) => { log('udp: ' + e.message); try { udp.close(); } catch { /* kapalı */ } udp = null; });
    udp.on('message', (m, r) => { if (done || m.length > 64) return; const s = m.toString(); if (s.startsWith(ASK)) udp?.send(ANS + s.slice(ASK.length) + ' ' + JSON.stringify({ port: used, ...info() }), r.port, r.address, () => {}); });
    udp.bind(UDP, '0.0.0.0');
  } catch (e) { log('udp: ' + e.message); }

  // Windows zamanlayıcısı 15.6 ms adımlıdır: sık çağırıp geçen gerçek süreyi veriyoruz
  timer = setInterval(() => { try { room.tick(performance.now()); } catch (e) { log('tick: ' + (e.stack || e)); } }, 8);
  room.tick(performance.now());

  function stop() {
    if (done) return; done = true; clearInterval(timer); room.close('Kurucu çıktı, sunucu kapandı.');
    try { udp?.close(); } catch { /* kapalı */ }
    setTimeout(() => { for (const w of wss.clients) w.terminate(); srv.close(); srv.closeAllConnections?.(); onClose(); }, 200);
  }
  return { port: used, key, ips: addresses().filter((a, i, l) => a.v < 2 || l[0].v === 2).map((a) => a.ip), room, stop };
}
