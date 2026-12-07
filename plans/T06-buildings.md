---
id: T06-buildings
title: Neon towers
status: ready
depends_on: [T00, T02, T03]
owns: [src/buildings/**, tests/buildings/**, plans/T06-buildings.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/plan/index.ts, docs/original/picture.md]
budget: 8500
updated: 2026-12-07
---

# T06: neon towers

## 1. Purpose

The towers: about 17,000 boxes and round towers with window grids lit in zones, neon edge trim,
light bands and fins, shop fronts with signs at street level, animated sign panels and equaliser
facades on the beat, megatower spines, lit crowns, spires and aviation lights, each pattern fading
to its average with distance instead of shimmering.

## 2. Context and orientation

Read design §3.5 to §3.8 and §5.2, and `AGENTS.md` whole. The original layer is
`C:\highsierralabs\Synthwave_City\src\layers\buildings\` (read-only), the authority for every
number; `docs/original/picture.md` §3.3 summarises it with line citations, and the original's
`plans/T05-buildings.md` says why (read its Surprises and Decision log).

| Original | What it does | Here |
|---|---|---|
| `geometry.ts` | unit box (20 vertices, no bottom), 28-sided cylinder (88); face id 0 +x, 1 -x, 2 +z, 3 -z, 4 top; u left to right seen from outside, v up; cylinder wall is face 0, u = 1 - i/28 | `tower.glsl` vertex stage from `gl_VertexID`, camera-facing faces only |
| `pack.ts`, `shaders/vertex.ts:35-183` | per vertex, 8 `sc_hash33` of quantised seeds choose the facade spec, sent as 12 flat varyings | `spec.ts`, on the CPU once in `init`, into the instance records |
| `shaders/shared.ts`, `fragment.ts`, `panels.ts`, `street.ts`, `tops.ts` | facade, windows, signs, shops, rooms, roofs, crowns, spires, in metres on the face | `tower.glsl` fragment stage: full, `FAR`, `MIRROR` |
| `shaders/lights.ts`, `index.ts` | light sprites; 3 draw calls of every instance in both passes | `lights.glsl`; `index.ts` with three instance sets |

Terms. A *record* is one instance's row of texels in the engine's instance store, read with
`rec(n)`; a *set* is one registered record array, whose *visible list* the engine refills each frame
nearest cell first, with a *near count*. Seeds: `xq = floor(boxSeed * 16384)`, `bq =
floor(buildingSeed * 16384)` (the plan's `hashUnit(planSeed, building, 0x5b)`), face seed `fq = xq *
8 + faceId`; hashes see only these integers. `even(c, p) = c / pow(max(luma(c), 0.05), p)` evens the
palette for bloom (0.75 tubes and signs, 0.5 windows); `tube()` is a filtered line with a hot core
and a floor of 0.3 under sub-pixel dimming, so far outlines survive.

The earlier build (`C:\highsierralabs\Synthwave_City_html\src\buildings\`) shows the idioms only
(flat module scope, one `.glsl` per program with `#ifdef FS`, `prog(src, src)`); its facade is a
different design. Its finding that a box sinking in the far fade leaves a lit roof outline near the
ground applies: look at the R0 to R1 ring. Seed 1984 has 17,001 boxes; round boxes belong to 6% of
midtown and 12% of downtown towers, count unknown until T02 runs; the original's buildings took
1.3 ms alone at 2560x1440 on the RTX, running 40 integer hashes in each of about 340k vertex
invocations per pass, twice [N: city].

## 3. Scope

Owned: `src/buildings/**`, `tests/buildings/**`.

Features answered for: `BLD-01` to `BLD-28` (`docs/original/picture.md` §3.3). This is the largest
block of the picture and the largest budget.

Frame cost: boxes are an instance set drawn from the visible list (design §3.5), so they arrive
front to back and off-screen towers are never submitted. The list's near count splits the draw:
the full facade program near, a `FAR` variant beyond the distance at which windows, shops and
rooms have already faded to their averages, and a `MIRROR` variant in the mirror pass (trim,
bands, averaged windows, signs as their average colour). The original computes the facade's
random choices in the vertex shader for every vertex of every box in both passes (8 three-way
hashes each); here they are computed once per box.

Optional, first to go, in order, each behind its switch: `BLD-25` roof plant (`FEAT_BLD_PLANT`);
`BLD-26` helipads (`FEAT_BLD_HELIPADS`); `BLD-14` shop interiors (`FEAT_BLD_SHOP_ROOMS`); `BLD-15`
shop window neon shapes (`FEAT_BLD_SHAPES`); `BLD-05` rooms behind the glass (`FEAT_BLD_ROOMS`);
`BLD-06` glazing bars (`FEAT_BLD_BARS`); `BLD-08` window reveal (`FEAT_BLD_REVEAL`); `BLD-07` glass
sky reflection (`FEAT_BLD_GLASS`); `BLD-20` ring signs (`FEAT_BLD_RING_SIGNS`); three of the eight
LED sign kinds, wipes `BLD-18d`, checker `BLD-18e`, striped sun `BLD-18g` (`FEAT_BLD_LED_EXTRA`;
their faces fall back to chevrons, rings and glyphs in `spec.ts`). Reordered 2026-12-06: `BLD-20`
moved before the LED kinds because it is `subtle` while the kinds belong to `BLD-18` (`supporting`),
and design §5.1 cuts subtle first; the three kinds are those `picture.md` §4.2 calls least missed.
`BLD-09` street wash and `BLD-24` parapet are subtle but one line each, and not switched.

## 4. Interfaces

Consumes (signatures live in the files): from `src/plan/index.ts` (T02) `boxes` (the original's 12
floats per box, offsets in `src/contracts.ts`), `boxCount`, the plan seed, the `roofLight` sites
(x, y, z, size, colour, seed) and the building-seed hash; from `src/engine.ts` `addLayer` (opaque
band and sprite band, both mirrored), `addSet` (three sets), `drawSet`, `setCount`, `setNear`,
`addUpdate`, `sceneW`, `sceneH`; from `src/gl.ts` `prog` and `state`; from `src/common.glsl` block
`F`, the original's hashes bit for bit, `place`, `fog`, `fogAmount`, `pal`, `luma`, `line`, `pulse`,
`detail` (the original's `sc_line`, `sc_pulse`, `sc_detail`), `sprite`, `minSize`, `rec(n)`, `quad`.

Provides: `init()` in `src/buildings/index.ts` (the stub's signature). Square and round boxes are
two sets with the layout below, its offsets exported `const`s in `src/buildings/spec.ts`; aviation
lights are a third set of 2 texels (x, y, z, size; palette, `floor(seed * 4096)`, 0, 0).

| Texel | x | y | z | w |
|---|---|---|---|---|
| 0 | centre x | base y | centre z | flags |
| 1 | size x | size y | size z | style |
| 2 | `xq` | `bq` | building roof height, spires excluded | variant (`hd.z`) |
| 3 | window cell u, nominal | cell v | glazed share u | glazed share v |
| 4 | lit share | zone u (m, nominal) | zone v (cells) | accent share |
| 5 | band spacing (0 none) | fin spacing, nominal (0 none) | trim half-width | trim gain |
| 6 | palette A | palette B | window colour pair 0..3 | shop band height (0 none) |
| 7+2f | side face f: panel u0 | v0 | width (0 none) | height |
| 8+2f | kind + 16 whole + 32 idxA + 256 idxB | LED size (m) | shop bay width | sign height |

What depends on the face width (cell u, zone u, fin spacing in whole cells, LED pitch) is finished
in the vertex stage with the original's one-line formulas.

**Needs from T00**, additive, before this plan is `ready`: (1) `prog` compiles one source with
`FAR` or `MIRROR` defined; (2) a set's near radius writable each frame from an update, and a near
count that takes every id whose cell's nearest point is inside it; (3) in `F`: the pass camera's
height (negative in the mirror pass), both half-field tangents, target size, ambient, sky top, mid
and horizon, fog cool colour, sun direction, glow, reduced-motion factor, beat pulse and step, time;
(4) `drawSet` with any vertex count per instance (18, 174, 6); (5) a DEV switch drawing a set from
its whole static list; (6) about 256k texels of instance store for this layer within a
`MAX_TEXTURE_SIZE` of 2048; (7) the ten `FEAT_BLD_*` switches; (8) `shot.mjs --param k=v` passed
to the harness. **Needs from T02:** the building-seed hash exported.

## 5. Plan of work

**Files.** `spec.ts`: pure TypeScript importing only `contracts.ts` and `plan/`, so Vitest runs
it: the float-bits hash port (`Float32Array`/`Uint32Array` views and `Math.imul`, as the original's
`src/contracts/glsl.ts:56-74`), the style table, `buildRecords()`. `index.ts`: `init()` (records,
three sets, four programs, two layers), an update that sets the near radius, the draws.
`tower.glsl`, in order: flat varyings (the original's 12 plus position-u and normal-v); `even`,
`bit`, `styleIs`; `#ifdef FS`: `tube`, `wall`, `sky`, `roomHit`, `officeRoom`, `shopRoom`, `glyph`,
`led` (eight kinds), `panel`, `shop`, `roof`, `crown`, `spire`, `facade`, `main`; `#else` the vertex
stage. `lights.glsl`. `tests/buildings/spec.test.ts`.

**The spec is computed on the CPU, once per box, into the record.** The vertex stage fetches 9
texels (7 of the box, 2 of its face) and computes colours from `pal`, since the palette eases with
the mood. Cost [I]: `spec.ts` about 1,500 packed bytes against about 1,200 for the same logic in
GLSL; 240 bytes a box, 4.1 MB uploaded once; under 20 ms of `init` here (logged in M1). Rejected:
the spec per vertex (40 hashes in up to 600k invocations a frame); a start-up GPU pass into a float
texture (a float render target at start, a texture unit, a contract change, and the 8-bit fallback
would corrupt it). The port uses the original's hash bit for bit, so each building keeps its design.

**How the shader halves.** The minifier renames, strips and drops unused functions: write
descriptive names, never golf. Done here because it cannot: the vertex spec leaves GLSL (5.1 kB
stripped); geometry and packing (5.2 kB of TypeScript) become a few lines of `gl_VertexID`;
chevrons, rings and wipes share one tail (`I = step(fract(ph), duty); tone = mod(floor(ph), 2.0)`);
one `tube()` for trim, parapet, crown, cornice, frame and shapes; one `roomHit` for offices and
shops; the style table one string with one decoder, kept only if it beats the branch ladder in
`npm run size`. Expected [I]: spec 1,500, index 400, vertex 500, windows and spine 1,000, structure
900, lights 250, panels 1,300, shops 1,000, subtle 1,500: about 8,350. Measure after every milestone.

**Frame cost, committed.**
- A box is 18 vertices: the x face and the z face towards the camera, and the top only when the
  pass camera is above the roof (else collapsed); a face is visible only from outside, so this is
  exactly what culling keeps. A round tower is the 15 wall segments facing the camera plus the
  28-triangle cap: 174. The original: 20 and 88, indexed; a plain `gl_VertexID` box would be 30.
- Draws: main pass square near (full), square far (`FAR`), round near, round far, lights; mirror
  square, round (`MIRROR`), lights. At most 8 at Medium and High, 5 at Low; empty lists skipped.
- Vertices per pass: `f x (18 Ns + 174 Nr)` against `20 Ns + 88 Nr`, no hashes against 40. In the
  `street` and `high` views at most 40% of the original's invocations at 16:9 (f about 0.35), 25%
  at 672x1497 portrait (f about 0.15), while round boxes are under 6% of all; above that, the
  formula with T02's counts, reported.
- Fragments: front to back for early depth; exact skips: rooms only where `mask * amount > 0`, the
  panel pattern where `cover > 0`, the shop interior inside the glass; no derivative inside them.
- Mirror: the whole visible list, not a distance prefix: a tower h high at distance D reflects
  `y D / (h + y)` ahead of a camera at height y (a 300 m tower 2 km away, 12 m ahead at street
  level). `MIRROR` keeps wall, wash, windows at the zone average (`dx = dy = 0`), trim and glow,
  bands, fins, cornice, spine, crowns, spires, parapet, and panels, shop bays and sign strips at
  their average; it drops rooms, bars, reveal, glass sky, interiors, shapes, glyphs, plant, pads.
- Near radius, each frame: `r = 0.525 * H * (1 + tx*tx + ty*ty) / ty` m (H target pixels, tx, ty
  half-field tangents): beyond it a detail of fade size 1.5 m (`size / multiplier` in its `detail`
  call) is at its average at every pixel, screen corners included. `FAR` drops exactly what is
  under that size, putting in the full program's limit values: shop interior, goods, glazing and
  shapes (`bayW / 9` <= 1.5; to `light * 0.8`), sign glyphs, cut-outs and bulbs (<= 0.45; to 0.3,
  0.62, 0.25), plant lamps (1.2; to 0.012), helipad bars (1). So `FAR` is pixel-identical. Windows
  and rooms (fade size up to 5.2 m), panels and plant units stay. At 1440 px 16:9, `r` > R1 and
  `FAR` draws nothing; at 1198 px portrait, `r` is about 1,500 m: the 1.5 to 2.4 km ring at Medium.
  T14 times it. (Scope's "windows and rooms faded" does not hold before R1: reported.)
- CPU per frame: the near radius. No allocation, no per-box work.

**M1. The mechanism, on bare towers** (riskiest). `spec.ts` with the whole spec of `vertex.ts:56-
183`; three variants compiled (`FAR`, `MIRROR` equal to full for now); vertex stage (fetch, faces,
cylinder with the original's u and seam, `place`, varyings); fragment: clamped face coordinate,
`wall()`, `BLD-01`, `BLD-10` trim and glow, fog, final clamp; near and far draws; the radius update;
DEV `bfull=1` drawing whole lists, all five faces, the whole cylinder, full program everywhere.
Proof: unit tests (seen failing once); `high`, `top`, `mega` beside the original; `bfull=1` against
default 0 differing pixels in 12 views; counts against §5; `init` time; bytes.

**M2. Signature facade.** `BLD-02` grid in whole cells, `BLD-03` zones, rows, drift, per-axis
averaging, `BLD-04` colour pairs, deeper-hue dimming, curtain gradient (`fragment.ts:42-90`),
`BLD-21` spine, dashes and tier bands (`:144-154`), `BLD-28` throughout. Proof: `street`, `canyon`,
`high`, `away`, `mega` beside the original; shimmer sequences calm; bytes.

**M3. Supporting structure.** `BLD-11`, `BLD-12`, `BLD-22` (beat on half), `BLD-23`, roof deck,
`BLD-27` (`lights.glsl`, additive, both passes, at least 2.2 px). Proof: `roof`, `top`, `mega`,
`sun` beside the original; a light blinking in a sequence; bytes.

**M4. Supporting signs.** `BLD-18` with all eight kinds (`panels.ts:27-146`), `BLD-19`, `BLD-13`
band, bays, piers, plinth and light colours, `BLD-16` four kinds and blink, `BLD-17` cornice and
wash. Proof: `canyon`, `street`, `side` beside the original; equaliser on the beat in a sequence,
calmer with reduced motion; bytes.

**M5. Subtle, last to go first**, each behind its switch, bytes with it on and off in Progress:
`BLD-09`, `BLD-24`, `BLD-20`, `BLD-07`, `BLD-08`, `BLD-06`, `BLD-05`, `BLD-15`, `BLD-14`,
`BLD-26`, `BLD-25`. When the budget runs out the rest stay off and are recorded as cut. Proof:
`street`, `side`, a 10 m close view and `top` beside the original.

**M6. Variants.** `FAR` and `MIRROR` as committed; the exact skips. Proof: §6. **M7.** Acceptance.

## 6. Validation and acceptance

- `npm run check:task -- T06` exits 0. `npx vitest run tests/buildings`: hash port against fixed
  vectors of the original's algorithm; one record per box, split by the round flag; whole cells on
  every face; panels inside their face, above the shops, at least 6 LEDs a side; same seed, same
  records. Each seen failing once.
- `npm run size -- buildings` at most 8,500 at the end; after every milestone, in Progress.
- `npm run verify` passes (packed against sources, culled against whole).
- Culling, faces, `FAR`: `node scripts/shot.mjs --layers sky,buildings --view <v> --t 12 --size
  672x1497` with and without `--param bfull=1`, for `street`, `side`, `canyon`, `low`, `roof`,
  `sun`, `high`, `away`, `mega`, `top`, `plaza` and the tile edge: 0 differing pixels each (scratch
  comparison in `.tmp/T06/`); `high` and `street` again at 1920x1080 and at `--q 0`.
- Frame cost from shot output, `street`, `high`, `top`, at 1920x1080 and 672x1497: draws (at most
  8), instances and vertices per draw against `2 x (20 Ns + 88 Nr)`. No timings (T14's).
- Pictures, described in Progress, each beside the original (`npm run compare -- --view <v>
  --layers sky,buildings`): near `street`, `side`, `canyon`, `low`, a 10 m close view; far `high`,
  `away`, `sun`; above `top`, `roof`; `mega`. Moods 1 and 2 at `high`, `canyon`; `--q 0` and
  `--q 2` at `canyon`. Shimmer, `--frames 8`: `high` moving `0,0,-12` a frame, `canyon` `0,0,-3`,
  `street` turning; signs at `canyon` with `--dt 0.143` (a quarter beat), and with reduced motion.
  Mirror: `street`, `low` with the ground, or the mirror target through T00's DEV blit.
- NaN: `--q 2` (MSAA) with post at `canyon`, `side`, `street`, `high`: no black or white block,
  black and clipped shares within 0.5 points of `--q 1`; `high`, `canyon` with `--mode software`.
  The code clamps the face coordinate after `fwidth`, takes `max(luma, 0.05)` before `pow`, feeds
  `exp` only non-negative values, guards every division by `fw`, cell, pitch or radius with
  `max(x, 1e-4)`, clamps the room ray (`street.ts:10`) and `col` to 12 before fog, passes every
  per-instance value `flat` and hashes only integers. No unexplained console error or warning.

| Id | Feature | Class | M | Switch | End state |
|---|---|---|---|---|---|
| BLD-01 | Massing, round towers, far-fade sink | signature | M1 | | |
| BLD-02 | Window grid per style | signature | M2 | | |
| BLD-03 | Lit pattern: zones, rows, drift | signature | M2 | | |
| BLD-04 | Window colour pairs | signature | M2 | | |
| BLD-05 | Rooms behind the glass | subtle | M5 | `FEAT_BLD_ROOMS` | |
| BLD-06 | Glazing bars | subtle | M5 | `FEAT_BLD_BARS` | |
| BLD-07 | Glass and sky reflection | subtle | M5 | `FEAT_BLD_GLASS` | |
| BLD-08 | Window reveal | subtle | M5 | `FEAT_BLD_REVEAL` | |
| BLD-09 | Street wash | subtle | M5 | | |
| BLD-10 | Edge trim | signature | M1 | | |
| BLD-11 | Light bands | supporting | M3 | | |
| BLD-12 | Fins | supporting | M3 | | |
| BLD-13 | Shop fronts | supporting | M4 | | |
| BLD-14 | Shop interiors | subtle | M5 | `FEAT_BLD_SHOP_ROOMS` | |
| BLD-15 | Shop window neon shapes | subtle | M5 | `FEAT_BLD_SHAPES` | |
| BLD-16 | Shop sign strips | supporting | M4 | | |
| BLD-17 | Shop cornice | supporting | M4 | | |
| BLD-18 | Framed sign panels; kinds a chevrons, b equaliser, c rings, f rain, h glyphs | supporting | M4 | | |
| BLD-18d, e, g | Wipes, checker, striped sun | kind | M4 | `FEAT_BLD_LED_EXTRA` | |
| BLD-19 | Effect towers | supporting | M4 | | |
| BLD-20 | Ring signs | subtle | M5 | `FEAT_BLD_RING_SIGNS` | |
| BLD-21 | Megatower spine | signature | M2 | | |
| BLD-22 | Crowns | supporting | M3 | | |
| BLD-23 | Spires | supporting | M3 | | |
| BLD-24 | Roof parapet | subtle | M5 | | |
| BLD-25 | Roof plant | subtle | M5 | `FEAT_BLD_PLANT` | |
| BLD-26 | Helipads | subtle | M5 | `FEAT_BLD_HELIPADS` | |
| BLD-27 | Aviation lights | supporting | M3 | | |
| BLD-28 | Level of detail | mechanism | all | | |

Human checks (the operator): H-T06-1, no facade seen twice in one frame; H-T06-2, at the phone
checkpoint the skyline at 2 km reads like the original's; H-T06-3, no shimmer in live motion on the
phone; H-T06-4, with sound, equalisers and crowns pulse on the beat.

## 7. Idempotence and recovery

`spec.ts` is a pure function of the plan; nothing is written at run time and every command above is
safe to re-run. Scratch goes in `.tmp/T06/`, pictures in `shots/T06/`, both disposable. Before each
milestone copy `src/buildings/` and `tests/buildings/` to `.tmp/T06/before-M#/`; to back a milestone
out, copy them back (no git command that writes). A broken optional feature is switched off while
it is fixed. A build failing in a file this task does not own: wait a minute, retry, do not fix it.
Stop every browser the scripts start and check none is left before reporting.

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
