// The governor's decision rule (architecture.md 5.4; plans/T14-performance.md M3). Owner: T14.
// Pure: imports nothing, so tests/gov drives it in node. src/gov.ts feeds it one drawn frame at a
// time and applies the answer; the engine calls govSized when it reallocates its targets.
//
// The load is the frame interval over the target, counted at most 5. The target is the frame cap's
// interval, or 30 a second when uncapped (offered only off touch; R5 gives a phone its cap): the
// page cannot tell a 30 Hz display from a device drawing 30 a second on a 60 Hz one, so uncapped it
// steps only a device drawing under about 24 a second, and a healthy 30 Hz display holds (review
// round 6, finding 1: aiming at 60 walked it down to Low). A 24 Hz display sits on the line. No GPU
// probe feeds the rule (src/gov.ts).
//
// The ratio is smoothed: each frame moves the average a thirtieth of the way to its own ratio. So a
// cadence that holds the cap on average (a 60 cap on a 75 Hz display draws 13.3, 13.3, 13.3 and
// 26.7 ms) reads 1, one long frame alone moves the average about 0.13 at most, and a long frame that
// comes back every 20 frames or more often is counted for what it costs (four good frames and one
// of 100 ms are 30 a second, and step; finding 2: a tenth a frame, capped at 2, never did). Over
// 1.25 (about 48 a second at a 60 cap): the scale steps down 0.1, and at the floor of the tier's
// range the answer is 0, the tier below. Under 1.05, once the calm spell has passed since the last
// step or resize: the scale steps up 0.1, never above the top, and not at all when it is at the
// top (finding 8: the step that changed nothing restarted the wait). The calm spell is 300
// intervals, doubled each time a step up fails, so a scale that is too much under an unchanged
// load is retried ever more rarely (finding 4: every 334 frames), up to 3,000 intervals (50 s at a
// 60 cap), so that once the load clears the scale comes back within a minute however often it
// failed (review round 7, finding 5: 1,280 s after eight failures). The tier is never stepped up.
//
// Waiting: nothing moves before the app says the city is being flown (govWait), nor in the first
// 120 intervals of the cap after it, nor in the 30 after a step or a resize (govSized); while
// waiting the average is held at 1, so nothing measured during a wait, or before a step, carries
// over. The waits and the calm spell are counted in intervals of the cap, each frame counting its
// own ratio (at most 5), not in frames, so a very slow device is not left waiting longest
// (finding 5: at 250 ms a frame the first cut came 30 s after ENTER; now 6 s).
//
// One counter for the start, the wait and the calm spell: written for the packer.

/** Intervals of the cap since the last step or resize (each frame adds its own ratio, at most 5):
 *  held at -1 / 0 (nothing moves) until the app's first govWait(-90), from which the first 120 are
 *  ignored. */
let n = -1 / 0;
/** The smoothed frame interval over the target; 1 while waiting. */
let a = 1;
/** The calm spell a step up waits for: 300 intervals, doubled each time a step up fails (a step
 *  down within 300 intervals of it) up to 3,000, back to 300 at any other step down (review round
 *  6, finding 4; the ceiling round 7, finding 5). */
let calm = 300;
/** 1 when the last step was up. */
let wentUp = 0;

/** Holds the rule still until `k` more intervals have passed, counted as the start is: -90 waits
 *  120, -1 / 0 waits until the next call. The app calls it with -1 / 0 while the title or the
 *  menu is showing (in WebKit the overlay alone slowed frames to about 44 a second and walked the
 *  tier down before the city was ever seen; review round 4) and with -90 at each ENTER or Resume. */
export function govWait(k: number): void {
  n = k;
}

/** The engine reallocated its targets (a window resize, a scale or tier step): the next 30
 *  intervals are ignored, as after a step. A wait that is longer already (the start, a hold) is kept. */
export function govSized(): void {
  n = Math.min(n, 0);
}

/** One drawn frame: its interval `ms`, the frame cap (0 for none), the render scale `s` and the
 *  tier's range `lo` to `hi`. Returns the scale to use, or 0 to step the tier down. */
export function govRule(ms: number, cap: number, s: number, lo: number, hi: number): number {
  const x = Math.min(5, ms * (cap || 30) / 1e3);
  a = (n += x) < 30 ? 1 : a + (x - a) / 30;
  return a > 1.25
    ? (calm = wentUp && n < 300 ? Math.min(3e3, calm * 2) : 300, wentUp = n = 0, s > lo ? Math.max(lo, s - 0.1) : 0)
    : n > calm && a < 1.05 && s < hi ? (n = 0, wentUp = 1, Math.min(hi, s + 0.1)) : s;
}
