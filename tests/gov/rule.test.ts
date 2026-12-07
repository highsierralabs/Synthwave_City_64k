// The governor's decision rule (plans/T14-performance.md M3; architecture.md 5.4). Pure: frame
// samples in, a new render scale (or 0: step the tier down) out. Each test loads a fresh copy of the
// module, whose state (frames since the last step, the leaky count of long frames) is
// module-level as it ships.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Rule = (ms: number, busy: number, cap: number, s: number, lo: number, hi: number) => number;
let rule: Rule;
let wait: (k: number) => void;

/** A fresh copy of the rule (its state starts over), as the app leaves it at ENTER: govWait(-90).
 *  `held` leaves it as it starts, before any ENTER. */
async function fresh(held = false): Promise<void> {
  vi.resetModules();
  const m = await import('../../src/gov/rule');
  rule = m.govRule;
  wait = m.govWait;
  if (!held) wait(-90);
}

beforeEach(() => fresh());

/** Feeds `n` frames of interval `ms` (busy flag `busy`) at cap `cap`, applying each result to the
 *  scale; returns the scales after each frame (0 where the rule asked for a tier step). */
function run(n: number, ms: number | ((i: number) => number), cap: number, s0: number, lo: number, hi: number, busy = 0): number[] {
  const out: number[] = [];
  let s = s0;
  for (let i = 0; i < n; i++) {
    const r = rule(typeof ms === 'number' ? ms : ms(i), busy, cap, s, lo, hi);
    out.push(r);
    if (r) s = r;
  }
  return out;
}

const WARM = 120; // frames ignored at the start

describe('governor rule', () => {
  it('ignores the first frames however long they are', () => {
    const r = run(WARM, 200, 60, 1, 0.6, 1);
    expect(r.every((s) => s === 1)).toBe(true);
  });

  it('steps the scale down within a few long frames, then waits before the next step', () => {
    const r = run(WARM + 40, 40, 60, 1, 0.6, 1).slice(WARM);
    const first = r.findIndex((s) => s < 1);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(6);
    expect(r[first]).toBeCloseTo(0.9, 6);
    // The frame after a change (and the next few) are ignored: no second step for 30 frames.
    expect(r.slice(first, first + 30).every((s) => Math.abs(s - 0.9) < 1e-9)).toBe(true);
  });

  it('at the floor of the range asks for the tier below (0), never below the floor', () => {
    const r = run(WARM + 400, 40, 60, 1, 0.6, 1).slice(WARM);
    const k = r.indexOf(0);
    expect(k).toBeGreaterThan(0);
    expect(Math.min(...r.slice(0, k))).toBeGreaterThanOrEqual(0.6 - 1e-6);
    expect(r[k - 1]).toBeCloseTo(0.6, 5);
  });

  it('never steps up while frames run long, and steps up cautiously after a calm spell', () => {
    // Down to 0.8 under load, then calm.
    let s = 1;
    for (const r of run(WARM + 80, 40, 60, s, 0.6, 1)) if (r) s = r;
    expect(s).toBeLessThan(0.95);
    const low = s;
    const calm = run(1200, 16.7, 60, s, 0.6, 1);
    const up = calm.findIndex((x) => x > low + 1e-9);
    expect(up).toBeGreaterThan(240); // not before about 5 s at 60 a second
    expect(calm[up]! - low).toBeLessThanOrEqual(0.1 + 1e-9);
    expect(Math.max(...calm)).toBeLessThanOrEqual(1);
  });

  it('never goes above the top of the range', () => {
    const r = run(WARM + 2000, 10, 60, 1, 0.6, 1);
    expect(Math.max(...r)).toBe(1);
  });

  it('lets an occasional long frame pass (one in ten)', () => {
    const r = run(WARM + 1200, (i) => (i % 10 ? 16.7 : 50), 60, 1, 0.6, 1);
    expect(Math.min(...r)).toBe(1);
  });

  it('treats the frame cap as the target interval', async () => {
    // 33 ms frames are on time at 30 a second, and long at 60.
    expect(Math.min(...run(WARM + 300, 33.4, 30, 1, 0.6, 1))).toBe(1);
    await fresh();
    expect(Math.min(...run(WARM + 300, 33.4, 60, 1, 0.6, 1))).toBeLessThan(1);
    // Uncapped (0) aims at 60 a second: a 144 Hz display's 6.9 ms is calm, 40 ms is long.
    await fresh();
    expect(Math.min(...run(WARM + 300, 6.94, 0, 1, 0.7, 1))).toBe(1);
    await fresh();
    expect(Math.min(...run(WARM + 300, 40, 0, 1, 0.7, 1))).toBeLessThan(1);
  });

  it('holds still for a 60 cap on a 144 Hz display (13.9 and 20.8 ms in turn)', () => {
    const r = run(WARM + 2000, (i) => (i & 1 ? 20.83 : 13.89), 60, 1, 0.6, 1);
    expect(Math.min(...r)).toBe(1);
  });

  it('moves nothing before ENTER or while the menu is open, and ignores the first frames after each ENTER or Resume (review round 4)', async () => {
    // The title: no govWait yet. Long frames for as long as you like move nothing.
    await fresh(true);
    expect(Math.min(...run(3000, 40, 60, 1, 0.6, 1))).toBe(1);
    // ENTER: the first 120 frames are ignored, then the long frames step the scale down.
    wait(-90);
    const entered = run(WARM + 40, 40, 60, 1, 0.6, 1);
    expect(entered.slice(0, WARM).every((s) => s === 1)).toBe(true);
    expect(Math.min(...entered)).toBeLessThan(1);
    // The menu again (-1 / 0): nothing moves however long it stays, and the calm step up waits too.
    wait(-1 / 0);
    expect(Math.min(...run(3000, 40, 60, 0.9, 0.6, 1))).toBe(0.9);
    expect(Math.max(...run(3000, 10, 60, 0.9, 0.6, 1))).toBe(0.9);
    // Resume: again 120 frames ignored before anything moves.
    wait(-90);
    const resumed = run(WARM + 40, 40, 60, 0.9, 0.6, 1);
    expect(resumed.slice(0, WARM).every((s) => s === 0.9)).toBe(true);
    expect(Math.min(...resumed)).toBeLessThan(0.9);
  });

  it('counts a frame the probe saw busy as long, whatever its interval', () => {
    const r = run(WARM + 40, 16.7, 60, 1, 0.6, 1, 1).slice(WARM);
    expect(Math.min(...r)).toBeLessThan(1);
  });
});
