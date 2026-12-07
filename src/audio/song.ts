// The composition (plans/T11-audio.md 2.2): the station table, the shared tables and the bar
// generator. Pure: no Web Audio, no clock, so Vitest loads it. Bar n of a station is a pure function
// of (station, city seed, n), written into EV; the rules are the original's song.ts (AUD-02 to
// AUD-09), its random streams are not (design 1.3).
import { FEAT_AMBIENCE, FEAT_STATIONS5, FEAT_SWING } from '../features';
import { hashInts, rnd, rndInt, rngSeed } from '../rand';

// Voices of an event. Melodic voices are V_BASS and above.
export const V_KICK = 0;
export const V_SNARE = 1;
export const V_HAT = 2;
export const V_OPEN = 3;
export const V_TOM = 4;
export const V_CRASH = 5;
export const V_RISER = 6;
export const V_WHOOSH = 7;
export const V_BASS = 8;
export const V_PAD = 9;
export const V_ARP = 10;
export const V_LEAD = 11;

// An event is 8 numbers in EV: voice, step (sixteenths from the bar's start, swing included),
// length in steps, MIDI note (0 for noise), velocity 0..1, tone 0..1, pan (a whoosh's direction),
// glide (semitones the pitch slides in from).
export const E_VOICE = 0;
export const E_STEP = 1;
export const E_LEN = 2;
export const E_MIDI = 3;
export const E_VEL = 4;
export const E_TONE = 5;
export const E_PAN = 6;
export const E_GLIDE = 7;
export const E_N = 8;
/** The last bar made by bar(): `count` events in step order (stable). */
export const EV = new Float64Array(E_N * 200);
export let count = 0;

// Section kinds.
export const K_INTRO = 0;
export const K_VERSE = 1;
export const K_CHORUS = 2;
export const K_BREAK = 3;

// The stations in dial order, one per '|', fields split by ' '. Digit fields are read with
// charCodeAt - 48 ('/' is -1, ':' 10, ';' 11). Fields:
//  0 bpm    1 scale (7 semitones)    2 home keys    3 home progressions (4 degrees each)
//  4 lift progressions    5 turnaround pair    6 colour: 0 rich without dominant sevenths, 1 plain
//  (octave root), 2 rich with them    7 bass patterns (16 steps each, scale steps over the root, '/'
//  rests)    8 bass legato, arp every (1 or 2), groove (0 four, 1 drive, 2 half, 3 disco, 4 lazy)
//  9 swing    10 variants: snare, bass, pad, arp, lead (synth.ts)
//  11.. sound: kick from, to, tail Hz, drop s, length s, click; kick drive; delay beats, feedback;
//  chorus depth; tape low-pass Hz (0 none), wow s; duck; reverb send; levels kick, snare, bass,
//  pad, arp, lead, sum.
// Values: the original's stations.ts and song.ts (AUD-10).
export const TABLE =
  '105 023578: 9246;07 0526065602630453053600560356 560052603506564056023625 64 0 00700070007000770707070707070707000000070000007404740479047407470/007/000/0070470070407000709747 010 0 00000 180 54 45 .09 .33 .22 2.2 .75 .42 1 0 0 1 1 1 1 1 1 1 1 1|' +
  '112 013578: 9:;0 00510561010503510651 51005610351152101506 15 1 00000000000000000/000/000/000/0000000000000077100070000000700040 011 0 01100 200 47 38 .075 .4 .24 3.4 .5 .32 .6 0 0 1.1 .75 .7 1 1 1 1 1 .9|' +
  '84 024579; 2457 03530534023300330304 3425530434005433 43 0 0/////////4/////0//////0////4///0///////4///7///0//7////0/////4/ 122 0 13222 150 55 50 .08 .3 .08 1.4 .75 .5 2 9500 .0015 .6 1.4 1.4 1.8 .6 .4 1 .8 1.25' +
  (FEAT_STATIONS5
    ? '|120 023579: 9246;07 06360360026300630463 3600263063063460 63 0 07070707070707070707070707074;4;00700070007000770707070729294;4; 013 0 22011 175 52 46 .085 .3 .25 2.2 .5 .38 1.2 0 0 1 .85 1 2.5 1 1 1 .8 1|' +
      '78 024579; 5702 05140234032500330534 3425140532143400 41 2 0//4//7/0///4/5/0/////7///4///2/0//0////4//4//6/0///4///7///4/// 124 .33 13333 140 58 52 .08 .26 .05 1.2 .75 .3 1.4 5200 .0042 .5 .85 1.4 1.8 .55 1 1.4 .75 1.25'
    : '');

