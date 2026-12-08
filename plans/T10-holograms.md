---
id: T10-holograms
title: Holographic billboards
status: done
depends_on: [T00, T02, T03]
owns: [src/holo/**, tests/holo/**, plans/T10-holograms.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/plan/index.ts, docs/original/moving.md]
budget: 8450
updated: 2026-12-08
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
- The **wire mesh**: built at start-up from a compact description (M4), because the six solids are
  not cheaply derivable from `gl_VertexID`. **As built (D16):** not a vertex buffer but an RGBA32F
  texture (`floatTex`, 1024 x 14 texels, 3 texels a vertex) bound on unit 3 for the wire draw only;
  shape s fills vertices `s * 744` onwards, so a solid draws 744 vertices of its own shape (plus 6
  for its glow) instead of the whole 4,000-vertex mesh with the other shapes collapsed.

**Draws.** Main pass: panels near (18 vertices each: image, lamp, projector fan), panels far (12:
image and lamp, `FAR` program), tickers (24: four sides), wires (as built: 744 + 6 vertices per
visible solid, its own shape's part of the mesh texture and its glow, D16). Four draw calls against the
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

**As built (checked 2026-12-06 against the files; the files win, see Decision log D1):** every
need below is provided. `addSet(records, tpr, cellOf, nearRadius, reach, top)` takes a horizontal
reach and a top height; `canvasTex(c)` in `src/gl.ts` uploads a canvas as **RGBA8, linear, not
sRGB, without anisotropy**, mipmapped trilinear, repeat in u, clamp in v, v = 0 at the canvas top;
`touch` (engine) is the touch-first flag; `STATION_TABLE` and `STATIONS` are in
`src/contracts.ts`, and the count `FEAT_STATIONS5 ? STATIONS : 3` is computed here; the switches
are in **`src/features.ts`** (not `contracts.ts`), all of this plan's names present;
`npm run size -- holo --off FEAT_X` and `shot.mjs --param k=v` work; `tests/holo/**` is owned.
Uniforms by this build's names: the original's `uBeat.x` (its beat pulse) is `uTime.w` here; its
`uGlow` is `uLevel.z`; `uMotion` is `uLook.z`; density `uRes.w`; metres per pixel at 1 m `uFade.z`;
`uLoop` is `uTime.y` (use `laps(n)` / `lap(n, phase)`). Site values are float32 (T02), so
`floor(seed * 65536)` can differ from the original's for a seed within 2^-24 of a multiple of
2^-16 (about 1 site in 500): accepted (D2).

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
  the two cells freed if the radio drops to three stations; since the Easter egg of 2026-12-07
  the second freed cell is the egg's and NOVA COLA is a tall advert only: Progress), 7 tall (KIRO, HOTEL, ARCADE, NOVA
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
| HOLO-01 | Floating ad panels, two-sided | signature | kept: the original's placement, fit, inks x3.1, mirrored behind at 82%, near and far programs, keep keys live by tier; ads fixed at High's assignment on every tier (D12) |
| HOLO-02 | Scanlines | supporting | kept: the original's formula, box-filtered, faded by 2 pixels a line |
| HOLO-03 | Flicker | supporting | kept: computed per panel per frame in the vertex shader |
| HOLO-04 | Glitch bands | subtle | cut, not built (second ruling, D-23): subtle, and the build is over its byte cap before cuts. Cost not measured; the plan's only estimate is about 1,300 bytes for the whole cut ladder of section 3 (rolling bar, fringe, glitch, bob, stage, wipe) [planner's estimate] |
| HOLO-05 | Colour fringing | subtle | cut, not built (same reason, D-23); one texture read a pixel instead of two. Cost: within the same ~1,300 estimate [planner's estimate] |
| HOLO-06 | Wipe between two ads | supporting | kept, behind FEAT_HOLO_WIPE (138 bytes, final run); texture() instead of textureGrad (D10) |
| HOLO-07 | Rolling bar | subtle | cut, not built (same reason, D-23). Cost: within the same ~1,300 estimate [planner's estimate] |
| HOLO-08 | Frame and corner brackets | supporting | kept, beat-brightened |
| HOLO-09 | Projector lamp and fan | supporting | simplified: lamp as the original; fan near only, its streak two sines (D13) |
| HOLO-10 | Bob, sway, lean (panels) | subtle | cut, not built (same reason, D-23). Cost: within the same ~1,300 estimate [planner's estimate] |
| HOLO-11 | Distance treatment | supporting | kept: lift and ink-A veil 150 to 1,500 m, graze fade, 0.14 within 3 m |
| HOLO-12 | Wire solids over plazas | supporting | simplified, behind local FEAT_HOLO_WIRES (1,070 bytes, over the ruling's 900, D20): the six shapes cycled by place, the original's sizes, heights, inks, spins, tilts and precessions in whole laps, edges x2.8 plus white, faces with raster lines, the 9 s sweep, bob, beat, flicker. Simplified: lathes at lower segment counts (D18), the icosphere a twisted lathe (10-valent poles), no per-part phase offsets, gain tied to face fill, no globe moon; not mirrored (D21) |
| HOLO-13 | Wire stage (glow, cone, floor rings) | supporting | simplified: the inner glow kept behind FEAT_HOLO_STAGE (64 bytes); the cone and the floor rings cut (over the ruling's 100 bytes [I], D19): the plaza pictures miss them |
| HOLO-14 | Ticker rings | supporting | kept, behind local FEAT_HOLO_TICKERS (586 bytes, final run); main pass only |
| HOLO-15 | The ad atlas (generated, D-10) | with HOLO-01 | simplified (M1, D4): every cell the original's advert, generated; 10 single-use rule motifs and the taglines behind switches (D8) |
| HOLO-16 | Station billboards | supporting, operator request | simplified (M1, D5): the five stations from the contract table, one heavy wordmark style |
| HOLO-15 | Bespoke motifs: palm, car, planet, can, cassette, bowl, eye, bolt | with HOLO-01 | kept, each behind its FEAT_MOTIF_* (618 together; 32 to 104 each, section 8) |
| HOLO-12, 14 | Reflections in the wet street | (original: reflected) | simplified: panels mirrored (FAR, near prefix); tickers and wire solids not mirrored (D21) |
| HOLO-16 | Station billboards in WebKit | known difference | WebKit fills gradient wordmarks in one flat colour (section 9, `shots/T10/webkit_wordmark_atlas.png`); the canvas engine's, not changed |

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

- [x] 2026-12-06 Sections 2 and 4 checked against the files as built; the differences are in the
  "As built" paragraph of section 4 (D1, D2).
- [x] 2026-12-06 M1 generator written: `src/holo/atlas.ts` (grammar, 13 rule motifs, 8 bespoke
  motifs behind their switches, the station family, strips), `src/holo/index.ts` (draws the atlas
  at 2048, or 1024 when `touch`; uploads it with `canvasTex` to unit 3; DEV dump `?holoAtlas=1`,
  DEV `?holoSize=1024`), `tests/holo/atlas.test.ts` (6 tests; the copy test was seen failing once,
  on a motif line it should have skipped, then fixed). No panel, wire or ticker is drawn yet.
- [x] 2026-12-06 M1 proof run (evidence below). **The gate fails**: 4,802 packed bytes for the
  generator with every motif on, against 2,640; with all eight bespoke motifs off 4,154, against
  the 2,000 at which the plan says stop. **Status `blocked`: waiting on the orchestrator's budget
  decision** (section 12 lays out the numbers and the options). Nothing else blocks: no contract
  change is needed.
- [x] 2026-12-06 (second executor) The orchestrator's ruling read; status back to `in-progress`,
  budget 7,000.
- [x] 2026-12-06 Bounded pass on the generator's core (D8): every single-use rule motif behind a
  local switch, the copy's taglines behind `FEAT_HOLO_SUBLINES`, two compactions tried and dropped.
  Atlas dump beside the original's: every cell still the same advert (`shots/T10/atlas_onoff.png`,
  all switches on left, all off right).
- [x] 2026-12-06 M2 panels: `src/holo/panel.glsl` (near 18 vertices, `FAR` 12), `src/holo/pack.ts`
  (records), `src/holo/index.ts` (set, draws, mirror). 6,032 bytes after M2.
- [x] 2026-12-06 M3 treatment in the same shader: scanlines, flicker, frame and brackets, lamp and
  fan (near only), distance lift and veil, graze, near dimming, the wipe behind `FEAT_HOLO_WIPE`.
  6,514 bytes after M3.
- [x] 2026-12-06 M4 tickers: `src/holo/ticker.glsl`, behind the local `FEAT_HOLO_TICKERS`.
  7,286 bytes, **over the 7,000 line with a supporting feature in: stopped adding features, as the
  ruling says** (D15). A compaction pass on what was built (D10, D11) brought it to 7,268; moving
  the packer to a testable file cost 16 (7,284; 7,300 in the final run, the other modules' context
  moving it).
- [x] 2026-12-06 Tests: `tests/holo/pack.test.ts` (8 tests: partner inks, packing, round robin,
  keep keys, wipe laps, ticker laps, both shaders' atlas formulas against `adRect`), each seen
  failing once against a sabotaged packer or shader. `npm run check:task -- T10` PASS (14 tests).
- [x] 2026-12-06 (second executor) Not built at the 7,000 line: wires, stage, subtle features.
- [x] 2026-12-06 (third executor, the second ruling) M4 wire solids: `src/holo/wire.ts` (the lathe
  table, baked into a float texture, D16 to D18), `src/holo/wire.glsl`, the wire set in
  `src/holo/pack.ts` (set 2, 3 texels a record, reach 2 r, top y + 2 r), the draw in `index.ts`
  after the tickers, behind the local `FEAT_HOLO_WIRES`; HOLO-13's inner glow behind
  `FEAT_HOLO_STAGE` (D19). Holo 7,310 before, 8,570 after the first build; 8,442 after compaction.
- [x] 2026-12-06 **Stop line passed: the wire solids alone measure 1,070 bytes against 900** (8,378 with `--off FEAT_HOLO_STAGE` against 7,308 with the local `FEAT_HOLO_WIRES` off)
  (D20). Stopped adding; reported to the orchestrator with the numbers (section 12).
- [x] 2026-12-06 Not built, by the ruling: glitch (`HOLO-04`), fringe (`HOLO-05`), rolling bar
  (`HOLO-07`), bob, sway and lean (`HOLO-10`); the stage's cone and floor rings (D19).
- [x] 2026-12-06 Tests: `tests/holo/wire.test.ts` (6 tests: shape vertex counts and strides, no
  drawn quad diagonal outside the twisted lathes, the icosphere's 150 edges, whole laps, the
  shader's stride text, the 57 wire records), each seen failing once against a sabotaged copy
  (diagonals drawn everywhere; a half lap and a 5-sided cap; shapes cycled mod 5; stride 740 in the
  shader; an inner icosahedron of 4 rows). The edge-count test also failed once on its own key
  (-0 at the seam) before the key was fixed.
- [x] 2026-12-06 Section 6's open checks: fill (section 8 evidence), Midnight and Miami pictures,
  the Velvet, Starport and Obsidian station cameras, the turning-wire sequence, Firefox, WebKit and
  the software rasteriser, the WebKit wordmark difference with pictures.

M1 evidence (2026-12-06, seed 1984, Chromium on the RTX 4070 SUPER unless named):

```
npm run size -- holo                       holo 4,802 / 5,400   (generator + upload only)
  --off FEAT_MOTIF_BOLT                    4,788  (bolt 14)
  --off FEAT_MOTIF_EYE                     4,756  (eye 46)
  --off FEAT_MOTIF_BOWL                    4,700  (bowl 102)
  --off FEAT_MOTIF_CASSETTE                4,724  (cassette 78)
  all eight FEAT_MOTIF_* off               4,154  (measured before a 67-byte compaction pass,
                                                   so the eight together save about 600 to 670)
  can, planet, car, palm alone: not measured whole-app (the build was broken by src/camera/rig.ts
  importing names src/camera/tour.ts did not export yet, T12 mid-write, 19:03 to 19:12); isolated
  (.tmp/T10/motifs.mjs) savings: bolt 33, eye 72, bowl 109, cassette 91, can 58, planet 78,
  car 94, palm 100, all eight 661
isolated (.tmp/T10/measure.mjs, minified module deflated alone): 4,722
  of which the copy string ADS 831 deflated alone, the path strings 586 (8 bespoke + shard + columns),
  nine single-use rule motifs (grid, skyline, checker, lasers, bars, halftone, bulbs, moon, speed
  lines) 528 together (.tmp/T10/variant.mjs), the grammar and the rest about 2,800
atlas draw (DEV console): 2048 101 ms, 1024 97 ms; with --cpu 4: 2048 614 ms, 1024 556 ms
  standalone page: Chromium 195 ms, Firefox 168 ms, WebKit 87 ms (first fonts included)
npm run check:task -- T10                  PASS (typecheck 0 in T10, tests 6/6, imports 0, plan 0)
pictures: shots/T10/atlas.png (1600), atlas_full.png (2048), side512.png (mine | original's
  atlas_stations.png, both downscaled 4x), atlas_firefox.png, atlas_webkit.png, side_ff_wk.png
```

What the pictures show, mine beside `shots/T10/ref/atlas_stations.png` (the original's dump):

- Every one of the 24 cells shows the same advert as the original's cell at the same index, so a
  panel will show the same advert in both builds. Wordmarks dominate every wide cell in both; at 4x
  downscale every wordmark and frequency reads in both, sublines are thin in both and read as
  texture. All three inks are used in every cell (A, B and white-hot; the dump shows them as
  magenta, cyan and white).
- Recognisable downscaled: the striped sun, palm (a black silhouette over the sun, as the
  original's dark palms), sports car (smaller than the original's: it sits in a motif row under
  the text), ringed planet, soda can (a plain cylinder; the original's is tilted with bubbles),
  cassette, noodle bowl, eye, bolt, shard, fluted columns, chequered floor, skyline, rings,
  equaliser bars, chevrons, glyph runs, bulbs. Not reproduced: the original's maglev train, MIRA's
  sine wave, STRATA's lit tower, ORBIT's flight path, the OPEN clock (concentric rings instead),
  KIRO's glyph column, HOTEL's arrow, ARCADE's pixel heart, the MEGAMALL sale burst (a badge
  instead), the five station billboards' varied type treatments (light lowercase "velvet", the
  chrome "STARPORT", the spaced "P L A Z A": here every station name is the heavy italic wordmark).
- Colourways: the original varies each wordmark's fill (solid, gradient, white with an ink
  stroke); here nearly every wordmark is the primary ink fading to white-hot, with the pattern
  rotating which ink is primary. Less variety; the same family.
- Firefox and WebKit lay out every cell like Chromium (the squeeze to width holds); the stock
  strip's monospace face differs by engine. No errors in any of the three.

M2 to M4 evidence (2026-12-06, seed 1984, Chromium on the RTX 4070 SUPER unless named; the machine
was shared with sibling executors throughout):

```
npm run size -- holo        M1 + core pass 4,802 | M2 6,032 | M3 6,514 | M4 tickers 7,286 | final 7,300
  final run, each line one switch group off (whole app, marginal bytes of holo):
  all on 7,300 | FEAT_HOLO_WIPE off 7,148 (152) | eight FEAT_MOTIF_* off 6,680 (620)
  FEAT_HOLO_TICKERS off 6,668 (632) | FEAT_HOLO_SUBLINES off 7,014 (286)
  every local atlas switch off (10 rule-motif and copy switches) 6,512 (788)
isolated generator (.tmp/T10/switches.mjs, minified module deflated alone; relative only):
  all on 4,722 | GRID 39 | SKYLINE 88 | BULBS 60 | CHECKER 95 | LASERS 26 | BARS 56
  HALFTONE 46 | MOON 28 | SPEED 25 | SUBLINES 224 | all ten 726 | TRIANGLES 0 (switch removed)
npm run check:task -- T10   PASS (typecheck 0, tests 14/14, imports 0, plan 0)
counts (shot.mjs, holo only):  mega view main 3 draws 3,360 vertices, mirror 1 draw 120 vertices
  high q2 main 3 draws 3,570 vertices (268 of 1000 panels and 13 of 33 tickers listed, 7 near)
  high q0 main 3 draws 1,734 vertices (125 panels listed), mirror none (Low has no mirror)
  plaza station camera main 2 draws 2,934 vertices before tickers; 1,000 panel records, 33 tickers
texture reads a pixel: panel image 1, lamp 0, fan 0, ticker 1 (fringe not built)
atlas memory: 2048 x 2048 RGBA8 16 MiB, about 21.3 MiB with mips; 1024 (touch) 4 MiB, 5.3 MiB
atlas draw (DEV console, drawAtlas only, not the upload): 2048 81 / 77 / 80 ms; 1024 77 / 77 / 81 ms
  with --cpu 4: 2048 434 / 379 / 387 ms; 1024 377 / 392 / 384 ms (machine busy; not worse than M1's
  101 and 614)
other engines (.tmp/T10/xb.mjs on a kept bundle): Firefox and WebKit draw the panels, no errors
software rasteriser (--mode software): draws, no shader errors
```

What the pictures show (`npm run compare`, original above, this build below):

- `canyon` (holo and post only): every panel stands where the original's does and shows the same
  advert family; frames and brackets match; the original's wire solids and floor rings are absent.
- `mega`: the ticker ring reads "KIRO 3.33 ORBT 4.10 KVLT" in both, same place, same LED look;
  side panels match. `roof`, `high`, `low`, `street`: holograms small or off screen in both, no
  visible difference beyond the wire solids.
- `plaza`: the original's large wire icosphere, its cone and floor rings are missing here (not
  built); the MIRA panel shows rings where the original shows its sine wave (M1).
- Plaza station camera (`--cam 4275,57,1012,0,0`) beside `C:\highsierralabs\Synthwave_City\shots\T09\
  city_plaza.png`: same panel, size and place; the original's "P L A Z A" is light spaced type,
  here the heavy wordmark (M1); after D9 the columns and wordmark are ink A like the original's.
- 30 m in front of and behind that panel (`shots/T10/front30.png`, `behind30.png`): legible from
  both sides, the back mirrored to read left to right and dimmer (82%); scanlines, frame,
  brackets, lamp visible.
- Wipe (`shots/T10/wipe_sheet.png`, 10 frames 4 s apart on a switching panel): KILOVOLT to STRATA
  and back, the diagonal style with its torn bright edge mid-wipe.
- Fly-through (`--move 0,0,-3`, 9 frames): a dim wash with scanlines at 3 m, never white (clipped
  0.00% in every frame). Loop seam (`--t 4095.9` and `--t 0.1`): the same advert and wipe state;
  the scanline creep and flicker jump once (they run on seconds, which wrap: cosmetic).
- Tickers scrolling (`--dt 0.25`): 1,797 of 2,500 pixels in the band differ between frames.
- Firefox, WebKit (`shots/T10/xb_sheet.png`): same panel in all three; WebKit fills the wordmark's
  gradient without the white-hot end (cyan), the canvas engine's own difference.

Third executor's evidence (2026-12-06, seed 1984, Chromium on the RTX 4070 SUPER unless named;
machine shared with the camera executor):

```
npm run size -- holo (whole app, marginal)   before the wires 7,310 | first wire build 8,570
  (wires off then 7,326: 1,244 with the glow) | after D16-D18: see the switch table below
final switch table (.tmp/T10/sizes4.sh, one run, 2026-12-06 ~20:40-21:40; a local const was flipped
  for its one size run and restored at once; saving = 8,442 minus the row):
  all on                    8,442 (budget 8,200: OVER by 242)
  FEAT_HOLO_STAGE off       8,378  (glow 64)
  FEAT_HOLO_WIPE off        8,304  (138)
  FEAT_HOLO_ROLL, _FRINGE, _GLITCH, _BOB off   8,442 each (0: not built)
  FEAT_MOTIF_ BOLT 8,410 (32) | EYE 8,378 (64) | BOWL 8,338 (104) | CASSETTE 8,354 (88)
              CAN 8,386 (56) | PLANET 8,370 (72) | CAR 8,346 (96) | PALM 8,344 (98)
  all eight FEAT_MOTIF_* off 7,824 (618)
  local FEAT_HOLO_WIRES off 7,308 (1,134 with the glow; the solids alone 8,378 - 7,308 = 1,070)
  local FEAT_HOLO_TICKERS off 7,856 (586)
  local FEAT_HOLO_SUBLINES off 8,184 (258)
  all ten local atlas switches off 7,678 (764)
  every switch off          5,182 (the panels with their art, no wires, tickers, wipe or motifs)
npm run check:task -- T10                     PASS (typecheck 0, tests 20/20, imports 0, plan 0)
isolated (relative only): wire.ts 717 -> 666 (D18) -> 629 (D17) -> 637 (pyramid offset);
  wire.glsl 613 -> 607 -> 612 (D17) -> 587 (merged varyings, sweep and raster per vertex,
  glow behind its switch); glow 123; string table 624 (dropped); cores 59; raster 29, sweep 29,
  bob 13, precession 13, flicker 10, halo 1
npx vitest run tests/holo                     20 passed (atlas 6, pack 8, wire 6)
counts (shot.mjs, holo, High)                 plaza: main 4 draws 11,202 vertices (11 of 57 solids
  listed, 750 vertices each), mirror 1 draw 96 vertices; torus/pyramid/rings cameras about
  14,300 main vertices; Plaza station camera 18,234; phone-shaped plaza at Medium 5,460 (6 solids)
  wire draw: one instanced draw of 750 vertices a listed solid (744 of its shape, of which 192 to
  738 are used, + 6 glow); the plan's whole-mesh draw would have been about 4,200 a solid
fill (.tmp/T10/fill.mjs: T01's overdraw runner, 672 x 1497 at scale 1 = the phone's Medium target,
  tier 1, time running; holo blended fragments per scene-target pixel, with minus without):
            this build   original   ratio
  street      0.0033      0.0036     92%
  canyon      0.0018      0.0020     90%
  roof        0.0000      0.0000      -
  high        0.0025      0.0036     69%
  plaza       0.0014      0.0015     93%
  low         0.0013      0.0013    100%
  mean        0.0017      0.0020     86%   (scene pass only)
  the original's mirror pass adds holo fill too (mirror target, with minus without: canyon 0.0060,
  roof 0.0045, high 0.0077, low 0.0033, street and plaza 0), a quarter of the pixels: per scene
  pixel, the original's mean becomes 0.0029 and this build's scene pass is 60% of it. This build's
  mirror cannot be read by the tool (R11G11B10F, section 9), so its own mirror share is not known.
```

What the pictures show (original above, this build below unless named):

- `plaza` (`shots/T10/cmp_plaza.png`): the icosphere at the original's place, size, height and
  pose, the same violet, the inner orange icosahedron; the original's is a regular geodesic, here
  10 meridians meet at the poles (D18). Missing: the original's projector cone and the ticked
  floor ring with its small inner ring (`floor_orig.png` against `floor_mine.png`); no reflection
  of the solid is visible in the original's floor, so the wires stay out of the mirror (D21).
- Per shape, at the plaza camera's offset from each first-of-its-shape site (`.tmp/T10/pair.mjs`):
  `w_torus.png` same tube pose after the tilt fix, coarser (16 x 7); `w_globe.png` same sphere and
  orbiting ring, the ring face-on in both, fewer meridians and parallels; `w_pyramid.png` same
  banded pyramid, white capstone and inverted orange pyramid, at the same angle after the
  half-side offset (the white perspective grid in front is the ZEPHYRA advert's grid motif, M1);
  `w_rings.png` nearly identical; `w_gyro.png` same three hoops and core, the middle and inner
  hoops at other angles (no per-hoop phase offset, D18). Every pair lacks the original's cone and
  floor rings. Brightness against the lit facades: the same in every pair, by eye.
- Turning (`shots/T10/turn_sheet.png`, 12 frames 0.5 s apart, holo and post only): the solid turns
  and bobs, the sweep crosses its lower half in frames 7 and 8, lines stay smooth (no crawl).
- Station cameras: `st_velvet.png`, `st_starport.png`, `st_obsidian.png` (Sunset): each billboard
  in the original's place and size, same advert; differences are M1's: Velvet's light lowercase
  name and orange frequency are heavy italic and white-hot here, Starport's burst is larger and
  filled, Obsidian's shard pink where the original's is cyan-white. `st_velvet_midnight.png` and
  `st_starport_miami.png`: the moods re-tint the billboards the same way in both builds.
- `high` at Midnight and Miami (`cmp_high_midnight.png`, `cmp_high_miami.png`, layers sky,
  buildings, holo, post): panels small and in the same places, tinted alike; similarity 99.1, 99.3.
- Firefox and WebKit (`shots/T10/xb2_sheet.png`, plaza and the Plaza station; GTX-980-labelled
  ANGLE in Firefox, "Apple GPU" in WebKit; no errors): the wire solid and the panel the same in all
  three. WebKit's flat wordmarks: `webkit_wordmark_atlas.png`, `webkit_wordmark.png` (section 9).
- Software rasteriser (`shots/T10/sw_vs_gpu.png`, SwiftShader against the RTX at the plaza): the
  same picture, no shader errors.

- [x] 2026-12-06 (maintenance pass, T00's executor) Section 11 item 1 done: `FEAT_HOLO_TICKERS`,
  `FEAT_HOLO_SUBLINES`, `FEAT_HOLO_WIRES` and the nine `FEAT_MOTIF_*` rule-motif switches are in
  `src/features.ts` (all true); `atlas.ts`, `pack.ts` and `index.ts` import them and the local
  consts are gone (their one-line descriptions moved into a comment in `atlas.ts`). No GLSL used
  them. `npm run size -- holo`, run one after another: all on 8,442 (8,442 before the change);
  `--off FEAT_HOLO_WIRES` 7,308 (saves 1,134, the plan's 1,134 with the glow); `--off
  FEAT_HOLO_TICKERS` 7,856 (586); `--off FEAT_MOTIF_SKYLINE` 8,354 (88, the plan's isolated 88);
  `--off FEAT_HOLO_SUBLINES` 8,184 (258). `tests/holo` 20 of 20.
- [x] 2026-12-06 (maintenance pass) Section 11 item 2: `gl.ts` now creates and resizes textures
  on its scratch unit 7 (T00's plan). The per-draw atlas bind stays: the wire draw binds its mesh
  on unit 3 every frame, so the panels must bind the atlas again whatever `gl.ts` does; removing it
  would need the wires on another unit. Only the comment in `draw()` changed.

- [x] 2026-12-07 21:05 (orchestrator, after the release, on the operator's word) **The Easter
  egg: a billboard for Claude on a single panel of each city.** The operator: "I don't know if we
  have the budget left in the file size, but I would like to add one Easter egg. A single
  billboard for Claude. The billboard should only appear once in the city."
  - **What is drawn.** A wide advert in the grammar: the burst motif on the left as a
    twelve-pointed spark in the panel's first ink, the wordmark CLAUDE, the subline BUILT THIS
    CITY (`L1b|WCLAUDE|sBUILT THIS CITY`). The words and the spark are the orchestrator's choice,
    shown to the operator with a picture.
  - **Where.** The atlas has no spare cell, so with three stations on air (the release) the egg
    takes the last wide cell (15): the two stand-in adverts are now KIRO NOODLE BAR in cell 5 and
    the egg in cell 15, and the nine adverts between them moved up one cell. The wide NOVA COLA
    stand-in is gone; NOVA COLA keeps its tall advert and its ticker item. `pack.ts` runs the wide
    round robin over cells 0 to 14 and gives cell 15 to one panel: the first wide panel in site
    order that is 80 m or wider (keep key 0, so every tier draws it) with its middle 150 m up or
    more (clear of a plaza's wire solid). That panel never wipes, and no panel has cell 15 as its
    second advert. Seed 1984: the megaboard at (5360, 314, 80), 114 x 42 m, whose ink happens to
    be orange. With five stations on air nothing changes from the release: sixteen adverts in the
    round robin, the released cell order, no egg.
  - **Bytes: the file is 65,268, 268 under the cap; the release was 65,492.** Measured one build
    after another: the egg alone +16 (65,508). Then, from review round 9's finding 4 and round
    10's finding 3, text and code that three stations never use stopped shipping: the stand-in is
    chosen when the program is built, not when the atlas is drawn (the fourth and fifth stations'
    billboard copy, the `~` split, the station count: 65,428), and the chequered floor, the
    lasers and the fluted columns are built only with `FEAT_STATIONS5` (65,268). Not a pixel
    moved in either configuration: the atlas's PNG hash at 2048 and at 1024 is the same before and
    after those two steps, and with five stations it equals the released commit's.
  - **Frame cost: none.** The same panels, records and draws; one panel shows another cell.
  - **Proofs.** `tests/holo` 27 of 27 (`egg.test.ts` is new: it mocks `FEAT_STATIONS5` off,
    since the unit tests otherwise run with every switch on; each assertion was seen failing: on
    the unchanged code, with the second qualifying panel chosen, and with the rule at 180 and at
    200 m). About 1,900 cities packed (seeds 1 to 1,500 and 400 others): each has exactly one egg.
    `npm run gate`: GATE OK, 65,268 bytes. The packed pipeline against the sources at three
    views of the egg, software rasteriser: identical pairs at all three (one of three runs gave
    130 and 163 pixels one level apart at two views, the two-state picture AGENTS.md describes;
    the runs before and after were identical). Pictures looked at: `shots/EGG/` (seed 1984 from
    below, in front and close, on High, Medium and Low; seeds 7 and 42; the atlas).
  - **Review.** Codex (`gpt-6.2-astra`), rounds 9, 10 and 11 (`docs/RUN_LOG.md`, Reviews): no
    defect in the assignment; the findings were a seed with no panel at the first height rule of
    200 m (now 150), five-station cells that had moved (put back), dead text and code (taken
    out), and tests that could not fail (tightened).
  - **Not verified.** The egg on the operator's phone (the 1024 atlas, the phone's fonts); a city
    with no qualifying panel was not found, and such a city would have no egg; the smoke and
    input runs of this tree are in the run log's row, not here.
  - **Released** as version 1.1.0 on 2026-12-08, on the operator's "Go ahead and release it"
    (`plans/T17-release.md`, Progress).

## 9. Surprises and discoveries

- 2026-12-06 **The grammar itself, not the copy or the pictures, is most of the generator's
  bytes**: about 2,800 of 4,722 (isolated). The plan's 1,250 for "type, layouts, rule motifs,
  strips" was about half of what a line-column layout, eleven line styles, thirteen rule motifs, a
  path interpreter and the strip measurer cost. Micro-compaction (a font helper, bulbs as a dashed
  stroke, triangles from `poly`, a shorter path format) saved 67 bytes: the size is in the shape of
  the program, not its spelling.
- 2026-12-06 The copy alone deflates to 831 bytes (1,392 characters, 24 adverts and 4 strips),
  against the 500 the plan gave it.
- 2026-12-06 Drawing at 1024 is barely faster than at 2048 (97 against 101 ms): the cost is per
  operation (fonts, text layout, path fills), not per pixel. Slowed 4x it is 0.56 to 0.61 s of the
  3 s start-up allowance. The original's 63 to 75 ms was its own measurement on the same machine.
- 2026-12-06 `canvasTex` uploads linear RGBA8 (the original decoded sRGB); dim inks are written at
  the original's decoded levels (D3).

- 2026-12-06 **A texture bound once in `init` does not stay bound.** `gl.ts`'s `texParams` (used
  by `tex`, `canvasTex`, `floatTex` and `target`) binds the new texture to whatever unit is active,
  and `bindTex` leaves its unit active. The atlas bound to unit 3 at the end of `init` was replaced
  by this layer's own record texture (`addSet` -> `floatTex`) a few lines later: panels drew black
  alone and garbage over the probe. Any later allocation (a resize's `target()`) can do the same to
  any unit. Worked round by binding the atlas at every draw (two GL calls a frame). Reported to the
  orchestrator for T00 (section 11).
- 2026-12-06 The panels cost more than the plan guessed: M2 (records, set, two programs, the
  image) 1,230 bytes against 850 + 300; M3 482; tickers 632 against 400.
- 2026-12-06 The generic per-kind loop (panels and tickers in one pass) cost about 130 bytes over
  the panels-only loop when tickers are off; with tickers on it is the cheaper form.
- 2026-12-06 Pictures: the original's `shots/T09/mega.png` predates its own reference views; the
  live `npm run compare` was the one to trust (it matched).

- 2026-12-06 (third executor) **The wire solids' bytes are mostly fixed cost, not table.** First
  build 1,244 whole-app with the glow (8,570 against 7,326 with `FEAT_HOLO_WIRES` off). Isolated
  (`.tmp/T10/measure.mjs` for the JavaScript, `.tmp/T10/glsz.mjs` for the shader with common,
  panel and ticker as context): the lathe builder about 240, the table of calls about 390, the
  shader about 610. Four compactions kept (D16 to D18) brought the solids to 1,070 and the glow
  to 64 (final run, section 8); the table encoded as one printable string (one character a parameter, `.tmp/T10/table.mjs`)
  saved 5 bytes (624 against 629 isolated) and was dropped: decimal numbers deflate about as well
  as high-entropy characters. A loop for the gyroscope's hoops saved nothing either.
- 2026-12-06 My first tilt turned the opposite way to the original's `holo_rotX` (`q.yz *= m`
  with this build's `turn()` matrix rotates by minus the angle): the torus showed face-on where the
  original's is edge-on, the globe's ring edge-on (`shots/T10/w_torus.png`, `w_globe.png` before
  the fix). With `turn(-tilt)` every shape stands in the original's pose at `t = 12`.
- 2026-12-06 The phone-shaped frame (672 x 1497 at the `plaza` camera) does not contain the
  plaza's solid at all (`shots/T10/fill_plaza_phone.png`): the views of section 6 measure the
  panels' fill much more than the wires'.
- 2026-12-06 **T01's overdraw runner, two defects** (tools/ref/measure/glwrap.js, read-only here;
  section 11 item 3): (1) it reads a target as float only when its format name matches
  `/16F|32F|f16|f32/`, so this build's `R11G11B10F` mirror target reads back with GL error 1282
  and counts 0 (`.tmp/T10/fill.json`, segment `fb2 R11G11B10F 1282`); this build's mirror fill
  cannot be measured with it. (2) Its fragment rewrite renames the first `void main()` text it
  finds, so a program whose source holds several (`src/ground/lamp.glsl` has three) fails to
  compile in overdraw mode ("'main' : function already has a body", composed line 366); it fails
  the same way with and without the hologram layer, so the hologram difference stands.
- 2026-12-06 WebKit fills each gradient wordmark in one flat colour where Chromium and Firefox
  blend from one ink to the other or to white-hot: OBSIDIAN all cyan, 101.5 all magenta, HYPERLINE
  all white (`shots/T10/webkit_wordmark_atlas.png`, the M1 atlas dumps, Chromium left, WebKit
  right; in the city, faintly, `shots/T10/webkit_wordmark.png`). Recorded as a known difference
  of the canvas engine; nothing here changes it.
- 2026-12-06 (maintenance pass, T00's executor; **defect in this layer, not fixed: not this pass's
  to change**) `drawAtlas` calls `canvas.getContext('2d', { willReadFrequently: true })`. Terser set
  C (`booleans_as_integers`), which the build picks, writes it `{willReadFrequently:1}`
  (`dist/app.js`), and Chromium 156 rejects it: "Failed to read the 'willReadFrequently' property
  from 'CanvasContextCreationAttributesModule': The provided value '1' is not a valid enum value of
  type CanvasWillReadFrequently". `npm run verify`'s packed page threw this in init and never drew
  (the whole-app timeouts of wave 2). The unminified harness does not throw, which is why every shot
  and compare looked right. Only the DEV atlas preview reads pixels back (with its own context), so
  the option can go: `canvas.getContext('2d')!`. With exactly that change in a scratch copy of the
  tree, the whole-app verify ran clean (T00's plan, section 8).
- 2026-12-06 (orchestrator) **Fixed as proposed:** `drawAtlas` now calls `canvas.getContext('2d')!`.
  After it: `npm run gate` GATE OK on the real tree (the first whole-app pass; 65,460 bytes) and
  `npm run smoke` SMOKE OK in Chromium, Firefox and WebKit; the plaza pair beside the original
  re-rendered with the similarity unchanged at 98.0. The lesson (a `true` in an options bag ships as `1`, which an API that
  takes an enumeration there refuses) is carried to `AGENTS.md`.

- 2026-12-07 **The release shipped text and code for the two stations that are off.** The
  stand-in mechanism chose between a station's billboard and its stand-in when the atlas was
  drawn, so both copies shipped; and the chequered floor, the lasers and the fluted columns, used
  by those two billboards only, shipped behind switches that were on: 240 bytes, out of which
  the egg's 16 were paid. The squeeze's switch-by-switch measurements could not see it: each of
  those switches did save bytes when turned off. Found by the reviewer, not by the author.
- 2026-12-07 **A height rule that held for about 600 sampled seeds failed at seed 646.** The first
  rule (200 m) was checked on seeds drawn by a formula; the reviewer tried consecutive ones.
  Seeds 1 to 1,500 have two cities with no large panel at 200 m and none without one at 150 m.

## 10. Decision log

- D1 2026-12-06 Section 4 amended to the files as built (the "As built" paragraph); every need it
  listed from T00 exists, so section 11 stays empty.
- D2 2026-12-06 Ad assignment keeps the original's formulas over the float32 site seeds T02
  provides; a seed within 2^-24 of a multiple of 2^-16 can give a different second advert or wipe
  than the original (about 1 site in 500). Not worth a contract change.
- D3 2026-12-06 Inks are written for a linear upload: full inks at 1.0, the original's 75% fill as
  `#800` (0.53, its decoded value) and its 50% fill as `#380000`-style 0.22.
- D4 2026-12-06 The grammar is a **column of lines**, not fixed layouts: each advert has a layout
  for its side motif (L left, R right, B backdrop, N none), an ink pattern (which of the three inks
  is primary), and lines in eleven styles (W wordmark, O outlined, F frequency with FM tag, V
  stacked letter, s tracked subline, w small white-hot line, B badge, G glyph run, - gradient rule,
  D FM dial, @ a row of motifs), weighted and fitted to the text area; type is squeezed to width
  by `fillText`'s own maxWidth. Tall banners and the "text over a motif row" layouts are the same
  column. This replaced the plan's four fixed wide layouts because it also covers tall cells and
  the station family with no extra code.
- D5 2026-12-06 Station billboards are ordinary adverts whose words are `%df` fields of
  `STATION_TABLE` (station d, field f); the two stations past the third carry a stand-in advert
  after `~` (NOVA COLA, KIRO NOODLE BAR), used when `FEAT_STATIONS5` is off. The news strip's
  "OBSIDIAN 93.3 FM" is `%11 %10 FM`.
- D6 2026-12-06 Bespoke motifs are SVG path strings drawn with `Path2D` in a 100-unit box, each
  segment led by its paint (fill or stroke, ink A, B, white-hot, black, or an A-to-white gradient);
  a switched-off motif is its one-character fallback rule motif (planet and eye to rings, can and
  bolt to burst, car to speed lines, cassette to chevrons, bowl to glyphs, palm to nothing, since
  it always stands on a sun). The shard and the columns use the same format and have no switch
  (station family).
- D7 2026-12-06 New invented words, checked by eye against the no-real-brand rule: the stand-in
  lines "SINCE 2088", "NEW", "HOT", "OPEN 25 HRS" (the last from the original's tall cell). A first
  draft's "TASTE THE NEON" was replaced: it echoes a real confectioner's slogan.

- 2026-12-06 19:20 (orchestrator) **Ruling on the M1 budget block: continue, budget 7,000,
  provisional, with everything optional behind switches.** Reasons and conditions:
  - The advert panels with their art are a `signature` feature (R3) and the generator already
    shows the original's advert in the original's cell. That is worth more than the 2,640 the
    plan guessed for it.
  - The whole build is running a few thousand bytes over the cap before cuts (mid-wave size
    table, 19:15: 59,734 bytes with the app shell, the governor and this layer's panels still to
    come). The cap is hard and the squeeze (T16) will turn switches off in R4's order: menu
    extras, the radio, then `subtle` picture features. So **this layer must be cuttable in fine
    steps**: every bespoke motif (already), every single-use rule motif, the sublines of the
    copy, the tickers, the wire solids and their stage each sit behind a switch whose cost is
    measured and written in this plan. Missing switch names are a contract change request; use a
    local `const` until granted.
  - Before M2, spend one bounded pass (at most an hour of work) on the generator's core, the
    2,800 bytes that are neither copy, paths nor motifs: fewer layouts or ink patterns if two
    look alike in the dump, shared drawing calls, tables as strings. Keep a change only if
    `npm run size -- holo` drops and the atlas dump beside the original's still shows the same
    advert in every cell. Record what was tried.
  - Then M2 (panels: the signature), M3 (the treatment that makes a quad read as a hologram),
    M4 tickers, then wire solids, M5 subtle features last. Measure after each. If the layer
    passes 7,000 with `signature` and `supporting` features in, stop adding and report the
    numbers: do not cut the panels' art to make room for subtle features.
  - Start-up cost matters on a phone: the atlas took about 100 ms to draw here and about 600 ms
    with the CPU slowed four times. Nothing may make that worse; say what it is at the end.
  Design D-19.

- D8 2026-12-06 Generator core pass (ruling). Tried: merging the stacked letter `V` into the
  wordmark case (+4 bytes, dropped); a switch for the nested triangles (saves 0: they share the
  rings' loop; dropped). Kept: ten local switches (GRID, SKYLINE, BULBS, CHECKER, LASERS, BARS,
  HALFTONE, MOON, SPEED rule motifs; SUBLINES for the copy's taglines), each free when on (terser
  folds `if (true)` and the `(T ? '...' : '')` concatenations: 4,722 isolated before and after).
  A rule motif switched off draws nothing; the advert keeps its words and other motifs. The core's
  shape was left alone: the M1 executor's compaction already showed its bytes are structure.
- D9 2026-12-06 Plaza's billboard ink pattern 1 -> 0, after the station camera beside the
  original's picture: its columns and wordmark are now ink A (cyan there), as the original's. Same
  advert, same cell.
- D10 2026-12-06 Panels and tickers sample with `texture()`, not `textureGrad`: the coordinates'
  derivatives are continuous over the image (the margin is masked with `step`, not clamped), and
  the only seam, where the wipe changes the rectangle within a 2 x 2 quad, is under the wipe's
  bright edge. Saved part of 18 bytes with D11.
- D11 2026-12-06 Records: panels 4 texels (x y z seed; w h yaw key; ink A, ink B, wipe laps, wipe
  style; ad A, ad B), tickers 3 (x y z seed; w h d key; ink A, ink B, repeats, laps): the common
  first ten floats are packed by one line. A ticker's strip is its record id mod 4 in the shader,
  its ring corners a formula, not two tables.
- D12 2026-12-06 Ads and inks are assigned as the original does at density 1 (High) for every
  tier; at Medium and Low the original re-ran its round robin over the kept panels, so the same
  panel could show another advert there. Here a lower tier shows a subset of High's panels with
  High's adverts (tiers change live with no upload).
- D13 2026-12-06 The fan's streak is two sines, not the original's noise (four hashes a pixel on
  the layer's largest area). The `FAR` program differs only by vertex count (no fan); scanlines
  stay in it (they fade to their average by themselves past 2 pixels a line).
- D14 2026-12-06 The atlas is bound at every draw (section 9).
- D15 2026-12-06 **Stopped adding at 7,286 bytes with tickers in** (ruling: "if the layer passes
  7,000 with signature and supporting features in, stop adding and report"). Not built: wire
  solids and their stage, glitch, fringe, rolling bar, bob/sway/lean. The squeeze can buy the
  layer back under 7,000 without touching the panels' art: tickers off (632), or taglines off (286),
  or the eight bespoke motifs (620) or the single-use rule motifs (788 with the taglines).

- 2026-12-06 (orchestrator; the commit time is the true time) **Second ruling: build the wire
  holograms; do not build the subtle features.** The layer is at 7,300 with panels, their
  treatment and the tickers in.
  - **HOLO-12, the wire holograms over the plazas, are built** (behind `FEAT_HOLO_WIRES`, cost
    measured). They are a `supporting` feature that the design's first section names, and the
    plaza view shows them missing. Supporting features rank above every `subtle` rung in the
    build, so room for them is found at the squeeze by turning subtle switches off elsewhere.
    Budget 8,200, provisional: stop and report if the wire solids alone pass 900.
  - **HOLO-13 (the wire stage) only as far as it is nearly free**: the inner glow if it reuses the
    wire program; no cone, no floor rings unless they cost under 100 bytes together.
  - **M5's subtle features are not built**: glitch bands (HOLO-04), colour fringing (HOLO-05),
    the rolling bar (HOLO-07), bob, sway and lean (HOLO-10). They would be the first picture
    rungs to go, and the build is over the cap before cuts. Enter each in the fidelity table as
    cut, with the reason and the planner's byte estimate, marked as an estimate.
  - Finish the checks the last pass left: the fill measurement of section 6, Midnight and Miami
    pictures, the Velvet, Starport and Obsidian station cameras. WebKit drawing the wordmark
    gradient without its white-hot end goes in the plan as a known difference with a picture.
  - The switch names requested in section 11 are granted; the orchestrator has them added to
    `src/features.ts` after this wave, with `FEAT_HOLO_WIRES`. Keep the local consts until then.
  Design D-23.

- D16 2026-12-06 (third executor) **The wire mesh is a float texture, not a vertex buffer.**
  `setMesh` would hand every visible solid the whole mesh (about 4,000 vertices, the other five
  shapes collapsed in the vertex shader). Here shape s fills vertices `s * 744` onwards of an
  RGBA32F texture (`floatTex`, 1024 x 14, 3 texels a vertex; the rest of each stride is zeros,
  which are degenerate triangles), the record carries the shape, and a solid draws 744 vertices
  (+ 6 for its glow) that fetch from `s * 744 + gl_VertexID`. A sixth of the vertex work; the
  texture goes on unit 3 for the wire draw and the next draw binds the atlas again (it already
  does, D14). Unit 3 is only this layer's (no other shader samples `T3`). Bytes: about the same as
  `setMesh` plus attributes [I: not built both ways].
- D17 2026-12-06 **Lines from lathe grid coordinates, not barycentric codes.** Each vertex carries
  (upright / every, row, upright - row on the twisted lathes, else 0.5); the fragment shader draws a
  line where one of them is whole. Rows, every k-th upright and the icosahedra's diagonals come out
  of that; a quad's other diagonal never does (tested). Saved 37 bytes of JavaScript for 5 of GLSL.
  Pole meridians are drawn on one side of the edge only (they were with the barycentric codes too:
  the apex triangle's second edge is its diagonal).
- D18 2026-12-06 **One lathe primitive with 12 parameters**: sides, rows, a profile (a line from
  (cx, cy) by (ax, ay), or an arc of 1 or 2 half-turns of an ellipse), every k-th upright (-1: each
  row turned half a side and the diagonals drawn, the icosahedra), ink plus face fill, spin laps,
  tilt, precession laps. Changes against the original, for bytes: the face fill is also the part's
  extra gain (1 + fill: the original's inner parts were both fuller and brighter, 1.15 to 1.3; here
  1.16 to 1.4, and the ring stack's rings 1.22 where the original's were 1); no per-part phase
  offset (the original's rings and hoops started 0.13 and 0.21 of a turn apart; here together);
  laps written as numbers (the original's seconds rounded the same way); the pyramids' base
  outlines are their bottom rows (the separate base quads cost two lathes); a line profile starts
  half a side round so the pyramids' corners lie on the diagonals as the original's do. The
  subdivided icosphere is a 10-sided twisted lathe of 5 rows: 80 faces and 120 edges like the
  original's, but 10-valent at the poles where the original's vertices are all 5- or 6-valent.
  Segment counts cut as the plan said, a little further to fit the 744 stride: torus 16 x 7, globe
  16 x 6, globe ring 24 (ticks every 2), rings 16 (every 2), hoops 36 (every 3). The globe's moon
  (an offset octahedron 0.07 r across) is not drawn: a lathe has no offset.
- D19 2026-12-06 **The inner glow is HOLO-13's only part, behind `FEAT_HOLO_STAGE`** (the existing
  switch in `src/features.ts`). It reuses the wire program (6 more vertices a solid) but cost 123
  bytes isolated, 64 whole-app: not free, so it is switchable. The cone and the floor rings are not
  built: the rings would be two more lathes plus a vertex rule to set them on the plaza floor,
  unturned and unbobbed, and the cone a third lathe with its own fragment branch (a streak and a
  `pow`); together well over the 100 bytes the ruling allows [I: not built or measured].
- D20 2026-12-06 **Stopped at the stop line.** The wire solids alone measure 1,070 bytes against
  the ruling's 900, after the compactions of D16 to D18 (section 9). What is left to cut costs
  fidelity: isolated, the face raster lines 29, the sweep 29, bob 13, precession 13, flicker 10,
  the four inner cores 59 together. Nothing more was added; the wires stay on behind the local
  `FEAT_HOLO_WIRES` for the orchestrator to decide (section 12).
- D21 2026-12-06 Wire solids are not mirrored: in the `plaza` pair the original's floor shows its
  cone and floor ring, not a visible reflection of the solid (`shots/T10/floor_orig.png`,
  `floor_mine.png`).

- 2026-12-06 (orchestrator, closing the task; the commit time is the true time) **Third ruling:
  the wire solids stay, at 1,070 bytes; budget 8,450, provisional; plan set `done`.** The
  executor stopped at the 900 line as told, after four compactions. The orchestrator opened the
  plaza pair: the solid stands where the original's does, the same size, pose and colours, and it
  is the centre of that view. It is a `supporting` feature named in the design's first section,
  so it outranks every `subtle` rung; room for it is found at the squeeze (T16), where this
  layer's own rungs are the glow (64), the wipe (138), the taglines (258), the tickers (586) and
  the eight motifs (618 together). The cone and the bright floor ring under the solid are not
  built (entered as cut in the fidelity table). The orchestrator re-ran `check:task -- T10`
  (PASS, 20 tests). Open, not blocking: the fill of this build's own mirror pass and a phone
  frame with a wire solid in view (T14 measures both); the two defects reported in T01's
  overdraw runner go to T01 in the maintenance pass. Design D-26.

- D22 2026-12-07 **The egg takes a stand-in's cell and one panel, not a seventeenth cell.** The
  atlas is full; a taller texture would change every shader's atlas arithmetic. A cell that is
  in nobody's round robin costs one comparison in the packer.
- D23 2026-12-07 **Which panel: the first wide one 80 m or wider and 150 m up.** 80 m is the
  packer's own line for "kept on every tier", so the egg is there on a phone. The first such
  panel of seed 1984 stands behind a plaza's wire solid and its beam at 66 m; from 150 m up a
  panel's lower edge clears the solid. A fallback for a city with no such panel was not built
  (a second pass, shipped bytes): none was found in about 1,900 seeds.
- D24 2026-12-07 **The burst is a twelve-pointed spark with three stations on air** (`poly` with
  12 points and 0.36 in place of 16 and 0.62). As shipped the egg is the burst's only user; with
  five stations it is the original's burst again, on the fourth station's billboard.
- D25 2026-12-07 **New words, by the operator's exception to the invented-words rule:** CLAUDE,
  BUILT THIS CITY. No logo is drawn.
- D26 2026-12-07 **Two empty `case` labels stay in the minified atlas** (round 11, finding 3:
  `case"x":case"z":break;`). Reordering the cases would remove them; with 268 bytes of room it
  was not worth another gate and review.

## 11. Contract change requests

1. **Switch names for `src/features.ts`** (T16 owns it; additive). Until granted, these are local
   `const`s in this layer's files and `npm run size -- holo --off` cannot reach them; they were
   measured by flipping the const (section 8 evidence). Add under `// holograms (T10)`:

   ```
   export const FEAT_HOLO_TICKERS = true;   // HOLO-14 ticker rings (632 bytes)
   export const FEAT_HOLO_SUBLINES = true;  // the copy's taglines (286)
   export const FEAT_MOTIF_GRID = true;     // rule motifs used by one advert each (isolated bytes):
   export const FEAT_MOTIF_SKYLINE = true;  //   grid 39, skyline 88, bulbs 60, checker 95, lasers 26,
   export const FEAT_MOTIF_BULBS = true;    //   bars 56, halftone 46, moon 28, speed lines 25
   export const FEAT_MOTIF_CHECKER = true;
   export const FEAT_MOTIF_LASERS = true;
   export const FEAT_MOTIF_BARS = true;
   export const FEAT_MOTIF_HALFTONE = true;
   export const FEAT_MOTIF_MOON = true;
   export const FEAT_MOTIF_SPEED = true;
   ```

   When granted, T10 replaces the local consts in `src/holo/atlas.ts` and `src/holo/pack.ts` with
   imports from `../features` (a two-line change each).

   **Granted** by the orchestrator's second ruling, to be added after this wave together with (third
   executor, 2026-12-06; the solids are now built, local const in `src/holo/pack.ts`):

   ```
   export const FEAT_HOLO_WIRES = true;     // HOLO-12 wire solids over the plazas (1,070 bytes; 1,134 with the glow)
   ```

   `FEAT_HOLO_STAGE` (already in `src/features.ts`) now switches HOLO-13's inner glow.

   **Done** 2026-12-06 in the maintenance pass (section 8).
2. **Defect report for T00, `src/gl.ts`** (not a request to change a contract): `texParams` binds
   to the active unit, so creating or resizing any texture replaces whatever a layer bound on the
   last unit `bindTex` touched (section 9). Either bind on a scratch unit inside `texParams`
   (`gl.activeTexture(33984 + 7)` first; unit 7 is post's, so another spare) or document that
   layers bind at every draw. T10 binds at every draw and needs nothing. (Third executor: the
   workaround is kept; the wire draw binds its mesh texture on unit 3 the same way.) **Fixed** in
   `gl.ts` 2026-12-06 (scratch unit 7; T00's plan, section 8).
3. **Defect report for T01, `tools/ref/measure/glwrap.js`** (overdraw mode; evidence in section 9):
   (a) the float test `/16F|32F|f16|f32/` misses `R11G11B10F`, so this build's mirror target reads
   back with GL error 1282 and counts 0 blended fragments; adding `11F` (or testing the internal
   format) would fix it. (b) `odRewrite` renames the first `void main()` text in the source, so a
   program whose one source holds several mains under `#ifdef`s (`src/ground/lamp.glsl`) fails to
   compile while measuring. T10 measured round both and needs nothing. **Both fixed** 2026-12-06
   in `tools/ref/measure/glwrap.js` (T01's plan, section 8).

## 12. Outcomes and retrospective

**After the release, 2026-12-07: the Easter egg.** One advert on one panel of each city, at no
frame cost, with the file 224 bytes smaller than the release (65,268; Progress has the
measurements). Fidelity: a second deliberate difference from the original (`docs/FIDELITY.md`);
the wide NOVA COLA stand-in is no longer on show. Not verified: a phone.

**Third executor, 2026-12-06: wire holograms built, stopped at the ruling's 900-byte line; plan
left `in-progress`, waiting on the orchestrator's decision about the wires' bytes.**

Result against Purpose: the large wire holograms now turn over the plazas: the six shapes, at the
original's places, sizes, heights, inks and poses at the same time, with their glow; side by side
(`shots/T10/cmp_plaza.png`, `w_*.png`) the solids read as the original's, coarser in segments.
Still missing against Purpose: the stage's projector cone and floor rings (HOLO-13, cut, D19), and
the panels' subtle treatments (glitch, fringe, rolling bar, bob and sway: cut by the second ruling).

Bytes (whole app, marginal, final run): **8,442 with every switch on, against the provisional
8,200 (over by 242)**. The wire solids alone 1,070 against the ruling's stop line of 900; their
glow 64. Ways back under 8,200 without touching the panels' art: the glow (64) and the taglines
(258) together; or the tickers (586); or the wires (1,134 with the glow). Every switch off: 5,182.
What the remaining 170 bytes over the line would cost to find inside the wires (isolated, section
9): the face raster lines 29, the sweep 29, bob 13, precession 13, flicker 10, the four inner
cores 59: each a visible part of HOLO-12.

Frame cost: main pass 4 draws (far panels, near panels, tickers, wires; a draw with an empty list
is skipped), mirror 1. The wires add 750 vertices per listed solid (11 of 57 listed at `plaza`:
8,250 of that view's 11,202 hologram vertices); fragment work is a line distance, a sweep, a raster
pulse and the fog per pixel, no texture read (the mesh is fetched per vertex). Fill at the phone's
Medium target: hologram blended fragments 0.0000 to 0.0033 per scene pixel, mean 0.0017 (budget
0.25, none over 0.6: met); 86% of the original's scene pass, about 60% of the original's scene plus
mirror (target 60%: met only if this build's own mirror share is near zero, which the tool cannot
read, section 9).

Checks run (section 8): check:task PASS; 20 unit tests, each new one seen failing; plaza and the
five other shapes beside the original; station cameras Velvet, Starport, Obsidian (Sunset), Velvet
at Midnight and Starport at Miami beside the original; `high` at Midnight and Miami; the turning
sequence; the loop seam (`shots/T10/wseam.png`: the same pose either side; the sweep jumps, as the
panels' scanlines do: it runs on seconds); Firefox, WebKit, SwiftShader.

Not verified: any phone (fonts, mediump, the 1024 atlas in a panel); this build's mirror-pass fill
(the tool cannot read the R11G11B10F target); the fill of views that frame a wire solid on the
phone (none of the six plan views does); bytes of the setMesh alternative to D16 (not built); the
cone and floor rings' cost (estimate only); timings of any kind (the machine was shared).

**Second executor, 2026-12-06: stopped at the ruling's 7,000 line, plan left `in-progress`.**

Result against Purpose: the floating advert panels are in, with their art, the hologram treatment,
the projector lamp and fan, the wipe, the five station billboards, and the ticker rings round the
megatowers; side by side with the original (canyon, mega, plaza station camera) the panels stand
in the same places, show the same advert family and read the same way. Missing against Purpose: the
wire holograms turning over the plazas (and their stage), and the subtle features (glitch, fringe,
rolling bar, bob and sway).

Bytes (whole app, marginal): 7,300 with every switch on, against the provisional 7,000. Every switch
off (wipe, tickers, the eight bespoke motifs, the ten local atlas switches): 5,124, the floor of
panels with their art. Each switch's cost is in section 8; the cheapest way back under 7,000
without touching the panels' art is the taglines (286) or the tickers (632).

Frame cost: 3 draw calls in the main pass (far panels, near panels, tickers), 1 in the mirror (near
panels, FAR program); about 3,400 to 3,600 vertices at the High views counted; one texture read a
pixel for panel images and ticker text, none for lamp and fan. Fans drawn only within 300 m.

Not verified: the fill budget of section 6 (blended fragments per target pixel with minus without
the layer; not measured); the Midnight and Miami pictures; Velvet, Starport and Obsidian station
cameras (only Plaza's was compared); any phone (the 1024 atlas was timed, not looked at in a
panel); the panels' look on a phone's own fonts.

First executor: stopped at M1, `blocked` on a budget decision that is the orchestrator's (section 5's gate rule).

**The numbers.** The generator and its upload measure 4,802 marginal packed bytes with every
switch on, about 4,150 with the eight bespoke motifs off; the plan's gate was 2,640 and its stop line
2,000; the whole layer's budget is 5,400. The planner's estimate for everything after M1 (panel
GLSL and JS, wires, tickers, init and draws) was about 2,500 [I, not measured]. So the layer as
designed would be about 7,300 with every switch on [I], and about 5,500 to 6,000 with the whole
"first to go" list cut [I].

**Options, for the orchestrator** (bytes are this run's measurements unless marked [I]):

1. Raise T10's budget to about 7,300 [I], paid as R4 orders it (menu extras, then the radio)
   before any picture feature. The atlas then keeps every advert kind, the station family and the
   bespoke motifs.
2. Keep 5,400 and cut the generator: the eight bespoke motifs (648), then the nine single-use rule
   motifs (528 together, each 30 to 100), then copy (sublines; up to about 300 [I]). The generator
   would land near 3,300 [I], leaving about 2,100 for panels, wires and tickers, which is less than
   the 2,500 estimated [I], so wires or the wire stage would go too.
3. A mix: a budget near 6,500 [I] with the bespoke motifs kept and the single-use rule motifs cut.

What was not verified: anything drawn in the city (no panel exists yet); legibility at 300 m;
the atlas on a phone's own fonts; the 1024 atlas's look in a panel.
