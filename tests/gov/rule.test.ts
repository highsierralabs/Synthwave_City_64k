// The governor's decision rule (plans/T14-performance.md M3; architecture.md 5.4). Pure: frame
// samples in, a new render scale (or 0: step the tier down) out. Each test loads a fresh copy of the
// module, whose state (frames since the last step or resize, the smoothed interval) is
// module-level as it ships.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Rule = (ms: number, cap: number, s: number, lo: number, hi: number) => number;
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

/** Feeds `n` frames of interval `ms` at cap `cap`, applying each result to the
 *  scale; returns the scales after each frame (0 where the rule asked for a tier step). */
function run(n: number, ms: number | ((i: number) => number), cap: number, s0: number, lo: number, hi: number): number[] {
  const out: number[] = [];
  let s = s0;
  for (let i = 0; i < n; i++) {
    const r = rule(typeof ms === 'number' ? ms : ms(i), cap, s, lo, hi);
    out.push(r);
    if (r) s = r;
  }
  return out;
}

const WARM = 120; // frames ignored at the start, at the cap's own interval

/** Since review round 6 (finding 5) the waits are counted in intervals of the cap, a frame counting
 *  its interval over the cap's (5 at most): the frames a steady interval `ms` leaves ignored after
 *  ENTER (120 intervals), and after a step or a resize (30). */
const warm = (ms: number, cap = 60, k = 120): number => Math.ceil(k / Math.min(5, (ms * cap) / 1e3)) - 1;

