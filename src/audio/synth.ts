// The synthesizer (plans/T11-audio.md 2.3 to 2.5): one graph built once on any BaseAudioContext,
// voices played by scheduling AudioParam automation (no node is made per note, AUD-17), the mix,
// and the lookahead scheduler. Test pages render it into an OfflineAudioContext.
//
//   cells (two oscillators, FM, filter, amp): bass > duck0; lead > premaster + sends; arp x2 > pan >
//   duck2; pad x8 (two banks of four) > 4 pans > high-pass > dry + chorus > duck1; drum body
//   kick sine > amp > drive (tanh) ; noise > hat, snare, crash, riser, perc, whoosh, tuning, bed
//   premaster > [tape wobble, low-pass] > high-pass 28 > compressor > trim > clamp (tanh) > out
//   one 1.5 s convolver; a ping-pong delay
import { FEAT_AMBIENCE, FEAT_VARIANTS } from '../features';
import { rnd, rngSeed } from '../rand';
import { bar, bpm, count, digit, E_GLIDE, E_LEN, E_MIDI, E_N, E_PAN, E_STEP, E_TONE, E_VEL, EV, num, setStation, V_ARP, V_BASS, V_CRASH, V_HAT, V_KICK, V_LEAD, V_OPEN, V_PAD, V_RISER, V_SNARE, V_TOM, V_WHOOSH } from './song';

// Cell variants (AUD-11), one row of 18 characters each ('0' + value), rows by instrument (bass,
// pad, arp, lead: saw grit pluck round, saw dark glass keys, pluck square bell mallet, saw square
// flute muted), then the drum body. Columns: 0 wave A, 1 wave B (sine square saw triangle);
// 2 frequency of B over A x 2; 3 level of B into the filter x 10; 4 detune cents (A up, B down);
// 5 FM index (B into A's frequency) x 4 of the pitch; 6 FM decay; 7 filter Q x 4; 8 cutoff
// 60 c (0.4 + tone) Hz plus 9 the pitch x c / 4; 10 the cutoff starts at c / 8 of that and moves
// with 11 time constant; 12 attack; 13 sustain x 10; 14 decay; 15 release; 16 level x 200;
// 17 vibrato cents. Time constants are c * c / 2000 s.
const VARIANTS = FEAT_VARIANTS
  ? "2028001=70`:2:14Z0222:;01B90\\<2:14_02128401;50m82:14L030270014;0>?48I8i0222:9012]04P@:1GA0222:9015G04P@:1GA0332::012b081I:1QN0002009E2~08133UAJ021255019>0`:20>>]01143401<F0X920==P0007006?2~08120AA`000800692~08120;;`0222:8015[9>=38?9Q=112:6016U<8138?;Q@30420013D881::1>QD1225001:?>3A3:1:Q<30350012~08110::e0"
  : "2028001=70`:2:14Z0222:9012]04P@:1GA021255019>0`:20>>]0222:8015[9>=38?9Q=30350012~08110::e0";
const W = 18;
/** Snare variants (gated, soft, clap): band-pass Hz / 100, Q x 10, hold level x 20, hold s x 100,
 *  first decay (c * c / 2000 s), body level x 10. */
const SNARES = 'J5<I67R60A:3<;>B50';
const WAVES: OscillatorType[] = ['sine', 'square', 'sawtooth', 'triangle'];
/** Instrument of each cell: 0 bass, 3 lead, 2 arp (two), 1 pad (eight), 4 drum body. */
const INST = '0322111111114';
/** tanh(4x) on [-1, 1]: the kick's drive and the master's soft clamp. */
const CURVE = new Float32Array(1025).map((_, i) => Math.tanh(i / 128 - 4));

export let ac: BaseAudioContext;
/** The last gain: ceiling 0.49 times the volume. The product fades it between 0 and 0.49 x 0.49. */
export let out: GainNode;
/** Audio time of beat 0, shared by every station (AUD-13). */
export let startTime = 0;
/** Nothing new sounds before this time (a station switch). */
export let quiet = 0;
let spb = 60 / 105;
let retune = 1;
let pos = 0; // steps of the current station scheduled so far
let made = -1; // the bar in EV
let padBank = 0;
let padIndex = 0;
let lastDuck = -1;
/** DEV: voices that sound (bit per voice; bit 12 the bed). */
export let mask = -1;