// Shared tables: the first form and the four later ones (0 intro, 1 verse, 2 chorus, 3 break); key
// moves (+5 +7 +3 -3 +2 -2 -4 mod 12); six arpeggio patterns as rungs of the chord ladder; seven call
// and six answer rhythms of the lead (onset steps); the lead's step sizes.
const FORMS = '01123122 312122 0112322 3112313 0123122'.split(' ');
const KEY_MOVES = '57392:8';
const ARPS = '012301230123012301234321012343210232423202324232021324350213243201201201345345343210321043214321';
const CALLS = '0368< 046:< 068> 2468< 036:<> 0248;> 048:<'.split(' ');
const ANSWERS = '036 048 0248 068 0368 248'.split(' ');
const SIZES = '1111223';

let fields: string[] = [];
/** Tempo of the current station. */
export let bpm = 105;
let seed = 0;
let swing = 0;

/** Digit k of field f of the current station's row. */
export function digit(f: number, k: number): number {
  return fields[f]!.charCodeAt(k) - 48;
}

/** Number field f of the current station's row. */
export function num(f: number): number {
  return +fields[f]!;
}

/** Selects station i (dial order) for the city seed: its row, tempo and song seed (the city seed
 *  for the first, a hash of it for the others, AUD-10). */
export function setStation(i: number, citySeed: number): void {
  const rows = TABLE.split('|');
  fields = rows[i % rows.length]!.split(' ');
  bpm = num(0);
  swing = FEAT_SWING ? num(9) : 0;
  seed = i ? hashInts(citySeed, 0x7ad10, i) : citySeed;
  wm = pm = built = -1;
}

const mod = (v: number, m: number): number => (v % m + m) % m;
/** Semitones above the tonic of scale degree d (any integer). */
const semis = (d: number): number => Math.floor(d / 7) * 12 + digit(1, mod(d, 7));
/** Semitones from degree `from` to `from + steps`. */
const interval = (from: number, steps: number): number => semis(from + steps) - semis(from);
/** The lowest MIDI note at or above `low` of pitch class `pc`. */
const place = (pc: number, low: number): number => low + mod(pc - low, 12);

// ---- where bar n is: movements walked forward from 0, one step back kept -------------------------
let wm = -1; // movement index, -1 none
let wStart = 0; // its first bar
let wTonic = 0;
let wForm = '';
let pm = -1; // the movement before it
let pStart = 0;
let pTonic = 0;
let pForm = '';
// What locate() found.
let kind = 0;
let variant = 0;
let sec = 0;
let barIn = 0;
let nextKind = 0;
let prevKind = 0;

let firstDraw = 0;

/** The form of movement m: reseeds its stream and makes its first two draws (the tonic's, kept in
 *  firstDraw, and the form's). */
function formOf(m: number): string {
  rngSeed(hashInts(seed, 0x5eed, m));
  firstDraw = rnd();
  return FORMS[m && rndInt(1, 4)]!;
}

/** Moves the walk to movement m: its form and tonic. */
function head(m: number): void {
  wForm = formOf(m);
  wTonic = m ? (wTonic + KEY_MOVES.charCodeAt(firstDraw * 7 | 0) - 48) % 12 : digit(2, firstDraw * fields[2]!.length | 0);
}

/** Finds bar n: section kind, variant, bar in section, neighbours. Returns the bar's energy (AUD-02). */
function locate(n: number): number {
  if (n < wStart) {
    if (n >= pStart && pm >= 0) wm = pm, wStart = pStart, wTonic = pTonic, wForm = pForm, pm = -1;
    else wm = -1;
  }
  if (wm < 0) head(wm = wStart = 0);
  while (n >= wStart + wForm.length * 8) {
    pm = wm, pStart = wStart, pTonic = wTonic, pForm = wForm;
    wStart += wForm.length * 8;
    head(++wm);
  }
  sec = n - wStart >> 3;
  barIn = n - wStart & 7;
  kind = +wForm[sec]!;
  variant = 0;
  for (let s = 0; s < sec; s++) if (+wForm[s]! == kind) variant++;
  nextKind = +(sec + 1 < wForm.length ? wForm[sec + 1]! : formOf(wm + 1)[0]!);
  prevKind = sec ? +wForm[sec - 1]! : wm ? +formOf(wm - 1).slice(-1) : -1;
  return kind == K_INTRO ? barIn < 4 ? 0.3 : 0.5
    : kind == K_VERSE ? variant ? 0.72 : 0.65
      : kind == K_CHORUS ? variant ? 1 : 0.92
        : barIn < 6 ? 0.35 : barIn < 7 ? 0.45 : 0.6;
}

