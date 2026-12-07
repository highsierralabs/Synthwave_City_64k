// The facade specification of every box, computed once on the CPU (plans/T06-buildings.md M1): the
// original's vertex shader (src/layers/buildings/shaders/vertex.ts:18-183 at 9e8f90c) decided it per
// vertex, in both passes, with 8 three-way hashes; here the same hashes run once per box and face, and
// the results go into the instance records the vertex stage reads with rec(n). Pure: imports only the
// contracts and the random module, so Vitest runs it.
//
// Record of a box, in texels (4 floats each); a square box has four side faces, a round one one (its
// unrolled wall, face 0):
//   0  centre x, base y, centre z, flags + 16 * window colour pair (0..3)
//   1  size x, y, z, style
//   2  xq (box seed * 16384, floored), bq (building seed * 16384, floored), roof height of the
//      building (spires excluded, at least 1), variant (hd.z)
//   3  window cell height, glazed share u, glazed share v, shop band height (0 none)
//   4  lit share, zone height in cells, accent share, band spacing (0 none)
//   5  trim half-width, trim gain, palette A, palette B
//   6 + 3f  side face f: window cell width, zone width in cells, fin spacing (0 none), shop bay width
//   7 + 3f  sign panel u0, v0, width (0 none), height (metres on the face)
//   8 + 3f  panel kind (+16 when the whole facade is the panel) + 32 idxA + 256 idxB, LED pitch u, v,
//           shop sign height
import {
  B_BUILDING, B_COLA, B_COLB, B_FLAGS, B_N, B_SEED, B_STYLE, B_SX, B_SY, B_SZ, B_X, B_Y, B_Z, BF_LANDMARK,
  BF_ROUND, BF_STREET, CELL, CELLS, ST_CROWN, ST_GLASS, ST_KIOSK, ST_MEGA, ST_PODIUM, ST_SHAFT, ST_SLAB, ST_SPIRE,
  ST_STRIP,
} from '../contracts';
import { FEAT_BLD_LED_EXTRA, FEAT_BLD_RING_SIGNS } from '../features';
import { hash32, hashUnit } from '../rand';

/** Texels per record of a square box and of a round one. */
export const TPR_SQUARE = 18;
export const TPR_ROUND = 9;
/** Floats per record of a light: x, y, z, size; palette, floor(seed * 4096), 0, 0. */
export const TPR_LIGHT = 2;

/** The records and their cells (cz * CELLS + cx), filled by buildRecords. */
export let squareRecs = new Float32Array(0);
export let squareCells = new Uint16Array(0);
export let roundRecs = new Float32Array(0);
export let roundCells = new Uint16Array(0);
export let lightRecs = new Float32Array(0);
export let lightCells = new Uint16Array(0);

// The GPU's float bits: the original's hashes read floatBitsToUint of exact integers.
const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
function bits(v: number): number {
  f32[0] = v || 0; // -0 hashes as 0
  return u32[0]!;
}
const unit = (h: number): number => (h >>> 8) / 16777216;
/** common.glsl's hash33, bit for bit. */
export const H3 = new Float64Array(3);
export function hash33(x: number, y: number, z: number): Float64Array {
  const h = hash32(bits(x) ^ hash32(bits(y) ^ hash32(bits(z))));
  const h2 = hash32(h);
  H3[0] = unit(h);
  H3[1] = unit(h2);
  H3[2] = unit(hash32(h2));
  return H3;
}
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const fract = (x: number): number => x - Math.floor(x);
const round1 = (x: number): number => Math.max(1, Math.floor(x + 0.5));