const OA: OscillatorNode[] = [];
const OB: OscillatorNode[] = [];
const MIXB: GainNode[] = [];
const FM: GainNode[] = [];
const FIL: BiquadFilterNode[] = [];
const AMP: GainNode[] = [];
const ROW = new Int8Array(13);
/** Noise channels: 0 hat, 1 snare, 2 crash, 3 riser, 4 perc (kick click, tom skin), 5 whoosh, 6 tuning. */
const NF: BiquadFilterNode[] = [];
const NG: GainNode[] = [];
/** Side-chain gains: bass, pad, arp. */
const DUCK: GainNode[] = [];
/** Every gain a hush silences. */
const HUSH: AudioParam[] = [];
/** The latest kick's amp (a hush silences it). */
let kick: AudioParam | undefined;
let kickPre: GainNode;
let kickPost: GainNode;
let vibrato: GainNode;
let chorus: GainNode;
let tapeWow: GainNode;
let tapeLow: BiquadFilterNode;
let delayL: DelayNode;
let delayR: DelayNode;
let feedback: GainNode;
let reverb: GainNode;
let premaster: GainNode;
let pan5: StereoPannerNode;

const at = (p: AudioParam, v: number, t: number, tc: number): void => {
  p.setTargetAtTime(v, t, tc);
};

function gain(to: AudioNode, v = 1): GainNode {
  const g = ac.createGain();
  g.gain.value = v;
  g.connect(to);
  return g;
}

