// The governor's decision rule (plans/T14-performance.md M3; architecture.md 5.4). Pure: frame
// samples in, a new render scale (or 0: step the tier down) out. Each test loads a fresh copy of the
// module, whose state (frames since the last step or resize, the smoothed interval) is
// module-level as it ships.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Rule = (ms: number, busy: number, cap: number, s: number, lo: number, hi: number) => number;
let rule: Rule;
let wait: (k: number) => void;
let sized: () => void = () => {};

/** A fresh copy of the rule (its state starts over), as the app leaves it at ENTER: govWait(-90).
 *  `held` leaves it as it starts, before any ENTER. */
async function fresh(held = false): Promise<void> {
  vi.resetModules();
  const m = await import('../../src/gov/rule');
  rule = m.govRule;
  wait = m.govWait;
  // The engine's resize hook (review round 5); a rule without one gets a no-op, so the round 5
  // scenarios fail on the rule's behaviour rather than on a missing name.
  sized = (m as { govSized?: () => void }).govSized ?? (() => {});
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

// Review round 5 (plans/T14-performance.md, Progress): the reviewer's sequences, word for word where
// they gave one, and the frame cap's own cadence on common displays.

/** The intervals the engine's frame cap (src/engine.ts loop) draws at on a display ticking at `hz`
 *  with cap `cap` (0: every tick), `jitter` ms of seeded noise on each tick's time stamp. */
function cadence(hz: number, cap: number, frames: number, jitter = 0): number[] {
  const out: number[] = [];
  let lastTick = -1, due = 0, seed = 12345;
  for (let k = 0; out.length < frames; k++) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const ts = k * 1000 / hz + (jitter ? (seed / 2 ** 32 - 0.5) * 2 * jitter : 0);
    if (lastTick >= 0 && cap && ts < due - 3) continue;
    const interval = cap ? 1000 / cap : 0;
    due = lastTick < 0 || ts - due > interval ? ts + interval : due + interval;
    if (lastTick >= 0) out.push(ts - lastTick);
    lastTick = ts;
  }
  return out;
}

/** Feeds a list of intervals; `sizedAt(i)` true calls the engine's resize hook before frame i (as
 *  the engine does when the scene size changes); a scale change is followed by the resize hook the
 *  next frame, as setScale and setTier make the engine reallocate. Returns the scales. */
function feed(list: number[], cap: number, s0: number, lo: number, hi: number, sizedAt: (i: number) => boolean = () => false): number[] {
  const out: number[] = [];
  let s = s0, changed = false;
  for (let i = 0; i < list.length; i++) {
    if (changed || sizedAt(i)) sized();
    const r = rule(list[i]!, 0, cap, s, lo, hi);
    out.push(r);
    changed = r != s;
    if (r) s = r;
  }
  return out;
}

const repeat = (pattern: number[], n: number): number[] => Array.from({ length: n }, (_, i) => pattern[i % pattern.length]!);

