// The post test card (plans/T03-post.md M1): linear HDR values to judge post against the original's
// formulas with no layer present. Pure data, no GL, so tests/post/ref.mjs builds the same card.
// DEV only: imported by card.ts inside `if (DEV)`. Owner: T03.
//
// Layout, 1024 x 512, x from the left, y from the top (the array's rows run bottom to top, as GL's):
//   palette patches 20 x 20: colour c (0..7) at x 24 + 60 c, level k (0.05 0.3 1 2 4 10) at y 20 + 44 k
//   magenta lines 120 tall from y 20: 1 px at 2 (x 520), 3 px at 2 (x 560), 1 px at 6 (x 600), 3 px at 6 (x 640)
//   an isolated ice-white patch at 10, 12 x 12 at (834, 134): the radial profile
//   a NaN patch 16 x 16 at (520, 220) and a +Inf patch at (640, 220)
//   ramps 512 wide and 40 tall from x 0: the three moods' skies (skyTop -> skyMid -> skyHorizon) at
//   y 290, 340, 390; a linear grey ramp 0 .. 0.02 at y 440
//   everything else a dark indigo ground (0.008, 0.005, 0.02)
import { MOOD_N, MOODS, PALETTE, U_SKYHOR, U_SKYMID, U_SKYTOP, MOOD_BASE } from '../contracts';

export const CARD_W = 1024;
export const CARD_H = 512;

export function cardData(): Float32Array {
  const a = new Float32Array(CARD_W * CARD_H * 4);
  const put = (x: number, y: number, w: number, h: number, f: (i: number, j: number) => number[]): void => {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        const o = ((CARD_H - 1 - j) * CARD_W + i) * 4, v = f(i - x, j - y);
        a[o] = v[0]!;
        a[o + 1] = v[1]!;
        a[o + 2] = v[2]!;
        a[o + 3] = 1;
      }
    }
  };
  put(0, 0, CARD_W, CARD_H, () => [0.008, 0.005, 0.02]);
  const levels = [0.05, 0.3, 1, 2, 4, 10];
  for (let c = 0; c < 8; c++) {
    for (let k = 0; k < 6; k++) put(24 + 60 * c, 20 + 44 * k, 20, 20, () => [0, 1, 2].map((n) => PALETTE[3 * c + n]! * levels[k]!));
  }
  const mag = (v: number) => () => [0, 1, 2].map((n) => PALETTE[n]! * v);
  put(520, 20, 1, 120, mag(2));
  put(560, 20, 3, 120, mag(2));
  put(600, 20, 1, 120, mag(6));
  put(640, 20, 3, 120, mag(6));
  put(834, 134, 12, 12, () => [0, 1, 2].map((n) => PALETTE[21 + n]! * 10));
  put(520, 220, 16, 16, () => [NaN, NaN, NaN]);
  put(640, 220, 16, 16, () => [Infinity, Infinity, Infinity]);
  for (let m = 0; m < 3; m++) {
    const o = m * MOOD_N - MOOD_BASE;
    const stop = (s: number, n: number): number => MOODS[o + s + n]!;
    put(0, 290 + 50 * m, 512, 40, (i) => {
      const t = (i + 0.5) / 256;
      return [0, 1, 2].map((n) => t < 1 ? stop(U_SKYTOP, n) + (stop(U_SKYMID, n) - stop(U_SKYTOP, n)) * t : stop(U_SKYMID, n) + (stop(U_SKYHOR, n) - stop(U_SKYMID, n)) * (t - 1));
    });
  }
  put(0, 440, 512, 40, (i) => [0, 1, 2].map(() => 0.02 * (i + 0.5) / 512));
  return a;
}
