---
id: T07-street-life
title: Busy streets
status: ready
depends_on: [T00, T02, T03]
owns: [src/street/**, tests/street/**, plans/T07-street-life.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/plan/index.ts, docs/original/moving.md]
budget: 6800
updated: 2026-12-07
---

# T07: busy streets

## 1. Purpose

The streets are busy: cars, vans, buses and motorcycles with headlights, tail lights and the light
they throw on the wet road; from the air, rivers of white and red light along every road to the
far fade; people on the sidewalks, in the alleys and on the plazas.

## 2. Context and orientation

- Design: `architecture.md` §3.1, §3.5 (visible lists), §3.6 (world, motion), §3.7 (look), §5.2
  (tiers). Way of working: `AGENTS.md`, above all "Writing for the packer", "Raw WebGL2", "GLSL ES
  3.00". The inventory is `docs/original/moving.md` §1 (features `STR-01` to `STR-13`, with
  `file:line` citations), §6 (hot spots), §7 (sizes), §8 (lessons). The original's source is
  `C:\highsierralabs\Synthwave_City\src\layers\streetlife\` (`pack.ts` model, `shaders.ts`, `mesh.ts`)
  and its plan `plans/T06-street-life.md`; the earlier single-file build's `src\street\` and plans
  `T06`, `T15` show the flat raw-WebGL2 style. All read-only.
- **The model, kept** (`moving.md` §1.1; `pack.ts:88-190`): a lane table, one texel per (line,
  row), row = axis·6 + side·3 + slot: (offset, dir·laps, count, phase). Car i is at
  `fract(dir·laps·loop + phase + (i + (jitter−0.5)·J)/count)·TILE`; its randomness is
  `hash33(laneId, i, 1|2|3)`. A GPU **slot** (axis, road j, row, k) is "the k-th car from the
  camera in that lane": `q = (camAlong/TILE − base)·count`, car `round(q) + k`. Nothing is stored
  per car. The layer seed is `hashInts(citySeed, hashText('streetlife'))`, as in the original, so
  the same seed gives the same cars and the compare pictures line up.
- **What it costs there** (`moving.md` §1.3, §6): 9,828 slots at High, each run through 34 + 20 +
  12 vertices in the main pass and 54 in the mirror (about 1.18 M vertex runs, a third to a half
  for slots that draw nothing), plus 13,680 crowd quads; 6 draws + 2 in the mirror.
- **What changes here**, all to submit nothing that cannot be seen:
  1. *Handover at 240–320 m (3D distance), not 620–880 m.* Lamp sprites cross-fade into the far
     dots over that band and bodies shrink to nothing over it (a car is about 12 px long at 320 m at
     1080p). The far shader carries every lamp beyond it, and the road light (pools, smear,
     underglow) **at every distance**, so the original's road-light quads are gone (`moving.md` §1.4).
  2. *Lane by lane, never car by car.* Each frame the update clips each lane of the 7 nearest roads
     per axis to the view wedge and the handover radius, turns the clipped span into a slot range
     `kLo..kHi` with two floors (no loop phase needed: car k sits within ±0.8 spacing of k·spacing),
     and writes one **entry** per K = 8 slots. The GPU expands an entry into 8 instances.
  3. *Three lamp sprites per car, not five*: the head pair as one sprite with two cores (one on a
     bike), the tail pair likewise, the roof beacon only on taxis and emergency cars.
  4. *Mirror*: lamp sprites of the entries within 160 m only. No bodies, people or far dots.
- **Lessons that bind this task** (each has a check in §6): additive light is dimmed by
  `1 − fogAmount(p)`, never mixed with fog; lamps are held at ≥ 2.4 px with energy kept (dim by
  the area gained, core widened to ≥ 0.9 px sigma), far dots are Gaussians whose variance includes
  the pixel footprint, sigma ≥ 0.9 px; anything lying on the road and every ribbon is drawn with
  culling off; the ground writes a constant depth, so nothing may sit below y = 0 (bodies clamp
  `y ≥ 0`; road quads sit at y = 0.04 and need no polygon offset, which holds only while their
depth stays in front of the ground's, so the far quad stops at R1 along its road);
  a flicker is not ruled out until the software rasteriser shows steady lights (earlier build T15:
  12.0% frame-to-frame change in near-white pixels before the fix, 1.2% after); clamp before every
  `pow`, `exp`, `sqrt` and division, write `max(col, 0.0)`; a pool at more than 0.7 floods the
  street from 1.8 m (original T06).

## 3. Scope

Owned: `src/street/**`, `tests/street/**`.

Features answered for: `STR-01` to `STR-13` (`docs/original/moving.md` §1). `STR-07`
(motorcycles) and `STR-13` (people in alleys and on plazas) were asked for by the operator in the
original and are the last things this plan would cut.

Frame cost: the original's traffic is a function of a camera-relative slot grid, which suits this
build; but it runs about 1.2 million vertex shader invocations a frame over both passes, a third
to a half of them for slots that draw nothing. Here slots behind the camera or outside the view
are not submitted (the engine's view test), bodies are drawn only near, the handover to the far
dots comes sooner, and the mirror gets lamps only.

Optional, first to go, in order: `STR-06` wheel accent rings; `STR-05` bus windows and
destination sign; `STR-04` skirts, route stripes and roof lines; the long-coat variant of
`STR-12`; `STR-09` underglow (pools and tail smear stay). Their switches, in the same order:
`FEAT_WHEEL_RING`, `FEAT_BUS_WINDOWS`, `FEAT_CAR_TRIM`, `FEAT_COAT`, `FEAT_UNDERGLOW`. After all of
them, and only if the orchestrator rules so, `STR-13` (`FEAT_BLOCK_PEOPLE`) and then `STR-07`
(`FEAT_BIKES`): they get switches so the squeeze can price them, and sit last because the operator
asked for them.

Non-goals: street lamps and the wet road (T05); engine culling of cell sets (T00); tuning tiers.

## 4. Interfaces

Consumed (cited, never copied; where T00 has not written it yet, this is what T07 needs):
`src/contracts.ts` (world and road constants, `F` slots for view-projection, camera, time and
loop, target size and half field of view, R0/R1, glow, reduced motion; tier table; order bands;
`FEAT_*`); `src/common.glsl` (`F`, `place`, `fogAmount`, `fog`, `pal`, the original's `hash33`
bit for bit, noise, `quad()`, sprite and minimum-pixel-size helpers, `line`/`pulse`, cell bytes);
`src/gl.ts` (`prog`, `state`); `src/engine.ts` (`addLayer(order, draw, mirror)`, `addUpdate`,
`addSet`, `setList`/`commitList`, `drawSet`, `cellSeen`, the tier); `src/plan/index.ts` (ground
lanes, cell bytes, boxes, the seed).

Registered: one update (fills the lists); sets **lanes** (480 records of 1 texel: the lane table;
list = car entries) and **people** (1,600 cells × 4 texels: the alley table; list = sidewalk-face
and cell entries); layers: bodies and people (opaque band, not mirrored), lamps (sprite band,
mirrored, near prefix), far traffic (sprite band, not mirrored). Far traffic draws its 80 road
quads with no list: 480 vertex runs, and the rasteriser and early depth decide its fill.

Files: `src/street/index.ts` (init, update, draws), `lanes.ts` (lane table, alley table, list
building: pure, no GL, unit-tested), `lane.glsl` (slot → car: the port of `sl_placed`, `sl_car`,
`sl_dims`, prepended to the car programs), `body.glsl`, `lamp.glsl`, `far.glsl`, `people.glsl`.
Test-only: `tests/street/mirror.ts` (a TypeScript mirror of `lane.glsl`, never imported by `src`),
`lanes.test.ts`, `golden.mjs` + `golden.json`, `agree.mjs`.

Contract needs for T00 (file them in §11 if the frozen contracts lack them):

1. Layer-filled lists whose entries are integers the layer encodes (16 bits suffice: line 6 bits,
   row 4, first slot k0 + 32 in 6), seen in GLSL as a flat int, plus `recAt(id, n)` reading texel
   n of any record of the set (the entry is not a record id).
2. `drawSet` with **instances per entry** K (an attribute divisor), so slot = `gl_InstanceID % K`.
   Fallback if refused: K slots per instance through `gl_VertexID`.
3. An indexed `drawSet` with a static index array the layer gives once: the body mesh is 34
   vertices and 126 indices; drawn without indices it is 126 vertex runs per car.
4. On the CPU: `laneSpan(axis, across, radius, pad)` returning the along-interval of an
   axis-aligned line inside the view wedge and radius (shared by T07 and T08, so it lives once).
5. `onTier(fn)` and a way to replace a set's records: the lane table and crowd counts follow the
   tier's density, and the tier changes live.
6. `hashInts`, `hashUnit` and `hashText` exported by `src/plan/` (or `layerSeed(id)` by the engine).
7. In `common.glsl`, `lap(laps, phase)` = `fract(laps·loop + phase)` with the loop split into its
   top 12 bits and the rest (the original's `at_laps`), and an additive state with culling off in
   `gl.ts`; `F` carrying the mirror camera's position (lamp facing in the mirror).
8. A DEV flag `WHOLE` the harness sets, under which layers fill their lists with everything, and
   `verify` comparing culled against whole for layer-filled lists too.
9. `shot.mjs`: per-layer draws, vertices and triangles submitted; `--frames`/`--dt` sequences;
   `--mode software`; `--q`; `--cpu N` throttling; DEV values a layer leaves in `window.__S`.
10. The seven `FEAT_*` names of §3.

## 5. Plan of work

Size after each milestone goes in the ledger of §6. The estimates are [I]; the measurement rules.

**M1. Lanes, entries and agreement (the riskiest: the mechanism and its contract fit).** Port
`buildLaneTable` and `buildAlleyTable` into `lanes.ts` as typed arrays; write the entry builder:
for axis 0..1, j −3..3, row 0..5 with count > 0: `across = lineF·CELL + offset − camAcross`,
`laneSpan(axis, across, 320, 6)`, `kLo = floor(a/s − 0.8)`, `kHi = ceil(b/s + 0.8)`, entries every
8 slots, aligned (`k0 = 8·floor(k/8)`, so a chunk is the same in every mode); chunks whose own
k range comes within 160 m first (the mirror prefix), the rest after, k ascending in both, so
`WHOLE` (k −13..12, all rows, no wedge) draws the same chunks in the same order, plus more.
Sidewalk faces (2 axes × 5 roads × 2 sides × 6 blocks, within 330 m) and the 5 × 5 people cells
(`cellSeen`) the same way. Write `lane.glsl`, its TypeScript mirror and the unit tests; write
`golden.mjs`, which bundles the original's `pack.ts` from files read at the pinned commit into `.tmp/T07/` (`plans/README.md`, "Reading the original at the pinned commit")
and stores digests of its lane and alley tables for seed 1984 at densities 1, 0.775, 0.592.
`agree.mjs` compiles `common.glsl` + `lane.glsl` into a probe vertex shader, captures 4,096
(lane, slot, camera, loop) cases with transform feedback in Chromium on the GPU and in software
mode, and compares with the mirror. Proof: `npx vitest run tests/street` passes, and the coverage
test was seen failing once (kLo without the −0.8); `node tests/street/agree.mjs` prints `AGREE OK`
on both (positions within 2 cm, car index, class and presence exact); a DEV dot per slot at `low`
draws the same pixels culled and `WHOLE`; the update costs ≤ 0.03 ms at 1x (DEV timer, 600
frames). About 900 bytes.

**M2. Far traffic and the road light (`STR-10`, `STR-09`, signature first).** Port `FAR_FRAG`:
lane from the pixel's across offset, the two cars either side, Gaussian spots with the footprint
in the variance, sigma ≥ 0.9 px, gain up to 2.5x when the footprint spans several cars
(`uDash` 0.9, 0.29, 0.14, 0.6). Lamps fade in over 240–320 m; pool (beam shape `smoothstep ·
(1−t)^2.4 · gauss`, at most 0.7, `poolShow` 0.45–1 by elevation), smear and underglow at every
distance. Quad per road at y = 0.04, as wide as the carriageway, 2·R1 long, centred on the camera.
Keep the pool's across sigma ≤ 0.8 m so the lane-edge cut stays under 5% of its peak. Proof:
`high`, `away`, `top` show white rivers on one side and red on the other to the far fade; `low`
and `street` show pools with no hard edge at lane boundaries (a 4x crop); if an edge shows, also
evaluate the neighbour lane within 80 m and log it. About 1,000 bytes.

**M3. Lamp sprites, the handover and the mirror (`STR-08`).** Three camera-facing quads per slot:
head pair, tail pair (cores at ±0.65 m along the car's right vector projected on the screen; quad
half-size = lamp size + that offset), roof beacon (collapsed unless taxi or emergency). Head ×6,
tail ×4, `headShow`/`tailShow` (0.2 and 0.24 from above), pulled 0.45 m towards the camera,
headlight streak; ≥ 2.4 px held, dim 0.45, core ≥ 0.9 px; faded over 240–320 m. Mirror draws the
near prefix. Proof: `street`, `side`, `low` against the original; a sequence at `low` through the
band shows no pop and no double; the steady check of §6 passes. About 700 bytes.

**M4. Bodies and motorcycles (`STR-01`, `STR-07`).** Port the 34-vertex mesh with its car, van
and bike shapes per vertex (`mesh.ts`) as one packed string, drawn indexed; bus = van ×(2.13,
1.48, 1.24); shrink about the anchor over 240–320 m; `y ≥ 0`; flat normal from derivatives;
dark paint with sky tint, fogged. Bikes behind `FEAT_BIKES`. Proof: `street`, `side`, `low`
near crops beside the original; bikes read as bikes; nothing pokes below the road. About 1,000.

**M5. People (`STR-11`, `STR-12` base, `STR-13`).** One program, two draws (K = per-face count
64·density; K = 240·density per cell). Sidewalks: one block face there and back,
`abs(2·lap(laps, phase) − 1)`, laps 12–23, 16% standing, shrink from 240 m, end at 330 m. Cells:
alleys from the table, plaza rings 24–50 m, crossings, standing (55/15/30%), 25% of alley people
at a shop window. The figure as an SDF with the block neon as rim, opaque, `discard` after all
derivatives, fattened 0.35 px far. Crowds off at Low. `FEAT_BLOCK_PEOPLE` wraps the cell draw and
the alley table. Proof: `plaza`, `street`, `side` beside the original. About 1,600 bytes.

**M6. The subtle details, each behind its switch where Scope names one.** `STR-02` paint table,
taxi and emergency colours, neon streak; `STR-03` painted lamps; `STR-04` trim, taxi sign,
emergency bar and strobe (`uTime`, softened by reduced motion; the 8 m throw across the
carriageway is drawn by the far shader, so it stops at the lane edge unless M2 added the
neighbour lane: record which); `STR-05`; `STR-06` wheels cut to
discs, ring; `STR-12` coat, umbrella, lit detail. Measure each switch on and off with `npm run
size -- street`. Proof: near crops at `street` and `side`; the switch table filled. About 1,400.

**M7. Acceptance.** Everything in §6, the fidelity table, Outcomes.

## 6. Validation and acceptance

Commands, each must pass: `npx vitest run tests/street`; `node tests/street/agree.mjs` (`AGREE
OK`, GPU and software); `npm run check:task -- T07` (exit 0); `npm run size -- street` (≤ 6,800);
`npm run verify` (culled equals `WHOLE` with this layer mounted, 0 differing pixels: the order
rule of M1 makes additive sums identical; a difference is a defect, not noise).

Pictures (`node scripts/shot.mjs --layers sky,ground,buildings,street --view V --t 12 --out
shots/T07/V.png`, then `npm run compare -- --view V --layers street`), every pair opened and
described in Progress: near `street`, `side`, `low`; far `high`, `away`; above `top`; people
`plaza`; at Midnight and Miami once each (`--mood`). Motion: `--view low --t 12 --frames 8 --dt
0.25` (cars advance, none pops at 240–320 m or at the edge of the run), and across the loop seam
`--t 4095.5 --frames 4 --dt 0.25`. Steady lights: `--view street --t 20 --frames 6 --dt 0.0166667
--post 0 --mode software`, near-white pixels (all channels ≥ 230) in the lower half counted per
frame (by `shot.mjs` if it offers a count, else `tests/street/bright.mjs` with `node:zlib`): mean
frame-to-frame change ≤ 2%; the same on the GPU.

Frame cost (`shot.mjs` counts, 1920×1080, High; the original submits the same everywhere: about
1.24 M vertex runs and 8 draws, `moving.md` §1.3):

| View | Draws (main + mirror) | Vertex runs submitted, both passes | Of the original |
|---|---|---|---|
| `street`, `side` | 5 + 1 | ≤ 60,000 | ≤ 5% |
| `low`, `plaza` | 5 + 1 | ≤ 80,000 | ≤ 6.5% |
| `canyon` | 5 + 1 | ≤ 40,000 | ≤ 3.5% |
| `high`, `away`, `top` | 1 + 0 (nothing within 320 m; empty draws are skipped) | ≤ 1,000 | ≤ 0.1% |

At Medium every bound is 0.8 of these; at Low 3 + 0 draws and no people. Entries never exceed
336 (cars) and 145 (people). The update costs ≤ 0.03 ms at 1x and ≤ 0.2 ms at `--cpu 6`. Record
the measured row for each view beside the bound.

Bytes ledger (fill after each milestone): M1 __, M2 __, M3 __, M4 __, M5 __, M6 __; each switch
of §3 off: saves __.

Fidelity table (`docs/original/moving.md` §1.4 classes; end state kept, simplified (how) or cut
(why, bytes)):

| Id | Class | Lands in | End state |
|---|---|---|---|
| `STR-08` head and tail lamps | signature | M3 | |
| `STR-10` far traffic | signature | M2 | |
| `STR-09` light on the road | supporting | M2 | |
| `STR-01` bodies | supporting | M4 | |
| `STR-07` motorcycles | supporting | M4 | |
| `STR-11` sidewalk crowds | supporting | M5 | |
| `STR-13` alley and plaza people | supporting | M5 | |
| `STR-02` paint and trim colours | subtle | M6 | |
| `STR-03` lamps painted on the body | subtle | M6 | |
| `STR-04` skirts, stripes, roof lines, taxi sign, emergency bar | subtle | M6 | |
| `STR-05` bus windows and sign | subtle | M6 | |
| `STR-06` wheels and accent ring | subtle | M6 | |
| `STR-12` the figure | subtle | M5, M6 | |

Human checks, carried by the orchestrator to the phone checkpoint (§6.3 of the design), not
blocking: the street reads busy; motorcycles read as motorcycles; people show in alleys and on
plazas (the operator's checks in the original: H-T06-3 and M7).

## 7. Idempotence and recovery

The lane and alley tables are rebuilt from the plan and the seed at `init` and on a tier change;
the lists are rebuilt every frame from the camera, so no state survives a frame. Every command
above can be re-run; `shots/T07/` and `.tmp/T07/` are scratch. `golden.json` is regenerated only
by `node tests/street/golden.mjs` when the original's scratch copy changes commit. If culling
ever disagrees with `WHOLE` and the cause is not found within the milestone, ship the `WHOLE`
ranges (correct, more vertices) behind the DEV flag's logic, log it and report the cost. If the
handover at 240–320 m shows a pop or a double that tuning does not remove, move it to 400–560 m
(about 2.2 times the car slots: still under 15% of the original) and log it.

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
