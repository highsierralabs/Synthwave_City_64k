// The radio (plans/T11-audio.md): the live AudioContext, the 25 ms timer, the four exports and the
// beat. The music itself is song.ts (what) and synth.ts (how); this file only runs them live.
// While the context runs, an update writes the beat into F with the engine's beat(b, energy)
// (AUD-14); otherwise the engine's loop clock stands.
import { S, S_SEED, S_SOUND, S_STATION } from '../contracts';
import { addUpdate, beat } from '../engine';
import { bpm, energyAt } from './song';
import { ac, begin, build, clock, EMITTED, out, pump, quiet, select, startTime, station, tuneNoise } from './synth';

declare global {
  interface Navigator {
    /** Safari 16.4+: the page's audio session (R9, D-13). */
    audioSession?: { type: string };
  }
  interface Window {
    /** DEV: the radio's clock for tests: current time, start time, bpm, quiet-until, state, output latency, volume, events scheduled. */
    __T11?: () => (number | string)[];
  }
}

/** Ceiling 0.49 times the volume 0.49 (the original's stored default 0.7, squared; AUD-16). */
const VOL = 0.2401;
let ctx: AudioContext;
let muted = -1;
let current = -1;
let hidden = 0;
let timer = 0;

function tick(): void {
  pump(Math.max(ac.currentTime, quiet) + 0.2);
}

/** Glides the output to v from now, over anything scheduled for later: a mute in the first 150 ms
 *  lost to the start-up fade-in, still due at startTime (review round 3, finding 3). */
function volume(v: number, tc: number): void {
  out.gain.cancelScheduledValues(ac.currentTime);
  out.gain.setTargetAtTime(v, ac.currentTime, tc);
}

/** The beat from the audio clock (AUD-14): the clock carried forward by the engine's time for at
 *  most 50 ms and never backwards, less the output latency. */
function update(_dt: number, time: number): void {
  if (ctx.state != 'running') return;
  const b = Math.max(0, (clock(ac.currentTime, time) - Math.min(ctx.outputLatency || 0, 0.3) - startTime) * bpm / 60);
  beat(b, energyAt(b));
}

/** Called inside a user gesture. The first call sets navigator.audioSession.type to 'playback'
 *  where it exists, creates the one AudioContext and the graph, and starts the station in
 *  S[S_STATION] muted or not by S[S_SOUND]; later calls resume a suspended context. */
export function audioStart(): void {
  if (ctx) {
    if (!hidden) ctx.resume();
    return;
  }
  // R9: without this, Safari on an iPhone set to Silent plays nothing. Before the context, always.
  const session = navigator.audioSession;
  if (session) session.type = 'playback';
  ctx = new AudioContext();
  // A context made in a gesture can still start suspended (Safari): ask, in this same gesture.
  ctx.resume();
  build(ctx);
  if (muted < 0) muted = S[S_SOUND] ? 0 : 1;
  if (current < 0) current = S[S_STATION]!;
  select(current, S[S_SEED]!);
  begin(ctx.currentTime + 0.15);
  out.gain.setTargetAtTime(muted ? 0 : VOL, startTime, 0.6);
  addUpdate(update);
  timer = setInterval(tick, 25);
  tick();
  if (DEV) window.__T11 = () => [ac.currentTime, startTime, bpm, quiet, ctx.state, ctx.outputLatency, out.gain.value, EMITTED.length];
}

/** Mutes (true) or unmutes; the music and the beat keep running. Before start: remembered. */
export function audioMute(on: boolean): void {
  muted = on ? 1 : 0;
  if (ctx && !hidden) volume(on ? 0 : VOL, 0.03);
}

/** Switches to station i (0 <= i < STATIONS, dial order). Before start: remembered. */
export function audioStation(i: number): void {
  if (i == current) return;
  current = i;
  if (!ctx) return;
  const t = ac.currentTime;
  station(i, S[S_SEED]!, t);
  if (ctx.state == 'running' && !hidden) tuneNoise(t);
}

/** Suspends (true) or resumes the sound for a hidden or shown page. Before start: nothing. */
export function audioHidden(on: boolean): void {
  if (!ctx) return;
  hidden = on ? 1 : 0;
  clearInterval(timer);
  if (on) {
    volume(0, 0.012);
    setTimeout(() => hidden && ctx.suspend(), 70);
  } else {
    ctx.resume();
    volume(muted ? 0 : VOL, 0.08);
    timer = setInterval(tick, 25);
  }
}
