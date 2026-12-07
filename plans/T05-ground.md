---
id: T05-ground
title: Streets, plazas and the wet reflection
status: ready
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

Provided: `init()`: compiles four programs (disc REFL, disc FAKE, posts, glows), builds the lamp
records from the grid constants (no plan data needed), registers the set and three layers.

Needs from T00 (also in the final report): an order band for the ground after the opaques and
before the sky; **mipmaps on the mirror target, generated after the mirror pass, with trilinear
filtering** (the asphalt reads it at about mip 4; without mips five taps show five ghost images);
ambient and the four fog numbers in `F`; `sc_hashu` callable by name; the six switches.

Lamp record (one texel): tile x and z of the Medium lamp's pole base, an orientation code 0 to 3
(road along x or z, which side), and the road's grid-line index (its parity gives the colour,
orange on even lines and cyan on odd; `index mod 4 == 0` marks an avenue: head 9 m, else 7 m).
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
| GND-01 | asphalt | supporting | |
| GND-02 | puddles | supporting | |
| GND-03 | wet reflection | signature | |
| GND-04 | fake reflection (Low) | supporting | |
| GND-05 | neon curb | signature | |
| GND-06 | lane markings | supporting | |
| GND-07 | street centre line | supporting | |
| GND-08 | avenue median tube | supporting | |
| GND-09 | zebra crossings (`FEAT_GND_ZEBRA`) | subtle | |
| GND-10 | stop bars (`FEAT_GND_STOP`) | subtle | |
| GND-11 | sidewalk slabs (`FEAT_GND_SLABS`) | subtle | |
| GND-12 | block floor grid (`FEAT_GND_FLOOR`) | subtle | |
| GND-13 | compose and block tint | mechanism | |
| GND-14 | plazas and the beat wave | supporting | |
| GND-15 | lamp pools (`FEAT_GND_POOLS`) | subtle | |
| GND-16 | far-field sparkle | subtle | |
| GND-17 | lamp posts (`FEAT_GND_POSTS`) | subtle | |
| GND-18 | lamp glows | supporting | |

Bytes: `npm run size -- ground` at most 5,000, with each switch's saving recorded.

Frame cost. Draws a frame: disc 1, posts 1, glows 2 (main and mirror) at Medium and High; 3 at Low;
against the original's 5. Instances: glows only for listed lamps within `R1` and in view (the
original: 12,800 or 25,600 in both passes), posts only within 760 m (the original: 2,048 or 4,096
in both passes). Per ground pixel, the commitment, counted from the code at the end:

| Per pixel | Original | High | Medium (phone) | Low |
|---|---|---|---|---|
| Hashes within `R0` | about 76 | at most 26 | at most 14 | at most 14 |
| Hashes beyond `R0` | about 76 | at most 26 | at most 20 | at most 24 |
| `texelFetch` (cell data) | 4 | 4 | 4 | 4 |
| Mirror taps | 5 | 5 | 3 | 0 |
| `atan`, `pow(x, 900)` | 1, 1 | 0, 0 | 0, 0 | 1, 1 |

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

- [ ] Not started.

## 9. Surprises and discoveries

None yet.

## 10. Decision log

- 2026-12-06 (planner): constant depth by `z = 0.9999 w` in the vertex shader instead of
  `gl_FragDepth`, to keep early depth rejection; to be confirmed by M1 on the GPU and on SwiftShader.
- 2026-12-06 (planner): High and Medium share one REFL program; the tier picks taps, octaves and
  lamp spacing by uniform branches. Low has its own FAKE program.
- 2026-12-06 (planner): posts and the disc are not drawn in the mirror; glows are (they make the
  reflected rows of lights); the original reflected posts too, which the blur hides.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished.
