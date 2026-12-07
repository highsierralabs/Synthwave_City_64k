// The governor (architecture.md 5.4; plans/T14-performance.md M3). Owner: T14.
//
// Once a drawn frame the engine calls govFrame, which hands the frame's interval, the probe's
// answer, the cap, the scale and the tier's range to the rule (src/gov/rule.ts) and applies what
// comes back: a new render scale, or the tier below. A tier step goes through setTier, whose onTier
// callback in the app stores it as the tier to keep, so it is remembered for the next visit; the
// governor never steps a tier up and never touches the frame cap (R5).
//
// The probe (FEAT_PROBE): at the end of a frame (a timeout set in govFrame runs after the engine's
// loop callback has drawn the whole frame) a fenceSync goes in after the frame's commands;
// at 60% of the target interval a timeout asks whether it has signalled. Not yet means the GPU is
// still busy with that frame: no headroom, a long frame for the rule. A timeout that runs more than
// 2 ms late cannot tell a fence that signalled in time from one that signalled after the deadline,
// so it counts as busy too: the main thread missed the deadline either way (review round 5, finding
// 11). One probe at a time, and only while the rule counts (not under the title or the menu, not in
// the wait after ENTER). Only the
// fence is used, not a timer query: fenceSync is core WebGL2 in every browser, a timer query is an
// extension that Firefox and WebKit here lack (AGENTS.md) and Android Chrome may lack too [I]; the
// lab page (dev/lab) reads both on the phone, so the checkpoint can say whether the fence is worth
// its bytes.
//
// FEAT_PROBE is off in the release (plans/T14-performance.md, Decision log, 2026-12-07): on the RTX
// with vsync on, the fence read busy on 8% of the tour's frames, in bursts, while the timer query
// read 2 ms a frame, and the governor walked Medium down to Low in 15 s. The GPU lowers its clock
// when it idles, so a busy-share target chases the clock down to the floor of every tier [I]. The
// lab page carries the probe with a switch (off by default, as released) for the phone to try.
import { frameMs, scale, setScale, setTier, tier } from './engine';
import { gl } from './gl';
import { S, S_CAP, T_SCALE_MAX, T_SCALE_MIN, TIER_N, TIERS } from './contracts';
import { FEAT_PROBE } from './features';
import { govOn, govRule } from './gov/rule';

/** 1 when the last probe found the GPU still busy at 60% of the target interval; read once. */
let busy = 0;
/** Non-zero (the timeout's id) while a probe is out. */
let probing: ReturnType<typeof setTimeout> | 0 = 0;
let sync: WebGLSync;
/** When the probe's answer is due (performance.now() ms). */
let probeDue = 0;
// DEV: the lab page's hold and probe switches, and the probe's tally (answers, of which busy).
let devHold = 0;
let devProbe = 0;
let devProbes = 0;
let devBusy = 0;

/** DEV: hold 1 keeps the scale and the tier still (the lab page's governor switch); probe 1 lets
 *  the probe run (in a build with FEAT_PROBE; off by default in DEV, as in the release). Returns
 *  [probes answered, of which busy] since the page started. */
export function devGov(hold: number, probe: number): number[] {
  if (DEV) devHold = hold, devProbe = probe;
  return [devProbes, devBusy];
}

/** Called once by the app after boot(), before run(). Nothing to do: the tier to keep is the app's. */
export function govInit(): void {}

/** Called by the engine's loop once per drawn frame, before the sizes and the updates (a step takes
 *  effect in the same frame). */
export function govFrame(): void {
  if (DEV && devHold) return;
  const o = tier * TIER_N;
  const s = govRule(frameMs, busy, S[S_CAP]!, scale, TIERS[o + T_SCALE_MIN]!, TIERS[o + T_SCALE_MAX]!);
  busy = 0;
  s ? setScale(s) : tier && setTier(tier - 1);
  if (FEAT_PROBE && !probing && govOn() && (!DEV || devProbe)) probing = setTimeout(probe);
}

function probe(): void {
  sync = gl.fenceSync(37143, 0)!; // SYNC_GPU_COMMANDS_COMPLETE
  // Without the flush the fence sat in Chromium's command buffer until the next frame's commands
  // went out, so it read busy on 93% of frames on the RTX while its timer query read 1.7 ms.
  gl.flush();
  probeDue = performance.now() + 600 / (S[S_CAP]! || 60);
  setTimeout(check, 600 / (S[S_CAP]! || 60));
}

function check(): void {
  busy = performance.now() > probeDue + 2 || gl.getSyncParameter(sync, 37140) != 37145 ? 1 : 0; // SYNC_STATUS, SIGNALED
  gl.deleteSync(sync);
  probing = 0;
  if (DEV) devProbes++, devBusy += busy;
}
