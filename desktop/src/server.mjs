// Electron yardımcı süreci: LAN sunucusu burada döner
import { startLan } from '../../lan/server.mjs';

const port = process.parentPort; let s = null;
port.on('message', async ({ data }) => {
  if (data.t === 'start') {
    try { s = await startLan(data.cfg, { dist: process.argv[2], onClose: () => process.exit(0) }); port.postMessage({ t: 'ready', port: s.port, key: s.key, ips: s.ips }); } catch (e) { port.postMessage({ t: 'error', error: e.message }); setTimeout(() => process.exit(1), 200); }
  }
  if (data.t === 'stop') { if (s) s.stop(); else process.exit(0); }
});
