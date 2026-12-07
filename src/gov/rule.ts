// The governor's decision rule (architecture.md 5.4; plans/T14-performance.md M3). Owner: T14.
// Pure: imports nothing, so tests/gov drives it in node. src/gov.ts feeds it one drawn frame at a
// time and applies the answer.
//
// A frame is long when its interval runs past 1.4 times the target (the frame cap's interval, or
// 60 a second when uncapped), or when the probe saw the GPU still busy at 60% of it. 1.4, not 1.25:
// a 60 cap on a 144 Hz display draws every 13.9 and 20.8 ms in turn, and 20.8 is 1.25 times 16.7
// to the hundredth (tests/gov). Long frames are counted with a leak (0.95 a frame), so one long
// frame in ten never moves anything, while four in a row do: the scale steps down by 0.1, and at
// the floor of the tier's range the answer is 0, the tier below. Nothing moves before the app
// says the city is being flown (govWait), nor in the first 120 frames after it, nor for 30 frames after a step (the frame after a resize reallocates targets and is
// slow). Up by 0.1, never above the top, only 300 frames after the last step and once the count has
// leaked under 0.01 (about 90 frames with none long). The tier is never stepped up here.
//
// One counter for the start, the pause after a step and the calm spell: written for the packer
// (a first version with three counters cost 186 packed bytes, this one about half).

/** Frames since the last step: held at -1 / 0 (nothing moves) until the app's first govWait(-90),
 *  from which the first 120 frames are ignored. */
let n = -1 / 0;
/** Long frames, leaking 5% a frame. */
let late = 0;

/** Holds the rule still until `k` more frames have passed, counted as the start is: -90 waits 120
 *  frames, -1 / 0 waits until the next call. The app calls it with -1 / 0 while the title or the
 *  menu is showing (in WebKit the overlay alone slowed frames to about 44 a second and walked the
 *  tier down before the city was ever seen; review round 4) and with -90 at each ENTER or Resume. */
export function govWait(k: number): void {
  n = k;
}

/** One drawn frame: its interval `ms`, `busy` 1 when the probe saw the GPU still at work, the frame
 *  cap (0 for none), the render scale `s` and the tier's range `lo` to `hi`. Returns the scale to
 *  use, or 0 to step the tier down. */
export function govRule(ms: number, busy: number, cap: number, s: number, lo: number, hi: number): number {
  late = late * 0.95 + (busy || ms > 1400 / (cap || 60) ? 1 : 0);
  return n++ < 30 ? s : late > 3 ? (n = 0, s > lo ? Math.max(lo, s - 0.1) : 0) : n > 300 && late < 0.01 ? (n = 0, Math.min(hi, s + 0.1)) : s;
}
