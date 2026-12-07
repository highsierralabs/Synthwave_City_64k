# Synthwave City: inventory of the moving and additive layers

Scope: `src/layers/streetlife`, `src/layers/airtraffic`, `src/layers/beams`, `src/layers/holograms` of
`C:\highsierralabs\Synthwave_City`, plus plans T06, T07, T08, T09 and T13. Written 2026-12-06 from
reading the source; nothing was built or run. Paths below are relative to
`C:\highsierralabs\Synthwave_City\src\layers\` unless they start with `plans/` or `src/`.

Evidence marks: **[R]** read in the code; **[P]** stated in a plan (measured by its author, on an RTX
4070 SUPER, seed 1984 unless noted); **[C]** computed by me from the code's formulas; **[I]** inferred,
not checked. Counts that depend on the seed say so.

Shared facts every layer relies on (from `src/contracts`):

- World: one tile `TILE = 6400` m, 40 x 40 cells of `CELL = 160` m; every 4th grid line an avenue.
  Street: lanes at 2 and 6 m from the centre line, carriageway half 8 m, corridor half 12 m. Avenue:
  lanes at 4, 8, 12 m, median half 2 m, carriageway half 14 m, corridor half 20 m
  (`src/contracts/constants.ts:27-28`). Sky lanes over avenues only, offset 9 m from the centre line,
  at 90/170/260/360 m (lanes along x) and 130/215/310/410 m (along z) (`constants.ts:39-44`).
- Lanes from `src/city/lanes.ts:17-38`: 360 ground lanes (40 lines x 2 axes; streets 4 lanes,
  avenues 6) and 160 sky lanes (10 avenues x 2 axes x 4 levels x 2 directions). Seed-independent.
- Placement: everything goes through `sc_place(anchor, local)` (`src/contracts/glsl.ts:101-106`):
  wrap the anchor to the nearest copy, then multiply the height by the far fade
  (`1 - smoothstep(uFar.x, uFar.y, dist)`), collapsing the object to a point beyond `uFar.y`.
  `uFar` = 2500/3100 m high, 1900/2400 medium, 1300/1800 low (`src/contracts/quality.ts`).
- Motion: `fract(laps * uLoop + phase)` with integer laps, `uLoop` = time / 4096 s; one lap per
  loop = 1.5625 m/s. Every moving thing in these four layers obeys it; `uTime` is used only for
  flicker, strobes and noise scroll.
- Light scale (architecture.md 5.2): L0 under 0.15, L1 0.4 to 1, L2 1.5 to 4, L3 4 to 10. Additive
  surfaces are dimmed by fog as `colour * (1 - sc_fogAmount(p))`, never mixed with the fog colour
  (a decision every one of the four layers reached independently).
- Quality density: high 1, medium 0.6, low 0.35; crowds off at low; reflection pass off at low,
  half-size at medium and high (`src/contracts/quality.ts`).
- Draw order bands: opaque 0, beams 100, holograms 200, sprites 300.
- **No layer in this part does any per-frame CPU work.** All four `update()` functions are empty
  (`streetlife/index.ts:187`, `airtraffic/index.ts:188`, `beams/index.ts:120`, `holograms/index.ts:177`).
  Every instance buffer is filled once in `init` and never uploaded again. Everything that moves is
  recomputed in vertex shaders every frame (and a second time in the reflection pass, where reflected).

---

## 1. Street life (`streetlife/`, plan T06)

### 1.1 The core idea

A lane's cars are not stored. Each ground lane is one texel of a 40 x 12 RGBA32F texture
`uLaneTex` (`streetlife/pack.ts:88-126`, uploaded at `streetlife/index.ts:79-86`): x = signed offset
of the lane from its road's centre line, y = dir x laps, z = car slots in the lane (0 = no lane),
w = phase. Row = axis x 6 + side x 3 + slot. Car i of a lane sits at

```
coordinate(i) = fract(dir*laps*uLoop + phase + (i + (jitter_i - 0.5)*J) / count) * TILE
J = clamp(1 - 16/spacing, 0, 0.5)     (MIN_GAP 16 m: no two cars closer than 16 m centre to centre)
```

(`streetlife/pack.ts:187-190`, GLSL `sl_car` at `streetlife/shaders.ts:56-73`). Per-car randomness is
`sc_hash33(laneId, carIndex, 1|2|3)` with `laneId = line + row*64`. The GPU draws a fixed grid of
instance **slots**, each meaning "the k-th car from the camera in lane row r of the j-th road from
the camera"; the vertex shader inverts the formula to find which car that is this frame
(`sl_placed`, `streetlife/shaders.ts:131-152`): `q = (camAlong/TILE - fract(lane.y*uLoop + lane.w)) *
count`, car index `floor(q + 0.5) + k`, offset `(idx - q + jitter) * spacing`. Beyond the handover
distance the same function is evaluated per pixel on one quad per road (far traffic).

Lane packing (`streetlife/pack.ts:88-126`): target spacing per lane `30 + 10h` m (avenue) or
`33 + 13h` m (street), divided by `trafficDensity = sqrt(quality.density)` (1, 0.775, 0.592), count
`round(6400/target)` clamped to 1..228. Speeds in laps (x 1.5625 m/s), inner lane fastest
(`pack.ts:75-76`): avenue slots 18-21 (28-33 m/s), 14-17 (22-27 m/s), 10-13 (16-20 m/s); street
slots 9-11 (14-17 m/s), 6-8 (9.4-12.5 m/s). 12% of slots empty (`SKIP_CHANCE`, `pack.ts:28`).
Cars in the tile: 53,745 high, 41,651 medium, 31,790 low [P]. Traffic keeps right; cross traffic
passes through itself at intersections (accepted in the plan).

Vehicle mix (`pack.ts:30-37`, shader `shaders.ts:67-71`): bus 6% (a van instead in the inner lane),
van 15%, motorcycle 10%, car the rest; independently taxi 6% and emergency 0.6%, which are always
cars. Measured share of motorcycles 9.3% [P].

### 1.2 Feature rows

Instance numbers: the near-car slot grid has `2 axes x (2*lines+1) x 6 rows x (2*reach+1)` slots,
`lines = ceil(880/160 + 0.5) = 6`, `reach = ceil(880/minSpacing) + 1` (`pack.ts:205-228`). Handover
end = `min(880, 0.8*fadeStart)` = 880 m at every tier (`index.ts:99`). Measured: **9,828 / 7,644 /
6,084** slots at high / medium / low [P]; my computation from the formula gives the same three
numbers [C] (minSpacing about 30.05, 38.8, 50.8 m; reach 31, 24, 19). The three near-car meshes
(bodies, lamps, pools) share one instance buffer `aSlot` (vec4: axis, road offset j, lane row 0..5,
car offset k) (`index.ts:129-151`). Many slots draw nothing: a street has only 4 of its 6 rows,
12% of cars are skipped, and the square slot grid reaches past the 880 m disc; I estimate a third
to a half of slots hold a visible car [I].

| Id | What the viewer sees | How it is made | Motion / beat | Cost character | Source | Bytes (approx) |
|---|---|---|---|---|---|---|
| STR-01 | **Car bodies**: dark low-poly wedge cars, vans, stretched buses, motorcycles with riders, within 880 m (3D distance, so none from above ~880 m altitude). Dark paint (L0), sky tint on top faces, the street's neon streaking along the flanks as they pass | One 34-vertex, 42-triangle mesh carrying **three shapes per vertex** (`position` = car, `aAlt` = van, `aBike` = motorcycle), parts: 0 body prism (5-point side profile extruded), 1 cabin frustum, 2 two axle boxes (`streetlife/mesh.ts:113-170`). Bus = van x (2.13, 1.48, 1.24). Car length varies 0.94-1.06. Dimensions: car half 2.25 x 1.26 tall x half-width 0.95; van 2.7 x 2.1 x 1.02; bike 1.05 x 1.62 x 0.4 (`mesh.ts:22-39`). No normals: flat shading from `cross(dFdx, dFdy)` of the local position (`shaders.ts:213-218`). Opaque, depth-written | Placed per frame in the VS from `uLoop` (STR model above); turned to the travel direction by `sl_turn` | Vertex-heavy: 9,828 instances x 34 verts, each vertex running the full `sl_placed` (texelFetch + two `sc_hash33` + `sl_dims` ...) plus a third hash; empty slots are culled by writing a clip position outside the volume, after the work. Reflected: drawn again in the reflection pass. Fragment moderate | `streetlife/index.ts:131-140`, `mesh.ts`, `shaders.ts:159-193` (VS), `195-347` (FS) | mesh.ts 7.4 KB; CAR_VERT 1.5 KB, CAR_FRAG 7.3 KB GLSL |
| STR-02 | **Body paint and trim**: six dark paint colours (near-black, maroon, teal, violet, grey, rust), taxis yellow-brown, emergency grey, buses near-black tinted by the block's neon | `CAR_FRAG` paint table (`shaders.ts:229-235`); `vTint = sc_neon(cell palette)` read from `uCellTex` per vertex; a value-noise streak `smoothstep(0.5,0.85, noise((along+x)*0.07, ...))` puts the block neon on flanks and glass (`shaders.ts:238-240`) | Streak slides as the car moves (uses its along coordinate) | Two noise lookups per pixel | `shaders.ts:229-242` | in CAR_FRAG |
| STR-03 | **Lamps painted on the body**: tail lights in three styles on cars (full-width bar, two blocks, segmented bar), bars on vans/buses (+ a high bar on buses), headlamps as two slots or a full-width light bar; motorcycle single lamps | Analytic filtered rectangles (`sl_rect` from `sc_line`) on the faces whose normal is along x; tail x5.5, head x7 (L3) (`shaders.ts:244-273`) | Static | Cheap | `shaders.ts:244-273` | in CAR_FRAG |
| STR-04 | **Lit skirts, route stripes, roof lines**: an accent-colour line along each flank at sill height, a route stripe on vans/buses, a neon roof line on 55% of cars, taxi roof sign (yellow x3), emergency red/blue light bar (x9) | Filtered lines on side/roof faces; accent colour from 6-way palette pick (magenta 30%, cyan 28%, violet 18%, orange 12%, green 7%, yellow 5%) (`shaders.ts:86-89, 274-304`) | Emergency bar strobes: `fract(uTime*1.9 + seed)`, double flashes, scaled by `uMotion` (`shaders.ts:108-112`) | Cheap | `shaders.ts:274-304` | in CAR_FRAG |
| STR-05 | **Bus saloon windows and destination sign**: a band of warm or cool lit windows down each side, an orange sign over the windscreen; van windscreen and door window | `sc_pulse` window row on the flank, interior colour warm (1, .74, .42) or cool (.5, .9, 1) (`shaders.ts:307-324`) | Static | Cheap | `shaders.ts:305-324` | in CAR_FRAG |
| STR-06 | **Round wheels** (two per car, axle pairs on buses), dull hub, lit accent ring on 20% of cars | The axle box's outer faces are cut to a disc with `discard` after all derivatives (`shaders.ts:325-343`) | Wheels do not spin | One discard path | `shaders.ts:325-343` | in CAR_FRAG |
| STR-07 | **Motorcycles** (operator request, plan T06 M7): slim tank and fairing, a rider leaning forward with a helmet in the paint colour and a lit visor, one head and one tail lamp, narrower light pool | Third shape in the same mesh (`mesh.ts:121-135`); rider colouring `shaders.ts:281-285`; lamp sprite pair collapsed to one (`shaders.ts:394-398`); pool 0.6 width (`shaders.ts:457`); far dash power 0.55 (`shaders.ts:586`) | As cars | Free (same draw) | as cited | small share of mesh.ts and shaders |
| STR-08 | **Lamp sprites**: two headlights (ice-white to gold), two tail lights (signal red, 22% leaning magenta), a roof beacon on taxis (yellow) and emergency cars (red/blue strobe x10). From the street only the end pointing at you shows; from above both ends show faintly. Thin horizontal anamorphic streak on headlights | 5 camera-facing quads per car slot (20 verts, 10 tris), additive One/One, `RENDER_ORDER.sprites` (`index.ts:142-145`). VS: lamp position in car frame, visibility `sl_headShow`/`sl_tailShow` (`shaders.ts:99-104`), sprite pulled 0.45 m towards the camera, size head 0.6 m / tail 0.5 m half-size, **held at >= 2.4 px** and dimmed to 0.45 when held (`uLamp`, `index.ts:108`), core widened when held (`shaders.ts:351-419`). FS: `exp(-r2*k)` core + 0.16 halo + streak (`shaders.ts:421-434`) | Head x6, tail x4 (L3). Faded by `fadeNear` over 620-880 m | Vertex-heavy (same `sl_placed` per vertex, 20 verts x 9,828), small fill each; **reflected** | `index.ts:142-145`, `shaders.ts:351-434` | LAMP 3.2 KB GLSL |
| STR-09 | **Light on the road**: a headlight pool 20 m ahead (two beams merging into one widening pool), a red tail smear 7 m behind, an accent-colour underglow rectangle under every car; emergency cars throw their strobe 8 m across the carriageway | 3 quads per slot lying on the road (12 verts, 6 tris), lifted 4 cm, polygon offset (-2, -8), `DoubleSide` (a road quad faces up for one travel direction only) (`index.ts:47-68, 147-150`). FS analytic profiles: pool `smoothstep * (1-t)^2.4 * gaussian`, smear `(1-t)^2 * gauss`, underglow rounded rect (`shaders.ts:487-512`). Pool brightness 0.7 at most and dimmer from the street (`sl_poolShow` 0.45 to 1 with camera elevation) | Underglow strength 0.3-1.2, 7% of cars x3.4 over-bright (`shaders.ts:91-95`) | Fill: pools are 20 x 5.8 m quads on the road; near the camera at street level they cover a large part of the lower frame (the plan saw one pool flood the bottom half of the frame at L1.5 before it was capped). Not reflected | `index.ts:147-150`, `shaders.ts:438-512` | POOL 2.9 KB GLSL |
| STR-10 | **Far traffic**: beyond 620 m (cross-fading to 880 m) every car becomes soft dots: a white-gold head dot, a red tail dot, plus its pool, smear and underglow as soft spots, exactly where the car is. From the air the avenues become rivers of white on one side and red on the other, out to the far fade | **One quad per road, 80 in all** (40 lines x 2 axes), each `2*uFar.y` long (6.2 km at high) and as wide as the carriageway, centred on the camera along its axis (`index.ts:154-163`, `shaders.ts:516-533`). FS: works out the lane from the pixel's across offset, reads the lane texel, evaluates `sl_car` for the two cars either side of the pixel, and sums Gaussian spots whose variance has the pixel footprint added (`sl_spot`, `shaders.ts:548-552`); lamps held at >= 0.9 px sigma; a gain up to 2.5x makes up for cars between pixels when the footprint spans several cars (`shaders.ts:554-609`). `uDash = (0.9, 0.29, 0.14, 0.6)` (min sigma, pool, smear, underglow gains) (`index.ts:111`) | Same lane function as the near cars, so no seam; strobes too | **Fill-heavy and ALU-heavy**: covers every road pixel out to 3.1 km; per pixel one texelFetch, 2 x (2 `sc_hash33` + `sl_dims` + 5 Gaussian spots with `pow`). Few vertices. Not reflected | `index.ts:154-163`, `shaders.ts:516-610` | FAR 4.9 KB GLSL |
| STR-11 | **Sidewalk crowds** (medium and high): small dark figures walking the sidewalks within 330 m, shrinking away from 240 m; fullest in lowrise and plaza cells | One quad per person (0.58 m half-width x 2.6 m tall), turned about the vertical to face the camera, **opaque** with `discard` (`index.ts:166-171`, `SL_FIGURE` `shaders.ts:620-650`). Instance grid: 2 axes x 5 roads x 2 sides x 6 blocks x `round(64*density)` people per block face = **7,680 high, 4,560 medium, 0 low** (`pack.ts:271-307`). Density per district 1 / 0.7 / 0.55 / 1 / 0.4 (lowrise, midtown, downtown, plaza, mega). 16% stand still | Each walks one block face from curb to curb and back, `abs(2*fract(laps*uLoop + phase) - 1)` with laps 12-23 (0.5-1.8 m/s); legs scissor with distance walked (`shaders.ts:652-698`) | Cheap geometry (2 tris); fragment SDF of about 10 capsules per pixel on small quads. Not reflected | `pack.ts:268-307`, `shaders.ts:612-698, 790-869` | WALKER_VERT 2.3 KB + figure 2.0 KB GLSL |
| STR-12 | **The figure**: 2D signed-distance silhouette: head, neck, shoulders, torso narrowing to hips, optional long coat (38%), two legs swinging from the hips, counter-swinging arms, optional umbrella (14%); stature 1.52-1.9 m; body bob 3.5 cm. Dark cloth, the block's neon as a rim on the outline, one lit detail per person: open-jacket seam, visor, lit soles, a phone screen, or side piping; umbrella rim glows | `WALKER_FRAG` (`shaders.ts:790-869`); limbs as tapered capsules `sl_limb`; far figures fattened by 0.35 px instead of alpha-to-coverage | Leg swing `sin(walked * PI / 0.72)` | ~12 distance evaluations per pixel | `shaders.ts:790-869` | WALKER_FRAG 3.5 KB GLSL |
| STR-13 | **People between the buildings** (operator request, plan T06 M6): walkers and window-shoppers in the alleys between buildings; on plazas people strolling round rings 24-50 m from the centre, crossing on straight lines, or standing | Alleys are found at init from the plan's boxes: per cell and axis, street-level box extents are merged and every gap >= 3 m is an alley, up to 3 per axis, stored in `uAlleyTex` (160 x 40 RGBA32F) (`pack.ts:411-459`). Grid: 5 x 5 cells round the camera x `round(240*density)` slots = **6,000 high, 3,600 medium, 0 low** (`pack.ts:462-478`, `index.ts:174-179`). In a plaza every slot is a person (55% rings, 15% standing, 30% crossing); elsewhere slot p belongs to alley `p mod 6` and hides if the cell has no such alley; 25% of alley people stand at a shop window (`shaders.ts:702-788`). Same figure shader | Whole laps per loop (ring laps from walking speed 1-1.5 m/s) | As STR-11. Plan: "12,000 more triangles" | `pack.ts:357-478`, `shaders.ts:700-788` | alley table 5.5 KB TS; BLOCK_VERT 4.5 KB GLSL |

### 1.3 Draw calls and budgets (street life)

| Draw | Instances high / medium / low | Tris per instance | Tris high / medium / low | Reflected |
|---|---|---|---|---|
| Car bodies | 9,828 / 7,644 / 6,084 | 42 | 412,776 / 321,048 / 255,528 | yes |
| Lamp sprites | same | 10 | 98,280 / 76,440 / 60,840 | yes |
| Road light (pool, smear, underglow) | same | 6 | 58,968 / 45,864 / 36,504 | no |
| Far traffic | 80 | 2 | 160 | no |
| Sidewalk crowds | 7,680 / 4,560 / 0 | 2 | 15,360 / 9,120 / 0 | no |
| Alley and plaza people | 6,000 / 3,600 / 0 | 2 | 12,000 / 7,200 / 0 | no |

[C] from the code. Main pass 6 / 6 / 4 draw calls; reflection pass 2 / 2 / 0. Triangles main pass
597,544 / 459,832 / 353,032; reflection 511,056 / 397,488 / 0; total about **1.11 M / 0.86 M /
0.35 M**. The plan measured 1,096,615 at high before the alley people were added [P], which matches.
Vertex shader invocations at high: 9,828 x (34 + 20 + 12) = 649 k in the main pass plus 531 k in the
reflection pass, every one running the lane lookup and hashes [C].

T13's uncapped timing put street life alone at 0.2 ms a frame at 2560 x 1440 [P]; T06 later called
uncapped layer timings noise, so treat that as weak evidence.

### 1.4 Importance and what could be cheaper

| Id | Class | Note |
|---|---|---|
| STR-08 head/tail lamps | **signature** | White on one side, red on the other is the street read |
| STR-10 far traffic | **signature** | The rivers of light from above; one quad per road |
| STR-09 road light | supporting | Sells the wet street; costs little geometry |
| STR-01 bodies | supporting | Dark shapes; noticed at street level, invisible from the air |
| STR-11 sidewalk crowds | supporting | Operator asked for busy streets |
| STR-13 alley/plaza people | supporting | Operator request (H-T06-3 passed "the city feels busier now") |
| STR-07 motorcycles | supporting | Operator request; "a bit blocky up close but read as motorcycles" |
| STR-02..06 body detail, STR-12 figure detail | subtle | Only seen within tens of metres |
| Emergency strobe | subtle | 0.6% of cars, but striking when one passes |

Cheaper with little visible change [I]:
- The far-traffic shader already draws every car with its pools and lamps. Moving the handover in
  to 150-250 m would cut the slot grid by roughly the square of the radius (9,828 slots at 880 m;
  each 100 m of radius was "about 1,000 instances" per the plan) and the bodies are under 6 px at
  880 m anyway. On a phone the far shader could carry everything beyond a few hundred metres.
- The road-light quads (STR-09) duplicate what the far shader can draw; running the far shader with
  no near cut-off for the pools would delete a draw and 59 k triangles.
- Lamp sprites: 5 quads per slot, of which the roof beacon is used by 6.6% of cars and a bike uses
  one per end; 2 quads (one per end, the pair drawn as one sprite with two cores) would do.
- The reflection pass draws bodies and sprites again (511 k tris); the ground could fake car
  reflections as vertical streaks from the same lane function.
- The van/bus/bike shapes ride on every vertex (9 floats). Keeping car + one alternate would halve
  the attribute data with little loss beyond bike faithfulness.

What cannot be cheapened without changing the look: the per-lane closed-form model (it is what
keeps near, far and tests in agreement and needs no CPU), the minimum pixel size on lamps (without
it distant lights shimmer), and the right-hand-traffic white/red split.

---

## 2. Air traffic (`airtraffic/`, plan T07)

### 2.1 Craft model

Each sky lane (160 of them) gets `max(3, round(6400/spacing * density))` craft, spacing
`86 + 14*slot + 30h` m (slot 0 lowest) (`airtraffic/pack.ts:111-114`), so a lane holds about 64, 56,
50 or 45 craft at full density by level [C]. Speed `27 + 13*slot + 5h` m/s rounded to whole laps,
clamped 16..44 laps (25-69 m/s) (`pack.ts:105-108`). One `laps` per lane; phases evenly spread with
jitter +-0.3 of the spacing (`pack.ts:55, 144`), so craft never catch each other.
Totals: **8,613 craft at high** with the harness seed [P]; medium about 5,170 and low about 3,010 [C,
expected value of the formula; seed-dependent].

Per craft (16 floats, four vec4 attributes, `pack.ts:58-87`): `aLane` = fixed coordinate + constant
sideways offset, altitude + constant vertical offset, axis, dir; `aMove` = laps, phase, weave
amplitude, weave cycles per loop; `aBob` = bob amplitude, bob cycles, trail length, scale; `aLook` =
seed (multiple of 1/4096), shape, engine palette index, accent palette index. One interleaved
`InstancedInterleavedBuffer` (`index.ts:37-41`), sorted by shape so each hull mesh binds a sub-range.

Motion (`CRAFT_MOTION`, `airtraffic/shaders.ts:26-79`): along the lane
`fract(dir * at_laps(laps, uLoop) + phase) * TILE`, where `at_laps` splits `uLoop` into its top 12
bits and the rest to keep precision in float32 (`shaders.ts:20-23`); sideways weave
`amp * sin(TAU*(cycles*loop + seed))` with period 9-16 s and amplitude 0.25-0.55 of the shape's
lateral room (cars and drones 1.5-3.3 m, haulers 1.1-2.5 m); vertical bob period 5-9 s, 0.6-1.7 m
(haulers 0.4-0.9 m) (`pack.ts:139-147`). Heading follows the velocity vector (lane speed plus weave
and bob velocities); the craft **banks** into its weave, roll = clamp(lateral acceleration x 0.4,
+-0.5 rad) (`shaders.ts:58-71`). Lanes are tubes 11 m sideways, 10 m vertically; crossing levels at
least 40 m apart (`pack.ts:50-52`).

Shape mix per lane level (`pack.ts:134-136`): hauler 20/16/12/8% from the lowest level up, drone 20%,
wedge car the rest (66% overall). Scale 0.9-1.15 car, 0.9-1.1 hauler, 0.8-1.2 drone.
Engine colour: 68% take the level's colour (orange, magenta, cyan, violet from the lowest level up,
so the stack reads as coloured layers from above), the rest any of six neons (`pack.ts:100-102,
149`). Accent colour any of eight entries weighted to magenta and cyan.
Trail length = clamp(speed x (1 to 1.9 s) x (0.7 for drones), 30, 120) m (`pack.ts:148`).

### 2.2 Feature rows

| Id | What the viewer sees | How it is made | Motion / beat | Cost character | Source | Bytes (approx) |
|---|---|---|---|---|---|---|
| AIR-01 | **Wedge flying car** (66% of craft): knife-edge nose widening to the shoulders, short tail, a canopy rising out of the hood, two tail fins | Loft builder: closed rings joined by quads and capped, degenerate triangles skipped (`shapes.ts:70-144`). Car = body 3 hex rings + canopy 2 rings + fin pair: **38 verts, 44 tris** (`shapes.ts:150-169`). Hull local frame x right, y up, z back; length 8.2 m at scale 1 | Lane motion, weave, bank, bob | Vertex work per vertex: full `at_craft()` (about 8 sin/cos, 2 normalize) | `shapes.ts:150-169` | 0.8 KB TS |
| AIR-02 | **Hauler** (8-20%): cab with raked windscreen, a long ribbed container box, two engine pods at the back; 18.6 m long | Body 3 trapezoid rings (open back) + cargo box + pod pair: **36 verts, 54 tris** (`shapes.ts:171-186`) | As above | As above | `shapes.ts:171-186` | 0.6 KB TS |
| AIR-03 | **Drone** (20%): small diamond body with two flat rotor pods, 3.2 m long | Body (point, diamond, diamond) + two double-wedge pods: **36 verts, 30 tris** (`shapes.ts:188-202`) | As above | As above | `shapes.ts:188-202` | 0.5 KB TS |
| AIR-04 | **Hull shading and lit details**: deep indigo hulls (L0) lit by a little sky from above, warm city fog from below, a fog-coloured Fresnel rim, a hint of sun. Car: accent belt line along the flanks, hover pads underneath with moving stripes, rear engine blocks (engine colour x4.5 + white), a roof spine, canopy with inner glow, roof rail and centre spar, fins with a lit trailing edge. Hauler: windscreen and side window panes, accent sill line, hover pad, container ribs, lit slatted colour band per panel, yellow marker dots along the rails (fading to a line when small), red tail lights, rear accent line. Drone: lit nose, engine line, rotor rings in accent colour | `HULL_FRAG` (`shaders.ts:214-315`); normal from `cross(dFdx(vP), dFdy(vP))` turned to the viewer (`at_normal`, guarded against NaN, `shaders.ts:164-168`); face classes side/top/under/rear/front from the normal in hull frame; details are filtered lines, boxes and pulses in hull-local metres. Hull base colour `at_hullBase` (`shaders.ts:174-181`) | Hover-pad stripes scroll with `uTime*2.2` (car) / `*1.6` (hauler) | Moderate fragment; small on screen except near passes. **Hulls beyond 2,000 m are not drawn** (`HULL_DRAW_DISTANCE`, `shaders.ts:12, 210`) | `shaders.ts:174-315` | HULL_VERT 0.9 KB + HULL_FRAG 4.8 KB + FRAGMENT_UTIL 2.3 KB GLSL |
| AIR-05 | **Engine glow**: two engine sprites at the rear of every craft in its engine colour, brightest seen from behind (0.1 from ahead, 1.0 from behind), with a faint flicker and a small horizontal streak | 2 of the 5 sprite quads per craft in the shared light geometry (`index.ts:47-66`); light positions and half-sizes per shape from the uniform table `uLights[15]` (car engines 1.9 m, hauler 2.8 m, drone 1.0 m) (`shapes.ts:218-237`). Sprite VS `at_spriteSize`: **held at >= 2.2 px**, core radius 0.16 of the quad but never under ~0.85 px, gain falls with enlargement and `sqrt(size/drawn)` (`shaders.ts:332-342`). Sprite FS: Gaussian core x6, `(1-r)^3` halo x0.45, anamorphic streak, white-hot `core^2 * luma` (`shaders.ts:358-367`) | Flicker `0.88 + 0.12 sin(uTime*37 + seed)` | Small fill each, but about 43 k sprites at high, all additive, all also in the reflection pass | `shaders.ts:419-455` | in CRAFT_LIGHT_VERT 4.4 KB + LIGHT_FRAG 2.8 KB GLSL |
| AIR-06 | **Headlamp**: white, or tinted yellow/cyan on 60%, brightest head-on with a strong `pow(ahead, 14)` glint and a wide 2.4:1 streak | Sprite k = 2 (`shaders.ts:433-437`) | Static | As AIR-05 | `shaders.ts:433-437` | as above |
| AIR-07 | **Strobe**: white double flash on top of every craft, rate 0.7-1.2 Hz, softened by `uMotion` | Sprite k = 3 (`shaders.ts:438-443`) | `uTime` | As AIR-05 | `shaders.ts:438-443` | as above |
| AIR-08 | **Belly beacon**: red, slowly pulsing (0.55 Hz) under cars and haulers (drones have none) | Sprite k = 4 (`shaders.ts:444-447`) | `uTime` | As AIR-05 | `shaders.ts:444-447` | as above |
| AIR-09 | **Light trails**: a tapered ribbon 30-120 m long behind every craft in its engine colour: two hot exhaust lines inside a soft glow, brightest at the engine and fading to nothing, faint flicker. From afar the lanes become continuous coloured streaks in four coloured levels; the trail follows the craft's own past weave and bob, so it curves | One ribbon per craft in the same geometry as the sprites: 4 cross-sections at 0, 0.14, 0.48, 1 of the length (8 verts, 6 tris) (`index.ts:23, 55-61`). VS: each cross-section is placed where the craft was `along*len/speed` seconds ago (re-evaluating `at_sway` in the past), turned to face the camera about the lane axis (`sc_axisBillboard`), half-width = engine separation (only as far as the engines are seen side by side) + 2.6 x line width, taper to 0.45, **never under 1.8 px**, dimmed by the same factor; brighter with distance 250-1100 m; faded end-on (`shaders.ts:456-488`). FS: two Gaussian lines + 0.16 glow, `(1-a)^1.6` fade, noise flicker `uTime*7` (`shaders.ts:369-380`). `centroid` varyings and clamps against a MSAA NaN (`shaders.ts:346-357`) | Moves with the craft; trail per craft table `uTrail[3]` (`shapes.ts:243-248`) | **Fill and overdraw**: 8.6 k additive ribbons, each at least 3.6 px wide on screen and up to 120 m long; near ones are large. Reflected | `shaders.ts:369-380, 456-488` | in the light shaders above |
| AIR-10 | **Freighter hero ship** (2 of them): a 200 m container ship of the sky: hex hull, six coloured container stacks with lit bands, posts and top rules, a superstructure with a wall of lit windows and a cyan bridge strip, a mast, keel fin, two engine nacelles with hot orange exhausts; magenta gunwale line, cyan running strips under the keel with dashes moving aft, yellow deck lines. Lights: 20 yellow gunwale lamps, 8 cyan keel lamps pulsing in sequence, red/green side lights, white strobes fore and aft, a red mast pulse, two bridge lamps, two engine glows, two **90 m exhaust plumes** | One merged hero mesh of all three types (each vertex carries its type; the VS drops the other types' vertices): **410 verts, 696 tris** in all (freighter 120 v / 188 t) [C] (`shapes.ts:256-280`). Shader branch `shaders.ts:586-635` with `at_windows` hashed window grids (`shaders.ts:143-153`). Lights: 39 quads (`shapes.ts:384-402`) | Flies above an avenue, underside above every sky lane (>= 432 m) and 28 m above the tallest roof beside it; 6 laps (9.4 m/s); bob 1.5 m at 128 cycles/loop (32 s). Routes from `planHeroes`: the 4 wide ships take the 4 busiest avenues of one axis, avoiding ones beside a megatower, alternating direction (`pack.ts:305-330`) | 6 instances x 410 verts each (each instance runs the whole merged mesh); fragment moderate with window hashes; plumes are large additive ribbons. Reflected | `shapes.ts:256-280, 383-402`, `shaders.ts:586-635` | heroHulls 2.9 KB TS (all types); hero FS 10.8 KB GLSL (all types) |
| AIR-11 | **Airship** (2): a 186 m dirigible (14-sided loft through 9 stations), a gondola, four tail fins with chevron stripes and a red trailing edge, two engine pods. On each flank a **100 x 21 m LED screen** showing a striped synthwave sun over a scrolling cyan grid and a **beat-driven equaliser**; station rings, glowing nose, magenta belt, a belly that breathes between magenta and cyan with a chase pattern and pulses on the beat; gondola windows and a landing grid underneath. Lights: 12 magenta belly lamps pulsing round an ellipse, strobes, red pulses on fins, a yellow gondola lamp, engine glows, two 40 m plumes | Mesh 182 v / 332 t [C] (`shapes.ts:282-297`); screen `at_screen` sampled at 0.75 m LED cell centres with round dots that fade to their average when small (`shaders.ts:528-558, 640-649`); 23 light quads (`shapes.ts:404-419`) | 4 laps (6.25 m/s); bob 3 m at 96 cycles (43 s). Screen: sun stripes scroll `uTime*0.7`, grid rows `uTime*0.5`, equaliser bars re-hash on every beat `uBeat.z`, height x `(0.45+0.55*uBeat.w)`, white peak caps; belly pulse `0.35*uBeat.x` | The screen is the most expensive fragment path in this part (a whole procedural picture per pixel); only 2 ships | `shapes.ts:282-297, 404-419`, `shaders.ts:526-558, 636-678` | at_screen 1.7 KB GLSL; airship branch ~2 KB |
| AIR-12 | **Patrol craft** (2): a 63 m police gunship flying inside the avenue canyon at 190 m and 235 m: hex hull, canopy, swept wings with lit tips, twin fins (one red, one blue, flashing), a roof light bar flashing red/blue, a chequered blue-and-white livery band, hover pads; a **searchlight cone** swinging down to the road and a **pool of light** where it lands. Lights: 4 police-bar sprites, 2 headlamps, wing-tip lights, engine glows, belly strobe, the search lamp (glints when the beam points at the viewer) | Mesh 108 v / 176 t [C] (`shapes.ts:299-329`); FS `shaders.ts:679-712`; 14 light entries (`shapes.ts:421-436`); cone = an axis-billboard from the lamp to the road, half-width 1.1 to 10 m, shimmer noise; pool = an 22 x 22 m quad at y 0.5 with polygon offset (`shaders.ts:779-798, 381-393`) | 10 laps (15.6 m/s); bob 0.8 m. Searchlight swings fore-aft `0.2 + 0.36 sin` at 372 cycles/loop (11 s) and side to side at 585 (7 s) (`shaders.ts:110-114`). Police flash `fract(uTime*1.5)` double flashes, `uMotion` softened. One patrol passes the downtown landmark, one the tallest megatower (`pack.ts:332-342`) | Cone and pool are large additive surfaces when near | as cited | patrol branch ~1.5 KB GLSL |
| AIR-13 | **Hero exhaust plumes** | Axis-billboard ribbons straight astern, half-width 7% to 2.5% of the length, same trail FS (`shaders.ts:799-810`) | Static relative to ship | Large near-camera additive | `shaders.ts:799-810` | in HERO_LIGHT_VERT 4.0 KB GLSL |

Note: the architecture and this brief call the hero ships "CPU-animated". **They are not**: plan T07
chose closed-form motion in the vertex shader (`plans/T07-air-traffic.md:164-165`), and
`airtraffic/index.ts:188` `update()` is empty. Nothing in air traffic is uploaded per frame.

### 2.3 Draw calls and budgets (air traffic)

Six draw calls in the main pass and the **same six again in the reflection pass**: no air-traffic
mesh is put on `SC_LAYER_NO_REFLECT` (`index.ts:105-113`; plan T07 chose this because "trails in
wet streets are a large part of the look").

| Draw | Instances high (medium, low) | Verts / tris per instance | Tris high |
|---|---|---|---|
| Wedge-car hulls | about 5,690 (66%) | 38 / 44 | about 250 k |
| Hauler hulls | about 1,200 (14%) | 36 / 54 | about 65 k |
| Drone hulls | about 1,720 (20%) | 36 / 30 | about 52 k |
| Craft lights + trail | 8,613 (about 5,170, 3,010) | 28 / 16 | 137,808 |
| Hero hulls | 6 | 410 / 696 (one type kept) | 4,176 submitted |
| Hero lights | 6 | 304 / 152 | 912 |

[C]; shape shares are expected values. Measured main pass: 510,642 triangles for 8,613 craft [P].
With the reflection pass about **1.02 M triangles at high** [P], about 0.62 M at medium [C], about
0.18 M at low (no reflection pass) [C]. Air traffic was the single largest triangle share of the
frame (2.98 M of the 3 M budget) [P], and T13's uncapped timing listed it as the most expensive layer
alone, 2.2 ms at 2560 x 1440 against 0.2 to 1.3 ms for the others [P, weak: see note in 1.3].
Vertex shader invocations at high: 8,613 x (about 37 + 28) x 2 passes = about 1.12 M, each
evaluating `at_craft()` with about ten transcendental calls [C].

### 2.4 Importance and what could be cheaper

| Id | Class | Note |
|---|---|---|
| AIR-05 engine glow, AIR-09 trails | **signature** | The coloured streams of light in layers are what reads as "flying traffic" |
| Level colour coding | supporting | Makes the stack read as layers from above |
| AIR-06 headlamps, AIR-07 strobes | supporting | Sparkle; head-on glint |
| AIR-01..03 hulls | supporting | Only within a few hundred metres; under 4 px beyond 2 km |
| AIR-10..12 hero ships | supporting | Big set pieces when one is in view; 6 in the city |
| AIR-11 airship screen, AIR-12 searchlight | supporting | Memorable up close |
| AIR-04 hull detail, AIR-08 beacon, weave/bank/bob | subtle | |

Cheaper with little visible change [I]:
- **Drop air traffic from the reflection pass**, or at least the hulls: halves the layer's cost.
- **Hull draw distance**: 2,000 m is generous; a hull is a few pixels at 500 m. Cutting to 400-600 m
  removes most hull vertex work; lights and trails carry the far picture.
- **Craft count**: 8.6 k is set by "busy". Spacing could double at a modest loss.
- **Trail geometry**: 4 cross-sections could be 2 (a straight quad) beyond some distance; the curve
  from the past weave only shows near.
- **Lights per craft**: 5 sprites could become 2 (one engine sprite with two cores, one
  front/strobe sprite), cutting 60% of the light quads.
- Hero ships: the merged mesh makes every hero instance run 410 vertices to keep about 110-180; three
  draws, or a type-sorted index range, would cut that, but heroes are cheap anyway.

What cannot go without changing the look: the trails (signature), the min-pixel sizing of sprites and
trails (without it the far field aliases into sparkle), and the loop-periodic lane motion.

---

## 3. Beams (`beams/`, plan T08)

### 3.1 Model

Every beam, whatever its kind, is one instance with seven attributes (`beams/pack.ts:34-53`):
`aOrigin` (emitter xyz), `aShape` (length, radius at emitter, radius at far end, kind),
`aLook` (palette index, seed, intensity, position in its fan -0.5..0.5), `aTilt` (angle off vertical:
mid, amplitude, cycles per loop, phase), `aAzim` (base, whole turns per loop, sway amplitude, sway
cycles), `aFan` (opening mid, amplitude, cycles, phase), `aRoll` (base, turns per loop, sway phase,
flare share). Direction is a closed form of `uLoop` (`bm_dir`, `beams/shaders.ts:36-51`):

```
th = tilt.mid + tilt.amp * sin(TAU*fract(tilt.cycles*uLoop) + tilt.phase)
ph = azim.base + TAU*fract(azim.turns*uLoop) + azim.sway * sin(TAU*fract(azim.cycles*uLoop) + roll.z)
c  = (sin th cos ph, cos th, sin th sin ph)
fan angle a = look.w * (fan.mid + fan.amp * sin(...));  roll ro = roll.base + TAU*fract(roll.turns*uLoop)
dir = cos(a)*c + sin(a)*(cos(ro)*e1 + sin(ro)*e2)
```

Every rate is a whole number of cycles per loop (`cycles()`, `pack.ts:98-100`), so sweeps are
continuous over the loop seam. Only shimmer, motes and sparkle use `uTime`.

Emitter choice (`chooseEmitters`, `pack.ts:261-299`): sites are thinned greedily in a seeded order so
no two lit emitters of a kind are closer than 640 m (searchlights; a plaza ring counts as one
emitter, placed first), 240 m (plaza pillars), 650 m (laser fans), scaled by `1/sqrt(density)`
(826/310/839 m medium, 1,082/406/1,099 m low). Megatower pillars are always lit. Seed 1984 at high:
94 of 206 searchlight sites (102 beams), 7 of 21 laser sites (51 beams), 53 of 54 pillars [P].
Medium and low: roughly 0.6x and 0.35x the searchlights, lasers and plaza pillars by area [I];
megatower pillars (10-14) unchanged.

Sites (from `src/city/sites.ts:44-92`, not my part, for context): searchlights on 7% of tall midtown
and downtown roofs (1-3 beams, 700-1400 m) and in rings of 2-4 round half of all plazas (18 m from
the centre, white, 900-1500 m); lasers on 10% of crowned downtown towers (5-9 beams, 1400-2400 m);
pillars on every megatower spire (radius 7-10 m, 2600 m) and on 55% of plazas (3.5-6 m,
1600-2200 m).

### 3.2 Feature rows

| Id | What the viewer sees | How it is made | Motion / beat | Cost character | Source | Bytes (approx) |
|---|---|---|---|---|---|---|
| BEAM-01 | **Megatower pillars**: a column of coloured light rising out of sight (2,600 m) from every megatower spire; a white-hot thread down the middle, a core, a glow several radii wide and a faint halo; bands of brightness rising slowly; drifting haze; a bright pulse climbing the column once per bar; a swell on every beat. The brightest things in the sky after the sun (intensity 1.3) | Ribbon: a 16-segment strip (34 verts, 32 tris), rows closer near the emitter (`index.ts:18-40`), turned about its own axis to face the camera (`sc_axisBillboard`), **half-width = 8 x radius** (24-88 m), never under 1.25 px, dimmed by the widening (`shaders.ts:54-91`). FS pillar branch: Gaussians `exp(-u^2*0.4)` core, `*6` thread, `*0.06` glow, `(1-x^2)^3` halo; along `exp(-1.3t)` fading to 0 over the last half; bands `sin(s/230 m - 0.105 t)` x `sin(s/61 m ...)`, filtered; haze `sc_fbm(s/90 - 0.9t, s/370 + ...)` whose second coordinate creeps along the beam so the noise lattice never shows as beads; rays `sc_noise(u*1.2, 0.45t + s*0.002)`; motes (`shaders.ts:132-156`) | Pulse `exp(-((t - uBeat.y)*14)^2)` climbs once a bar; `1 + 0.3*uBeat.x` swell; all scaled by `uMotion` | **Fill-heavy**: up to 176 m wide, 2.6 km tall additive quads, per pixel one fbm (3 value noises), one noise, one motes hash, several exp. **Reflected** (pillars are the only beams in the reflection pass) | `pack.ts:201-213`, `shaders.ts:132-156` | pillar 0.6 KB TS; pillar branch ~1.6 KB GLSL |
| BEAM-02 | **Plaza pillars**: the same at intensity 0.65 and radius 3.5-6 m, from the plaza floor, 1.6-2.2 km tall | As BEAM-01 | As BEAM-01 | As BEAM-01 | as above | as above |
| BEAM-03 | **Roof searchlights**: 1 to 3 soft white or coloured cones sweeping slowly from tall roofs, 600-1500 m long, widening from 1.4-2.2 m to 10-64 m; tilted 20-60 degrees off vertical. Patterns: a single beam either turning steadily (one rev per 55-150 s) or swaying through a wide arc (0.6-1.3 rad); a pair that scissors through itself (opposite sway) or a V that opens and closes while turning; a tripod turning with its legs breathing in a wave (`pack.ts:139-199`) | Same ribbon, half-width = radius (`shaders.ts:74`); FS searchlight branch: body `edge^1.5` (chord through a soft cone) + core `exp(-9x^2)`, along `(r0/r)^0.6 * exp(-1.9t)` fading over the far 45%; shimmer = (0.35 + 1.3 rays) x (0.15 + 1.7 puffs), rays = two value noises across the beam scrolling at 0.35 and 0.8, puffs = fbm drifting up it at 0.6; motes x6 (`shaders.ts:168-181`) | Tilt wave 16-44 s; turns or sway; per-site rng (`sweep`, `pack.ts:125-137`) | Fill-heavy additive: per pixel 2 noises + fbm (5 value noises = 20 hashes) + motes hash. Not reflected | `pack.ts:119-199`, `shaders.ts:168-181` | 3.6 KB TS; ~1 KB GLSL |
| BEAM-04 | **Plaza searchlight rings**: 2-4 white beams round a plaza moving in loose formation, each lagging a little behind the next, leaning out radially | One shared sweep per plaza cell (`createRng(hashInts(seed, cx, cz, 77))`), azimuth = the light's radial direction, lag `radial*0.35` (`pack.ts:158-168`) | Turning always on | As BEAM-03 | `pack.ts:158-168` | in the above |
| BEAM-05 | **Laser fans**: fans of 5-9 hair-thin, saturated lines from downtown crowns, 1.2-2.6 km long, opening and closing (0.5-0.75 rad +-0.25-0.45, period 9-22 s), turning (one rev per 80-200 s), rolling about their centre line (70%, one rev per 90-240 s), leaning 24-35 degrees +-4-10; never below the horizon (max 79 degrees). A sparkle runs outward along each line | Same ribbon with **half-width = 4 x radius** (0.15-0.24 m radius), never under 1.3 px (`shaders.ts:74-76`). FS: `exp(-5.5x^2)` core nearly constant along, sparkle = `noise(s/3 - 26*uTime)^4 * 4` filtered (`shaders.ts:157-167`). Flicker 18% noise at 6 Hz | Fan geometry in `bm_dir`; per-fan parameters shared by its lines (`pack.ts:215-244`) | Thin, so low fill; long, so many pixels in a line. Not reflected | `pack.ts:215-244`, `shaders.ts:157-167` | 1.5 KB TS; ~0.8 KB GLSL |
| BEAM-06 | **Emitter flares**: a glow sprite at the foot of every beam: pillars a white-hot core with a halo and a thin horizontal anamorphic streak, swelling on the beat; searchlights a core that **glints and grows (7 to 21 m) as the beam sweeps past the viewer**; lasers a small core with a sharp glint (`pow(dot, 220)`) | One camera-facing quad per beam instance (`index.ts:43-48`), `RENDER_ORDER.sprites`, lifted up to 8 m towards the viewer so the roof does not slice it; min size 6 px (pillar) or 3 px; flare share `aRoll.w` divides a fan's flare among its lines (`shaders.ts:194-263`) | Glint from `dot(dir, toCam)`; beat on pillar flares | Small fill; pillar flares reflected | `shaders.ts:194-263` | FLARE 2.7 KB GLSL |
| BEAM-07 | **Motes**: rare bright dots drifting up pillars and searchlights, twinkling | Grid in beam space (cell 14 m pillars / 10 m searchlights), a dot in 5-10% of cells, faded before a dot is under ~2 px (`bm_motes`, `shaders.ts:102-112`) | `uTime` drift and twinkle | One hash33 per pixel | `shaders.ts:102-112` | 0.5 KB GLSL |
| BEAM-08 | **End-on and near fades**: a beam fades when seen along its axis (the flare takes over) and brightens slightly just before; it fades out when the camera flies into it (between 1.5 and 6 radii + 15 m) | `sc_axisFacing` and a near fade (`shaders.ts:79-86, 185-188`) | | | as cited | |

### 3.3 Draw calls and budgets (beams)

Four draw calls in the main pass, two in the reflection pass (`index.ts:94-113`): ribbon + flare for
the "sky" set (searchlights and lasers, on `SC_LAYER_NO_REFLECT`) and ribbon + flare for pillars
(reflected).

| Draw | Instances high (seed 1984) | Tris per instance | Tris high |
|---|---|---|---|
| Sky ribbons (searchlights + lasers) | 153 (102 + 51) | 32 | 4,896 |
| Sky flares | 153 | 2 | 306 |
| Pillar ribbons | 53 | 32 | 1,696 |
| Pillar flares | 53 | 2 | 106 |

[P] counts, [C] triangles: about 7 k main + 1.8 k reflection. Medium about 60% and low about 35% of
the non-megatower beams [I]. Geometry is negligible; **the cost is fill and fragment ALU**. T13
listed beams alone at 0.6 ms at 2560 x 1440 uncapped [P, weak]. The plan never measured the fill
cost of wide ribbons near the camera.

### 3.4 Importance and what could be cheaper

| Id | Class | Note |
|---|---|---|
| BEAM-01 megatower pillars | **signature** | Visible across the whole view; the vertical accents that make the skyline enormous |
| BEAM-03/04 searchlights | **signature** | Sweeping cones are the classic look |
| BEAM-05 laser fans | supporting | Over downtown only, 7 fans |
| BEAM-02 plaza pillars | supporting | |
| BEAM-06 flares | supporting | Searchlight glint is a nice moment |
| Shimmer (haze, rays, bands) | supporting | H-T08-1 "shimmer visibly in motion" still open; a static soft beam reads nearly as well in stills |
| Beat pulse on pillars | supporting | Ties the picture to the music |
| BEAM-07 motes | subtle | |

Cheaper with little visible change [I]: replace the per-pixel fbm (3 value noises, 12 hashes) and
extra noises with one noise octave or a tiny 1D noise texture indexed by (s, time); drop motes;
narrow the pillar halo from 8 radii to 4-5 (most of the pillar's area is the faint `mid` and `halo`
terms); fewer ribbon segments (16 rows exist so the twisting ribbon does not shear; 8 may do for
pillars, which do not twist). Pillars out of the reflection pass would save a second fill of the
widest quads. What cannot go: the minimum pixel width (lasers vanish otherwise), the end-on fade
(otherwise beams pointing at the viewer white out), and the spacing-based emitter choice (random
choice gave nets of beams or nothing, depending on the seed).

---

## 4. Holograms (`holograms/`, plan T09)

### 4.1 Model

Three draw calls, all additive (`AdditiveBlending`), depth-tested, not depth-written, `DoubleSide`,
on `RENDER_ORDER.holograms`, and **all three are reflected** (no layer is set,
`holograms/index.ts:103-121`). Sites (from `src/city/sites.ts`, context): 817 `holoPanel` sites for
seed 1984 [P]: roof billboards over 8% of low roofs and 20% of tall ones (24-70 m wide, height
0.4-0.6 x width, 8-28 m above the roof), avenue panels across the corridor (34 x 15 m) at altitudes
clear of the sky lanes, street banners (18 x 28-46 m, tall) at 30-260 m, and up to two big panels
(90-120 x 40-52 m) beside each megatower (`sites.ts:64-131`). `holoObject`: about 0.75 per plaza
(radius 20-38 m, 55-110 m up) [R], so roughly 60 per city [I: plazas are about 5% of 1,600 cells].
`ticker`: one per odd segment of each megatower (2-3 each, 10-14 megatowers), band height 9-14 m
[R], so roughly 30 [I].

Density (`holograms/pack.ts:58-62`): at density 1 everything is kept; below 1 a site is kept when
`hash < density`, panels 80 m or wider always. Panels: about 817 / 500 / 300 at high / medium / low
[I]. Tickers use `max(density, 0.6)` and wire solids `max(density, 0.5)`: note this keeps only
about 60% of tickers at **medium as well as low**, although the comment says "only the lowest tier
thins them" (`pack.ts:130-131`) [R].

**Inks, not colours.** The atlas holds three inks in the three channels: red = the panel's first
palette colour, green = its partner colour, blue = white-hot. The shader turns them into light,
`inkA*t.r + inkB*t.g + (0.86, 0.95, 1.0)*1.3*t.b` (`holo_ink`, `shaders.ts:11-13`). The partner is
one of three designed pairings per palette entry (`pack.ts:8-22`). So one advert appears in many
colourways, and moods re-tint every billboard.

### 4.2 Feature rows

| Id | What the viewer sees | How it is made | Motion / beat | Cost character | Source | Bytes (approx) |
|---|---|---|---|---|---|---|
| HOLO-01 | **Floating ad panels**: translucent cards of coloured light showing loud invented adverts (wordmarks, suns, palms, cars, planets ...), over roofs, across avenues and streets, beside megatowers; readable from both sides (the back mirrored back to readable and dimmed to 82%). Far away they stay "cards of coloured light" | 3 quads per panel in one instanced geometry, told apart by `position.z` (`index.ts:22-34`): image, projector fan, lamp. Per panel: `aPos`, `aSize` (w, h, yaw, seed), `aLook` (ink A, ink B, wipe cycles, wipe style), `aFit` (ad keeps its aspect, stretched at most 12%, 93% fill), `aRectA`, `aRectB` (atlas rectangles of the two ads) (`pack.ts:64-108`). Ads assigned round-robin per shape (wide or tall) so every ad shows; the second ad is any other of the same shape. Image content x3.1 (L2), with `textureGrad` against the ad's own uv derivatives | See HOLO-04..08 | **Fill and overdraw**: panels are 18-120 m wide; each pixel takes 2 `textureGrad` samples, a value noise, about 6 hashes and many smoothsteps. 817 instances at high, **reflected** | `index.ts:124-135`, `pack.ts:64-108`, `shaders.ts:20-200` | PANEL_VERT 2.9 KB + PANEL_FRAG 5.8 KB GLSL; pack 3 KB TS |
| HOLO-02 | **Scanlines**: horizontal raster lines in panel space, 24-110 per panel (about 0.42 m pitch), creeping upward at 0.35 m/s, brightness 0.42 to 1.2; box-filtered and **gone by the time a line is 2 px** to avoid moire | `sc_pulse` with duty 0.62, then mixed to the average with `1 - smoothstep(0.22, 0.5, fw/period)` (`shaders.ts:149-153`) | `uTime` scroll | Cheap | `shaders.ts:148-153` | |
| HOLO-03 | **Flicker**: 7% noise at 9 Hz plus a 30% dropout on 2.8% of 1/12 s ticks; scaled by `uMotion` | `shaders.ts:112-113` | `uTime` | Cheap | | |
| HOLO-04 | **Glitch bands**: about 6% of the time per panel (6 ticks a second, `hash > 0.94`), a band 3-13% of the image height slips sideways by up to +-0.15 of the width, with extra colour fringing | `shaders.ts:121-126` | `uTime` | Cheap | | |
| HOLO-05 | **Colour fringing**: the ad is sampled twice, shifted +-(0.0012 + 0.003*edge^3) in u (more in a glitch band and at a wipe edge); red from one sample, blue from the other, green averaged: a red/cyan fringe growing towards the panel edges | `shaders.ts:138-146` | | 2 texture reads per pixel | | |
| HOLO-06 | **Wipe between two ads**: 55% of panels switch between two ads on a 20-40 s cycle (whole cycles per loop), with one of four wipe styles (left to right, top down, diagonal, centre out), a bright torn edge and a horizontal tear jitter along it | VS computes the share `k` (`shaders.ts:71-76`); FS `shaders.ts:129-135, 176` | `uLoop` | Cheap | | |
| HOLO-07 | **Rolling bar**: a soft band of extra brightness rolling up the image | `fract(uv.y*0.7 - 0.09*uTime + seed)` (`shaders.ts:155-156`) | `uTime` | Cheap | | |
| HOLO-08 | **Frame and corner brackets**: a thin line inset from the edge, heavier brackets at the corners (17% of the short side), a soft halo; brightens with the beat (`1 + 0.4*uBeat.x`); the image fades to nothing at the quad edge | `sc_line` on the distance to the edge in metres (`shaders.ts:159-170, 177`) | Beat | Cheap | | |
| HOLO-09 | **Projector lamp and fan of light**: under every panel a slim lamp bar with a white-hot middle (x5, beat +30%), and a fan of light from the lamp up to the image, streaked, brightest at the lamp | Parts 1 and 2 of the panel geometry: fan from a foot `clamp(0.2h, 3, 9)` m below the panel, widening from the lamp's half-width `0.5*clamp(0.16w, 2.5, 12)` to the panel width (`shaders.ts:52-67, 179-195`) | Fan streak noise `uTime*0.7` | Fan adds overdraw under every panel | `shaders.ts:52-67, 179-195` | |
| HOLO-10 | **Bob, sway, lean**: each panel bobs 0.7-1.4 m (7 s), sways 0.035 rad (11 s), leans 0.022 rad (9 s), all whole cycles per loop | `shaders.ts:41-47` | `uLoop` | Cheap | | |
| HOLO-11 | **Distance treatment**: lifted with distance (image up to 1.7x, a veil of ink A up to 5x between 150 and 1,500 m) so far panels read as cards of colour; faded at grazing angles; dimmed to 0.14 when the camera is within 3 m (fly-through is a wash, not a white-out) | `shaders.ts:114-116, 172-175` | | | | |
| HOLO-12 | **Wire solids over plazas**: large slowly turning, precessing wireframe holograms 20-38 m in radius, 55-110 m up, in six shapes cycled by site index: **icosphere** (subdivided icosahedron with a small icosahedron inside), **torus** (30 x 12) with an octahedron core, **globe** (24 x 12 lat-long sphere) with an orbiting ticked ring and a moon octahedron, **banded pyramid** with a floating capstone over an inverted small pyramid, **ring stack** (7 annuli counter-rotating) round a long octahedron, **gyroscope** (3 tilted hoops precessing) round an icosahedron. Edges glow (x2.8 plus white), faces carry a little raster-lined light, a plane of light sweeps up through the solid every ~9 s | All objects baked into **one non-indexed mesh** (`wire.ts:306-330`), every vertex carrying its anchor, spin (laps per loop, phase, tilt, precession laps), look and style (21 floats per vertex). Edges drawn from barycentric coordinates: each triangle's vertices carry (1,0,0)-style coords, and a quad's diagonal has that component forced to 1 so it never draws (`wire.ts:76-88`); FS converts to pixels with `fwidth` and draws a line of half-width `max(0.12, 0.006r)` m with a minimum ~1 px (`shaders.ts:264-279`). Triangles per shape [C]: icosphere 100, torus 728, globe 656, pyramid 60, rings 568, gyro 308 | Rotation `holo_rotY(spin) -> rotX(tilt) -> rotY(precession)` from `uLoop` (`shaders.ts:232-234`); bob 1.6 m at 512 cycles (8 s); beat `1 + 0.25*uBeat.x` | Vertex count: about 600 tris (1,800 verts) per object with its stage, ~60 objects, about 36 k tris / 108 k verts [I]; fragment cheap; reflected | `wire.ts`, `shaders.ts:205-293` | wire.ts 14.5 KB TS; WIRE 3.6 KB GLSL |
| HOLO-13 | **Wire stage**: under every solid a soft camera-facing inner glow (radius 1.9r, beat-pulsed), a streaked cone of light from the plaza floor up to the object, and a projector ring on the floor (a ticked annulus plus a small inner ring) turning slowly | `addStage` (`wire.ts:275-300`): glow 2 tris, cone 48 tris, rings 144 tris; kinds `glow` and `cone` take separate FS branches (`shaders.ts:280-289`) | Ring turns every 40 s | Cone is a large additive surface | `wire.ts:275-300` | 1.6 KB TS |
| HOLO-14 | **Ticker rings round megatowers**: a band of scrolling text and symbols 9-14 m tall running round a megatower segment, white-hot text (so it holds up in front of lit facades) on LED dots up close, a line of light with a soft halo far away; rules along top and bottom; pulses with the beat | 4 quads per ticker, one per side of the rectangular ring (`index.ts:37-49`), quad twice the band height so the outer half is halo (`shaders.ts:300-335`). Text from one of the 4 atlas strips, sampled with u running round the perimeter and `RepeatWrapping`, repeated a whole number of times round the ring; LED dot pitch h/26 faded to average when small; `graze` fade (`shaders.ts:337-377`) | Scroll ~11 m/s rounded to whole laps per loop; `0.85 + 0.35*uBeat.x`; 8% flicker | ~30 x 8 tris; 1 texture read per pixel. Reflected | `pack.ts:125-152`, `shaders.ts:300-377` | TICKER 4 KB GLSL |
| HOLO-15 | **The ad atlas**: 16 wide ads, 8 tall banners, 4 ticker strips, drawn once with Canvas 2D | See section 5 | | 2048 x 2048 RGBA (16 MB + mips on the GPU [C]); 63-75 ms CPU to draw on the CPU-backed canvas [P] | `atlas.ts`, `layout.ts` | 51.2 KB + 2.3 KB TS |
| HOLO-16 | **Radio-station billboards** (operator-directed revision M7): five ads for the five stations of the soundtrack, as one family: big italic frequency numerals with a small FM tag, a tracked genre line, an ON AIR / LIVE badge or an FM tuning dial | Wide cells 0 (OBSIDIAN 93.3), 2 (VELVET 97.1), 3 (SUNSET FM 88.8), 5 (STARPORT 101.5), 6 (PLAZA 104.3); tall cell 5 (SUNSET FM); "OBSIDIAN 93.3 FM" in news strip 1 | | | `atlas.ts:640-806, 1019-1029, 1109` | about 7.8 KB of the atlas incl. dial/frequency/shard/column/checkerFloor/tear helpers |

### 4.3 Draw calls and budgets (holograms)

Three draw calls in the main pass, three again in the reflection pass (`plans/T09-holograms.md:272`
measured 3 main).

| Draw | Instances high / medium / low | Tris per instance | Tris high |
|---|---|---|---|
| Panels (image + fan + lamp) | 817 / ~500 / ~300 [P/I] | 6 | 4,902 |
| Wire solids (one baked mesh, not instanced) | ~60 objects / ~36 / ~30 [I] | ~600 | ~36 k [I] |
| Ticker rings | ~30 / ~18 / ~18 [I] | 8 | ~240 |

Geometry is small; the cost is **additive fill**: panels are big (a megatower panel is 120 x 52 m),
each has a fan under it, every panel pixel does two texture reads and a noise, and everything is
drawn again in the reflection pass. T13 listed holograms alone at 0.5 ms uncapped [P, weak].

### 4.4 Importance and what could be cheaper

| Id | Class | Note |
|---|---|---|
| HOLO-01 panels with ad art | **signature** | "Floating holographic billboards" is one of the five headline features |
| HOLO-02 scanlines, HOLO-08 frame/brackets, HOLO-09 projector, HOLO-11 distance lift | supporting | Make a textured quad read as a hologram |
| HOLO-12/13 wire solids | supporting | Signature in plaza views; absent from most others |
| HOLO-14 tickers | supporting | Mark the megatowers |
| HOLO-16 station billboards | supporting | The visual link to the radio stations |
| HOLO-03 flicker, HOLO-06 wipe | supporting | Motion; noticed side by side |
| HOLO-04 glitch, HOLO-05 fringe, HOLO-07 rolling bar, HOLO-10 bob/sway | subtle | |

Cheaper with little visible change [I]: one texture read instead of two (fringe only matters near);
drop the projector fan quad beyond a few hundred metres (it is a third of the panel quads and adds
overdraw); keep the panels out of the reflection pass or reflect only their brightest content;
smaller atlas (1024 x 1024 at half resolution would still read at the distances panels are usually
seen; legibility at 300 m was the acceptance criterion); the wire mesh could be indexed or built
from fewer segments (torus 30 x 12 and globe 24 x 12 dominate the triangle count). What cannot go
without changing the look: the ad content itself (invented brands and words, loud), the ink scheme
(it is what lets 24 ads look like hundreds and follow the moods), double-sided readability.

---

## 5. The hologram atlas in detail (`holograms/atlas.ts`, 51,175 bytes)

### 5.1 Layout and conventions

- Canvas 2048 x 2048, opaque black background (`atlas.ts:1144-1145`), drawn once, uploaded as one
  `CanvasTexture`, sRGB, mipmapped, max anisotropy, `RepeatWrapping` in u for the strips
  (`index.ts:88-101`). Layout (`layout.ts:22-44`): 16 wide cells 512 x 256 at y 0-1024 (4 per row);
  8 tall cells 256 x 512 at y 1024-1536; 4 strips 2048 x 128 at y 1536-2048. Every cell keeps a
  10 px black border (`CELL_PAD`) so mip levels do not bleed. Each cell is clipped and has its own
  seeded rng (`atlas.ts:1146-1158`).
- Inks (`atlas.ts:17-32`): A `#f00`, B `#0f0`, W (white-hot) `#00f`, mixes AW, AH (A + a little
  white), BW, BH, AB (yellow = both inks), K black, and dim fills A2/B2 (75%), A3/B3 (50%) for large
  areas that must stay under the bloom threshold.