/** Loudness 0..1 at a beat of the current station, eased over the first beat of each bar (AUD-02). */
export function energyAt(beat: number): number {
  const n = Math.floor(beat / 4);
  const t = Math.min(1, beat - n * 4);
  const before = n ? locate(n - 1) : 0;
  const now = locate(n);
  return n ? before + (now - before) * t : now;
}

// ---- the movement: built only for the movement asked for ------------------------------------------
let built = -1;
let verse = '';
let chorus = '';
/** Chord colours (scale steps of the added note) of verse and chorus, 4 each, and the turnaround. */
const COLOURS = new Int8Array(8);
let turnRoot = 0;
let turnColour = 0;
let bassVerse = 0;
let bassChorus = 0;
let arpPattern = 0;
let answerShift = 0;
let leadTone = 0;
/** Lead motifs A and B, call and answer bars: per half, up to 8 notes of (step, length, degree). */
const MOTIF = new Int8Array(4 * 24);
const MOTIF_N = new Int8Array(4);

/** The colour note of the chord on `root`: ninth (8), seventh (6), or for a plain style the octave. */
function colourFor(root: number, ninth: boolean): number {
  const rule = digit(6, 0);
  return rule == 1 ? 7
    : interval(root, 8) == 13 ? 6
      : !rule && interval(root, 2) == 4 && interval(root, 6) == 10 ? 8
        : ninth ? 8 : 6;
}

/** Writes motif `m` (0 A, 1 B) from start degree `start`: a call bar and an answer bar (AUD-07). */
function motif(m: number, start: number): void {
  let degree = start;
  let dir = rnd() < 0.5 ? 1 : -1;
  for (let half = 0; half < 2; half++) {
    const rhythm = half ? ANSWERS[rndInt(0, 5)]! : CALLS[rndInt(0, 6)]!;
    if (half && degree != start) dir = degree > start ? -1 : 1;
    const o = (m * 2 + half) * 24;
    MOTIF_N[m * 2 + half] = rhythm.length;
    for (let i = 0; i < rhythm.length; i++) {
      if ((half || i) && rnd() >= 0.14) {
        if (rnd() >= 0.68) dir = -dir;
        const size = SIZES.charCodeAt(rndInt(0, 6)) - 48;
        if (degree + dir * size > 7 || degree + dir * size < -3) dir = -dir;
        degree += dir * size;
      }
      const step = rhythm.charCodeAt(i) - 48;
      MOTIF[o + i * 3] = step;
      MOTIF[o + i * 3 + 1] = Math.min((i + 1 < rhythm.length ? rhythm.charCodeAt(i + 1) - 48 : 16 - half) - step, 8);
      MOTIF[o + i * 3 + 2] = degree;
    }
  }
}

/** Builds the current movement's material (AUD-02), after its tonic and form draws. */
function buildMovement(): void {
  rngSeed(hashInts(seed, 0x5eed, built = wm));
  rnd();
  if (wm) rnd();
  const home = fields[3]!;
  const lift = fields[4]!;
  const pick = (s: string): string => {
    const k = rndInt(0, s.length / 4 - 1) * 4;
    return s.slice(k, k + 4);
  };
  verse = pick(home);
  chorus = rnd() < 0.75 ? pick(lift) : pick(home);
  if (chorus == verse) chorus = lift.slice(wm % (lift.length / 4) * 4).slice(0, 4);
  const patterns = fields[7]!.length / 16;
  bassVerse = rndInt(0, patterns - 1);
  bassChorus = rndInt(0, patterns - 1);
  if (bassChorus == bassVerse) bassChorus = (bassVerse + 3) % patterns;
  const startA = '0247'.charCodeAt(rndInt(0, 3)) - 48;
  motif(0, startA);
  motif(1, Math.min(7, startA + rndInt(2, 4)));
  for (let i = 0; i < 8; i++) COLOURS[i] = colourFor((i < 4 ? verse : chorus).charCodeAt(i & 3) - 48, rnd() < 0.5);
  turnRoot = digit(5, rnd() < 0.6 ? 0 : 1);
  turnColour = colourFor(turnRoot, true);
  arpPattern = rndInt(0, 5);
  answerShift = rndInt(0, 3);
  answerShift += answerShift > 1 ? -1 : -2;
  leadTone = 0.5 + 0.3 * rnd();
}

