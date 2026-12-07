// The tour (plans/T12-camera.md section 6): it stays inside the road corridors, its pose is
// continuous, it is a pure function of time, it runs for hours, and its work per frame is counted.
import { describe, expect, it } from 'vitest';
import { AV_CORRIDOR, CELL, ST_CORRIDOR, TILE } from '../../src/contracts';
import { buildPlan, collide } from '../../src/plan/index';
import * as tour from '../../src/camera/tour';
import { angle, TOUR as T, tourSample, tourStart } from '../../src/camera/tour';

const DT = 1 / 60;

/** Building line distance from a grid line, and the original's corner speed limit (tour.ts:94-129). */
const corridor = (line: number): number => (line % 4 ? ST_CORRIDOR : AV_CORRIDOR);
function cornerLimit(freeIn: number, freeOut: number): number {
  const d = 2.6;
  const cut = (t: number): number => (t <= -d ? 0 : t >= d ? t : (t <= 0 ? 0 : t) + (d - Math.abs(t)) ** 3 / (6 * d * d));
  let lo = 0, hi = 200;
  for (let i = 0; i < 40; i++) {
    const v = (lo + hi) / 2;
    let ok = false;
    for (let k = -200; k <= 200 && !ok; k++) {
      const t = (k / 200) * d;
      ok = v * cut(t) <= freeIn && v * cut(-t) <= freeOut;
    }
    if (ok) lo = v;
    else hi = v;
  }
  return lo;
}

/** A snapshot of the tour's result, x and z wrapped. */
function snap(t: number): number[] {
  tourSample(t);
  return [
    T[0]! - TILE * Math.floor(T[0]! / TILE), T[1]!, T[2]! - TILE * Math.floor(T[2]! / TILE),
    T[3]!, T[4]!, T[5]!, T[6]!, T[7]!, T[8]!,
  ];
}

const wrapD = (d: number): number => d - TILE * Math.round(d / TILE);

