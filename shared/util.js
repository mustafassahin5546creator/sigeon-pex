// Ortak küçük yardımcılar (istemci + sunucu)
export const VERSION = 1;
export const XP = { car: 5, ped: 10, pig: 20, kid: 30, kill: 10 };
export const MAX_PLAYERS = 20;

// oyuncu durumları
export const FREE = 0, ROAD = 1, CAUGHT = 2, THROWN = 3, DEAD = 4;
// durum bayrakları
export const F_FLY = 1, F_GUN = 2, F_AIM = 4, F_GROUND = 8, F_FAST = 16, F_WALK = 32, F_BRAKE = 64;

export const POOP_G = 14;
export const POOP_CD = 0.55;
export const SHOT_CD = 0.24;
export const SLIP_G = 5;
export const MASH_TIME = 5.5;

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