/** The chord of bar b of section s of the current movement, as root + 8 x colour. */
function chordAt(s: number, b: number): number {
  const k = +wForm[s]!;
  // A break takes the verse progression at half speed.
  const i = k == K_BREAK ? b >> 1 & 3 : (k == K_CHORUS ? 4 : 0) + (b & 3);
  const root = (i < 4 ? verse : chorus).charCodeAt(i & 3) - 48;
  return b == 7 && !root && k != K_BREAK ? turnRoot + 8 * turnColour : root + 8 * COLOURS[i]!;
}

// ---- one bar ---------------------------------------------------------------------------------------
let transpose = 0;

/** Adds an event in step order (stable): off-beat eighths swung, melodic notes transposed. */
function push(voice: number, step: number, length: number, midi: number, velocity: number, tone = 0.5, pan = 0, glide = 0): void {
  if (FEAT_SWING && step % 4 == 2) step += swing;
  let j = count++;
  for (; j && EV[j * E_N - 7]! > step; j--) EV.copyWithin(j * E_N, j * E_N - E_N, j * E_N);
  EV.set([voice, step, length, midi + (voice < V_BASS ? 0 : transpose), velocity, tone, pan, glide], j * E_N);
}

/** The scale degree nearest `degree` whose distance above `root` (mod 7) is in the bit mask `allowed`
 *  (21: root, third, fifth; 17: root, fifth). Ties go down. */
function snap(degree: number, root: number, allowed: number): number {
  for (let k = 0; k < 7; k++) {
    if (allowed >> mod(degree - k - root, 7) & 1) return degree - k;
    if (allowed >> mod(degree + k - root, 7) & 1) return degree + k;
  }
  return degree;
}

/** One bar of the lead: phrase 0 states motif A, 1 repeats it with a changed ending, 2 is motif B
 *  (lifted by `lift`), 3 repeats A and rests on the root or fifth (AUD-07). */
function lead(phrase: number, half: number, root: number, velocity: number, tone: number, lift: number): void {
  const m = (phrase == 2 ? 2 : 0) + half;
  const tonic = place(wTonic, 65);
  let prevEnd = -1;
  let prevMidi = 0;
  let prevDegree = -99;
  let prevWritten = -99;
  for (let i = 0; i < MOTIF_N[m]!; i++) {
    const o = m * 24 + i * 3;
    const step = MOTIF[o]!;
    const length = MOTIF[o + 1]!;
    const ending = half && i == MOTIF_N[m]! - 1;
    const written = MOTIF[o + 2]! + (phrase == 2 ? lift : 0) + (phrase == 1 && ending ? answerShift : 0);
    let degree = written;
    if (phrase == 3 && ending) degree = snap(degree, root, 17);
    else if (step % 8 == 0 || length > 5 || ending) {
      degree = snap(degree, root, 21);
      // A line that moves must not become a repeated note.
      if (degree == prevDegree && written != prevWritten) {
        const dir = written > prevWritten ? 1 : -1;
        do degree += dir; while (!(21 >> mod(degree - root, 7) & 1));
      }
    }
    const midi = tonic + semis(degree);
    push(V_LEAD, step, length * 0.94, midi, velocity * (step % 4 ? 0.88 : 1), tone, 0, prevEnd == step && Math.abs(prevMidi - midi) < 8 ? prevMidi - midi : 0);
    prevEnd = step + length;
    prevMidi = midi;
    prevDegree = degree;
    prevWritten = written;
  }
}

