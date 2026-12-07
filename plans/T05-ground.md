---
id: T05-ground
title: Streets, plazas and the wet reflection
status: done
depends_on: [T00, T02, T03]
owns: [src/ground/**, tests/ground/**, plans/T05-ground.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/plan/index.ts, docs/original/picture.md]
budget: 5000
updated: 2026-12-07
---

# T05: streets, plazas and the wet reflection

## 1. Purpose

Under the city: asphalt with puddles that mirror the towers and the sun, neon curbs round every
block, lane markings, the avenue's median tube pulsing on the beat, crossings, sidewalks, plazas
with their ring wave, rows of street lamps with their glows, and the street pattern running on to
the horizon beyond the far fade.

## 2. Context and orientation

- Design: `architecture.md` §3.5 (instance store, visible lists, near count, mirror prefix), §3.6
  (tile, wrap, far fade), §3.7 (look; "opaque, ground after buildings"), §3.8 (mirror per tier; Low
  has no mirror and uses "the ground's fake wet look"), §5.2 (tiers: density, far fade). Way of
  working: `AGENTS.md`, above all "GLSL ES 3.00": filter every periodic pattern, derivatives before
  any branch, clamp before `pow`/`sqrt`/`exp`/division, and the constant ground depth.
- The feature list with formulas and constants: `docs/original/picture.md` §3.2 (`GND-01` to
  `GND-18`), its shared-setup paragraph (cell frame, rounded-box distance fields, box-filtered cell
  data, per-axis footprints), and the cost paragraph (about 76 `sc_hashu`, 4 `texelFetch`, 5
  `textureLod`, 3 `fwidth`, about 13 `pow`, 15 `exp`, 1 `atan` a pixel). §4.2 "Ground" lists what
  can be cheaper; §2.5 the cell texture's bytes.
- The original's source, read-only: `C:\highsierralabs\Synthwave_City\src\layers\ground\shaders.ts`
  (helpers 86 to 191; `main` 193 to 354: cell frame 200 to 229, marks and pools 231 to 238, noise
  240 to 251, sidewalk 253 to 258, floor 260 to 263, plaza 265 to 279, far field 281 to 291,
  reflection 293 to 341, compose 343 to 353; posts 357 to 407; glows 409 to 448), `layout.ts`
  (disc 197 to 222, lamp layout 143 to 168), `index.ts`; its plan `plans/T04-ground.md` (why each
  filter exists).
- The earlier single-file build's ground, the model for constant depth and a flat style:
  `C:\highsierralabs\Synthwave_City_html\src\backdrop\ground.glsl` (it reads the mirror at the
  screen position and writes `gl_FragDepth = 0.99999`) and `plans/T04-backdrop.md` sections 9, 10.
- Terms. *Tile coordinate*: camera x, z (wrapped, in `F`) plus the fragment's camera-relative
  position; every pattern is periodic in the tile, and every lattice index is wrapped with integer
  arithmetic before hashing. *Footprint* `fw`: `fwidth` of the position per axis; each pattern is
  filtered against the axis it varies along. *REFL*: the program variant that reads the mirror
  (Medium, High); *FAKE*: the Low variant (`GND-04`). *Hash*: one call of `sc_hashu`.

Three choices this plan makes, with reasons:

1. **Constant depth in the vertex stage, not `gl_FragDepth`.** Writing `gl_FragDepth` turns off
   early depth rejection on common GPUs [M], and the ground's whole cost strategy is that it is
   drawn after the opaques so hidden ground is never shaded. The vertex shader sets
   `gl_Position.z = 0.9999 * gl_Position.w`: every fragment gets NDC depth 0.9999 (window 0.99995),
   behind everything within about 8 km at near 1 m and far 14 km, in front of the sky at 1.0. Clip
   space with `z = k w` is the original sky dome's `.xyww` idiom, which renders on every GPU here
   [N: city]. Check `k` against T00's projection constants.
2. **Cheaper value noise:** one `sc_hashu` per lattice corner of a packed, wrapped integer key
   (4 a noise, not 8). Puddle shapes land elsewhere than in the original (A5: no pixel identity);
   scales, thresholds and amplitudes are the original's.
3. **Lamps from the visible list.** One record per Medium lamp position, 12,800 in all.

**Amended 2026-12-06 against the files as built (the files win; Decision log):**

- `src/common.glsl` names have no `sc_` prefix: `hashu`, `unit`, `bits`, `hash21` (2 `hashu`),
  `hash33` (5), `place`, `wrap`, `farFade`, `fog`, `fogAmount`, `fogColor`, `pal`, `cube()`,
  `quad()`, `rec(n)`, `project`, `sprite`, `minSize`, `isAvenue`, `gridLine`, `corridorHalf`,
  `roadHalf`, `cellData(ivec2)`, `line`, `pulse`, `detail`. Its `noise()` is four `hash21`, i.e. 8
  `hashu`, so the ground keeps its own 4-hash wrapped noise (choice 2 above).
- Projection (engine.ts `passCamera`): clip z = d - 2, w = d (near 1, no far), so NDC depth is
  1 - 2/d. `z = 0.9999 w` is the depth of d = 20,000 m: behind everything modelled (FAR 14,000)
  and in front of the sky (1.0). T00's probe floor uses 0.99999 (window 0.999995); the ground's
  window depth 0.99995 is in front of it, so with LEQUAL the ground shows whichever is drawn first.
- Beat slots (contracts.ts): pulse `(1 - fract(beat))^3` is `uTime.w` (the original's `uBeat.x`),
  beats mod 64 `uTime.z` (so the plaza wave's `fract(beat)` is `fract(uTime.z)`), bar phase
  `uBeat.x`. Glow is `uLevel.z`, wetness `uLook.x` (1, unused: Decision log), motion `uLook.z`,
  tier `uRes.z`, density `uRes.w`, R0/R1 `uFade.xy`, metres per pixel at 1 m `uFade.z`.
- The mirror image is unit 1 (`T1`); the engine already allocates it with mips
  (`target(..., mips 1)`, LINEAR_MIPMAP_LINEAR) and calls `mipmaps(mirror)` after the mirror pass,
  so the "needs from T00" item is met. On Low unit 1 is null and the FAKE program never samples it.
- Variant defines must be the build's reserved names (`FAR`, `MIRROR`), which the GLSL minifier
  leaves alone: the disc's Low (FAKE) program is `#define FAR`; `lamp.glsl` is the posts by
  default and the glows with `#define FAR`.
- `cube()` reads `gl_VertexID` itself, so three boxes per instance cannot share it: the posts use
  a local `box(v)` with the same formula.

## 3. Scope

Owned: `src/ground/**`.

Features answered for: `GND-01` to `GND-18` (`docs/original/picture.md` §3.2), including how the
mirror pass is read (taps, roughening, puddles and plazas near-mirror) and the fake wet look of
the Low tier.

Frame cost: the original's ground is its heaviest shader per pixel (about 76 hashes, 9 texture
reads, 13 `pow`), and computes the fake reflection even where the real one replaces it. Here the
ground is drawn after the buildings so the depth test hides most of it, the fake is compiled only
where it is used, and the noise count comes down where the inventory calls the result subtle.
Lamps are an instance set drawn from the visible list, not all 25,600 every frame.

Optional, first to go, in order: `GND-10` stop bars; `GND-12` block floor grid; `GND-11` slab
joints; `GND-09` zebra crossings; `GND-15` lamp pools; `GND-17` lamp posts (the glows stay).

## 4. Interfaces

Consumed (T00's and T02's; cited, not copied):

- `src/engine.ts`: `addLayer(order, draw, mirror)` three times: the disc at the ground's order
  (after every opaque layer, before the sky; mirror false), the posts in the opaque band (mirror
  false), the glows in the sprite band (mirror true). `addSet(records, 1, cellOf, 760)`,
  `drawSet`, `setCount`, `setNear`; `tier`.
- `src/gl.ts`: `prog`, `state` (opaque; additive depth-tested without depth write), float upload
  of the records (done by `addSet`).
- `src/common.glsl`: block `F`; `sc_hashu`, `sc_hash21`, `sc_hash33` bit for bit; `place`,
  `fog`, `fogAmount`, `pal`, `cube()`, `quad()`, `rec(n)`; the road-grid helpers (avenue flag,
  road and corridor half-widths); `sc_line`, `sc_pulse`, `sc_detail`; the camera-facing sprite and
  the minimum-pixel-size helper.
- `F` slots: view-projection of the pass and of the mirror; camera x, height, z, pass; time, loop
  phase, beat (pulse, bar phase); target size, tier, density; far-fade radii and the four fog
  numbers; sun direction; sky top, mid, horizon; sun bottom; ambient; glow; reduced motion; palette.
- Textures: the cell texture on unit 2 (40 x 40 RGBA8: district, palette index, tallest / 4 m,
  random byte; picture.md §2.5), built from T02's plan; the mirror target on unit 1.
- `src/contracts.ts`: world constants (cell, cells, avenue spacing, corridor, road and median
  widths), `FEAT_GND_STOP`, `FEAT_GND_FLOOR`, `FEAT_GND_SLABS`, `FEAT_GND_ZEBRA`, `FEAT_GND_POOLS`,
  `FEAT_GND_POSTS`.

As built (2026-12-06): `addLayer(order, draw, mirror)` with `O_GROUND` (40, after `O_BUILD`,
`O_STREET`, `O_AIR`, before `O_SKY`) for the posts and then the disc (equal orders draw in
registration order, so the posts are drawn first and hide the disc under them), `O_SPRITES` with
mirror 1 for the glows. `addSet(records, 1, cellOf, 760, reach 8, top 12)`; `drawSet(set, verts,
first, count)`; `setNear`, `setCount`; `tier` from engine.ts. The disc is `drawInst(null, 4320, 1)`
(720 quads from `gl_VertexID`; the 48 centre quads are degenerate on one side, 1,392 real
triangles as the original). The glows draw 6 vertices a record (one lamp) on Low and Medium and
12 on High (two lamps at -20 and +20 m along the road); the posts 108 (three boxes) and 216.

Provided: `init()`: compiles four programs (disc REFL, disc FAKE, posts, glows), builds the lamp
records from the grid constants (no plan data needed), registers the set and three layers.

Needs from T00 (also in the final report): an order band for the ground after the opaques and
before the sky; **mipmaps on the mirror target, generated after the mirror pass, with trilinear
filtering** (the asphalt reads it at about mip 4; without mips five taps show five ghost images);
ambient and the four fog numbers in `F`; `sc_hashu` callable by name; the six switches.

Lamp record (one texel; amended 2026-12-06): tile x and z of the Medium lamp's pole base, and the
unit direction from the pole towards the road centre (x, z). The road's grid-line index is derived
in the shader from the pole's coordinate across the road, `floor(fixed / CELL + 0.5)` (its parity
gives the colour, orange on even lines and cyan on odd; `index mod 4 == 0` marks an avenue: head
9 m, else 7 m; 40 is a multiple of 4, so the unwrapped index gives the same answers).
Layout as `layout.ts:143-168`: pairs facing across every road, pole `roadHalf + 0.9` from the
centre line, head 1.7 m inside the curb, Medium spacing 80 m from half a spacing past each
crossing. High spacing is 40 m, at -20 m and +20 m from each Medium position: every instance draws
two lamps at High and one otherwise, so the list is the same on every tier. 8 records a cell.

## 5. Plan of work

**M1. Depth, disc, cell frame, curb, mirror read (riskiest).** Goal: prove the structure. Work:
the disc from `gl_VertexID` (rings at 2, 4, ..., 16,384 m and 24,500 m, 48 segments, 1,392
triangles, as `layout.ts:197-222`) with the constant depth of section 2; at the top of `main` the
three `fwidth` (position, curb distance, block distance); the cell frame and box-filtered cell data
(4 `texelFetch`); the neon curb `GND-05` with its spill; the mirror read of `GND-03`: project the
ground point and a point `0.04 * distance` above it with the mirror's view-projection, `rup` the
unit direction between them, slide by the ripple, taps along `rup` at
`lod = log2(max(spread * mirrorHeight * 0.55, 1))`, weight `mix(0.07, 1, (1 - cosT)^4) * gloss`.
Proof: `--view street --layers sky,ground` shows the sun and ridges reflected under the sun in
the right place and orientation; `--mode software` shows the same, with the sky nowhere over the
ground; lamp glows (M3) and T00's probe boxes are not cut where they meet the ground.

**M2. Surfaces and markings.** Goal: `GND-01`, `-02`, `-06` to `-14` by their formulas. Work:
damp from big and mid noise at all tiers, plus the 2 m octave and the 0.2 m grain at High only
(uniform branches on the tier); if dropping the 2 m octave lowers the puddle share in `--view top`
by more than 20%, raise the mid weight from 0.7 to 0.76 (the same variance). Puddles; asphalt;
sidewalk slabs and joints (`FEAT_GND_SLABS`); block floor grid (`FEAT_GND_FLOOR`); plazas with the
beat wave (rings sweep to 62 m every beat, hub pulse); markings per axis, computed only where the
carriageway mask is above 0 (a branch after the derivatives): dividers and dashes, edge lines,
double yellow, median edges and the tube flowing at 10 m/s, +35% on the beat; zebras
(`FEAT_GND_ZEBRA`); stop bars (`FEAT_GND_STOP`). The ripple fields scroll by the loop phase times
whole lattice cells (the original's rates times 4,096 s, rounded: 451 and 287 for the first field,
-123 and 82 for the second, which only High keeps), so the loop wrap is seamless.
Proof: `street`, `side`, `plaza`, `top` beside the original.

**M3. Lamps.** Goal: `GND-15`, `-17`, `-18`. Work: records and set as section 4; glows as
`shaders.ts:409-448` (half-size 2.2 m, at least 2 px, gain `farFade * (2.2/size)^1.35 * (1 -
fogAmount)`, halo and core, spread into the halo when held at minimum size), drawn for every listed
id in both passes; posts as three `cube()` boxes (tapered pole, arm 2.6 m over the road, flat L3
head 1.24 x 0.18 x 0.40 m), pole thickened to at least 1.1 px, faded out between 520 and 760 m,
drawn for the first `setNear` ids only (`FEAT_GND_POSTS`); pools analytic in the disc shader with
spacing 40 m at High and 80 m otherwise (`FEAT_GND_POOLS`). Proof: rows of orange and cyan glows to
the far fade in `--view high`; posts near the camera in `street`; the draw and instance counts that
`shot.mjs` prints, recorded.

**M4. Low tier, far field, budgets, cut points.** Goal: `GND-04`, `GND-16`, the counts of section 6.
Work: the FAKE variant (sky by reflected direction dimmed by `canyon`, sun glint with its base
clamped, neon streaks from two 1D noises over the bearing, 2 hashes each); far-field sparkle only
beyond `R0` and each noise only where its detail factor is above 0 (branches after the
derivatives); count hashes, reads and `pow` per path from the code; build with each switch off.
Proof: `--q 0 --view street` reads wet; `--view high` shows sparse twinkling points on the plain;
`npm run size -- ground` with each `--off`.

## 6. Validation and acceptance

```
node scripts/shot.mjs --layers sky,ground --view street --t 12 --out shots/T05/street.png
node scripts/shot.mjs --layers sky,ground --view top --out shots/T05/top.png
node scripts/shot.mjs --layers sky,ground --view high --out shots/T05/high.png
node scripts/shot.mjs --layers sky,ground --view plaza --frames 8 --dt 0.07 --out shots/T05/wave.png
node scripts/shot.mjs --layers sky,ground --view low --frames 8 --move 0,0,-4 --out shots/T05/fwd.png
node scripts/shot.mjs --layers sky,ground --view street --q 0 --out shots/T05/street_q0.png
node scripts/shot.mjs --layers sky,ground,probe --view street --mode software --out shots/T05/sw.png
npm run compare -- --view street --layers sky,ground     (also side, plaza, top, high, low)
npm run size -- ground
npm run check:task -- T05
```

Each shot prints the NVIDIA renderer (SwiftShader for software), no console error, no shader
warning. To open and describe, each beside the original's same named view: `street` (near:
reflections streaked down the road, puddles near-mirror, markings, the median tube, lamps), `high`
(far: the curb grid in colour to the horizon, glows to the far fade, sparkle beyond it, no hard
edge where the ground meets the sky), `top` (from above: the grid, plazas, district colours). The
forward sequence shows no crawling on dashes, curbs, zebras or slab joints; the plaza sequence
shows a ring sweeping out on the beat. A tile-edge shot (camera x 6,395 to 6,405) shows no seam.

| Id | Feature | Class | End state |
|---|---|---|---|
| GND-01 | asphalt | supporting | simplified: the original's colour and formula; value noise of 4 hashes (patches land elsewhere, A5); the 2 m octave and the 0.2 m grain on High only (puddle share at Medium -2.8% street, -14.8% looking down) |
| GND-02 | puddles | supporting | kept (formula and thresholds; shapes differ with the hash) |
| GND-03 | wet reflection | signature | kept on High (5 taps, both ripple fields); simplified on Medium: 3 taps of the same variance half a mip higher, one ripple field. Seen beside the original in street, plaza, low-miami: sun, lamps and towers streaked down the road, near-mirror puddles and plazas |
| GND-04 | fake reflection (Low) | supporting | kept on Low only (not computed under the real one); streaks from 1D noise over the bearing |
| GND-05 | neon curb | signature | kept (formula, spill) |
| GND-06 | lane markings | supporting | kept (carriageway only) |
| GND-07 | street centre line | supporting | kept |
| GND-08 | avenue median tube | supporting | kept (flow, +35% on the pulse) |
| GND-09 | zebra crossings (`FEAT_GND_ZEBRA`) | subtle | kept, behind the switch |
| GND-10 | stop bars (`FEAT_GND_STOP`) | subtle | kept, behind the switch |
| GND-11 | sidewalk slabs (`FEAT_GND_SLABS`) | subtle | kept, behind the switch; tone from 1 hash; grain only on High |
| GND-12 | block floor grid (`FEAT_GND_FLOOR`) | subtle | kept, behind the switch |
| GND-13 | compose and block tint | mechanism | kept (the no-op `uWet` terms dropped) |
| GND-14 | plazas and the beat wave | supporting | kept (sequence: a ring sweeps out each beat) |
| GND-15 | lamp pools (`FEAT_GND_POOLS`) | subtle | kept, behind the switch |
| GND-16 | far-field sparkle | subtle | kept, beyond R0 only, 1 hash per octave |
| GND-17 | lamp posts (`FEAT_GND_POSTS`) | subtle | simplified: three boxes (straight tapered pole, arm, head), near list only, in both passes |
| GND-18 | lamp glows | supporting | kept (the original's sprite), drawn from the visible list |

Bytes: `npm run size -- ground` at most 5,000, with each switch's saving recorded.

Frame cost. Draws a frame: disc 1, posts 2, glows 2 (main and mirror) at Medium and High (amended
2026-12-06: posts in the mirror, Decision log); 3 at Low; against the original's 5. Instances: glows only for listed lamps within `R1` and in view (the
original: 12,800 or 25,600 in both passes), posts only within 760 m (the original: 2,048 or 4,096
in both passes). Per ground pixel, the commitment, counted from the code at the end:

| Per pixel | Original | High | Medium (phone) | Low |
|---|---|---|---|---|
| Hashes within `R0` | about 76 | at most 26 | at most 14 | at most 14 |
| Hashes beyond `R0` | about 76 | at most 26 | at most 20 | at most 24 |
| `texelFetch` (cell data) | 4 | 4 | 4 | 4 |
| Mirror taps | 5 | 5 | 3 | 0 |
| `atan`, `pow(x, 900)` | 1, 1 | 0, 0 | 0, 0 | 1, 1 |
| **As built, counted from `ground.glsl`** | | | | |
| Hashes within `R0`, at most | about 76 | 25 (4 + 4 + 4 + 4 damp and grain, 1 slab, 4 + 4 ripples) | 13 (4 + 4, 1, 4) | 13 (4 + 4, 1, 2 + 2 streaks) |
| Hashes beyond `R0`, at most | about 76 | 27 in principle (+2 sparkle), 19 in fact: beyond 2,500 m the footprint is at least 2,500 x 2 tan 31 deg / height, over 0.56 m below a 5,300 px tall buffer, where `detail` makes the 0.2 m grain and the 0.8 m ripple 0 and skips their hashes | 15 | 15 |
| `texelFetch`, mirror taps, `fwidth` | 4, 5, 3 | 4, 5, 3 | 4, 3, 3 | 4, 0, 3 |
| `pow` | about 13 | 13 `gline` (12 markings where the carriageway is, 1 curb) | 13 | 13 + glint |

What goes at Medium, in the order the inventory calls it least visible: the fake computed under
the real reflection (no visible change, 16 hashes, the `atan` and the glint); the second ripple
field (8); the 0.2 m grain (8); the 2 m damp octave (8); sparkle inside `R0`, where buildings stand
(10); two mirror taps (5 becomes 3: offsets 0 and +-0.8 spread, weights 0.44, 0.28, 0.28, the
5-tap kernel's variance, lod raised 0.5); and half of every remaining noise's hashes (the cheaper
noise). Early depth rejection under buildings is kept by the constant depth of section 2.

Human checks: the wet look at street level on the operator's phone (the original's open check
H-T04-1).

## 7. Idempotence and recovery

Shots are safe to repeat into `shots/T05/`. Lamp records are rebuilt in `init` from constants, so
nothing persists. A program that fails to compile draws nothing; the rest of the city runs. Nothing
outside `src/ground/` and this plan is written.

## 8. Progress

- [x] 2026-12-06 Plan checked against the files as built; sections 2 and 4 amended (Decision log).
- [x] 2026-12-06 M1: `src/ground/ground.glsl` (disc, REFL and FAR=FAKE), `lamp.glsl` (posts,
  FAR=glows), `lamps.ts` (records), `index.ts` (set, programs, three layers). First shot
  `--layers probe,ground,post --view street`: the sun and the probe's towers mirrored in the road,
  curbs, median tube, dashes, posts and glows; no console error or shader log. Compare `street`
  (ground, post): the same picture as the original at the same camera (alignment by
  `.tmp/T05/align.mjs`: dx 0, dy 0 at street, side, plaza, low, high, far).
- [x] 2026-12-06 Constant depth on SwiftShader (`--mode software`, probe, street and low): the same
  picture as the GPU; difference GPU against software mean 0.28 / 0.27 levels, 192 / 205 pixels of
  1,440,000 over 32 levels, all on window and box edges (rasteriser antialiasing), none along a
  box's base where it meets the road (`shots/T05/diff_street.png`, `diff_low.png`).
- [x] 2026-12-06 M2 and M3 (surfaces, markings, plazas, lamps) built with M1 and compared:
  street, side, plaza, low, high, far, top, edge, roof at High; street, high at Medium; street at
  Low; low-miami and high-midnight with the sky. Puddle share without the 2 m octave (Medium
  against High, scratch mask shots): -2.8% at street, -14.8% looking down from 12 m, under the
  plan's 20%, so the mid weight stays 0.7.
- [x] 2026-12-06 Posts drawn in the mirror too (Decision log): compare `street --q medium`.
- [x] 2026-12-06 M4: FAKE on Low compared (`street --q low`); far-field sparkle seen in `high` and
  `far`; hashes counted from the code (section 6 table); switch sizes in section 12.
- [x] 2026-12-06 Sequences: forward along the avenue from 28 m (8 frames, 1.3 m a step) and from
  120 m at pitch -0.9 (8 frames, 0.7 m a step), crops stacked by `.tmp/T05/montage.mjs`
  (`shots/T05/fwd_m.png`, `above_m.png`): dashes, curbs, median, zebras and lamp rows move with the
  camera and do not crawl. Plaza, 8 frames 0.07 s apart (`wave_m.png`): a ring sweeps from the hub
  to the outer rings over one beat, the hub flashes at its start. Tile edge (camera at x 6,400 and
  6,395): no seam.
- [x] 2026-12-06 `tests/ground/lamps.test.ts` (layout against the original's rule, invariants),
  shown failing with the setback sabotaged (0.9 to 1.9 m: 2 failed) and passing; `npm run
  check:task -- T05` PASS.
- [x] 2026-12-06 `FEAT_GND_POSTS` made to cut the posts' GLSL and program too (it saved nothing
  before); every switch off compiles and draws (`shots/T05/all_off.png`, no shader log). `npm run
  verify -- --layers probe,ground,post`: VERIFY OK. Final `check:task -- T05` PASS. Outcomes
  written; status done.
- [x] 2026-12-07 review round 1, finding 12 (`.tmp/review/r1-findings.md`), confirmed and fixed
  (R8): the wet road's ripple fields drifted `uTime.y * (451, 287)` and `(-123, 82)` lattice cells,
  whole cells but not whole periods (8000 and 1600), so both fields jumped to other lattice values
  at the loop's wrap. The original jumps too (`uTime * (0.11, 0.07)` with uTime wrapping at 4096 s).
  Now the drift goes out at the same speeds for half the loop and back for the other half
  (`sweep = 0.5 - abs(uTime.y - 0.5)`), so the fields are where they started at the wrap; up to
  t = 2048 s the picture is unchanged. `node .tmp/R1/ripple.mjs` (2000 tile points, JS port of
  `vnoise`): across the wrap (t = 4096 - 1/60 against 0) the largest change was 0.884 (field A)
  and 0.876 (B) before, 0.0027 and 0.0007 after, the same as one frame mid-loop (0.0028, 0.0008).
  Pictures, ground only, `--view street --post 0`, t 4095.99 against t 0: 110,201 pixels differ
  before, 9,072 after; t 2000 against 2000.01: 5,171. Bytes (`npm run size -- ground`, back to
  back): +16 marginal, +8 file.
- [x] Seen, not fixed (not in the round's findings): the far-field sparkle's twinkle
  `sin(uTime.x * 1.7 + ...)` makes 1,108.2 cycles a loop, so it jumps 1.42 rad at the wrap; most of
  the 9,072 pixels above are likely that (inferred, not isolated). 1.6997 would make it 1,108
  whole cycles.
  2026-12-07 (T00's review-fix executor, round 1, by the orchestrator's brief): the factor is now
  `1.69965071`, the float32 nearest to 1108 x 2 pi / 4096 = 1.6996507...: 1,108 whole cycles a
  loop (`uTime.x` is seconds within the loop, `time % LOOP` in engine.ts), leaving a phase error
  of 2.1e-4 rad over the loop in float32 (1.6997 would leave 0.20 rad, 1.69965 2.7e-3;
  `.tmp/R1B/sparkle.mjs`). Only that literal changed. Bytes (R1B back-to-back sequence, stub
  tree): +34 at level max, +6 zlib 9. Pixels across the wrap (`.tmp/R1B/wrap.sh`: ground only,
  `--post 0`, t 4095.99 against t 0, and t 2000 against 2000.01): at `--view street` 9,072 against
  5,171 with the new factor, the same 9,072 as before it, so the sparkle was not that difference;
  at `--view high`, where the far field shows, 131,730 pixels (up to 112 levels) with 1.7 and
  97,633 (up to 112) with the new factor. The wrap is also a beat onset (7,168 beats a loop), and a
  mid-loop step across a beat onset, t 1999.99 against 2000, changes 97,664 pixels by up to 112:
  what remains at the wrap is the beat, as anywhere in the loop (28,111 by up to 7 for 2000
  against 2000.01, no onset). Pictures `shots/R1B/w-new-*.png`, `w-old-*.png`.

## 9. Surprises and discoveries

- 2026-12-06: the reference view `top` sits 12 px lower in the original than here (best offset of
  the pair dy -12, dx 0; every other view 0, 0). The original's harness fly camera clamps pitch to
  +-1.55 every frame (`dev/flyCamera.ts:31` at the original), so its straight-down
  `-pi/2 + 0.001` is drawn at -1.55: 0.02 rad at 2,400 m is 48 m, 12 px at 4 m a pixel. Not a
  ground defect; for T01 and T15 when they judge the `top` pair.
- 2026-12-06: the original's ground ends at its camera's far plane (14 km, a straight line across
  the screen); this build's has no far plane, so the disc runs to its 24.5 km rim, a slight curve
  just below the horizon (seen in `high` and `far` without the sky). With the sky drawn the band
  between is fog on both sides (the ground at the fog cap 0.96, the sky's haze below the horizon)
  and no edge shows (`shots/T05/sky_high.png`, compare `high` with sky).
- 2026-12-06: at Medium the original's streaks under the near lamps are brighter than this build's
  were with only the glows mirrored: its posts are in the mirror, and their L3 heads (7 x the lamp
  colour) make most of the streak (compare `street --q medium`, `shots/T05/cmp-q1` against
  `cmp-q1b`).
- 2026-12-06: mirror format on the real ground (T03's open check): `--layers post,sky,probe,ground
  --view street`, `--param fmt=aaa` (RGBA16F mirror) against `fmt=aba` (R11F_G11F_B10F): mean
  0.23 levels, max 3, no pixel over 8 at Medium; mean 0.20, max 4 at High.
- 2026-12-06: the whole-app build failed for a while on a sibling's half-written file
  (`src/camera/rig.ts` importing names `src/camera/tour.ts` did not yet export); `size --off` was
  retried later as AGENTS.md says.

## 10. Decision log

- 2026-12-06 (planner): constant depth by `z = 0.9999 w` in the vertex shader instead of
  `gl_FragDepth`, to keep early depth rejection; to be confirmed by M1 on the GPU and on SwiftShader.
- 2026-12-06 (planner): High and Medium share one REFL program; the tier picks taps, octaves and
  lamp spacing by uniform branches. Low has its own FAKE program.
- 2026-12-06 (planner): posts and the disc are not drawn in the mirror; glows are (they make the
  reflected rows of lights); the original reflected posts too, which the blur hides.
- 2026-12-06 (executor): plan amended to the files as built (section 2, "Amended"; section 4,
  "As built" and the lamp record): common.glsl names without `sc_`; beat, glow, tier and fade
  slots as contracts.ts has them; the mirror's mips are already the engine's; variant defines are
  `FAR` (the only names the minifier keeps besides `MIRROR`); a local `box(v)` for the posts; the
  lamp record carries the direction to the road and the line index is derived from position.
- 2026-12-06 (executor): `uWet` (`uLook.x`) is not read: it is 1 in both builds and nothing
  changes it (picture.md 2.1); the original's `mix(1.5, 1, uWet)` and `* uWet` are no-ops.
- 2026-12-06 (executor): **the posts are drawn in the mirror pass too**, reversing the planner's
  entry above: without them the streaks under the near lamps were visibly dimmer than the
  original's at Medium (Surprises). Cost: one draw and the near records' boxes again at half size
  (264 near records x 108 vertices at Medium in `street`).
- 2026-12-06 (executor): the mirror is read at `gl_FragCoord.xy / uRes.xy` (exact for a ground
  point, since the mirror image is aligned with the main view); only the streak direction `rup`
  goes through `uMirrorVP`.
- 2026-12-06 (executor): every noise, the slab tone, the plaza and the far sparkle run only where
  their mask or detail factor is above 0 (branches after the three `fwidth`); markings only where
  the carriageway mask is above 0.
- 2026-12-06 (executor): the posts are three boxes (a pole tapered from 0.17 to 0.08 m, an arm,
  the 1.24 x 0.18 x 0.40 m head), not the original's bent four-sided tube; the pole and the arm
  are held at 1.1 px at least. Lamps at the High spacing are drawn as two per record at -20 and
  +20 m, so one set and one list serve every tier.
- 2026-12-06 (executor): the far-field sparkle takes one `hashu` per lattice cell (jitter from
  the low two bytes, lit and colour from the top 16 bits) instead of `hash33` (5); the Low streaks
  use a 1D noise over the bearing (2 hashes) instead of a 2D one at a fixed row (4 or 8).
- 2026-12-07 (review round 1, finding 12): the ripple drift goes out and back over the loop
  rather than a shift of whole periods. A whole-period shift needs 8,000 and 1,600 lattice cells a
  loop, 15 and 11 times the original's drift (about 1.6 m/s instead of 0.1); out and back keeps
  the original's speed and only reverses the drift once, at 2,048 s (at about 0.1 m/s; inferred
  not to be visible, no sequence across 2,048 s was taken). Cost +8 bytes in the file.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

**Result against Purpose.** The ground draws the original's picture: wet asphalt with puddles that
mirror the towers, the sun and the lamps (High, Medium) or the fake wet look (Low), neon curbs round
every block to the horizon, lane markings, the avenue tubes pulsing on the beat, zebras, stop bars,
slabs, block floors, plazas with the beat wave, lamp rows with glows and pools, and the sparkle on
the plain beyond R0. Looked at beside the original (`npm run compare`, layers `ground,post` and
`sky,ground,post`): street, side, plaza, low, high, far, top, edge, roof at High; street and high at
Medium; street at Low; low-miami, high-midnight. Differences seen: puddle and streak shapes (other
hashes, A5); posts straight instead of bent; at Medium a smoother asphalt (no 2 m octave or grain);
the disc's rim at 24.5 km instead of the original's 14 km far plane (hidden by the sky's haze).

**Bytes** (`npm run size -- ground`, marginal packed; it moves with the siblings' code because
deflate shares context: 3,872, 3,718, 3,758 and 3,782 in four runs on 2026-12-06): **3,782 of
5,000**. Switch savings, each alone: `FEAT_GND_STOP` 48 (3,758 to 3,710), `FEAT_GND_FLOOR` 32,
`FEAT_GND_SLABS` 104, `FEAT_GND_ZEBRA` 32, `FEAT_GND_POOLS` 150, `FEAT_GND_POSTS` 402 (3,782 to
3,380, after its GLSL and `prog` were put behind the switch); all six off 2,986 (saves 796). No
cut was needed.

**Frame cost** (`shot.mjs` counts; ground only unless said). High `street`: main 3 draws, 95,520
vertices, 31,840 triangles (disc 1,440 incl. 48 degenerate, posts 264 near records x 2 lamps x 36
triangles, glows 2,848 listed records x 2 lamps x 2); mirror 2 draws, 30,400 triangles. Medium
`street` (probe present): main 14,544 triangles, mirror 13,104 (posts and glows). Low `street`:
13,104 triangles, 3 draws. The original: 200,048 triangles a pass at High, 100,720 at Medium and
Low, both passes on the mirrored tiers, 5 draws: this build submits about 16% (High), 14% (Medium)
and 13% (Low) of it. Lamp glows listed: 2,848 of 12,800 records at High `street` (the original
draws 25,600 lamps per pass); posts only for the near part of the list (264 records). Per ground
pixel: the "as built" rows of the section 6 table (High 25 hashes at most within R0, Medium 13, Low
13; 4 `texelFetch`; 5 / 3 / 0 mirror taps; `atan` and the 900 power on Low only).

**Checks run.** Every shot printed the NVIDIA renderer (SwiftShader with `--mode software`) and no
console error or shader log. `npm run verify -- --layers probe,ground,post`: packed against
unminified and culled against whole, 16 of 16 views "same", 0 differing pixels each, VERIFY OK.
`npm run check:task -- T05`: PASS. Unit test shown failing and passing (Progress).

**Not verified.** The whole-app `npm run verify` (all layers) timed out waiting for the page
(`page.waitForFunction: Timeout 60000ms`) while siblings were mid-work; with the ground alone it
passes. `npm run smoke` (the packed file in Chromium, Firefox and WebKit) was not run: the
session's permission check refused the command. Firefox and WebKit were therefore not tried with
this layer. No timing taken (siblings share the GPU). The ground under buildings, street life and
the other layers' real geometry was not seen (only T00's probe boxes). A phone's `mediump` and the
human check H-T04-1 (the wet look on the operator's phone) remain.
