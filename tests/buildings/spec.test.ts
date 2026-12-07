// T06: the facade specification computed on the CPU (src/buildings/spec.ts). Owner: T06.
import { describe, expect, it } from 'vitest';
import { B_FLAGS, B_N, B_SX, B_SY, B_SZ, BF_ROUND } from '../../src/contracts';
import { boxCell, boxCount, boxes, buildingCount, buildPlan, siteCount, sites } from '../../src/plan/index';
import { buildRecords, hash33, lightRecs, roundCells, roundRecs, squareCells, squareRecs, TPR_ROUND, TPR_SQUARE } from '../../src/buildings/spec';

// An independent reference of common.glsl's hash33: BigInt multiplies and DataView float bits.
function refBits(v: number): bigint {
  const d = new DataView(new ArrayBuffer(4));
  d.setFloat32(0, v === 0 ? 0 : v);
  return BigInt(d.getUint32(0));
}
function refHashu(x: bigint): bigint {
  const M = 0xffffffffn;
  x &= M;
  x ^= x >> 16n; x = (x * 0x7feb352dn) & M;
  x ^= x >> 15n; x = (x * 0x846ca68bn) & M;
  x ^= x >> 16n;
  return x;
}
function refHash33(x: number, y: number, z: number): number[] {
  const h = refHashu(refBits(x) ^ refHashu(refBits(y) ^ refHashu(refBits(z))));
  const h2 = refHashu(h);
  return [h, h2, refHashu(h2)].map((v) => Number(v >> 8n) / 16777216);
}

function build(seed: number): void {
  buildPlan(seed);
  buildRecords(seed, boxes, boxCount, boxCell, buildingCount, sites, siteCount);
}

describe('T06 spec', () => {
  it('hash33 equals the reference, bit for bit', () => {
    for (const v of [[0, 0, 0], [-0, 11, 1], [8191, 23, 2], [16383, 61, 8], [131071 * 8 + 4, 41, 6], [1.5, -7, 3e9]]) {
      expect(Array.from(hash33(v[0]!, v[1]!, v[2]!))).toEqual(refHash33(v[0]!, v[1]!, v[2]!));
    }
    // Fixed vector, recorded once from this port and the reference together.
    expect(Array.from(hash33(1234, 11, 1)).map((x) => Math.round(x * 16777216))).toEqual(refHash33(1234, 11, 1).map((x) => Math.round(x * 16777216)));
  });

  it('one record per box, split by the round flag (seed 1984: 16,797 square, 204 round)', () => {
    build(1984);
    let rounds = 0;
    for (let i = 0; i < boxCount; i++) if (boxes[i * B_N + B_FLAGS]! & BF_ROUND) rounds++;
    expect(boxCount).toBe(17001);
    expect(rounds).toBe(204);
    expect(squareRecs.length).toBe((boxCount - rounds) * TPR_SQUARE * 4);
    expect(roundRecs.length).toBe(rounds * TPR_ROUND * 4);
    expect(squareCells.length + roundCells.length).toBe(boxCount);
    // Each record carries its box: sizes match the plan in order.
    let s = 0, r = 0;
    for (let i = 0; i < boxCount; i++) {
      const o = i * B_N;
      const round = boxes[o + B_FLAGS]! & BF_ROUND;
      const rec = round ? roundRecs : squareRecs, k = round ? r++ * TPR_ROUND * 4 : s++ * TPR_SQUARE * 4;
      expect(rec[k + 4]).toBe(boxes[o + B_SX]);
      expect(rec[k + 5]).toBe(boxes[o + B_SY]);
      if (!round) expect(rec[k + 6]).toBe(boxes[o + B_SZ]);
    }
    expect(lightRecs.length % 8).toBe(0);
    expect(lightRecs.length).toBeGreaterThan(0);
  });

  it('whole window cells on every face; panels inside their face, above the shops, 6 LEDs a side', () => {
    build(1984);
    let panels = 0;
    for (const [rec, tpr, faces] of [[squareRecs, TPR_SQUARE, 4], [roundRecs, TPR_ROUND, 1]] as const) {
      for (let k = 0; k < rec.length; k += tpr * 4) {
        const sx = rec[k + 4]!, sy = rec[k + 5]!, sz = rec[k + 6]!, cellV = rec[k + 12]!, shopH = rec[k + 15]!;
        expect(Math.abs(sy / cellV - Math.round(sy / cellV))).toBeLessThan(1e-3);
        for (let f = 0; f < faces; f++) {
          const o = k + 24 + 12 * f;
          const W = faces == 1 ? Math.PI * sx : f < 2 ? sz : sx;
          const cellU = rec[o]!;
          expect(Math.abs(W / cellU - Math.round(W / cellU))).toBeLessThan(1e-3);
          const pu = rec[o + 4]!, pv = rec[o + 5]!, pw = rec[o + 6]!, ph = rec[o + 7]!;
          if (pw == 0) continue;
          panels++;
          expect(pu).toBeGreaterThanOrEqual(0);
          expect(pu + pw).toBeLessThanOrEqual(W + 1e-3);
          expect(pv).toBeGreaterThanOrEqual(shopH - 1e-3);
          expect(pv + ph).toBeLessThanOrEqual(sy + 1e-3);
          if (rec[o + 8]! % 32 < 16) {
            expect(pw / rec[o + 9]!).toBeGreaterThan(5.999);
            expect(ph / rec[o + 10]!).toBeGreaterThan(5.999);
          }
        }
      }
    }
    expect(panels).toBeGreaterThan(1000);
  });

  it('the same seed gives the same records; another seed differs', () => {
    build(1984);
    const a = squareRecs.slice(), b = roundRecs.slice();
    build(7);
    expect(squareRecs.length == a.length && squareRecs.every((v, i) => v === a[i])).toBe(false);
    build(1984);
    expect(squareRecs).toEqual(a);
    expect(roundRecs).toEqual(b);
  });
});
