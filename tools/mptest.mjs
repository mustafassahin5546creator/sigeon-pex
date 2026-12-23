// Uçtan uca çok oyunculu test: gerçek WebSocket ile kurucu + oyuncular
// node tools/mptest.mjs lan            → LAN sunucusunu açıp dener (bulma, ping, 60 Hz, kurucu çıkışı)
// node tools/mptest.mjs http://...     → Worldwide sunucusunu dener
import path from 'node:path';
import WebSocket from 'ws';
import { VERSION, F_WALK, K_DUCK, HIDE_ON } from '../shared/util.js';
import { packState, unpackSnap, STATE_LEN } from '../shared/protocol.js';

const target = process.argv[2] || 'lan', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, t, x = '') => { if (!c) bad++; console.log(`${c ? 'TAMAM' : 'HATA '}  ${t} ${x}`); };

class Bot {
  constructor(url, name, x = {}) {
    this.ev = []; this.snaps = 0; this.rtt = []; this.sent = new Map(); this.code = 0; this.gap = []; this.others = new Map(); this.bytes = 0;
    const ws = this.ws = new WebSocket(url, { perMessageDeflate: false }); ws.binaryType = 'arraybuffer';
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: VERSION, name, cos: {}, tok: name + Math.random(), ...x })));
    ws.on('message', (d, bin) => {
      const now = performance.now(); this.bytes += d.byteLength ?? d.length;
      if (!bin) { for (const m of JSON.parse(Buffer.from(d).toString())) { this.ev.push(m); if (m.e === 'welcome') { this.w = m; this.off = m.t - now / 1000; } if (m.e === 'spawn' && m.i === this.w?.you) { this.ep = m.ep; this.p = m.p; } } return; }
      const s = unpackSnap(new DataView(d)); this.snaps++; if (this.at) this.gap.push(now - this.at); this.at = now; const t0 = this.sent.get(s.echo); if (t0 !== undefined) { this.rtt.push(now - t0 - s.hold); this.sent.delete(s.echo); }
      for (const q of s.list) if (q.i !== this.w?.you) this.others.set(q.i, q);
    });
    ws.on('close', (c, r) => { this.code = c; this.why = r.toString(); }); ws.on('error', (e) => { this.err = e.message; });
  }
  async ready() { for (let i = 0; i < 100 && !this.p && !this.code && !this.err; i++) await sleep(50); return !!this.p; }
  async closed(ms = 6000) { const t0 = performance.now(); while (!this.code && performance.now() - t0 < ms) await sleep(40); return this.code; }
  fly(hz) { // havada küçük daire
    const dv = new DataView(new ArrayBuffer(STATE_LEN)); let n = 0; this.t = setInterval(() => { if (this.ws.readyState !== 1 || !this.p) return; const a = ++n / hz, t = this.off + performance.now() / 1000; packState(dv, { ep: this.ep || 0, t, pos: [this.p[0] + Math.sin(a) * 2, this.p[1] + 2, this.p[2] + Math.cos(a) * 2], vel: [Math.cos(a) * 2, 0, -Math.sin(a) * 2], yaw: a % 6, pitch: 0, flags: 1 }); this.sent.set(dv.getUint32(2), performance.now()); this.ws.send(dv.buffer.slice(0)); }, 1000 / hz);
  }
  sit(flags) { // yerinde durur (kedi)
    clearInterval(this.t); const dv = new DataView(new ArrayBuffer(STATE_LEN)); this.t = setInterval(() => { if (this.ws.readyState !== 1 || !this.p) return; packState(dv, { ep: this.ep || 0, t: this.off + performance.now() / 1000, pos: this.p, vel: [0, 0, 0], yaw: 0, pitch: 0, flags }); this.ws.send(dv.buffer.slice(0)); }, 1000 / 15);
  }
  say(m) { this.ws.send(JSON.stringify(m)); }
  end(clean = true) { clearInterval(this.t); if (clean) { this.say({ t: 'bye' }); this.ws.close(1000); } else this.ws.terminate(); }
}
const med = (l) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? NaN, p95 = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length * 0.95)] ?? NaN;

