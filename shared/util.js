// Ortak küçük yardımcılar (istemci + sunucu)
export const VERSION = 2;
export const XP = { car: 5, ped: 10, pig: 20, kid: 30, kill: 10, cat: 100, claw: 15, scr: 5, snipe: 5, hip: 10, aim: 5 };
export const MAX_PLAYERS = 20;

// oyuncu durumları
export const FREE = 0, ROAD = 1, CAUGHT = 2, THROWN = 3, DEAD = 4;
// durum bayrakları
export const F_FLY = 1, F_GUN = 2, F_AIM = 4, F_GROUND = 8, F_FAST = 16, F_WALK = 32, F_BRAKE = 64;
// kedide aynı bayt: 1 jetpack, 8 eğilme, 64 sniper, 128 duvara tırmanma (F_GUN, F_AIM, F_FAST, F_WALK ortak)
export const K_JET = 1, K_DUCK = 8, K_SNIPE = 64, K_CLIMB = 128;

export const POOP_G = 14;
export const POOP_CD = 0.55;
export const SHOT_CD = 0.24;
export const SLIP_G = 5;
export const MASH_TIME = 5.5;
// kedi süreleri (saniye)
export const CLAW_CD = 0.55, SNIPE_CD = 1.25;
export const HEAT_ON = 5, HEAT_OFF = 10;   // ısı görüşü: F ile 5 sn açılır, 10 sn'de dolar
export const HIDE_ON = 10, HIDE_OFF = 5;   // görünmezlik: 10 sn sürer, bitince 5 sn sonra yine açılır
export const ARCH_T = 10, JET_T = 20;      // kabarma süresi, jetpack deposu

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const r2 = (v) => Math.round(v * 100) / 100;
export const r3 = (v) => Math.round(v * 1000) / 1000;
export const mod = (a, n) => ((a % n) + n) % n;

export function rng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + f() * (hi - lo);
  f.int = (lo, hi) => Math.floor(lo + f() * (hi - lo + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}

export const cleanName = (s) => String(s || '').replace(/[<>\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Güvercin';
