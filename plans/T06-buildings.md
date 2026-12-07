---
id: T06-buildings
title: Neon towers
status: done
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
two sets with the layout below (`TPR_SQUARE` 18 texels, `TPR_ROUND` 9, in `src/buildings/spec.ts`,
whose header is the reference); aviation lights are a third set of 2 texels (x, y, z, size; palette,
`floor(seed * 4096)`, 0, 0). As built (2026-12-06, D1): every face-dependent value is finished on
the CPU, so the vertex stage only fetches and selects.

| Texel | x | y | z | w |
|---|---|---|---|---|
| 0 | centre x | base y | centre z | flags + 16 x window colour pair (0..3) |
| 1 | size x | size y | size z | style |
| 2 | `xq` | `bq` | building roof height, spires excluded | variant (`hd.z`) |
| 3 | window cell height (whole cells) | glazed share u | glazed share v | shop band height (0 none) |
| 4 | lit share | zone height (cells) | accent share | band spacing (0 none) |
| 5 | trim half-width | trim gain | palette A | palette B |
| 6+3f | side face f: window cell width (whole cells) | zone width (cells) | fin spacing (0 none) | shop bay width |
| 7+3f | panel u0 | v0 | width (0 none) | height |
| 8+3f | kind + 16 whole + 32 idxA + 256 idxB | LED pitch u | LED pitch v | shop sign height |

A round box has one face (its unrolled wall, face 0, width `pi * size x`).

**Needs from T00**, additive, before this plan is `ready`: (1) `prog` compiles one source with
`FAR` or `MIRROR` defined; (2) a set's near radius writable each frame from an update, and a near
count that takes every id whose cell's nearest point is inside it; (3) in `F`: the pass camera's
height (negative in the mirror pass), both half-field tangents, target size, ambient, sky top, mid
and horizon, fog cool colour, sun direction, glow, reduced-motion factor, beat pulse and step, time;
(4) `drawSet` with any vertex count per instance (18, 174, 6); (5) a DEV switch drawing a set from
its whole static list; (6) about 256k texels of instance store for this layer within a
`MAX_TEXTURE_SIZE` of 2048; (7) the ten `FEAT_BLD_*` switches; (8) `shot.mjs --param k=v` passed
to the harness. **Needs from T02:** the building-seed hash exported.