/** Builds every record from the plan's boxes and sites (read after the plan is built). */
export function buildRecords(seed: number, boxes: Float32Array, boxCount: number, boxCell: Uint16Array, buildingCount: number, sites: Float32Array, siteCount: number): void {
  // Roof height per building: facade gradients run over the whole stack, not over one box.
  const roof = new Float32Array(buildingCount);
  let rounds = 0;
  for (let i = 0; i < boxCount; i++) {
    const o = i * B_N;
    if (boxes[o + B_FLAGS]! & BF_ROUND) rounds++;
    if (boxes[o + B_STYLE] != ST_SPIRE) roof[boxes[o + B_BUILDING]!] = Math.max(roof[boxes[o + B_BUILDING]!]!, boxes[o + B_Y]! + boxes[o + B_SY]!);
  }
  squareRecs = new Float32Array((boxCount - rounds) * TPR_SQUARE * 4);
  squareCells = new Uint16Array(boxCount - rounds);
  roundRecs = new Float32Array(rounds * TPR_ROUND * 4);
  roundCells = new Uint16Array(rounds);
  let si = 0, ri = 0;
  for (let i = 0; i < boxCount; i++) {
    const o = i * B_N;
    const x = boxes[o + B_X]!, y = boxes[o + B_Y]!, z = boxes[o + B_Z]!;
    const sx = boxes[o + B_SX]!, sy = boxes[o + B_SY]!, sz = boxes[o + B_SZ]!;
    const style = boxes[o + B_STYLE]!, flags = boxes[o + B_FLAGS]!;
    const round = flags & BF_ROUND;
    const mega = style == ST_MEGA, kiosk = style == ST_KIOSK;
    const r = round ? roundRecs : squareRecs;
    let k = round ? ri * TPR_ROUND * 4 : si * TPR_SQUARE * 4;
    if (round) roundCells[ri++] = boxCell[i]!;
    else squareCells[si++] = boxCell[i]!;
    const roofH = Math.max(roof[boxes[o + B_BUILDING]!]!, 1);
    const xq = Math.floor(boxes[o + B_SEED]! * 16384);
    const bq = Math.floor(Math.fround(hashUnit(seed, boxes[o + B_BUILDING]!, 0x5b)) * 16384);
    // b*: shared by every box of the building; x: per box; f, g, h: per face.
    const hb0 = hash33(bq, 11, 1)[0]!, hb1 = H3[1]!, hb2 = H3[2]!;
    const hc0 = hash33(bq, 23, 2)[0]!, hc1 = H3[1]!, hc2 = H3[2]!;
    const hd0 = hash33(bq, 31, 3)[0]!, hd1 = H3[1]!, hd2 = H3[2]!;
    const he0 = hash33(bq, 43, 4)[0]!, he1 = H3[1]!, he2 = H3[2]!;
    const hx0 = hash33(xq, 37, 5)[0]!, hx1 = H3[1]!, hx2 = H3[2]!;

    // ---- window grid: nominal cell, glazed share, lit share (vertex.ts:56-88)
    let cu = 3, cv = 3.6, du = 0.6, dv = 0.55, lit = 0.45;
    if (style == ST_SHAFT) cu = mix(2.4, 3.6, hb0), cv = mix(3.3, 4, hb1), du = mix(0.42, 0.74, hb2), dv = mix(0.42, 0.66, hc0), lit = mix(0.3, 0.62, hc1);
    else if (style == ST_GLASS) cu = mix(1.5, 2.8, hb0), cv = mix(3.5, 4.2, hb1), du = mix(0.86, 0.94, hb2), dv = mix(0.86, 0.94, hc0), lit = mix(0.3, 0.6, hc1);
    else if (style == ST_SLAB) cu = mix(4.5, 11, hb0), cv = mix(3.2, 3.9, hb1), du = 1, dv = mix(0.36, 0.6, hb2), lit = mix(0.38, 0.72, hc1);
    else if (style == ST_STRIP) cu = mix(2, 3.6, hb0), cv = mix(7, 16, hb1), du = mix(0.3, 0.6, hb2), dv = 1, lit = mix(0.42, 0.78, hc1);
    else if (style == ST_PODIUM) cu = mix(3.6, 6.5, hb0), cv = mix(4, 5.2, hb1), du = mix(0.7, 0.9, hb2), dv = mix(0.55, 0.8, hc0), lit = mix(0.5, 0.85, hc1);
    else if (mega) cu = mix(2.8, 3.6, hb0), cv = mix(3.8, 4.4, hb1), du = mix(0.55, 0.8, hb2), dv = mix(0.5, 0.7, hc0), lit = mix(0.34, 0.52, hc1);
    else if (kiosk) cu = 2.6, cv = sy, du = 0.86, dv = 0.8, lit = 1;
    // A whole number of cells up the face.
    const cellV = sy / round1(sy / cv);
    const floorH = cellV / round1(cellV / 3.8);
    const bandS = he0 > 0.45 || mega ? round1(mix(4, 15, fract(he0 * 7)) * floorH / cellV) * cellV : 0;
    let tw = mix(0.14, 0.3, hd0) * (1 + roofH / 300), gain = mix(1.3, 2, hd1);
    if (mega || flags & BF_LANDMARK) tw = 0.8, gain = 2.2;
    if (kiosk) tw = 0.1;
    // Window colour pair: warm + A, cool + B, A + B, A-warm + cool (vertex.ts:117-120).
    const pair = hc2 < 0.3 ? 0 : hc2 < 0.5 ? 1 : hc2 < 0.78 ? 2 : 3;
    // ---- shop front along the street (vertex.ts:124-133)
    let shopH = 0;
    if (flags & BF_STREET && style != ST_SPIRE && style != ST_CROWN) {
      shopH = Math.min(kiosk ? sy : mega ? cellV * 3 : style == ST_STRIP ? 6.5 : cellV * round1(6.6 / cellV), sy);
    }
    r.set([
      x, y, z, flags + 16 * pair,
      sx, sy, sz, style,
      xq, bq, roofH, hd2,
      cellV, du, dv, shopH,
      lit, Math.max(1, Math.floor(mix(14, 64, hx1) / cellV + 0.5)), mix(0.08, 0.35, hx2), bandS,
      tw, gain, boxes[o + B_COLA]!, boxes[o + B_COLB]!,
    ], k);
    k += 24;

    for (let f = 0; f < (round ? 1 : 4); f++) {
      const W = round ? Math.PI * sx : f < 2 ? sz : sx;
      const fq = xq * 8 + f;
      const hf0 = hash33(fq, 41, 6)[0]!, hf1 = H3[1]!, hf2 = H3[2]!;
      const hg0 = hash33(fq, 53, 7)[0]!, hg1 = H3[1]!, hg2 = H3[2]!;
      const hh0 = hash33(fq, 61, 8)[0]!, hh1 = H3[1]!, hh2 = H3[2]!;
      const cellU = W / round1(W / cu);
      // ---- sign panel (vertex.ts:136-178)
      let idxA = Math.floor(hh1 * 7), idxB = (idxA + 1 + Math.floor(hh2 * 5)) % 7;
      let pu = 0, pv = 0, pw = 0, ph = 0, kind = 0, pitchU = 0, pitchV = 0;
      const plain = style < 4.5 || mega;
      const availH = sy - shopH;
      if (plain && he2 < 0.075 && style > 0.5 && !mega && style != ST_SLAB && availH > 24 && W > 9) {
        // An effect tower: the whole facade plays one pattern, its windows the pixels.
        kind = (he2 < 0.03 ? 1 : he2 < 0.047 ? 5 : he2 < 0.062 ? 0 : 3) + 16;
        pv = shopH, pw = W, ph = availH, pitchU = cellU, pitchV = floorH;
        idxA = boxes[o + B_COLA]!, idxB = boxes[o + B_COLB]!;
      } else if (plain && !round && W >= 14 && availH >= 9 && hf1 < (mega ? 0.9 : style == ST_PODIUM ? 0.5 : 0.3)) {
        const cols = Math.floor(W / cellU + 0.5);
        const margin = Math.max(1, Math.floor(cols * mix(0.08, 0.24, hg0)));
        const rowsFree = Math.floor(availH / cellV + 0.01);
        const want = mega ? mix(40, 130, hg1) : mix(12, 60, hg1 * hg1);
        const rows = Math.min(Math.max(Math.floor(want / cellV + 0.5), 1), Math.max(1, rowsFree - 1));
        const free = rowsFree - rows;
        if (cols - 2 * margin >= 2 && free >= 0) {
          pw = (cols - 2 * margin) * cellU, ph = rows * cellV;
          const led = mix(0.6, 1.2, hh0) * (mega ? 2 : 1);
          pu = margin * cellU, pv = shopH + Math.min(Math.floor(hg2 * (free + 1)), free) * cellV;
          kind = Math.floor(hf2 * 8), pitchU = pw / Math.max(6, Math.floor(pw / led + 0.5)), pitchV = ph / Math.max(6, Math.floor(ph / led + 0.5));
        }
      } else if (FEAT_BLD_RING_SIGNS && plain && round && availH >= 30 && hf1 < 0.45) {
        // A round tower wears its sign as a ring of light.
        const rows = hg1 < 0.5 ? 1 : 2;
        ph = rows * cellV;
        pv = shopH + Math.floor(mix(0.3, 0.85, hg2) * (Math.floor(availH / cellV + 0.01) - rows)) * cellV;
        pw = W;
        pitchV = ph / (rows > 1.5 ? 18 : 9);
        pitchU = W / Math.max(6, Math.floor(W / pitchV + 0.5));
        kind = hf2 < 0.4 ? 7 : hf2 < 0.6 ? 0 : hf2 < 0.8 ? 3 : 4;
      }
      // Without the three extra LED kinds, wipes fall back to chevrons, checker to rings, the sun to
      // glyphs.
      if (!FEAT_BLD_LED_EXTRA) kind = (kind & 16) + [0, 1, 2, 0, 2, 5, 7, 7][kind & 15]!;
      r.set([
        cellU, Math.max(1, Math.floor(mix(9, 30, hx0) / cellU + 0.5)),
        he1 < (round ? 0.7 : 0.36) && !kiosk ? round1(mix(6, 22, fract(he1 * 9)) / cellU) * cellU : 0,
        shopH ? W / round1(W / mix(5, 9, hf0)) : 1,
        pu, pv, pw, ph,
        kind + 32 * idxA + 256 * idxB, pitchU, pitchV, mix(1.3, 2, hg0),
      ], k);
      k += 12;
    }
  }

  // The aviation lights: one per roofLight site, in plan order.
  const lights: number[] = [];
  const cells: number[] = [];
  for (let i = 0; i < siteCount; i++) {
    const o = i * 12;
    if (sites[o] != 5) continue; // K_ROOF_LIGHT
    lights.push(sites[o + 1]!, sites[o + 2]!, sites[o + 3]!, sites[o + 4]!, sites[o + 8]!, Math.floor(sites[o + 9]! * 4096), 0, 0);
    cells.push((sites[o + 3]! / CELL | 0) % CELLS * CELLS + (sites[o + 1]! / CELL | 0) % CELLS);
  }
  lightRecs = new Float32Array(lights);
  lightCells = new Uint16Array(cells);
}
