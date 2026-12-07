// The reference grade (tests/post/ref.mjs) against hand calculations of the original's formulas
// (grade.ts; plans/T03-post.md M1), and the storage-format model against known values. Owner: T03.
import { describe, expect, it } from 'vitest';
import { curve, grade, QUANT, srgb } from './ref.mjs';

describe('reference grade', () => {
  it('grey 0.3 at the centre: curve 0.259182, contrast 0.242536, sRGB 0.52968', () => {
    const c = grade([0.3, 0.3, 0.3], 0.5, 0.5);
    expect(c[0]).toBeCloseTo(0.242536, 5);
    expect(srgb(c[0])).toBeCloseTo(0.52968, 4);
  });
  it('palette red at 1: curve 0.753048 (hand: 1 - e^-0.2126 = 0.191520), graded 0.769989, sRGB 0.89114', () => {
    expect(curve([1, 0, 0])[0]).toBeCloseTo(0.753048, 5);
    const c = grade([1, 0, 0], 0.5, 0.5);
    expect(c[0]).toBeCloseTo(0.769989, 5);
    expect(srgb(c[0])).toBeCloseTo(0.89114, 4);
  });
  it('orange at 4 takes the over-range branch: (0.98993, 0.48919, 0.15341)', () => {
    const c = curve([4, 0.78, 0.04]);
    expect(c[0]).toBeCloseTo(0.98993, 4);
    expect(c[1]).toBeCloseTo(0.48919, 4);
    expect(c[2]).toBeCloseTo(0.15341, 4);
  });
  it('the vignette darkens a corner (v 0.5) by 1 - 0.42 x 0.873800 = 0.633004 before the curve', () => {
    const corner = grade([0.3, 0.3, 0.3], 0, 0)[0], centre = grade([0.3, 0.3, 0.3], 0.5, 0.5)[0];
    expect(corner).toBeLessThan(centre);
    expect(corner).toBeCloseTo(grade([0.3 * 0.633004, 0.3 * 0.633004, 0.3 * 0.633004], 0.5, 0.5)[0], 6);
  });
});

describe('storage formats', () => {
  it('half float keeps 11 significant bits; R11F 7, B10F 6; no negatives in 11/10', () => {
    expect(QUANT.half(1 + 2 ** -10)).toBe(1 + 2 ** -10);
    expect(QUANT.f11(1 + 2 ** -6, 0)).toBe(1 + 2 ** -6);
    expect(QUANT.f11(1 + 2 ** -7 * 0.9, 0)).toBe(1);
    expect(QUANT.f11(1 + 2 ** -5, 2)).toBe(1 + 2 ** -5);
    expect(QUANT.f11(1 + 2 ** -6 * 0.9, 2)).toBe(1);
    expect(QUANT.f11(-1, 1)).toBe(0);
    expect(QUANT.half(70000)).toBe(Infinity);
  });
});