describe('tour', () => {
  it('hardcodes the corner limits at or under 0.97 of the original bisection', () => {
    const s = ST_CORRIDOR - 3.5, a = AV_CORRIDOR - 6;
    const limits = [cornerLimit(s, s), cornerLimit(s, a), cornerLimit(a, a)].map((v) => v * 0.97);
    // tour.ts LIMIT0..2, checked through a corner: read back from the source text would be brittle,
    // so the numbers are repeated here and compared with the bisection.
    const hard = [19.02, 24.55, 31.33];
    for (let i = 0; i < 3; i++) {
      expect(hard[i]!).toBeLessThanOrEqual(limits[i]!);
      expect(hard[i]!).toBeGreaterThan(limits[i]! - 0.02);
    }
  });

  for (const seed of [1984, 7, 873145]) {
    it(`stays inside road corridors, clear of every box, for 30 minutes (seed ${seed})`, () => {
      buildPlan(seed);
      tourStart(seed, 0, 0, 0, -1);
      const v = new Float64Array(3);
      let margin = 1e9, minY = 1e9, maxY = 0, maxYawRate = 0, minSpeed = 1e9, maxSpeed = 0, maxRoll = 0;
      let prev = snap(0);
      for (let f = 1; f <= 30 * 60 * 60; f++) {
        const s = snap(f * DT);
        for (const x of s) expect(Number.isFinite(x)).toBe(true);
        const [x, y, z] = s as [number, number, number];
        const lx = Math.round(x / CELL), lz = Math.round(z / CELL);
        const m = Math.max(corridor(lx) - Math.abs(x - lx * CELL), corridor(lz) - Math.abs(z - lz * CELL));
        if (m < 1) throw new Error(`seed ${seed} t ${(f * DT).toFixed(2)}: ${m.toFixed(2)} m from the building line at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        margin = Math.min(margin, m);
        v[0] = x;
        v[1] = y;
        v[2] = z;
        if (collide(v, 1.8)) throw new Error(`seed ${seed} t ${(f * DT).toFixed(2)}: inside a box at ${x}, ${y}, ${z}`);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        const sp = Math.hypot(s[6]!, s[7]!, s[8]!);
        minSpeed = Math.min(minSpeed, sp);
        maxSpeed = Math.max(maxSpeed, sp);
        maxYawRate = Math.max(maxYawRate, Math.abs(angle(s[3]! - prev[3]!)) / DT);
        maxRoll = Math.max(maxRoll, Math.abs(s[5]!));
        prev = s;
      }
      expect(minY).toBeGreaterThan(5);
      console.log(`seed ${seed}: building line at least ${margin.toFixed(2)} m, y ${minY.toFixed(1)} to ${maxY.toFixed(1)} m, speed ${minSpeed.toFixed(1)} to ${maxSpeed.toFixed(1)} m/s, yaw rate peak ${(maxYawRate * 180 / Math.PI).toFixed(1)} deg/s, roll peak ${(maxRoll * 180 / Math.PI).toFixed(1)} deg`);
    }, 300_000);
  }

  it('is continuous frame to frame', () => {
    buildPlan(1984);
    tourStart(1984, 0, 0, 0, -1);
    let prev = snap(0);
    for (let f = 1; f <= 20 * 60 * 60; f++) {
      const s = snap(f * DT);
      const speed = Math.max(Math.hypot(s[6]!, s[7]!, s[8]!), Math.hypot(prev[6]!, prev[7]!, prev[8]!));
      const move = Math.hypot(wrapD(s[0]! - prev[0]!), s[1]! - prev[1]!, wrapD(s[2]! - prev[2]!));
      if (move > speed * DT + 0.001) throw new Error(`t ${f * DT}: moved ${move} at ${speed} m/s`);
      if (Math.hypot(s[6]! - prev[6]!, s[7]! - prev[7]!, s[8]! - prev[8]!) >= 0.4) throw new Error(`t ${f * DT}: velocity jump`);
      if (Math.abs(angle(s[3]! - prev[3]!)) / DT >= 60 * Math.PI / 180) throw new Error(`t ${f * DT}: yaw rate`);
      expect(Math.abs(s[5]!)).toBeLessThanOrEqual(0.24);
      expect(Math.abs(s[4]!)).toBeLessThanOrEqual(1.2);
      prev = s;
    }
  }, 300_000);

  it('gives the same pose for the same time whatever was asked before', () => {
    buildPlan(7);
    tourStart(7, 0, 0, 0, -1);
    const a = snap(100), b = snap(3333.3);
    // Far enough on that the buffer dropped the start: asking for t = 100 again rewinds.
    for (let t = 3400; t < 4800; t += 0.5) snap(t);
    const c = snap(100), d = snap(3333.3);
    for (let i = 0; i < 9; i++) {
      expect(c[i]!).toBeCloseTo(a[i]!, 6);
      expect(d[i]!).toBeCloseTo(b[i]!, 6);
    }
  });

  it('still answers after six hours, with wrapped coordinates', () => {
    buildPlan(873145);
    tourStart(873145, 0, 0, 0, -1);
    for (let t = 0; t < 6 * 3600; t += 2) snap(t);
    const a = snap(6 * 3600), b = snap(6 * 3600 + DT);
    for (const x of [...a, ...b]) expect(Number.isFinite(x)).toBe(true);
    expect(a[0]!).toBeGreaterThanOrEqual(0);
    expect(a[0]!).toBeLessThan(TILE);
    expect(Math.hypot(wrapD(b[0]! - a[0]!), b[1]! - a[1]!, wrapD(b[2]! - a[2]!))).toBeLessThan(Math.hypot(a[6]!, a[7]!, a[8]!) * DT + 0.001);
  }, 120_000);

  it('starts a rejoin tour on the road it was given', () => {
    buildPlan(1984);
    // On the street line x = 5 * 160, heading +z, at 80 m: a canyon run.
    tourStart(99, 5 * CELL + 3, 80, 1234, 2);
    const s = snap(0);
    expect(s[0]!).toBeCloseTo(5 * CELL, 6);
    expect(s[2]!).toBeCloseTo(1234, 6);
    expect(s[1]!).toBeCloseTo(80, 6);
    expect(s[8]!).toBeGreaterThan(20);
  });

  it('counts at most 5 poses, 10 kernel integrals and 45 route lookups a frame', () => {
    buildPlan(1984);
    tourStart(1984, 0, 0, 0, -1);
    snap(0);
    let worst = [0, 0, 0];
    for (let f = 1; f < 3600; f++) {
      const p = tour.devPoses, s = tour.devSmooths, r = tour.devRaws;
      snap(f * DT);
      worst = [Math.max(worst[0]!, tour.devPoses - p), Math.max(worst[1]!, tour.devSmooths - s), Math.max(worst[2]!, tour.devRaws - r)];
    }
    expect(worst).toEqual([5, 10, 45]);
    const t0 = performance.now();
    for (let f = 0; f < 6000; f++) snap(100 + f * DT);
    console.log(`tour: ${((performance.now() - t0) / 6000 * 1000).toFixed(1)} microseconds a frame (not asserted; T14 times on an idle machine)`);
  });
});
