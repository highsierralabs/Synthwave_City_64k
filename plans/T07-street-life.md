---
id: T07-street-life
title: Busy streets
status: done
depends_on: [T00, T02, T03]
owns: [src/street/**, tests/street/**, plans/T07-street-life.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/plan/index.ts, docs/original/moving.md]
budget: 7400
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
- **What changes here**, all to submit nothing that cannot be seen. *As built (2026-12-06), the
  items below changed; the Decision log says why:* bodies shrink over 240–320 m but lamp sprites
  hand over to the far dots over 480–640 m (two lists); a list entry is a chunk of 2 cars by
  **absolute car index** (entry = lane texel + 480 · chunk), not "k slots from the nearest car";
  the nine nearest roads per axis are clipped (j −4..4), not seven; people entries are 16 slots.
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

**As built (2026-12-06; the files win):** `lane.glsl` is `car.glsl` (the car model, shared by
the body, lamp and far programs, both stages). There is no `mirror.ts` and no `agree.mjs`
(Decision log); `tests/street/` holds `lanes.test.ts`, `golden.mjs` + `golden.json`,
`bright.mjs` (steady lights) and `same.mjs` (two frame sequences pixel for pixel). The contract
needs 1 to 10 above were all met by T00 as built: `addSet(records, tpr, null, …, divisor,
capacity)`, `setList`/`commitList(s, n, near)`, `recAt(id, n)`, `drawSet` with an instance
divisor and `setMesh(s, verts, sizes, indices)` (attributes from location 1), `laneSpan(axis,
across, radius, pad, top)` into `SPAN`, `cellSeen(cx, cz, reach, top)`, `onTier`, `setRecords`,
`layerSeed(seed, id)` in `src/rand.ts`, `lap(n, phase)` in `common.glsl`, `state(ADD)` (culling
off), the mirror camera in `F` (`uCam.y` negative, basis flipped, `uCam.w` = pass), `whole` and
`verify`'s culled-against-whole comparison, `shot.mjs` counts, `--frames`, `--dt`, `--move`,
`--mode software`, `--cpu`, `--param`, and the seven `FEAT_*` names. Two points differ from what
§4 assumed: the lane table is read in both stages with `texelFetch(T4, …)` (the far traffic is a
fragment-stage reader and `recAt` is vertex-only), and the far quads are drawn through the lamp
set (`drawSet(lamps, 6, 0, 80 / CHUNK)`) so `drawSet` binds the lane table to unit 4; the
entries are not read. Updates run before the camera's update, so `P` and the frustum planes in
`laneSpan` are the previous frame's: the 12 m pad covers it (shown below).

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

*Amended 2026-12-06 (Decision log):* the draws are 4 + 1 (people are one draw); the entry
capacities are 2,808 lamp/body entries of 2 cars and 855 people entries of 16 slots (the unit test
holds the lists under them for 62 cameras).

**Measured 2026-12-06** (`.tmp/T07/counts.sh`: `shot.mjs --layers street --t 12 --size 1920x1080`;
street layer alone; vertex runs as `shot.mjs` counts them, indices for the bodies):

| View | High: draws, vertex runs (main + mirror) | Medium | Low | Entries at High: bodies, lamps (mirror's), people |
|---|---|---|---|---|
| `street` | 4 + 1, 56,424 + 1,116 = 57,540 | 4 + 1, 44,712 | 3 + 0, 27,336 | 115, 325 (31), 58 |
| `side` | 4 + 1, 51,504 + 900 = 52,404 | 4 + 1, 40,764 | 3 + 0, 24,060 | 93, 337 (25), 58 |
| `low` | 4 + 1, 51,264 + 1,008 = 52,272 | 4 + 1, 41,136 | 3 + 0, 24,492 | 94, 326 (28), 59 |
| `plaza` | 4 + 1, 57,696 + 1,008 = 58,704 | 4 + 1, 45,576 | 3 + 0, 25,824 | 100, 348 (28), 65 |
| `canyon` | 4 + 1, 34,008 + 180 = 34,188 | 4 + 1, 25,800 | 3 + 0, 17,112 | 52, 306 (5), 36 |
| `high`, `away`, `top` | 1 + 0, 480 | 1 + 0, 480 | 1 + 0, 480 | 0, 0, 0 |

Every row is inside its bound (Medium: 0.8 of High's bound; Low: 3 + 0, no people). Against the
original's 1.24 M vertex runs and 8 draws at High: 4.6% at `street`, 4.7% at `plaza`, 2.8% at
`canyon`, 0.04% from the air.

List building, `--param t07bench=1` (a DEV update that runs the real update 1,000 times a frame
and prints the mean; the first of the three frames has no frustum yet and draws whole), on a
machine shared with seven sibling executors: 1x `street` 0.0621 / 0.0338 / 0.0284 ms, `low`
0.0606 / 0.0329 / 0.0275 ms; 6x `street` 0.4653 / 0.2959 / 0.2088 ms, `low` 0.4660 / 0.2433 /
0.2232 ms. `fillCars` alone at 1x, `street`: 0.0598 / 0.0276 / 0.0240 / 0.0252 ms. Warm and culled,
1x is at the bound (0.028 ms) and 6x 5 to 12% over it (0.21 to 0.22 ms): the lamps' list now
reaches 640 m (four times the area of 320 m; Decision log). Busy machine: T14 times it on an idle
one.

Bytes ledger (`npm run size -- street`, marginal packed bytes, budget 6,800; siblings were editing,
so a few bytes of noise): first whole build 7,518; after the colours moved to the fragment stage
and the people's off-screen branch went 7,398; lane selection and sidewalk line inlined 7,358
(558 over); re-measured at the end **7,374 (574 over)**, the 16 bytes being siblings' shared context. Each switch off, measured alone against 7,518: `FEAT_WHEEL_RING` −32,
`FEAT_BUS_WINDOWS` −152, `FEAT_CAR_TRIM` −168, `FEAT_COAT` −48, `FEAT_UNDERGLOW` −48,
`FEAT_BLOCK_PEOPLE` −548, `FEAT_BIKES` −90. **All five "first to go" off together: 6,980, still 180
over.** The rest is the two operator features (`STR-13` 548, `STR-07` 90), which this task does not
cut (orchestrator's ruling, Scope).

Fidelity table (`docs/original/moving.md` §1.4 classes; end state kept, simplified (how) or cut
(why, bytes)):

| Id | Class | Lands in | End state |
|---|---|---|---|
| `STR-08` head and tail lamps | signature | M3 | kept, simplified: three sprites a car, not five (each end's pair is one sprite with two cores at the lamps' places; one core on a motorcycle; the roof beacon only on taxis and emergency cars); handover to the far dots over 480 to 640 m (the original 620 to 880 m); mirrored within 160 m only, faded from 120 m |
| `STR-10` far traffic | signature | M2 | kept: one quad per road, the original's per-pixel two-car evaluation and Gaussian spots with the footprint in the variance; lamps fade in over 480 to 640 m |
| `STR-09` light on the road | supporting | M2 | kept, simplified: drawn by the far shader at every distance (no road-light quads); the pool keeps its two-beam analytic shape near and becomes a Gaussian of the same energy once a pixel spans metres; smear and underglow are Gaussians; all of it fades out over the lane's outer 0.8 m so no lane edge shows, so a pool no longer spills into the next lane, and the emergency strobe's 8 m throw stops at its lane |
| `STR-01` bodies | supporting | M4 | kept: the original's 34-vertex, 42-triangle three-shape mesh (from a 153-character string), indexed; shrinks away over 240 to 320 m (the original drew bodies to 880 m); not mirrored (the original mirrored them) |
| `STR-07` motorcycles | supporting | M4 | kept (`FEAT_BIKES`, 90 bytes) |
| `STR-11` sidewalk crowds | supporting | M5 | kept: the original's per-face crowds, its district shares, standing share and walk; list entries of 16 slots per block face |
| `STR-13` alley and plaza people | supporting | M5 | kept (`FEAT_BLOCK_PEOPLE`, 548 bytes): alleys from the original's table (equal to it, golden), plaza rings, crossings, standing, window-shoppers |
| `STR-02` paint and trim colours | subtle | M6 | kept |
| `STR-03` lamps painted on the body | subtle | M6 | kept |
| `STR-04` skirts, stripes, roof lines, taxi sign, emergency bar | subtle | M6 | kept, simplified: the emergency light bar shows one colour at a time across the whole bar (red, then blue) instead of red on one half and blue on the other; behind `FEAT_CAR_TRIM` (168 bytes) |
| `STR-05` bus windows and sign | subtle | M6 | kept (`FEAT_BUS_WINDOWS`, 152 bytes; off also drops the van's door window) |
| `STR-06` wheels and accent ring | subtle | M6 | kept: wheels cut to discs (stadiums on buses); accent ring behind `FEAT_WHEEL_RING` (32 bytes) |
| `STR-12` the figure | subtle | M5, M6 | kept: the SDF figure, umbrella, lit details, rim; long coat behind `FEAT_COAT` (48 bytes) |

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

- [x] 2026-12-06 Sections 2 and 4 checked against the files as built and amended (the files win;
  Decision log).
- [x] 2026-12-06 M1 lists and tables. `lanes.ts`: lane table, alley table, `fillCars`,
  `fillPeople`. `npx vitest run tests/street`: 7 passed: the lane table at densities 1, 0.6, 0.35
  and the alley table equal the original's at 9e8f90c bit for bit (sha256 in `golden.json`, made
  by `node tests/street/golden.mjs` from the original's `createCityPlan` and `pack.ts` read with
  `git show`; 61,681 / 47,782 / 36,494 car slots, 5,163 alleys); for 62 cameras (across the tile
  and its edges, 1.8 to 500 m high, every heading, loop phases 0 to 0.9999) every car within 640 m
  in a 100° wedge is in a lamp entry, every one within 320 m in a body entry, every one within
  160 m in the mirror's prefix, and the culled list is a subsequence of the whole one. Seen
  failing once: with the index range's last car dropped (`i <= i1 - 1`): "car 90 of lane 193 at
  -23.9, 59.1 …: expected false to be true". (A first sabotage, the start margin +0.3 instead of
  −0.25, passed: the 12 m pad covers it, so the margin is not what holds coverage.)
- [x] 2026-12-06 M2 far traffic and the road light, M3 lamps and the mirror, M4 bodies and
  motorcycles, M5 people, M6 subtle details: all written in one pass and then compared view by
  view (below).
- [x] 2026-12-06 Culled against whole, 0 differing pixels: `npm run verify -- --layers
  probe,street,post`: `VERIFY OK`, 16 of 16 views "same" packed against unminified and culled
  against whole (lists e.g. `low` 77 bodies / 266 lamps / 89 people entries). Moving camera
  (8 m a frame, the update one frame behind): `shot --view low --t 12 --frames 6 --dt 0.25 --move
  0,0,-8`, culled against `--whole 1` with `node tests/street/same.mjs`: 0, 0, 0, 0, 1, 0 pixels
  (1 level); the same culled sequence shot twice differs by 0, 0, 0, 0, 1, 2 pixels (1 level), so
  that is T00's load-to-load noise, not culling. Loop seam (`--t 4095.5 --frames 4 --dt 0.25`):
  culled against whole 0, 0, 1 (1 level), 0; frame-to-frame change 107,454 / 102,088 / 99,771
  pixels, no jump across 4096 s.
- [x] 2026-12-06 Steady lights: `--view street --t 20 --frames 6 --dt 0.0166667 --post 0` over the
  probe's constant-depth floor, `node tests/street/bright.mjs`: software rasteriser 2445 2450 2409
  2340 2330 2323, 1.1%, `STEADY OK`; GPU 2447 2446 2403 2334 2325 2320, 1.1%, `STEADY OK`. Seen
  failing with the lamps made to blink at 30 Hz: 27.2%, `STEADY FAILED`. (With T05's real ground
  not yet tried: it was half-written.)
- [x] 2026-12-06 Pictures beside the original (`npm run compare -- --layers street,post`), each
  opened: `street` (same vans, cars, people at the same places; pools first had hard lane edges,
  fixed by fading road light over the lane's outer 0.8 m; then soft, a little narrower than the
  original's), `low` (identical car and crowd placement; the cross streets between 320 and 880 m
  were dimmer and smeared, fixed by the 480–640 m lamp handover; my red tail smear was too long,
  shortened), `high` (rivers of white and red, near-identical; my nearest cross streets a little
  dimmer), `top` (the same grid of rivers; similarity 86.8 is bloom texture), `plaza` (identical
  people on rings, crossings, standing; mid-distance car dots now close to the original's;
  640–880 m still a little dimmer), `side` (cars, lamps, figures and lit details identical; the
  underglow was too narrow, widened to sigma 1.1 m across; the distant emergency car's blue throw
  is narrower: it stops at its lane), `low` at Midnight, `side` at Miami. Whole city (`npm run
  compare -- --view street,low`, all layers as the siblings had them): 98.5 and 99.1, traffic and
  crowds identical in placement.
- [x] 2026-12-06 Frame cost counted at High, Medium, Low (section 6), CPU cost of the lists measured
  (section 6), bytes measured (section 6). `npm run check:task -- T07`: `PASS T07-street-life`.
- [ ] Over budget: 7,358 against 6,800; 6,980 with all five "first to go" switches off. Waiting on
  the orchestrator (section 12).
- [x] 2026-12-07 review round 1, finding 11 (`.tmp/review/r1-findings.md`), confirmed and fixed:
  at High (density 1) a cell with share 1 (lowrise alleys, or a plaza) asked for
  `240 + 6` slots, so `fillPeople` emitted a sixteenth group, entry `15 * 1600 + cell` >= 24000,
  which `people.glsl` reads as a block face of sidewalk (seed 1984, plaza cell 1503: entry 25503,
  sidewalk line 37, block 23). That group's own slots (240 to 255) are never shown in a cell, so
  the count is now capped at 240 (15 entries) in `src/street/lanes.ts`. This is this build's
  encoding, not the original's (it keeps cells and sidewalks in separate instance fields). New
  test in `tests/street/lanes.test.ts` (a camera in every cell, sidewalks off, every entry below
  24000): failed before (`camera in cell 0: expected 25559 to be less than 24000`), passes.
  Pictures `--view street` and `--view plaza` (sky, ground, buildings, street, post) before and
  after: 0 differing pixels; vertices 56,424 to 56,328 and 57,696 to 57,408. Bytes (`npm run
  size -- street`, back to back): +6 marginal, -8 file.
- [x] 2026-12-07 (T00's review-fix executor, round 2, by the orchestrator's brief) The cars' laneSpan
  pad in `src/street/lanes.ts` is 6 m (was 12: the extra 6 m covered a frame of camera lag that
  round 1 removed; the largest car half-length is 5.75 m). 286 frames rendered with both pads on
  SwiftShader (13 poses, turning 1.56 rad in 13 steps, at time frozen and stepping 0.37 s; desktop
  street, plaza, roof, high, canyon, side, low, mega, foot and phone street, high, canyon, plaza):
  0 pixels differ, while 1 to 9% of the street entries go (desktop street 128 of 7,342, foot 198 of
  2,214). Evidence and bytes in `plans/T00-foundation.md` Progress, 2026-12-07.

- [x] 2026-12-07 (orchestrator, review round 3, finding 7) The lane pad is back at 12 m. At 6 m a
  lamp halo, which has a least size in pixels, can reach past the pad at low resolution and long
  range (the reviewer's case: about 9 m of half-width at 500 m in a 160-pixel-wide scene; by the
  same rule about 7.5 m at 880 m in a 336-pixel-wide one, which the governor's lowest scale on a
  phone could reach). No picture differed at 6 m at desktop or phone size, so this is a margin,
  not an observed fault; the performance task may set the pad from the halo's size at the lowest
  resolution it allows. The cost is 1 to 9 percent more list entries.
- [x] 2026-12-07 (orchestrator's executor, review round 4) The lane pad is 14 m (`span(axis, across,
  radius, 14, 4)` in `src/street/lanes.ts`, with the reason in its comment): T14 found the lowest
  render height a phone reaches is about 195 pixels (Low at scale 0.5, landscape, address bar
  showing), and 12 m covers a lamp halo's least size only down to about 215. The reviewer's
  finding 8 itself (a 48-pixel render height) was dismissed by the orchestrator. No test beyond
  the gate: `npm run gate` GATE OK (verify OK). About 16 bytes measured on the whole file, which
  is zopfli noise for one changed digit.

## 9. Surprises and discoveries

- 2026-12-06 The original's car model is cheap to port exactly: the lane table and the alley table
  equal the original's bit for bit at the first run, and the same seed and time put every car and
  every person where the original has them (compare pictures). Same vans, same buses, same
  umbrellas.
- 2026-12-06 **The far shader loses cars on roads seen edge-on.** A road crossing the view at a
  grazing angle is about two pixels tall at 500 m; the far shader picks one lane per pixel and
  draws dots only inside the road quad, so most lanes' cars vanish and the rest are clipped to two
  rows. Sprites (2.4 px half-size) do not have this. The original hid it by handing over at 880 m;
  a 320 m handover showed it plainly in `plaza` and `low`. Hence the 480–640 m lamp handover.
- 2026-12-06 A pool wider than its lane, cut at the lane's edge by the far shader's lane choice,
  showed a hard straight edge at about 9% of the pool's peak (`street`, row 700: 39 → 0). The
  plan's guess (sigma ≤ 0.8 m keeps the cut under 5%) was not enough on black asphalt; fading the
  road light to zero over the lane's outer 0.8 m removed the edge.
- 2026-12-06 `npm run verify` with every layer timed out once waiting for the first frame (60 s)
  while siblings were editing; a `shot.mjs --layers all` right after drew the city without error.
  Retried at the end (section 12).
- 2026-12-06 `shot.mjs`'s set lines read "N of 480 records in the list" for layer-filled lists:
  N is the entry count, 480 the record count; they are different things for this layer.
- 2026-12-06 A `node -` heredoc containing JavaScript template literals had its backticks run by
  the shell again (as AGENTS.md says); it emptied three words of a comment, fixed with the file
  tools. A `cat > /dev/null &&` in front of a heredoc waited on stdin until stopped.

## 10. Decision log

- 2026-12-06 **Entries by absolute car index.** An entry is (lane texel, chunk) with chunk = car
  index / 2, so a chunk means the same cars whatever the camera does: the GPU needs no
  camera-relative `q` for near cars (it places car i at its own tile coordinate and `place()`
  wraps it), the CPU turns the clipped stretch of a lane into an index range, and culled and
  whole lists are made of the same entries in the same order. The plan's "k-th car from the
  camera" slots would have depended on the camera of the frame the list was built in, which is
  the previous one (updates run before the camera's).
- 2026-12-06 **Chunks of 2 cars, not 8 (then 4).** At 4: 80,160 vertex runs at `street` (bodies
  44,304); at 2 the wasted slots at the ends of each lane's stretch halve: 63,432 with 8-slot
  people, 57,540 with 16-slot people. Entries stay under 16 bits (480 · 114 < 65,536).
- 2026-12-06 **Bodies to 320 m, lamp sprites to 640 m (handover 480–640 m).** Two lists from one
  walk: the lamp list (every chunk within 650 m horizontally, near part first) and the body list
  (those within 330 m, same order). See Surprises for why the lamps go further. The plan's §7
  fallback (400–560 m) would leave the gap at 560–640 m; 640 m was compared against the original
  at `plaza` and `low` and is close; 880 m (the original's) would cost about twice the lamp
  entries again. Lamps cost 18 vertex runs a car, bodies 126, so the extra reach costs about
  6,000 vertex runs at `street`.
- 2026-12-06 **Two car sets with the same lane table and the same entries**: the bodies' set
  carries the indexed mesh (`setMesh` puts the index buffer in the set's vertex array), and the
  lamp draw must not be indexed. Writing two lists costs one array copy.
- 2026-12-06 **People: one draw, one set, 16 slots an entry.** Cells (sub · 1600 + cell) and
  block faces (24,000 + sub · 6,400 + face) share one program and one divisor; the CPU writes only
  the sub-entries the density and the district's share need, so hidden slots are not submitted
  (22,272 → 15,264 vertex runs at `street`).
- 2026-12-06 **Bodies drawn two-sided, from the original's open mesh** (126 indices; the
  cabin's floor and the axles' tops and bottoms are left out), so the index generator needs no
  winding test. Hidden cars shrink to their anchor (degenerate triangles) instead of a clip
  position.
- 2026-12-06 **Road light fades out over each lane's outer 0.8 m** (`1 - smoothstep(1.2, 2.0,
  |dl|)`) instead of capping the pool's width or evaluating the neighbour lane (twice the fill
  cost on every road pixel). The pool keeps the original's widths (0.7 to 1.74 m).
- 2026-12-06 **The colours of a car body are computed in the fragment stage** from its two hashes
  (flat varyings), not passed as five flat varyings: −120 bytes.
- 2026-12-06 **No `mirror.ts` and no `agree.mjs`** (transform-feedback agreement of GLSL and a
  TypeScript mirror). What they would prove is covered by what was run: the tables equal the
  original's (golden); the CPU's coverage of every car is proven in TypeScript (unit test); that
  the GPU draws the same cars as the original is shown by the compare pictures (same cars at the
  same places in every view); and that culling never drops a car the GPU draws is `verify`'s 0
  differing pixels in 16 views, a moving sequence and the loop seam. The cost of the agreement
  harness (two tools, a GL test page) bought nothing these do not.
- 2026-12-06 Mirror lamps fade out from 120 to 160 m (the pass is read from `uCam.w`) so the
  near prefix's edge does not show in the reflection.
- 2026-12-06 The mesh is a 153-character string (x at 1/16 m, y and half widths at 1/40 m; at
  most 6 cm off the original's numbers where a quote or backslash code was moved one step);
  `.tmp/T07/mesh.mjs` generated it.

- 2026-12-06 (orchestrator, closing the task; the commit time is the true time) **Budget ruling:
  7,400, provisional; nothing is cut here.** Measured 7,374 with everything on, 6,980 with the
  five first-to-go switches off. The motorcycles (90) and the people in alleys and on plazas
  (548) were the operator's own requests in the original and stay on. The whole build is over
  the cap before cuts; the squeeze (T16) chooses in R4's order, and this layer's five switches
  (car trim 168, bus windows 152, coat 48, underglow 48, wheel rings 32) are `subtle` picture
  rungs that go after menu extras and the radio. Design D-22.
- 2026-12-06 (orchestrator): plan set `done`. Recorded as open, not blocking: the list-building
  cost with the CPU slowed six times is 5 to 12 percent over the plan's 0.2 ms bound on a busy
  machine (T14 measures it idle); cars between 640 and 880 m are a little dimmer than the
  original's and the tail lamps of the cars ahead read weaker in the street view (the
  orchestrator opened that pair); both go to the fidelity pass (T15).

## 11. Contract change requests

None. Everything §4 asked of T00 exists as built.

## 12. Outcomes and retrospective

**State (2026-12-06): everything built and checked except the byte budget.** The plan stays
`in-progress` because section 6's `npm run size -- street` ≤ 6,800 does not pass: 7,358 with every
feature, 6,980 with all five "first to go" switches off. What is left over the budget is less
than the two operator features (`STR-13` 548, `STR-07` 90), which this task does not cut. The
orchestrator's choices: raise the budget by 180 to 560, or rule a cut of `STR-13`/`STR-07`.
No row of "What is agreed" is touched.

Against the purpose: the streets are busy with the original's own cars, vans, buses, motorcycles
and people, at the original's places for the same seed and time; white and red rivers to the far
fade from the air; pools, smears and underglow on the road. Every fidelity row is kept or
simplified (section 6); nothing is cut while the switches are on.

Frame cost (section 6): 4 + 1 draws, at most 58,704 vertex runs (`plaza`, High), 4.7% of the
original's 1.24 M; 480 from the air. Lists: at most 115 body, 348 lamp and 65 people entries in
the named views. List building 0.028 ms at 1x and 0.21–0.22 ms at 6x warm, on a busy machine.

Checks run (section 8 has the output): `npx vitest run tests/street` 7 passed;
`npm run check:task -- T07` PASS; `npm run verify -- --layers probe,street,post` VERIFY OK (16
views, packed and culled-against-whole, 0 differing pixels); `npm run verify -- --layers
post,sky,ground,buildings,street` VERIFY OK; steady lights 1.1% on software and GPU; moving and
loop-seam sequences culled against whole at noise level. The full `npm run verify` (every layer
and the probe) timed out waiting for the first frame twice, and also without `street`, so the
cause is elsewhere; `post,holo` and `post,air,beams` (no timeout) failed on their own pictures.

Not verified: any phone, `mediump`, Firefox or WebKit pictures of this layer; the steady-lights
check over T05's finished ground; timings on an idle machine; the human checks (busy streets,
motorcycles read as motorcycles, people in alleys and on plazas); motion judged by eye beyond the
counted sequences (no handover pop was looked for frame by frame: the cross-fade is a smoothstep
and the coverage test holds every car within 640 m, but nobody watched it).
