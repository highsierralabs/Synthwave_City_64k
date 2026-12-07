---
id: T10-holograms
title: Holographic billboards
status: ready
depends_on: [T00, T02, T03]
owns: [src/holo/**, tests/holo/**, plans/T10-holograms.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/plan/index.ts, docs/original/moving.md]
budget: 5400
updated: 2026-12-07
---

# T10: holographic billboards

## 1. Purpose

Hanging in the air: translucent advert panels with scanlines, flicker and a projector lamp
beneath, showing loud invented adverts and the five radio stations' billboards; large wire
holograms turning over the plazas; ticker rings scrolling round the megatowers.

## 2. Context and orientation

Read `AGENTS.md` whole (its "Canvas 2D" rules bind the atlas), `architecture.md` §3 to §5 and
decision D-10, `plans/README.md` (the working loop) and `plans/T00-foundation.md` §4. Then
`docs/original/moving.md`: the shared facts at its top, §4 (this layer, `HOLO-01` to `HOLO-16`),
§5 (the atlas routine by routine, and §5.3 on what a rule can replace), §6 item 2, §8. The
original's code is the authority for how a panel, a wire solid and a ticker look:
`C:\highsierralabs\Synthwave_City\src\layers\holograms\` (read-only): `shaders.ts` (panel, wire and
ticker programs), `pack.ts` (partner inks, fit, ad assignment, density), `wire.ts` (the six solids
and the stage), `layout.ts`, `atlas.ts` (51 kB: read §5 of the inventory first, then only the
routines you are replacing). Its plan `plans/T09-holograms.md` §9 and §10 record why things are as
they are. The original's atlas, dumped with its ink preview colours, is on disk at
`C:\highsierralabs\Synthwave_City\shots\T09\`: `atlas_top.png` and `atlas_bottom.png`
(2026-11-14, before the station revision) and `atlas_stations.png` with its per-station crops
(2026-11-15 09:53, one minute before `atlas.ts` last changed; treat it as current). Copy what you
need into `shots/T10/ref/`; never write there. The earlier single-file build's
`C:\highsierralabs\Synthwave_City_html\src\lights\holo.glsl` composes signs from a 33-glyph atlas in
the shader, in the flat raw-WebGL2 style.

Terms used here:

- **Ink**: the atlas holds three inks, not colours. Red is the panel's first palette colour (ink
  A), green its partner (ink B), blue white-hot. The shader makes light as
  `inkA*t.r + inkB*t.g + (0.86, 0.95, 1.0)*1.3*t.b`. One ad therefore shows in many colourways and
  follows the moods. Dim inks (half and three-quarter levels) keep large fills under the bloom
  threshold.
- **Cell**: one ad's rectangle in the atlas: 16 wide (2:1), 8 tall (1:2), 4 ticker strips (16:1),
  each with a black border so mip levels do not bleed. The original's layout, kept.
- **Grammar**: the generated ad (design D-10): a motif, a wordmark, sublines, a badge, a rule or
  gradient bar, placed by one of a few layouts, in an ink pattern.
- **Near and far**: the engine's visible list gives a near count; panels within 300 m get the full
  program, the rest a `#define FAR` program of the same source.

The original seeds the layer with `hashInts(planSeed, hashText('holograms'))`; `hashText('holograms')`
is `1524316786`. The atlas here is new art, so that seed matters only for strips; panel colourways
and ad assignment come from site indices and site seeds, which R2 makes equal to the original's, so
keep the original's formulas and the same panel shows the same ad slot in the same inks.

## 3. Scope

Owned: `src/holo/**`.

Features answered for: `HOLO-01` to `HOLO-16` (`docs/original/moving.md` §4 and §5). `HOLO-16`
(the station billboards) was asked for by the operator in the original and is kept.

The original's advert art is 51 kB of hand-written Canvas routines. Here it is generated (design
D-10): one grammar (a motif, a wordmark, sublines, a badge) drawn in the original's three inks,
with a short list of motifs, so that the atlas shows the same kinds of advert, in the same
colourways, following the moods. Which bespoke motifs survive is decided by bytes, in the order
the inventory ranks them.

Frame cost: panels are an instance set drawn from the visible list; the original's two texture
reads a pixel and its projector fans are the fill cost to watch near the camera.

Optional, first to go, in order: `HOLO-07` rolling bar; `HOLO-05` colour fringing; `HOLO-04`
glitch bands; `HOLO-10` bob, sway and lean; `HOLO-13` the wire stage; `HOLO-06` the wipe between
two adverts; bespoke motifs one by one, in the order bolt, eye, noodle bowl, cassette, soda can,
ringed planet, sports car, palm (the reverse of the recognisability ranking in `moving.md` §5.3,
so the most recognisable go last). Switches: `FEAT_HOLO_ROLL`, `FEAT_HOLO_FRINGE`,
`FEAT_HOLO_GLITCH`, `FEAT_HOLO_BOB`, `FEAT_HOLO_STAGE`, `FEAT_HOLO_WIPE`, and `FEAT_MOTIF_BOLT`,
`_EYE`, `_BOWL`, `_CASSETTE`, `_CAN`, `_PLANET`, `_CAR`, `_PALM`. An ad whose bespoke motif is cut
falls back to a rule motif named in its spec.

Read-only: everything outside `src/holo/**`. Non-goals: signs on facades (T06), beams (T09), the
radio itself (T11); the station names and frequencies are read from the contracts, never typed
here.

## 4. Interfaces

**Consumed from the plan** (`src/plan/index.ts`, T02): the site arrays with kind, x, y, z, w, h, d,
yaw, colour and seed, in the original's site order (`behaviour.md` §1.6): `holoPanel` (centre,
width, height, yaw), `holoObject` (centre, `w` = radius), `ticker` (ring centre, half-extents `w`
and `d`, band height `h`); and the original's `hashInts` and `hashUnit` as T02 ports them.

**Consumed from the engine and helpers** (T00): `addSet`, `drawSet`, `setCount`, `setNear`,
`addLayer` (mirrored: yes, panels only), the additive two-sided `state` mode, the atlas on texture
unit 3, `F` (time, loop phase, beat pulse, glow, reduced motion, tier density, camera, target size,
projection scale), and from `common.glsl`: `place`, the far fade factor, `fogAmount`, `pal`,
`hash21`, `noise`, `quad()`, `minPx`, the sprite, and the filtered `line`, `pulse` and `detail`.

**Registered:** three instance sets and one static mesh.

- `panels`: one record per `holoPanel` site, at most 4 texels: (x, y, z, seed), (width, height,
  yaw, keep key), (ink A, ink B, wipe laps, wipe style), (ad A, ad B). The keep key is the
  original's `hashUnit(siteIndex, 0x51a7)`, or 0 for panels 80 m and wider; the vertex shader
  collapses a panel whose key is not under the tier's density, so tiers change live with no upload
  and lower tiers keep a subset of higher ones, as in the original. Atlas rectangles and the fit
  (the original's `contentFit`: stretch at most 12%, 93% fill) are computed in the shader from the
  ad index; they are not stored. Partner inks: the original's table (`pack.ts:8-17`) as one string
  of 24 digits. Ads are assigned round-robin per shape in site order, the second ad and the wipe
  from `hashInts(i, floor(seed * 65536))` exactly as `pack.ts:84-106`.
- `tickers`: one per `ticker` site, at most 4 texels (centre and seed; half-extents, band height,
  keep key; inks, repeats, laps; strip index). Kept where the key is under `max(density, 0.6)`:
  the original's code, which also thins tickers at Medium although its comment says otherwise
  (`moving.md` §4.1); the code is what the reference pictures show.
- `wires`: one per `holoObject` site, 2 texels (centre and radius; shape = site order mod 6, ink A,
  ink B, phase), kept under `max(density, 0.5)`.
- The **wire mesh**: one static vertex buffer built at start-up from a compact description (M4),
  because the six solids are not cheaply derivable from `gl_VertexID`. This is the one buffer the
  layer makes itself.

**Draws.** Main pass: panels near (18 vertices each: image, lamp, projector fan), panels far (12:
image and lamp, `FAR` program), tickers (24: four sides), wires (the whole mesh per visible
object; the vertex shader collapses vertices of other shapes first). Four draw calls against the
original's three. Mirror pass: panels only, `FAR` program, the engine's near prefix; tickers and
wire solids are not mirrored (the original mirrored all three; recorded as simplified).

**Texture reads a pixel:** near panel image 2 (the fringe's second sample; 1 with
`FEAT_HOLO_FRINGE` off), far panel 1, ticker 1, lamp, fan and wires 0. Everything a panel does per
tick rather than per pixel (flicker, the glitch decision and its band, the wipe share) is computed
in the vertex shader and passed `flat`.

**The atlas:** `src/holo/atlas.ts` draws into a Canvas 2D (`willReadFrequently: true`, so the draw
is synchronous and measurable, `moving.md` §8) and imports no GL, so the generator can be sized
alone. The original's layout at one scale factor: 2048 x 2048 on desktop (the original's size:
16 MB plus mips, about 22 MB on the GPU) and **1024 x 1024 on a touch-first device (4 MB, 5.6 MB
with mips, a quarter)**, chosen once at start-up, because the atlas is drawn once and tiers change
live. At 1024 a wide cell is 256 x 128 texels, and a 34 m avenue panel 300 m away on the phone
covers about 125 target pixels, so text is still minified where legibility was judged in the
original (300 m); close up it is softer, which the scanlines hide. Mipmapped trilinear, repeat in
u (strips wrap), clamp in v. The original decoded the canvas as sRGB; either upload as
`SRGB8_ALPHA8` or write dim inks at the original's decoded levels, and check mipmaps generate for
the format chosen [M].

**Needs from T00** (file change requests in §11 when you start, for any not already provided):

1. `addSet` with a reach: panels are up to 60 m half-wide and float up to about 560 m (mega side
   panels at the neighbour's roof plus 45 m), above their cell's tallest roof. Ask for a horizontal
   reach and a top height per set; until then, draw the whole set.
2. `gl.ts`: a texture from a canvas (no `getImageData` copy of 16 MB) with mipmaps and repeat in
   u; a static per-vertex buffer usable together with `drawSet`.
3. A touch-first flag readable in `init` (the engine needs it for R5's first-run tier anyway).
4. In `src/contracts.ts`, shared with T11 and T13: the station table as one packed string (name,
   frequency, genre, in dial order: Sunset FM 88.8 Outrun, Obsidian 93.3 Darksynth, Velvet 97.1
   Chillwave, Starport 101.5 Spacesynth, Plaza 104.3 Mallsoft) and the station count, which is 3
   when T11's `FEAT_STATIONS5` is off, each station keeping its dial index. The billboards follow
   it, so a cut station never keeps a billboard.
5. The switches of §3 in `src/contracts.ts`, and a way to turn one off for a size run (`npm run
   size -- holo --off FEAT_HOLO_ROLL`).
6. `shot.mjs --param key=value`, passed to the harness URL, so a DEV-only view (the atlas dump) can
   be asked for.
7. A unit-test folder: this plan owns no `tests/` path. Either RUN adds `tests/holo/**` to `owns`,
   or Vitest includes `src/**/*.test.ts`. Tests are written for `tests/holo/` here.

**Needs from T01:** blended fragments per pass for a layer subset, tier, size and view, for both
builds, as in T09.

## 5. Plan of work

Byte allocation to start from (packed, corrected after M1 and every milestone): atlas generator
core (type with squeeze to width, layouts, rule motifs, strips) 1,250; word string 500; station
family 250; bespoke motifs 8 x 80 = 640; panel GLSL 850 and JavaScript 300; wire builder and GLSL
750; tickers 400; init, textures and draws 200. Sum 5,140, leaving 260. The cut ladder of §3 holds
about 1,300 more. Nothing in the original's 19,377 is ported as written.

**M1. The atlas generator, measured and put beside the original's (riskiest; before any panel
shader).** Goal: evidence that a generator fits and reads as the same family of adverts. Work, in
`src/holo/atlas.ts`:

- **Type**: one helper drawing one line in `system-ui, sans-serif` or `ui-monospace, monospace`,
  weight 400 to 900 (never under 400: thin strokes vanish under the hologram treatment), italic or
  not, an ink or a vertical gradient between two inks, an optional stroke, tracking, and **squeezed
  to a maximum width** so another machine's font still lays out. Capitals and digits only.
- **Grammar** for a wide cell (512 x 256 at scale 1): layouts (motif left, motif right, motif as
  full backdrop with the text over it, text above a motif row); a heavy italic wordmark filling
  its width; one or two tracked sublines; a badge (rounded box, knocked-out text) in a corner; a
  rule or gradient bar. Tall cells: the wordmark stacked letter by letter, motif in the middle,
  subline at the foot. Strips: items joined by separators (chevrons, diamonds, arrows, glyph runs),
  measured dry, then stretched to fill the strip exactly so it wraps without a seam
  (`atlas.ts:1125-1131`). Ink patterns: four, chosen per ad by its spec, using all three channels.
- **Rule motifs** (always present; ranked by how much of the original's look they carry): striped
  sun, perspective grid floor, chevrons, skyline, burst, concentric rings, equaliser bars,
  halftone, speed lines, crescent moon, marquee bulbs, chequered floor, invented glyph runs (strokes
  on a 3 x 3 lattice, no font), FM dial. **Bespoke motifs**, each a short SVG path drawn with
  `Path2D` (one platform name, reused), in recognisability order: palm, sports car, ringed planet,
  soda can, cassette, noodle bowl, eye, bolt; each behind its switch.
- **Word source**: invented words only, from one packed string read with `split`: the original's
  invented copy (`moving.md` §5.2), trimmed to what the cells need: 13 wide brands (HYPERLINE,
  ZEPHYRA MOTORS, ORBIT AIRLINES, CLUB COSTA NEON, STRATA TOWERS, MIRA-9, MEGAMALL, KILOVOLT
  ENERGY, MAGNETA TAPES, OKU OPTICS, GRAVBALL FINALS, and NOVA COLA and KIRO NOODLE BAR to fill
  the two cells freed if the radio drops to three stations), 7 tall (KIRO, HOTEL, ARCADE, NOVA
  COLA, OPEN 25 HRS, the glyph column, CLUB PARALLAX), their sublines and badges, and the four
  strips' items. Each ad's spec is one record in that string: motif letter, fallback motif letter,
  layout, ink pattern, then the words. Add no real brand, person or title; a new word is checked
  by eye against that rule and listed in the Decision log.
- **Station billboards** (`HOLO-16`, kept, one family): wide cells, one per station in the contract
  table, plus one tall SUNSET FM. Each: the frequency in big italic numerals with a small FM tag,
  the station name as wordmark, the genre line, and an ON AIR or LIVE badge or the FM dial with its
  needle at the station's frequency. Motif by dial index: sun with bars (Sunset), torn lines with
  a faceted shard path (Obsidian), moon over water lines (Velvet), lasers converging on a burst
  (Starport), chequered floor with fluted columns (Plaza). The news strip carries the second
  station as "NAME FREQ FM", as the original's carries OBSIDIAN 93.3 FM.
- A DEV-only dump: with `?holoAtlas=1` the layer lays the atlas over the page with the inks
  re-coloured (red to magenta, green to cyan, blue to white), as the original's `previewAtlas` did.

Proof, written into this plan before M2 starts:

- `npm run size -- holo` with only the generator and the texture upload wired (panels not drawn):
  the generator's packed bytes, and each bespoke motif's cost from `--off FEAT_MOTIF_<NAME>`.
- `node scripts/shot.mjs --layers holo --param holoAtlas=1 --size 1920x1920 --out
  shots/T10/atlas.png`, beside `shots/T10/ref/atlas_stations.png` and the original's top and
  bottom dumps, at 1:1 crops and downscaled four times (a panel's usual size). Write down for every
  cell: the wordmark dominates, the motif is recognisable downscaled, all three inks are used.
- Draw time of the atlas at 2048 and 1024, at 1x and with the CPU slowed 4x; it is part of
  start-up (design §5.6: first frame within 1 s, within 3 s slowed 4x).

Gate: generator, words, stations and bespoke motifs together at most **2,640** packed bytes. Over
that, cut bespoke motifs in the order of §3, recording each saving; if the rest is still over
2,000, stop and report the numbers (rebalancing budgets is the orchestrator's).

**M2. Panels (`HOLO-01`, signature, with `HOLO-15`).** The `panels` set and the image quad: ink
light ×3.1, readable from both sides (u flipped behind, the back at 82%), the fit and the atlas
rectangles from the ad index, `textureGrad` against the ad's own derivatives, fog as
`col * (1 - fogAmount(p))`, the near and far draws. Proof: `canyon`, `roof`, `high`, `low` compared
with the original; a panel legible at 300 m and not a white card at 50 m; size.

**M3. Supporting treatment.** `HOLO-02` scanlines (pitch about 0.42 m, 24 to 110 lines, creeping
up at 0.35 m/s, box-filtered, gone by 2 pixels a line), `HOLO-03` flicker, `HOLO-08` frame and
corner brackets brightening on the beat, `HOLO-09` projector lamp (white-hot middle ×5) and fan
(near draw only; its streak from two sines, not a noise), `HOLO-11` distance treatment (lift and
ink-A veil between 150 and 1,500 m, graze fade, dimmed to 0.14 within 3 m), `HOLO-06` wipe between
two ads (55% of panels, 20 to 40 s cycles in whole laps, four styles, torn bright edge) behind
`FEAT_HOLO_WIPE`, and `HOLO-16` station panels seen in the city. Proof: compare at `canyon`,
`roof`, `plaza`, `mega`; the station cameras of the original's plan (seed 1984): `--cam
3635,176,3690,0,0` (Starport), `--cam 3145,57,919,3.1416,0` (Velvet), `--cam 4720,261,2734,0,0`
(Obsidian), `--cam 4275,57,1012,0,0` (Plaza), each beside the original's; size.

**M4. Tickers and wire solids.** `HOLO-14` tickers: the four-sided band from `gl_VertexID`, text
from a strip repeated a whole number of times round the ring, scrolling about 11 m/s in whole laps,
white-hot text on LED dots fading to their average when small, rules, a halo in the outer half of a
quad twice the band's height, beat pulse. `HOLO-12` wire solids from a compact description: every
part of every solid is one **lathe** (N sides, R rows, a profile from a small set: circle for the
torus, arc for the globe, flat for annuli, vertical for hoops, linear for pyramid bands and the
cone, a two-row bicone for octahedra, and a five-sided antiprism with its twisted band's diagonals
drawn for the icosahedron), with edges from barycentric codes whose quad diagonals are hidden
(`wire.ts:76-88`) and every k-th spoke drawn. The six shapes and their parts, spins, tilts,
precessions and inks are `wire.ts:213-272`, held as one short table. Segment counts are cut where
the original's dominate (torus 30 x 12 to 20 x 8, globe 24 x 12 to 16 x 8, rings 40 to 24, hoops
48 to 32) so the concatenated mesh stays under 4,500 vertices. The original's subdivided icosphere
becomes the antiprism lathe with rows doubled onto the sphere; judge it at the plaza cameras.
`HOLO-13` stage behind `FEAT_HOLO_STAGE`: glow sprite, streaked cone (clamped before `pow`) and
the turning floor rings. Proof: plaza cameras (`plaza`, and `--cam 3760,10,6078,0,0.18`), `mega`
for tickers, against the original; vertex count at `plaza` from `shot.mjs`; size.

**M5. Subtle features, mirror, tiers, final measurement.** `HOLO-04` glitch bands, `HOLO-05`
fringe, `HOLO-07` rolling bar, `HOLO-10` bob, sway and lean, each behind its switch and measured
with it off. The mirror pass (panels, `FAR`, prefix). Live tier change; reduced motion as the
original's `uMotion`. Proof: §6 complete.

Every milestone ends with `npm run size -- holo`, the draw calls and triangles `shot.mjs` prints,
and `npm run check:task -- T10`, written under Progress.

## 6. Validation and acceptance

```
npm run check:task -- T10                    # exits 0
npx vitest run tests/holo                    # layout, ad assignment, partner inks, wire mesh counts
npm run size -- holo                         # at most 5,400 with every switch on
npm run size -- holo --off FEAT_HOLO_ROLL    # and every other switch of §3: the saving of each
node scripts/shot.mjs --layers holo --param holoAtlas=1 --size 1920x1920 --out shots/T10/atlas.png
node scripts/shot.mjs --layers sky,buildings,holo --view canyon --t 12 --out shots/T10/canyon.png
npm run compare -- --view canyon --layers sky,buildings,holo
npm run measure -- --layers sky,buildings,holo --q 1 --size 448x998 --view canyon   # and without holo
```

Unit tests (pure, no `.glsl` import): atlas cells do not overlap and lie inside the canvas at both
scales; the shader's rectangle formula equals the layout's for every index (the formula's numbers
come from one exported constant set); round-robin shows every ad; partner inks equal the
original's table; the wire mesh's vertex count and that every quad diagonal is hidden. Each shown
failing once.

**Pictures**, seed 1984, `--t 12`, Sunset, each beside the original: the atlas dump (M1);
`canyon`, `roof`, `high`, `low`, `street`, `plaza`, `mega`; the four station cameras of M3; a
camera 30 m in front of a panel and one 30 m behind it (found with the packer at seed 1984);
`high` and a station camera at Midnight and Miami; `high` at `--q 0` and `--q 2`. Post on in all
of them.

**Motion**: a switching panel through one wipe, `--frames 10 --dt 4`; scanlines at distance,
`--view high --frames 8 --dt 0.05` (no crawling moire); wire solids turning, plaza camera
`--frames 12 --dt 0.5`; tickers scrolling, `--view mega --frames 8 --dt 0.25`; the loop seam,
`--t 4095.9` and `--t 0.1`; flying through a panel, `--move 0,0,3 --frames 12` (a wash, never
white).

**Fill and frame budget** (starting values for T14 to confirm; a change is a Decision log entry).
Medium, 448 x 998 at ratio 3, holograms' blended fragments (with minus without the layer): mean
over `street`, `canyon`, `roof`, `high`, `plaza`, `low` at most **0.25 per target pixel**, no view
over 0.6, and at most **60% of the original's** at the same views; projector fans only within 300
m; texture reads as listed in §4. Draw calls: 4 main, 1 mirror. Atlas: 1024 x 1024 on a
touch-first device, drawn in the time measured at M1.

**Clamps**: the fan's and the cone's `t` clamped before `pow`; `max(dist, 1e-3)` before dividing;
`fwidth` floors (`max(fw, 1e-5)`); `uv` clamped before `textureGrad`; output `max(col, 0)`.

**Fidelity table** (filled in at the end):

| Id | What | Class | End state |
|---|---|---|---|
| HOLO-01 | Floating ad panels, two-sided | signature | |
| HOLO-02 | Scanlines | supporting | |
| HOLO-03 | Flicker | supporting | |
| HOLO-04 | Glitch bands | subtle | |
| HOLO-05 | Colour fringing | subtle | |
| HOLO-06 | Wipe between two ads | supporting | |
| HOLO-07 | Rolling bar | subtle | |
| HOLO-08 | Frame and corner brackets | supporting | |
| HOLO-09 | Projector lamp and fan | supporting | |
| HOLO-10 | Bob, sway, lean | subtle | |
| HOLO-11 | Distance treatment | supporting | |
| HOLO-12 | Wire solids over plazas | supporting | |
| HOLO-13 | Wire stage (glow, cone, floor rings) | supporting | |
| HOLO-14 | Ticker rings | supporting | |
| HOLO-15 | The ad atlas (generated, D-10) | with HOLO-01 | |
| HOLO-16 | Station billboards | supporting, operator request | |
| HOLO-15 | Bespoke motifs: palm, car, planet, can, cassette, bowl, eye, bolt | with HOLO-01 | |
| HOLO-12, 14 | Reflections in the wet street | (original: reflected) | |

Human checks (operator, at the phone checkpoint and the end): the ads are fun to read (the
original's H-T09-1); text holds up with the phone's own fonts (H-T09-2); the five stations'
billboards read as the five stations of the radio.

## 7. Idempotence and recovery

No state: the atlas and the records are rebuilt at every start; every command above is safe to
re-run; `shots/T10/` and `.tmp/T10/` are scratch. M1 stands alone: if its gate fails, the
generator and its measurements stay in place and the task stops at M1 with the plan `blocked` and
the numbers reported, so a rebalanced budget can resume from there. Each optional feature is behind
its switch from the commit that adds it, so turning one off never needs an edit.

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
