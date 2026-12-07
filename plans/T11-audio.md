---
id: T11-audio
title: The radio
status: done
depends_on: [T00]
owns: [src/audio/**, tests/audio/**, plans/T11-audio.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/engine.ts, docs/original/behaviour.md]
budget: 6500
updated: 2026-12-07
---

# T11: the radio

## 1. Purpose

Five stations play, each its own kind of synthwave, synthesized as it plays: Sunset FM 88.8
(outrun), Obsidian 93.3 (darksynth), Velvet 97.1 (chillwave), Starport 101.5 (spacesynth) and
Plaza 104.3 (mallsoft). Tuning in lands in the middle of a song. The city pulses on the beat
whether or not the sound is on. And the sound costs the phone's CPU far less than the original's.

## 2. Context and orientation

Read first: `AGENTS.md` ("Web Audio", "Writing for the packer", "Vitest 5", "Playwright 1.64");
`architecture.md` R4, R6, §3.3 to §3.5, §3.9, §5.1 and D-09; `docs/original/behaviour.md` §2
(`AUD-01` to `AUD-17`: this plan cites those rules and does not copy them) and §5.

Read-only sources. The original's `C:\highsierralabs\Synthwave_City\src\audio\`: `song.ts` (the
composition and Sunset's tables, `:150-237`), `stations.ts` (the other four rows), `voices.ts` and
`mix.ts` (the sound), `player.ts` and `transport.ts` (the clock); and its `plans/T10-audio.md` §6,
A2 to A8 (levels, the click detector and its self-test, the live checks: the method this task
reuses). The earlier build's `C:\highsierralabs\Synthwave_City_html\src\audio\synth.ts`: stations as
character rows read with `charCodeAt`, one voice helper, a scheduler that skips past steps, a beat
from the audio clock, two stations in 1,606 packed bytes. Copy its style, not its music. The design
phase's `.tmp/perf-baseline/audiowrap.js` and `audio.mjs` (git-ignored, on disk) count nodes through
wrapped `create*` methods and read the audio thread's load with CDP `WebAudio.getRealtimeData`
(`renderCapacity`); start the cost script from them.

When this task starts, T00 has left `src/audio/index.ts` as a stub with the four exports, the
engine, the contracts, `scripts/lib/browser.mjs` and `npm run size`.

Terms. *Step*: a sixteenth. *Bar*: 16 steps. *Section*: 8 bars of one kind (intro, verse, chorus,
break). *Movement*: 6 to 8 sections in one key. *Station*: one row of the station table, a
composition style and a sound. *Cell*: a persistent tonal voice. *Channel*: a persistent noise
voice. *Hush*: cancel what is scheduled on every voice and fade it to zero.

Why a re-voicing: the original is about 21 kB packed against 5,500, and its run-time cost is a new
node graph per note (about 170 nodes a second in a chorus), two convolvers always running and a
mixer rebuilt on every station change (AUD-17). The design below answers both. It is the starting
point; a change to it goes in the Decision log with the measurement that justified it.

### 2.1 Files

| File | Holds | Imports |
|---|---|---|
| `src/audio/song.ts` | station table, shared tables, random numbers, the generator, transport maths | `contracts.ts` only; no Web Audio, so Vitest can load it |
| `src/audio/synth.ts` | the graph on any `BaseAudioContext`, voices, mix, station parameters, hush, `play` of one event | `song.ts`, `contracts.ts` |
| `src/audio/index.ts` | the live context, timer, the four exports, the beat update | the above, `engine.ts` |

`synth.ts` works on any `BaseAudioContext`, so test pages render it into an `OfflineAudioContext`
without a DEV hook in the product (the earlier build's decision).

### 2.2 The composition: tables and rules

- **Station table**: one string, one row per station in dial order, fields split by `|`, lists by
  `,`. Columns: bpm; scale (7 semitones); home keys; home progressions; lift progressions; the
  turnaround pair; colour rule (rich avoiding dominant sevenths, plain, rich with dominants); bass
  patterns (16 characters each, scale steps, `-` a rest); bass legato; arp rate; groove (four,
  drive, half, disco, lazy); swing; kick (from, to, tail, drop, length, click, drive); variants
  (snare, bass, pad, arp, lead); delay beats and feedback; chorus depth; tape cutoff and wow; duck
  depth; levels (kick, snare, bass, pad, arp, lead, sum). Values: AUD-10, `stations.ts`, and for
  Sunset `song.ts:150-237` and `mix.ts`. Lists are variable length: trimming a row edits the
  string, not the code.
- **Shared tables**, one string each: the first form and the four later forms, key moves, six arp
  patterns, seven call and six answer rhythms, lead step sizes. Everything else is rules in code.
- **Random numbers**: one small seeded generator, reseeded from (station seed, tag, index). Station
  seed: the city seed (`S`) for Sunset, a hash of (city seed, dial index) for the rest (AUD-10).
  Note-for-note identity is a non-goal (design §1.3): the original's rules and probabilities are
  kept, its random streams are not.
- **Bar n is a pure function of (station, city seed, n).** A movement's tonic and form are the
  first two draws of its stream, so finding the movement of bar n walks earlier movements drawing
  only those two; the full movement (progressions, colours, turnaround, bass and arp patterns, two
  motifs, answer shift, lead tone) is built only for the movement asked for and kept until another
  is. This is how a station keeps its place while not heard with nothing synthesized (AUD-13).
- **Events**: `bar(station, n)` writes into one module-level `Float64Array`, stride 8 (voice, step,
  length in steps, MIDI, velocity, tone, pan, glide; offsets and voice ids are exported `const`
  numbers), in step order, and sets module-level section kind, variant, chord and energy. No
  objects (AGENTS: property names ship).
- **Rules kept**: AUD-02 (forms, key moves, chorus progression choice, colour rules, break at half
  speed, turnaround, third chorus +2, energy table and its one-beat ease); AUD-03 (steps per groove,
  fills lift, drop and turn, break snare roll, hats, open hats, crash, riser); AUD-04 to AUD-07
  (bass by section with verse and chorus patterns and legato; pad voicing, triad at or above 57,
  colour at or above 65, two-bar chords; arp ladder and rates; lead call and answer walk, four
  phrases, snapping, slide); AUD-08 whoosh per 4-bar block; AUD-09 swing. If the generator's
  sub-budget (§2.6) is short, simplify in this order and record each in the fidelity table: one
  jitter value per step shared by all drums; drop the lead's no-repeated-note fix; syndrum pickups
  played as toms.

### 2.3 The voices: built once, played by automation

No node is created per note. Everything is built in the first `audioStart` and played by
scheduling `AudioParam` automation, which is what AUD-17 and design §3.9 ask for.

- **Cell**, one builder for all: oscillator A and oscillator B, into one filter, one amp gain and
  a panner where needed; B also feeds A's frequency through an FM gain. A note sets both
  frequencies (`setValueAtTime`, or a ramp for a slide), then the filter and amp envelopes with
  `setTargetAtTime`, which starts from the parameter's current value, so a retrigger over a sounding
  tail cannot jump. A variant (AUD-11: bass saw, grit, pluck, round; pad saw, dark, glass, keys; arp
  pluck, square, bell, mallet; lead saw, square, flute, muted) is a row of numbers in one string,
  one character per value: wave A, wave B, ratio and level of B, FM index and decay, filter Q, cutoff
  floor, sweep, fall, attack, release, vibrato rate and depth. FM variants use B as modulator with
  level 0; the others use B as a second voice with FM 0.
- **Cells**: bass 1; lead 1 (one shared vibrato LFO into both detunes, depth automated per note);
  arp 2, alternating per note and panned -0.45 and +0.45, which is AUD-06's pan and lets each note
  ring under the next; pad 8, two banks of four chord tones with AUD-05's pans, alternating per
  chord, so a chord's release rings under the next; drum body 1 (snare body: triangle with B as the
  sine overtone; toms with their pitch drop; when a tom and a snare share a step, the tom wins).
- **Kick**: a sine with the station's pitch drop and envelope, into a drive stage with a fixed tanh
  curve between a pre-gain `drive` and a post-gain `1 / tanh(drive)`, so a station changes two
  gains, never a curve. Its click and the tom skin play on the perc channel.
- **Channels**: one looping 2 s noise buffer, filled from the seeded generator (renders repeat bit
  for bit), feeds every channel (filter, gain, panner where needed): closed hat (+0.18), open hat
  (-0.18), snare (filter and envelope per variant: gated, soft, clap), crash, riser, perc (filter
  frequency set per hit), whoosh and bed (both `FEAT_AMBIENCE`; the bed is a low-pass channel with
  one slow LFO on its cutoff), tuning (wired to the master, not the music, so it sounds during a
  hush). A retrigger chokes the channel's previous hit, as a real hat does.
- **Gated room** (AUD-12) is the snare channel's envelope: attack, drop to about 0.35 x tone, hold
  to 0.25 s, cut with a time constant of 8 ms; plus a send to the reverb. No convolver.
- **Polyphony** is capped by construction: 13 cells, the kick and at most 9 channels. Nothing is
  stolen; AUD-11's drop rules at 64 and 88 voices are not needed.

### 2.4 The mix

AUD-12's buses and levels are the starting values: kick .56 through the drive, snare .38, hats .2,
perc .3, bass .3, pad .165 through a high-pass at 150 Hz and one chorus delay (one LFO, depth per
station), arp .32, lead .25. **Side-chain**: each kick (at most one per 0.2 s) moves the bass, pad
and arp duck gains directly with `setTargetAtTime` (down by AUD-12's per-bus amount times the
station's duck in 6 ms, held 35 ms, back with 90 ms); no `ConstantSourceNode`. **One reverb**: a
`ConvolverNode` with one 1.5 s stereo impulse in AUD-12's shape (12 ms pre-delay, corner falling
from 9 to 1.5 kHz, 60 dB over its length), made once and never rebuilt; a station's hall length
becomes its send level. **Ping-pong delay**: low-pass 3.2 kHz, left delay, feedback, right delay,
feedback, panned hard, return .5, time `delayBeats x 60 / bpm` set at a switch. **Tape** (a delay
wobbled by one LFO, then a low-pass) for Velvet and Plaza, under `FEAT_VARIANTS`. **Master**:
premaster (.7 x station sum), high-pass 28 Hz, compressor (AUD-12's settings), trim, soft clamp
(ceiling .49), volume, destination. The volume is fixed at .49, the original's stored default .7
squared; the original has no control for it either (AUD-16).

### 2.5 Clock, switch and beat

- `startTime = currentTime + 0.15`, once. Every station counts from it at its own bpm:
  `beat = (t - startTime) x bpm / 60`.
- A 25 ms timer schedules every step that starts before `max(currentTime, quietUntil) + 0.2` s:
  the original's 0.2 s rather than AGENTS' "about 100 ms", because a phone's main thread stalls past
  75 ms at start-up and on a tier change, and the hush, not the lookahead, decides how soon a switch
  is heard. A step already past is dropped, except a pad chord with at least one beat left, which
  starts now, shortened.
- Switch while playing: hush at now (time constant 12 ms), `quietUntil = now + 0.45`, set the new
  station's parameters, restart the cursor at the start of the bar in progress at `quietUntil` on the
  new station's clock; the late-pad rule brings the chord in at once. Tuning noise plays unless
  suspended or hidden. No node, buffer or curve is made.
- Beat (AUD-14, exactly), from an update registered with `addUpdate`, only while the context is
  `running` (muted is running): `heard = smoothed(currentTime) - min(outputLatency, 0.3)`, the
  smoother carrying `currentTime` forward by the wall clock at most 50 ms and never backwards;
  `beat = max(0, (heard - startTime) x bpm / 60)`; energy is the station's eased bar energy at that
  beat. Both go to the engine's packing function (§4), the one its loop clock uses with
  `time / 4096 x 7168` and energy 1 when there is no sound. `outputLatency` is missing in some
  engines [M]: then use 0, never `NaN`.
- Start: the iPhone line (AUD-15) before `new AudioContext`; fade in with time constant .6 from the
  first beat. Hidden: stop the timer, fade out (12 ms), suspend 70 ms later. Shown: resume, fade in
  (.08), restart the timer; the audio clock stopped, so nothing is late.

### 2.6 Bytes inside the module

Starting split [I], checked with `npm run size -- audio` as each part lands: transport, scheduler,
exports and beat 700; generator 2,250 (structure 700, drums 600, bass, pad and arp 400, lead 450,
ambience 100); station and shared tables 600; voices 1,300; mix 650. Total 5,500.

## 3. Scope

Owned: `src/audio/**`, `tests/audio/**`. Read-only: everything else, including both neighbouring
builds and `.tmp/perf-baseline/`.

Features answered for: `AUD-01` to `AUD-17` (`docs/original/behaviour.md` §2): the transport, the
song generator and its sections, drums, bass, pads, arpeggio, lead, the station table, the
voices, the mix, stations that keep their place, the beat signal, mute and suspend, and the
iPhone silent-switch line.

The radio is second in line for bytes (R4), and the original's audio is about 21 kB packed against
a budget of 5,500, so this is a re-voicing, not a port (design D-09): the stations stay five
styles of one generator, with the original's tempos, scales, progressions and pattern rules as
compact tables; voices are fewer and long-lived (noise voices with scheduled envelopes, one
persistent pad voice per chord tone in each of two alternating banks); one short reverb is shared;
the gated room is an envelope. Run-time cost is a goal of its own: audio nodes created per second
and the audio thread's load are measured against the original's (`npm run measure`).

Non-goals: note-for-note identity with the original (design §1.3); a volume control; any UI.

Optional, first to go, in order (this is R4's radio ladder), each a real cut point:

1. `AUD-08` ambience (`FEAT_AMBIENCE`). Off: no whoosh events are generated, and the whoosh and bed
   channels and the bed's LFO are not built. The tuning noise stays.
2. `AUD-09` swing (`FEAT_SWING`). Off: Plaza plays straight; the swing column is not read.
3. Per-station instrument variants (`FEAT_VARIANTS`). Off: every station plays Sunset's voices
   (saw bass, saw pad, pluck arp, saw lead, gated snare), the FM gains and the tape stage are not
   built, and the variant string holds one row per instrument. Stations still differ in tempo,
   scale, keys, progressions, groove, patterns, swing, kick tuning, delay, chorus depth and levels.
4. Five stations to three (`FEAT_STATIONS5`). Off: the table holds Sunset, Obsidian and Velvet
   (the widest spread: 105 minor, 112 Phrygian, 84 major half time), `STATIONS` is 3, and the disco
   and lazy grooves' code is inside `if (FEAT_STATIONS5)`.

## 4. Interfaces

**Consumes**, which T00 should check its contracts against:

- `src/engine.ts`: `addUpdate(fn)`; updates run after the engine's clock has written the default
  beat (design §3.5).
- One beat-packing function for both sources, exported by the engine, taking `(beat, energy)` and
  writing F's beat slots as AUD-14 defines them; the engine's loop clock calls it too. If T00
  exports only the slot offsets instead, T11 packs with the same formula and a test in
  `tests/audio/` pins the two equal; one function is preferred, because then one place decides.
- `src/contracts.ts`: `F` and its beat slots; `S` offsets for sound (muted), station and seed;
  `BPM0` (105) and the loop length (4096 s); `STATIONS` (5, or 3 with `FEAT_STATIONS5` off); `DEV`,
  `FEAT_AMBIENCE`, `FEAT_SWING`, `FEAT_VARIANTS`, `FEAT_STATIONS5`.
- Nothing else: no `gl.ts`, plan or layer (design §3.3).

Three wording points for T00, because every layer reads them: AUD-14's third value is
`floor(beat) mod 16`, beats over four bars, not sixteenth steps, while T00 §4 calls the slot "step";
the raw beat count in the time vector grows without bound (a 120 bpm station passes 100,000 beats
in 14 h, and a float32 fraction coarsens), so if it stays it should be written modulo 64, a
multiple of 16; F's station slot is assumed to be copied from `S` by the engine, and T11 does not
write it.

**Provides**, in `src/audio/index.ts`, the stub's signatures unchanged:

- `audioStart(): void`. Called inside a gesture (T13's ENTER). First call: the iPhone line, the
  context, the whole graph, `startTime`, the beat update, the timer, the station and mute read from
  `S`. Later calls resume a suspended context. Never makes a second context.
- `audioMute(on: boolean): void`. Volume to 0 or .49 with time constant 30 ms; the music and the
  beat keep running. Before start: remembered.
- `audioStation(i: number): void`, `0 <= i < STATIONS`. Playing: the switch of §2.5. Before start:
  remembered, no sound. The same station again: nothing.
- `audioHidden(hidden: boolean): void`. Suspend or resume as in §2.5. Before start: nothing.
- F's beat slots while the context runs; otherwise the engine's clock stands.

T13 calls all four and writes `S`. T11 reads `S` for the city seed at each station build. A seed
changed live would reach the music only at the next switch; the original reloads (APP-10), and T13
should too. T11 needs no station names; the menu (T13) and the billboards (T10) do, in dial order,
first three with `FEAT_STATIONS5` off. Where that text lives is for T00 and the orchestrator.

## 5. Plan of work

**M1. Persistent voices, proven before anything is composed.** Goal: show that voices built once
and played by automation are click-free and much cheaper than the original, in three engines,
before 2 kB of generator rests on them. Work: `synth.ts` (cell, kick, channels, reverb, delay,
master) driven by a fixed test pattern: four on the floor, sixteenth bass at hashed pitches with
overlapping releases, a chord change every bar across the two banks, a sixteenth arp, a lead with
slides, open hats choked by closed ones. `tests/audio/browser/render.mjs` bundles a test page with
esbuild (the defines of `scripts/build`), renders offline in Chromium on the GPU flags, writes WAVs
to `shots/T11/` and prints peak, RMS, bands and a click count per stem (the original T10's A3, A5).
`tests/audio/browser/cost.mjs` counts created nodes and automation calls (from `audiowrap.js`) and
times offline renders. Baseline: a scratch driver in `.tmp/T11/orig/` bundles the original's
`song.ts`, `mix.ts` and `voices.ts` (read in place, output to `.tmp`) and renders the same 64 bars
of Sunset, scheduling each bar at an `OfflineAudioContext.suspend` point so its nodes are made as
they would be live, not all up front. Probe, offline in Chromium, Firefox and WebKit: a hush
(`cancelScheduledValues` then `setTargetAtTime`) in the middle of a tail; events inserted out of
time order; a retrigger over a tail. Proof, written into this plan: 0 nodes created after the
graph is built; 0 clicks per stem with the detector shown catching a cut at 0.4 of the local peak;
render time against the original's; the probe's results per engine. Fallback, per voice that
clicks or that an engine mishandles: a new oscillator and amp gain per note (2 nodes; filter and
panner stay persistent), counted in the churn figure and logged.

**M2. The generator.** Goal: the five styles as tables and rules (§2.2). Work: `song.ts` and
`tests/audio/song.test.ts`, `tests/audio/transport.test.ts`. Proof: the unit tests of §6 pass,
each shown failing once; `render.mjs --score` writes `shots/T11/score-<station>.txt` (per bar:
section, chord, kicks, snares, hats, lead notes, energy) for bars 0 to 255, read against AUD-02
to AUD-07 and the notes written here.

**M3. The live radio.** Goal: the four exports and the beat in a real page. Work: `index.ts`;
`tests/audio/browser/live.mjs` boots the engine on a canvas from `file://`, starts the sound with a
real Playwright click (not `--autoplay-policy`), and records F's beat slots, the wrapper's counts
and the context state. Proof: the live checks of §6 in Chromium on the GPU, then Firefox and
WebKit.

**M4. Five stations' sound.** Goal: each station sounds as AUD-10 describes, at even levels. Work:
the variant rows, kick tunings, delay, chorus, tape and level columns; renders of every station.
Proof: the sound checks of §6 for all five stations; the WAVs in `shots/T11/`.

**M5. The cut points.** Goal: each switch of §3 is real. Work: build with each switch off in turn
and with all four off (the build's switch option from T00; ask if it has none). Proof: each
variant typechecks, passes the unit tests that apply, renders every station it has without error
and within the level limits; `npm run size -- audio` per variant, with the bytes each switch saves,
in this plan for T16.

**M6. Measure and close.** `npm run size -- audio`, `cost.mjs` live in Chromium (nodes, automation,
`renderCapacity` per station), the fidelity table, Outcomes, `npm run check:task -- T11`.

## 6. Validation and acceptance

```
npx vitest run tests/audio                     # unit tests
npm run size -- audio                          # <= 5,500 with every switch on
node tests/audio/browser/render.mjs --station all --start 0 --bars 64      # and --start 192
node tests/audio/browser/cost.mjs              # nodes, automation, render time, renderCapacity
node tests/audio/browser/live.mjs --engine chromium     # then firefox, webkit
npm run check:task -- T11
```

**Unit tests** (`tests/audio/`, node environment): the same (seed, station, bar) gives the same
events and another station or seed gives others; bars are 16 steps and sections 8 bars, forms come
from the form table and the first movement's form is fixed; per-bar energy equals AUD-02's table and
eases over the first beat; the third chorus of a movement sounds 2 semitones up; every melodic
pitch class lies in the section's scale; bass at or above 33, pad triad at or above 57, colour at or
above 65, arp at or above 55, lead tonic at or above 65; velocities in 0 to 1; kicks per bar by
groove (four 4, half 2, lazy 3) and none in a break; snares on the groove's steps; sixteenth hats in
choruses, eighths for half and lazy; lead only in choruses and in later verses' bars 4 to 7; arp
silent in the first verse's bars 0 to 3; swing moves only Plaza's off-beat eighths; transport: beat
at time t per station, the bar in progress at `quietUntil`, past steps dropped except a pad with a
beat left; the clock smoother never runs backwards and carries at most 50 ms; the loop clock gives
7168 beats per 4096 s.

**Sound** (`render.mjs`, 48 kHz, each station, bars 0 to 63 and 192 to 255, the second across a
key change): peak before the volume stage at or under -6.0 dBFS (so about -12 dBFS as shipped);
RMS within 1.5 dB of Sunset FM's; 0 clicks per stem (bass, pad, arp, lead, drums) with the detector's
self-test passing; every kick found, onsets within 0.5 ms of a constant offset, tempo within
0.01 bpm; kick and bass stems each with at least 10 % of their energy above 150 Hz (a phone
speaker's floor [I]); no `NaN`, no silent bar outside an intro or break by design.

**Cost** (`cost.mjs`; the targets are starting values [I], never loosened without a Decision log
entry): nodes created by the first `audioStart` at most 160; **nodes created after that: 0**,
over 60 s live including one switch round the dial (the original: about 170 a second); one
`ConvolverNode` with at most 1.5 s x 2 channels; no `ConstantSourceNode`; at most 32 oscillators;
automation calls per second recorded (expected 150 to 400); offline render of 64 bars of Sunset at
most half the original's wall time, same run, median of 3; `renderCapacity` p50 and max per station
recorded, for R6 and T14 (the original's figure is still being measured).

**Live** (`live.mjs`): before `audioStart`, `audioStation` and `audioMute` make no `AudioContext`;
a real click reaches `running` within 400 ms; for 10 s the beat rises at the station's bpm (within
0.05), never backwards, and `.z` equals `floor(beat) mod 16` of an independent
`(currentTime - startTime) x bpm / 60` within one frame plus 50 ms; never started, the beat is the
loop clock at 105 bpm; muted, the volume is 0 and the beat and scheduling go on; five switches round
the dial make 0 nodes and 0 buffers, the beat continues at the new bpm, the bar heard equals the
station's bar at that time (place kept), the tuning noise is scheduled once, and the engine's frame
count keeps rising (the world is not rebuilt); hidden, the context is `suspended` within 200 ms and
no automation is scheduled for 3 s; shown, the first scheduled time is at or after `currentTime`
and the first 100 ms schedule no more than twice a normal 100 ms; no console error or warning. In
Firefox and WebKit the same, noting any check a headless engine cannot run.

**Fidelity** (end state: `kept`, `simplified` with how, or `cut` with why and its cost):

| Id | Feature | Planned | End state |
|---|---|---|---|
| AUD-01 | Transport and scheduler | kept: 25 ms, 0.2 s ahead, late steps dropped, late pad | kept: 25 ms timer, 0.2 s ahead of max(now, quiet), late steps dropped, late pad starts now, shortened (transport tests) |
| AUD-02 | Song structure | kept (rules; own random streams) | kept: forms, key moves, chorus choice, colours, half-speed break, turnaround, third chorus +2, energy table and its ease (unit tests, scores); own random streams |
| AUD-03 | Drums generator | kept; §2.2's simplifications only if short | kept; none of the listed simplifications taken; the hats lose their +-0.18 pans (one hat channel) |
| AUD-04 | Bass line | kept | kept (scores; unit tests: in scale, at or above 33) |
| AUD-05 | Pads | kept; two persistent banks | kept: two persistent banks of four, pans -0.45 0.45 -0.2 0.2, a long chord on the even bar |
| AUD-06 | Arpeggio | kept; two alternating cells | kept: two alternating cells at -0.45 and +0.45 |
| AUD-07 | Lead | kept | kept, slides included |
| AUD-08 | Ambience fly-bys and bed | simplified bed (one channel, one LFO); first to go | simplified: the bed is white noise low-passed at 240 Hz with one LFO (no brown noise, no 850 Hz band); whoosh kept; behind FEAT_AMBIENCE (saves 178 bytes) |
| AUD-09 | Swing | kept; second to go | kept, Plaza only; behind FEAT_SWING (saves 16 bytes) |
| AUD-10 | Five stations | kept, hall length as send level; third and fourth to go | kept: the original tables, hall length as reverb send; variants behind FEAT_VARIANTS (saves 282), stations 4 and 5 behind FEAT_STATIONS5 (saves 186) |
| AUD-11 | Voices | simplified: two oscillators a cell (bass loses its second saw, glass its second triangle, flute its breath, keys its tine); tuning whistle cut | simplified: two oscillators a cell (bass loses a saw, glass its octave sine, flute its breath, keys its tine, leads their third oscillator); a new sine per kick; tuning whistle cut, tuning noise kept |
| AUD-12 | Mix bus | simplified: one 1.5 s convolver, gated room as envelope, direct duck, one chorus delay | simplified: one 1.5 s convolver, gated room as the snare envelope, direct duck, one chorus delay, no bass drive, no high shelf, a tanh soft clamp |
| AUD-13 | Stations keep broadcasting | kept, no mixer rebuild | kept: shared start time, the bar in progress at the quiet time, no mixer rebuild (live: five switches make no node but the kicks) |
| AUD-14 | Beat signal | kept exactly | kept exactly through the engine beat() (live: 0 backward steps, .y matches, lag one frame plus output latency) |
| AUD-15 | iPhone silent switch | kept, untestable here | kept: the assignment runs before the AudioContext in the DEV page and in the packed file (Chromium, Firefox); the silent switch itself is untestable here |
| AUD-16 | Start, mute, volume, suspend | kept; volume fixed at .49 | kept: volume fixed at 0.49 x 0.49, mute, hide and show with fades (live checks) |
| AUD-17 | Run-time cost | the goal: 0 nodes a second, one convolver | node churn 1.2 to 3.3 a second (kicks) against 52 to 147 (2.2 to 3.0 %); one convolver; audio-thread load about the original's (Surprises) |

**Human checks.** Nobody will listen to this before the operator does: every check above measures
signals, not music. The operator's ear decides, at the phone checkpoint (design §6.3) and at the end:

- H-T11-1: each station's 60 s WAV in `shots/T11/` and the live page. Does each sound like its genre
  and like the original's station? (The original can be heard beside it.)
- H-T11-2: clicks, zipper noise or pops on headphones, above all at retriggers, switches, mute and
  hide and show.
- H-T11-3: level and balance against the original at its default volume.
- H-T11-4: a phone speaker: are the kick and the bass there?
- H-T11-5: on the phone, does the city's pulse land on the kick?
- H-T11-6: the iPhone silent switch. No iPhone is available; it stays unverified.

## 7. Idempotence and recovery

Every script is safe to re-run. Renders are deterministic: the noise and every random choice come
from the seeded generator, so the same command writes the same WAV. `.tmp/T11/` and `shots/T11/`
are disposable; nothing outside this folder is written, and the original is only read. The browser
scripts use a throwaway profile under `.tmp/T11/`, start no server, and close every browser they
open; check none is left before reporting. If a milestone's approach fails its proof, the earlier
milestones still stand: `song.ts` does not depend on how `synth.ts` voices it, and M1's fallback is
per voice.

## 8. Progress

- [x] 2026-12-06 Started. Sections 2 and 4 checked against the files T00 built (below, Decision log).
- [x] 2026-12-06 M1. `synth.ts` (graph, cells, kick, noise channels, reverb, delay, master,
  scheduler), checked on the real generator rather than a fixed pattern (Decision log).
  `tests/audio/browser/render.mjs` (+ `page.js`, `analyse.js`, `count.js`, `lib.mjs`), `cost.mjs`,
  and the baseline driver `.tmp/T11/orig/entry.js` (the original's sources at 9e8f90c). Evidence:
  Chromium, Sunset bars 0-15: peak -7.71 dBFS, 0 clicks, NaN 0, nodes built 145 (31 oscillators,
  one 2 x 1.5 s convolver), **0 created after build**. Firefox, same render: peak -7.74, 0 clicks
  (its `OfflineAudioContext` has no `suspend`; the page schedules everything up front there).
  Stems of the first chorus (bars 24-31): 0 clicks on every stem. Detector self-test: cuts at 0.8,
  0.4, 0.2, 0.1 of the local peak seen on pad, bass, lead; on the arp only at 0.8. Engine probe
  (hush in a tail, events inserted out of order, retrigger over a tail): 0 clicks and the expected
  levels in Chromium and Firefox, identical numbers; WebKit has no Web Audio here (Surprises).
  Cost: 0 nodes a second against the original's 131.1 (offline, same 64 bars), automation 199
  calls a second against 141; offline render time 0.91 of the original's (Surprises, Decision log).
- [x] 2026-12-06 M2. `song.ts`; `tests/audio/song.test.ts` (9 tests) and `transport.test.ts`
  (5 tests): 14 pass. Each was seen failing: `.tmp/T11/sabotage.mjs` breaks the code twelve ways and
  ten were caught at once; the eleventh (walk stash not reset on a station change) after a test
  was added; the twelfth (a switch restarting at bar 0) changes no event, only work done, and is
  not caught. Scores for bars 0-255 of each station in `shots/T11/score-<station>.txt`: forms,
  key moves at movement boundaries, the third chorus +2, fills, risers, the lead's call and answer
  read as AUD-02 to AUD-07 say.
- [x] 2026-12-06 M3. `index.ts`; `tests/audio/browser/live.mjs` (+ `live-page.js`: the real engine
  on a canvas, the radio, a real Playwright click). Chromium and Firefox: ALL PASS. Chromium: loop
  clock 105.31 bpm before start; no AudioContext from `audioStation`/`audioMute` before start;
  click to `running` 89.8 ms; **R9: `type=playback then AudioContext`** (fake
  `navigator.audioSession` set before the page runs); 145 nodes at start; beat 104.971 bpm over
  10 s, 0 backward steps; F lags the audio clock 32.9 to 50.7 ms with outputLatency 40 ms; `.y`
  equals floor(beat) mod 16, 0 mismatches; muted: volume 0, 104.7 bpm, scheduling continues;
  five switches round the dial at 112, 84, 120, 78, 105 bpm with 0 nodes and 0 buffers made and
  frames +1670; hidden: suspended in 77 ms, 0 automation calls in 3 s; shown: 6 events in the
  first 100 ms against 4.2 normally; no console error or warning. Firefox: the same, click to
  running 82 ms, lag 15 to 33 ms with outputLatency 22 ms. WebKit: no Web Audio in this build.
- [x] 2026-12-06 M4. Levels from stems against the original's balance (snare +6 dB, lead +2.4,
  kick +2, Obsidian's bass level 0.55 to 1 and grit +5 dB, because its bass drive is not built).
  `render.mjs --station all`, bars 0-63 / 192-255, peak before the volume stage and RMS (dBFS):
  Sunset -7.82 / -7.97, -18.70 / -18.70; Obsidian -8.12 / -8.03, -18.74 / -18.65; Velvet -7.91 /
  -7.98, -18.99 / -19.29; Starport -7.92 / -7.92, -19.21 / -19.96; Plaza -7.85 / -7.82, -19.09 /
  -18.80. 0 clicks, NaN 0 everywhere. Stems of the first chorus, all stations: 0 clicks on every
  stem; kick 11.4 to 15.5 % and bass 13.5 to 35 % of energy above 150 Hz. No silent bar: intro
  bars 0-3 at -25 to -27 dBFS, every later bar -22 or louder. Kick timing (`--timing`, bars 8-39):
  tempo 105.0001, 112.0000, 83.9997, 120.0001, 78.0011 bpm; constant offset 12.3 ms (compressor
  lookahead and the tape delay); spread +-0.04 ms on Sunset, Obsidian, Starport after the kick
  change (Decision log), +-1.6 ms Velvet and +-4.2 ms Plaza (Surprises); kicks found 96/96, 87/106,
  48/49, 94/98, 72/73 (the onset finder needs 80 ms of near silence, so a kick two steps after
  another is not found). WAVs: `shots/T11/<station>.wav`, 60 s each from bar 0, at the level
  before the volume stage (6 dB louder than shipped).
- [x] 2026-12-06 M5. Every switch is a real cut point: `render.mjs --off X --station all` (bars
  16-31) for each switch and all four together: every station it has renders with peak -7.5 to
  -8.1 dBFS, RMS within 1.12 dB of Sunset's, 0 clicks, no NaN, no page error; with FEAT_AMBIENCE
  off the bed, its LFO, the whoosh channel and its panner are not built (136 nodes); with
  FEAT_VARIANTS off 126 nodes (no FM gains, no tape) and every station plays Sunset's voices and
  gated snare; with FEAT_STATIONS5 off three stations. Bytes per switch: Outcomes.
- [x] 2026-12-06 M6. `cost.mjs --station all`; `live.mjs` in Chromium (with `renderCapacity`)
  and Firefox, ALL PASS after the kick change; the packed product (`npm run build`, 16,010 bytes)
  opened from disk and clicked: `type=playback` then `AudioContext`, state `running`, no error,
  in Chromium and Firefox; `npm run check:task -- T11`: PASS (typecheck 0 errors, 14 tests, 0
  import violations, plan 0 problems). Fidelity table filled. **Open: bytes 6,482 against 5,500
  and the render-time target** (Outcomes); status stays `in-progress` until the orchestrator
  decides.
- [x] 2026-12-07 review round 1, finding 6 (`.tmp/review/r1-findings.md`), confirmed and fixed:
  a station change sought to the bar in progress, so in the second bar of a two-bar pad chord
  (started on the even bar) no chord came in until the next change of chord. The original does
  the same (`player.ts` tune(): `createScheduler(song, bar in progress)`; its scheduler never
  looks back a bar), although its own comment there and AUD-13 say the late-pad rule supplies
  the chord at once. `seek()` (`src/audio/synth.ts`) now goes to the even bar at or before the
  time (`& -2`); everything else of that bar is past and dropped as before, and the two-bar
  chord comes in shortened. New test in `tests/audio/transport.test.ts` (64 quiet times in bars
  24 to 39, station 0, seed 1984: every pad with a beat left still to ring is emitted at the
  quiet time): failed before (quiet 75.647 s: 0 of 4), passes. Bytes (`npm run size -- audio`,
  back to back): file 70,930 before and after; marginal +2 to +10 (noise of the shared context;
  the `/ 8) * 32` form cost +16 in the file and was not kept).

- [x] 2026-12-07 (orchestrator, review round 2, finding 5) `audioStart` asked a context to resume
  only when one already existed; a context made inside the gesture that still starts suspended
  (Safari can) stayed silent until the next gesture. It now calls `resume()` on the new context too,
  in the same gesture. `npm run check:task -- T11` PASS; the app's input scenario (ENTER makes one
  context, running, session set to playback first) is run with the next whole-file check.

- [x] 2026-12-07 (review round 3, finding 3, executor for the orchestrator) M within the first 150 ms
  after ENTER was undone by the start-up fade-in still due at `startTime`. Seen in
  `tests/app/e-review3.input.mjs` on the packed file (Chromium): M at audio time 0.021 s left the
  output gain at 0.1849 after 1 s (the menu said Sound Off); with the sound stored off, M (unmute)
  at 0.051 s left 0.0559. `volume()` now calls `cancelScheduledValues(now)` before its
  `setTargetAtTime`, so a mute, unmute, hide or show wins over anything scheduled for later:
  0.0000 and 0.2401 after the fix. Bytes, the release, taken out of the final tree: -8 max / +8
  quick.

## 9. Surprises and discoveries

- **Playwright's WebKit on this machine has no Web Audio at all** [O]: `AudioContext`,
  `OfflineAudioContext`, `BaseAudioContext`, `AudioParam` are all `undefined` (WebKit 27.2, user
  agent "Macintosh"). No WebKit check of the radio can run here; real Safari has Web Audio. In this
  WebKit `audioStart()` would throw a `ReferenceError` from a click; nothing defends against it
  (design 5.5 lists no such case) and `smoke` does not click.
- **Firefox's `OfflineAudioContext` has no `suspend()`** [O]: the test page schedules the whole
  render up front there; the result matched Chromium's within 0.04 dB.
- **Persistent voices cost the audio thread about what the original's churn costs** [O]. With no
  note at all, the graph takes 4.0 s of a 6.5 s offline render of 32 bars; 13 oscillators are
  0.9 s of it, the convolver about 1.4 s once it has input. Offline render time, same 64 bars,
  this build against the original: Sunset 0.93, Obsidian 0.97, Velvet 0.82, Starport 0.97, Plaza
  1.13 (`cost.mjs`). Live `renderCapacity` p50 by station 0.101, 0.100, 0.087, 0.097, 0.087 (max
  0.120 to 0.131), the original's 0.08 to 0.13 (`docs/original/perf-baseline.md` 6); measured
  with sibling agents running, so a comparison of load only, not a timing.
- **A persistent kick oscillator starts every kick at a different phase** [O]: onsets spread
  +-0.4 to +-4.8 ms around the schedule and each kick's first cycle differed. A new sine per kick
  brought the spread to +-0.04 ms (Decision log).
- **Velvet's and Plaza's kick onsets still spread +-1.6 and +-4.2 ms** [O]: the outliers are kicks
  at other velocities (0.85 on the half and lazy grooves' later kicks); with their weak beater
  click and the tanh drive, the onset finder's 20 % crossing moves by a half cycle. The schedule is
  sample-exact (tempo within 0.0011 bpm). The finder also misses a kick two steps after another
  (it needs 80 ms near silence): 87 of 106 on Obsidian.
- **Rewriting code for repetition saved nothing** [O]: merging two helpers moved the deflated audio
  part from 6,907 to 6,910 bytes. The tables are about 670 of it (station rows 450, variant rows
  216); the rest is the generator's rules and the voices.
- Chromium reported `outputLatency` 0 in one headless run and 40 ms in another [O]; the beat
  subtracts whatever it reports.
- The packed file opened in Firefox logs "This page is in Quirks Mode" (the container has no
  doctype; T00's) [O].

## 10. Decision log

- 2026-12-06 **Plan checked against the foundation as built.** The files agree with §4: the engine
  exports one packing function `beat(b, energy)` (`src/engine.ts`), which wraps the beat at
  `BEATS_PER_LOOP` (7168, a multiple of 64 and 16, so the wrap is seamless) and writes `uTime.z` as
  beats modulo 64 and `uBeat.y` as `floor(beat) mod 16`; T11 calls it from its update and needs no
  pinning test. The engine copies `S[S_STATION]` into `uBeat.w`; T11 does not write it.
  `addUpdate(fn(dt, time))` gets the engine time, which the clock smoother uses as its wall clock
  (no `performance.now`). Station names live in `STATION_TABLE` in `src/contracts.ts` (T00), so
  T11's own table carries no names. `STATIONS` is 5; T11 computes `FEAT_STATIONS5 ? STATIONS : 3`.
  Random numbers: `src/rand.ts` (`hashInts`, `rngSeed`, `rnd`, `rndInt`), not a private generator.
  The build's switch option is `--off FEAT_X` on `build`, `size` and `shot`, and the test pages use
  `scripts/lib/bundle.mjs`'s `bundle({ off })`, so M5 needs nothing from T00.
- 2026-12-06 `navigator.audioSession` is not in TypeScript's DOM library. `src/audio/index.ts`
  declares it as an optional `Navigator` member (`declare global`), so the R9 line typechecks
  without a cast.
- 2026-12-06 M1 was proven on the real generator, not a fixed test pattern: the generator was
  written alongside, and rendering it exercises every voice, retrigger and chord change the pattern
  would have, at the real density.
- 2026-12-06 **The kick takes M1's fallback: a new oscillator and envelope gain per kick** (2 nodes,
  disconnected on `ended`), into the persistent drive stage; the hush silences the latest kick. Why:
  the persistent oscillator gave every kick a different start phase (Surprises). Cost: 1.2 to 3.3
  nodes a second by station, 2.2 to 3.0 % of the original's; R6 row (d) asks for at most 25 %.
  §6 "Cost" therefore reads "after the first `audioStart`: only the kicks, 2 nodes each"; the
  render and live checks count exactly that.
- 2026-12-06 Voices as built (§2.3 changed in these points): one hat channel for closed and open
  hats (a closed hat chokes an open one), without the +-0.18 pans; the snare's noise is one
  band-pass per variant (gated 2.6 kHz Q 0.5, soft 3.4 kHz, clap 1.2 kHz Q 1.1) with the gated
  room as its envelope (hit, drop to a hold of 0.6 x tone, cut at 0.25 s); snare body and toms
  share the body cell (a triangle and a sine at 1.5 x, sliding down 5 or 7 semitones). A cell
  variant is 18 one-character columns; every time constant is c x c / 2000 s. The master's soft
  clamp is `0.49 tanh(x / 0.49)` through the kick's tanh curve (one curve, no second shaper
  shape); the original's is linear to 0.36. The reverb impulse falls 60 dB over 1.5 s and the
  convolver normalises it (its default).
- 2026-12-06 A switch applies the new station's sound (wave types, Q, detune, delay time, levels)
  when the first note of the new station is scheduled, 0.25 s after the hush at the earliest, so no
  wave type changes under a sounding voice. `begin()` resets the quiet time.
- 2026-12-06 Levels set in M4 from the stems (Progress). Obsidian's bass level 0.55 became 1: the
  original's value compensated a bass drive stage this build does not have.
- 2026-12-06 **Offline render time: the target "at most half the original's" is not met** (0.82 to
  1.13) and is left as measured, not loosened: the persistent graph runs whether or not it sounds.
  The lever, if T14 wants one: fewer always-running oscillators (one pad bank of four voice-led
  cells instead of two banks saves 8 oscillators, 4 filters and 4 gains; measured, 13 oscillators
  were 22 % of the idle cost). Not taken: it changes how chords move (AUD-05).
- 2026-12-06 The unit tests run with every switch on (Vitest reads `src/features.ts`); each cut
  variant is proven by bundling it (`--off`) and rendering every station it has (M5), not by the
  unit tests.
- 2026-12-06 **Bytes: 6,482 against 5,500, over by 982 with every switch on; 5,840 with all four
  off.** Every ladder rung is behind its switch and measured (Outcomes). No further cut is taken
  here: the next ones would be features §3 does not list, and AGENTS.md says to report the
  measured bytes for the orchestrator to rebalance.

- 2026-12-06 (orchestrator, closing the task): **budget raised from 5,500 to 6,500, provisionally.**
  Measured 6,482; 5,840 with all four switches off; restructuring saved nothing. With wave 1
  landed the file is 16,010 bytes and the remaining budgets sum to about 45,400, so the audio fits
  today. The radio is second in line for bytes (R4): if the assembled file needs room for the
  picture, T16 turns this plan's switches off in order and, if that is not enough, asks for
  further rungs here (two pad voices instead of four, three stations to two, the lead). Design
  D-16.
- 2026-12-06 (orchestrator): the plan's own target "offline render at most half the original's
  time" was not met (0.82 to 1.13 of it; live load 0.09 to 0.10 against the original's 0.08 to
  0.13) and is **not** loosened: it is handed to T14 as an open cost item, with the executor's
  lever (one bank of four pad voices). R6 row (d), the agreed measure, is met: 1.2 to 3.3 nodes a
  second against the original's 53 to 147 in the same runs.
- 2026-12-06 (orchestrator): plan set `done` with those two items open and recorded; the work
  itself passed its checks (the orchestrator re-ran `check:task` and `tests/audio/browser/live.mjs`:
  ALL PASS).
- 2026-12-07 (review round 1, finding 6): deviate from the original's station-change seek and
  start from the even bar. The original misses its own stated intent there (a chord "that still
  has a beat to ring" is started at once, `player.ts` comment, AUD-13); the fix costs nothing in
  the file, and the music is not compared note for note (§1.3).

- 2026-12-07 Review round 3, finding 3: `cancelScheduledValues` in `volume()` rather than starting the
  fade-in now through `volume()` (that measured 24 max smaller at one point, quick equal, but it
  starts the fade 150 ms before the first beat, so the music would come in at about a fifth of its
  level; the original times its first fade from the first beat, player.ts).

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

**Against Purpose.** Five stations play from one generator, each with its tempo, scale, keys,
progressions, groove, patterns and sound; tuning in lands in the bar in progress of a song that
kept its place; the beat drives F from the audio clock and the loop clock stands in otherwise; the
R9 line runs before the context. Node churn is 2.2 to 3.0 % of the original's (only the kicks). The
audio thread's load is about the original's, not lower (Surprises), and the module is over its byte
budget.

**Bytes** (`npm run size -- audio`, marginal packed): **6,482 against 5,500 (OVER by 982)** with
every switch on. Off one at a time: FEAT_AMBIENCE 6,304 (saves 178), FEAT_SWING 6,466 (16),
FEAT_VARIANTS 6,200 (282), FEAT_STATIONS5 6,296 (186); all four off 5,840 (saves 642), still 340
over. The whole file built at 16,010 bytes with most layers still stubs.

**Graph** (`render.mjs`, `live.mjs`, `cost.mjs`): 143 nodes at start (30 oscillators, 25 biquads,
one 2 x 1.5 s convolver, no ConstantSource, 9 stereo panners, 2 wave shapers, 1 compressor);
after start only the kicks, 2 nodes each: 2.9, 3.3, 1.2, 3.3, 1.6 a second for Sunset, Obsidian,
Velvet, Starport, Plaza, against the original's 131.1, 147, 52.8, 146.6, 52.5 in the same offline
runs (42 to 180 live, perf-baseline 6). Polyphony fixed by construction: 13 cells, the kick, 7
noise channels and the bed. Automation 196, 216, 87, 218, 94 calls a second. Offline render time
0.93, 0.97, 0.82, 0.97, 1.13 of the original's (target 0.5, not met). Live `renderCapacity` p50
0.101, 0.100, 0.087, 0.097, 0.087.

**Sound** (M4, Progress): peak before the volume stage -7.8 to -8.1 dBFS on every station and
window; RMS within 1.3 dB of Sunset's; 0 clicks on the mix and on every stem of every station;
kick 11 to 16 % and bass 13 to 35 % of their energy above 150 Hz; no silent bar outside the intro;
tempo exact. The kick onset spread acceptance (0.5 ms) holds on three stations, not on Velvet and
Plaza (Surprises: the onset finder, not the schedule).

**Frame cost.** No draw. One update a frame (a few multiplications, two `locate` calls that walk
at most one movement, no allocation).

**Not verified, and what only ears or a device can judge.** Whether each station sounds like its
genre and like the original's station, clicks or zipper noise heard on headphones, balance at the
original's volume, kick and bass on a phone speaker, the pulse landing on the kick on the phone
(H-T11-1 to H-T11-5: the operator). The iPhone silent switch (H-T11-6): only that the assignment
happens before the context is shown, with a fake `navigator.audioSession`; nothing here can
show that Safari then plays with Silent on. WebKit: no Web Audio in this build, so no WebKit
check ran. The unit tests ran with every switch on only. The audio thread's load on a phone.

**State.** Left `in-progress`: the §6 byte gate (5,500) and the render-time target are not met.
What the module needs is a decision outside it: a larger budget, more rungs on the radio ladder,
or a cheaper graph (Decision log lists the lever).
