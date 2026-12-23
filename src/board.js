// Liderlik tablosu: toplam XP (antrenman dahil) worldwide sunucusunda tutulur. Ulaşılamazsa oyun aynen sürer.
import { api } from './net.js';

const off = import.meta.env.DEV && !new URLSearchParams(location.search).get('server'); // geliştirirken gerçek tabloya yazma
let last = 0, busy = false, timer = 0, cache = null, at = 0;

// en sık dakikada bir; oyundan çıkarken (now) birkaç saniyede bir
export async function sendScore(store, now) {
  const key = store.xp + '|' + store.name; if (off || !store.xp || key === store.sent || busy) return;
  const wait = (now ? 3000 : 60000) - (Date.now() - last); clearTimeout(timer); if (wait > 0) { timer = setTimeout(() => sendScore(store, now), wait); return; }
  busy = true; last = Date.now();
  try { const r = await api('/scores', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tok: store.tok, name: store.name, xp: store.xp }) }); store.sent = key; store.sid = r.id; store.rank = r.rank; store.save(); cache = null; } catch { /* internet yok ya da okul filtresi: sonra yine denenir */ } finally { busy = false; }
}

export async function topScores(fresh) {
  if (off) throw new Error('Geliştirme kipi'); if (cache && !fresh && Date.now() - at < 30000) return cache;
  const r = await api('/scores'); if (!Array.isArray(r)) throw new Error('Tablo okunamadı.'); at = Date.now(); return (cache = r);
}