function filter(to: AudioNode, type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode {
  const n = ac.createBiquadFilter();
  n.type = type;
  n.frequency.value = f;
  n.Q.value = q;
  n.connect(to);
  return n;
}

function osc(f: number): OscillatorNode {
  const o = ac.createOscillator();
  o.frequency.value = f;
  o.start();
  return o;
}

/** A gain at `depth` from node `from` into param `p` (an LFO, FM); returns the gain. */
function lfo(p: AudioParam, from: AudioNode, depth: number): GainNode {
  const g = ac.createGain();
  g.gain.value = depth;
  g.connect(p);
  from.connect(g);
  return g;
}

function pan(to: AudioNode, p: number): StereoPannerNode {
  const n = ac.createStereoPanner();
  n.pan.value = p;
  n.connect(to);
  return n;
}

function shaper(to: AudioNode): WaveShaperNode {
  const n = ac.createWaveShaper();
  n.curve = CURVE;
  n.connect(to);
  return n;
}

/** DEV: sets the voices that sound (before build for the bed). */
export function setMask(m: number): void {
  if (DEV) mask = m;
}

/** Builds the whole graph on context c, silent (out at 0). Nothing is created after this. */
export function build(c: BaseAudioContext): void {
  ac = c;
  const sr = c.sampleRate;
  out = gain(c.destination, 0);
  const comp = c.createDynamicsCompressor();
    comp.connect(gain(shaper(out), 0.58 / 0.49 / 4));
  let master: AudioNode = filter(comp, 'highpass', 28);
  if (FEAT_VARIANTS) {
    // Tape (Velvet, Plaza): a short delay wobbled by a slow oscillator, then a low-pass.
    tapeLow = filter(master, 'lowpass', 2e4, 0.6);
    const wobble = c.createDelay();
    wobble.delayTime.value = 0.006;
    wobble.connect(tapeLow);
    tapeWow = lfo(wobble.delayTime, osc(0.31), 0);
    master = wobble;
  }
  premaster = gain(master);

  // One reverb: a 1.5 s stereo impulse of seeded noise, 12 ms pre-delay, darkening, -60 dB at its end.
  const conv = c.createConvolver();
  const n = sr * 1.5 | 0;
  const impulse = c.createBuffer(2, n, sr);
  rngSeed(11);
  for (let ch = 0; ch < 2; ch++) {
    const d = impulse.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      y += (1 - Math.exp(-6.283 * (1500 + 7500 * Math.exp(-2.2 * t)) / sr)) * (rnd() * 2 - 1 - y);
      d[i] = t < 0.012 ? 0 : y * Math.exp(-4.6 * t);
    }
  }
  conv.buffer = impulse;
  reverb = gain(premaster, 0.3);
  conv.connect(reverb);

  // Ping-pong delay: low-pass, left, right, feedback into the low-pass; each side panned hard.
  delayL = c.createDelay();
  delayR = c.createDelay();
  const into = filter(delayL, 'lowpass', 3200);
  delayL.connect(delayR);
  feedback = gain(into);
  delayR.connect(feedback);
  const ret = gain(premaster, 0.5);
  delayL.connect(pan(ret, -1));
  delayR.connect(pan(ret, 1));

  // Side-chain gains, the pad bus (high-pass, dry and one modulated chorus delay), the sends.
  for (let i = 0; i < 3; i++) DUCK[i] = gain(premaster);
  const wet = c.createDelay();
  wet.delayTime.value = 0.02;
  wet.connect(DUCK[1]!);
  chorus = lfo(wet.delayTime, osc(0.4), 0);
  const padBus = filter(gain(DUCK[1]!, 0.6), 'highpass', 150);
  padBus.connect(wet);
  DUCK[1]!.connect(gain(conv, 0.3));
  DUCK[2]!.connect(gain(conv, 0.2));
  DUCK[2]!.connect(gain(into, 0.5));
  const lead = gain(premaster);
  lead.connect(gain(conv, 0.35));
  lead.connect(gain(into, 0.42));
  const pads = [-0.45, 0.45, -0.2, 0.2].map((p) => pan(padBus, p));

  // The cells.
  for (let i = 0; i < 13; i++) {
    const amp = AMP[i] = gain(i ? i < 2 ? lead : i < 4 ? pan(DUCK[2]!, i < 3 ? -0.45 : 0.45) : i < 12 ? pads[i - 4 & 3]! : premaster : DUCK[0]!, 0);
    HUSH.push(amp.gain);
    const f = FIL[i] = filter(amp, 'lowpass', 1e3);
    (OA[i] = osc(1)).connect(f);
    (OB[i] = osc(1)).connect(MIXB[i] = gain(f));
    if (FEAT_VARIANTS) FM[i] = lfo(OA[i]!.frequency, OB[i]!, 0);
  }
  vibrato = lfo(OA[1]!.detune, osc(5.5), 0);
  vibrato.connect(OB[1]!.detune);

  // The kick's drive stage (pre-gain, tanh, 1 / tanh(drive)); each kick brings its own sine.
  kickPost = gain(premaster);
  kickPre = gain(shaper(kickPost));

  // Noise: one looping 2 s buffer of seeded noise feeds every channel.
  const noise = c.createBuffer(1, sr * 2, sr);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  src.start();
  if (FEAT_AMBIENCE) pan5 = pan(premaster, 0);
  for (let i = 0; i < 7; i++) {
    // The whoosh channel (5) is ambience (AUD-08).
    if (!FEAT_AMBIENCE && i == 5) continue;
    const g = NG[i] = gain(i == 5 ? pan5 : premaster, 0);
    if (i < 6) HUSH.push(g.gain);
    src.connect(NF[i] = filter(g, i == 0 || i == 2 ? 'highpass' : 'bandpass', [7200, 3e3, 3800, 400, 3200, 600, 700][i]!, [0.7, 1, 0.6, 1.6, 0.8, 1.1, 3.5][i]!));
  }
  NG[1]!.connect(gain(conv, 0.1));
  if (FEAT_AMBIENCE && (!DEV || mask >> 12 & 1)) {
    // The city bed: low-passed noise whose cutoff drifts.
    const bed = filter(gain(premaster, 0.06), 'lowpass', 240, 0.5);
    src.connect(bed);
    lfo(bed.frequency, osc(0.045), 90);
  }
}

/** Selects station i for the city seed: its song and tempo now, its sound at the next note. */
export function select(i: number, seed: number): void {
  setStation(i, seed);
  spb = 60 / bpm;
  retune = 1;
}

