---
id: T04-sky
title: The synthwave sky
status: done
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
  mountains, clouds and horizon lights live. *Hash count*: calls of the integer mixer (`hashu` in
  this build's `src/common.glsl`, the original's `sc_hashu`, picture.md §2.1) a pixel makes;
  `hash21` is 2, `hash31` and `hash33` are 3 and 5. This build's `common.glsl` drops the `sc_`
  prefix everywhere (`hashu`, `hash21`, `unit`, `bits`, `line`, `pulse`, `laps`, `fogColor`,
  `pal`, `ray`, `screen`); the original's uniforms map to block `F` as `uTime.x` (seconds),
  `uTime.y` (loop), `uLook.z` (motion), `uLevel.x` (stars), `uLevel.z` (glow), `uRes.z` (tier),
  `uSun.xyz`, and `.rgb` of the mood colours.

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
- `src/gl.ts`: `prog(src, defs)`, `state(SKY)` (depth test LEQUAL, no depth write, no blend, no
  culling), `tri()`.
- `src/common.glsl`: block `F`; the original's hashes bit for bit (`hashu`, `hash21`, `unit`,
  `bits`); `fogColor(dir)`; `pal(i)`; `line(d, w, fw)`, `pulse(x, duty, fw)`; `laps(n)` (the loop
  phase times an integer without losing precision); PI and TAU; `screen()` (vertex: full-screen
  triangle at depth 1) and `ray()` (fragment: this pixel's world direction from the pass's basis).
- `F` slots (`src/contracts.ts` `U_*`): the camera right, up, forward and half-field-of-view
  tangents **of the pass being drawn** (the mirror camera's in the mirror pass, y negated, so
  `ray()` gives the reflected direction); `uSun`; `uSkyTop`, `uSkyMid`, `uSkyHorizon`; `uSunTop`,
  `uSunBottom`; `uFogWarm`, `uFogCool`; `uAmbient`; `uLevel` (x stars, y exposure, z glow);
  `uLook.z` motion; `uTime` (x seconds, y loop); `uRes` (xy target size, z tier); `uPal[8]`.
- `src/features.ts` (not `contracts.ts`): `FEAT_SKY_BAND`, `FEAT_SKY_LIGHTS`, `FEAT_SKY_CLOUDS`,
  `FEAT_SKY_RANGE3`, decided at bundle time in GLSL with `#ifdef` (no `#elif`).
- `src/engine.ts`: `addLayer(O_SKY, draw, 1)`; `O_SKY` = 50 is after `O_GROUND` = 40.