let url, key, list, stop = () => {};
if (target === 'lan') {
  const { startLan } = await import('../lan/server.mjs'), { discover, probe } = await import('../lan/find.mjs'); let shut = false;
  const s = await startLan({ name: 'Deneme', max: 3, pass: 'gu', bots: 4, host: 'Kurucu' }, { dist: path.resolve(import.meta.dirname, '../dist'), log: (m) => console.log('  [sunucu]', m), onClose: () => { shut = true; } });
  url = `ws://127.0.0.1:${s.port}/ws`; key = s.key; stop = s.stop; list = discover; console.log('  adresler', s.ips.join(', '), 'kapı', s.port);
  const f = await discover(); ok(f.length === 1 && f[0].locked && f[0].max === 3, 'ağda bulundu', JSON.stringify(f));
  const q = await probe('127.0.0.1:' + s.port); ok(q.name === 'Deneme', 'adresle bulundu', JSON.stringify(q)); ok((await probe('127.0.0.1:9')).error, 'yanlış adres hata veriyor');
  if (s.ips[0]) ok((await probe(s.ips[0] + ':' + s.port)).name === 'Deneme', 'ağ adresinden ulaşılıyor', s.ips[0]);
  const h = await fetch(`http://127.0.0.1:${s.port}/`); ok(h.ok && (await h.text()).includes('Sigeon'), 'oyun sayfası sunuluyor'); ok((await fetch(`http://127.0.0.1:${s.port}/..%2f..%2fpackage.json`)).status >= 400, 'klasör dışına çıkılamıyor');
  globalThis.shut = () => shut;
} else {
  const r = await (await fetch(target + '/rooms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Deneme <b>', max: 3, pass: 'gu', bots: 4, host: 'Kurucu' }) })).json();
  ok(r.id && r.key, 'sunucu kuruldu', r.id || JSON.stringify(r)); url = target.replace(/^http/, 'ws') + '/ws/' + r.id; key = r.key; list = async () => (await (await fetch(target + '/rooms')).json()).filter((q) => q.id === r.id);
  ok(!(await list()).length, 'kurucu gelmeden listede yok'); const x = new Bot(target.replace(/^http/, 'ws') + '/ws/zzzzzzzz', 'x'); ok(await x.closed() === 4004, 'olmayan sunucu reddediliyor', x.why);
}
const hz = target === 'lan' ? 60 : 15;
const A = new Bot(url, 'Kurucu', { key }); ok(await A.ready() && A.w.host, 'kurucu girdi', A.err || A.why || '');
await sleep(400); const L = await list(); ok(L.length === 1 && L[0].n === 1 && L[0].locked, 'listede görünüyor', JSON.stringify(L[0]));
const X = new Bot(url, 'Yanlis', { pass: 'x' }); ok(await X.closed() === 4001, 'yanlış şifre reddediliyor', X.why);
const B = new Bot(url, 'Ikinci', { pass: 'gu' }), C = new Bot(url, 'Ucuncu', { pass: 'gu' }); ok(await B.ready() && await C.ready(), 'şifreyle iki oyuncu girdi');
const D = new Bot(url, 'Fazla', { pass: 'gu' }); ok(await D.closed() === 4002, 'dolu sunucu reddediliyor', D.why);
for (const b of [A, B, C]) { b.fly(hz); b.rtt = []; b.gap = []; b.snaps = 0; b.bytes = 0; } await sleep(4000);
for (const b of [A, B]) console.log(`  ping orta ${med(b.rtt).toFixed(1)} ms, %95 ${p95(b.rtt).toFixed(1)} ms | ${(b.snaps / 4).toFixed(0)} paket/sn, aralık orta ${med(b.gap).toFixed(1)} %95 ${p95(b.gap).toFixed(1)} ms | ${(b.bytes / 4096).toFixed(1)} KB/sn`);
const Bi = B.w.you, q = A.others.get(Bi); ok(q && Math.hypot(q.x ?? q.pos?.[0], 0) >= 0, 'kurucu ikinciyi görüyor'); ok(A.others.size === 2, 'herkes birbirini görüyor');
if (target === 'lan') ok(med(B.rtt) < 5, 'yerel gecikme 5 ms altında', med(B.rtt).toFixed(2) + ' ms');
B.say({ t: 'coo' }); B.say({ t: 'poop', p: [B.p[0], B.p[1] + 2, B.p[2]], v: [0, -2, 0], c: 1, ts: B.off + performance.now() / 1000 }); await sleep(600); ok(A.ev.some((e) => e.e === 'poop' || e.e === 'coo'), 'olaylar yayılıyor', [...new Set(A.ev.map((e) => e.e))].join(' '));
C.end(); await sleep(500); ok(A.ev.some((e) => e.e === 'leave'), 'çıkan oyuncu bildiriliyor'); ok((await list())[0]?.n === 2, 'listede sayı düştü');
// kedi: güvercinler görür, eğilince yeri hiç gönderilmez, süre bitince yine görünür
const K = new Bot(url, 'Kedi', { pass: 'gu', cat: true }); ok(await K.ready(), 'kedi girdi'); const Ki = K.w.you; K.sit(F_WALK); await sleep(500);
ok(A.ev.some((e) => e.e === 'join' && e.p.i === Ki && e.p.ct === 1), 'kedi olduğu bildiriliyor'); ok(A.others.has(Ki), 'güvercin kediyi görüyor');
K.sit(F_WALK | K_DUCK); await sleep(400); const H = A.ev.findLast((e) => e.e === 'hide' && e.i === Ki); ok(H?.h === 1, 'eğilince görünmez', JSON.stringify(H)); A.others.delete(Ki); await sleep(2500); ok(!A.others.has(Ki), 'görünmezken yeri güvercine gitmiyor');
await sleep((HIDE_ON - 2) * 1000); ok(A.others.has(Ki), HIDE_ON + ' saniye sonra yine görünüyor'); K.end();
if (target !== 'lan') { // tablo: yazma yalnız yerel sunucuda denenir, gerçek tabloya deneme puanı girmesin
  const S = target + '/scores', post = async (b) => (await fetch(S, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();
  if (/127\.0\.0\.1|localhost/.test(target)) { const tok = 'deneme-' + Math.random() + Math.random(), a = await post({ tok, name: 'Deneme', xp: 500 }), b = await post({ tok, name: 'Deneme', xp: 9e8 }), c = await post({ tok, name: 'Deneme', xp: 1 }); ok(a.xp === 500 && a.rank > 0, 'puan yazıldı', JSON.stringify(a)); ok(b.xp < 5000, 'uçuk puan kırpıldı', b.xp); ok(c.xp === b.xp, 'puan geri düşmüyor'); }
  const l = await (await fetch(S)).json(); ok(Array.isArray(l) && l.every((q, i) => !i || l[i - 1].x >= q.x), 'liderlik tablosu sıralı', l.length + ' kişi');
}
A.end(); ok(await B.closed() === 4000, 'kurucu çıkınca sunucu kapandı', B.why); await sleep(500); ok(!(await list()).length, 'listeden düştü');
if (target === 'lan') { await sleep(400); ok(globalThis.shut(), 'LAN sunucusu tamamen kapandı'); } else { const E = new Bot(url, 'Gec', { pass: 'gu' }); ok(await E.closed() === 4004, 'kapanan sunucuya girilemiyor', E.why); }
stop(); console.log(bad ? `\n${bad} HATA` : '\nHepsi geçti'); process.exit(bad ? 1 : 0);