/** Writes bar n of the current station into EV (count events, in step order). Returns its energy. */
export function bar(n: number): number {
  const energy = locate(n);
  const k = kind;
  const b = barIn;
  const v = variant;
  if (built != wm) buildMovement();
  const groove = digit(8, 2);
  const legato = digit(8, 0);
  const every = digit(8, 1);
  const chord = chordAt(sec, b);
  const root = chord & 7;
  count = 0;
  transpose = k == K_CHORUS && v > 1 ? 2 : 0;
  rngSeed(hashInts(seed, 0xba5, n));

  // Drums (AUD-03).
  const grooved = k == K_VERSE || k == K_CHORUS;
  const fill = b != 7 || k == K_BREAK ? 0 : nextKind == K_BREAK || nextKind == K_INTRO ? 2 : !k || k == K_VERSE && nextKind == K_CHORUS ? 1 : 3;
  const half = groove == 2;
  const lazy = groove == 4;
  if (grooved || !k && b > 3) {
    const hit = k == K_CHORUS ? 1 : k ? 0.86 : 0.72;
    const kicks = half ? '0:' : lazy ? '06:' : '048<';
    for (let i = 0; i < kicks.length; i++) push(V_KICK, kicks.charCodeAt(i) - 48, 1, 0, i && (half || lazy) ? hit * 0.85 : hit);
  }
  if (k == K_CHORUS && (b == 1 || b == 5) && rnd() < 0.4) push(V_KICK, 14, 1, 0, 0.7);
  if (groove == 1 && grooved && b & 1 && b != 7) push(V_KICK, 14, 1, 0, 0.62);
  if (grooved) for (const s of half ? [8] : [4, 12]) push(V_SNARE, s, 2, 0, k == K_CHORUS ? 1 : 0.88, 0.9);
  if (!k && b == 7) push(V_SNARE, 12, 1, 0, 0.9, 0.9);
  if (k == K_BREAK && b == 6) for (let s = 0; s < 16; s += 4) push(V_SNARE, s, 1, 0, 0.42 + s * 0.008, 0.45);
  if (k == K_BREAK && b == 7) for (let s = 0; s < 16; s += s < 8 ? 2 : 1) push(V_SNARE, s, 1, 0, s < 8 ? 0.5 + s * 0.02 : 0.45 + (s - 8) * 0.055, s < 8 ? 0.45 : 0.35);
  if (fill == 1) for (let i = 0; i < 3; i++) push(V_TOM, 13 + i, 1, [50, 45, 41][i]!, 0.8 + i * 0.1, 0.6);
  if (fill == 2) for (let i = 0; i < 4; i++) push(V_TOM, [8, 10, 14, 15][i]!, i < 2 ? 2 : 1, [50, 48, 45, 41][i]!, i < 2 ? 0.85 : 0.7 + i * 0.1, 0.6);
  if (fill == 3) {
    if (k == K_CHORUS) push(V_TOM, 10, 1, 50, 0.8, 0.6), push(V_TOM, 11, 1, 45, 0.8, 0.6), push(V_SNARE, 14, 1, 0, 0.5, 0.5);
    push(V_SNARE, 15, 1, 0, k == K_CHORUS ? 0.72 : 0.55, 0.5);
  }
  // Syndrum pickups (disco).
  if (groove == 3 && grooved && !fill && (b & 3) == 3) push(V_TOM, 14, 1, 52, 0.55, 0.4), push(V_TOM, 15, 1, 50, 0.65, 0.4);
  if (grooved || b > 3 && k != K_VERSE) {
    const sixteenths = half || lazy ? 0 : groove == 1 ? k : k == K_CHORUS || k == K_VERSE && v && b > 3;
    const level = (!k ? 0.7 : k == K_BREAK ? 0.55 : 1) * (half ? 0.75 : 1);
    for (let s = 0; s < (fill == 1 ? 12 : fill == 2 ? 8 : 16); s++) {
      const off = s % 4 == 2;
      const open = groove == 3 ? off && k != K_BREAK
        : half ? s == 14 && (b & 3) == 3
          : lazy ? s == 14 && b & 1 && k != K_BREAK
            : k == K_CHORUS ? off && (v || s == 6 || s == 14) : k == K_VERSE && s == 14 && b & 1;
      const jitter = 0.94 + 0.12 * rnd();
      if (open) push(V_OPEN, s, 2, 0, 0.7 * level * jitter, 0.5, -0.18);
      else if (sixteenths) push(V_HAT, s, 1, 0, (s % 4 == 0 ? 0.62 : off ? 0.88 : s % 4 == 1 ? 0.3 : 0.36) * level * jitter, 0.5, 0.18);
      else if (s % 2 == 0) push(V_HAT, s, 1, 0, (off ? 0.85 : 0.5) * level * jitter, 0.5, 0.18);
    }
  }
  if (b == 4 && k == K_CHORUS && v) push(V_CRASH, 0, 12, 0, 0.5);
  if (!b && k && (k != K_VERSE || prevKind != K_VERSE)) push(V_CRASH, 0, 12, 0, k == K_CHORUS ? 0.85 : k == K_BREAK ? 0.45 : 0.6);
  if (k == K_BREAK && b == 6) push(V_RISER, 0, 32, 0, 0.85);
  else if (b == 7 && (!k || k == K_VERSE && nextKind == K_CHORUS)) push(V_RISER, 0, 16, 0, k ? 0.6 : 0.5);

  // Bass (AUD-04).
  const low = place(wTonic + semis(root), 33);
  if (k == K_BREAK) push(V_BASS, 0, 15.5, low, 0.8, 0.1 + 0.04 * b);
  else if (!k) {
    if (b > 3) for (let s = 0; s < 16; s += legato ? 8 : 2) push(V_BASS, s, legato ? 7.6 : 1.6, low, s % 4 ? 0.56 : s && legato ? 0.6 : 0.72, 0.25);
  } else {
    const o = (k == K_CHORUS ? bassChorus : bassVerse) * 16;
    for (let s = 0; s < 16; s++) {
      const off = digit(7, o + s);
      if (off < 0) continue;
      let next = s + 1;
      while (next < 16 && digit(7, o + next) < 0) next++;
      push(V_BASS, s, legato ? next - s - 0.3 : 0.8, low + interval(root, off), (s % 4 == 0 ? 1 : s % 4 == 2 ? 0.86 : 0.74) * (k == K_CHORUS ? 1 : 0.82), k == K_CHORUS ? 0.72 : 0.45 + 0.06 * Math.min(v, 2));
    }
  }

  // Pad (AUD-05): two bars of one chord are one long chord started on the even bar.
  if (!(b & 1 && chordAt(sec, b - 1) == chord)) {
    const tone = !k ? 0.2 + 0.04 * b : k == K_VERSE ? 0.42 + 0.06 * Math.min(v, 2) : k == K_CHORUS ? 0.75 : 0.3 + 0.05 * b;
    const notes = [0, 2, 4].map((d) => place(wTonic + semis(root + d), 57));
    let colour = place(wTonic + semis(root + (chord >> 3)), 65);
    if (notes.some((x) => Math.abs(x - colour) == 1)) colour += 12;
    notes.push(colour);
    notes.sort((x, y) => x - y);
    for (let i = 0; i < 4; i++) push(V_PAD, 0, (b & 1 || chordAt(sec, b + 1) != chord ? 16 : 32) - 0.5, notes[i]!, k == K_CHORUS ? 1 : k == K_BREAK ? 0.9 : 0.8, tone, [-0.45, 0.45, -0.2, 0.2][i]!);
  }

  // Arpeggio (AUD-06).
  if (k != K_VERSE || v || b > 3) {
    const step = (!k ? b < 4 ? 2 : 1 : k == K_VERSE && !v ? 2 : 1) * every;
    const velocity = !k ? b < 4 ? 0.5 : 0.6 : k == K_VERSE ? v ? 0.5 : 0.45 : k == K_CHORUS ? 0.62 : 0.8;
    const tone = !k ? 0.3 + 0.05 * b : k == K_VERSE ? 0.4 : k == K_CHORUS ? 0.6 : 0.25 + 0.09 * b;
    const base = place(wTonic + semis(root), 55);
    for (let s = 0; s < 16; s += step) {
      const rung = ARPS.charCodeAt(arpPattern * 16 + s) - 48;
      push(V_ARP, s, every, base + interval(root, 2 * (rung % 3) + 7 * Math.floor(rung / 3)), velocity * (s % 4 ? 0.8 : 1) * (0.94 + 0.12 * rnd()), tone, s / every & 1 ? 0.45 : -0.45);
    }
  }

  // Lead (AUD-07): choruses, and later verses' bars 4 to 7, quieter and darker.
  if (k == K_CHORUS) lead(b >> 1, b & 1, root, 0.9, leadTone, v ? 2 : 0);
  else if (k == K_VERSE && v && b > 3) lead(b < 6 ? 0 : 3, b & 1, root, 0.6, leadTone - 0.2, 0);

  // Ambience fly-bys (AUD-08): at most one in a 4-bar block, about one block in three.
  if (FEAT_AMBIENCE) {
    rngSeed(hashInts(seed, 0xf1b, n >> 2));
    if (rnd() < 0.35 && rndInt(0, 3) == (n & 3)) push(V_WHOOSH, rndInt(0, 15), rndInt(20, 34), 0, 0.5 + 0.5 * rnd(), rnd(), rnd() < 0.5 ? 1 : -1);
  }
  return energy;
}

/** DEV and tests: what the last bar() found. */
export function info(): number[] {
  return [kind, variant, barIn, wTonic, transpose, wm, nextKind, prevKind];
}