- Type: `type()` (`atlas.ts:61-95`, 2,010 B) draws one line with weight, italic, tracking, alignment,
  fill or multi-stop vertical gradient, stroke, sideways stretch, and **squeezes the text to a
  maximum width**, so other machines' fonts still give a laid-out ad. Fonts: `system-ui, sans-serif`
  and `ui-monospace, monospace` only, weights 400 to 900 (`atlas.ts:34-35`). Text is the dominant
  content of nearly every ad.
- Review aid: `previewAtlas` (`atlas.ts:1174-1197`, 1,648 B) re-colours the inks for the `?holoAtlas=`
  dump; `showAtlas` in `index.ts:51-75` (1.1 KB). Not needed at run time.

### 5.2 Every routine, with what it draws and its size

Bytes are source bytes including comments, counted per line range [R/C]. "Rule" = could be
generated by a compact parametric rule; "bespoke" = hand-placed illustration whose look depends on
specific coordinates.

**Primitives** (3,780 B in all): `type` 2,010, `stack` (letters stacked for tall banners) 249, `rr`
rounded rect 314, `poly` 192, `line` 223, `disc` 152, `ring` 194, `vgrad` 223, `hgrad` 223.

**Generic motifs** (rule-like; 9,826 B in all):

| Routine | Draws | Bytes | Class |
|---|---|---|---|
| `sun` | The striped synthwave sun: vertical-gradient disc with N horizontal black cuts widening downward | 550 | rule |
| `floorGrid` | Perspective grid floor: 29 converging lines, 7 rows spaced by a power curve | 537 | rule |
| `chevrons` | Row of right-pointing chevrons | 455 | rule |
| `skyline` | Random block skyline with antennas and punched windows | 637 | rule |
| `burst` | Star burst (alternating radii polygon) | 367 | rule |
| `badge` | Rounded badge with knocked-out or outlined text | 537 | rule |
| `bars` | Equaliser of segmented gradient bars | 414 | rule |
| `glyph` + `glyphRun` | Invented signage glyphs: 3-4 strokes on a 3 x 3 lattice, so no font needed | 1,101 | rule |
| `halftone` | Dot field shrinking to one side | 476 | rule |
| `bulbs` | Marquee bulbs round a rectangle, alternate inks | 586 | rule |
| `HEART` + `pixels` | 7 x 6 pixel-art heart | 387 | bespoke (tiny) |
| `speedLines` | Random horizontal speed lines | 306 | rule |
| `moon` | Crescent by even-odd clip | 260 | rule |
| `dial` | FM tuning scale 88-108 with numbers and a needle | 888 | rule |
| `frequency` | Big italic numerals + small FM tag | 477 | rule |
| `tear` | Shifts a pixel slice sideways (getImageData/putImageData) like a torn video line | 500 | rule |
| `checkerFloor` | Perspective chequered floor | 905 | rule |
| `arrowDown` | Block arrow | 443 | rule |

