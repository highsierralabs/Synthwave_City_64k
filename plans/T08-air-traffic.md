---
id: T08-air-traffic
title: Flying traffic
status: draft
depends_on: [T00, T02, T03]
owns: [src/air/**, tests/air/**, plans/T08-air-traffic.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/plan/index.ts, docs/original/moving.md]
budget: 5800
updated: 2026-12-06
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

Bytes ledger (fill after each milestone): M1 __, M2 __, M3 __, M4 __, M5 __; each switch of §3
off: saves __. The estimates add to about 5,900, above the budget: expect the first rungs of the
cut list to go.

Fidelity table (`docs/original/moving.md` §2.4 classes; end state kept, simplified (how) or cut
(why, bytes)):

| Id | Class | Lands in | End state |
|---|---|---|---|
| `AIR-05` engine glow | signature | M2 | |
| `AIR-09` light trails | signature | M2, M5 | |
| level colour coding | supporting | M1, M2 | |
| `AIR-06` headlamp | supporting | M3 | |
| `AIR-07` strobe | supporting | M3 | |
| `AIR-01` wedge car hull | supporting | M3 | |
| `AIR-02` hauler hull | supporting | M3 | |
| `AIR-03` drone hull | supporting | M3 | |
| `AIR-10` freighter | supporting | M4 | |
| `AIR-11` airship and its screen | supporting | M4 | |
| `AIR-12` patrol craft and searchlight | supporting | M4 | |
| `AIR-13` exhaust plumes | not classed in §2.4; with the ships | M4 | |
| `AIR-04` hull shading and lit details | subtle | M3, M5 | |
| `AIR-08` belly beacon | subtle | M5 | |
| weave, bank and bob | subtle | M5 | |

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

- [ ] Not started.

## 9. Surprises and discoveries

None yet.

## 10. Decision log

None yet.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished.
