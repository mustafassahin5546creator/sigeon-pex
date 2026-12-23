// Bütün sesler kodla üretilir (dosya inmez)
export class Sound {
  constructor() { this.ctx = null; this.vol = 0.7; this.lis = { x: 0, y: 0, z: 0, yaw: 0 }; this.last = {}; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.ctx = new A(); this.out = c.createGain(); this.out.gain.value = this.vol;
    const cp = c.createDynamicsCompressor(); cp.threshold.value = -14; this.out.connect(cp); cp.connect(c.destination);
    const n = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // rüzgâr (hıza bağlı) ve mahalle uğultusu
    const loop = (f, q, type) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.out); s.start(); return { b, g }; };
    this.wind = loop(420, 0.6, 'bandpass'); this.hum = loop(150, 0.4, 'lowpass');
  }
  setVol(v) { this.vol = v; if (this.out) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03); }
  amb(speed, h, on) { if (!this.ctx) return; const t = this.ctx.currentTime; this.wind.g.gain.setTargetAtTime(on ? Math.min(0.32, speed * speed * 0.0011) : 0, t, 0.12); this.wind.b.frequency.setTargetAtTime(260 + speed * 45, t, 0.12); this.hum.g.gain.setTargetAtTime(on ? 0.1 * Math.max(0.25, 1 - h / 60) : 0.035, t, 0.4); }

  // konuma göre ses ve pan
  at(p, max = 70) {
    const c = this.ctx; if (!c || c.state !== 'running') return null;
    const g = c.createGain(); let v = 1, pan = 0;
    if (p) { const dx = p[0] - this.lis.x, dy = p[1] - this.lis.y, dz = p[2] - this.lis.z, d = Math.hypot(dx, dy, dz); if (d > max) return null; v = Math.pow(1 - d / max, 2); pan = d > 1 ? (dx * Math.cos(this.lis.yaw) - dz * Math.sin(this.lis.yaw)) / d : 0; }
    g.gain.value = v;
    if (c.createStereoPanner) { const s = c.createStereoPanner(); s.pan.value = Math.max(-1, Math.min(1, pan * 0.8)); g.connect(s).connect(this.out); } else g.connect(this.out);
    return g;
  }
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(o, type, f0, f1, t, dur, peak, a = 0.008) { const c = this.ctx, s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); this.env(g, t, a, peak, dur); s.connect(g).connect(o); s.start(t); s.stop(t + dur + a + 0.05); return s; }
  noise(o, type, f0, f1, q, t, dur, peak, a = 0.004) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); this.env(g, t, a, peak, dur); s.connect(b).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + dur + a + 0.05); }

  // gırtlaktan ses: perde ve ağız açıklığı noktalarla verilir (0..1 zaman, frekans)
  cry(o, t, d, pitch, mouth, v, m = 1) {
    const c = this.ctx, s = c.createOscillator(), b = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.type = 'sawtooth'; b.type = 'bandpass'; b.Q.value = 2.2;
    pitch.forEach(([k, f], i) => s.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](f * m, t + k * d)); mouth.forEach(([k, f], i) => b.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](f * m, t + k * d));
    l.frequency.value = 9; lg.gain.value = 14; l.connect(lg).connect(s.frequency); this.env(g, t, 0.05, v, d); s.connect(b).connect(g).connect(o); s.start(t); l.start(t); s.stop(t + d + 0.15); l.stop(t + d + 0.15);
  }

  play(name, p, x = 1) {
    if (!this.ctx) return; const o = this.at(p, name === 'snipe' ? 200 : name === 'shot' || name === 'horn' ? 110 : 65); if (!o) return;
    const t = this.ctx.currentTime + 0.004, R = Math.random();
    switch (name) {
      case 'flap': this.noise(o, 'bandpass', 620 + R * 200, 240, 0.8, t, 0.09, 0.5 * x, 0.02); break;
      case 'poop': this.tone(o, 'sine', 210 + R * 60, 70, t, 0.15, 0.4); this.noise(o, 'lowpass', 900, 200, 3, t, 0.13, 0.25); break;
      case 'splat': this.noise(o, 'lowpass', 2400, 260, 2, t, 0.2, 0.8); this.tone(o, 'sine', 170, 55, t, 0.13, 0.5); this.noise(o, 'bandpass', 1200, 500, 6, t + 0.05, 0.12, 0.3); break;
      case 'horn': { const f = [392, 440, 349, 311][Math.floor(R * 4)]; const n = R < 0.5 ? 2 : 1; for (let i = 0; i < n; i++) for (const k of [1, 1.26]) { const s = this.tone(o, 'sawtooth', f * k, f * k, t + i * 0.24, n > 1 && !i ? 0.15 : 0.55, 0.2, 0.012); void s; } break; }
      case 'scream': { // formantlı "AAA!"
        const c = this.ctx, f = (x < 0 ? 520 : 300) + R * 190, d = 0.75 + R * 0.35, s = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(); s.type = 'sawtooth'; s.frequency.setValueAtTime(f * 0.8, t); s.frequency.linearRampToValueAtTime(f * 1.35, t + 0.12); s.frequency.linearRampToValueAtTime(f * 0.95, t + d); lfo.frequency.value = 14; lg.gain.value = f * 0.05; lfo.connect(lg).connect(s.frequency); this.env(g, t, 0.03, 0.55, d);
        for (const [q, w, k] of [[880, 6, 1], [1350, 8, 0.7], [2900, 9, 0.35]]) { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.frequency.value = q * (x < 0 ? 1.25 : 1); b.Q.value = w; bg.gain.value = k * 1.6; s.connect(b).connect(bg).connect(g); } g.connect(o); s.start(t); lfo.start(t); s.stop(t + d + 0.1); lfo.stop(t + d + 0.1); break; }
      case 'coo': { let q = t; for (const [a, b, d, v] of [[330, 300, 0.12, 0.2], [310, 420, 0.32, 0.42], [400, 290, 0.4, 0.36]]) { const s = this.tone(o, 'sine', a * (0.95 + R * 0.1), b, q, d, v, 0.04), l = this.ctx.createOscillator(), lg = this.ctx.createGain(); l.frequency.value = 27; lg.gain.value = 26; l.connect(lg).connect(s.frequency); l.start(q); l.stop(q + d + 0.1); q += d + 0.05; } break; }
      case 'shot': this.noise(o, 'lowpass', 5200, 300, 0.7, t, 0.2, 1.1, 0.001); this.tone(o, 'square', 190, 45, t, 0.09, 0.5, 0.001); break;
      case 'click': this.noise(o, 'highpass', 3000, 2400, 1, t, 0.03, 0.3, 0.001); break;
      case 'reload': for (const d of [0, 0.35, 0.8]) this.noise(o, 'bandpass', 2200, 1500, 3, t + d, 0.05, 0.5, 0.001); break;
      case 'hit': this.tone(o, 'square', 900, 1300, t, 0.06, 0.16); break;
      case 'hurt': this.tone(o, 'sawtooth', 700, 320, t, 0.16, 0.3); this.noise(o, 'bandpass', 900, 500, 2, t, 0.1, 0.4); break;
      case 'whoosh': this.noise(o, 'bandpass', 500, 1700, 1.4, t, 0.3, 0.9, 0.1); break;
      case 'slap': this.noise(o, 'bandpass', 1800, 700, 0.8, t, 0.09, 1.3, 0.001); this.tone(o, 'sine', 240, 90, t, 0.1, 0.6, 0.001); break;
      case 'crush': this.noise(o, 'lowpass', 1500, 120, 1, t, 0.35, 1.2, 0.002); this.tone(o, 'sine', 120, 38, t, 0.3, 0.9, 0.002); this.noise(o, 'highpass', 2500, 4200, 1, t + 0.12, 0.35, 0.12); break;
      case 'paper': this.noise(o, 'highpass', 2200, 3800, 1.2, t, 0.5, 0.17, 0.1); break;
      case 'engine': this.tone(o, 'sawtooth', 70, 190, t, x, 0.35, 0.1); this.noise(o, 'bandpass', 600, 1600, 1, t, x, 0.25, 0.2); break;
      case 'grab': this.tone(o, 'triangle', 300, 720, t, 0.14, 0.4); break;
      case 'mash': this.tone(o, 'triangle', 380 + x * 420, 520 + x * 420, t, 0.05, 0.28); break;
      case 'free': [0, 1, 2].forEach((i) => this.tone(o, 'triangle', 440 * [1, 1.25, 1.5][i], 460 * [1, 1.25, 1.5][i], t + i * 0.07, 0.12, 0.35)); break;
      case 'xp': { const b = 520 * (1 + x * 0.012); this.tone(o, 'triangle', b, b, t, 0.09, 0.32); this.tone(o, 'triangle', b * 1.5, b * 1.5, t + 0.08, 0.16, 0.32); break; }
      case 'level': [1, 1.25, 1.5, 2].forEach((m, i) => this.tone(o, 'triangle', 523 * m, 523 * m, t + i * 0.09, 0.2, 0.36)); break;
      case 'lose': [392, 370, 349, 262].forEach((f, i) => this.tone(o, 'triangle', f, f * (i === 3 ? 0.9 : 0.99), t + i * 0.26, i === 3 ? 0.7 : 0.22, 0.38, 0.02)); break;
      case 'ui': this.tone(o, 'triangle', 620, 760, t, 0.045, 0.16); break;
      case 'land': this.noise(o, 'lowpass', 500, 150, 1, t, 0.07, 0.8); break;
      // ---- kedi ----
      case 'meow': this.cry(o, t, 0.62 + R * 0.2, [[0, 480], [0.18, 760], [0.55, 640], [1, 390]], [[0, 700], [0.3, 1900], [1, 800]], 0.5, 1 + R * 0.15); break;
      case 'yowl': this.cry(o, t, 0.5, [[0, 620], [0.12, 1150], [0.5, 980], [1, 560]], [[0, 1300], [0.4, 2300], [1, 1200]], 0.6, 1 + R * 0.2); this.noise(o, 'bandpass', 3200, 2400, 1.5, t, 0.3, 0.2, 0.02); break;
      case 'hiss': this.noise(o, 'highpass', 3600, 2600, 0.8, t, 0.85, 0.75, 0.05); this.cry(o, t + 0.25, 1.1, [[0, 260], [0.4, 420], [1, 230]], [[0, 600], [0.5, 1200], [1, 500]], 0.4, 1); break;
      case 'claw': this.noise(o, 'bandpass', 1500, 4200, 1.6, t, 0.13, 0.55, 0.02); break;
      case 'rip': for (const d of [0, 0.035, 0.07]) this.noise(o, 'bandpass', 5200, 1900, 2.2, t + d, 0.09, 0.7, 0.002); break;
      case 'snipe': this.noise(o, 'lowpass', 7000, 160, 0.7, t, 0.55, 1.5, 0.001); this.tone(o, 'square', 130, 32, t, 0.2, 0.8, 0.001); this.noise(o, 'lowpass', 900, 120, 0.8, t + 0.12, 0.9, 0.35, 0.05); for (const d of [0.45, 0.72]) this.noise(o, 'bandpass', 2400, 1600, 3, t + d, 0.05, 0.35, 0.001); break;
      case 'cry': for (let i = 0; i < 4; i++) this.cry(o, t + i * 0.62, 0.5, [[0, 420 + i * 12], [0.2, 640], [1, 400]], [[0, 900], [0.3, 1300], [1, 800]], 0.42, 1 + R * 0.1); break;
      case 'soul': [523, 659, 784, 1047, 1319].forEach((f, i) => { this.tone(o, 'sine', f, f * 1.01, t + 0.5 + i * 0.16, 1.1, 0.2, 0.12); this.tone(o, 'triangle', f * 2, f * 2, t + 0.5 + i * 0.16, 0.7, 0.05, 0.1); }); break;
      case 'jet': this.noise(o, 'bandpass', 520 + R * 120, 300, 0.7, t, 0.15, 0.42, 0.03); this.noise(o, 'highpass', 2600, 1800, 0.7, t, 0.12, 0.07, 0.03); break;
      case 'heat': this.tone(o, 'sine', 180, 720, t, 0.3, 0.3, 0.02); this.tone(o, 'triangle', 720, 760, t + 0.26, 0.2, 0.14); break;
      case 'hide': this.tone(o, 'sine', 620, 190, t, 0.38, 0.26, 0.03); this.noise(o, 'bandpass', 1800, 500, 1, t, 0.35, 0.14, 0.06); break;
      case 'ready': this.tone(o, 'triangle', 660, 660, t, 0.07, 0.2); this.tone(o, 'triangle', 880, 880, t + 0.09, 0.12, 0.2); break;
      case 'alarm': [0, 0.16].forEach((d) => this.tone(o, 'square', 740, 620, t + d, 0.11, 0.2)); break;
      default:
    }
  }
}