describe('governor rule, review round 5', () => {
  it('1: a 60 cap on a 75 Hz display (13.33, 13.33, 13.33, 26.67 ms, 60 a second) never steps', () => {
    const r = feed(repeat([13.33, 13.33, 13.33, 26.67], 20000), 60, 1, 0.6, 1);
    expect(r.indexOf(0)).toBe(-1);
    expect(Math.min(...r)).toBe(1);
  });

  it('1: the cadences of 90, 144, 165 and 120 Hz at cap 60 and cap 30, and no cap at 60 Hz, never step', async () => {
    const cases: [string, number[], number][] = [
      ['90 Hz cap 60 (11.1, 22.2)', repeat([11.11, 22.22], 20000), 60],
      ['144 Hz cap 60 (13.9, 20.8)', repeat([13.89, 20.83], 20000), 60],
    ];
    for (const hz of [60, 75, 90, 120, 144, 165]) for (const cap of [60, 30]) {
      if (hz >= cap) cases.push([`${hz} Hz cap ${cap}`, cadence(hz, cap, 20000), cap], [`${hz} Hz cap ${cap}, 1 ms jitter`, cadence(hz, cap, 20000, 1), cap]);
    }
    cases.push(['60 Hz no cap', cadence(60, 0, 20000), 0], ['60 Hz no cap, 1 ms jitter', cadence(60, 0, 20000, 1), 0], ['165 Hz no cap', cadence(165, 0, 20000), 0]);
    const moved: string[] = [];
    for (const [name, list, cap] of cases) {
      await fresh();
      const r = feed(list, cap, 1, 0.6, 1);
      if (Math.min(...r) < 1) moved.push(`${name}: ${Math.min(...r)} at frame ${r.findIndex((s) => s < 1)}`);
    }
    expect(moved).toEqual([]);
  });

  it('2: a device that has recovered is not stepped down by counts from before (40 ms to the floor, then 16.67 ms)', async () => {
    await fresh();
    const r1 = feed(Array(2000).fill(40), 60, 1, 0.6, 1);
    // The frame the scale reaches the floor of the range (exactly lo: the step before can land a
    // last-bit above it, 1 - 4 x 0.1).
    const atFloor = r1.indexOf(0.6);
    expect(atFloor).toBeGreaterThan(0);
    // The load stops the frame the floor is reached (the reviewer's case: then 31 good frames
    // stepped the tier), or up to 30 frames later, inside the wait after that step: the good
    // frames that follow never step the tier.
    const stepped: string[] = [];
    for (let extra = 0; extra <= 30; extra++) {
      await fresh();
      const r = feed([...Array(atFloor + 1 + extra).fill(40), ...Array(3000).fill(16.67)], 60, 1, 0.6, 1);
      const k = r.indexOf(0);
      if (k >= 0) stepped.push(`load ${extra} frames past the floor: tier step at good frame ${k - atFloor - extra}`);
    }
    expect(stepped).toEqual([]);
  });

  it('10: from 0.8, one 33.3 ms frame in every 60 (else 16.67) lets the scale come back up', () => {
    const r = feed(repeat([33.3, ...Array(59).fill(16.67)], 12000), 60, 0.8, 0.6, 1);
    const up = r.findIndex((s) => s > 0.8 + 1e-9);
    expect(up).toBeGreaterThan(0);
    expect(r[r.length - 1]).toBe(1);
    expect(Math.min(...r)).toBeGreaterThanOrEqual(0.8 - 1e-9);
  });

  it('5: a window dragged for 4 s (a resize every 3 frames, 35 ms frames meanwhile) moves nothing', async () => {
    // After the warm-up, uncapped on a fast desktop: 7 ms frames; the drag: 35 ms frames, resized
    // every third frame; then 7 ms again.
    await fresh();
    const list = [...Array(WARM + 100).fill(7), ...Array(115).fill(35), ...Array(600).fill(7)];
    const r = feed(list, 0, 1, 0.7, 1, (i) => i >= WARM + 100 && i < WARM + 215 && (i - WARM - 100) % 3 == 0);
    expect(Math.min(...r)).toBe(1);
    // Four 35 ms frames after each of a few resizes, as the reviewer measured.
    await fresh();
    const pat = [...Array(4).fill(35), ...Array(4).fill(7)];
    const list2 = [...Array(WARM + 100).fill(7), ...repeat(pat, 80), ...Array(600).fill(7)];
    const r2 = feed(list2, 0, 1, 0.7, 1, (i) => i >= WARM + 100 && i < WARM + 180 && (i - WARM - 100) % 8 == 0);
    expect(Math.min(...r2)).toBe(1);
  });

  it('5: a resize neither shortens the start nor releases a hold', async () => {
    // Held (title): a resize every frame and long frames move nothing.
    await fresh(true);
    expect(Math.min(...feed(Array(2000).fill(40), 60, 1, 0.6, 1, () => true))).toBe(1);
    // ENTER, then a resize at the 10th frame: still nothing moves before the 120th frame.
    wait(-90);
    const r = feed(Array(WARM + 60).fill(40), 60, 1, 0.6, 1, (i) => i == 10);
    expect(r.slice(0, WARM).every((s) => s === 1)).toBe(true);
    expect(Math.min(...r)).toBeLessThan(1);
  });

  it('a truly slow device: 25 ms frames at cap 60 step the scale within a second, the tier within a few more', async () => {
    for (const ms of [25, 45]) {
      await fresh();
      const r = feed(Array(WARM + 2000).fill(ms), 60, 1, 0.6, 1).slice(WARM);
      const first = r.findIndex((s) => s < 1);
      const tierAt = r.indexOf(0);
      // Seconds after the warm-up at this interval.
      const sec = (i: number): number => (i * ms) / 1000;
      expect(sec(first)).toBeLessThan(1);
      expect(tierAt).toBeGreaterThan(first);
      expect(sec(tierAt)).toBeLessThan(ms == 25 ? 5 : 8);
    }
  });

  it('after a pause (a hidden tab: the first frame back has interval 0) the rule goes on as before', async () => {
    // Calm, a pause, calm: nothing moves.
    await fresh();
    const r = feed([...Array(WARM + 200).fill(16.67), 0, ...Array(1000).fill(16.67)], 60, 1, 0.6, 1);
    expect(Math.min(...r)).toBe(1);
    // The engine calls govSized when the page is shown again: a few slow frames while the browser
    // catches up are then ignored, as after a resize. (Without the call, five 40 ms frames step.)
    const back = [...Array(WARM + 200).fill(16.67), 0, ...Array(5).fill(40), ...Array(1000).fill(16.67)];
    await fresh();
    expect(Math.min(...feed(back, 60, 1, 0.6, 1, (i) => i == WARM + 200))).toBe(1);
    await fresh();
    expect(Math.min(...feed(back, 60, 1, 0.6, 1))).toBeLessThan(1);
    // A long single interval (a stall the engine did not reset) moves nothing on its own.
    await fresh();
    expect(Math.min(...feed([...Array(WARM + 200).fill(16.67), 5000, ...Array(1000).fill(16.67)], 60, 1, 0.6, 1))).toBe(1);
    // Under load, a pause, the load again: the scale still steps.
    await fresh();
    const r2 = feed([...Array(WARM).fill(16.67), ...Array(3).fill(40), 0, ...Array(60).fill(40)], 60, 1, 0.6, 1);
    expect(Math.min(...r2)).toBeLessThan(1);
  });
});
