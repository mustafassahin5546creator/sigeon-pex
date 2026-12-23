// Uygulamasız LAN sunucusu: npm run build && npm run lan -- "Sunucu adı" [kişi] [şifre]
// Uygulamadan farkı: kurucu oyuncu yoktur, bu pencere kapanınca sunucu kapanır.
import path from 'node:path';
import fs from 'node:fs';
import { startLan } from './server.mjs';

const dist = path.resolve(import.meta.dirname, '../dist'), [name = 'Okul çatısı', max = '12', pass = ''] = process.argv.slice(2);
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('Önce "npm run build" çalıştır.'); process.exit(1); }
const s = await startLan({ name, max, pass, bots: 6, host: '' }, { dist, log: console.log, onClose: () => process.exit(0) });
s.room.hostKey = ''; // kurucu bekleme
console.log(`Sunucu açık. Arkadaşların tarayıcıya şunu yazsın:\n${s.ips.map((i) => `  http://${i}:${s.port}`).join('\n')}\nKapatmak için Ctrl+C.`);
process.on('SIGINT', () => s.stop());