**Bespoke illustrations** (9,026 B in all): `palm` (curved trunk, 7 fronds; 832), `can` (soda can
with gradient, rims and a wave band; 1,001), `bowl` (noodle bowl with steam, noodles, chopsticks;
1,355), `car` (sports-car silhouette, wheels, headlight throw; 1,196), `cassette` (tape with reels,
label, window; 1,193), `planet` (ringed planet, ring split front/back; 804), `bolt` (lightning
bolt; 459), `eye` (stylised eye with iris rings and crosshair ticks; 781), `shard` (faceted crystal;
651), `column` (fluted classical column; 754).

**Wide ads, 512 x 256** (16,300 B):

| Cell | Ad | Content | Bytes | Class |
|---|---|---|---|---|
| W0 | OBSIDIAN 93.3 (station, darksynth) | Random torn lines, faceted crystal shard and two small shards, "OBSIDIAN" italic with white stroke, ghosted and gradient "93.3" + FM, rule, FM dial at 93.3, LIVE badge, "DARKSYNTH ALL NIGHT", three tear slices | 1,285 | mostly rule (shard bespoke) |
| W1 | HYPERLINE | Speed lines, 4 chevrons, "HYPERLINE" heavy italic with thick stroke, gradient rule, maglev train (pill with window strip and nose), rail, "MAGLEV EXPRESS", "DOWNTOWN IN 4 MIN" | 1,190 | rule + small bespoke train |
| W2 | VELVET 97.1 (station, chillwave) | Radial glow, 16 stars, 4 halo rings, gradient crescent moon (double clip), horizon, 9 broken reflection stripes, 10 water lines, light lowercase "velvet", "97.1" upright gradient + FM, "CHILLWAVE / LATE HOURS", outlined ON AIR pill with dot | 2,165 | bespoke composition |
| W3 | SUNSET FM 88.8 (station, outrun) | Striped sun, horizon, "SUNSET FM", gradient "88.8", ON AIR badge, equaliser bars, "ALL NIGHT SYNTH" | 552 | rule |
| W4 | ZEPHYRA MOTORS | Grid floor, horizon, sports car, "ZEPHYRA" wide-tracked, "MOTORS", rules, "VECTOR GT", "TWIN TURBO" | 745 | rule + bespoke car |
| W5 | STARPORT 101.5 (station, spacesynth) | 70 stars, 16 gradient lasers converging on a star, 4 rings, three bursts and a disc, 3 chevrons, "STARPORT" in 5-stop chrome gradient, "101.5" + FM, "SPACESYNTH NONSTOP", dial, ON badge | 1,515 | rule |
| W6 | PLAZA 104.3 (station, mallsoft) | Chequered perspective floor, two fluted columns, arch, lintel, spaced "P L A Z A", "104.3" + FM, potted palm, "MALLSOFT / OPEN TIL CLOSE" | 1,008 | rule + bespoke columns/palm |
| W7 | ORBIT AIRLINES | Ringed planet, curved gradient flight path with arrowhead, "ORBIT", "AIRLINES", "FLY THE NEON SKY", "GATE 88 / NOW BOARDING" | 792 | rule + bespoke planet |
| W8 | CLUB COSTA NEON | Sun (5 cuts), 6 water lines, three palms (one shadow), "COSTA", outlined "NEON", "BEACH CLUB / SUBLEVEL 3" | 721 | rule + bespoke palm |
| W9 | STRATA TOWERS | Random skyline, a gradient tower with bands and antenna, "LIVE ABOVE / IT ALL", "STRATA TOWERS", burst "LEVEL 400" | 939 | rule |
| W10 | MIRA-9 | 5 concentric rings, centre disc, Gaussian-windowed sine wave, "MIRA" + "9", "PERSONAL A.I. COMPANION", rule, "SHE REMEMBERS EVERYTHING", "NOW IN EVERY HOME" | 1,003 | rule |
| W11 | MEGAMALL | Big chevrons, "MEGAMALL", "LEVEL 88", burst "SALE -50%", gradient bar, "EVERYTHING. ALWAYS.", "4000 SHOPS / 9 FOOD COURTS / 1 SKY" | 953 | rule |
| W12 | KILOVOLT ENERGY | 18 radial lines, lightning bolt, halftone, "KILOVOLT", "ENERGY DRINK", gradient bar, "STAY UP FOREVER" | 757 | rule + bespoke bolt |
| W13 | MAGNETA TAPES | Three diagonal stripes, black panel, cassette, "MAGNETA", "CHROME C-90", "RECORD THE NIGHT" | 1,014 | rule + bespoke cassette |
| W14 | OKU OPTICS | Eye, "OKU", "OPTICS", "SEE IN NEON", 9 glyphs, 4 corner crosshairs | 614 | rule + bespoke eye |
| W15 | GRAVBALL FINALS | Two mirrored halftones, "GRAVBALL FINALS", rule, "CRIMSON" vs "COBALT", diamond "VS", LIVE badge, "TONIGHT / CHANNEL 404" | 1,047 | rule |