/** Applies the current station's sound: variants, kick drive, delay, chorus, tape, levels. */
function tune(): void {
  for (let i = 0; i < 13; i++) {
    const inst = INST.charCodeAt(i) - 48;
    const r = ROW[i] = FEAT_VARIANTS ? inst * 4 + (inst < 4 ? digit(10, inst + 1) : 0) : inst;
    const p = (k: number): number => VARIANTS.charCodeAt(r * W + k) - 48;
    OA[i]!.type = WAVES[p(0)]!;
    OB[i]!.type = WAVES[p(1)]!;
    MIXB[i]!.gain.value = p(3) / 10;
    OA[i]!.detune.value = p(4);
    OB[i]!.detune.value = -p(4);
    FIL[i]!.Q.value = p(7) / 4;
  }
  const drive = num(17);
  kickPre.gain.value = drive / 4;
  kickPost.gain.value = 1 / Math.tanh(drive);
  const t = ac.currentTime;
  at(delayL.delayTime, num(18) * spb, t, 0.05);
  at(delayR.delayTime, num(18) * spb, t, 0.05);
  feedback.gain.value = num(19);
  chorus.gain.value = 0.004 * num(20);
  if (FEAT_VARIANTS) {
    tapeLow.frequency.value = num(21) || 2e4;
    tapeWow.gain.value = num(22);
  }
  reverb.gain.value = 0.3 * num(24);
  premaster.gain.value = 0.7 * num(31);
  const s = (k: number): number => SNARES.charCodeAt((FEAT_VARIANTS ? digit(10, 0) : 0) * 6 + k) - 48;
  NF[1]!.frequency.value = s(0) * 100;
  NF[1]!.Q.value = s(1) / 10;
}

/** Slides param `p` to `f`, from `glide` semitones away. */
function slide(p: AudioParam, f: number, t: number, glide: number): void {
  at(p, f * 2 ** (glide / 12), t, 0.0005);
  at(p, f, t + 0.002, 0.02);
}

/** Plays a note on cell i: pitch, FM, filter and amp envelopes, all from the parameters' current
 *  values, so a retrigger over a sounding tail cannot jump. */
function note(i: number, t: number, dur: number, midi: number, vel: number, tone: number, glide: number): void {
  const r = ROW[i]! * W;
  const p = (k: number): number => VARIANTS.charCodeAt(r + k) - 48;
  const q = (k: number): number => p(k) ** 2 / 2000;
  const inst = INST.charCodeAt(i) - 48;
  const hz = 440 * 2 ** ((midi - 69) / 12);
  slide(OA[i]!.frequency, hz, t, glide);
  slide(OB[i]!.frequency, hz * p(2) / 2, t, glide);
  if (FEAT_VARIANTS && p(5)) {
    const g = FM[i]!.gain;
    at(g, hz * p(5) / 4, t, 0.0005);
    at(g, 0, t + 0.002, q(6));
  }
  const end = 60 * p(8) * (0.4 + tone) + hz * p(9) / 4;
  const f = FIL[i]!.frequency;
  at(f, end * p(10) / 8, t, 0.0005);
  at(f, end, t + 0.002, q(11));
  const g = AMP[i]!.gain;
  const peak = vel * p(16) / 200 * num(inst < 4 ? 27 + inst : 26);
  g.cancelScheduledValues(t);
  at(g, peak, t, q(12));
  at(g, peak * p(13) / 10, t + Math.min(3 * q(12), dur), q(14));
  at(g, 0, t + dur, q(15));
  if (i == 1) {
    at(vibrato.gain, 0, t, 0.01);
    at(vibrato.gain, p(17), t + 0.2, 0.2);
  }
}

/** A hit on noise channel ch: up in about a millisecond, then down with time constant tc. A new hit
 *  cancels what the last one still had scheduled (a choke). */
function hit(ch: number, t: number, peak: number, tc: number): AudioParam {
  const g = NG[ch]!.gain;
  g.cancelScheduledValues(t);
  at(g, peak, t, 0.0005);
  at(g, 0, t + 0.002, tc);
  return g;
}

