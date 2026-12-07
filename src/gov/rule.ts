// The governor's decision rule (architecture.md 5.4; plans/T14-performance.md M3). Owner: T14.
// Pure: imports nothing, so tests/gov drives it in node. src/gov.ts feeds it one drawn frame at a
// time and applies the answer; the engine calls govSized when it reallocates its targets.
//
// The load is the frame interval over the target (the frame cap's interval, or 60 a second when
// uncapped), smoothed: each frame moves the average a tenth of the way to its own ratio, capped at
// 2 (a probe that saw the GPU busy counts as 2). So a cadence that holds the cap on average (a 60
// cap on a 75 Hz display draws 13.3, 13.3, 13.3 and 26.7 ms) reads 1, and one long frame alone
// moves the average at most 0.1. Over 1.25 (about 48 a second at a 60 cap): the scale steps down
// 0.1, and at the floor of the tier's range the answer is 0, the tier below. Under 1.05, 300 frames
// after the last step or resize: the scale steps up 0.1, never above the top. The tier is never
// stepped up here (review round 5, findings 1, 2, 5 and 10: the rule before counted single long
// frames with a leak, which read a display's cadence as load and carried old counts past a step).
//
// Waiting: nothing moves before the app says the city is being flown (govWait), nor in the first
// 120 frames after it, nor in the 30 frames after a step or a resize (govSized); while waiting
// the average is held at 1, so nothing measured during a wait, or before a step, carries over.
//
// One counter for the start, the wait and the calm spell: written for the packer.

/** Frames since the last step or resize: held at -1 / 0 (nothing moves) until the app's first
 *  govWait(-90), from which the first 120 frames are ignored. */
let n = -1 / 0;
/** The smoothed frame interval over the target; 1 while waiting. */
let a = 1;

/** Holds the rule still until `k` more frames have passed, counted as the start is: -90 waits 120
 *  frames, -1 / 0 waits until the next call. The app calls it with -1 / 0 while the title or the
 *  menu is showing (in WebKit the overlay alone slowed frames to about 44 a second and walked the
 *  tier down before the city was ever seen; review round 4) and with -90 at each ENTER or Resume. */
export function govWait(k: number): void {
  n = k;
}

/** The engine reallocated its targets (a window resize, a scale or tier step): the next 30 frames
 *  are ignored, as after a step. A wait that is longer already (the start, a hold) is kept. */
export function govSized(): void {
  n = Math.min(n, 0);
}

/** 1 while the rule counts frames (not held, not in the wait after ENTER): the probe runs only
 *  then (src/gov.ts). */
export function govOn(): boolean {
  return n >= 0;
}

/** One drawn frame: its interval `ms`, `busy` 1 when the probe saw the GPU still at work, the frame
 *  cap (0 for none), the render scale `s` and the tier's range `lo` to `hi`. Returns the scale to
 *  use, or 0 to step the tier down. */
export function govRule(ms: number, busy: number, cap: number, s: number, lo: number, hi: number): number {
  a = n++ < 30 ? 1 : a + (Math.min(2, busy * 2 + ms * (cap || 60) / 1e3) - a) / 10;
  return a > 1.25 ? (n = 0, s > lo ? Math.max(lo, s - 0.1) : 0) : n > 300 && a < 1.05 ? (n = 0, Math.min(hi, s + 0.1)) : s;
}
