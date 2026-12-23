import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-ext-500.css';
import '@fontsource/barlow-condensed/latin-ext-600.css';
import '@fontsource/barlow-condensed/latin-ext-700.css';
import '@fontsource/barlow-condensed/latin-ext-800.css';
import './style.css';
import { Game } from './game.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { sendScore } from './board.js';

const DEF = { sens: 1, vol: 0.7, fov: 72, quality: 'auto', invert: false, full: true, stat: true };
const store = { name: 'Güvercin' + Math.floor(100 + Math.random() * 900), cos: { color: 0, hat: 0, glasses: 0, neck: 0, back: 0 }, cat: false, ccos: { color: 0, hat: 0, glasses: 0, neck: 0, back: 0 }, xp: 0, best: 0, tok: crypto.getRandomValues(new Uint32Array(4)).join('-'), srv: null, seen: 0 };
try { Object.assign(store, JSON.parse(localStorage.getItem('sigeon') || '{}')); } catch { /* bozuk kayıt: sıfırdan */ }
store.set = { ...DEF, ...(store.set || {}) };
store.save = () => { try { const { save, ...d } = store; void save; localStorage.setItem('sigeon', JSON.stringify(d)); } catch { /* gizli sekme */ } };
store.save();

const $ = (i) => document.getElementById(i);
async function boot() {
  // tabelalar ve balonlar tuvale çizildiği için yazı tipi önce hazır olmalı
  await Promise.race([Promise.all([500, 600, 700, 800].map((w) => document.fonts.load(`${w} 40px "Barlow Condensed"`, 'AĞİŞ'))), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
  const sound = new Sound(); sound.setVol(store.set.vol);
  const ui = new UI(store, sound);
  let game;
  try { game = new Game($('c'), store, sound, ui); } catch (e) { console.error(e); $('nope').hidden = false; $('nope').firstElementChild.textContent = 'Ekran kartı sürücüsü 3D çizimi açamadı. Tarayıcıda donanım hızlandırmayı aç ya da başka tarayıcı dene.'; return; }
  ui.setGame(game); game.menu(); sendScore(store);
  let last = performance.now();
  const loop = (t) => { requestAnimationFrame(loop); if (!game.halt) game.frame(Math.max(0, (t - last) / 1000)); last = t; };
  requestAnimationFrame(loop);
  if (import.meta.env.DEV) window.__sp = { game, ui, store, sound };
  if (matchMedia('(hover: none) and (pointer: coarse)').matches) $('nope').hidden = false;
}
boot();
