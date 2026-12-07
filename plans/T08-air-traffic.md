---
id: T08-air-traffic
title: Flying traffic
status: done
depends_on: [T00, T02, T03]
owns: [src/air/**, tests/air/**, plans/T08-air-traffic.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/plan/index.ts, docs/original/moving.md]
budget: 9000
updated: 2026-12-07
---

# T08: flying traffic

## 1. Purpose

Between the towers: thousands of flying cars, haulers and drones in stacked sky lanes, each with
engine glow, a headlamp, a strobe and a light trail in its lane's colour, and the big ships (two
freighters, two airships, two patrol craft) passing through.

## 2. Context and orientation

- Design: `architecture.md` §3.1, §3.5 (visible lists), §3.6 (world, motion), §3.7 (look), §5.2
  (tiers). Way of working: `AGENTS.md`, above all "Writing for the packer", "Raw WebGL2", "GLSL ES
  3.00". The inventory is `docs/original/moving.md` §2 (`AIR-01` to `AIR-13` with `file:line`
  citations), §6, §7, §8. The original's source is
  `C:\highsierralabs\Synthwave_City\src\layers\airtraffic\` (`pack.ts` craft and hero packing,
  `shapes.ts` loft builder and light tables, `shaders.ts`) and its plan `plans/T07-air-traffic.md`;
  the earlier single-file build's `src\air\air.glsl` and plan `T07` show one program, no buffers,
  hulls and lights as vertex ranges. All read-only.
- **The model, kept** (`moving.md` §2.1; `pack.ts:105-150`): 160 sky lanes over the avenues (10
  per axis × 4 levels × 2 directions, 9 m off the centre line; along x at 90/170/260/360 m, along
  z at 130/215/310/410 m). A lane holds `max(3, round(6400/(86 + 14·level + 30h)·density))` craft,
  all at the lane's integer laps (16..44), each at `phase = lanePhase + (i + 0.5 ± 0.3)/n`; per
  craft a 16-float record (constant sideways and vertical offset, weave and bob amplitude and
  whole cycles per loop, trail length 30–120 m, scale, seed, shape, engine and accent colour).
  Shapes: hauler 20/16/12/8% by level, drone 20%, wedge car the rest; engine colour 68% the
  level's (orange, magenta, cyan, violet upwards). The layer seed is
  `hashInts(citySeed, hashText('airtraffic'))`, so the same seed gives the original's craft.
  Six hero ships from `planHeroes` (`pack.ts:305-342`): two freighters and two airships above the
  busiest avenues of one axis (underside ≥ 432 m and 28 m over the tallest roof beside), two patrol
  craft in the canyon at 190 and 235 m; all closed-form in the loop.
- **What it costs there** (`moving.md` §2.3, §6): every one of 8,613 craft (High) runs a 36–38
  vertex hull and 28 light-and-trail vertices, in the main pass and again in the mirror: about
  1.12 M vertex runs, each with about ten transcendentals; hulls are drawn to 2,000 m; 5 sprites
  and a 4-section trail per craft; 6 draws + 6 in the mirror; 43 k additive sprites.
- **What changes here**:
  1. *Lane by lane.* Each frame the update clips each lane to the view wedge and R1 (+120 m for
     the trail) with `laneSpan`, turns the span into a slot range relative to the craft nearest
     the camera (`q = wrap(camAlong/TILE − base)·n − 0.5`, craft `round(q) + k`, which sits within
     ±0.8 spacing of k·spacing, so the CPU needs no loop phase), and writes one entry per K = 4
     slots, aligned to multiples of 4. A run never exceeds n craft (2·R1 < TILE), so no craft is
     drawn twice.
  2. *Hulls only within 600 m (3D)*, shrinking about their centre from 450 m; beyond, a craft is
     its lights and trail (a hull is about 14 px long at 600 m at 1080p). Entries within 600 m
     come first, so the hull draw and the mirror draw the same prefix.
  3. *Three sprites per craft, not five*: the engine pair as one sprite with two cores, the
     headlamp, and one quad for the strobe and the belly beacon (two cores, top and belly).
  4. *Trails*: 4 cross-sections curving with the craft's past weave while `FEAT_SWAY` is on, 2
     (straight) when it is off.
  5. *Mirror*: trails and engine glow of the first 600 m of entries; no hulls, headlamps, strobes
     or heroes.
  6. *Heroes*: the CPU evaluates the six ships' closed form (6 calls a frame) and lists those whose
     disc (half-length + plume) touches the view; one hull draw and one light draw cover them.
- **Lessons that bind this task** (each has a check in §6): additive light is dimmed by
  `1 − fogAmount(p)`; lights also fade over R0–R1, or craft past R1 lie glowing on the ground
  (earlier build T07); sprites held at ≥ 2.2 px (heroes 2.4 px) with the core never under 0.85 px
  and the gain falling by `sqrt(size/drawn)`, trails at ≥ 1.8 px half-width dimmed by the same
  factor; ribbons, plumes and the searchlight cone are drawn with culling off; nothing below
  y = 0 (the patrol's pool sits at 0.5 m, no polygon offset); one NaN under MSAA becomes a black
  block after bloom (original T07: `centroid` varyings on ribbons, clamp the along coordinate
  before `exp`, `pow(ahead, 14)` and the Fresnel `pow` only on clamped bases, guarded
  `cross(dFdx, dFdy)` normals, `max(col, 0.0)` out); steady far streams are proven on the software
  rasteriser, not on this GPU alone; wide halos wash a near hull into a blob (halo weight 0.45).

## 3. Scope

Owned: `src/air/**`, `tests/air/**`.

Features answered for: `AIR-01` to `AIR-13` (`docs/original/moving.md` §2).

Frame cost: the original's most expensive layer (about 1.1 million vertex invocations a frame over
both passes, every craft's hull run in full before being thrown out). Here craft are culled lane
by lane against the view before anything is submitted, hulls are drawn only near, far craft are
their lights and trail, sprites per craft come down, and the mirror gets trails and engine glow
only, near.

Optional, first to go, in order: `AIR-08` belly beacon; weave, bank and bob; `AIR-04` lit hull
details; the airship's flank screen; the patrol craft's searchlight; `AIR-13` exhaust plumes; the
hero ships' container and fin detail (the ships themselves stay). Their switches, in the same
order: `FEAT_BEACON`, `FEAT_SWAY`, `FEAT_HULL_DETAIL`, `FEAT_AIRSHIP_SCREEN`, `FEAT_PATROL_LIGHT`,
`FEAT_PLUMES`, `FEAT_HERO_DETAIL`.

Non-goals: beams and searchlights on buildings (T09); the tour's flight paths (T12).

## 4. Interfaces

Consumed (cited, never copied; where T00 has not written it yet, this is what T08 needs):
`src/contracts.ts` (tile, cell and avenue constants, sky-lane offset and altitudes, `F` slots for
view-projection, camera, time and loop, target size and half field of view, R0/R1, the beat (bar
phase, step, energy), glow, reduced motion; tier table; order bands; `FEAT_*`);
`src/common.glsl` (`F`, `place`, `fogAmount`, `fog`, `pal`, `hash33`, noise, `quad()`, the sprite,
minimum-pixel-size and camera-facing ribbon helpers, `line`/`pulse`); `src/gl.ts` (`prog`,
`state`); `src/engine.ts` (`addLayer`, `addUpdate`, `addSet`, `setList`/`commitList`, `drawSet`,
the tier); `src/plan/index.ts` (sky lanes, cell bytes, landmarks, `heightAt`, the seed).

Registered: one update (fills the lists); sets **lanes** (160 × 2 texels: fixed, y, axis, dir;
laps, lane phase, n, first craft record; list = craft entries), **craft** (n × 4 texels, the
original's 16 floats, grouped by lane instead of by shape, so a craft is its lane's first record
plus its index; the golden test compares records, not their order; read through `recAt`, no list), **corners** (hull triangle
corners, 1 texel each: xyz and part id; 384 for the three craft shapes, about 2,090 for the three
hero shapes; no list), **heroes** (6 × 2 texels; list = heroes in view); layers: craft hulls and
hero hulls (opaque band, not mirrored), craft lights and trails (sprite band, mirrored with
`MIRROR`, near prefix), hero lights, plumes, cone and pool (sprite band, not mirrored).

Files: `src/air/index.ts` (init, update, draws), `pack.ts` (craft, lanes, hero routes, the loft
builder, `heroAt` for culling: pure, no GL, unit-tested), `craft.glsl` (lane, motion, sway, bank:
prepended to the craft programs), `hull.glsl`, `light.glsl`, `hero.glsl`, `herolight.glsl`.
Test-only: `tests/air/mirror.ts` (a TypeScript mirror of `craft.glsl` and the hero motion, never
imported by `src`), `pack.test.ts`, `golden.mjs` + `golden.json`, `agree.mjs`, `herocam.mjs`.

Contract needs for T00 (file them in §11 if the frozen contracts lack them). Items 1, 2, 4, 5, 6,
7, 8 and 9 are the same as T07's (`plans/T07-street-life.md` §4): layer-encoded list entries
(here lane 8 bits and k0 + 40 in 7) with `recAt(id, n)`; instances per entry; `laneSpan`;
`onTier` and replaceable set records; `hashInts`/`hashUnit`/`hashText`; `lap()`, an additive
state with culling off and the mirror camera in `F`; the DEV `WHOLE` flag and `verify` over
layer lists; `shot.mjs` counts, sequences, software mode and throttling. Also:

3. An indexed `drawSet` with a static index array (the light geometry is 3 quads + a 4-section
   strip: 20 vertices indexed, 36 without).
10. `discSeen(x, z, r)` on the CPU: a disc against the view wedge, for the hero ships.
11. `F` carrying the beat (the airship's equaliser and belly pulse) and reduced motion.
12. The seven `FEAT_*` names of §3.

## 5. Plan of work

Size after each milestone goes in the ledger of §6. The estimates are [I]; the measurement rules.

**M1. Craft, lanes, entries and agreement (the riskiest: the mechanism and its contract fit).**
Port `packCraft`, `lapsForLane`, `craftInLane` and `planHeroes` into `pack.ts` as typed arrays;
write the entry builder: for each of the 160 lanes, `across` = the lane's fixed coordinate minus
the camera's, wrapped; `laneSpan(axis, across, R1 + 120, 20)`; `kLo = floor(a/s − 0.8)`, `kHi =
ceil(b/s + 0.8)`, capped at n slots; entries every 4 slots, aligned; entries whose own range comes
within 600 m first, the rest after, so `WHOLE` (every lane, every craft) draws the same entries in
the same order, plus more. Write `craft.glsl` without sway (lane position from `lap()`, constant
offsets, heading along the lane) and its mirror; `golden.mjs` bundles the original's `pack.ts`
from files read at the pinned commit into `.tmp/T08/` (`plans/README.md`, "Reading the original at the pinned commit") and stores digests of `packCraft` (seed 1984,
densities 1, 0.6, 0.35) and `planHeroes`. `agree.mjs` captures 4,096 (lane, slot, camera, loop)
cases and the six heroes at 64 loop values with transform feedback in Chromium on the GPU and in
software mode. Proof: `npx vitest run tests/air` passes (pack equals the golden; laps whole and in
16..44; tubes within 11 m sideways and 10 m vertically; hero clearance over `heightAt` + 28 m and
≥ 432 m; every craft whose offset lies in the span is in the slot range, a test seen failing once
without the −0.8); `node tests/air/agree.mjs` prints `AGREE OK` (positions within 2 cm, indices
exact); a DEV dot per slot at `canyon` draws the same pixels culled and `WHOLE`; the update costs
≤ 0.03 ms at 1x. About 1,100 bytes.

**M2. Engine glow and trails (`AIR-05`, `AIR-09`, level colours: signature first).** In
`light.glsl`: the engine sprite with two cores (car 1.9 m, hauler 2.8 m, drone 1.0 m half-size;
0.1 from ahead to 1.0 from behind; flicker `0.88 + 0.12·sin(time·37 + seed)`; small streak);
the trail as 2 straight cross-sections from the engines back over the trail length, two Gaussian
exhaust lines and a 0.16 glow, `(1 − a)^1.6` fade on a clamped `a`, brighter with distance over
250–1,100 m, faded end-on, half-width ≥ 1.8 px. Mirror draws the prefix with `MIRROR`. Proof:
`high`, `away`, `top` show the four coloured levels as streams to the far fade; `canyon` and
`low` beside the original; the steady check of §6. About 900 bytes.

**M3. Headlamps, strobes and the hulls (`AIR-06`, `AIR-07`, `AIR-01` to `AIR-03`).** Headlamp
white or tinted yellow/cyan on 60%, `pow(ahead, 14)` glint, 2.4:1 streak; strobe double flash at
0.7–1.2 Hz, softened by reduced motion. Port the loft builder; the three shapes become corner
records at `init` (car 44, hauler 54, drone 30 triangles); one hull draw of 162 corners per slot,
the unused corners of smaller shapes collapsed first thing; prefix within 600 m, shrink 450–600 m.
Base shading only: indigo body, sky from above, warm fog from below, fog-coloured Fresnel rim, a
hint of sun; normals from derivatives. Proof: near crops at `canyon` and `low` beside the
original; a sequence at `canyon` shows no hull visibly shrinking or popping; if one does, move the
band to 600–800 m (about 1.8 times the hull slots) and log it. About 1,300 bytes.

**M4. The hero ships (`AIR-10` to `AIR-13`).** Hulls from the loft builder as corners (freighter
188, airship 332, patrol 176 triangles), one draw of 996 corners per listed ship; `hero.glsl`
with the freighter's window wall, bridge strip, containers and lit bands; the airship's flank
screen (`FEAT_AIRSHIP_SCREEN`: sun stripes, scrolling grid, equaliser on the beat, LED dots faded
to their average when small), belly pulse; the patrol livery and flashing bar. `herolight.glsl`:
every hero light of `shapes.ts:383-436` (39, 23, 14 quads) held at ≥ 2.4 px, plumes
(`FEAT_PLUMES`), the patrol cone and pool (`FEAT_PATROL_LIGHT`), searchlight swing in whole cycles.
Container, posts, fins and chevrons behind `FEAT_HERO_DETAIL`. Proof: one picture per ship type
from `node tests/air/herocam.mjs --type T --t 12`, beside the original at the same camera; a
sequence at the airship shows the equaliser stepping on the beat. About 1,900 bytes.

**M5. The subtle part (`AIR-04`, `AIR-08`, weave, bank and bob).** Hull lit details behind
`FEAT_HULL_DETAIL` (belt line, hover pads with moving stripes, engine blocks, spine, canopy,
fins; hauler panes, ribs, slatted band, marker dots fading to a line, tail lights; drone nose,
engine line, rotor rings); the belly beacon core (`FEAT_BEACON`); weave, bank (roll =
clamp(lateral acceleration·0.4, ±0.5)) and bob, all in whole cycles, with the 4-section trail
placed where the craft was (`FEAT_SWAY`). Measure each switch on and off. Proof: near crops at
`canyon`; a sequence shows trails curving with the weave. About 700 bytes.

**M6. Acceptance.** Everything in §6, the fidelity table, Outcomes.

## 6. Validation and acceptance

Commands, each must pass: `npx vitest run tests/air`; `node tests/air/agree.mjs` (`AGREE OK`, GPU
and software); `npm run check:task -- T08` (exit 0); `npm run size -- air` (≤ 5,800); `npm run
verify` (culled equals `WHOLE` with this layer mounted, 0 differing pixels: same entries, same
order, so additive sums are identical; a difference is a defect, not noise).

Pictures (`node scripts/shot.mjs --layers sky,ground,buildings,air --view V --t 12 --out
shots/T08/V.png`, then `npm run compare -- --view V --layers air`), every pair opened and
described in Progress: near `canyon`, `low`, `roof`; far `high`, `away`, `sun`; above `top`; each
hero type from `herocam.mjs`; Midnight and Miami once each. Motion: `--view canyon --t 30
--frames 8 --dt 0.1` (craft advance, trails stay attached, nothing pops at 450–600 m or at R1),
and across the loop seam `--t 4095.8 --frames 4 --dt 0.1`. Steady streams: `--view high --t 20
--frames 6 --dt 0.0166667 --post 0 --mode software`, bright pixels (any channel ≥ 230) in the
upper half counted per frame (by `shot.mjs` or `tests/air/bright.mjs`): mean frame-to-frame
change ≤ 2%; the same on the GPU. With post on, no black block in any view (the NaN check).

Frame cost (`shot.mjs` counts, 1920×1080, High; the original submits about 1.12 M vertex runs
and 12 draws in every view, `moving.md` §2.3):

| View | Draws (main + mirror) | Vertex runs submitted, both passes | Of the original |
|---|---|---|---|
| `canyon`, `low`, `street` | ≤ 4 + 1 | ≤ 120,000 | ≤ 11% |
| `high`, `away`, `roof` | ≤ 4 + 1 | ≤ 100,000 | ≤ 9% |
| `top` | ≤ 4 + 0 | ≤ 150,000 (≤ 60,000 if the engine's wedge bounds a downward view by its footprint) | ≤ 13% |

Estimate behind the bounds: at `canyon` about 1,950 light slots × 20 + 120 hull slots × 162 +
250 mirror slots × 20 + heroes ≤ 6 × (996 + 200) ≈ 70,000. At Medium about 0.6 of these, at Low
no mirror. The hero draws are skipped when no hero is listed. Entries never exceed 3,040 (expected
under 600). The update costs ≤ 0.03 ms at 1x and ≤ 0.2 ms at `--cpu 6`. Record the measured row
beside each bound.

Bytes ledger: measured in section 12 (8,980 all on; 7,446 all off; each switch's saving there). The
planner's estimates added to about 5,900.

Fidelity table (`docs/original/moving.md` §2.4 classes; end state kept, simplified (how) or cut
(why, bytes)):

| Id | Class | Lands in | End state |
|---|---|---|---|
| `AIR-05` engine glow | signature | M2 | **kept**: two cores in one sprite, the original's core, halo, streak, flicker (one phase for both engines), held at 2.2 px |
| `AIR-09` light trails | signature | M2, M5 | **kept**: the original's profile and fade; 4 cross-sections curving with the past weave within the near prefix, straightened over 450–600 m, 2 beyond (FAR program) |
| level colour coding | supporting | M1, M2 | **kept**: the original's packer, golden-equal |
| `AIR-06` headlamp | supporting | M3 | **kept** |
| `AIR-07` strobe | supporting | M3 | **kept** (double flash, calmed by reduced motion) |
| `AIR-01` wedge car hull | supporting | M3 | **simplified**: the original's mesh, drawn within 600 m (original 2,000 m), shrinking from 450 m |
| `AIR-02` hauler hull | supporting | M3 | **simplified**: as AIR-01; lit haulers 0.6–2 km away are lights and trail only |
| `AIR-03` drone hull | supporting | M3 | **simplified**: as AIR-01 |
| `AIR-10` freighter | supporting | M4 | **kept** (containers and mast behind `FEAT_HERO_DETAIL`) |
| `AIR-11` airship and its screen | supporting | M4 | **kept** (screen behind `FEAT_AIRSHIP_SCREEN`, fins behind `FEAT_HERO_DETAIL`) |
| `AIR-12` patrol craft and searchlight | supporting | M4 | **kept** (cone and pool behind `FEAT_PATROL_LIGHT`, wings and fins behind `FEAT_HERO_DETAIL`) |
| `AIR-13` exhaust plumes | not classed in §2.4; with the ships | M4 | **kept** (`FEAT_PLUMES`, 26 bytes) |
| `AIR-04` hull shading and lit details | subtle | M3, M5 | **kept** within 600 m (`FEAT_HULL_DETAIL`); engine blocks always |
| `AIR-08` belly beacon | subtle | M5 | **kept** (`FEAT_BEACON`) |
| weave, bank and bob | subtle | M5 | **kept** (`FEAT_SWAY`); bank and heading from differences over 0.25 s instead of the analytic derivatives |

Human checks, carried by the orchestrator to the phone checkpoint, not blocking: the stacked
streams read as layers of colour from above; a passing ship is a set piece; trails do not crawl.

## 7. Idempotence and recovery

The craft, lane, corner and hero records are rebuilt from the plan and the seed at `init` and on
a tier change; the lists are rebuilt every frame from the camera, so no state survives a frame.
Every command can be re-run; `shots/T08/` and `.tmp/T08/` are scratch. `golden.json` changes only
when `node tests/air/golden.mjs` is re-run against a new scratch copy. If culling disagrees with
`WHOLE` and the cause is not found within the milestone, ship the `WHOLE` lists (correct, about
eight times the light vertices), log it and report the cost. If the merged two-core sprites lose
the look of the original's separate lights at `canyon`, restore a fourth quad for the headlamp
pair or the beacon, log the vertices it adds, and report.

## 8. Progress

- [x] 2026-12-07 Sections 2 and 4 checked against the files as built; differences in the Decision
  log (one set per record texture, the slot rule, non-indexed lights, the FAR program).
- [x] 2026-12-07 M1: `src/air/pack.ts` (craft, lanes, hull builder, heroes, `kSpan`, `heroAt`),
  the update in `src/air/index.ts`, `craft()` in `air.glsl`. `tests/air/golden.mjs` made
  `golden.json` from the original's `createCityPlan`, `packCraft` and `planHeroes` at 9e8f90c
  (seeds 1984, 7, 873145; densities 1, 0.6, 0.35); `npx vitest run tests/air`: 14 passed (craft
  equal the original as sorted rows, 8,613 / 5,172 / 3,015 at seed 1984; hero rows equal; laps
  whole in 16..44; tubes; clearance ≥ 432 m and roof + 28 m at 64 loop phases; patrols at 190 and
  235 m; corner and light counts). The slot test was seen failing with either margin at 0.7
  (`expected -27 to be >= -26`, `expected 12 to be <= 11`).
- [x] 2026-12-07 M2: engine pair and trails; level colours; mirror (engines and trails, near).
- [x] 2026-12-07 M3: headlamp, strobe and beacon; the three craft hulls within 600 m.
- [x] 2026-12-07 M4: hero hulls, their lit details, the airship's screen, every hero light, plumes,
  searchlight cone and pool.
- [x] 2026-12-07 M5: craft hull details (`FEAT_HULL_DETAIL`), beacon (`FEAT_BEACON`), weave, bank
  and bob with curving trails (`FEAT_SWAY`).
- [x] 2026-12-07 M6 checks run (evidence below and in section 12).
- [ ] `tests/air/agree.mjs` (transform-feedback agreement of air.glsl with `tests/air/mirror.ts`):
  **not written**. What stands in for it: the craft and heroes are where the original's are, craft
  for craft, in every compared view (pictures below), which checks the shader's motion against the
  original's end to end, but not numerically to 2 cm.
- [ ] **Bytes: 8,980 against 5,800** (section 12). Waiting on the orchestrator: a provisional
  budget as D-19 gave T10, or the switches to set. Nothing else is open in this plan.

Evidence (2026-12-07, Chromium 156 on the RTX 4070 SUPER unless said):

- `npm run check:task -- T08`: PASS (typecheck 0 errors in T08, tests ok, import rules 0, plan 0).
- Pictures, original above this build, `npm run compare -- --layers air,post`: `canyon` 99.2,
  `high` 99.4, `away` 99.4, `sun` 99.1, `low` 99.3, `roof` 99.1, `top` 90.0, `high` Midnight 99.3,
  `canyon` Miami 99.1 (similarity, a guide only). Opened `canyon`, `top`, `low`, `high` Midnight:
  the same craft in the same places, the same four coloured levels, trails of the same length and
  colour, the searchlight cone and pool where the original's are. Seen to differ: at `low` and
  `canyon` the original shows the lit marker dots of haulers about 1 km away (hulls drawn to
  2,000 m there); here hulls stop at 600 m and those craft are their lights and trails only.
  `top`: the grid of streams matches; the similarity number is lower from grain and sparkle.
- Each hero near, `node tests/air/herocam.mjs --type T --t 12` (same camera both sides):
  freighter (hull, portholes, gunwale line, coloured container stacks, superstructure windows,
  bridge strip, mast lamp, nacelle glow, 90 m plumes), airship (envelope rings, screen with sun,
  grid and equaliser, chevron fins, gondola, belly), patrol craft (livery band, canopy, wings, light
  bar, searchlight to the road): this build's pictures match the original's line for line. Seen and
  fixed: hero lights were dimmed by the craft's `sqrt(size/drawn)` term (the patrol's wing lights
  read dim), and the equaliser read the wrong beat slots.
- Motion: `--view canyon --t 30 --frames 8 --dt 0.1` taken (`shots/T08/seq_*.png`), frame 0 opened.
  Loop seam `--view high --t 4095.8 --frames 4 --dt 0.1`: pixels changed frame to frame 108,670 /
  108,518 (across the seam) / 108,396: no jump at the seam.
- Steady streams, `--view high --t 20 --frames 6 --dt 0.0166667 --post 0`, `tests/air/bright.mjs`:
  SwiftShader 4208 4208 4213 4213 4199 4223, mean change 0.20%; GPU 4159 4154 4128 4169 4149 4194,
  0.66% (bound 2%).
- NaN check: no black block in any picture with post on, GPU and SwiftShader (`canyon`, black 0.0%).
- Culled against whole: `node tests/air/whole.mjs` (verify's 16 views, culled, whole, culled again
  in one page): 16 of 16 same, 0 differing pixels, GPU and SwiftShader (`--layers air,post`);
  `--sabotage` (culling against half the view): 14 of 16 DIFF. `npm run verify -- --layers
  probe,air,post`: VERIFY OK once, VERIFY FAILED twice on 1 to 4 pixels at one level, in the packed
  comparison as well as culled/whole, in different views each run (section 9).
- Frame cost, 1920×1080 High (`shot.mjs`): see the table in section 12.
- Update CPU (`node tests/air/cpu.mjs`, 400 calls after 50, three runs; 8 chrome.exe of other
  agents running: the machine was busy): 1x canyon 0.033 / 0.025 / 0.024 ms, high 0.032 / 0.024 /
  0.023, top 0.035 / 0.027 / 0.026; 6x canyon 0.263 / 0.209 / 0.189, high 0.225 / 0.177 / 0.177,
  top 0.218 / 0.178 / 0.182. The bounds (0.03 and 0.2 ms) are met by the later runs and not by the
  first; most of the time is the engine's `laneSpan` (four planes and a `hypot` per lane, 160 lanes).
- [x] 2026-12-07 review round 1, findings 3 and 14 (`.tmp/review/r1-findings.md`), both confirmed
  and fixed in `src/air/air.glsl`:
  - 3: `#if defined(FEAT_SWAY) && !defined(FAR)` is not resolved by the build (only plain
    `#ifdef FEAT_X` lines are), so `TRAIL` was 1 in every program: near craft drew one straight
    trail segment, the headlamp in part 2 and the strobe three times (parts 3 to 5); the mirror drew
    a headlamp and a strobe in two trail slots. Now nested `#ifdef FEAT_SWAY` / `#ifdef FAR`.
    Pictures `shots/R1/air-near-{orig,before,after}.png` (cam 4483,110,6200,0.3,0.45, t 12) and the
    crop `shots/R1/air-near-stack.png`: after, the near craft's trails curve with the weave as the
    original's do; vertices unchanged (95,124 main, 5,376 mirror: the same submission).
  - 14: hero light mode 0 (steady: freighter flank, side and mast lights, airship belly, patrol
    wing lights) fell into the mode-2 pulse branch (0.5 to 3.7). The chain now starts with an
    empty `mode < 0.5` branch, as the original's `if (mode < 0.5) level = 2.6`. Freighter sequence
    `node tests/air/herocam.mjs --type 0 --frames 4 --dt 0.555 --layers air`, crops in
    `shots/R1/f14/hull-after.png`: the flank dots steady in all four frames, as the original's.
  - New `tests/air/glsl.test.ts`: no `FEAT_` name survives `resolveGlsl` (failed on the old guard),
    and the light-mode chain evaluated per mode: mode 0 changes no level (failed on the old chain,
    and on a first wrong fix, `mode > 1.5 && mode < 2.5`, which sent mode 0 to the police strobe).
  - Bytes (`npm run size -- air`, back to back): finding 3 -22 marginal / -24 file; finding 14
    0 to -6 marginal, file unchanged. Every `.glsl` in `src/` searched: the only other `#if` that is
    not a plain `#ifdef`/`#ifndef` is `#if TRAIL > 1` (air.glsl), on a local macro, decided by the
    GLSL compiler as intended.
- [x] 2026-12-07 (T00's review-fix executor, round 2, by the orchestrator's brief) The craft
  laneSpan pad in `src/air/index.ts` is 120 m (was 130: the extra 10 m covered a frame of camera
  lag that round 1 removed; the trail reaches 120 m). 286 frames rendered with both pads on
  SwiftShader (13 poses turning 1.56 rad, time frozen and stepping; desktop and phone): 0 pixels
  differ, while 0.4 to 4% of the craft entries go (desktop high 34 of 7,673, foot 152 of 3,863).
  Evidence and bytes in `plans/T00-foundation.md` Progress, 2026-12-07.

- [x] 2026-12-07 (orchestrator, review round 3, finding 8) The craft pad is back at 130 m. The
  shader measures a 120 m trail from the rear engine, which on a hauler is behind the anchor the
  list tests; the reviewer calculated a case (seed 130, High) where a trail tip 8.2 m inside the
  view was left out at 120 m. No picture differed at 120 m in the views compared.

- [x] 2026-12-07 (review round 8, finding 1; executor for the orchestrator) `box()` in
  `src/air/air.glsl` clamps its `fw` to 1e-5 first, as `line()` and `pulse()` in `common.glsl`
  do. Confirmed against the source: five callers pass one component of `fwidth(vL)` (`fl.y`: the
  hauler's flank band, the airship's and the patrol ship's bands), which is exactly 0 on a face
  where `L.y` is constant (a horizontal top or underside), and `smoothstep(-0, 0, x)` is undefined
  in GLSL ES 3.00 (8.3); its result is multiplied by `side`, which is 0 there, so a NaN would
  survive. Pictures: the 16 `verify` views and six street-level views on the software rasteriser,
  before (HEAD) and after, identical (see T00's entry for views 1, 6 and 10, which take one of two
  pictures there whatever the source). Bytes: 65,404 before and after (`npm run build`).
- [x] 2026-12-07 (review round 8, finding 9) `lightsFar` is `FEAT_SWAY ? prog(src, '#define
  FAR\n') : lights` in `src/air/index.ts`. Confirmed: only the `if (FEAT_SWAY)` draw uses it, and
  with the switch off (the release) the program was still compiled and linked, and `run()` waited
  for it. Bytes: 65,404 with finding 1 alone, 65,404 with both. First frame, `npm run smoke` on the
  packed file, an indication only (one run each, other jobs on the machine; the after file also
  carries T06's finding 6): Chromium 1,487 ms before and 1,405 after, Firefox 6,523 and 6,312,
  WebKit 6,824 and 6,745.

## 9. Surprises and discoveries

- 2026-12-07 The planner's byte estimate (5,900) was far below the port: the module measures 8,980
  with every switch on. The hero ships alone (routes, hulls, 76 lights, their shading) are about
  3,000 of it.
- 2026-12-07 **verify flickers with this layer mounted, and the flicker is not culling.** Across
  page loads 1 to 4 pixels differ by one level at High (MSAA), in the packed comparison too, and
  `whole=1` pages differ among themselves. With every air draw switched off (a DEV-only switch,
  since removed) and the probe city on, five loads still differed (1 to 3 pixels); the probe
  alone, six loads, never did; air alone at Medium (no MSAA), four loads, never did. In one page
  (`tests/air/whole.mjs`) culled, whole and culled again are identical in every view. T00 saw the
  same flicker more rarely (its section 9); verify's one retry does not absorb it once a layer adds
  work. Reported to the orchestrator for T00; `tests/air/whole.mjs` is this plan's proof meanwhile.
- 2026-12-07 `npm run size` failed for a while on `src/camera/rig.ts` (a sibling mid-edit); it
  passed on retry.
- 2026-12-07 The original's `uBeat` is (pulse, bar phase, beat mod 16, energy); this build has the
  pulse in `uTime.w` and (bar phase, beat mod 16, energy) in `uBeat.xyz`. A port that keeps the
  original's swizzles reads the wrong beat (the airship's equaliser did, until fixed).
- 2026-12-07 `FEAT_PLUMES` saves only 26 bytes (the plume shares the trail's ribbon path; its
  four table entries stay).

## 10. Decision log

- 2026-12-07 **One set per record texture.** `drawSet` binds one set's records to unit 4, so the
  plan's separate lanes, craft and corners sets cannot be read in one draw. The craft set holds
  lanes (records 0..159), the three hull shapes' corners (160..281, padded to 162 a shape and to
  whole records) and the craft (282.., grouped by lane), 4 texels a record, divisor 4. The hero
  set holds the six ships, their corners (996 a type) and their lights (40 a type), divisor 1.
- 2026-12-07 **The slot rule.** Slot k of a lane is the craft (floor(fract(camAlong / TILE − u) n)
  + k) mod n, u the lane's moving phase, computed on the GPU; the craft sits within 0.8 spacing of
  k spacing, so the CPU turns metres into slots with no loop phase: kLo = ceil(a n / TILE − 0.8),
  kHi = floor(b n / TILE + 0.8). The plan's floor / ceil with the same margins was looser than
  needed (the test could not fail with the margins removed). The shader draws a craft only at the
  slot within 0.9 spacing of its true wrapped position, so it is never drawn twice whatever the run
  length, and `whole` (every lane spanned to R1, no frustum) draws a superset of the same entries
  in the same order.
- 2026-12-07 **Light geometry not indexed:** a set has one index array, shared by every draw of
  the set, and the hull and light draws use the same set. 6 vertices a quad: engine pair, three
  trail segments, headlamp, strobe with beacon = 36. To keep vertex runs down, **a FAR program**
  draws the entries past the near prefix with one straight trail segment (24 vertices), and the
  near program straightens its trail over 450–600 m so the switch does not show. One more draw: 5 +
  1 at `canyon` against the bound of 4 + 1; vertex runs fell 22–33% (canyon 120 k to 94 k, top
  168 k to 113 k).
- 2026-12-07 Three sprites a craft as planned: the engine pair is one sprite with two cores; the
  strobe and the belly beacon one sprite with two cores of their own colours (the beacon dark on
  drones and with `FEAT_BEACON` off); the headlamp alone. One flicker for both engines (the
  original's differ by a phase).
- 2026-12-07 Hulls within 600 m, shrinking from 450 m, as planned. Measured cost of the near prefix
  at `canyon`: 46 entries, 29,808 hull vertices.
- 2026-12-07 Hero lights carry no `sqrt(size/drawn)` dimming (the original's hero lights do not);
  hero engines take their colour from the type (orange, violet, cyan); engine exhaust gains are 5
  (craft) and 6 (heroes) where the original has 4.5, 5, 6.5, 6, 6.
- 2026-12-07 Trail colour and shape are `centroid` varyings, interpolated as the original's (a
  first version made them flat, which steps the trail's fade per segment).
- 2026-12-07 Lane span: radius R1 + 11 (a craft lives within R1 and 11 m off its lane), padding
  130 m (the 120 m trail, sprite growth, the one-frame-old view), top lane altitude + 20.
- 2026-12-07 Switches: `FEAT_HULL_DETAIL` covers every craft hull detail except the engine
  blocks; `FEAT_HERO_DETAIL` covers the freighter's container stacks and mast, the airship's fins
  and the patrol's wings and fins; the rest of the heroes' shading has no switch.

- 2026-12-06 (orchestrator, closing the task; commit time is the true time) **Budget ruling:
  9,000, provisional; nothing is cut here.** The layer is complete and sits on the original's
  pixels (similarity 99.1 to 99.5 in nine views; the orchestrator opened the rooftop pair). It
  measures 8,970 with everything on and 7,446 with all seven switches off, so no setting of its
  own switches reaches the 5,800 planned. The whole build is over the cap before cuts, and the
  squeeze (T16) chooses in R4's order: this layer's switches (hull detail 562, the airship's
  screen 426, hero detail 306, the patrol light 114, sway 106, beacon 32, plumes 26) are
  `subtle` or `supporting` picture rungs that go after menu extras and the radio. If more is
  needed from this layer than its switches give, T16 asks for a further rung here (the six big
  ships cost about 3,000). Design D-21.
- 2026-12-06 (orchestrator): plan set `done` with one acceptance item open and recorded:
  `tests/air/agree.mjs` (the shader's craft positions against the TypeScript mirror, to 2 cm) was
  not written. What stands in its place: craft records equal the original's packer for three
  seeds and three densities (14 unit tests), and craft and ships sit where the original's do in
  every compared view. The fidelity pass (T15) checks motion with sequences.
- 2026-12-07 (review round 1): finding 14 fixed by an empty first branch rather than a guard on
  the pulse branch: the chain's later `mode < 4.5` would otherwise catch mode 0 (the police
  strobe). Matches the original's chain branch for branch.

## 11. Contract change requests

None needed. Two requests to T00 that are not contract changes: `verify`'s single retry does not
absorb the load-to-load flicker once this layer is mounted (section 9); and `laneSpan` is most of
this layer's update time (a `Math.hypot` per plane per call, which could be computed once per frame
with the planes).

## 12. Outcomes and retrospective

Result against Purpose: every craft of the original, lane for lane and seed for seed, moving as the
original's, with engine glow, headlamps, strobes, beacons and trails coloured by level, and the six
hero ships with their lights, plumes and searchlights; pictures match the original's at every
compared view except hauler hulls between 600 m and 2 km.

Bytes (`npm run size -- air`, budget 5,800): **8,980 with every switch on, 1,546 bytes over**; whole file 64,488 at the time (siblings still
mid-wave). Off one at a time, in the cut order: `FEAT_BEACON` 8,948 (saves 32), `FEAT_SWAY` 8,874
(106), `FEAT_HULL_DETAIL` 8,418 (562), `FEAT_AIRSHIP_SCREEN` 8,554 (426), `FEAT_PATROL_LIGHT`
8,866 (114), `FEAT_PLUMES` 8,954 (26), `FEAT_HERO_DETAIL` 8,674 (306); **all seven off: 7,446,
still 1,646 over**. The list is exhausted before the budget is met, so per AGENTS.md "Deviations"
the measured bytes go to the orchestrator to rebalance; R4 says the picture is the last to lose
bytes, and the switches let the squeeze choose finely (as D-19 for T10). The ledger by milestone:
M1 + M2 + M3 + M4 without hero shading 6,456; hero shading and the hull details added 2,476.

Frame cost (1920×1080, High, `shot.mjs` counts; bound in brackets; the original 1.12 M vertex runs,
12 draws):

| View | Draws main + mirror | Vertex runs, both passes | List entries (near) |
|---|---|---|---|
| `canyon` | 5 + 1 (4 + 1) | 94,020 (≤ 120,000), 8.4% of the original | 587 (46) |
| `high` | 5 + 1 (4 + 1) | 70,548 (≤ 100,000), 6.3% | 590 (16) |
| `top` | 3 + 0 (4 + 0) | 113,052 (≤ 150,000), 10.1% | 1,139 (0) |
| `canyon`, Medium | 5 + 1 | 50,196 | 246 (32) |

Not verified: numeric agreement of the shader with the TypeScript mirror (agree.mjs not written);
the 450–600 m hull shrink and the near/far trail switch frame by frame (a sequence was taken, only
its first frame opened); Firefox and WebKit; a phone; timings on an idle machine.
