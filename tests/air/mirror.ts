// A TypeScript mirror of air.glsl's slot rule and craft motion, for the tests only (never imported by
// src). Owner: T08.
import { KS, kSpan } from '../../src/air/pack';

const TILE = 6400;
const fract = (v: number): number => v - Math.floor(v);

/** [kLo, kHi] the update writes for lane l and the along span [a, b]. */
export function kRange(recs: Float32Array, l: number, a: number, b: number): [number, number] {
  void recs;
  kSpan(l, a, b);
  return [KS[0]!, KS[1]!];
}

/** The slot k at which air.glsl draws craft i of lane l (the one k with |x - k s| < 0.9 s), and
 *  the craft's along offset x from the camera, wrapped to [-TILE/2, TILE/2). */
export function slotOf(recs: Float32Array, l: number, i: number, camAlong: number, loop: number): [number, number] {
  const o = l * 16;
  const dir = recs[o + 3]!, laps = recs[o + 4]!, phase = recs[o + 5]!, n = recs[o + 6]!, first = recs[o + 7]!;
  const s = TILE / n;
  const u = fract(dir * laps * loop + phase);
  const base = Math.floor(fract(camAlong / TILE - u) * n);
  const along = fract(dir * laps * loop + recs[(first + i) * 16 + 5]!) * TILE;
  let x = along - camAlong;
  x -= TILE * Math.floor(x / TILE + 0.5);
  let k = ((i - base) % n + n) % n;
  if (Math.abs(x - (k - n) * s) < Math.abs(x - k * s)) k -= n;
  if (Math.abs(x - k * s) >= 0.9 * s) throw new Error(`slot ${k} is ${(x / s - k).toFixed(3)} spacings from its craft`);
  return [k, x];
}

/** Craft position along, across and up at loop phase `loop` (pack.ts craftState of the original). */
export function craftAt(recs: Float32Array, rec: number, loop: number): number[] {
  const o = rec * 16;
  const along = fract(recs[o + 3]! * recs[o + 4]! * loop + recs[o + 5]!) * TILE;
  const seed = recs[o + 12]!;
  const lateral = recs[o + 6]! * Math.sin(2 * Math.PI * (recs[o + 7]! * loop + seed));
  const vertical = recs[o + 8]! * Math.sin(2 * Math.PI * (recs[o + 9]! * loop + seed * 7));
  return [along, recs[o]! + lateral, recs[o + 1]! + vertical];
}