**Tall banners, 256 x 512** (4,286 B):

| Cell | Ad | Content | Bytes | Class |
|---|---|---|---|---|
| T0 | KIRO (noodle bar) | Stacked "KIRO", vertical glyph run, rule, noodle bowl, "NOODLE BAR" | 409 | rule + bespoke bowl |
| T1 | HOTEL | Crescent moon, stacked gradient "HOTEL", two rules, VACANCY badge, down arrow | 312 | rule |
| T2 | ARCADE | Marquee bulbs, stacked "ARCADE", pixel heart, "OPEN ALL NIGHT" | 359 | rule |
| T3 | NOVA COLA | "NOVA", tilted soda can, 6 bubble rings, gradient "COLA", "ICE COLD" | 595 | rule + bespoke can |
| T4 | OPEN 25 HRS | "OPEN", clock face with ticks and hands, huge "25", "HRS", "WE NEVER CLOSE" | 916 | rule |
| T5 | SUNSET FM | Sun, palm, horizon, "88.8", "SUNSET FM", bars, ON AIR badge | 518 | rule + palm |
| T6 | Signage column | Rounded frame, two vertical runs of invented glyphs, rule, "LEVEL 88" | 397 | rule |
| T7 | CLUB PARALLAX | "CLUB", 5 nested triangles, "PARALLAX", bars, "DANCE TIL DAWN" | 780 | rule |