/** Plays event o of EV at audio time t for dur seconds. */
function play(o: number, t: number, dur: number): void {
  const v = EV[o]!;
  const vel = EV[o + E_VEL]!;
  const tone = EV[o + E_TONE]!;
  const midi = EV[o + E_MIDI]!;
  if (DEV && !(mask >> v & 1)) return;
  if (v == V_KICK) {
    // A new sine and amp per kick (2 nodes), so every kick starts at the same phase: one persistent
    // oscillator gave each kick a different first cycle (plan, Decision log).
    const k = ac.createOscillator();
    const amp = gain(kickPre, 0);
    const f = k.frequency;
    const g = kick = amp.gain;
    const len = num(15);
    k.connect(amp);
    f.value = num(11);
    at(f, num(12), t + 0.002, num(14) / 3);
    at(f, num(13), t + num(14), len / 2);
    at(g, vel * 0.7 * num(25), t, 0.0005);
    at(g, 0, t + 0.02, len / 4.4);
    k.start(t);
    k.stop(t + len * 1.6);
    k.onended = () => amp.disconnect();
    at(NF[4]!.frequency, 3200, t, 0.0005);
    hit(4, t, vel * num(16) * 0.56 * num(25), 0.004);
    // Side-chain: the bass, pad and arp gains dip and come back (at most one per 0.2 s).
    if (t - lastDuck > 0.2) {
      lastDuck = t;
      for (let k = 0; k < 3; k++) {
        const d = DUCK[k]!.gain;
        d.cancelScheduledValues(t);
        at(d, 1 - Math.min(0.9, (k ? k > 1 ? 0.4 : 0.72 : 0.5) * num(23)) * vel, t, 0.006);
        at(d, 1, t + 0.041, 0.09);
      }
    }
  } else if (v == V_SNARE) {
    // The gated room is the snare's own envelope: a hit, a drop to a hold, a cut.
    const s = (k: number): number => SNARES.charCodeAt((FEAT_VARIANTS ? digit(10, 0) : 0) * 6 + k) - 48;
    const peak = vel * 0.7 * num(26);
    const g = hit(1, t, peak, s(4) ** 2 / 2000);
    at(g, peak * s(2) / 20 * tone, t + 0.004, 0.02);
    at(g, 0, t + s(3) / 100, 0.008);
    if (s(5)) note(12, t, 0.15, 52, vel * s(5) / 10, 0.5, 5);
  } else if (v < V_TOM) hit(0, t, vel * 0.2, v == V_OPEN ? 0.04 : 0.008);
  else if (v == V_TOM) {
    note(12, t, dur, midi, vel, 0.5, 7);
    at(NF[4]!.frequency, 2400, t, 0.0005);
    hit(4, t, vel * 0.08, 0.012);
  } else if (v == V_CRASH) hit(2, t, vel * 0.15, 0.25);
  else if (v == V_RISER) {
    const f = NF[3]!.frequency;
    f.setValueAtTime(400, t);
    f.exponentialRampToValueAtTime(6500, t + dur);
    const g = hit(3, t, vel * 0.006, 0.05);
    at(g, vel * 0.135, t + dur * 0.3, dur * 0.25);
    at(g, 0, t + dur, 0.02);
  } else if (v == V_WHOOSH) {
    if (FEAT_AMBIENCE) {
      const c = 320 + 700 * tone;
      const f = NF[5]!.frequency;
      f.setValueAtTime(c, t);
      f.exponentialRampToValueAtTime(c * 1.5, t + dur * 0.45);
      f.exponentialRampToValueAtTime(c * 0.6, t + dur);
      const g = hit(5, t, 0, 0.001);
      at(g, vel * 0.04, t, dur * 0.2);
      at(g, 0, t + dur * 0.5, dur * 0.15);
      pan5.pan.setValueAtTime(-0.85 * EV[o + E_PAN]!, t);
      at(pan5.pan, 0.85 * EV[o + E_PAN]!, t, dur / 2.5);
    }
  } else {
    let cell = v == V_BASS ? 0 : v == V_LEAD ? 1 : v == V_ARP ? EV[o + E_PAN]! > 0 ? 3 : 2 : 4;
    if (v == V_PAD) {
      if (!padIndex) padBank ^= 4;
      cell += padBank + padIndex;
      padIndex = padIndex + 1 & 3;
    }
    note(cell, t, dur, midi, vel, tone, EV[o + E_GLIDE]!);
  }
}

