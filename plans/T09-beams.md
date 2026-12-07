---
id: T09-beams
title: Shafts of light
status: ready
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

**Needs from T00** (none of it exists yet; file a change request in §11 when you start if T00's
files do not already provide it):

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
| BEAM-01 | Megatower pillars | signature | |
| BEAM-01 | Pillar shimmer (bands, haze, rays) | supporting | |
| BEAM-01 | Beat pulse and swell | supporting | |
| BEAM-02 | Plaza pillars | supporting | |
| BEAM-03 | Roof searchlights and their patterns | signature | |
| BEAM-04 | Plaza searchlight rings in formation | signature (with BEAM-03) | |
| BEAM-05 | Laser fans | supporting | |
| BEAM-06 | Emitter flares, glint | supporting | |
| BEAM-06 | Anamorphic streak | supporting | |
| BEAM-07 | Motes | subtle | |
| BEAM-08 | End-on and near fades | must keep (`moving.md` §3.4) | |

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

- [ ] Not started.

## 9. Surprises and discoveries

None yet.

## 10. Decision log

None yet.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished.