describe('governor rule', () => {
  it('ignores the first 120 intervals of the cap (2 s at 60) however long the frames are', () => {
    // 200 ms frames count 5 each: 24 frames, 4.8 s (round 5 counted 120 frames, 24 s: finding 5).
    const r = run(200, 200, 60, 1, 0.6, 1);
    expect(r.slice(0, warm(200)).every((s) => s === 1)).toBe(true);
    expect(Math.min(...r)).toBeLessThan(1);
  });

  it('steps the scale down within a few long frames, then waits before the next step', () => {
    const r = run(WARM + 40, 40, 60, 1, 0.6, 1).slice(warm(40));
    const first = r.findIndex((s) => s < 1);
    expect(first).toBeGreaterThanOrEqual(0);
    // Six frames at 40 ms since the average moves a thirtieth of the way a frame (three before
    // review round 6, finding 2).
    expect(first).toBeLessThan(8);
    expect(r[first]).toBeCloseTo(0.9, 6);
    // The frame after a change (and the next few) are ignored: no second step for 30 intervals.
    expect(r.slice(first, first + warm(40, 60, 30)).every((s) => Math.abs(s - 0.9) < 1e-9)).toBe(true);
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
    // Uncapped (0) aims at 30 a second (review round 6, finding 1, and the orchestrator's decision C:
    // aiming at 60 walked a healthy 30 Hz display down to Low): 6.9 ms and 40 ms frames hold, 50 ms
    // frames (20 a second) step.
    await fresh();
    expect(Math.min(...run(WARM + 300, 6.94, 0, 1, 0.7, 1))).toBe(1);
    await fresh();
    expect(Math.min(...run(WARM + 300, 40, 0, 1, 0.7, 1))).toBe(1);
    await fresh();
    expect(Math.min(...run(WARM + 300, 50, 0, 1, 0.7, 1))).toBeLessThan(1);
  });

  it('holds still for a 60 cap on a 144 Hz display (13.9 and 20.8 ms in turn)', () => {
    const r = run(WARM + 2000, (i) => (i & 1 ? 20.83 : 13.89), 60, 1, 0.6, 1);
    expect(Math.min(...r)).toBe(1);
  });

  it('moves nothing before ENTER or while the menu is open, and ignores the first frames after each ENTER or Resume (review round 4)', async () => {
    // The title: no govWait yet. Long frames for as long as you like move nothing.
    await fresh(true);
    expect(Math.min(...run(3000, 40, 60, 1, 0.6, 1))).toBe(1);
    // ENTER: the first 120 intervals are ignored, then the long frames step the scale down.
    wait(-90);
    const entered = run(WARM + 40, 40, 60, 1, 0.6, 1);
    expect(entered.slice(0, warm(40)).every((s) => s === 1)).toBe(true);
    expect(Math.min(...entered)).toBeLessThan(1);
    // The menu again (-1 / 0): nothing moves however long it stays, and the calm step up waits too.
    wait(-1 / 0);
    expect(Math.min(...run(3000, 40, 60, 0.9, 0.6, 1))).toBe(0.9);
    expect(Math.max(...run(3000, 10, 60, 0.9, 0.6, 1))).toBe(0.9);
    // Resume: again 120 intervals ignored before anything moves.
    wait(-90);
    const resumed = run(WARM + 40, 40, 60, 0.9, 0.6, 1);
    expect(resumed.slice(0, warm(40)).every((s) => s === 0.9)).toBe(true);
    expect(Math.min(...resumed)).toBeLessThan(0.9);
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
    const r = rule(list[i]!, cap, s, lo, hi);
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
    // stepped the tier), or later inside the wait after that step (30 intervals of the cap since
    // review round 6, finding 5: 12 frames at 40 ms; 30 frames before): the good frames that
    // follow never step the tier.
    const stepped: string[] = [];
    for (let extra = 0; extra <= warm(40, 60, 30); extra++) {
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
    // After the warm-up, on a desktop at the 60 cap (uncapped moves nothing since review round 6,
    // so the drag is tried capped): 16.67 ms frames; the drag: 35 ms frames, resized every third
    // frame; then 16.67 ms again.
    await fresh();
    const list = [...Array(WARM + 100).fill(16.67), ...Array(115).fill(35), ...Array(600).fill(16.67)];
    const r = feed(list, 60, 1, 0.7, 1, (i) => i >= WARM + 100 && i < WARM + 215 && (i - WARM - 100) % 3 == 0);
    expect(Math.min(...r)).toBe(1);
    // Four 35 ms frames after each of a few resizes, as the reviewer measured.
    await fresh();
    const pat = [...Array(4).fill(35), ...Array(4).fill(16.67)];
    const list2 = [...Array(WARM + 100).fill(16.67), ...repeat(pat, 80), ...Array(600).fill(16.67)];
    const r2 = feed(list2, 60, 1, 0.7, 1, (i) => i >= WARM + 100 && i < WARM + 180 && (i - WARM - 100) % 8 == 0);
    expect(Math.min(...r2)).toBe(1);
  });

  it('5: a resize neither shortens the start nor releases a hold', async () => {
    // Held (title): a resize every frame and long frames move nothing.
    await fresh(true);
    expect(Math.min(...feed(Array(2000).fill(40), 60, 1, 0.6, 1, () => true))).toBe(1);
    // ENTER, then a resize at the 10th frame: still nothing moves before the 120th interval.
    wait(-90);
    const r = feed(Array(WARM + 60).fill(40), 60, 1, 0.6, 1, (i) => i == 10);
    expect(r.slice(0, warm(40)).every((s) => s === 1)).toBe(true);
    expect(Math.min(...r)).toBeLessThan(1);
  });

  it('a truly slow device: 25 ms frames at cap 60 step the scale within a second, the tier within a few more', async () => {
    for (const ms of [25, 45]) {
      await fresh();
      const all = feed(Array(WARM + 2000).fill(ms), 60, 1, 0.6, 1);
      const r = all.slice(warm(ms));
      const first = r.findIndex((s) => s < 1);
      const tierAt = r.indexOf(0);
      // Seconds after the warm-up at this interval.
      const sec = (i: number): number => (i * ms) / 1000;
      expect(sec(first)).toBeLessThan(1);
      expect(tierAt).toBeGreaterThan(first);
      // Seconds from ENTER to the tier step: round 5 took 7.8 s at 25 ms and 12.9 s at 45 ms (a 3 s
      // and a 5.4 s warm-up, then 4.8 and 7.5 s). Since review round 6 the warm-up is 2 s at
      // either interval (finding 5) and each step takes longer to see (finding 2: 5.5 s after it at
      // 25 ms), so the bound is now taken from ENTER: no slower than round 5.
      const fromEnter = ((all.indexOf(0) + 1) * ms) / 1000;
      expect(fromEnter).toBeLessThan(ms == 25 ? 7.8 : 12.9);
    }
  });

  it('after a pause (a hidden tab: the first frame back has interval 0) the rule goes on as before', async () => {
    // Calm, a pause, calm: nothing moves.
    await fresh();
    const r = feed([...Array(WARM + 200).fill(16.67), 0, ...Array(1000).fill(16.67)], 60, 1, 0.6, 1);
    expect(Math.min(...r)).toBe(1);
    // The engine calls govSized when the page is shown again: a few slow frames while the browser
    // catches up are then ignored, as after a resize. (Without the call, eight 40 ms frames step;
    // five did before the average slowed to a thirtieth a frame in review round 6.)
    const back = [...Array(WARM + 200).fill(16.67), 0, ...Array(8).fill(40), ...Array(1000).fill(16.67)];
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

// Review round 6 (plans/T14-performance.md, "Handed to M5 by review round 6" and Progress): each
// case was seen failing on the rule as round 5 left it before the rule was changed.

describe('governor rule, review round 6', () => {
  it('1: uncapped, the target is 30 a second: a healthy 30 Hz display keeps High, 50 ms frames step', async () => {
    // The reviewer's case: one frame a refresh on an uncapped 30 Hz display, High's range. (A 24 Hz
    // display reads 1.25, on the line, and may step: accepted, plan Decision log.)
    const moved: string[] = [];
    for (const [name, list] of [
      ['30 Hz no cap', cadence(30, 0, 20000)],
      ['30 Hz no cap, 1 ms jitter', cadence(30, 0, 20000, 1)],
      ['30 Hz no cap, 2 ms jitter', cadence(30, 0, 20000, 2)],
      ['165 Hz no cap', cadence(165, 0, 20000)],
    ] as [string, number[]][]) {
      await fresh();
      const r = feed(list, 0, 1, 0.7, 1);
      if (Math.min(...r) < 1) moved.push(`${name}: ${Math.min(...r)} at frame ${r.findIndex((s) => s < 1)}`);
    }
    expect(moved).toEqual([]);
    // 50 ms frames (20 a second) uncapped step the scale; on a 165 Hz desktop the wait after ENTER is
    // 120 intervals of 33 ms, 4 s, after which a load of 50 ms frames is cut within 1.5 s.
    await fresh();
    const list = [...Array(660).fill(1000 / 165), ...Array(400).fill(50)];
    const r = feed(list, 0, 1, 0.7, 1);
    expect(r.slice(0, 655).every((s) => s === 1)).toBe(true);
    const cut = r.findIndex((s) => s < 1);
    expect(cut).toBeGreaterThan(659);
    expect(((cut - 659) * 50) / 1000).toBeLessThan(1.5);
  });

  it('4: a scale that failed is retried ever more rarely under unchanged load (33.3 ms at 1.0, 16.67 ms at 0.9, cap 60)', () => {
    // The interval each frame depends on the scale the frame was drawn at, as on a real device.
    let s = 1, changed = false;
    const retries: number[] = [];
    for (let i = 0; i < 40000; i++) {
      if (changed) sized();
      const r = rule(s > 0.95 ? 33.33 : 16.67, 60, s, 0.6, 1);
      changed = r != s;
      if (r > 0.95 && s < 0.95) retries.push(i);
      if (r) s = r;
    }
    // Round 5's rule went back to 1.0 every 334 frames (119 times here). Each retry now waits at
    // least twice as long as the one before, up to the ceiling of 3,000 intervals that review round
    // 7 (finding 5) put on the calm spell; from there every gap is that long (round 6 asserted
    // fewer than 8 retries in 40,000 frames, which only an unbounded doubling gives; now 15).
    const gaps = retries.slice(1).map((x, k) => x - retries[k]!);
    expect(retries.length).toBeLessThan(16);
    expect(gaps.every((g, k) => k == 0 || g > gaps[k - 1]! * 1.8 || g >= 3000)).toBe(true);
    expect(gaps.filter((g) => g >= 3000).length).toBeGreaterThan(5);
    expect(Math.max(...gaps)).toBeLessThan(3100);
    // The load goes: the next retry succeeds and the scale stays at the top.
    const after = feed(Array(40000).fill(16.67), 60, s, 0.6, 1);
    expect(after[after.length - 1]).toBe(1);
    expect(after.slice(after.indexOf(1)).every((x) => x == 1)).toBe(true);
  });

  it('2: four 16.67 ms frames and one 100 ms frame (30 a second on average) step the scale down', () => {
    const r = feed(repeat([16.67, 16.67, 16.67, 16.67, 100], 6400), 60, 1, 0.6, 1);
    expect(Math.min(...r)).toBeLessThan(1);
  });

  it('5: a very slow device (250 ms frames at cap 60, Medium) gets its first cut within 8 s of ENTER and Low within 20 s', () => {
    // Round 5 waited in frames: 30.75 s to the first cut, 63.75 s to the tier step (the reviewer's).
    const r = feed(Array(400).fill(250), 60, 1, 0.6, 1);
    const sec = (i: number): number => ((i + 1) * 250) / 1000;
    expect(sec(r.findIndex((s) => s < 1))).toBeLessThan(8);
    expect(sec(r.indexOf(0))).toBeLessThan(20);
  });

  it('8: at the top of the range the calm spell changes nothing, so a load is seen as soon whenever it comes', async () => {
    // On-time frames for `calm` frames after ENTER, then 33.3 ms frames: the slow frame of the
    // first cut. The reviewer's case is 391 (round 5: slow frame 33 against 3 without the no-op).
    const firstCut = async (calm: number): Promise<number> => {
      await fresh();
      const r = feed([...Array(calm).fill(1000 / 60), ...Array(200).fill(100 / 3)], 60, 1, 0.6, 1);
      return r.findIndex((s) => s < 1) - calm + 1;
    };
    const ref = await firstCut(200);
    const late: string[] = [];
    for (let calm = 300; calm <= 1400; calm++) {
      const k = await firstCut(calm);
      if (k != ref) late.push(`${calm}: slow frame ${k}`);
    }
    expect(late.slice(0, 5)).toEqual([]);
  });

  it('6: a resize told to the rule before it judges the frame keeps the tier (what the engine must do; plan, contract change requests)', async () => {
    // Medium at its floor, the average settled, then slow frames up to the one before a tier step,
    // then a rotation on the next (slow) frame. The engine today calls the rule first and govSized
    // after, and then the tier is stepped on that frame (.tmp/T14/f6.mjs; plan, Progress).
    for (let k = 1; k <= 12; k++) {
      await fresh();
      for (let i = 0; i < 200; i++) rule(1000 / 60, 60, 0.6, 0.6, 1);
      let stepped = false;
      for (let i = 0; i < k && !stepped; i++) stepped = rule(100 / 3, 60, 0.6, 0.6, 1) == 0;
      if (stepped) break;
      sized();
      expect(rule(100 / 3, 60, 0.6, 0.6, 1)).toBe(0.6);
    }
  });
});

// Review round 7 (plans/T14-performance.md, Progress): seen failing on the rule as round 6 left it.

describe('governor rule, review round 7', () => {
  it('5: after any number of failed retries the calm spell has a ceiling: once the load clears, the scale is back within about a minute at a 60 cap', () => {
    // The reviewer's case: 33.33 ms at 1.0 and 16.67 ms at 0.9 (cap 60), as on a real device the
    // interval depending on the scale the frame was drawn at; eight failed retries, then the load goes.
    let s = 1, changed = false, i = 0;
    const retries: number[] = [];
    for (; retries.length < 8 && i < 2e6; i++) {
      if (changed) sized();
      const r = rule(s > 0.95 ? 33.33 : 16.67, 60, s, 0.6, 1);
      changed = r != s;
      if (r > 0.95 && s < 0.95) retries.push(i);
      if (r) s = r;
    }
    expect(retries.length).toBe(8);
    // Each failed retry falls back to 0.9 within a few frames; wait for that.
    for (let k = 0; k < 100 && s > 0.95; k++, i++) {
      if (changed) sized();
      const r = rule(33.33, 60, s, 0.6, 1);
      changed = r != s;
      if (r) s = r;
    }
    expect(s).toBeCloseTo(0.9, 9);
    // The load clears: both scales now draw at 60. Round 6's rule waited 300 * 2^8 intervals
    // (1,280 s); now at most the ceiling, which is 3,600 intervals or less (60 s at 60).
    if (changed) sized();
    const after = feed(Array(100000).fill(1000 / 60), 60, s, 0.6, 1);
    const back = after.findIndex((x) => x > 0.95);
    expect(back).toBeGreaterThan(0);
    expect(back / 60).toBeLessThanOrEqual(61);
  });
});