**As built** (checked 2026-12-06 against the files; the files win, Decision log D2): (1) yes,
`prog(src, defs)`; (2) yes: `addSet(records, texelsPerRecord, cellOf, nearRadius, reach, top,
divisor, capacity)` and `setNearRadius(s, r)`, near ids first; (3) all in `F`, under this build's
names: pulse `uTime.w` (the original's `uBeat.x`), beat step `uBeat.y` (its `uBeat.z`), time
`uTime.x`, glow `uLevel.z`, motion `uLook.z`, sun `uSun`, tangents `uRight.w`, `uUp.w`; (4) yes;
(5) `shot.mjs --whole 1` (the engine's `whole`), not a layer parameter; (6) a set's texture is
`64 x tpr` texels wide, so 18 texels make 1,152 x 263 for the square boxes; (7) yes, in
`src/features.ts`; (8) yes. The building-seed hash is not exported by T02; `spec.ts` computes it
with `hashUnit(seed, building, 0x5b)` from `src/rand.ts`, so no change was needed.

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
| BLD-01 | Massing, round towers, far-fade sink | signature | M1 | | kept: the original's boxes and 28-sided round towers, drawn as the faces that can face the camera (18 vertices a box, 16 of 28 wall segments plus the cap); sink in the far fade by `place` |
| BLD-02 | Window grid per style | signature | M2 | | kept (the original's code; cells rounded to whole cells on the CPU) |
| BLD-03 | Lit pattern: zones, rows, drift | signature | M2 | | kept |
| BLD-04 | Window colour pairs | signature | M2 | | kept (pair chosen on the CPU, colours from `pal` in the vertex stage so they ease with the mood) |
| BLD-05 | Rooms behind the glass | subtle | M5 | `FEAT_BLD_ROOMS` | kept, behind its switch |
| BLD-06 | Glazing bars | subtle | M5 | `FEAT_BLD_BARS` | kept, behind its switch |
| BLD-07 | Glass and sky reflection | subtle | M5 | `FEAT_BLD_GLASS` | kept, behind its switch |
| BLD-08 | Window reveal | subtle | M5 | `FEAT_BLD_REVEAL` | kept, behind its switch |
| BLD-09 | Street wash | subtle | M5 | | kept |
| BLD-10 | Edge trim | signature | M1 | | kept |
| BLD-11 | Light bands | supporting | M3 | | kept |
| BLD-12 | Fins | supporting | M3 | | kept |
| BLD-13 | Shop fronts | supporting | M4 | | kept |
| BLD-14 | Shop interiors | subtle | M5 | `FEAT_BLD_SHOP_ROOMS` | kept, behind its switch |
| BLD-15 | Shop window neon shapes | subtle | M5 | `FEAT_BLD_SHAPES` | kept, behind its switch |
| BLD-16 | Shop sign strips | supporting | M4 | | kept |
| BLD-17 | Shop cornice | supporting | M4 | | kept |
| BLD-18 | Framed sign panels; kinds a chevrons, b equaliser, c rings, f rain, h glyphs | supporting | M4 | | kept, all eight kinds |
| BLD-18d, e, g | Wipes, checker, striped sun | kind | M4 | `FEAT_BLD_LED_EXTRA` | kept, behind the switch (off: wipes become chevrons, checker rings, the sun glyphs, in `spec.ts`) |
| BLD-19 | Effect towers | supporting | M4 | | kept |
| BLD-20 | Ring signs | subtle | M5 | `FEAT_BLD_RING_SIGNS` | kept, behind its switch (the original's joint where the unrolled wall meets, as there) |
| BLD-21 | Megatower spine | signature | M2 | | kept |
| BLD-22 | Crowns | supporting | M3 | | kept (half pulse on the beat, `uTime.w`) |
| BLD-23 | Spires | supporting | M3 | | kept |
| BLD-24 | Roof parapet | subtle | M5 | | kept |
| BLD-25 | Roof plant | subtle | M5 | `FEAT_BLD_PLANT` | kept, behind its switch |
| BLD-26 | Helipads | subtle | M5 | `FEAT_BLD_HELIPADS` | kept, behind its switch |
| BLD-27 | Aviation lights | supporting | M3 | | kept (additive, both passes, at least 2.2 px) |
| BLD-28 | Level of detail | mechanism | all | | kept: every filter of the original, plus FAR and MIRROR programs that put in the limit values (FAR proven pixel-identical) |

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

- [x] 2026-12-06 First step: sections 2 and 4 checked against the files as built and amended (D2).
- [x] 2026-12-06 M1 to M5 in one pass (D3): `src/buildings/spec.ts` (the whole spec of
  `vertex.ts:56-183` per box and face, the hash port, the light records), `tower.glsl` (vertex
  stage from `gl_VertexID`; the whole fragment stage of `fragment.ts`, `panels.ts`, `street.ts`,
  `tops.ts`, every subtle feature behind its switch), `lights.glsl`, `index.ts` (three sets, four
  programs, two layers, the near radius from an update and a resize callback). First picture
  (`high`) beside the original: the same towers, the same facades.
- [x] 2026-12-06 Unit tests `tests/buildings/spec.test.ts` (4): hash33 against an independent BigInt
  reference; one record per box split by the round flag (16,797 + 204 = 17,001); whole cells on
  every face, panels inside their face and above the shops with at least 6 LEDs a side; same seed
  same records. Seen failing once: with `cellU = W / (W / cu)` and the `-0` guard removed,
  `Tests 2 failed | 2 passed`; restored, `4 passed`.
- [x] 2026-12-06 M6 variants: `FAR` and `MIRROR` (= `FAR` plus window zone averages, no glass sky,
  reveal, rooms, plant or pads). Proof (§6, `.tmp/T06/proof.mjs`): every view shot normally and with
  `--whole 1 --param bfull=1` (whole lists, every face and wall segment, the full program for every
  box), `buildings,post`, t 12: **0 differing pixels** in all 18 pairs: `street side canyon low roof
  sun high away mega top plaza edge` at 672x1497 q2; `high street` at 1920x1080 q2 and q0; `canyon
  high` at 672x1497 q1. The normal path had its FAR draws non-empty in 15 of them (5 main draws).
- [x] 2026-12-06 Pictures beside the original (`npm run compare`, `buildings,post` unless said):
  `high`, `street`, `canyon`, `mega`, `roof`, `side` 99.9 each; `high` at t 23.4 99.9 (mean
  absolute difference 0.97/255 at offset 0); `high` mood 1, `canyon` mood 2, `canyon` q0, `street`
  and `high` phone 99.8 to 99.9; `street` with the ground 98.5 (the difference is in the ground's
  puddles, T05 in progress; the reflected towers line up). `top` 87.6: the whole picture is shifted
  12 px vertically against the original's at the centre and differently at the corner (S3), the
  roofs themselves match.
- [x] 2026-12-06 Shimmer: 8-frame sequences, `high` moving 12 m a frame at 1600x900 and at 672x1497
  q1, `canyon` moving 3 m a frame; contact sheets (`.tmp/T06/sheet.mjs`, `shots/T06/sheet-*.png`)
  looked at: far window grids stay at their averages, no sparkle; near rooms move with parallax.
- [x] 2026-12-06 NaN: `canyon side street high` at q1 and q2 with post: black and clipped shares
  equal within 0.1 point except `high` (27.0 against 26.1 black, the larger far fade of q2 covering
  more of the black background), clipped 0.00 everywhere, no block; software rasteriser `high`
  (black 26.3, GPU 26.1) and `canyon` (85.3 mean, GPU 85.2).
- [x] 2026-12-06 Bytes, `npm run size -- buildings` (still stubs then: app, gov), each switch off
  alone: all on 7,750; `PLANT` off 7,558 (-192); `HELIPADS` 7,598 (-152); `SHOP_ROOMS` 7,398
  (-352); `SHAPES` 7,662 (-88); `ROOMS` 7,638 (-112); `BARS` 7,718 (-32); `REVEAL` 7,734 (-16);
  `GLASS` 7,638 (-112); `RING_SIGNS` 7,710 (-40); `LED_EXTRA` 7,516 (-234); all ten off 6,040
  (-1,710). Every switch off at once renders without a shader error (`street`, looked at: flat
  windows near, plain shop glass, the sun panel becomes glyphs). After that run the near panes with
  `ROOMS` off were set to the rooms' average 0.85 instead of 1 (no change with it on). Final
  measure: **7,710 of 8,500**.
- [x] 2026-12-06 Reduced motion (temporary DEV line setting `S[S_MOTION]`, removed): `canyon`,
  6 frames a quarter beat apart, post off: mean change between frames 4.58 per pixel (1.32% of
  pixels by more than 24) normally, 2.27 (0.65%) with reduced motion.
- [x] 2026-12-06 `node scripts/verify.mjs --layers buildings,post`: VERIFY OK, every view `same`
  packed against unminified and culled against whole, 0 differing pixels.
- [x] 2026-12-06 Frame cost, from shot output (§12). `npm run check:task -- T06`: PASS
  (typecheck 0 errors in T06, tests ok, imports 0 violations, plan 0 problems).
- [x] 2026-12-07 review round 1, finding 10 (`.tmp/review/r1-findings.md`), confirmed and fixed:
  the light set's `top` was 12 m above the cell's capped height (255 x 4 = 1,020 m), but a
  megatower's beacon sits 0.8 m over its spire tip, up to 1,067 m. `node .tmp/R1/spires.mjs`
  over ten seeds: 5 of 10 have a beacon above capped + 12 (seed 7 by 10.2 m, 42 by 35.4, 873145
  by 20.2, 2147483648 by 13.7, 2026 by 29.7); no box top is above capped + 60. Reachable: free
  flight climbs to 1,500 m. Pose 1836,1035,5876,0,0.55 at seed 7 (FOV 62): before, 0 of 694 lights
  listed and no beacon; after, 1 listed and the red beacon on the spire as in the original
  (`shots/R1/beacon-stack.png`: original, before, after). The light set's `top` is now 72 (the
  towers' 60 plus the sprite's 12) in `src/buildings/index.ts`. Bytes (`npm run size --
  buildings`, back to back): -6 marginal, +8 file.

- [x] 2026-12-07 (review round 8, finding 6; executor for the orchestrator) `facade()` in
  `src/buildings/tower.glsl` calls `shop()` only where `uv.y < vShop.x + fw.y`: above that the
  shop's cover is exactly 0 (`clamp((shopH - uv.y) / fw.y + 0.5, 0, 1)` is at most -0.5 before the
  clamp), so the room, goods and sign code ran on every tower pixel above the shop band for
  nothing. A whole pixel of margin, not the reviewer's half, so the antialiased top edge is never
  cut by rounding. No derivative is taken after the branch (the only `fwidth` is in `main()`,
  before any branch). Kept under the orchestrator's condition: +8 bytes (65,404 to 65,412,
  `npm run build` back to back; at most 24 allowed); the 16 `verify` views and six street-level
  views (street, side, plaza, canyon, low, roof) on the software rasteriser identical before and
  after (views 1, 6 and 10 take one of two pictures there whatever the source; an identical pair
  was found for each). GPU time not measured.
- 2026-12-07 (review round 8, finding 7, not changed) The checker and ring signs fade their
  brightness to the average at distance and keep the per-cell colour (`tone`). So does the
  original: `C:\highsierralabs\Synthwave_City\src\layers\buildings\shaders\panels.ts` lines 72 to
  78 (rings) and 89 to 97 (checker) set `tone` per cell, and lines 133 to 136 mix only `I` to `avg`
  and build `pc` from the unfiltered `tone`. It is the original's look; kept as it is.

## 9. Surprises and discoveries

- S1. The port came out pixel-close to the original at once: the compare tool's mean absolute
  difference over a 400 x 300 crop of `mega` is 0.92/255 and of `high` 0.97/255, at zero offset.
  So every feature is kept and the budget still has room (§12).
- S2. `buildRecords` takes 43 to 126 ms in Node on this machine (five runs, first one cold, while
  seven siblings were running): more than the 20 ms the plan guessed. Returning the three hashes in a
  shared `Float64Array` instead of a new array took the cold run from 126 to 82 ms (the module's
  bytes went from 7,870 to 7,766 across that change, but siblings' stubs were replaced between the
  two runs, so the change's own share is not known). Not a timing anyone should quote (shared CPU);
  T14 measures start-up.
- S3. The `top` view (pitch -pi/2 + 0.001) is offset against the original's by about 12 px at the
  centre and 3 x 14 px at a corner, in buildings and in the whole app (89.4); every other view lines
  up at zero offset. Looks like the camera basis near the vertical (the engine's or the reference
  tool's), not this layer: reported, not investigated.
- S4. `sb_tube`, `line`, `detail`, `wall` and `sky` are also names of locals in the original's
  shaders; here they are functions of `common.glsl` or of this file, so the locals were renamed
  (`ledDetail`, `textRow`, `plantUnit`, `trim`, `signCol`, `front`); `unit` is a function in
  `common.glsl` too.

## 10. Decision log

- D1 2026-12-06. Record layout: everything that depends on the face (window cell width, zone width,
  fin spacing, bay width, the panel, the LED pitch, the sign height) is finished on the CPU into
  three texels per face, so the vertex stage only fetches and selects (18 texels a square box, 9 a
  round one; 4.8 MB uploaded once). The plan's 2-texel faces needed the original's per-face formulas
  in GLSL; this is smaller in GLSL and the same in JavaScript.
- D2 2026-12-06. The files win over sections 2 and 4 (amended there): `addSet`'s argument order,
  `setNearRadius`, `F`'s names, `--whole 1`; the building-seed hash is computed in `spec.ts` from
  `src/rand.ts` rather than asked of T02.
- D3 2026-12-06. M1 to M5 were done together, not one after another: the port is the original's
  fragment code with renamed uniforms, and doing it whole was less work than staging it; the size
  after it (7,870 at the first measurement) left room for every feature, so nothing was cut.
- D4 2026-12-06. A round tower draws 16 wall segments, not 15: with the first segment chosen by
  rounding, 15 cover only +-83.6 degrees of normals in the worst case, 16 cover the +-90 degrees a
  visible segment can have. 180 vertices (84 cap + 96 wall).
- D5 2026-12-06. The top face is not collapsed when the camera is below the roof: it is back-facing
  then and culled after the same 6 vertex invocations, so collapsing it would change nothing.
- D6 2026-12-06. The DEV proof needs no extra shader code: `bfull=1` draws 30 vertices a box and 252
  a round tower; slots 3 and 4 of a box are the faces away from the camera and the wall segments run
  on round, so the same shader draws every face. With culling on, 0 differing pixels proves the face
  choice keeps every face that can be seen.
- D7 2026-12-06. The near radius uses a fade size of 1.6 m, not 1.5: a kiosk's bay can be its whole
  face, up to 14 m, and the shop interior's fade size is the bay over 9. `r = 0.56 h (1 + tx^2 +
  ty^2) / ty`: about 2,100 m at 1600 x 900, 2,000 m at 672 x 1497.
- D8 2026-12-06. Lights: `lights.glsl` repeats `even()` inline (one expression) rather than sharing
  the tower source: a program per source is the helper's model, and a shared source would need a
  define name the minifier does not rename.

## 11. Contract change requests

None. Asked of T00 for later, not needed by this task: a harness parameter for reduced motion
(`S[S_MOTION]`); the check here used a temporary DEV line in `index.ts`, removed afterwards (§8).

## 12. Outcomes and retrospective

**Result against Purpose.** Every feature `BLD-01` to `BLD-28` is kept (the fidelity table); the
pictures beside the original agree to within the compare tool's noise in every view tried except
`top`, whose offset is a camera matter (S3). Nothing was cut; the ten switches are there for T16.

**Bytes.** 7,710 marginal packed bytes against 8,500 with everything on; 6,040 with all ten
switches off. The cut order of §3 saves, in that order: 192, 152, 352, 88, 112, 32, 16, 112, 40,
234 (each alone; together 1,710).

**Frame cost** (per pass; the mirror pass draws the same list with `MIRROR`; the original submits
every box, 186,920 triangles a pass from 16,797 x 10 + 204 x 84 + 907 x 2, about 357,500 vertex
invocations, twice):

| View | Size, tier | Draws main + mirror | Vertices | Triangles | Square in list (near) | Round (near) | Lights |
|---|---|---|---|---|---|---|---|
| street | 672x1497, Medium | 5 + 3 | 19,878 | 6,626 (3.5%) | 879 (649) | 20 (19) | 76 |
| high | 672x1497, Medium | 5 + 3 | 26,928 | 8,976 (4.8%) | 960 (693) | 47 (39) | 198 |
| top | 672x1497, Medium | 3 + 3 | 48,900 | 16,300 (8.7%) | 1,918 (1,918) | 69 | 326 |
| street | 1920x1080, High | 5 + 3 | 77,754 | 25,918 (13.9%) | 3,672 (2,532) | 56 (41) | 263 |
| high | 1920x1080, High | 4 + 3 | 87,378 | 29,126 (15.6%) | 3,970 (2,697) | 76 (76) | 373 |
| top | 1920x1080, High | 5 + 3 | 148,686 | 49,562 (26.5%) | 7,237 (6,316) | 88 (87) | 430 |

No hashes in the vertex stage (the original: 40 a vertex). The spec is built once in `init`. Towers
arrive nearest first. CPU per frame: the near radius (one `tan`, two calls).

**Not verified.** Timings of any kind (T14's; S2's init figure is from a shared CPU). A phone's
`mediump` (the code is `highp` throughout). Firefox and WebKit (only Chromium on the GPU and
SwiftShader ran). The mirror target alone (seen only through T05's ground, still in progress).
Equalisers moving on the real audio beat (only the loop clock's beat). The human checks H-T06-1 to
H-T06-4. The overdraw reduction from front-to-back order is not counted (no tool counts fragments).