/** The tuning noise between stations (on the premaster, not hushed). */
export function tuneNoise(t: number): void {
  const f = NF[6]!.frequency;
  f.setValueAtTime(700, t);
  f.exponentialRampToValueAtTime(2900, t + 0.25);
  f.exponentialRampToValueAtTime(1100, t + 0.45);
  const g = NG[6]!.gain;
  at(g, 0.3, t, 0.02);
  at(g, 0, t + 0.35, 0.03);
}

/** Cancels what every voice has scheduled from t and fades it to zero; the side-chain returns. */
export function hush(t: number): void {
  for (const p of kick ? [...HUSH, kick] : HUSH) {
    p.cancelScheduledValues(t);
    at(p, 0, t, 0.012);
  }
  for (const d of DUCK) {
    d.gain.cancelScheduledValues(t);
    at(d.gain, 1, t, 0.05);
  }
  lastDuck = -1;
}

/** Moves the cursor to the start of the current station's even bar at or before time t: a pad chord
 *  of two bars starts on the even bar, so from there pump()'s late-pad rule brings it in (AUD-13's
 *  "the late-pad rule supplies the chord at once"; the original starts at the bar in progress and
 *  misses that chord in an odd bar). Everything else of the even bar is past and dropped. */
export function seek(t: number): void {
  pos = (Math.floor(Math.max(0, t - startTime) / spb / 4) & -2) * 16;
  made = -1;
  padIndex = 0;
}

/** Starts the clock: beat 0 of every station is at time t. */
export function begin(t: number): void {
  startTime = t;
  quiet = 0;
  seek(t);
}

/** Switches to station i at time t: hush, nothing new for 0.45 s, then the new station's bar in
 *  progress at that time (AUD-13). Makes no node. */
export function station(i: number, seed: number, t: number): void {
  hush(t);
  quiet = t + 0.45;
  select(i, seed);
  seek(quiet);
}

/** Schedules every step that starts before `until` (AUD-01). A step already past is dropped, except
 *  a pad chord with at least a beat left, which starts now, shortened. */
export function pump(until: number): void {
  const sps = spb / 4;
  const lo = Math.max(ac.currentTime, quiet);
  const h = (until - startTime) / sps;
  while (pos < h) {
    const n = Math.floor(pos / 16);
    const end = Math.min(h, n * 16 + 16);
    if (n != made) bar(made = n);
    for (let i = 0; i < count; i++) {
      const o = i * E_N;
      const s = n * 16 + EV[o + E_STEP]!;
      if (s < pos || s >= end) continue;
      let t = startTime + s * sps;
      let dur = EV[o + E_LEN]! * sps;
      if (t < lo) {
        if (EV[o] != V_PAD || t + dur < lo + spb) continue;
        dur += t - lo;
        t = lo;
      }
      if (DEV) EMITTED.push(t, EV[o]!, dur);
      if (DEV && !mask) continue;
      if (retune) {
        retune = 0;
        tune();
      }
      play(o, t, dur);
    }
    pos = end;
  }
}

let lastCt = -1;
let wall = 0;
let smooth = 0;

/** The audio clock `ct` carried forward by the engine's time for at most 50 ms between audio
 *  callbacks, and never backwards (AUD-14). */
export function clock(ct: number, time: number): number {
  if (ct != lastCt) lastCt = ct, wall = time;
  return smooth = Math.max(smooth, ct + Math.min(0.05, time - wall));
}

/** DEV and tests: what pump scheduled (time, voice, duration), and a context without a graph (with
 *  mask 0 nothing is played, so no node is touched). */
export const EMITTED: number[] = [];
export function setContext(c: BaseAudioContext): void {
  if (DEV) ac = c;
}
