// Masaüstü LAN sürümü: siteyle aynı oyun, yalnızca LAN. Sunucu ayrı süreçte döner, oyun takılsa da ağ takılmaz.
const { app, BrowserWindow, Menu, ipcMain, net, protocol, session, utilityProcess, screen } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { discover, probe } = require('./find.cjs');

const WWW = path.join(__dirname, 'www');
// "secure" değil: sayfa ağdaki ws:// adreslerine bağlanabilmeli
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, supportFetchAPI: true, stream: true, codeCache: false } }]);
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('ignore-gpu-blocklist'); // okul bilgisayarlarındaki eski ekran kartları
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let win = null, srv = null;

function stop() { const s = srv; srv = null; if (!s) return; try { s.postMessage({ t: 'stop' }); } catch { /* kapalı */ } setTimeout(() => { try { s.kill(); } catch { /* kapalı */ } }, 700); }
function host(cfg) {
  stop();
  return new Promise((ok) => {
    const p = utilityProcess.fork(path.join(__dirname, 'server.cjs'), [WWW], { serviceName: 'Sigeon Pex LAN sunucusu', stdio: 'ignore' }); srv = p;
    const to = setTimeout(() => ok({ error: 'Sunucu açılamadı, tekrar dene.' }), 8000);
    p.on('message', (m) => { if (m.t === 'ready') { clearTimeout(to); ok({ port: m.port, key: m.key, ips: m.ips }); } if (m.t === 'error') { clearTimeout(to); ok({ error: m.error }); } });
    p.on('exit', () => { clearTimeout(to); if (srv === p) srv = null; ok({ error: 'Sunucu açılamadı, tekrar dene.' }); });
    p.postMessage({ t: 'start', cfg });
  });
}

const mine = (e) => e.senderFrame?.url.startsWith('app://sigeon/');
const on = (ch, f) => ipcMain.handle(ch, async (e, a) => { if (!mine(e)) return { error: 'izin yok' }; try { return await f(a); } catch (x) { return { error: String(x?.message || x) }; } });
on('host', (c) => host({ name: String(c?.name ?? ''), max: Number(c?.max), pass: String(c?.pass ?? ''), bots: Number(c?.bots), host: String(c?.host ?? '') }));
on('stop', () => stop());
on('discover', () => discover());
on('probe', (a) => probe(String(a ?? '').slice(0, 80)));

function open() {
  const a = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({ width: Math.min(1366, a.width), height: Math.min(800, a.height), minWidth: 900, minHeight: 560, show: false, backgroundColor: '#8ec5e8', title: 'Sigeon Pex LAN', icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false } });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('will-prevent-unload', (e) => e.preventDefault()); // çıkışta soru sorma
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.on('closed', () => { win = null; });
  win.loadURL('app://sigeon/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null); // menü yok: Ctrl+W pencereyi kapatmaz, uçarken Ctrl güvenli
    protocol.handle('app', (r) => {
      let p = '/'; try { p = decodeURIComponent(new URL(r.url).pathname); } catch { /* bozuk adres */ }
      const f = path.join(WWW, path.normalize(p === '/' ? '/index.html' : p)); if (!f.startsWith(WWW + path.sep)) return new Response('', { status: 403 });
      return net.fetch(pathToFileURL(f).toString());
    });
    const allow = new Set(['pointerLock', 'fullscreen', 'keyboardLock']);
    session.defaultSession.setPermissionRequestHandler((w, k, cb) => cb(allow.has(k)));
    session.defaultSession.setPermissionCheckHandler((w, k) => allow.has(k));
    open();
  });
  app.on('window-all-closed', () => { stop(); setTimeout(() => app.quit(), 350); });
}
