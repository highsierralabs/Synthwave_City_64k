---
id: T09-beams
title: Shafts of light
status: done
depends_on: [T00, T02, T03]
owns: [src/beams/**, tests/beams/**, plans/T09-beams.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/plan/index.ts, docs/original/moving.md]
budget: 3000
updated: 2026-12-07
---

# T09: shafts of light

## 1. Purpose

The light show: columns of coloured light rising out of sight from every megatower and plaza,
searchlights sweeping from tall roofs, fans of hair-thin lasers over downtown, each with a flare
at its foot and a shimmer running through it.

## 2. Context and orientation

Read `AGENTS.md` whole, `architecture.md` §3 to §5, `plans/README.md` (the working loop) and
`plans/T00-foundation.md` §4 (what the engine, `gl.ts` and `common.glsl` give you). Then
`docs/original/moving.md`: the shared facts at its top, §3 (this layer), §6 (fill hot spots, item 1
is this layer), §8 (lessons). The original's code is the authority for how each beam looks:
`C:\highsierralabs\Synthwave_City\src\layers\beams\` (read-only): `pack.ts` (emitter choice and the
searchlight patterns), `shaders.ts` (`bm_dir`, the three ribbon branches, the flare), `index.ts`.
Its plan `plans/T08-light-shafts.md` §9 and §10 record why each rule is there. The earlier
single-file build's `C:\highsierralabs\Synthwave_City_html\src\lights\beam.glsl` shows the same kind
of layer in the flat raw-WebGL2 style, from `gl_VertexID`, in about 2 kB packed.

Terms used here:

- **Beam**: one instance. Kinds: pillar (megatower spire or plaza floor, vertical), searchlight
  (roof or plaza ring, sweeping cone), laser (one line of a fan of 5 to 9). Every beam is a
  **ribbon** (a strip of 16 rows turned about its own axis to face the camera) plus a **flare** (a
  camera-facing sprite at the emitter).
- **Direction**: a closed form of the loop phase, every rate a whole number of cycles per loop
  (`moving.md` §3.1). Only shimmer, motes and sparkle use plain time.
- **Fill**: fragments shaded. Beams are drawn additively, depth-tested, without depth write, so
  every covered pixel of every beam is shaded and they stack. Geometry is negligible (about 210
  instances at High for seed 1984); **the whole cost is fill and fragment arithmetic**.
- **Target pixels**: pixels of the scene target, after the tier's pixel-ratio cap and the render
  scale. The phone case used throughout: Medium, viewport 448 x 998 at device ratio 3, capped to
  1.5, so 672 x 1497 = 1.006 M target pixels at render scale 1.
- **Footprint**: `fwidth` of the along-beam coordinate in metres; it decides how much detail a
  pixel can show.

The original seeds the layer with `hashInts(planSeed, hashText('beams'))`, and `hashText('beams')`
is `93610660` (computed with the original's `hashText`, `src/engine/engine.ts:93-97`). Use that
literal so the full app lights the same emitters with the same sweeps as the original; that is what
makes `npm run compare` meaningful for this layer.

## 3. Scope

Owned: `src/beams/**`.

Features answered for: `BEAM-01` to `BEAM-08` (`docs/original/moving.md` §3).

Frame cost: beams are the widest translucent quads in the city (pillars up to 176 m wide and
2.6 km tall, three octaves of noise a pixel, stacking additively). On the phone tier the shimmer
is cheaper and the ribbons no wider than the look needs; emitters are an instance set drawn from
the visible list; only pillars are mirrored.

Optional, first to go, in order: `BEAM-07` motes; the anamorphic streak of `BEAM-06`; `BEAM-04`
plaza searchlight rings.

Read-only: everything outside `src/beams/**`. Non-goals: aviation roof lights (`roofLight` sites
belong to T06), the patrol craft's searchlight (T08), anything a hologram draws (T10).

## 4. Interfaces

**Consumed from the plan** (`src/plan/index.ts`, T02): the site arrays and count, with each site's
kind, x, y, z, w, h, yaw, colour index and seed as the original's `Site` has them
(`behaviour.md` §1.6): searchlight `w` = length, `h` = beams; pillar `w` = radius, `h` = height;
laser `w` = length, `h` = beams. Also the original's `createRng`, `hashInts` and `hashUnit`, which
T02 ports bit for bit; this task does not write its own copies.

**Consumed from the engine** (`src/engine.ts`, T00): `addSet`, `drawSet`, `setCount`, `addLayer`
(drawn in the mirror: yes), and `state` with the additive two-sided mode. From `F`: time, loop
phase, beat (pulse, bar phase), glow, reduced motion, tier density, camera, target size and the
projection scale used for pixel sizes. From `common.glsl`: `place` (wrap and far fade), the far
fade factor alone, `fogAmount`, `pal`, `hash33`, value `noise`, `minPx` (minimum pixel size), the
axis-facing ribbon and its end-on gain, the sprite, the filtered `detail` fade.

**Registered:** one instance set, `beams`, of all lit beams of all kinds, 7 texels a record:

| Texel | x | y | z | w |
|---|---|---|---|---|
| 0 | emitter x | emitter y | emitter z | kind (0 searchlight, 1 pillar, 2 laser) |
| 1 | length | radius at emitter | radius at far end | intensity |
| 2 | palette index | seed (multiple of 1/4096) | position in fan (-0.5..0.5) | flare share |
| 3 to 6 | tilt (mid, amp, cycles, phase) | azimuth (base, turns, sway amp, sway cycles) | fan (mid, amp, cycles, phase) | roll (base, turns, sway phase, tier mask) |

The tier mask holds three bits, one per tier, set where that tier's spacing pass lit the beam
(below). The vertex shader collapses a beam whose bit for the current tier is clear, so a live tier
change needs no upload. One draw call per pass: 102 vertices per instance from `gl_VertexID`, 96
for the ribbon (16 rows, two triangles each) and 6 for the flare. Additive blending commutes, so
drawing flares in the ribbons' draw changes no pixel. Mirror pass: the same list and program with
`#define MIRROR`, which collapses every non-pillar beam and drops all shimmer.

**Needs from T00** (written before T00 existed; as built, 2026-12-07: items 2 to 5 exist; item 1
exists but is not used, the layer fills its own list; see the first Decision log entry):

1. `addSet` must take a reach: beams extend far from their cell (lasers lean up to 79 degrees over
   2.6 km, so 2,550 m sideways; pillars rise 2,600 m), and a cell test widened only by the cell
   size and its tallest roof culls beams that are in view. Ask for a horizontal reach and a top
   height per set. Until it exists, draw the whole set (`setCount` of the static list); 210
   instances cost nothing in vertex work.
2. A way to turn one feature switch off for a build or a size run (`npm run size -- beams --off
   FEAT_BEAM_MOTES`), so each switch's saving is measured without editing `src/contracts.ts`.
3. The switches `FEAT_BEAM_MOTES`, `FEAT_BEAM_STREAK`, `FEAT_BEAM_RINGS` in `src/contracts.ts`.
4. A state mode: blend ONE, ONE on colour, alpha left alone; depth test LEQUAL; no depth write;
   culling off (ribbons are two-sided, `AGENTS.md`).
5. A unit-test folder: this plan owns no `tests/` path, and M2 needs one test. Either RUN adds
   `tests/beams/**` to this plan's `owns`, or T00's Vitest config includes `src/**/*.test.ts`. The
   test is written for `tests/beams/dir.test.ts` here; move it if the answer is the second.

**Needs from T01:** `npm run measure` reports blended fragments per pass for a harness page with a
chosen layer subset, tier, size and view, for this build and for the original (the design phase's
`.tmp/perf-baseline/overdraw.mjs` already does this for the original).

## 5. Plan of work

Byte allocation to start from (packed; measure after each milestone and correct it): GLSL 1,550
(direction 180, ribbon vertex 350, ribbon fragment 700 for three kinds, flare 300); JavaScript
1,250 (emitter choice by spacing 300, searchlight patterns 450, pillars and lasers 250, records,
init and draw 250). Room for the three switches inside 3,000.

**M1. Pillars, and the fill budget proven on them (riskiest).** Goal: `BEAM-01` megatower pillars
that look like the original's at well under its fill. Work: the record set with pillars only
(always lit, intensity 1.3), the ribbon from `gl_VertexID` (rows closer near the emitter as in the
original's `index.ts:27-31`), the pillar branch of the original's fragment shader, fog as
`col * (1 - fogAmount(p))`. First build it at the **original's fill**: half-width 8 radii, full
length, three-octave haze. Measure blended fragments with and without `beams` at the views `mega`,
`high`, `away`, `street`, `canyon`, `roof` at Medium and the phone size, and the original's at the
same; write both tables here. Then cut, in this order, measuring after each:

- **Width.** Half-width 5 radii (35 to 50 m for megatowers; 55 to 80 m at 8). Keep the hot thread
  `exp(-6u^2)` and core `exp(-0.4u^2)` exactly; refit the glow and halo so they reach zero at the
  new edge, and give the glow the light the cut halo carried, so the integral across the ribbon
  stays within 15% of the original's (check with a one-off script in `.tmp/T09/` that integrates
  both profiles). Bloom (T03) supplies the soft outer glow the halo used to.
- **Length.** Do not emit rows where the along-beam falloff is under 1/64 of its value at the
  emitter: stop the strip there and fade to zero over its last row. For pillars this trims about
  10%; for searchlights (M2) about half the area, since a cone is widest where it is faintest.
- **Shimmer.** At most one value noise a pixel: the haze octave, with the second coordinate
  creeping along the beam (`s / 370`, the original's fix for beads); rays as two sines across the
  beam with incommensurate rates instead of a noise; the bands as the original's two sines. Where
  the footprint is over 8 m a pixel, take the noise term at its average (0.5) and skip the call:
  decide this once per pixel, after every derivative.
- **Near collapse.** Where the near fade is zero for the whole ribbon (the camera within 1.5 radii
  of the axis), and where the end-on gain is under 1/256, the vertex shader collapses the ribbon:
  flying through a pillar must not shade a full screen of zeros.

Proof: the two fragment tables (original fill and cut fill) in this plan; the `mega`, `high` and
`away` pairs from `npm run compare` opened and described; `npm run size -- beams`.

**M2. Direction, searchlights and the emitter choice (signature).** Goal: `BEAM-03` roof
searchlights and `BEAM-04` plaza rings sweeping as in the original, with `BEAM-08` end-on and near
fades. Work:

- `src/beams/dir.glsl` holds one function, `beamDir(tilt, azim, fan, roll, fanPos, loop)`, written
  in a scalar subset of GLSL: `float` locals, `.x .y .z .w` reads, `sin`, `cos`, `fract`, and one
  `return vec3(...)`. The program is `dir.glsl` + `beams.glsl`. No TypeScript mirror ships. The
  test `tests/beams/dir.test.ts` reads `dir.glsl` as text, turns it into a JavaScript function
  with a translator of about ten lines kept in the test (type keywords to `let`, the signature to
  `function`, `vec3(` to an array constructor, `sin`, `cos`, `fract` supplied), and checks: unit
  length; the value at loop 0 equals loop 1 (the seam); every searchlight stays 20 to 60 degrees
  off vertical over 1,000 sampled phases; no laser beyond 84 degrees; and agreement within 1e-5
  with the original's `beamDirection` for 200 records drawn from the original's packer (bundle
  `C:/highsierralabs/Synthwave_City/src/layers/beams/pack.ts` with esbuild into `.tmp/T09/` at
  test time; read-only). Show the test failing once with a sign flipped in `dir.glsl`.
- The packer in `src/beams/pack.ts` (no `.glsl` import, so Vitest can load it): the original's
  `chooseEmitters` by spacing (640 m searchlights with a plaza ring as one emitter placed first,
  240 m plaza pillars, 650 m lasers, each over `sqrt(density)`, wrap-aware; megatower pillars
  always lit), run once per tier density (0.35, 0.6, 1) to fill the tier mask; then the
  searchlight patterns (single sweep or turn, scissor pair, V, tripod) and plaza formation exactly
  as `pack.ts:119-199` draws them, from `siteRng(layerSeed, site, salt)`. Unit tests beside the
  direction test: deterministic; no two lit emitters of a kind closer than the spacing at each
  tier; every megatower pillar lit at every tier.
- `FEAT_BEAM_RINGS` off: plaza ring lights stay, each with its own single-beam sweep as a roof
  light gets; only the shared formation and its lag go. (The inventory classes `BEAM-03/04` as
  signature together, so the cut removes the formation, never the plaza beams; see §6.)
- Searchlight fragment branch as the original's (`edge^1.5` body, `exp(-9x^2)` core, along
  `(r0/r)^0.6 * exp(-1.9t)`), with M1's shimmer rule and length cut. End-on gain and near fade as
  `shaders.ts:79-86, 185-188`.

Proof: the tests pass and failed once; `away`, `high`, `roof` and the plaza cameras compared with
the original at `--t 12` show the same beams in the same places pointing the same ways (same seed,
same layer seed); a 12-frame sequence at `away` (`--frames 12 --dt 0.25`) shows smooth sweeps; the
fragment table for the views again; `npm run size -- beams`.

**M3. Supporting features.** `BEAM-02` plaza pillars (intensity 0.65, radius 3.5 to 6), `BEAM-05`
laser fans (half-width 4 radii, never under **1.3 target pixels**, dimmed by the widening;
sparkle as one hash on the run cell, flicker computed per beam in the vertex shader), `BEAM-06`
flares (core, glow, the glint `pow(max(dot, 0), 28 or 220)` growing a searchlight's core from 7
to 21 m; minimum 3 target pixels, 6 for pillars; lifted up to 8 m towards the viewer; the
horizontal streak behind `FEAT_BEAM_STREAK`), the pillar's beat pulse climbing once a bar and its
swell. Every ribbon keeps at least **1.25 target pixels** of half-width, dimmed by the same factor.
Proof: compare at `mega`, `high`, `canyon`, `top`; laser crop at `high` over five frames shows no
dashed or vanishing lines; size.

**M4. Subtle features, the mirror, tiers.** `BEAM-07` motes behind `FEAT_BEAM_MOTES` (one hash33
a pixel inside the mote band only, faded before a dot is under 2 pixels). The mirror pass:
pillars and their flares only, `#define MIRROR`, no shimmer, no motes; the whole list, not the
near prefix (a 2.6 km column 2 km away still shows in the wet street). Live tier change through the
mask; reduced motion scales pulse, flicker and streak as the original's `uMotion` does. Measure each
switch's saving with it turned off. Proof: §6 complete.

Every milestone ends with `npm run size -- beams` and the draw count and triangles from `shot.mjs`
written under Progress, and `npm run check:task -- T09`.

## 6. Validation and acceptance

Commands, each run by the executor with the output pasted under Progress:

```
npm run check:task -- T09                     # exits 0
npx vitest run tests/beams                    # direction and emitter tests pass
npm run size -- beams                         # at most 3,000 with every switch on
npm run size -- beams --off FEAT_BEAM_MOTES   # and each of the other two switches: the saving
node scripts/shot.mjs --layers sky,buildings,beams --view mega --t 12 --out shots/T09/mega.png
npm run compare -- --view mega --layers sky,buildings,beams
npm run measure -- --layers sky,buildings,beams --q 1 --size 448x998 --view mega   # and without beams
```

**Pictures**, at seed 1984, `--t 12`, Sunset, with the original beside each (`npm run compare`):
`mega` (pillar thread, core and glow; the pulse), `high` and `away` (pillars across the skyline,
searchlights sweeping, laser fans over downtown), `canyon` and `street` (beams seen from below
between towers), `roof`, `top` (beams seen end-on: flares take over, no white-out), `sun`, and the
plaza cameras the original's plan used, `--cam 3760,10,6078,0,0.18` and `--cam 3830,25,6090,0.66,0.5`
(the plaza view may face a wall). Also `high` at Midnight and Miami, and `high` at `--q 0` and
`--q 2`. Each with post on: a NaN shows only through bloom.

**Motion**: `--view away --frames 12 --dt 0.25` (sweeps continuous, fans opening); `--view mega
--frames 8 --dt 0.05` (shimmer moves, no sparkle at distance); `--t 4095.9` and `--t 0.1` at
`away` (the loop seam: beams continue, no jump); a camera flown through a pillar,
`--cam <pillar x>,300,<pillar z>,0,0 --move 0,0,4 --frames 10` (fades out, never white).

**Fill budget** (starting values; architecture §5.3 is still being measured, so T14 may move them,
and a change is a Decision log entry here, never silent). Medium, 448 x 998 at ratio 3, render
scale 1, beams' blended fragments (with minus without the layer):

- mean over `mega`, `high`, `away`, `canyon`, `street`, `roof` at most **0.35 per target pixel**,
  and no view over **0.8**;
- at most **60% of the original's** beams-only fragments at the same views and tier;
- per pixel at most one value noise (4 hashes), two sines and six `exp` or `pow` where the
  footprint is under 8 m, and no noise beyond it; motes add one hash33 only inside their band;
- flares under 0.03 per target pixel on every view;
- mirror pass: pillars only, no noise.

**Frame cost**: one draw call in the main pass and one in the mirror; about 210 instances x 102
vertices at High (34 triangles each); report the counts `shot.mjs` prints at `high` for each tier.

**Clamps** (each checked by reading the shader against this list): `x` and `t` clamped before use;
`r` at least the emitter radius before `pow(r0 / r, 0.6)`; `max(dot, 0)` before the glint `pow`;
distances `max(d, 1e-3)` before a division; output `max(col, 0)`.

**Fidelity table** (filled in at the end: kept, simplified with how, or cut with why and its cost):

| Id | What | Class | End state |
|---|---|---|---|
| BEAM-01 | Megatower pillars | signature | kept (half-width 5 radii instead of 8, the glow refitted to the same integral) |
| BEAM-01 | Pillar shimmer (bands, haze, rays) | supporting | simplified: bands as the original; haze one value noise instead of fbm; rays two sines instead of a noise |
| BEAM-01 | Beat pulse and swell | supporting | kept |
| BEAM-02 | Plaza pillars | supporting | kept (as BEAM-01) |
| BEAM-03 | Roof searchlights and their patterns | signature | kept (CCR 1 landed in the maintenance pass: `packBeams` reads the float64 `siteData`, and 140 of 140 lit beams match the original's origin and look values at High; in the `sun` pair one searchlight still stands at another angle, cause not found: orchestrator, 2026-12-07) |
| BEAM-04 | Plaza searchlight rings in formation | signature (with BEAM-03) | kept, behind `FEAT_BEAM_RINGS` (64 bytes) |
| BEAM-05 | Laser fans | supporting | kept (sparkle as the original; flicker per beam in the vertex shader, 20% at 5.5 Hz) |
| BEAM-06 | Emitter flares, glint | supporting | kept (quad stopped at 0.75 of the radius) |
| BEAM-06 | Anamorphic streak | supporting | kept, 25% shorter, behind `FEAT_BEAM_STREAK` (32 bytes) |
| BEAM-07 | Motes | subtle | kept, behind `FEAT_BEAM_MOTES` (194 bytes) |
| BEAM-08 | End-on and near fades | must keep (`moving.md` §3.4) | kept (plus a collapse of rows seen end-on) |

Human checks (operator, at the phone checkpoint): the shimmer reads as moving light, not static
(the original's H-T08-1 was never closed); a searchlight glinting as it sweeps past is still a
moment; the phone stays cool with beams on (the lab page's layer switch).

## 7. Idempotence and recovery

Nothing here keeps state: the records are rebuilt from the plan at every start, and every command
above is safe to re-run. `shots/T09/` and `.tmp/T09/` are scratch and may be deleted. Keep the
original-fill variant of M1 reachable behind a DEV-only define (`#define ORIGINAL_FILL`, compiled
only `if (DEV)`) until M4, so the baseline can be re-measured after any change; delete it before
the task ends. If a cut in M1 fails the side-by-side, back it out alone and record which cut and
what was seen; the others stand.

## 8. Progress

- [x] 2026-12-07 Sections 2 and 4 checked against T00's files as built; amended through the
  Decision log (first entries): `addSet` has reach and top, `--off` exists, the three switches
  are in `src/features.ts`, `ADD` is the additive two-sided state, `tests/beams/**` is owned. The
  layer fills its own list instead of using the cell walk (Decision log). Status `in-progress`.
- [x] 2026-12-07 M2's packer and direction first (they decide where every beam is, so M1's fill
  could only be compared with the original once they existed): `src/beams/pack.ts`,
  `src/beams/dir.glsl`, `tests/beams/{original.ts,pack.test.ts,dir.test.ts}`. `npx vitest run
  tests/beams`: 11 passed. Shown failing: `rndRange(0.022, 0.04)` changed to 0.023 gave 3 failed
  (the record-for-record test, three seeds); the flipped-sign test is part of the suite (a sign
  flipped in the translated `dir.glsl` text must differ from the original by more than 1e-3).
- [x] 2026-12-07 M1 pillars, ribbon, flares, all three kinds in one program
  (`src/beams/beams.glsl`, `src/beams/index.ts`). First shot `shots/T09/high.png` over the probe:
  no errors. Fill measured at the original's geometry (DEV `ORIGINAL_FILL`, since deleted) and
  cut; tables in section 9.
- [x] 2026-12-07 M2 searchlights and the emitter choice, M3 lasers, flares and the pulse, M4
  motes, the mirror prefix, tiers by mask, reduced motion (`uLook.z`) in the same program.
- [x] 2026-12-07 Bytes: `npm run size -- beams` 2,964 (budget 3,000); `--off FEAT_BEAM_MOTES`
  2,770, `--off FEAT_BEAM_STREAK` 2,932, `--off FEAT_BEAM_RINGS` 2,900, all three off 2,666
  (all measured within a few minutes; see Surprises for the noise).
- [x] 2026-12-07 `npm run check:task -- T09`: PASS (three runs in a row after the test-folder race
  fix). `node scripts/verify.mjs --layers probe,beams,post`: VERIFY OK, 16 views, packed and
  culled/whole 0 differing pixels each. The whole-app `npm run verify` timed out waiting for the
  page (all layers, siblings mid-edit); not attributed.
- [x] 2026-12-07 Pictures and motion looked at (section 12). Acceptance run; status `done`,
  except the contract change request in section 11, which only the orchestrator can grant.
- [x] 2026-12-06 (maintenance pass, T00's executor) Contract change request 1 done: `init()`
  passes `siteData` (float64, `src/plan/index.ts`) to `packBeams` instead of `sites`. Measured with
  this plan's own question (`.tmp/MAINT/seeds.mjs`, T09's `.tmp/T09/seeds.mjs` with this build's
  arrays fed to the original's `packBeams` at 9e8f90c): all 2,287 sites equal the original's in
  float64; identical lit beams (origin and all four look values) with `sites`: 3 of 140 at High,
  2 of 99 at Medium, 2 of 69 at Low (beam counts 150, 107, 66 against 140, 99, 69); with
  `siteData`: 140 of 140, 99 of 99, 69 of 69. `npm run compare -- --view away --layers
  sky,buildings,beams,post` (there is no `skyline` view; `away` and `high` were used) shows the
  searchlights leaning and the laser fans opening as the original's (`shots/compare/away--sky+
  buildings+beams+post.png`, similarity 98.8; `high` 98.8). `tests/beams` 11 of 11. Bytes, the plan
  and beams change together, everything else equal, back to back: minified 152,798 -> 152,807
  characters, quick (zlib 9) 68,416 -> 68,424, packed file 65,548 -> 65,468 (the packed drop is
  zopfli's luck, not the change).

## 9. Surprises and discoveries

- 2026-12-07 **The plan's site seeds are float32, so no beam's pattern matches the original's.**
  `siteRng` hashes `floor(seed * 2^32)`; the float32 seed loses the low 8 bits of that integer.
  Measured (`.tmp/T09/seeds.mjs`, the original's packer fed the original's sites with this build's
  float32 values): at High 96 of 104 emitters are the same sites, but only 3 of 140 searchlight and
  laser beams are identical (every sweep, fan and colour draw differs); Medium 62 of 67 emitters, 2
  beams; plaza pillars 56 and 56. Pillars and every emitter position still match, which is what
  the compare pictures show (section 12). Fix: contract change request 1 (section 11).
- 2026-12-07 **Marginal bytes move by 50 to 150 between runs while siblings edit.** The same files
  measured 3,076 and 3,028 a few minutes apart, and 3,012 then 3,124 when the file around them
  grew. Every byte decision here was measured A/B back to back (one change, both versions within
  two minutes). A change to the flare (one parametric expression instead of three) measured +32
  and was backed out.
- 2026-12-07 **A generic `#if defined(FEAT_X)` is never true:** the build resolves only plain
  `#ifdef FEAT_X` / `#ifndef FEAT_X` lines and does not define the switches in the shader text, so
  the first pillar motes (`#if defined(FEAT_BEAM_MOTES) && !defined(MIRROR)`) silently never drew.
  Nested `#ifdef`s fixed it. Worth carrying to AGENTS.md.
- 2026-12-07 **The DEV-only measurement defines shipped:** a generic `#ifdef ORIGINAL_FILL` block
  is kept by the build (only `FEAT_*` blocks are resolved), so the DEV variants cost about 120
  packed bytes until deleted. They were deleted after the measurements (plan section 7 said to).
- 2026-12-07 **The harness has no viewport meta,** so `measure --view P` renders it 980 px wide
  (1470 x 3276 target, not the phone's 672 x 1497). `.tmp/T09/fill.mjs` adds a view of 672 x 1497
  at scale 1 to T01's runner (in its own process; the tool is not edited).
- 2026-12-07 **A bare length cut shows through fog.** Cutting the strip where the light along it
  is 1/64 of the emitter's left a visible square end on searchlights aimed at the viewer: the
  emitter is far and fogged, the cut end near and clear. The strip now fades to zero over its
  last tenth (`shots/T09/away--beams+post.png` before, `shots/T09/away2.png` after).
- 2026-12-07 Vitest runs the two test files in parallel workers; both wrote `.tmp/T09/original`
  and one `check:task` run failed. Each worker now has its own folder.
- 2026-12-07 None of the original's `BEAM_LIMITS` clamps can bind for any seed (the plan draws
  every site inside them); they were left out, with the ranges cited in `pack.ts` and the
  record-for-record test as the proof.

### Fill (blended fragments per target pixel, beams' scene pass)

Phone Medium target, 672 x 1497 at scale 1, tier 1, Sunset, the views of `tools/ref/views.json`,
`.tmp/T09/fill.mjs` (T01's overdraw runner). "Original geometry" is this build at the original's
widths, lengths and flare size (pillar half-width 8 radii, every strip full length, flare quad
whole), measured at M1 before the DEV variant was deleted: the same records, so it is a proxy for
the original's beams-only fill, not a measurement of the original's page.

| View | beams alone, final | original geometry | flares alone, final | over the buildings, final (with minus without) |
|---|---|---|---|---|
| mega | 0.205 | 0.318 | 0.014 | 0.137 |
| high | 0.436 | 0.602 | 0.026 | 0.386 |
| away | 0.241 | 0.351 | 0.007 | 0.230 |
| canyon | 0.111 | 0.169 | 0.004 | 0.016 |
| street | 0.092 | 0.134 | 0.004 | 0.014 |
| roof | 0.356 | 0.483 | 0.031 | 0.111 |
| **mean of six** | **0.240** | **0.343** | | **0.149** |
| top | 0.165 | 0.240 | 0.015 | |
| plaza | 1.388 | 1.712 | 0.553 | |

At M1, before the flare and searchlight length cuts: beams alone mean 0.253; flares alone 0.028
(mega), 0.047 (high), 0.050 (roof), 0.698 (plaza). By kind at M1 (high): searchlights 0.204,
pillars 0.230, lasers 0.024; the plaza view is one plaza pillar at about 110 m (ribbon and flare
cover the whole portrait width). Mirror pass (pillars and their flares, of the half-size mirror
target): 0.079 at high, 0.021 at mega, 0.68 at plaza.

Per pixel: pillar one value noise (4 hashes), four sines, five `exp`; searchlight one noise, two
sines, one `exp`, one `pow`, one `sqrt`; laser one `exp` and the sparkle's noise only where
`detail(3 m, footprint)` is above 0; motes one `hash33` only where their dot is over about two
pixels; no noise where a pixel spans more than 8 m along the beam, and none in the mirror. The
original: pillar fbm plus a noise plus the motes hash (16 hashes and more), searchlight two noises
plus fbm (20 hashes).

## 10. Decision log

- 2026-12-07 **Section 4 against T00's files.** (1) `addSet` has `reach` and `top`, but the engine
  takes the largest reach of any cell-listed set for its 4 x 4 block pre-test, so a reach of
  2,600 m (lasers) would switch that pre-test off for every layer. The layer instead registers
  its set with `cellOf` null and fills its own list once a frame at its first draw, when the
  camera and the view planes are already this frame's (an update would see the last frame's
  planes): per record, the tier bit, the far fade (R1) and `discSeen` with a reach of 150 m for a
  pillar and the beam's length otherwise, up to emitter height plus length. 224 records at most,
  no allocation. `commitList` is documented for updates; it works from a draw (the buffer is not
  in use by this layer's previous draw call in the same pass). (2) The tier mask is kept on the
  CPU (`beamMasks`), not in texel 6: the list skips unlit beams, so the shader needs no collapse
  and texel 6 w is 0. (3) `--off` and the three `FEAT_BEAM_*` switches exist (in
  `src/features.ts`). (4) The state is `ADD` (gl.ts: depth test, no write, ONE/ONE, no culling;
  alpha is blended too, which T03 says is ignored everywhere). (5) `tests/beams/**` is owned.
  (6) Uniforms: the original's `uLoop` is `uTime.y`, its `uBeat.x` (pulse) is `uTime.w`, its
  `uBeat.y` (bar phase) is `uBeat.x`, `uGlow` is `uLevel.z`, `uMotion` is `uLook.z`.
- 2026-12-07 **Order of work:** the packer and the direction (M2) before M1's fill tables, so the
  beams stand and point where the original's do when compared.
- 2026-12-07 **The mirror draws a prefix:** records are packed pillars first, so the mirror pass
  draws the first `listedPillars` entries of the same list with `#define MIRROR`; no work is spent
  on beams it would collapse.
- 2026-12-07 **Pillar width 5 radii.** Thread `exp(-6u^2)` and core `exp(-0.4u^2)` kept; glow
  `0.87 exp(-0.06u^2)(1 - (u/5)^2)` replaces the original's `0.6 exp(-0.06u^2) edge + 0.1 edge^3`.
  Integral across: 9.784 against 9.803, 99.8% (`.tmp/T09/profile.mjs`); at 1 radius 1.80
  against 1.66, at 3 radii 0.37 against 0.41, at 4 radii 0.12 against 0.22. An `edge^2` glow
  (zero slope at the edge) was dimmer at 3 radii (0.28) and was not taken.
- 2026-12-07 **Length:** the strip stops where the light along it is 1/64 of the emitter's:
  pillars at t 0.93, lasers 0.96 (computed 0.958), searchlights `0.89 - 0.0018 r1` (computed 0.77
  to 0.874 over the radii, the formula within 0.02); it fades to zero over its last 0.1 (Surprises).
- 2026-12-07 **Shimmer:** one value noise a pixel, at one scale between the original's two fbm
  fields (`s/80 - 0.75 t, s/330 + 1.2 x + seed`), mixed 0.7 towards 0.5 (an fbm's spread); the
  pillar's rays are two sines across it (`u 3.7`, `u 5.3`, amplitude 0.09 each: the noise's spread
  of 0.1), the searchlight's rays two sines (`x 9.4`, `x 22`, amplitudes 0.15 and 0.10: first tried
  at 0.3 and 0.2, which read as hard stripes in `shots/T09/mega--beams+post.png`). The unified
  noise saved 40 bytes A/B.
- 2026-12-07 **Near collapse not done as the plan wrote it.** The near fade is zero only inside a
  disc of 1.5 radii round the camera, which is narrower than the ribbon (5 radii) and than the
  spacing of its rows, so no vertex row can be collapsed without cutting visible light. What is
  done instead: a row seen end-on (view gain under 0.004) collapses, and a fragment whose gain
  (view, thin line, near fade, strip end) is under 1e-4 skips all the shimmer. Flying through a
  pillar therefore still shades the ribbon's quad, at the cost of a few arithmetic operations a
  pixel (`shots/T09/fly-seq.png`: fades out inside, never white).
- 2026-12-07 **Flares.** The quad stops at 0.75 of the flare's radius, where the glow is 1.6% of
  its peak (light lost under 0.5%; the anamorphic streak is 25% shorter). Flares alone: high
  0.026, roof 0.031, plaza 0.553 (from 0.047, 0.050, 0.698). The 0.03 a view of section 6 is not
  met at roof (0.031) and plaza: the plaza figure is one plaza pillar's flare (13 radii, the
  original's) seen from 110 m. Kept: it is the original's look, and the whole fill is under the
  mean budget.
- 2026-12-07 **Fill target of 60% of the original's not met: 70% (0.240 against 0.343) at the
  six views.** Meeting it would take pillars at 4 radii and narrower searchlight cones, both
  visible in the compare pictures; per fragment, the shimmer costs about a quarter of the
  original's hashes, so the fragment work is well under 60%. The absolute budget (mean 0.35, no
  view of the six over 0.8) is met: 0.240, highest 0.436. For T14 to weigh with timings.
- 2026-12-07 **Small changes for bytes, each measured A/B:** one flicker for laser lines and every
  flare (20% at 5.5 Hz; the original: lasers 18% at 6 Hz, flares 20% at 5 Hz), -16 bytes; one
  near-emitter fade (0.003 of the length for every kind; the original 0.002 to 0.004) and one
  minimum ribbon width (1.3 px; the original 1.25 for pillars and searchlights), -8 to -24 (within
  the noise); the original's clamps on site values dropped (none can bind), -72.
- 2026-12-07 `FEAT_BEAM_RINGS` off keeps the ring's emitter choice (one emitter per plaza, as the
  original) and gives each plaza light the single-beam pattern of a roof light (its own site
  stream, `h` = 1), so only the formation and its lag go.

## 11. Contract change requests

1. **`src/plan/index.ts` (T02): export the sites' values in float64.** Additive, about 15 packed
   bytes. Without it no searchlight or laser of this build sweeps as the original's does
   (Surprises: 3 of 140 identical), though every emitter stands in the same place.

   ```diff
   +/** Every site in creation order, SI_N values each, float64 as the original keeps them (the
   +    seeds above all: a float32 seed loses the low 8 bits of floor(seed * 2^32)). */
   +export let siteData: number[] = [];
    ...
      sites = new Float32Array(data);
   +  siteData = data;
      siteCount = data.length / 12;
   ```

   (`buildLanes` assigns a new array to `data` afterwards, so `siteData` keeps the sites.) Then in
   `src/beams/index.ts` (T09's): `packBeams(siteData, siteCount, ...)` instead of `sites`;
   `packBeams` already takes any `ArrayLike<number>`, and `tests/beams/pack.test.ts` already proves
   the packer equal to the original's on float64 sites. Not blocking: the layer works with
   `sites` meanwhile.

   **Done** 2026-12-06 in the maintenance pass (section 8).

## 12. Outcomes and retrospective

**Result.** Every beam kind of the original is drawn, from the same emitters at every tier, in one
draw call per pass (ribbons and flares together), with the original's direction maths proven
equal within 1e-5 and the original's packer reproduced record for record at all three tiers for
three seeds. The patterns themselves wait on contract change request 1.

**Bytes.** 2,964 of 3,000 (`npm run size -- beams`, all switches on). Switches: motes 194,
streak 32, rings 64, all three 298.

**Frame cost.** One draw a pass. Instances x 102 vertices (34 triangles) at the `high` camera:
High 127 beams, 12,954 vertices, 4,318 triangles; Medium 79, 8,058, 2,686; Low 38, 3,876, 1,292.
Mirror (pillars only): High 20 pillars, 2,040 vertices; Medium 15, 1,530; Low none. The original:
4 draws main and 2 mirror, about 7 k triangles main and 1.8 k mirror at High (moving.md 3.3).
Fill: section 9. CPU: one pass over at most 224 records a frame, no allocation.

**Pictures looked at** (original above, this build below, seed 1984, t 10, `npm run compare`):
`high`, `mega`, `away`, `plaza`, `roof` with `beams,post`; `high`, `sun`, `far`, `top`, `canyon`,
`street`, `roof` with `sky,beams,post`. Every pillar stands where the original's does with the
same colour, thread and pulse position; the searchlights' emitters and most of their places match,
their directions mostly not (float32 seeds); laser fans stand on the same towers, with different
openings and turns. Seen from above (`top`) the beams radiate from below without white-out; from
the canyon (`canyon`) the same beams rise behind the mountains. The pillar's glow is narrower than
the original's past about 3 radii (`plaza`, `mega`). Over T06's buildings at `high`
(`shots/T09/high-city.png`) the pillars rise from the spire tops. Also: Midnight, Miami, tiers 0
to 2 and SwiftShader at `high` (`shots/T09/variants.png`): no black blocks, SwiftShader the same
picture as the GPU. Every switch off at `plaza` compiled and drew.

**Motion.** `away`, 12 frames of 0.25 s (`shots/T09/away-seq.png`): sweeps continuous, fans
opening. Loop seam: `t 4095.9` against `t 0.1`: the same beams, moved by 0.2 s. `mega`, 8 frames of
0.05 s: 1.4 to 1.8 levels mean change a frame (the shimmer moves), under 0.02% of channels change
by more than 40 levels. Fly-through of the megatower pillar at (5204, 84) from 1,300 m
(`shots/T09/fly-seq.png`): fades out inside, never white.

**Fidelity table:** section 6.

**Not verified.** Any phone or other GPU (the RTX and SwiftShader only); the original's own
beams-only fill (a proxy from this build's records, section 9); timings of any kind; the whole-app
`npm run verify` (timed out with every layer, siblings mid-edit); the original plan's two plaza
cameras (`plaza` from views.json stands in); a laser crop over five frames (lasers looked
continuous in every compare picture at 1280 x 720, not checked at the phone's size); whether the
under-0.02% large frame-to-frame changes at `mega` are laser sparkle or motes; reduced motion was
not rendered (`uLook.z` is read where the original read `uMotion`).