**Ticker strips, 2048 x 128** (items 2,858 B + `drawStrip` 303 B): each strip is a run of items
(words in 78 px type, arrows, chevrons, diamonds, glyph runs) measured dry, then scaled sideways so
the run fills exactly 2048 px and wraps without a seam (`atlas.ts:1125-1131`).
S0 stock quotes (NVC 88.08 up, HYPR 12.40 down, KIRO 3.33 up, ORBT 4.10 down, KVLT 125.0 up, with
up/down triangles in ink B/A); S1 news ("GRAVBALL FINALS TONIGHT", "SKYLANE 4 DELAYS", "RAIN OF LIGHT
AT MIDNIGHT", "OBSIDIAN 93.3 FM", diamonds between); S2 brands with chevrons ("NOVA COLA",
"HYPERLINE", "KIRO NOODLE BAR", "KILOVOLT"); S3 glyph runs, "WELCOME TO THE CITY THAT NEVER DIMS",
chevrons, "LEVEL 400 SKY DECK". All rule.

Other: file header and ink constants 1,560 B; `drawAtlas` 1,385 B.

### 5.3 What a compact rule could replace

Of the 51 KB: about 19.6 KB is ad bodies (wide + tall + strips), mostly coordinates and strings;
9.8 KB generic motifs; 9.0 KB bespoke illustrations; 3.8 KB primitives; 3.2 KB review dump and
header/comments. The ads follow one grammar: **a motif block on one side (sun, rings, burst,
chevrons, planet/disc with ring, grid or checker floor, halftone, bars, skyline, bulbs, glyph run),
a heavy italic wordmark with a stroke or gradient in ink A/B/W, one or two tracked sublines, a
badge, a rule or gradient bar**. A generator taking (motif id, wordmark, subline, badge text, ink
pattern, layout flip) per ad, plus 8-10 parametric motifs, would reproduce the family look of about
20 of the 24 ads [I]. What carries the most identity and costs the most to keep:

- The **invented names and copy** (about 80 short strings; a few hundred bytes compressed). They are
  cheap and are what makes the ads "fun to read" (H-T09-1); keep them.
- The **five station ads** (OBSIDIAN, VELVET, SUNSET FM, STARPORT, PLAZA), if the rewrite keeps the
  radio stations: their shared elements (frequency numerals + FM, dial, badge) are rules; VELVET's
  moon-over-water and OBSIDIAN's shard and tears are the bespoke parts.
- **Bespoke pictures** worth keeping in some form, by recognisability: the striped sun (rule
  already), palm, sports car, ringed planet, soda can, cassette, noodle bowl, eye, bolt. Each is
  0.5-1.4 KB as written; drawn as short path strings or a few primitive calls they would be
  100-300 bytes each [I].
- Strips: one rule (items joined by separators, stretched to fit) with the word lists.

---

## 6. Per-frame CPU work and GPU hot spots (all four layers)

**CPU per frame: none.** No `update` work, no buffer or texture uploads, no uniform writes of their
own; they read the engine's shared uniforms by reference. Hero ships are GPU-animated (see 2.2 note).
The only CPU cost is at init: building lane/alley textures and instance arrays, the air-traffic and
wire meshes, and drawing the atlas (63-75 ms [P]).

**GPU vertex hot spots** (everything is recomputed per vertex, every frame, per pass):

