// Masaüstü LAN sürümünü paketler. node scripts/build-desktop.mjs [--files | --dir | --pack]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import { makeIcon } from './icon.mjs';

const root = path.resolve(import.meta.dirname, '..'), desk = path.join(root, 'desktop'), out = path.join(desk, 'app'), dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('Önce "npm run build" çalıştır.');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
fs.cpSync(dist, path.join(out, 'www'), { recursive: true, filter: (f) => !f.endsWith('.woff') });
for (const f of ['main.cjs', 'preload.cjs']) fs.copyFileSync(path.join(desk, 'src', f), path.join(out, f));
const opt = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['bufferutil', 'utf-8-validate'], logLevel: 'warning' };
await build({ ...opt, entryPoints: [path.join(desk, 'src/server.mjs')], outfile: path.join(out, 'server.cjs') });
await build({ ...opt, entryPoints: [path.join(root, 'lan/find.mjs')], outfile: path.join(out, 'find.cjs') });
fs.mkdirSync(path.join(desk, 'build'), { recursive: true });
const ico = makeIcon(); fs.writeFileSync(path.join(desk, 'build/icon.png'), ico); fs.writeFileSync(path.join(out, 'icon.png'), makeIcon(128));
console.log('dosyalar hazır:', out);
// önce klasör sürümü (denemek için), sonra ondan kurulum ve taşınabilir exe
const eb = (...a) => { const r = spawnSync('npx', ['--prefix', desk, '--no-install', 'electron-builder', '--projectDir', `"${desk}"`, '--x64', '--publish', 'never', ...a], { stdio: 'inherit', shell: true, cwd: desk, env: { ...process.env, ELECTRON_BUILDER_COMPRESSION_LEVEL: '6' } }); if (r.status) process.exit(r.status); };
const un = path.join(desk, 'out/win-unpacked');
if (!process.argv.includes('--files') && !process.argv.includes('--pack')) { fs.rmSync(path.join(desk, 'out'), { recursive: true, force: true }); eb('--win', 'dir'); }
if (process.argv.includes('--pack') || process.argv.length === 2) eb('--win', 'nsis', 'portable', '--prepackaged', `"${un}"`);
