// The sky's constants and its one structural change to the ridges (plans/T04-sky.md section 2),
// checked without a GPU. Owner: T04.
//
// 1. src/sky/sky.glsl's three ridges() calls carry the original's range table (params.ts lines
//    100-102 at 9e8f90c, copied below as the reference) and keep the invariants that make the
//    ridge close on itself and the 6-bit row-jitter fields fit in one hash.
// 2. The shared-massif ridge heights equal the original's sky_peak for both columns of every cell,
//    computed in float32 the way the shader computes them (hashes bit for bit, as common.glsl).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const glsl = readFileSync(new URL('../../src/sky/sky.glsl', import.meta.url), 'utf8');

// The original's ranges: cols, massif, seed, amp, sink, awayScale, notch, rho, rows, jitter, color,
// ridgeGain, gridGain, aerial.
const ORIGINAL = [
  [150, 6, 11, 0.18, 0.12, 0.5, 0.76, 0.5, 5, 0.42, 2, 1.5, 0.7, 1],
  [180, 6, 23, 0.11, 0.2, 0.6, 0.68, 0.55, 4, 0.42, 0, 1.9, 0.8, 0.5],
  [210, 7, 37, 0.055, 0.3, 0.75, 0.45, 0.65, 3, 0.35, 1, 1.7, 0.8, 0],
];

/** The arguments of every `ridges(...)` call in the shader, as numbers. */
function calls() {
  return [...glsl.matchAll(/^\s*ridges\(([^)]*)\);/gm)].map((m) => m[1].split(',').map(Number));
}

// float32 arithmetic, as the GPU does it.
const f = Math.fround;
const view = new DataView(new ArrayBuffer(4));
function bits(v) {
  view.setFloat32(0, v === 0 ? 0 : v);
  return view.getUint32(0);
}
function hashu(x) {
  x >>>= 0;
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}
const unit = (h) => f((h >>> 8) * (1 / 16777216));
const hash21 = (x, y) => unit(hashu(bits(x) ^ hashu(bits(y))));
// HLSL lerp, which ANGLE emits for mix: x + a (y - x).
const mix = (x, y, a) => f(x + f(a * f(y - x)));
const smooth = (g) => f(f(g * g) * f(3 - f(2 * g)));

/** The original's sky_peak (shaders.ts:189-198), in float32. */
function originalPeak(k, cols, massif, seed) {
  const j = Math.floor(f(f(k + 0.5) / massif));
  const g = f(f(k - f(j * massif)) / massif);
  const groups = f(cols / massif);
  let j1 = f(j + 1);
  j1 = f(j1 - f(groups * Math.floor(f(f(j1 + 0.5) / groups))));
  const m = mix(hash21(j, seed), hash21(j1, seed), smooth(g));
  const r = hash21(k, f(seed + 0.5));
  return f(f(0.12 + f(f(0.88 * m) * m)) * f(0.5 + f(0.5 * r)));
}

/** sky.glsl's version: both columns of cell i from one pair of massif hashes. `limit` is the
 *  same-massif test (0.99 in the shader); the test passes a wrong one once to show it can fail. */
function sharedPeaks(i, cols, massif, seed, limit = 0.99) {
  const ka = f(i - f(cols * Math.floor(f(f(i + 0.5) / cols))));
  let kb = f(ka + 1);
  kb = f(kb - f(cols * Math.floor(f(f(kb + 0.5) / cols))));
  const j = Math.floor(f(f(ka + 0.5) / massif));
  const groups = f(cols / massif);
  let j1 = f(j + 1);
  j1 = f(j1 - f(groups * Math.floor(f(f(j1 + 0.5) / groups))));
  const m0 = hash21(j, seed), m1 = hash21(j1, seed);
  const peak = (m, k) => f(f(0.12 + f(f(0.88 * m) * m)) * f(0.5 + f(0.5 * hash21(k, f(seed + 0.5)))));
  let g = f(f(ka - f(j * massif)) / massif);
  const a = peak(mix(m0, m1, smooth(g)), ka);
  g = f(f(f(ka + 1) - f(j * massif)) / massif);
  const b = peak(g < limit ? mix(m0, m1, smooth(g)) : m1, kb);
  return [ka, kb, a, b];
}

describe('sky ranges', () => {
  it('the shader calls ridges() with the original range table (rows hi, Low derived)', () => {
    const c = calls();
    expect(c.length).toBe(3);
    for (let r = 0; r < 3; r++) {
      const o = ORIGINAL[r];
      // The call drops nothing but reorders nothing: cols massif seed amp sink away notch rho rows
      // jitter color ridgeGain gridGain aerial.
      expect(c[r]).toEqual(o);
    }
  });
  it('keeps the invariants: whole columns, massifs dividing them, distinct seeds, 6-bit jitter fields', () => {
    const seeds = new Set();
    for (const [cols, massif, seed, , sink, , notch, rho, rows, jitter] of calls()) {
      expect(Number.isInteger(cols) && cols % massif === 0).toBe(true);
      expect(seeds.has(seed)).toBe(false);
      seeds.add(seed);
      // Row k (1 .. rows - 1) reads bits 6k .. 6k + 5 of one 32-bit hash.
      expect(6 * (rows - 1) + 5).toBeLessThan(32);
      // Low draws (rows + 2) / 2 rows: 3 3 2 for 5 4 3, at least 2.
      expect(Math.floor((rows + 2) / 2)).toBeGreaterThanOrEqual(2);
      expect(jitter >= 0 && jitter < 0.5).toBe(true);
      expect(rho > 0 && rho <= 1 && notch >= 0 && notch < 1 && sink >= 0 && sink < 0.5).toBe(true);
      // The jitter key ka + 256 seed must stay below 2^24 and apart from the other ranges'.
      expect(cols).toBeLessThan(256);
    }
  });
});

describe('shared massif values', () => {
  it('equal the original sky_peak for both columns of every cell, bit for bit in float32', () => {
    let checked = 0;
    for (const [cols, massif, seed] of ORIGINAL) {
      for (let i = -cols; i < 2 * cols; i++) {
        const [ka, kb, a, b] = sharedPeaks(i, cols, massif, seed);
        expect(a).toBe(originalPeak(ka, cols, massif, seed));
        expect(b).toBe(originalPeak(kb, cols, massif, seed));
        checked++;
      }
    }
    expect(checked).toBe(450 + 540 + 630);
  });
  it('a wrong same-massif test is caught (the check can fail)', () => {
    let wrong = 0;
    for (const [cols, massif, seed] of ORIGINAL) {
      for (let i = 0; i < cols; i++) {
        const [, kb, , b] = sharedPeaks(i, cols, massif, seed, 0);
        if (b !== originalPeak(kb, cols, massif, seed)) wrong++;
      }
    }
    expect(wrong).toBeGreaterThan(0);
  });
});