1. Air traffic: ~1.1 M vertex invocations at high over two passes, each `at_craft()` with about ten
   sin/cos and two normalizes; hulls of empty/far craft still run the full shader before being
   thrown out of the clip volume [C].
2. Street life: ~1.18 M vertex invocations at high over two passes (bodies 34, lamps 20, pools 12
   per slot; reflection only bodies and lamps), each doing a texelFetch, 2-3 `sc_hash33` and
   branching on class [C]. Probably a third to a half of slots draw nothing [I].
3. Wire solids: ~108 k non-indexed vertices [I], three rotations each.

**GPU fragment hot spots and additive overdraw:**

1. **Beam ribbons**: the widest translucent quads in the city. Megatower pillars up to 176 m wide
   and 2.6 km tall, searchlight cones up to 128 m wide and 1.5 km long; per pixel value-noise fbm
   (3 octaves) plus 1-2 more noises plus a motes hash; overlapping beams stack additively. Pillars
   are drawn again in the reflection pass.
2. **Hologram panels near the camera**: up to 120 x 52 m (megatower panels) plus their fan quads;
   2 texture reads, a noise and ~6 hashes per pixel; fly-through puts a whole panel on screen.
   Reflected.
3. **Far traffic**: 80 road strips covering every road pixel to 3.1 km; ALU-heavy per pixel
   (2 cars x 2 hash33 x 5 Gaussian spots with `pow`). Not reflected.
