// Masaüstü uygulamasını gerçekten açıp dener: LAN sunucusu kur, ikinci oyuncu bağla, çık.
// node tools/apptest.mjs <exe> [uygulama klasörü ya da -] [ekran görüntüsü klasörü]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import WebSocket from 'ws';
import { discover } from '../lan/find.mjs';
import { VERSION } from '../shared/util.js';

const [exe, dir = '', shots = os.tmpdir()] = process.argv.slice(2), sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0;
const ok = (c, t, x = '') => { if (!c) bad++; console.log(`${c ? 'TAMAM' : 'HATA '}  ${t} ${x}`); };
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sigeon-test-')), app = spawn(exe, [...(dir && dir !== '-' ? [dir] : []), '--remote-debugging-port=9377', `--user-data-dir=${data}`], { stdio: 'ignore' }); let gone = false; app.on('exit', () => { gone = true; });
let page; for (let i = 0; i < 80 && !page; i++) { await sleep(400); try { page = (await (await fetch('http://127.0.0.1:9377/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('app://')); } catch { /* açılıyor */ } }
ok(page, 'uygulama açıldı', page?.url); if (!page) { app.kill(); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => ws.on('open', r)); let id = 0; const wait = new Map(), errs = [];
ws.on('message', (d) => { const m = JSON.parse(d); if (m.id) { wait.get(m.id)?.(m.result || m); wait.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/\/scores$/.test(m.params.entry.url || '')) /* internetsiz de çalışmalı: tablo isteği sayılmaz */ errs.push(m.params.entry.text); });
const cdp = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); setTimeout(() => r({}), 8000); });
const js = async (x) => (await cdp('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true })).result?.value;
const shot = async (n) => { const r = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); if (r.data) fs.writeFileSync(path.join(shots, n + '.jpg'), Buffer.from(r.data, 'base64')); };
const click = async (sel, text) => { const p = await js(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>e.offsetParent&&e.textContent.includes(${JSON.stringify(text)}));if(!e)return null;const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (!p) return false; for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount: 1 }); return true; };
const key = async (code, k, ms = 60, vk = 0) => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: vk }); await sleep(ms); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: vk }); };
await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Page.enable'); await sleep(2500);
const signs = await js(`[...document.querySelectorAll('.signs b')].map(e=>e.textContent).join()`); ok(signs && !signs.includes('WORLDWIDE') && signs.includes('LAN'), 'menüde yalnızca LAN var', signs); await shot('app-menu');
ok(await click('.sign', 'LAN'), 'LAN açıldı'); await sleep(900); await click('.btn', 'Sunucu kur'); await sleep(400); await shot('app-kur'); ok(await click('.btn', 'Sunucuyu kur ve uç'), 'kurma düğmesi'); await sleep(3500);
ok(await js(`!document.getElementById('hud').hidden`), 'oyuna girildi', await js(`document.querySelector('.err')?.textContent||''`));
const L = await discover(); ok(L.length === 1 && L[0].n === 1, 'sunucu ağda görünüyor', JSON.stringify(L[0] || null)); let code = 0, me = null;
const b = L[0] && new WebSocket(L[0].url); if (b) { b.on('open', () => b.send(JSON.stringify({ t: 'hello', v: VERSION, name: 'Misafir', tok: 'm', cos: {} }))); b.on('message', (d, bin) => { if (!bin) for (const m of JSON.parse(d)) if (m.e === 'welcome') me = m; }); b.on('close', (c) => { code = c; }); b.on('error', () => {}); }
await sleep(1200); ok(me, 'ikinci oyuncu bağlandı'); await key('Space', ' ', 700, 32); await sleep(300); await shot('app-oyun'); console.log('  gösterge:', await js(`document.getElementById('stat').textContent+' | '+document.getElementById('alt').textContent+' | kilit '+!!document.pointerLockElement`));
await js(`document.exitPointerLock()`); await sleep(700); await shot('app-mola'); ok(await js(`document.querySelector('.addr code')?.textContent||''`), 'mola ekranında adres var', await js(`document.querySelector('.addr code')?.textContent||''`));
ok(await click('.btn', 'Sunucuyu kapat ve çık'), 'çık düğmesi'); await sleep(1500); ok(code === 4000, 'kurucu çıkınca misafir düştü', code); ok(!(await discover()).length, 'sunucu ağdan kalktı');
ok(!errs.length, 'konsolda hata yok', errs.slice(0, 3).join(' | ')); await cdp('Browser.close').catch(() => {}); for (let i = 0; i < 20 && !gone; i++) await sleep(200); ok(gone, 'uygulama kapandı'); if (!gone) app.kill();
await sleep(500); try { fs.rmSync(data, { recursive: true, force: true }); } catch { /* geçici klasör */ } process.exit(bad ? 1 : 0);