Provided: `init()` (the stub's signature): compiles the sky program and its `MIRROR` variant and
registers one layer.

Needs from T00: nothing further. Everything the planner asked for exists as built (checked
2026-12-06 against the files; see the Decision log).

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
node scripts/shot.mjs --layers sky,post --view sun --t 12 --out shots/T04/sun.png
npm run compare -- --view sun --layers sky,post --out shots/T04     (also away, high, sun-miami, away-midnight)
npm run compare -- --view high --q low --layers sky,post --out shots/T04/q0   (and --view away --q medium)
node .tmp/T04/ridgecheck.mjs shots/T04/sun--sky+post.png 720 300 380 550 900 shots/T04/ridge_sun_crop.png
node scripts/shot.mjs --layers probe,sky,post --cam 4480,40,6580,0,-0.12 --t 12 --out shots/T04/mirror_probe.png
node scripts/shot.mjs --layers sky,post --view sun --t 100 --frames 4 --dt 2 --out shots/T04/stripes.png
node scripts/shot.mjs --layers sky,post --cam 4480,300,6580,<0.0004 i>,0.03 --t 12 --out shots/T04/turn_<i>.png   (i = 0..7)
node scripts/shot.mjs --layers sky,post --view away --mood 1 --t 50 --frames 6 --dt 0.25 --out shots/T04/twinkle.png
node scripts/shot.mjs --layers sky,post --view away --mode software --out shots/T04/away_sw.png
node scripts/shot.mjs --layers sky,post --view away --off FEAT_SKY_<X> ...   (each switch, and all four)
npm run size -- sky                  (and --off each switch)
npm run check:task -- T04
```

Amended 2026-12-06 (Decision log): `shot.mjs` has no `--turn`, so the turn is eight `--cam` shots;
the stripes are stepped 2 s, not 10 s, because 10 s is 0.94 of a stripe period and aliases into a
slow upward drift; layers are named with `post` so bloom and the grade are on (NaN check).

Each shot prints the NVIDIA renderer (SwiftShader for software), no console error, no shader
warning. Pictures to open and describe: `sun` (near: the disc, stripes, ridges in front), `away`
(far: stars, band, ridges on the dark side), `high` (from above: the horizon light strip and the
haze over the far field), each beside the original's same named view. The turning sequence must
show no crawling on stars, ridge lines or the light strip.

| Id | Feature | Class | End state |
|---|---|---|---|
| SKY-01 | gradient | signature | kept: the original's formula and constants; also in the mirror |
| SKY-02 | sun disc | signature | kept: chord radius, +-0.75 px edge, colour ramp; also in the mirror |
| SKY-03 | sun stripes | signature | kept: same pulse, period, duty and 384 laps (through common's `laps`, exact over the loop); also in the mirror |
| SKY-04 | sun halo | supporting | kept; also in the mirror |
| SKY-05 | bright stars and sparkles | supporting | simplified: same grid, density, sizes, twinkle and arms, values from 2 hashu per cell (10-bit fields) instead of 10, so individual stars land elsewhere; the `resolved` fade is dropped (stars are not drawn in the mirror, and the main target never gets small enough for it to act); not in the mirror |
| SKY-06 | fine stars | supporting | simplified: as SKY-05; clump noise from the packed-key value noise (8 hashu, not 24), same scale and offset; at Low the clump is a constant 0.5 (the original computes it at every tier); not in the mirror |
| SKY-07 | star band (`FEAT_SKY_BAND`) | subtle | kept, with the packed-key noise; Low `band * 0.6` as the original's Low |
| SKY-08 | cloud streaks (`FEAT_SKY_CLOUDS`) | subtle | kept, with the packed-key noise: 2 octaves at Medium and High, 1 at Low as the original; not in the mirror |
| SKY-09 | wireframe mountains (third range: `FEAT_SKY_RANGE3`) | signature | kept: ridge heights the original's `sky_peak` (bit for bit in a float32 model, tests/sky); mesh rows 5/4/3 at Medium and High as the original; simplified at Low to 3/3/2 rows (the original keeps 5/4/3 at Low) and in the row jitter and facet shade (one hashu per column, 6-bit fields); the mirror draws fill and ridge line, no mesh |
| SKY-10 | horizon haze | supporting | kept; also in the mirror |
| SKY-11 | horizon lights (`FEAT_SKY_LIGHTS`) | subtle | simplified: same grid, density, colours, twinkle and row averaging, 2 hashu per cell instead of 10 (10-bit fields); not in the mirror |

Bytes: `npm run size -- sky` at most 3,200, with each switch's saving recorded.

Hash counts, counted from `src/sky/sky.glsl` (a `hash21` counts 2 though its inner hash of a constant
seed may be folded by the compiler): star layer 2 per layer; value noise 8; mountains per range 4
(massif) + 4 (two ridge vertices) + 2 (row jitter) + 1 (facet shade) = 11, in the mirror 9 (the
rows are compiled out); lights 2.

| Region | Original | High and Medium (commitment / built) | Low (commitment / built) | Mirror (commitment / built) |
|---|---|---|---|---|
| Upper sky (stars, clump, band) | about 68 | 20 / 20 (4 + 8 + 8) | 4 / 4 | 0 / 0 |
| Band, worst pixel | about 216 | 80 / 69 (stars 20 + clouds 16 + mountains 33; the light rows lie below the star and cloud masks: 33 + 2) | 55 / 45 (4 + 8 + 33) | 30 / 27 |
| Mountains alone | about 90 | 39 / 33 | 39 / 33 | 30 / 27 |

Frame cost: 2 draws a frame (main and mirror) at Medium and High, 1 at Low; 1 triangle each.
Hash counts a pixel: the commitments and the counts as built are in the table above the fidelity
table's end (written 2026-12-06 from the code).

Pixels shaded: only where no opaque wrote depth (the sky is after the ground, which covers
everything below the horizon); in the mirror, only the mirror target's sky pixels.

Human checks: the operator judges the sun and mountains at the phone checkpoint.

## 7. Idempotence and recovery

Shots are safe to repeat into `shots/T04/`. The sky is one source file plus `index.ts`; a broken
shader fails at `init` and the layer draws nothing, so the rest of the city still runs. Nothing
outside `src/sky/` and this plan is written.

## 8. Progress

- [x] 2026-12-06 Plan checked against the files as built: sections 2 and 4 amended (names in
  `common.glsl` have no `sc_` prefix, the switches are in `src/features.ts`, `screen()` and `ray()`
  exist, `F` carries ambient and the star amount). Nothing needed from T00.
- [x] 2026-12-06 M1 to M4 written together in one shader (`src/sky/sky.glsl`, `src/sky/index.ts`):
  gradient, haze, exact ridges with mesh, sun, stars, band, clouds, lights, tiers, `MIRROR` variant.
- [x] 2026-12-06 M1 proof. `compare --view sun --layers sky,post`: similarity 99.3. Ridge alignment
  (`.tmp/T04/ridgecheck.mjs`, band rows 300..380, columns 550..900 of the pair): mean |diff| per
  channel 4.63 at dx 0, dy 0, rising to 5.41..5.45 at one pixel sideways and 9.08..9.43 one pixel up
  or down, so the ridges sit on the same pixels; the 4x |diff| crop shows no outline along the
  ridge, only the mesh jitter, the light strip and stars (all re-hashed by design). Feet dissolve
  into the haze, no hard horizon line, in every pair.
- [x] 2026-12-06 M2 proof. Sun beside the original at sunset, Miami (`sun-miami`) and through the
  `high` view: same stripe count, widening and colour ramp; stripes over a 4-frame sequence 2 s
  apart: first gap at rows 362, 366, 369, 372 (down 3 to 4 px a frame; expected 0.1875 period x about
  20 px = 3.7 px). Disc edge smooth in the 4x crop.
- [x] 2026-12-06 M3 proof. `away`, `high`, `away-midnight` pairs: clustered fine stars, a few
  sparkles, clouds of the same character and placement band; `high` shows the light strip along the
  horizon. Looking straight up at midnight (`up_m1.png`): dense clustered fine stars, bright stars
  with sparkles, the band at the upper left, no seam at the cube-face edges.
- [x] 2026-12-06 M4 proof. Mirror through T00's probe floor (`mirror_probe.png`, crop): the sun
  reflected upside down, its cut-outs at the near edge; no star dust. Every switch off, and all four
  together, compiles and draws (no console error, no shader log).
- [x] 2026-12-06 Tiers: `compare --view high --q low` (99.3; mesh visibly coarser at Low: 3/3/2 rows)
  and `--view away --q medium` (99.4, same picture as High). Software rasteriser (`away_sw.png`,
  SwiftShader): same picture.
- [x] 2026-12-06 Motion: eight shots turning 0.0004 rad (a third of a pixel) each: mountain-band mean
  76.196..76.234, upper-sky mean 31.773..31.780, star energy 60,752..60,995 (within 0.4%): no crawl.
  Twinkle at midnight, 0.25 s steps: star energy 147,501..150,911, smooth.
- [x] 2026-12-06 `tests/sky/sky.test.mjs`: 4 tests pass; shown failing once (limit 0.5 in the
  same-massif test: "expected 0.9446693062782288 to be 0.8927235007286072").
- [x] 2026-12-06 Bytes and `check:task` (section 12).

## 9. Surprises and discoveries

- 2026-12-06 `npm run size -- sky` moves while siblings work, with no change in `src/sky`: 2,988
  when most layers were stubs, 2,642 and 2,594 an hour later with only app and gov stubbed. The sky's
  marginal bytes include the `common.glsl` helpers it is first to use (`hash21`, `line`, `pulse`,
  `laps`, `fogColor`, `ray`, `screen`); once another layer uses them they leave the sky's count.
- 2026-12-06 A star or light hash split into 10-bit fields gives exactly 0 for 1 value in 1,024, and
  the original's `step(r, share)` with share 0 then lights a sparkle in the fine layer (about 54 on
  the 96-cell grid). The fields are centred ((n + 0.5) / 1024), so no value is 0.
- 2026-12-06 Stepping the stripes 10 s apart aliases: 384 periods per 4,096 s is 0.94 of a period in
  10 s, which reads as a slow upward drift. 2 s steps show the true downward scroll.
- 2026-12-06 `compare` takes only the views of `tools/ref/views.json`, so the straight-up look had no
  original beside it.

## 10. Decision log

- 2026-12-06 (planner): one fragment path for every tier, tier differences by uniform branches on
  `F` (row counts, cloud octaves, clump and band noise), so Medium is the original's Medium sky and
  the bytes are paid once. If T14 finds register pressure from the unused High paths on a phone, it
  may split by define.
- 2026-12-06 (planner): ridges bit-exact, everything else statistically equal with cheaper hashes.
- 2026-12-06 (planner): stars, clouds, lights and the mesh rows are left out of the mirror: the
  ground blurs them away, and stars read as dust on the road [N: html].
- 2026-12-06 (T04): sections 2 and 4 corrected to the files as built (see Progress); no contract
  change needed. The sky uses `ray()` and `screen()` from `common.glsl` instead of writing its own.
- 2026-12-06 (T04): the massif values of a column pair come from **two** `hash21` calls, not three
  as planned: when the second column starts the next massif the original's mix weight is 0, so its
  value is exactly the first pair's second value. Proven in a float32 model of the shader against
  the original's `sky_peak` for every column of the three ranges (tests/sky).
- 2026-12-06 (T04): the ridge function takes the range's constants as arguments and is called
  three times (the original generated three copies); Low's row counts are derived as
  `(rows + 2) / 2` (3/3/2) instead of a second argument; the mirror compiles the row loop out.
- 2026-12-06 (T04): the per-pass state (`col`, `px`, `tanEl`, the gradients, `flank`, `notch`, the
  fills) is held in globals of the fragment shader, so the call sites stay short.
- 2026-12-06 (T04): the light cell's key is not wrapped round the circle: 1,500 whole cells close
  the circle, so the cells meet at az = +-0.5 without a seam; the wrap only made the last cell's hash
  equal the first's.
- 2026-12-06 (T04): `resolved` (the star fade in a small target) dropped: stars are not drawn in the
  mirror, and the main target's star cells stay far above the fade (at 1600 x 900 a fine cell is
  about 12 px).
- 2026-12-06 (T04): every switch is kept on: the module is under budget with all of them
  (section 12). The cut order stays the plan's.
- 2026-12-06 (T04): acceptance commands amended (section 6): no `--turn` flag exists, and the
  stripe sequence is stepped 2 s.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

**Result against Purpose.** The dusk gradient, the striped sun with its halo, two star layers with
the band, the three wireframe ranges, the haze and the horizon lights are drawn in all three moods
and all three tiers, beside the original at `sun`, `away`, `high`, `sun-miami`, `away-midnight`,
`high` at Low and `away` at Medium (similarity 99.1 to 99.5, guide only). Every signature feature
is kept; the ridge silhouettes sit on the original's pixels.

**Bytes.** `npm run size -- sky`: 2,988 when first measured with most siblings stubbed, 2,642 and
then 2,594 as siblings landed (budget 3,200). Savings of each switch, measured against 2,642: band
90, lights 290, clouds 158, third range 72 (all four off: not measured together for size).

**Frame cost.** 1 draw (3 vertices, 1 triangle) in the main pass, 1 in the mirror on Medium and
High, as `shot.mjs` printed; Low has no mirror pass (engine). Fill: only pixels no opaque layer
wrote depth to (depth 1, LEQUAL). Hashes a pixel: table in section 6 (worst 69 against the
original's 216; mountains 33 against 90; upper sky 20 against 68; mirror 27).

**Checks run.** `npm run check:task -- T04`: PASS (typecheck 0 errors in T04, 4 elsewhere; tests
4 passed; import rules 0; plan 0). Every shot: NVIDIA renderer (SwiftShader for `--mode software`),
no console error, no shader log.

**Not verified.** Timings (siblings share the GPU; not taken by rule). A phone's 16-bit `mediump`
(everything is `highp`). The sky behind T05's ground and real buildings (only T00's probe was used
for the mirror). The straight-up view beside the original (no reference camera for it). Firefox and
WebKit (only Chromium on the GPU and SwiftShader). The Low tier's coarser mesh is a deliberate
difference from the original, for the operator to judge at the phone checkpoint.