4. **Trails**: 8.6 k additive ribbons with a 1.8 px minimum half-width, plus 43 k sprites at
   >= 2.2 px; individually small but numerous and reflected. Near craft trails are large.
5. **Headlight pools** at street level: 20 x 5.8 m quads on the road just in front of the camera.
6. Hero searchlight cone and pool, exhaust plumes (90 m), airship flank screen (whole procedural
   picture per pixel, only when one is near).

**Drawn twice (reflection pass)**: street-life bodies and lamp sprites; all six air-traffic draws;
beam pillars and their flares; all three hologram draws. Not reflected: road light, far traffic,
crowds, searchlights and lasers.

**Draw calls, my four layers** [C]: high and medium 19 main + 13 reflection = 32 (of the frame's 59
measured [P]); low 17 main and no reflection.

**NaN lesson recorded by three of the four plans**: under MSAA an interpolated varying can be
extrapolated outside its triangle; feeding it to `pow`, `exp` or a division produced one NaN pixel
that the bloom spread into a black block over half the frame. Fixes: clamp every interpolated input,
`centroid` varyings on thin ribbons, `max(col, 0.0)` on output (`airtraffic/shaders.ts:346-357`,
`beams/shaders.ts:117-121`, `holograms/shaders.ts:181-187`). Relevant to any rewrite that keeps MSAA
or bloom.

---

## 7. Sizes

Source bytes per file (including comments) and the share inside GLSL template strings [C]:

| File | Bytes | GLSL bytes | GLSL share | Notes |
|---|---|---|---|---|
| streetlife/index.ts | 9,241 | 0 | 0% | |
| streetlife/mesh.ts | 7,366 | 0 | 0% | |
| streetlife/pack.ts | 24,805 | 0 | 0% | ~10 KB is a TypeScript mirror used only by tests (`carCoordinate` etc. 1.9 KB, `slotCar` 1.5 KB, `walkerAt` 1.9 KB, `blockWalkerAt` 4.1 KB, hash mirror 0.6 KB) |
| streetlife/shaders.ts | 39,842 | 37,190 | 93% | CAR_FRAG 7.3 KB, FAR 4.9, BLOCK_VERT 4.5, SL_LANES 4.4, WALKER_FRAG 3.5, LAMP 3.2, POOL 2.9, WALKER_VERT 2.3, figure 2.0, SL_PLACED 1.6, CAR_VERT 1.5 |
| airtraffic/index.ts | 8,663 | 0 | 0% | |
| airtraffic/pack.ts | 16,556 | 0 | 0% | test-only mirrors `craftState`, `heroState` 2.0 KB |
| airtraffic/shaders.ts | 37,344 | 35,288 | 94% | HERO_FRAG 10.8 KB (airship screen 1.7), HULL_FRAG 4.8, CRAFT_LIGHT_VERT 4.4, HERO_LIGHT_VERT 4.0, LIGHT_FRAG 2.8, CRAFT_MOTION 2.8, FRAGMENT_UTIL 2.3, HERO_MOTION 1.3 |
| airtraffic/shapes.ts | 16,252 | 0 | 0% | loft builder 6.1 KB, craft hulls 2.1, light tables 1.2, hero hulls 2.9, hero lights 3.9 |
| beams/index.ts | 5,234 | 0 | 0% | |
| beams/pack.ts | 15,539 | 0 | 0% | test-only `beamDirection` 1.4 KB |
| beams/shaders.ts | 11,776 | 10,637 | 90% | BEAM_FRAG 5.2 KB, BEAM_VERT 1.5, FLARE 2.7, BEAM_DIR 1.2 |
| holograms/atlas.ts | 51,175 | 0 | 0% | see section 5 |
| holograms/index.ts | 8,047 | 0 | 0% | atlas review overlay 1.1 KB |
| holograms/layout.ts | 2,304 | 0 | 0% | |
| holograms/pack.ts | 6,929 | 0 | 0% | |
| holograms/shaders.ts | 17,165 | 15,748 | 92% | PANEL_FRAG 5.8 KB, PANEL_VERT 2.9, TICKER 4.0, WIRE 3.6 |
| holograms/wire.ts | 14,458 | 0 | 0% | builder 3.8 KB, primitives 4.7, shapes 3.4, stage 1.6 |

Per layer: street life 81,254 B (GLSL 46%), air traffic 78,815 B (45%), beams 32,549 B (33%),
holograms 100,078 B (16%); **all four 292,696 B, of which 98,863 B (34%) is GLSL**. Comment-only
lines take 17.2 / 16.1 / 8.4 / 13.8 KB of the four layers (55 KB in all); with comments removed and
whitespace collapsed the code is about 60 / 58 / 23 / 81 KB [C, a rough measure, not a minifier].
The comments are heavy, so packed sizes will be far smaller than these figures, but even the
GLSL alone (99 KB with comments) is larger than the whole 64 KB target; a faithful rewrite has to
re-express, not port.

---

## 8. Things worth knowing for a rewrite (from the plans' surprises and decisions)

- **Fog only dims additive light**: `col * (1 - fogAmount)`. Mixing towards the fog colour paints
  rectangles round every additive quad (T06, T07, T08, T09 all found this).
- **Minimum pixel size, with energy kept**: lamps 2.4 px, craft sprites 2.2 px, hero sprites 2.4 px,
  trail half-width 1.8 px, laser 1.3 px, beam 1.25 px, far-dash sigma 0.9 px; each widened sprite
  dims by the area it gained and widens its core so it never shrinks under a pixel (otherwise it
  flickers crossing pixel centres) (T06 surprises, `airtraffic/shaders.ts:332-342`).
- **Gaussian spots, not hard dashes**, for far traffic: box-filtered rectangles read as dithering from
  the air (T06).
- **A road quad faces up for one direction only**: `DoubleSide` on everything lying on the road, and
  on every axis-billboard ribbon (about half are culled otherwise) (T06, T07).
- **Polygon offset (-2, -8) plus a 4 cm lift** for road quads; at 3 km the depth buffer cannot resolve
  4 cm (T06).
- **Value noise sampled along a line shows its lattice as beads**; let the second coordinate creep
  along the beam (T08).
- **Emitters by spacing, not random share** (T08), or the sky is either empty or netted, by seed.
- **Holograms lose against big lit facade screens**; ticker text is pushed to white-hot for that,
  panels are not (they would white out against the sky) (T09).
- **Thin type (weight 300) disappears under the hologram treatment**; 400 is the minimum (T09).
- **Canvas timing**: a GPU-backed 2D canvas defers work; `willReadFrequently` keeps it on the CPU and
  makes the atlas draw synchronous (63-75 ms) (T09).
- **Triangle budget drove the design**: per-car instances would have been 5.9 M triangles (T06), which
  is why the slot grid and far shader exist. The final frame was 2.98 M of a 3 M budget with these
  four layers at about 2.2 M of it [P/C].
- Operator-requested features (keep for faithfulness): motorcycles and people in alleys and plazas
  (T06 M6, M7, both passed the operator's check), the five station billboards (T09 M7).
- Not verified anywhere in the original: any phone or non-NVIDIA GPU; real-time smoothness; reduced
  motion; whether the GLSL `bm_dir` and its TypeScript mirror agree; how the ads render with other
  machines' fonts.
