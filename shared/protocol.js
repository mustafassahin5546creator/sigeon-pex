// İkili paketler: durum 19 bayt, oyuncu başına anlık görüntü 16 bayt. Küçük paket = düşük gecikme.
import { clamp } from './util.js';

const TAU = Math.PI * 2;
const pos = (v) => clamp(Math.round(v * 128), -32768, 32767);
const vel = (v) => clamp(Math.round(v * 4), -127, 127);
const yaw = (v) => Math.round((((v % TAU) + TAU) % TAU) / TAU * 65535) & 65535;
const pit = (v) => clamp(Math.round(v * 80), -127, 127);

export const STATE_LEN = 19;
export function packState(dv, s) {
  dv.setUint8(0, 1); dv.setUint8(1, s.ep); dv.setUint32(2, Math.max(0, Math.round(s.t * 1000)));
  dv.setInt16(6, pos(s.pos[0])); dv.setInt16(8, pos(s.pos[1])); dv.setInt16(10, pos(s.pos[2]));
  dv.setInt8(12, vel(s.vel[0])); dv.setInt8(13, vel(s.vel[1])); dv.setInt8(14, vel(s.vel[2]));
  dv.setUint16(15, yaw(s.yaw)); dv.setInt8(17, pit(s.pitch)); dv.setUint8(18, s.flags);
}
export function unpackState(dv) {
  return {
    ep: dv.getUint8(1), t: dv.getUint32(2) / 1000,
    pos: [dv.getInt16(6) / 128, dv.getInt16(8) / 128, dv.getInt16(10) / 128],
    vel: [dv.getInt8(12) / 4, dv.getInt8(13) / 4, dv.getInt8(14) / 4],
    yaw: dv.getUint16(15) / 65535 * TAU, pitch: dv.getInt8(17) / 80, flags: dv.getUint8(18),
  };
}

// başlık: tür(1) sunucu zamanı(4) yankı(4) bekleme(2) adet(1)
export const SNAP_HEAD = 12, SNAP_ITEM = 16;
export function packSnap(dv, now, list) {
  dv.setUint8(0, 2); dv.setUint32(1, Math.round(now * 1000)); dv.setUint8(11, list.length);
  let o = SNAP_HEAD;
  for (const p of list) {
    dv.setUint8(o, p.i); dv.setUint8(o + 1, clamp(Math.round((now - p.ts) * 1000), 0, 255));
    dv.setInt16(o + 2, pos(p.pos[0])); dv.setInt16(o + 4, pos(p.pos[1])); dv.setInt16(o + 6, pos(p.pos[2]));
    dv.setInt8(o + 8, vel(p.vel[0])); dv.setInt8(o + 9, vel(p.vel[1])); dv.setInt8(o + 10, vel(p.vel[2]));
    dv.setUint16(o + 11, yaw(p.yaw)); dv.setInt8(o + 13, pit(p.pitch)); dv.setUint8(o + 14, p.flags); dv.setUint8(o + 15, p.st);
    o += SNAP_ITEM;
  }
  return o;
}
export function patchEcho(dv, echo, hold) { dv.setUint32(5, echo >>> 0); dv.setUint16(9, clamp(Math.round(hold), 0, 65535)); }
export function unpackSnap(dv) {
  const n = dv.getUint8(11), r = { t: dv.getUint32(1) / 1000, echo: dv.getUint32(5), hold: dv.getUint16(9), list: [] };
  for (let k = 0, o = SNAP_HEAD; k < n; k++, o += SNAP_ITEM) {
    r.list.push({
      i: dv.getUint8(o), t: r.t - dv.getUint8(o + 1) / 1000,
      x: dv.getInt16(o + 2) / 128, y: dv.getInt16(o + 4) / 128, z: dv.getInt16(o + 6) / 128,
      vx: dv.getInt8(o + 8) / 4, vy: dv.getInt8(o + 9) / 4, vz: dv.getInt8(o + 10) / 4,
      yaw: dv.getUint16(o + 11) / 65535 * TAU, pitch: dv.getInt8(o + 13) / 80, flags: dv.getUint8(o + 14), st: dv.getUint8(o + 15),
    });
  }
  return r;
}
