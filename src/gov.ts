// The governor (architecture.md 5.4; plans/T14-performance.md M3). Owner: T14.
//
// Once a drawn frame the engine calls govFrame, which hands the frame's interval, the cap, the
// scale and the tier's range to the rule (src/gov/rule.ts) and applies what comes back: a new
// render scale, or the tier below. A tier step goes through setTier, whose onTier callback in the
// app stores it as the tier to keep, so it is remembered for the next visit; the governor never
// steps a tier up and never touches the frame cap (R5).
//
// No GPU probe. A fenceSync probe (a fence after each frame, checked at 60% of the target
// interval) was built and tried: on the RTX here and on the operator's phone (Pixel 9 Pro XL, the
// lab's third bench, 2026-12-07) it walked Medium down to Low, the phone's fence reading about one
// display interval whatever was drawn, and the phone offers no timer query. So the governor holds
// the frame interval only, as the design allows where no probe works (plans/T14-performance.md,
// Decision log, M5).
import { frameMs, scale, setScale, setTier, tier } from './engine';
import { S, S_CAP, T_SCALE_MAX, T_SCALE_MIN, TIER_N, TIERS } from './contracts';
import { govRule } from './gov/rule';

// DEV: the lab page's hold switch.
let devHold = 0;

/** DEV: hold 1 keeps the scale and the tier still (the lab page's governor switch). */
export function devGov(hold: number): void {
  if (DEV) devHold = hold;
}

/** Called once by the app after boot(), before run(). Nothing to do: the tier to keep is the app's. */
export function govInit(): void {}

/** Called by the engine's loop once per drawn frame, before the sizes and the updates (a step takes
 *  effect in the same frame). */
export function govFrame(): void {
  if (DEV && devHold) return;
  const o = tier * TIER_N;
  const s = govRule(frameMs, S[S_CAP]!, scale, TIERS[o + T_SCALE_MIN]!, TIERS[o + T_SCALE_MAX]!);
  s ? setScale(s) : tier && setTier(tier - 1);
}
