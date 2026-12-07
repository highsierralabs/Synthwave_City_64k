---
id: T04-sky
title: The synthwave sky
status: draft
depends_on: [T00, T03]
owns: [src/sky/**, tests/sky/**, plans/T04-sky.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, docs/original/picture.md]
budget: 3200
updated: 2026-12-06
---

# T04: the synthwave sky

## 1. Purpose

Behind the city: the dusk gradient, the striped sun with its halo, two layers of stars, the
wireframe mountain ranges, the haze band that the horizon rises out of, in all three moods.

## 2. Context and orientation

- Design: `architecture.md` §3.7 (look, blending order: the sky after the opaques), §3.8 (mirror
  pass at Medium and High), §4.2 (`F`), §5.2 (tiers). Way of working: `AGENTS.md`, "GLSL ES 3.00"
  above all: derivatives before any branch, filter everything periodic, light on the shared scale.
- The feature list, each with its formula and constants: `docs/original/picture.md` §3.1, ids
  `SKY-01` to `SKY-11`, and the cost paragraph under that table (about 25 ALU lines, 4 derivatives
  and 6 `exp` everywhere; about 68 hashes in the upper sky; about 216 in the low band). The moods'
  numbers are in §2.4; the shared fog colour in §2.1.
- The original's source, read-only, `C:\highsierralabs\Synthwave_City\src\layers\sky\`:
  `shaders.ts` (the whole fragment shader; `main` at lines 200 to 321; the range function at 38 to
  90; the star layer at 150 to 183; `sky_peak` at 189 to 198; `sky_noise3` at 115 to 129) and
  `params.ts` (every constant: sun 51 to 70, stars 71 to 83, clouds 84 to 91, mountains 92 to 104
  with the three range rows at 100 to 102, horizon lights 105 to 113). Its plan
  `C:\highsierralabs\Synthwave_City\plans\T03-sky.md` records why each piece exists (the haze
  band hides a hard horizon line; the notch keeps the stripes visible; stars are at least 0.8 px).
- The earlier single-file build's sky, a model for the flat style and the full-screen triangle at
  the far plane: `C:\highsierralabs\Synthwave_City_html\src\backdrop\sky.glsl` and `index.ts`, and
  `plans/T04-backdrop.md` section 10 (stars are not drawn in the mirror: reflected stars read as
  dust on the road).
- Terms. *Direction* `d`: the unit view ray of a pixel. *px*: the angle one pixel covers,
  `max(|dFdx d|, |dFdy d|)`. *tanEl*: `d.y / |d.xz|`. *Band*: tanEl from -0.022 to about 0.2, where
  mountains, clouds and horizon lights live. *Hash count*: calls of the integer mixer `sc_hashu`
  (picture.md §2.1) a pixel makes; `sc_hash21` is 2, `sc_hash31` and `sc_hash33` are 3 and 5.

What changes from the original, and why it still looks the same:

- The dome is the full-screen triangle at the far plane (`z = w`), not a cube; the direction comes
  from the pass's camera basis in `F`, which is linear across the screen, so it is exact.
- Noise and star hashes are re-expressed to cost less: 3D value noise with **one** `sc_hashu` per
  lattice corner of a packed integer key (8 instead of 24), and **two** `sc_hashu` per star cell,
  split into the six values the star layer needs (instead of 10). The statistics are the original's
  (same lattice scales, densities, thresholds); individual stars and cloud wisps land elsewhere.
  Pixel identity is a non-goal (A5); the side-by-side is judged on character.
- Mountain **ridges stay bit-exact** (`sky_peak` with the original's `sc_hash21` calls and seeds
  11, 23, 37), because the silhouette in front of the sun is a signature view. The massif values of
  a column pair are shared (3 massif hashes, not 4), and the per-row jitter of a column comes from
  one `sc_hashu` split into 6-bit fields, as does the facet shade.

## 3. Scope

Owned: `src/sky/**`.

Features answered for: `SKY-01` to `SKY-11` (`docs/original/picture.md` §3.1).

Frame cost: one draw at the far plane after the opaques, so it shades only what the city leaves
open. The original's worst case is about 216 hashes a pixel in the mountain band; the phone tier
must be far below that (fewer ridge rows, cheaper noise) without changing what Medium looks like
beside the original's Medium. A simpler variant is drawn in the mirror.

Optional, first to go, in order: `SKY-07` star band; `SKY-11` horizon lights; `SKY-08` cloud
streaks; the third (nearest) mountain range.

## 4. Interfaces

Consumed (T00's; cited, not copied):

- `src/engine.ts`: `addLayer(order, draw, mirror)` at the sky's order band, after every opaque
  layer **and after the ground**, with `mirror` true; `draw(pass)` gets 0 or 1.
- `src/gl.ts`: `prog`, `state` with the sky mode (depth test less-or-equal, no depth write, no
  blend), `tri()`.
- `src/common.glsl`: block `F`; the original's hashes bit for bit (`sc_hashu`, `sc_hash21`);
  `fogColor(dir)`; `pal(i)`; the filtered `line` and `pulse` helpers (`sc_line`, `sc_pulse`); PI and
  TAU; a full-screen-triangle vertex helper.
- `F` slots: the camera right, up, forward and half-field-of-view tangents **of the pass being
  drawn** (the mirror camera's in the mirror pass); sun direction; sky top, mid and horizon; sun top
  and bottom; fog warm and cool; ambient; star amount; glow; reduced motion; time and loop phase;
  tier; the palette.
- `src/contracts.ts`: `FEAT_SKY_BAND`, `FEAT_SKY_LIGHTS`, `FEAT_SKY_CLOUDS`, `FEAT_SKY_RANGE3`.

Provided: `init()` (the stub's signature): compiles the sky program and its `MIRROR` variant and
registers one layer.

Needs from T00: the per-pass camera basis above; ambient and the star amount in `F` (the T00 plan
lists "the mood's eased colours (sky, sun, fog)", not these two); a `sc_hashu` exposed by name in
`common.glsl` (the cheap hashes call it directly); the order band for the sky after the ground's;
the four switches.

## 5. Plan of work

**M1. Frame, gradient, haze and the exact ridges (riskiest).** Goal: the band, which is both the
signature view and the cost. Work: vertex shader from the full-screen triangle, writing the
direction from the `F` basis; at the top of `main`, `d`, `px`, tanEl and its screen gradient, the
azimuth gradient (picture.md §3.1, shared setup; `shaders.ts:200-215, 282-284`). Gradient `SKY-01`
and haze `SKY-10` by their formulas. One range function taking the range's constants as
arguments, called three times far range first, with the row loop bounded by an argument
(`shaders.ts:38-101` re-expressed); exact ridges; rows 5/4/3 at High and Medium, 3/3/2 at Low,
chosen from the tier in `F` by a uniform branch; mesh fade under 2 to 5 px; envelope with the
notch. Proof: `--view sun --layers sky` from both builds: ridge silhouettes coincide (overlay the
two pictures at 50%; the ridges show no double line); the mesh is irregular and filtered; the feet
dissolve into the haze with no hard horizon line.

**M2. The sun.** Goal: `SKY-02`, `SKY-03`, `SKY-04`. Work: disc of chord radius 0.15692 with
`+-0.75 px` edge; stripes `sc_pulse(v / 0.17 + fract(loop * 384), 0.66 * sqrt(depth), px / (R *
0.17))` from 0.5 R above centre widening to the horizon crossing; colour `mix(sunBottom * 0.42,
sunTop * 0.85, pow(gv, 2.2))` with `gv` clamped before the `pow`; the sky behind the cut-outs at
0.75 without halo; halo `mix(sunBottom, sunTop, 0.12) * (0.07 exp(-2.8 o) + 0.028 exp(-0.75 o))`.
Proof: `--view sun` in the three moods beside the original: stripe count and widening match, the
stripes scroll down over a 4-frame sequence 10 s apart, the disc edge does not stair-step.

**M3. Stars, clouds, horizon lights, tiers.** Goal: `SKY-05` to `SKY-08` and `SKY-11` at the hash
counts of section 6. Work: the star layer (`shaders.ts:150-183`) with two `sc_hashu` per cell,
fine layer 96 cells a face side, bright 18, radius at least 0.8 px, sparkle arms, twinkle scaled by
reduced motion, `resolved` fade; mask below 1 to 17 degrees and near the sun. Clump noise (fine star
density) and band noise (`SKY-07`, `FEAT_SKY_BAND`) with the cheap noise; Low uses no clump and
`band * 0.6` as the original's Low does. Clouds (`FEAT_SKY_CLOUDS`): two octaves of the cheap noise
at High and Medium, one at Low, one full turn per loop. Horizon lights (`FEAT_SKY_LIGHTS`): 1,500
columns by 4 rows, two `sc_hashu` per cell, colours by threshold, row-average when rows are under
1.2 to 2.4 px. Derivatives stay at the top; each block may branch on its mask. Proof: `--view away`
shows clustered fine stars, a few sparkles, the faint band; `--view sun` low wisps; at
`--view high` the light strip sparkles along the horizon; counts of section 6 written into the
plan from the code.

**M4. Mirror variant, moods, cut points.** Goal: a cheap correct mirror and every switch a real
cut. Work: `#define MIRROR` compiles the gradient, sun with stripes and halo, ridge silhouettes
with fill and ridge line only (no mesh rows, no stars, clouds or lights), and haze. Build with each
switch off. Proof: the mirror seen through T05's ground in `--view street` (or the harness's mirror
view if T00 offers one) shows the sun and ridges, no dust of stars; `npm run size -- sky` with each
`--off`.

## 6. Validation and acceptance

```
node scripts/shot.mjs --layers sky --view sun --t 12 --out shots/T04/sun.png
node scripts/shot.mjs --layers sky --view sun --mood 1 --out shots/T04/sun_m1.png   (and --mood 2)
node scripts/shot.mjs --layers sky --view away --out shots/T04/away.png
node scripts/shot.mjs --layers sky --view high --q 0 --out shots/T04/high_q0.png
node scripts/shot.mjs --layers sky --view sun --frames 8 --turn 0.002 --out shots/T04/turn.png
node scripts/shot.mjs --layers sky --view away --mode software --out shots/T04/away_sw.png
npm run compare -- --view sun --layers sky        (also away, high; the three moods at sun)
npm run size -- sky
npm run check:task -- T04
```

Each shot prints the NVIDIA renderer (SwiftShader for software), no console error, no shader
warning. Pictures to open and describe: `sun` (near: the disc, stripes, ridges in front), `away`
(far: stars, band, ridges on the dark side), `high` (from above: the horizon light strip and the
haze over the far field), each beside the original's same named view. The turning sequence must
show no crawling on stars, ridge lines or the light strip.

| Id | Feature | Class | End state |
|---|---|---|---|
| SKY-01 | gradient | signature | |
| SKY-02 | sun disc | signature | |
| SKY-03 | sun stripes | signature | |
| SKY-04 | sun halo | supporting | |
| SKY-05 | bright stars and sparkles | supporting | |
| SKY-06 | fine stars | supporting | |
| SKY-07 | star band (`FEAT_SKY_BAND`) | subtle | |
| SKY-08 | cloud streaks (`FEAT_SKY_CLOUDS`) | subtle | |
| SKY-09 | wireframe mountains (third range: `FEAT_SKY_RANGE3`) | signature | |
| SKY-10 | horizon haze | supporting | |
| SKY-11 | horizon lights (`FEAT_SKY_LIGHTS`) | subtle | |

Bytes: `npm run size -- sky` at most 3,200, with each switch's saving recorded.

Frame cost: 2 draws a frame (main and mirror) at Medium and High, 1 at Low; 1 triangle each.
Hash counts a pixel, counted from the code and written here at the end:

| Region | Original | High and Medium (commitment) | Low | Mirror |
|---|---|---|---|---|
| Upper sky (stars, clump, band) | about 68 | at most 20 | at most 4 | 0 |
| Band, worst pixel (stars, clouds, mountains, or lights) | about 216 | at most 80 | at most 55 | at most 30 |
| Mountains alone | about 90 | at most 39 | at most 39 | at most 30 |

Pixels shaded: only where no opaque wrote depth (the sky is after the ground, which covers
everything below the horizon); in the mirror, only the mirror target's sky pixels.

Human checks: the operator judges the sun and mountains at the phone checkpoint.

## 7. Idempotence and recovery

Shots are safe to repeat into `shots/T04/`. The sky is one source file plus `index.ts`; a broken
shader fails at `init` and the layer draws nothing, so the rest of the city still runs. Nothing
outside `src/sky/` and this plan is written.

## 8. Progress

- [ ] Not started.

## 9. Surprises and discoveries

None yet.

## 10. Decision log

- 2026-12-06 (planner): one fragment path for every tier, tier differences by uniform branches on
  `F` (row counts, cloud octaves, clump and band noise), so Medium is the original's Medium sky and
  the bytes are paid once. If T14 finds register pressure from the unused High paths on a phone, it
  may split by define.
- 2026-12-06 (planner): ridges bit-exact, everything else statistically equal with cheaper hashes.
- 2026-12-06 (planner): stars, clouds, lights and the mesh rows are left out of the mirror: the
  ground blurs them away, and stars read as dust on the road [N: html].

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished.
