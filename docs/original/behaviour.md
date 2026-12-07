# Synthwave City: behaviour inventory (city plan, audio, camera, app shell)

Source: `C:\highsierralabs\Synthwave_City`, read on 2026-12-06. Every claim below is from reading the
code unless marked **[inferred]**. Citations are `file:line` relative to that folder. Render layers and
the frame pipeline (`src/layers/**`, `src/post/**`, most of `src/engine/**`) are covered by other
reports and only touched where a feature crosses into them.

Size columns: **raw** = bytes on disk; **stripped** = comments removed and whitespace collapsed (not
minified: identifiers and TypeScript types remain); **gz** = gzip of the stripped text, each file
compressed alone. These are my measurements with a regex and .NET GzipStream, an estimate of what each
part costs, not a build output. Minified-and-packed bytes would be lower still **[inferred]**.

---

## 0. The ten things that matter most for the 64k design

1. My four areas alone are about 58 kB gzipped (stripped, per-file): audio 21.6 kB, camera 18.6 kB,
   city 9.2 kB, app 8.8 kB, plus index.html 5.3 kB. That is nearly the whole 64 kB before a single
   shader. Every area has to shrink several-fold; the biggest single files are `song.ts`
   (6.7 kB gz), `tour.ts` (6.7 kB), `voices.ts` (4.7 kB), `rig.ts` (4.7 kB), `mix.ts` (4.1 kB).
2. The city plan is cheap code (9 kB gz) and fully specified below; most of its output is consumed
   by layers. Only `landmarks`, `cells` (height byte), `collide` and (for one viewpoint) `heightAt`
   are read outside the layers.
3. The tour's core idea is small and worth keeping: a polyline of road-centre-line legs at constant
   speed, convolved in time with a triangle kernel (half-width 2.6 s). That one operation rounds
   corners and eases speed; corner speed limits (19.0 / 24.6 / 31.3 m/s) keep it inside corridors.
   The expensive parts are the 5-tap view smoothing, banking from second differences, the look
   kernel, and the scene program (canyon / skim / high / megatower orbit).
4. The radio is five styles of one generator. Sunset FM is the original and the city's own song.
   The other four change scale, progressions, bass patterns, groove, tempo and instrument variants.
5. Audio run-time cost is node churn (a new node graph per note: 5 to 10 nodes for most notes, 20 to
   28 per pad chord; roughly 170 nodes created per second in a chorus [inferred from the event
   counts]), two always-on convolvers (2.6 s stereo hall, 0.3 s stereo gated room), and a full mixer
   rebuild (noise, an 8 s stereo bed and both impulses regenerated in JS) on every station change.
6. The picture's beat comes from the audio clock when audio runs, else from the loop clock at
   105 BPM: `uBeat = ((1-fract(beat))^3, fract(beat/4), floor(beat)%16, energy)`.
7. Operator-requested features that must survive: full screen on Android (menu row and HUD button),
   Back to tour on touch, the City row (typed seed and New), five radio stations, free look on the
   tour (drag, drift back after 5 s with a spring of omega 1.6, pinch or wheel zoom that stays,
   double tap to fly), and the iPhone silent-switch fix.
8. On a phone the reachable features are: menu (all rows), drag / pinch / double tap on the tour,
   hold-to-fly and second-finger boost, Back to tour, menu button, full-screen button. Viewpoints,
   photo mode, stats, mood key and station key are keyboard-only [inferred: no touch control
   exists for them in index.html or ui.ts].
9. Tier choice on a phone: `pickTier` returns `medium` for a coarse pointer when
   `deviceMemory >= 8 && cores >= 8`, else `low` (`src/app/settings.ts:92-98`). Chrome caps
   `deviceMemory` at 8 [memory, not checked here], so a Pixel 9 Pro XL lands on Medium on first run
   [inferred], which fits the operator's report.
10. Dead or near-dead weight: `resumeSuggested` (computed by the rig, never read by the app),
    `settings.volume` (stored, no UI to change it), `sunShafts`, the round-box cylinder branch in
    collision (6 to 12 % of towers), `heightAt` (one viewpoint), plaza landmarks (one viewpoint).

---

## 1. The city plan (`src/city`)

Entry: `createCityPlan(seed)` (`src/city/index.ts:12-52`). Pure, deterministic, no DOM. Built in
55 ms for seed 1984 on the reference desktop (`plans/T01-city-plan.md:100`).

### 1.1 Constants it uses (`src/contracts/constants.ts`, `src/contracts/city.ts`)

| Name | Value |
|---|---|
| `TILE` | 6400 m, wrapped in x and z |
| `CELL` | 160 m; `CELLS` = 40 per side; cell (cx,cz) spans grid line cx to cx+1 |
| `AVENUE_EVERY` | 4: grid line `i` is an avenue when `i mod 40 mod 4 == 0` (lines 0,4,...,36) |
| `STREET` | corridorHalf 12, roadHalf 8, lanes [2, 6], median 0, sidewalk 4 |
| `AVENUE` | corridorHalf 20, roadHalf 14, lanes [4, 8, 12], median 2, sidewalk 6 |
| `SKY_LANE_Y_X` | [90, 170, 260, 360] (lanes running along x) |
| `SKY_LANE_Y_Z` | [130, 215, 310, 410] (lanes running along z) |
| `SKY_LANE_OFFSET` | 9 m from the avenue centre line |
| `CELL_STRIDE` 4 | bytes per cell: district, palette, height (units of 4 m, cap 255), seed byte |
| `BOX_STRIDE` 12 | floats per box: cx, y0, cz, sx, sy, sz, style, colorA, colorB, seed, flags, building |
| `DISTRICT` | lowrise 0, midtown 1, downtown 2, plaza 3, mega 4 |
| `BOX_STYLE` | podium 0, shaft 1, glass 2, slab 3, strip 4, crown 5, spire 6, mega 7, kiosk 8 |
| `BOX_FLAG` | roof 1, street 2, round 4, landmark 8 |

### 1.2 Random numbers (`src/core/random.ts`)

- `hash32(x)` (`:4-9`): `h = x|0; h = imul(h ^ h>>>16, 0x7feb352d); h = imul(h ^ h>>>15, 0x846ca68b); return (h ^ h>>>16) >>> 0`.
- `hashInts(...v)` (`:12-16`): `h = 0x9e3779b9; for each v: h = hash32(h ^ (v|0))`.
- `hashUnit(...v)` (`:19-21`): `hashInts(...v) / 2^32`.
- `createRng(seed)` (`:39-56`), mulberry32: `state = hash32(seed) || 1; base = state`.
  `next()`: `state = (state + 0x6d2b79f5)|0; t = imul(state ^ state>>>15, 1|state); t = (t + imul(t ^ t>>>7, 61|t)) ^ t; return ((t ^ t>>>14)>>>0) / 2^32`.
  `range(a,b) = a + (b-a)*next()`; `int(a,b) = a + floor(next()*(b-a+1))`; `chance(p) = next() < p`;
  `pick(arr) = arr[floor(next()*len)]`.
- **Stream splitting:** `fork(label) = createRng(hashInts(base, label))`, where `base` is the state
  right after seeding. Forking never consumes from the parent, so a fork's stream is independent of
  how much the parent has drawn.
- Plan streams: `rng = createRng(seed)`; districts get `rng.fork(1)`, massing `rng.fork(2)`, sites
  `rng.fork(3)` (`src/city/index.ts:13-17`). Districts also hash the raw seed directly.
- **Re-implementation trap:** JavaScript evaluates call arguments left to right, and several calls
  draw random numbers inside arguments (for example `push(x, 0, z, w, h, d, rng.pick(LOW_STYLES), ...)`
  draws the style before `push` draws the box seed with `rng.next()`). The order below follows
  the source exactly; a port must keep it to reproduce the same city.

### 1.3 Districts (`src/city/districts.ts:51-130`)

1. **Peaks** (`:53-58`): up to 200 tries until 3 peaks: `x = range(0,40)`, `z = range(0,40)` (cell
   units). Accept if the wrapped Euclidean distance to every existing peak is > 13 cells; then draw
   `sigma = range(3.2, 4.6)` and `gain = 1` for the first peak, else `range(0.78, 0.95)` (draws only
   on acceptance).
2. **Field** (`:60-74`), for cz outer 0..39, cx inner 0..39, cell index `i = cz*40 + cx`:
   `f = max over peaks of gain * exp(-(dx^2+dz^2) / (2 sigma^2))`, with `dx = wrapDelta(cx+0.5, px, 40)`;
   then `f = 0.82 f + 0.3 * N5(seed^0x51, cx+.5, cz+.5) * (0.35 + f) + 0.06 * hashUnit(seed, cx, cz, 11)`;
   `field[i] = min(1, f)`. `peakCell` = first cell with the strictly greatest field.
   `N_L(s, x, z)` = periodic value noise (`:28-36`): lattice L cells, period `n = 40/L`, corner
   values `hashUnit(s, i mod n, j mod n)`, smoothstep fade, bilinear.
3. **Classification** (`:76-80`): `f > 0.6` downtown, `f > 0.3` midtown, else lowrise.
4. **Megatower cells** (`:82-91`): order all 1600 cells by `hashUnit(seed, i, 21)` ascending; walk it,
   skip `f < 0.18 || f > 0.85 || i == peakCell`, accept if wrapped Chebyshev distance >= 7 cells from
   every accepted one; stop at 12.
5. **Plazas** (`:93-115`): for each mega cell, try its four neighbours `[+x, -x, +z, -z]` starting at
   `floor(hashUnit(seed, m, 31) * 4)`, take the first that is not plaza/mega/peak and has no
   4-neighbour plaza. Then walk the same hash order: while fewer than 80 plazas, if
   `hashUnit(seed, i, 41) < 0.06` try the cell under the same rule.
6. **Cell bytes** (`:117-128`): district; palette from
   `u = (N4(seed^0x77, cx+.5, cz+.5) * 0.75 + hashUnit(seed, cx, cz, 51) * 0.25) % 1` through cumulative
   weights index 0:.28, 1:.28, 2:.18, 3:.12, 4:.08, 5:.04, 6:.02 (fallback 0; palette 7 never);
   seed byte `floor(hashUnit(seed, cx, cz, 61) * 256)`; height filled in by massing.

Seed 1984 result: three peaks, 12 megatower cells (`plans/T01-city-plan.md:91`). Tests require for any
seed: lowrise > 400, midtown > 150, downtown > 40, mega 10..14, plaza 31..92 cells
(`tests/unit/city/plan.test.ts:56-62`).

### 1.4 Massing (`src/city/massing.ts:75-259`)

Cells in the same order (cz outer, cx inner), one stream `rng` (fork 2).

- **Block** (`:43-50`): `x0 = cx*160 + corridorHalf(line cx)`, `x1 = (cx+1)*160 - corridorHalf(line cx+1)`;
  same for z. So a block is 128 m (two streets), 120 m (street and avenue) or 112 m.
- **split(length, n, gap)** (`:53-70`): n weights `range(0.8, 1.25)`, usable = length - gap(n-1),
  lot sizes proportional, gaps between.
- **colours()** (`:97-102`): `a = chance(0.65) ? cellPalette : int(0,4)`; `b = int(0,5)`; if `b == a`
  then `b = (b+1) % 5`.
- **push(...)** (`:90-96`) appends a box with `seed = rng.next()` and tracks the cell top.
- Box centre x,z is the lot centre; y0 is the base.

**Plaza cell** (`:104-123`): `chance(0.6)` gives kiosks: `colours()`, then for sxn in [-1,1], szn in
[-1,1]: `chance(0.3)` skips; `size = range(8,14)`; `x = midX + sxn*(bw/2 - size/2 - range(3,9))`,
`z` likewise; `h = range(4,8)`; one kiosk box, flags roof|street. Centre always clear.

**Mega cell** (`:124-155`): one building at block centre. `total = range(600,900)`, `n = int(5,7)`
segments, footprint starts at `bw-8` by `bd-8`. Segment heights geometric with ratio 0.8:
`first = total(1-0.8)/(1-0.8^n)`, `h_s = first*0.8^s`. Each segment: push (style mega, flags landmark,
plus street on s=0), then `sx *= range(.78,.88)`, `sz *= range(.78,.88)`. Then crown
`crownH = range(10,18)` (style crown, landmark|roof) and spire `spireH = range(90,160)`, 6 x 6 m
(style spire, landmark). Building top = segments + crown; `spireTop` = top + spire. Tallest reaches
about 1,080 m (architecture.md section 4.5).

**Lot districts** (`:156-252`):

| | lowrise | midtown | downtown |
|---|---|---|---|
| lots | nx = int(2,4), nz = int(2,4) | nx = int(1,3), nz = int(1,3); 1x1 becomes 2x1 | u = next(): u<.2: 1x1; .2-.6: 2x1, or 1x2 with chance(.5); >=.6: 2x2 (see note) |
| gap | range(4,8) | range(5,10) | range(8,14) |

Downtown note (`:165-168`): `nx = u<.2 ? 1 : 2`; `nz = u<.2 ? 1 : u<.6 ? 1 : 2`; then if
`.2 <= u < .6 && chance(.5)` set nx=1, nz=2. So 20 % one lot, 40 % two lots (2x1 or 1x2), 40 % four.

Per lot (x outer, z inner): lowrise `chance(0.04)` leaves a gap; `margin = range(0.5,3)`;
`w = lw - 2 margin`, `d = ld - 2 margin`; skip if either < 10; `colours()`.

- **Lowrise** (`:187-198`): `h = 12 + next()^1.6 * 50`. `chance(0.7)`: one box of style
  `pick([podium, slab, shaft, podium])`, flags roof|street. Else a podium of `h * range(.35,.55)`
  (flags street), footprint scaled by `range(.6,.85)` each axis, then the upper box of a picked
  style (flags roof).
- **Midtown / downtown** (`:199-246`): `fn = downtown ? clamp((f-.6)/.4) : clamp((f-.3)/.3)`.
  Height: downtown `170 + (0.5 fn + 0.5 next()^1.2) * 320` (170 to 490 m); midtown
  `55 + (0.35 fn + 0.65 next()^1.3) * 150` (55 to 205 m). `style = pick([shaft, glass, slab, strip])`.
  `round = chance(dt ? .12 : .06)`. Podium with `chance(dt ? .7 : .6)`: height `range(12,24)` /
  `range(8,18)`, flags street, then inset `range(4,10)` / `range(3,8)` each side (min 10 m).
  If round, footprint becomes square `min(w,d)` and boxes carry the round flag (drawn and collided
  as an inscribed cylinder). `crown = chance(dt ? .7 : .35)`, `crownH = range(4,8)` if crown.
  `setbacks = dt ? int(0,3) : (chance(.3) ? 1 : 0)`. Shaft pieces: each non-last takes
  `remaining * range(.45,.65)`, then footprint `*= range(.74,.88)` (min 8 m); the last takes the
  rest; roof flag on the last piece unless a crown follows; street flag on the first if there was no
  podium. Crown box `max(6, w-3)` by `max(6, d-3)`. Spire with `chance(dt ? .3 : .1)`: width
  `range(2.5,4)`, height `range(30,90)`, flags 0.
- Cell height byte = `min(255, round(cellTop / 4))` (`:254`).

Output for seed 1984: **17,001 boxes** (`plans/T01-city-plan.md:100`); seed 7: 17,179; seed 873145:
16,548 (`plans/T12-app-shell.md:252-254`). Test bounds 10,000 to 26,000 boxes, more than 5,000
buildings (`tests/unit/city/plan.test.ts:44-46`). Building count for 1984 is not stated anywhere I
read.

### 1.5 Lanes (`src/city/lanes.ts:12-38`)

Traffic keeps right. `laneCoordinate(axis, line, dir, offset) = wrap(line*160 + side*offset, 6400)`
with `side = axis==0 ? dir : -dir`. For axis 0 then 1, line 0..39: ground lanes for each slot of the
road spec and each dir in [+1, -1] (kind 'street' or 'avenue', y 0); then, on avenues, sky lanes for
each altitude slot and dir, offset 9 m, y from the axis's altitude list. Totals: 240 street + 120
avenue + 160 sky = **520 lanes** (`plans/T01-city-plan.md:93`).

The plan's `Lane` has **no speed, laps or phase**. Those are chosen inside the street-life and
air-traffic layers' packers (other reports). Lanes are a pure function of the constants, so a
rewrite can derive them inside shaders and skip the array **[inferred]**.

### 1.6 Sites (`src/city/sites.ts:23-133`)

Stream: fork 3. Every `add()` wraps x,z into the tile and draws `seed = rng.next()` last (`:27-31`).
`panelClear(x,y,z,w,h,yaw)` (`:33-36`) rejects a panel whose box (half-extents `w/2+1` along its
width, `h/2+1` up, 2.5 m thick) touches any plan box (`volumeBlocked`, `src/city/queries.ts:50-73`).

1. **Per building, id order** (`:41-74`), skipping plaza kiosks:
   - `roofLight` (colour 6): at `spireTop + 0.8` (size 3 on megas, 1.6 else) if there is a spire,
     else at `top + 1.5` (size 1.2) when `top >= 140`. No random draws except the seed.
   - **Mega**: `pillar` at the spire tip, radius `range(7,10)`, height 2600, colour A; a `ticker`
     ring on segments 1, 3, 5 at `y0 + 0.6h`, half-extents `seg.sx/2+2` and `seg.sz/2+2`, band height
     `range(9,14)`, colour A when `s % 4 == 1` else B. Then next building.
   - `searchlight` if midtown/downtown, no spire, `top >= 60` and `chance(0.07)`: beam length
     `range(700,1400)`, beams `int(1,3)`, yaw `range(0, 2pi)`, colour `chance(.5) ? 7 : A`.
   - `laser` if downtown, crowned, no spire and `chance(0.1)`: length `range(1400,2400)`, beams
     `int(5,9)`, yaw `range(0,2pi)`, colour `chance(.5) ? A : 5`.
   - Roof `holoPanel` if `min(baseX, baseZ) >= 24` and `chance(top <= 130 ? .08 : .2)`:
     `w = min(70, max(24, foot*range(.9,1.5)))`, `h = w*range(.4,.6)`,
     `y = top + 8 + h/2 + range(0,20)`, `yaw = int(0,3) * pi/2`; added only if clear, colour
     `chance(.6) ? A : B` (drawn only when clear).
2. **Per plaza cell** (`:77-92`), at the **block** centre (not the cell centre; they differ by 4 m
   beside an avenue): `chance(.75)` `holoObject` at `y = range(55,110)`, radius `range(20,38)`;
   `chance(.55)` ground `pillar` radius `range(3.5,6)`, height `range(1600,2200)`; `chance(.5)` a ring
   of `n = int(2,4)` searchlights at radius 18 m from phase `range(0,2pi)`, y 0.5, length
   `range(900,1500)`, 1 beam, yaw = their angle, colour 7. Colour = cell palette.
3. **Road panels** (`:95-114`): axis 0,1 x line 0..39 x cell c 0..39. `boost = 1 + 2.5 * field(cell)`;
   `chance((avenue ? .09 : .04) * boost)`. Position: mid-block on the line's centre (`(c+.5)*160`
   along, `line*160` across), facing along the road so it spans the corridor:
   `yaw = (axis0 ? pi/2 : 0) + (chance(.5) ? pi : 0)`. Avenue: 34 x 15 m at
   `pick(panelAltitudes(axis))`; street: 18 m wide, `h = range(28,46)`, `y = range(30 + h/2, 260)`.
   Colour `chance(.5) ? cellPalette : int(0,4)`, only if clear.
   `panelAltitudes` (`:14-21`): from [55, 90,170,260,360, 130,215,310,410, 470] keep those >= 38 m
   from the axis's own sky lanes: axis 0 gives [130, 215, 310, 410, 470], axis 1 gives
   [55, 90, 170, 260, 360, 470] (computed by me from the rule).
4. **Mega side panels** (`:117-131`): per mega, `start = int(0,3)`; for k = 0, 1 take neighbour
   `options[(start + 3k) % 4]` of [[1,0],[-1,0],[0,1],[0,-1]]; `w = range(90,120)`, `h = range(40,52)`;
   at that neighbour cell's centre, `y = neighbourTop + 45 + h/2`, yaw pi/2 if the offset is in x,
   else 0; colour A for k=0, B for k=1; only if clear.

Seed 1984: **2,094 sites** in all (`plans/T01-city-plan.md:100`). Per-kind counts for 1984 are not
stated; test lower bounds: holoPanel 151..1299, holoObject > 15, searchlight > 40, pillar > 20,
laser > 3, roofLight > 100, ticker > 20 (`tests/unit/city/plan.test.ts:176-183`).
(architecture.md section 4.5's "600 sites" is stale.)

### 1.7 Landmarks (`src/city/index.ts:20-48`)

Order: megatowers sorted by `spireTop` descending (x,z = building centre, height = spire tip, cellX/Z),
then plazas in creation order (block centre, height 0), then one `downtown` at the **cell** centre of
`peakCell` with height = that cell's height byte x 4.

### 1.8 Queries (`src/city/queries.ts`)

- **Box index** (`:13-28`): counting sort of boxes by the cell containing their centre
  (`start[1601]`, `list[boxCount]`). Valid because every box lies inside one block.
- **heightAt(x, z)** (`:33-47`): wrap, own cell only, max top of boxes containing the point (round
  boxes as a circle of radius `min(hx,hz)`).
- **collide(pos, r)** (`:76-147`): `r = min(r, 11)` (`MAX_COLLIDE_RADIUS = STREET.corridorHalf - 1`,
  so a sphere in one cell cannot reach the next cell's boxes). Floor: `y >= r`. One pass over the
  own cell's boxes, skipping boxes not overlapping in y. Round box: if above its top, push up only
  when over the disc; else push up when `y > y0 && (y1 - y) + r < (rad + r - d)`, otherwise radially
  out. Square box: closest point; push out along the normal; if the centre is inside, leave through
  the nearest of the four sides or the top (never down). Mutates `pos` keeping its unwrapped frame.
- **volumeBlocked** (`:50-73`): AABB against every box in each cell the volume reaches, wrap-aware.

### 1.9 Who reads what (from grep over `src`)

| Plan part | Read by |
|---|---|
| `cells` | engine (uploads as `uCellTex`, `src/engine/uniforms.ts:18`), air traffic (heroes), streetlife (alleys), holograms, tour (`interest`, height byte), rig (join climb height) |
| `boxes` | buildings layer (all fields), streetlife (low boxes for alleys, `src/layers/streetlife/pack.ts:416-431`) |
| `lanes` | streetlife (street and avenue), air traffic (sky) |
| `sites` | beams (pillar, laser, searchlight), holograms (holoPanel, holoObject, ticker), buildings (roofLight) |
| `landmarks` | tour (megatowers, downtown), viewpoints (downtown, first megatower, nearest plaza), air traffic heroes |
| `heightAt` | viewpoints only (the rooftop search) |
| `collide` | free flight, rig join and blend, viewpoints (push-out) |
| `seed`, `boxCount`, `buildingCount` | buildings layer hash, debug API |

### 1.10 Costly in code for little visible effect (judgement)

- The `BuildingInfo` objects (`massing.ts:10-32`) exist only to feed sites and landmarks.
- Round towers (6 % midtown, 12 % downtown) cost a cylinder branch in `heightAt` and `collide`
  and, in the buildings layer, a second shape; they are a minority of towers.
- `heightAt` and the box index exist mostly for one viewpoint's rooftop search; collision needs the
  index too.
- `panelClear` / `volumeBlocked` (about 1.1 kB gz with the index) guard holograms from intersecting
  boxes; placing panels only over road corridors and above known roofs would avoid it **[inferred]**.
- Lanes are derivable from constants; the array is a convenience.
- Plaza landmarks are used only to pick the Plaza viewpoint; the `downtown` landmark is used for the
  tour start and four viewpoints.
- The cell `seed` byte is read only by the ground shader via `uCellTex` (other report).

---

## 2. Audio (`src/audio`)

### 2.0 Files and sizes

| File | raw | stripped | gz | Role |
|---|---|---|---|---|
| `index.ts` | 1,228 | 385 | 203 | `createAudio`, re-exports |
| `theory.ts` | 2,645 | 1,448 | 512 | scales, MIDI, chord snapping |
| `song.ts` | 34,623 | 24,622 | 6,686 | composition |
| `transport.ts` | 4,111 | 2,447 | 908 | beat maths, scheduler, clock smoother |
| `stations.ts` | 7,977 | 5,359 | 1,665 | five stations |
| `voices.ts` | 32,511 | 26,496 | 4,696 | instruments, `playEvent`, tuning noise |
| `mix.ts` | 22,389 | 14,080 | 4,088 | buses, effects, bed, side-chain, master |
| `player.ts` | 14,772 | 8,822 | 2,824 | AudioContext life cycle, radio switching, beat |
| **total** | **120,256** | **83,659** | **21,582** | |

Contribution labels: **signature** (defines the sound), **supporting** (heard, adds a lot),
**subtle** (barely heard, or only at transitions). They are my judgement from the code and the plan's
stem measurements; nobody has listened to the result (plans/T10-audio.md section 6, H-T10-1 open).

### AUD-01 Transport and scheduler

- Lookahead: `setInterval(tick, 25 ms)`; each tick schedules every event whose beat lies in
  `[cursor, beat(now + 0.2 s))` (`src/audio/player.ts:90-92,167-172`). `now = max(currentTime, quietUntil)`.
- Beats against the audio clock at the **station's** bpm: `beat = (t - startTime) * bpm / 60`
  (`src/audio/transport.ts:10-17`). `startTime = currentTime + 0.15 s` at context creation
  (`player.ts:94,301`) and is shared by all stations.
- Scheduler (`transport.ts:46-80`): walks whole bars from the cursor, asks the song for `bar(n)`,
  emits each event whose beat is in range. Events already in the past are **dropped**, except a pad
  chord with at least 1 beat left to ring, which starts now, shortened (no burst after a stall).
- Emit converts beats to seconds and calls `playEvent` (`player.ts:163-165`).
- Bytes: transport 908 gz plus about half of the player. Per-frame cost: none (timer driven).
- Contribution: signature (it is the clock), cheap.

### AUD-02 Song structure (`src/audio/song.ts`)

- Bar = 4 beats = 16 steps; section = 8 bars; movement = 6 to 8 sections; endless chain of
  movements (`:15-21`). Bar n is a pure function of (seed, n); movements are generated in order and
  cached, bars cached LRU 16 (`:698,710-794`).
- **Movement** (`:347-389`), rng = `createRng(hashInts(seed, 0x5eed, index))`, draws in this order:
  tonic (first movement: `pick(homeKeys)`; later: `previous + pick([5,7,3,-3,2,-2,-4])` mod 12);
  form (first: `intro verse verse chorus break verse chorus chorus`; later: pick of
  `break verse chorus verse chorus chorus` / `intro verse verse chorus break chorus chorus` /
  `break verse verse chorus break verse chorus` / `intro verse chorus break verse chorus chorus`,
  `:154-160`); verse progression `pick(home)`; chorus `chance(.75) ? pick(lift) : pick(home)`, replaced
  by `lift[index % len]` if equal; bass verse and chorus patterns (distinct; clash moves +3);
  lead start degree `pick([0,2,4,7])`; motif A from `fork(1)`, motif B from `fork(2)` starting
  `min(7, startA + int(2,4))`; then verse chord colours (4 `chance(.5)`), chorus colours, turnaround
  (`chance(.6)` ? first : second of the style's pair), arp pattern pick, `answerShift = pick([-2,-1,1,2])`,
  `leadTone = range(.5,.8)`.
- **Chord colour** (`:313-318`): plain style adds the octave root (7 steps); else a ninth (8) or seventh
  (6) by the coin, except: a chord whose ninth is a minor ninth (13 semitones) takes the seventh; with
  `avoidDominant`, a major triad with a minor seventh takes the ninth.
- **Chord per bar** (`:391-399`): verse/chorus `prog[b % 4]`; break takes the verse progression at half
  speed `verse[(b>>1) % 4]`; bar 7 of a section on the tonic chord is replaced by the turnaround.
- **Section info** (`:726-748`): kind, variant (count of that kind earlier in the movement), next and
  previous kind, and `transpose = +2` semitones for the third chorus of a movement.
- **Energy per bar** (`:406-417`): intro 0.3 (bars 0-3) / 0.5; verse 0.65 (first) / 0.72; chorus
  0.92 / 1; break 0.35 (bars 0-5), 0.45 (6), 0.6 (7). `energyAt(beat)` eases from the previous bar's
  value over the first beat (`:812-821`).
- Tabulated (Sunset FM): home keys [9,2,4,6,11,0,7], 7 home and 6 lift progressions, 6 bass and 6 arp
  patterns, 7 call and 6 answer rhythms (`:150-237`). Computed: everything else.
- Bytes: 6.7 kB gz for the whole of song.ts (structure is perhaps a third of it [inferred]).
- Contribution: signature (sections, key changes and fills are what make it a song).

### AUD-03 Drums pattern generator (`song.ts:449-548`)

Per bar, rng = `fork(1)` of `createRng(hashInts(seed, 0xba5, bar))`.

- Kick steps by groove (`:442-447`): four/drive/disco [0,4,8,12]; half [0,10]; lazy [0,6,10]. Played in
  verse, chorus and intro bars 4-7. Velocity chorus 1, verse 0.86, intro 0.72 (non-first hits x0.85 in
  lazy/half). Chorus bars 1 and 5: extra kick on step 14 with `chance(.4)`, vel .7. Drive: odd bars
  (not 7) extra kick on 14, vel .62.
- Snare steps: [4,12] except half [8]; 2 steps long, vel chorus 1 / else .88, tone .9 (gated room
  amount). Intro bar 7 snare on 12. Break bar 6: quarter snares rising .42..; bar 7: eighths then
  sixteenths rising to about .89 (snare roll).
- Fills at bar 7 (`:434-439,482-498`): `lift` (intro, or verse into chorus): toms 13,14,15 at MIDI
  50,45,41; `drop` (into break or intro): toms on 8, 10, 14, 15; `turn`: chorus gets two toms and a
  snare on 14, every turn a snare on 15. Disco: syndrum tom pickups on 14,15 every 4th bar.
- Hats (`:507-534`): verse/chorus, intro bars 4-7, break bars 4-7. Sixteenths in chorus (and later
  verses' second half); drive always sixteenths except intro; half and lazy eighths only. Open hats:
  disco on every off-beat; chorus off-beats (first chorus only steps 6 and 14); verse step 14 on odd
  bars; half step 14 every 4th bar; lazy step 14 on odd bars. Accents for sixteenths .62/.88/.3/.36;
  eighths .85 off-beat, .5 on; jitter `0.94 + 0.12 * next()` drawn on **every** step. Closed hat pan
  +0.18, open -0.18.
- Crash at bar 0 of a chorus (.85), of a verse following a non-verse (.6), of a break (.45), and bar 4
  of later choruses (.5); 12 steps long.
- Riser: break bar 6 (two bars long, .85), verse into chorus bar 7 (.6), intro bar 7 (.5).
- Contribution: signature (gated snare and four on the floor are the genre).

### AUD-04 Bass line (`song.ts:550-584`)

Root placed at or above MIDI 33 (A1). Break: one note per bar, 15.5 steps, tone .1 + .04b (darkening
filter build). Intro bars 4-7: eighths (or two held halves if legato). Verse/chorus: the movement's
16-step pattern, offsets in scale steps above the chord root (-1 rest), accents 1 / .86 / .74 by
position, level chorus 1 else .82, tone chorus .72 else .45 + .06 x min(variant,2). Note length .8
step (staccato) or, legato styles, to the next note minus .3 step. Contribution: signature (the
sixteenth-note bass is the core of outrun).

### AUD-05 Pads (`song.ts:590-614`)

Four notes: triad placed at or above MIDI 57, colour note at or above 65, moved up an octave if it is
a semitone from a triad note (`padVoicing`). Pans [-.45, .45, -.2, .2] by sorted order. A chord that
lasts two bars is one long chord (31.5 steps) started on the even bar. Tone and velocity per section
(intro .2 + .04b, verse .42 + .06 min(variant,2), chorus .75 at velocity 1, break .3 + .05b).
Contribution: signature (harmony and width).

### AUD-06 Arpeggio (`song.ts:616-640`)

Rungs of the chord ladder `steps = 2*(rung % 3) + 7*floor(rung/3)` (root, third, fifth, octave...),
from the root placed at or above MIDI 55. Rate: intro bars 0-3 every 2 steps then every step; first
verse silent for bars 0-3 then every 2; later verses every step; chorus and break every step; then
multiplied by the style's `arpEvery`. Velocity x accent (1 on beats, .8 else) x jitter; pan
alternates +-0.45. Contribution: supporting (busy, sits under the lead; stem 8 to 15 dB under bass
and pad, plans/T10-audio.md:203).

### AUD-07 Lead (`song.ts:325-345, 648-682`)

- Motif = two bars: a "call" rhythm and an "answer" rhythm ending on a long note. The line walks the
  scale: repeat a note with p .14, keep direction with p .68, step sizes [1,1,1,1,2,2,3], bounce at
  degrees -3..7; the answer starts heading back towards the first note. Notes capped at 8 steps.
- Played in choruses (bars as phrases 0..3: statement, repeat with the last note moved by
  `answerShift`, contrast motif B (lifted 2 degrees in later choruses), return ending on root or
  fifth) at velocity .9, and in later verses bars 4-7 as a quieter, darker hint (velocity .6, tone
  -.2). Notes on beats 1 and 3, notes >= 6 steps and phrase ends snap to the nearest chord tone, with
  a rule that a moving line never becomes a repeated note. Tonic placed at or above MIDI 65.
- Slide: when a note starts exactly where the last ended and within 7 semitones, it glides in from
  the previous pitch (`glide = previousMidi - midi`).
- Contribution: signature (the hook), but only present in choruses and late verses.

### AUD-08 Ambience fly-bys and the bed

- Whoosh events (`song.ts:688-694`): per 4-bar block, `rng(hashInts(seed, 0xf1b, block))`: with p .35
  one whoosh in a random bar of the block, at a random step, 20 to 34 steps long, velocity .5-1,
  colour random, direction +-1. Voice: band-passed noise (centre 320 + 700 colour, rising to 1.5x then
  falling to 0.6x), swelling to 0.13 vel at the midpoint, panned -0.85 to +0.85 across
  (`voices.ts:261-278`). Contribution: subtle (stem -50 dBFS RMS).
- City bed (`mix.ts:456-472`): an 8 s stereo brown-noise loop (leaky integrator 0.998, crossfaded
  0.5 s, `:192-219`) through a low-pass at 240 Hz (Q .5) whose cutoff wobbles +-90 Hz at 0.045 Hz,
  gain 0.06, and a band-pass at 850 Hz (Q .35), gain 0.016 wobbling +-0.008 at 0.071 Hz. Sits about
  24 dB under the music. Contribution: subtle.

### AUD-09 Swing

`swingEvents` (`song.ts:701-708`): events on integer step with `step % 4 == 2` (off-beat eighths)
come late by `swing x 1 step`. Only Plaza (0.33). Subtle but part of Plaza's character.

### AUD-10 The five stations (`src/audio/stations.ts`)

Song seed: Sunset FM uses the city seed; others `hashInts(citySeed, 0x7ad10, dialIndex) >>> 0`
(`:281-284`). Dial order sunset, obsidian, velvet, starport, plaza; `R` and the menu wrap round.

| | Sunset FM 88.8 | Obsidian 93.3 | Velvet 97.1 | Starport 101.5 | Plaza 104.3 |
|---|---|---|---|---|---|
| Genre (menu) | Outrun | Darksynth | Chillwave | Spacesynth | Mallsoft |
| BPM | 105 | 112 | 84 | 120 | 78 |
| Scale | natural minor | Phrygian [0,1,3,5,7,8,10] | major | Dorian [0,2,3,5,7,9,10] | major |
| Home keys | A D E F# B C G | A Bb B C | D E F G | (Sunset's) | F G C D |
| Colour | 7th/9th, no dominant 7th | plain (octave root: power chords) | rich | rich | rich, dominant 7ths allowed |
| Groove | four | drive (16th hats, extra kicks) | half (kick 0 and 10, snare 8) | disco (open hat every off-beat, syndrum pickups) | lazy (kick 0, 6, 10), swing .33 |
| Bass pattern | 6 tables, staccato | 4 tables, driving 16ths, with bII | 4 sparse held (legato) | 4 octave-bounce | 4 walking, held |
| Arp rate | 16ths | 16ths | 8ths | 16ths | 8ths |
| Kick (from/to/tail Hz, drop s, length s, click) | 180/54/45, .09, .33, .22 | 200/47/38, .075, .4, .24 | 150/55/50, .08, .3, .08 | 175/52/46, .085, .3, .25 | 140/58/52, .08, .26, .05 |
| Kick drive | 2.2 | 3.4 | 1.4 | 2.2 | 1.2 |
| Snare | gated | gated | soft | clap | soft |
| Bass voice | saw | grit + bus drive 3 | round | pluck | round |
| Pad voice | saw | dark | glass | saw | keys (FM e-piano) |
| Arp voice | pluck | pluck | bell (FM 3.5:1, 0.9 s) | square | mallet (FM 4:1, 0.34 s) |
| Lead voice | saw | saw | flute | square | muted |
| Hall reverb | 2.6 s | 1.9 s | 3.8 s | 2.2 s | 2.2 s |
| Delay beats / feedback | .75 / .42 | .5 / .32 | .75 / .5 | .5 / .38 | .75 / .3 |
| Chorus depth | 1 | .6 | 2 | 1.2 | 1.4 |
| Tape low-pass / wow | none | none | 9500 Hz / .0015 s | none | 5200 Hz / .0042 s |
| Duck depth | 1 | 1.1 | .6 | 1 | .5 |
| Level overrides | none | kick .7, bass .55, sum .9 | kick 1.4, snare 1.8, bass .6, pad .4, lead .8, sum 1.25 | snare 2.5, lead .8 | kick 1.4, snare 1.8, bass .55, arp 1.4, lead .75, sum 1.25 |

Progressions, turnarounds and bass tables per station: `stations.ts:41-258` (each 4-5 home, 4-5
lift progressions, 4 bass patterns). Levels were evened by measurement to within about 1 dB of Sunset
FM (plans/T10-audio.md:292-307). Bytes: stations.ts 1.7 kB gz plus the voice variants in voices.ts
(about 60 % of voices.ts is variants [inferred]) and the optional mixer stages.
Contribution: the radio as a whole is an operator request; Sunset FM is signature, the other four are
supporting variety.

### AUD-11 Voices (`src/audio/voices.ts`)

Every note builds its own nodes, schedules all automation on the audio clock, and disconnects its
outputs when its last source ends (`own`, `:13-20`). Envelopes start and end at exactly zero
(`strike`: linear attack, exponential decay to `floor x peak`, 6 ms linear to zero, `:67-75`). Noise
sources read the shared 2 s white-noise buffer from an offset `started x 0.2371 s`.

| Voice | Graph (per note) | Nodes | Contribution |
|---|---|---|---|
| kick (`:92-114`) | sine `from`->`to` in `drop` s ->`tail` by the end, amp 1.5 ms attack, hold 20 ms, exp to 1.2 %; plus 20 ms noise click through band-pass 3.2 kHz Q .8; then `mix.duck` | 5 (+1 ConstantSource for the duck) | signature |
| snare gated (`:120-149`) | noise -> HP 900 -> LP 7.5k -> amp (.9 v, 0.22 s, floor .02); triangle 215->165 Hz (0.15 s, .7 v); sine 345->250 Hz (0.09 s, .35 v); send of the noise for 70 ms to the gated room at `v x tone` | 10 | signature |
| clap (`:155-176`) | noise -> HP 600 -> BP 1150 Q 1.1 -> amp with three 11 ms slaps then a 0.21 s tail; 45 % gated send | 5 | signature for Starport |
| soft snare (`:179-197`) | noise HP 1.7k -> LP 6k (0.17 s); triangle 190 Hz body .3; 20 % gated send | 8 | supporting |
| tom (`:199-222`) | sine 1.55x -> 1x in 70 ms, 0.34 s; noise skin BP 2.4k 45 ms; gated send | 7 | supporting (fills) |
| hat (`:225-232`) | noise -> HP 7.2k -> LP 12.5k -> amp (50 ms closed, 120-320 ms open) -> panner | 5 | supporting |
| crash (`:234-241`) | noise HP 3.8k LP 11k, 1.7 s | 4 | supporting (section marks) |
| riser (`:244-258`) | noise BP 400 -> 6.5k Hz Q 1.6 exp, gain swelling .02 -> .45 | 3 | supporting (transitions) |
| whoosh (`:261-278`) | see AUD-08 | 4 | subtle |
| bass saw / grit / pluck (`:292-326`) | saw (-detune) + saw or square (+detune) at .42 -> resonant LP whose cutoff snaps from `floor + sweep x (.45+.55v)` to `floor` with time constant `fall`; sine sub (level .55/.5/.45) bypassing the filter; amp tc 3 ms on, 9 ms off; tail 80 ms. Shapes: saw detune 7, Q 2+2.5t, floor 170+420t, sweep 600+3600t, fall .05; grit 11, 3+3t, 240+520t, 900+3800t, .07; pluck square, 4, 2+1.5t, 140+300t, 1000+2800t, .035 | 7 (3 oscillators) | signature |
| bass round (`:329-350`) | triangle + sine sub (.7) through LP Q .9 from 1.8x to `420+650t`; soft attack and 0.2 s tail | 5 | signature for Velvet and Plaza |
| pad saw / dark (`:353-372`) | 2 saws +-(7 + midi%5) cents -> LP (Q .6, opens from .45x to `650+2700t` with tc .5; dark Q 1.3, `380+1400t`) -> amp (tc .13 on, .27 off, tail 1.9 s) -> panner | 5 per note, 20 per chord | signature |
| pad glass (`:375-396`) | 2 triangles +-(9 + midi%4) + sine octave at .22 -> LP `1500+3000t` -> amp (tc .32 on, .55 off, tail 2.8 s) -> panner | 7 / 28 | signature for Velvet |
| pad keys (`:402-426`) | FM e-piano: sine carrier, sine modulator at 1:1 with index from `hz(1.2+1.6t)(.5+.5v)` decaying to `.18 hz`; tine sine at 7.1x for 0.28 s; amp fast attack then decay to .22 (tc .7) -> panner | 7 / 28 | signature for Plaza |
| arp pluck (`:429-446`) | saw -5 + square +5 at .45 -> LP Q 2.2 from `floor + 1200 + 5200t` to `floor = 500+500t` (tc .05) -> 0.42 s strike -> panner | 6 | supporting |
| arp square (`:449-466`) | square + square octave at .3 -> LP Q 3, faster close; 0.32 s | 6 | supporting (Starport) |
| arp FM bell / mallet (`:469-483`) | sine carrier, sine modulator at 3.5x (bell, 0.9 s) or 4x (mallet, 0.34 s), index decaying with tc `ring x .12` | 5 | supporting (Velvet, Plaza) |
| lead saw (`:486-528`) | 2 saws +-8 cents + square at .4 -> LP Q 1.3 from 1.7x to `min(7000, 2.2hz + 700 + 2600t)`; glide 50 ms; vibrato 5.6 Hz to 13 cents from .16 s to .5 s on notes > .3 s; tail .35 s | 6, or 8 with vibrato | signature |
| lead square (`:552-573`) | 2 squares +-6 + saw .3 -> LP Q 1.6; glide 70 ms; vibrato 6.3 Hz 16 cents | 6 / 8 | signature for Starport |
| lead flute (`:576-604`) | triangle + octave sine .16 -> LP Q .7; breath noise BP at 2x (Q 2.5); vibrato 4.9 Hz 20 cents | 8 / 10 | signature for Velvet |
| lead muted (`:607-627`) | square + saw .5 -> LP Q 2.6 opening from 1.3 hz over tc .14; vibrato 4.4 Hz 12 cents | 5 / 7 | signature for Plaza |
| tuning (`:635-658`) | 0.45 s noise BP Q 3.5 sweeping 700 -> 2900 -> 1100 Hz at .5, plus a sine whistle 1700 -> 2500 -> 1500 Hz at .012 | 5 | subtle, but the radio's character |

Polyphony guard (`:663-682`): at 64 sounding voices, hats, open hats, arpeggio and whooshes are
dropped; at 88 everything except kick and snare. Normal play peaks at 20 to 26 voices
(plans/T10-audio.md:165-179, 296-300).

### AUD-12 Mix bus (`src/audio/mix.ts:292-540`)

Persistent graph per mixer (one mixer per station; a switch builds a new one):

- **Master** (`:328-360`): `premaster` (gain .7 x station sum, stereo) -> [wow: a delay of
  `.004 + 1.2 wow` s modulated by LFOs at .31 Hz (+-wow) and 4.7 Hz (+-.025 wow)] -> high shelf 9 kHz
  -1.5 dB -> [tape: LP at `tape` Hz, Q .6] -> HP 28 Hz -> compressor (threshold -14 dB, knee 10,
  ratio 2.5, attack 15 ms, release 250 ms) -> trim .58 -> soft clamp (wave shaper, 4097 points:
  linear to .36, then `.36 + .13 tanh((x-.36)/.13)`, ceiling .49 = -6.2 dBFS) -> volume ->
  gate (fades) -> destination.
- **Hall reverb** (`:362-368`): convolver, `normalize = false`, impulse = stereo noise, 12 ms
  pre-delay, one-pole low-pass whose corner falls from 9 kHz to 1.5 kHz (`1500 + 7500 e^-2.2t`),
  4 ms rise, `exp(-6.9 t / seconds)` decay (60 dB over the length), scaled to unit energy
  (`:222-253`). Return .3. Sends: pad .3 (after duck), arp .2, lead .35, snare .1, delay return x .25.
- **Gated room** (`:402-406`): convolver, 0.3 s stereo noise with 4 ms rise, `exp(-t/.45)` (almost
  flat) and a 14 ms raised-cosine cut at the end, unit energy (`:256-272`); input = per-note sends
  (only the first 70 ms of a snare or tom); out through HP 280, LP 4.8k, gain 7.5 into the drum bus.
- **Ping-pong delay** (`:370-389`): time `delayBeats x 60 / bpm`; in -> LP 3.2k -> HP 300 -> left
  delay -> feedback -> right delay -> feedback -> back into the LP (each repeat darker); left and
  right merged to stereo; return .5, and .25 of it into the reverb. Sends: arp .5, lead .42.
- **Drums** (`:391-410`): kick gain .56 -> wave shaper `tanh(drive x)/tanh(drive)` -> drum bus;
  snare .38; gated input .38; hats .2; perc (toms, crash, riser) .3.
- **Bass** (`:412-425`): gain .3 -> [drive: x1.6 -> tanh shaper (2x oversample) -> LP 2.6k Q .8 ->
  x.55] -> duck gain -> premaster.
- **Pad** (`:427-443`): gain .165 -> HP 150 -> (dry x .6) and a two-voice chorus (delays 17 ms and
  23 ms, LFOs .31 Hz +-3.5 ms x depth and .47 Hz +-4.2 ms x depth, merged left/right, wet .9) ->
  duck gain (stereo) -> premaster, and .3 to the reverb.
- **Arp** .32 -> duck -> premaster; **lead** .25 -> premaster (lead is not ducked).
- **Side-chain** (`:474-518`): every kick (at most one per 0.2 s) creates a `ConstantSourceNode` whose
  offset goes 0 -> -amount (tc 6 ms), holds 35 ms, returns (tc 90 ms), lives 0.665 s; it feeds a bus
  scaled per destination (`min(.9, depth x station duck)`: pad .72, bass .5, arp .4) into the duck
  gains' `gain` params, which rest at 1. Offset initialised to 0 because the source otherwise sounds
  1 for one frame (a click found by measurement, plans/T10-audio.md:378-385). Contribution: signature
  (the pumping pad is the genre's sound).
- Node count of the Sunset mixer: about 69 persistent nodes, 2 convolvers, 4 LFO oscillators, one
  looping buffer source **[my count from the code]**. Optional stages add 4 (wow), 1 (tape), 4 (drive).
- Buffers generated in JS per mixer: white noise 2 s mono; bed 8.5 s x 2 channels; hall
  `reverbSeconds` x 2 channels; gated 0.3 s x 2. At 48 kHz that is about 1.3 million random samples
  per mixer for Sunset FM, 1.6 million for Velvet **[computed from the code]**.

### AUD-13 Stations keep broadcasting (`player.ts:187-216`)

All stations share `startTime`, the moment the music first started. Tuning: new song for the station
seed, new bpm, `quietUntil = now + 0.45 s` while playing; the scheduler restarts at the start of the
bar in progress at `quietUntil` on the new station's clock (so it lands mid-song; the late-pad rule
supplies the chord at once); the old mixer fades out (tc 12 ms) and is disposed after 600 ms; a new
mixer is built, faded in with tc 20 ms, and the tuning noise plays on it. Suspended or hidden: no
noise, stays silent, fades in on the next opening. Before `start()`: just chooses the station.
Nothing is simulated for stations not heard: it is all arithmetic on the shared clock. The beat
jumps at a switch because positions differ by tempo (accepted, plans/T10-audio.md:507-510).

### AUD-14 The beat signal (`player.ts:310-321`, `src/engine/engine.ts:215-247`)

- With audio running: `heard = smoothedCurrentTime - outputLatency` (latency from
  `ctx.outputLatency`, capped .3 s), where the smoother carries `currentTime` forward by the wall
  clock for at most 50 ms between audio callbacks and never runs backwards (`transport.ts:91-107`).
  `beatPosition = max(0, (heard - startTime) x stationBpm / 60)`. `energy() = song.energyAt(beat)`.
- `beatPosition()` is null unless the context is running (idle, suspended, hidden, closed). Muted
  still counts as running.
- Without audio: engine uses the loop clock `beat = time / 4096 x 7168` (105 BPM, a whole number of
  beats per loop, `src/core/clock.ts:69-71`), energy 1.
- Engine packs `uBeat = ((1 - fract(beat))^3, fract(beat/4), floor(beat) mod 16, energy)`.
  Note `.z` counts beats mod 16 (four bars), not sixteenth steps.
- Measured: beat within 6.7 ms of a straight line, 105.005 BPM (plans/T10-audio.md:243-245).

### AUD-15 iPhone silent switch (`player.ts:115-122, 289`)

Inside `start()`, before `new AudioContext`, `navigator.audioSession.type = 'playback'` if the API
exists and is not already playback; wrapped in try/catch. Safari 16.4+ only; no effect elsewhere.
About 150 bytes. Operator instruction, 2026-12-02 (plans/T10-audio.md:359-371). Not tested on an iPhone.

### AUD-16 Start, mute, volume, suspend (`player.ts`)

- `start()` creates the context (`latencyHint 'interactive'`) and the mixer inside the gesture,
  `startTime = now + .15`, listens to `statechange` and `visibilitychange`; resolves within 400 ms
  even if the browser keeps the context suspended; never rejects (`:286-308, 323-332`).
- First opening fades in with tc .6 s from the first beat (about 2 s to full); later openings tc .08
  (`:229-241`).
- Suspend (also on hidden tab): stop the timer, fade out (tc 12 ms), suspend the context 70 ms later
  (`:256-273`). Resume: resume the context, fade in, restart the timer; the audio clock stopped, so the
  music continues where it was.
- Volume: gain = volume^2 (tc 30 ms). Module default .8; the app passes the stored `volume`, default
  .7 (-6.2 dB), and **has no control to change it** (`src/app/settings.ts:27`, grep: no `setVolume`
  in `src/app`).
- Mute: volume gain to 0; the music and the beat keep running.
- The app also calls `suspend()` / `resume()` on `visibilitychange` (`src/app/app.ts:284-292`); the
  player tracks the two reasons separately.

### AUD-17 Run-time cost and where a simpler graph would do

Most expensive at run time **[inferred from the code, not profiled on a phone]**:

1. **Node churn.** A Sunset chorus bar (2.29 s) has about 4 kicks, 2 snares, 16 hats, up to 16 bass,
   16 arp, 4 pad notes and 3 to 6 lead notes: about 60 events and 390 nodes, so roughly 170 node
   creations and the same number of disconnects per second, plus up to 50 automation events per
   second per busy voice. Glass and keys pads cost 28 nodes per chord with 2.8 s tails.
2. **Two convolvers running continuously**, a 2.6 s stereo hall (3.8 s on Velvet) and the 0.3 s
   stereo gated room. Convolution of a multi-second stereo impulse is usually the single largest
   steady cost in a Web Audio graph on a phone [memory].
3. **Station switch**: a full mixer rebuild (1.3 to 1.6 million JS random samples, two new
   convolvers) and two mixers alive for 0.6 s.
4. Per-note stereo panners (pads, arp, hats, whoosh) and a `DynamicsCompressor`.

Where a smaller graph would sound nearly the same (judgement):

- **Noise voices** (hats, crash, riser, whoosh, snare rattle, clap, kick click): one persistent
  looping noise source per filter colour, with only a gain envelope per hit (`setValueAtTime` /
  ramps on a long-lived gain). Sounds the same; removes most of the churn.
- **Gated room**: an envelope on the snare's own noise (hold about 0.25 s at a lower level, then cut)
  gives the same gated shape without a convolver.
- **Hall**: a shorter impulse (1 to 1.5 s) or a two-delay feedback network; the tail is mostly under
  the music.
- **Pads**: one filter and one amp per chord instead of per note; or a persistent pad voice per
  chord tone with retuned frequencies.
- **Side-chain**: direct `setTargetAtTime` on the three duck gains per kick (the first version did
  this; it was replaced only out of caution about long automation timelines).
- **Arp** could share the lead's delay and drop the per-note panner (pan via two buses).
- **Station switch**: keep one mixer; change only the voice variants, delay time and levels; drop
  the bed and IR regeneration.
- The **master clamp + compressor** could be a single shaper with fixed headroom if levels are fixed.

---

## 3. Camera (`src/camera`)

### 3.0 Files and sizes

| File | raw | stripped | gz |
|---|---|---|---|
| `tour.ts` | 32,462 | 23,407 | 6,683 |
| `rig.ts` | 22,809 | 16,449 | 4,674 |
| `input.ts` | 14,945 | 9,232 | 2,562 |
| `dom.ts` | 6,609 | 4,764 | 1,511 |
| `flight.ts` | 6,622 | 4,141 | 1,457 |
| `viewpoints.ts` | 4,607 | 3,339 | 1,283 |
| `index.ts` | 849 | 576 | 307 |
| `tile.ts` | 425 | 184 | 149 |
| **total** | **89,328** | **62,092** | **18,626** |

Pose convention (`src/contracts/camera.ts:4-20`): yaw then pitch then roll (YXZ), yaw 0 looks along
-z (towards the sun), positive yaw turns left, positive pitch looks up; `fov` vertical degrees,
default `CAMERA_FOV = 62`, near 1, far 14000.

### CAM-01 Tour route generator (`src/camera/tour.ts`)

- **Representation**: a ring of up to 256 straight segments (13 doubles each: start time, duration,
  start position, velocity, look kind/target/height/strength) generated on demand 7 s ahead and kept
  8 s behind (`:51-53, 666-681`). Asking for an earlier time than kept regenerates from the start
  (about 1,500 legs at the end of the loop, under 1 ms, plans/T11-camera.md:245-249). Stored x,z are
  shifted by whole tiles to stay small (`:655-663`).
- **Headings**: 0 = -z (towards the sun), 1 = -x, 2 = +z, 3 = +x; legs run along road centre lines
  (grid lines), so the air above them is free at every height.
- **Opening shot** (`:232-252, 281-288`): on the avenue nearest the `downtown` landmark's column,
  starting about two avenue crossings short (z = `ceil((cellZ+4)/4)*4*160`), heading 0 (towards the
  sun), y 150, first leg to the next node plus 1,280 m, aiming y 115 at 38 m/s, scene canyon (125 m),
  2 legs left (max 4).
- **Rejoin start** (`:289-308`): from any road point with a heading: y < 40 skim (6..9 m, 32 m/s);
  y < 330 canyon (55..185 m, 36 m/s on an avenue, 29 on a street); else high (520..680 m, 46 m/s);
  first leg to the next node plus `int(1,3)` cells.
- A 20 s pre-roll segment before t = 0 lets the kernel average through the start (`:310-328`).
- **Scenes** (`:376-416`), chosen when the current scene's legs run out. Weights: canyon 3.5, skim 3,
  high 1.5, mega 2.5, with the current scene's own weight set to 0; after a megatower: high 2.5,
  skim 3, canyon 2.5, mega 0.
  - canyon: altitude `range(60,180)`, 3-5 legs; each leg aims `clamp(sceneY + range(-25,25), 45, 200)`.
  - skim: `range(6,9)` m (street level), 2-3 legs counted only once within 25 m of altitude, at most
    legs + 6 legs in all.
  - high: `range(520,680)`, 2-4 legs (max legs + 5).
  - mega: altitude current if above 350 m, else `range(120,220)`; orbit ring 1 (round the nine blocks
    centred on the tower, 480 m square) with p .7, else ring 0 (its own block, 160 m square).
- **Turning** (`:447-512`): at each node choose straight / left / right. Turn probability by scene and
  road kind: canyon .65 (avenue onto avenue crossing), .8 (street onto avenue crossing), .2 (avenue
  at a street crossing), .1 (street at a street crossing); skim and high off an avenue: .85 at an
  avenue crossing, .04 else; on an avenue: .3 (skim) or .45 (high) at an avenue crossing, .03 else.
  Each option is weighted by `30 + interest`, where interest is the mean cell-height byte of the four
  cells round the node 3 and 6 cells ahead in that direction (the tour drifts towards tall towers).
- **Leg length** (cells): canyon `chance(.7)` ? to the next avenue crossing (or one beyond if that is
  only 1 cell) : `int(2,4)`; skim and high on an avenue: to the next avenue crossing, plus 4 more
  cells if it is a full 4 or with p .5; on a street: to the next avenue crossing.
- **Altitude**: linear per leg, change limited to 0.26 x leg length (`SLOPE`).
- **Speed per leg** (m/s): canyon 34-40 on avenues, 27-31 on streets; skim 30-36 below 40 m, else
  40-46; high 50-60 above 250 m, else 40-46; mega route 36-42 / 28-32; orbit 36-42 (ring) or 32
  (tight); leaving the tower 38-44.
- **Corner speed** (`:94-129, 606-657`): smoothing cuts inside a corner by `v x SMOOTH / 6`; the
  fastest constant speed that keeps the cut inside both corridors with a margin of 3.5 m (street) or
  6 m (avenue) is found by bisection: 19.0 m/s street-street, 24.6 mixed, 31.3 avenue-avenue (times
  .97). Each leg is split into an entry section at the previous corner's speed, a cruise section and
  an exit section at the next corner's speed, each corner section lasting `1.06 x SMOOTH` = 2.76 s;
  short legs fall back to one speed.
- **Megatower visit** (`:419-444, 515-577`): pick a tower and one corner of its orbit square, cost =
  |ahead| + |across| + random x 1.5, +8 if behind, +3 if level, +2 if a turn is needed, +20 if within
  3 cells; the last two towers visited are excluded. Route there cell by cell (straight, then turn),
  looking at the tower (strength .75 within 500 m, .55 within 1,300 m). Orbit: 2-4 sides (ring) or 3-4
  (tight), climbing towards `H x range(.42,.58)` (or `min(.85H, y+120)` if already near), slope limit
  .3 (ring) / .45 (tight) of the side length, looking at the tower at strength .9. Then leave straight
  on, climbing at most 30 m, and pick a new scene (mega excluded).
- **Looks** at other times: towards the nearest megatower within 1,100 m with p .45 (canyon), .55
  (high), .3 (skim), strength `range(.45,.7)`; or, above 300 m on an x-running leg, towards the sun
  with p .6, strength .6.
- Bytes: about 4 kB gz of tour.ts is the generator **[inferred share]**. CPU: generation only when
  time crosses into new legs; negligible.

### CAM-02 Tour pose evaluation (`tour.ts:695-852`)

- Position and velocity = the raw route convolved with a triangle kernel of half-width
  `SMOOTH = 2.6 s`, integrated exactly by Simpson's rule per piece (`smooth`, `:711-748`). Corners
  are rounded, speed changes eased, acceleration continuous.
- Yaw and path pitch from the vector to the smoothed position 1.4 s ahead (`LOOK_AHEAD`).
  `pitch = .55 x pathPitch - .17 x smoothstep(150, 600, y) + .05 x (1 - smoothstep(6, 50, y))` (look
  down a little when high, up a little at street level).
- **Bank**: lateral acceleration from second differences of the raw route over +-2.6 s, at t,
  t + .7 and t + 1.4 weighted .25/.5/.25; `roll = 0.24 x tanh(lateral / 11)` (`:751-807`).
  Measured peak 10.3 degrees.
- **Looks**: each segment with a look target contributes its share of a triangle kernel of
  half-width 3.5 s x strength x taper (`1 - smoothstep(.9, pi, |angle off the path|)`) to a yaw and
  pitch offset; megatower pitch aims at 85 % of its height, clamped (`:809-840`). Sun look pitch .05.
- **View smoothing** (`:765-782`): yaw, pitch and roll averaged over five poses at -1.5, -.75, 0,
  +.75, +1.5 s with weights 1/9, 2/9, 3/9, 2/9, 1/9 (position untouched). This took the peak yaw rate
  from 74 to about 41 deg/s.
- Pitch clamped to +-1.2.
- Measured over 30 simulated minutes, five city/seed pairs: no collisions, at least 3.76 m from the
  building line, altitude 6 to 793 m, speed 13.5 to 61.9 m/s, yaw rate peak 37.7 to 45.6 deg/s, and
  6.1 to 6.8 microseconds per pose on the desktop (plans/T11-camera.md:348-360).
- **Per-frame CPU**: one `sample` = 5 `pose` evaluations, each 2 kernel integrals, 9 raw lookups and a
  look-kernel walk: about 10 kernel integrals per frame. Engine CPU per frame with everything was
  0.22 to 0.38 ms on the desktop (plans/T11-camera.md:412).

### CAM-03 Rig: phases and handover (`src/camera/rig.ts`)

- Phases: `tour`, `free`, `join` (flying back to a road), `blend` (cross-fade onto a new tour),
  `ease` (glide to a viewpoint). `mode` reports `tour` for tour/join/blend, `free` for free/ease
  (`:98, 191-193`).
- Tour time advances by `dt x rate` (rate 1, or .6 under reduced motion, eased at rate 2/s). A frame
  with `dt = 0` and a different `frame.time` is a scrub (`?t=`): tour time = `frame.time` (`:430-458`).
- **Take-over** (`:261-283`): any key or stick movement or mouse look while on the tour switches to
  free flight from the current pose, keeping velocity and the panned view (`:453`).
- **Return** (`Space`, Back to tour; `:337-410`): find the nearest of the four road lines round the
  camera's cell that a 1 m sphere can reach in a straight line (probes every 1.5 m with `collide`);
  if none, first climb to `max(y, cellTop + 25)` (max 1,480 m). Start a new tour there
  (`seed = hashInts(seed, epoch)`) heading the way the camera moves (or looks). Fly there with a
  critically damped spring (omega 1.6, target distance capped at 120 m, so about 96 m/s at most),
  turning with omega 1.1 (x .7 reduced), with collision. Settled when within 2.5 m, under 6 m/s,
  within .6 rad of the tour yaw and after .8 s, or after 9 s (+ climb time). Then blend 2.5 s with a
  quintic smootherstep onto the moving tour.
- **Speed zoom** (`:482-486`): in free flight (not reduced), fov widens by up to 7 degrees with
  `smoothstep(90, 420, speed)`, damped at rate 3/s.
- **Lens**: tour lens from pinch/wheel (CAM-07), followed at rate 14/s; returns to 62 off the tour at
  rate 3/s. Output fov rounded to .05 degree (`:494`).
- **Free-flight lean**: roll `-0.07 x clamp(sideways speed / 70)`, damped 4/s (`:530-533`).
- `resumeSuggested` turns true after 30 s with no input in free flight (`:67-68, 203-205`). **The app
  never reads it** (grep over `src/app`).
- No camera shake anywhere.
- Bytes: rig.ts 4.7 kB gz; the join/blend machinery is about half of it **[inferred]**. Per-frame
  CPU: trivial except the tour sample.

### CAM-04 Free flight (`src/camera/flight.ts`)

- Sphere radius 1.8 m (also the lowest eye height; the near plane's corner is 1.58 m from the eye at
  16:9 and 62 degrees, plans/T11-camera.md:267-268). Ceiling 1,500 m. Pitch limit +-1.5 rad.
- Controls in the camera frame: forward along the view direction (climbs when looking up), right
  along the horizon, up along world y at .7; the vector is normalised to at most 1 (`:104-118`).
- Top speed `45 x (1 + clamp(y,0,1500) / 300) x (boost ? 3.5 : 1)` m/s: 45 at the street, 90 at
  300 m, 270 at 1,500 m; boost to 945 m/s (`:13-16, 46-48`).
- Velocity approaches the target exponentially at rate 3/s, integrated exactly; steps of at most
  1/120 s so 30, 60 and 144 Hz fly the same path (`:119-135`).
- **Move and slide** (`:55-96`): each step is cut into moves of at most 1.5 m (max 96); after each
  move `collide`; the push direction removes the velocity and the remaining move's component into
  the wall, so the camera slides. No tunnelling at 900 m/s with a 100 ms frame (tested).
- Per-frame CPU: 2 steps at 60 Hz x 1 to 6 sub-moves x one cell's boxes (about 10 on average).
- Bytes: 1.5 kB gz with the springs used by the rig.

### CAM-05 Viewpoints 1 to 6 (`src/camera/viewpoints.ts:51-105`)

With `D` = downtown landmark (peak cell), `M` = tallest megatower, `P` = plaza nearest D,
`avenueX = round(D.cellX / 4) * 4 * 160`:

| Key | Name | Pose (x, y, z, yaw, pitch) |
|---|---|---|
| 1 | Sunset Avenue | avenueX, 2.4, (D.cellZ + 1.5) x 160, 0, .07 |
| 2 | Downtown Canyon | avenueX, 120, (D.cellZ + 3.5) x 160, 0, .02 |
| 3 | Rooftop | tallest flat roof in D's cell (6 m grid search, flat 5 m each way), 3 m back from its sun-side edge, y = roof + 2.4, yaw .25, pitch -.1; fallback avenueX, max(60, D.height + 4), cell centre z, .5, -.14 (`:28-49`) |
| 4 | Panorama | avenueX, 900, D.z + 1500, 0, -.3 |
| 5 | Megatower | x = (M.cellX + 1) x 160 (road east of its block), z = M.z + 240, y = max(120, M.height / 2), yaw = .35 x yaw towards the tower, pitch .12 |
| 6 | Plaza | the intersection at P's far corner ((P.cellX+1) x 160, (P.cellZ+1) x 160), y 70, yaw towards the plaza centre, pitch -.5 |

Each is pushed out of any box (`collide` with r 2.0, up to four times). Choosing one glides there in
1 s along a straight line with quintic easing (may pass through buildings), then free flight; under
reduced motion it cuts (`rig.ts:217-235, 596-616`). The app toasts the name. Keys `1`-`6` and numpad.
Bytes: 1.3 kB gz plus the ease code in the rig.

### CAM-06 Input mapping (`src/camera/input.ts`, `src/camera/dom.ts`)

Keys (`input.ts:91-108`):

| Key | Action |
|---|---|
| W / S, Up / Down arrows | forward / back |
| A / D | strafe left / right |
| Q / E | down / up |
| Left / Right arrows | turn (1.3 rad/s) |
| Shift (either) | boost x3.5 |
| Space | toggle tour / free |
| 1-6, numpad 1-6 | viewpoints |
| Esc | menu |
| M | mute |
| H | stats |
| T | next mood |
| P | photo mode |
| R | next station |

Ctrl, Meta or Alt held: ignored. Auto-repeat of action keys ignored. A focused button or field keeps
its own keys (Space presses the button), except Esc (`dom.ts:17-50`). Window blur and hidden tab
reset all held input (`dom.ts:52-55`).

- Mouse: sensitivity .0022 rad/px. In free flight, a left click asks for pointer lock; moving with
  lock (or with the button held when lock is refused) looks (`input.ts:219-232`, `dom.ts:57-80`).
  Losing pointer lock unasked is reported as Esc (`'menu'`), de-duplicated within 350 ms, because
  the browser swallows the Esc that leaves lock (`dom.ts:97-104`).
- Touch in free flight (`input.ts:197-267, 397-409`): touch sensitivity .0045 rad/px; the first finger
  steers (drag right looks right) and, while held, flies forward (forward = 1); a second finger
  boosts. When the steering finger lifts, the next steers from where it is. `touch-action: none` on the
  canvas.
- Gamepad (`input.ts:353-363`, `dom.ts:153-166`): polled per frame when one is connected; first pad
  with 4+ axes; left stick move (dead zone .16, rescaled), right stick turn/tilt at 1.3 rad/s, left
  trigger down, right trigger up, A or right bumper boost.
- Bytes: input 2.6 kB gz, dom 1.5 kB gz; gamepad about 0.4 kB **[inferred]**.

### CAM-07 Free look on the tour (operator request 2026-11-17)

While `mode == tour` (`input.ts:177-190`, `rig.ts:295-318`):

- One finger, or the left mouse button, drags the view: offset added to the tour's yaw/pitch, same
  sense as free flight. The tour keeps flying. Mouse drag on the tour never asks for pointer lock.
- The offset holds `LOOK_HOLD = 5 s` after the last drag, then a critically damped spring with
  `omega = 1.6` brings it back from rest, the short way round (about 3 s). Pitch offset is clamped
  so the total stays within +-1.5.
- Pinch (first two fingers, ignored under 8 px apart), wheel (factor `e` per 667 px,
  `exp(clamp(px x .0015, -1, 1))`), or trackpad pinch (wheel with ctrlKey, factor `e` per 100 px)
  zoom the lens in `tan(fov/2)` between 25 and 85 degrees. Zoom stays for the rest of the tour; the
  wheel is only captured on the tour.
- Double tap / double click: each press at most 300 ms and 12 px, the second down within 350 ms of
  the first lifting and within 40 px; a second finger, a cancel, or a change of pointer kind breaks
  it. Reported as `'takeover'` (leave the tour only); a double click also takes pointer lock. The
  panned view is kept into free flight.
- A held finger on the tour does not fly. Keys and the gamepad take over at once.
- Bytes: roughly 1.5 to 2 kB gz across input, dom and rig **[inferred]**.

### CAM-08 Reduced motion

`prefers-reduced-motion` (read and followed live by the app, `app.ts:57, 260-261, 280-283`): tour clock
x .6 (eased), bank x 0, no speed zoom, viewpoints cut instead of gliding, join turn x .7
(`rig.ts:51, 74, 450-451, 482, 541`). The engine also receives it (strobes softened, per
architecture.md section 10; other report).

### CAM-09 Photo mode

Not in the camera. `P` toggles the `photo` class on `<body>`: the HUD fades out (opacity 0, .5 s) and
the menu, Back to tour and full-screen buttons hide (`index.html:175, 205, 214, 227`). Camera,
tour and audio carry on unchanged; opening the menu turns it off (`app.ts:134`). Keyboard only.
About 150 bytes.

---

## 4. App shell (`src/app`, `src/main.ts`, `index.html`)

### 4.0 Files and sizes

| File | raw | stripped | gz |
|---|---|---|---|
| `src/app/app.ts` | 12,237 | 10,225 | 3,632 |
| `src/app/ui.ts` | 8,816 | 7,120 | 2,109 |
| `src/app/settings.ts` | 4,168 | 3,095 | 1,136 |
| `src/app/fullscreen.ts` | 3,076 | 2,132 | 648 |
| `src/app/debugApi.ts` | 2,136 | 1,692 | 833 |
| `src/app/seed.ts` | 1,651 | 925 | 465 |
| `src/main.ts` | 525 | 475 | 316 |
| `index.html` | 18,211 (CSS 12,808, of which 11,843 minified-ish; body markup 4,420) | | 5,314 whole file (CSS 3,065, body 1,608) |
| **total app + main** | 32,609 | 25,664 | 9,139 (+ 5,314 html) |

### APP-01 Boot sequence (`src/app/app.ts:37-329`, `src/main.ts`)

1. Read `?` params, load settings (APP-12), `coarse = matchMedia('(pointer: coarse)')`, choose the seed
   (APP-10), read reduced motion (`:38-57`).
2. Create the UI (builds the menu buttons) and the full-screen offer (`:158-203`).
3. No WebGL2 (a throwaway canvas `getContext('webgl2')`): error page (APP-15), stop (`:211-215`).
4. Tier: `resolveTier` (APP-13); store `pending = tier` before building (`:218-225`).
5. `?mood=` overrides the stored mood (and is saved with the rest at first frame **[inferred from
   save order]**). Push the settings into the menu (`:227-234`).
6. Progress .03 "Surveying the city", wait a paint, build the plan; .08 "Raising the towers"; create
   the engine with progress mapped into .08 to .98 (engine labels: "Starting renderer",
   "Building <layer id>", "Compiling shaders", "Ready"; `src/engine/engine.ts:145-307`) (`:237-255`).
7. Set CRT, throw if no layer started, create the camera rig (tour mode, onAction), reduced motion,
   driver, audio object (no AudioContext yet), debug API, `?t=` freezes the clock (`:256-267`).
   Any exception: error page with the message (`:268-272`).
8. Listeners: resize, reduced-motion change, visibility (stop engine and suspend audio when hidden;
   start and resume when shown), Escape while in the menu (`:279-297`). Stats refresh every 400 ms
   while visible (`:298-310`).
9. `engine.start()`; after 4 animation frames: clear `pending`, save, progress 1 "Ready", state
   `title`, `?autostart=1` enters without a gesture (so no audio), `window.__SC_READY = true`
   (`:313-328`).
- The city renders and tours behind the title from the first frame; the canvas is dimmed by CSS
  (`brightness(.62) saturate(1.15)`) and fades in from opacity 0 over 1.4 s (`index.html:33-38`).
- `main.ts` catches anything `boot()` throws: "The city could not be started: <message>".

### APP-02 Title screen and menu (one overlay, `index.html:259-321`, `src/app/ui.ts`)

Loading and menu share the overlay: logo, then either the progress bar and status or the menu. CSS
logo: "WELCOME TO" (cyan, letter-spaced), "SYNTHWAVE CITY" (italic black heading, gradient
`#fff7c2 -> yellow -> orange -> magenta -> #7a1cff`, horizontal cut-out stripes on the lower part,
skewed -6 degrees, magenta and cyan drop shadows), "THE SUN NEVER SETS ON THE NEON". Scanlines over
the whole overlay. A purple radial gradient behind the loading and error states.

Menu rows, in order (all uppercase by CSS; pressed state by `aria-pressed`):

| Row | Contents | Effect |
|---|---|---|
| (button) | ENTER, then RESUME after the first entry | enter running state; first time starts audio (APP-05) |
| Mood | Sunset, Midnight, Miami | `engine.setMood` (eased), stored; no toast from the menu |
| Detail | Low, Medium, High | store tier, clear `pending`, remove `?q`, reload (same tier: nothing) |
| Sound | On, Off | mute, stored |
| Radio | 88.8, 93.3, 97.1, 101.5, 104.3 (accessible name and title add name and genre), caption e.g. "SUNSET FM 88.8 · OUTRUN" | tune at once if playing, else just choose; stored |
| Screen | Clean, CRT | `uCrt` = .7 or 0 (grade shader, other report), stored |
| City | number field with the current seed (`inputmode=numeric`, max 10 chars, `enterkeyhint=go`), Go, New; error note "A whole number from 1 to 4294967295" | APP-10 |
| Full screen | Off, On; or the hint "Use Share → Add to Home Screen, then open it from there"; row hidden when launched from the home screen | APP-08 |
| Keys (desktop) | 14 rows: Drag / wheel: Look / zoom on the tour; Double-click: Fly yourself; Mouse: Look; W A S D: Fly; Q / E: Down / up; Shift: Boost; Space: Tour on / off; 1 – 6: Viewpoints; T: Next mood; R: Next station; M: Mute; P: Photo mode; H: Stats; Esc: Menu | hidden on coarse pointers and under 40rem tall |
| Touch help (coarse) | "On the tour: drag to look · pinch to zoom · double tap to fly yourself" / "Flying: drag to look · hold to fly · second finger to boost · Back to tour returns to the ride" | |
| Credit | "Everything you see and hear is generated by code. Inspired by Afterglow City." (link to github.com/J-o-h-n-M/afterglow-city) | |

The menu is opened by Esc (or losing pointer lock) and by the ≡ button on touch. Opening it detaches
the camera input, exits pointer lock and turns photo mode off; **audio keeps playing** and the tour
keeps flying behind it (`app.ts:129-136`). Esc in the menu (after a first entry) resumes
(`:294-297`). ENTER gets focus when the title shows. Landscape phones: `align-content: safe center`
and tighter spacing below 30rem tall so the whole menu scrolls into reach.
Bytes: the menu markup is most of the 1.6 kB gz body; CSS 3.1 kB gz; ui.ts 2.1 kB gz.

### APP-03 HUD (`index.html:245-257`, `ui.ts:208-228`)

- Mode chip, top left: "TOUR" or "FREE FLIGHT" (hidden in free flight on touch, where Back to tour
  takes its place).
- Hint line, bottom centre, fades after 7 s, re-shown on every mode change:
  - desktop tour: "Drag to look · wheel to zoom · double-click or W A S D to fly · Esc for the menu"
  - desktop free: "W A S D to fly · Shift to boost · Space returns to the tour"
  - touch tour: "Drag to look · pinch to zoom · double tap to fly · ≡ for the menu"
  - touch free: "Hold to fly · Back to tour to ride along" (shortened to fit 360 px)
  (`app.ts:92-101`).
- Toast, upper centre, 1.8 s: mood name on T ("Sunset" / "Midnight" / "Miami"), "Sound off" /
  "Sound on" on M, "93.3 Obsidian" style on R, "Tour" / "Free flight" on every mode change, the
  viewpoint name on 1-6.
- Buttons outside the HUD (touch only, running, not photo): ≡ menu (top right), full screen (left of
  it, inline SVG corner marks, flips enter/leave), Back to tour (top left, free flight only). Tapping
  the HUD buttons gives up focus so keys keep working.
- Context-loss notice, centred: "Graphics context lost. Waiting to recover…".
- HUD hidden whenever not running and in photo mode.

### APP-04 Stats overlay (`app.ts:298-310`)

`H` toggles; refreshed every 400 ms; monospace, bottom right. Lines:
`<fps> fps   <frame> ms   cpu <cpu> ms`; `<n> draws   <M> M tris`;
`scale <render scale>   <tier>   <pipeline kind>   city <seed>`;
`radio <freq> <station id>   audio <state>`; `speed <m/s> m/s   alt <y> m`;
`layers <ids>`; up to four engine errors. Keyboard only. About 0.6 kB gz with the CSS **[inferred]**.

### APP-05 Audio wiring (`app.ts:103-127`)

Audio object created at boot with seed, stored volume, mute and station, but no context. The first
ENTER click (a gesture) calls `audio.start()` and hands `audio.beat` to the engine; later entries call
`resume()`. `?autostart=1` enters without a gesture and never starts audio.

### APP-06 Mood

Three moods (Sunset default, Midnight, Miami) from `src/contracts/moods.ts`; `T` cycles with a toast,
the menu sets it silently; stored; `?mood=` overrides at boot. The easing between moods is in the
engine (other report).

### APP-07 Detail level

Low / Medium / High from the menu reloads the page with the tier stored; `?q=` forces a tier for one
load without storing it (it is stored only if a step-down happens). Tier values in
`src/contracts/quality.ts` (pixel-ratio cap 1 / 1.5 / 2, MSAA 0/0/4, reflection 0/.5/.5, density
.35/.6/1, far fade 1300-1800 / 1900-2400 / 2500-3100, crowds off on low; adaptive render scale
.5-.85 / .6-1 / .7-1).

### APP-08 Full screen (operator request 2026-11-15, `src/app/fullscreen.ts`)

Supported if `document.fullscreenEnabled` with `requestFullscreen`, else the webkit-prefixed pair
(older iPad Safari). Requests `documentElement.requestFullscreen({ navigationUI: 'hide' })` so the
menu and HUD stay usable; state is read from `fullscreenchange` / `webkitfullscreenchange` only.
Offer: `api` (menu row Off/On, plus the HUD button on touch), `hint` (no API, e.g. iPhone: the
Add-to-Home-Screen text), `none` (standalone launch: `navigator.standalone`, `display-mode`
fullscreen or standalone). Not stored. No keyboard shortcut. Home-screen metas in `index.html:9-12`
(`mobile-web-app-capable`, `apple-mobile-web-app-capable`, status bar black-translucent, title).
Bytes: about 0.65 kB gz plus about 0.5 kB of CSS and markup **[inferred]**.

### APP-09 Back to tour on touch (operator request 2026-11-15)

`#tourButton` "BACK TO TOUR", shown on coarse pointers in free flight while running and not in photo
mode; calls `rig.setMode('tour')` (the same as Space) (`app.ts:189-191`, `index.html:206-216`).

### APP-10 City row and seed (operator request 2026-11-15, `src/app/seed.ts`)

Seed in use: a valid `?seed=` (digits only, 1..4294967295, spaces trimmed), else the stored seed,
else 1984. Go with a valid number different from the current one: store it, set `?seed=` in the
address, `location.replace` (reload). Invalid: mark the field (magenta outline), show the note, focus
it, no reload; typing clears the mark. New: roll `1 + floor(random x 999999)` (never the current, 8
tries) and load it. Same number: nothing. Bytes: about 0.5 kB gz plus markup and the handlers.

### APP-11 Radio row and R key (operator request 2026-11-15)

See APP-02 and AUD-13. `R` (camera action `'station'`) tunes to the next station on the dial with a
toast "<freq> <name>" (`app.ts:81-90, 143`).

### APP-12 Stored settings (`src/app/settings.ts`)

One `localStorage` key, `synthwave-city/v1`, JSON:
`{ tier: 'low'|'medium'|'high'|null, mood: 'sunset'|'midnight'|'miami', muted: bool, volume: 0..1,
crt: bool, seed: 1..4294967295, station: id, pending: tier|null }`. Defaults: tier null, sunset,
not muted, volume .7, CRT off, seed 1984, station sunset, pending null. Every access in try/catch;
garbage or a missing key gives defaults; each field validated separately (`:35-82`).

### APP-13 Tier on first run and step-down (`settings.ts:92-117`)

`pickTier`: unknown memory or cores count as 8. Coarse pointer: `medium` if memory >= 8 GB and cores
>= 8, else `low`. Otherwise: `low` if memory <= 4 or cores <= 4; `high` if memory >= 8 and cores >= 8;
else `medium`. Step-down: before building, `pending = tier` is saved; it is cleared after four frames.
If the next boot finds `pending == chosen tier` (the last boot on that tier never drew), it drops one
tier (not below low) and stores that as the chosen tier.

### APP-14 URL parameters (shipped page)

`?seed=<n>` (city), `?q=low|medium|high` (tier for this load), `?mood=<id>`, `?autostart=1` (skip the
title, no audio), `?t=<seconds>` (freeze the clock; the tour follows it). The dev harness's other
parameters are not in the shipped page.

### APP-15 Error, no-script and context-loss pages

- No WebGL2: "Synthwave City needs **WebGL2**, and this browser or device is not offering it. Try a
  current Chrome, Edge, Firefox or Safari, and check that hardware acceleration is switched on."
  (`app.ts:211-215`).
- Build failure: "The city could not be started on this device." plus the error message in a code
  block (`app.ts:205-209, 268-272`).
- Uncaught boot error: "The city could not be started: <message>" (`main.ts:4-12`).
- No script: "Synthwave City needs JavaScript and WebGL2." (`index.html:323`).
- Context lost: the engine prevents default, pauses drawing and calls the app, which shows the notice;
  on restore it resyncs the clock and resizes (`src/engine/engine.ts:284-297`). I found no reload
  fallback in the code, though architecture.md section 10 says "reload if it does not come back".
- Every failure also pushes to `window.__SC_ERRORS` and sets `__SC_READY`.

### APP-16 Debug API (`src/app/debugApi.ts`)

`window.__sc = { engine, measure(), info() }`: `measure()` draws a frame, reads it back at 256 x 144
and returns mean luma and the clipped and black fractions; `info()` returns renderer string, layers,
pipeline, boxes, lanes, sites, plan time, draw calls, triangles, fps, CPU ms, render scale, tier,
errors. `window.__SC_READY`, `window.__SC_ERRORS` for the smoke test. 0.8 kB gz; for tooling only.

### APP-17 Page metadata

Title "Synthwave City"; description "An endless 80s synthwave megacity you fly through in the
browser. Everything is generated by code."; theme colour `#06021c`; favicon an inline SVG (orange sun
with two dark stripes on ink); viewport with `viewport-fit=cover` (`index.html:4-13`).

### APP-18 Typography and colours of the UI

CSS custom properties: ink `#06021c`, magenta `#ff2bd6`, cyan `#19f0ff`, violet `#9b4dff`, orange
`#ff7a1a`, yellow `#ffe14d`, paper `#f3e9ff`; root font size `clamp(13px, .55vw + .75vh, 22px)`;
system font stacks only. ENTER is a skewed gradient button (yellow, orange, magenta) with a cyan
offset shadow. Reduced motion turns off all CSS transitions (`index.html:239`).

---

## 5. Operator feedback history (from the plans)

Each of these came from the operator, mostly after testing on their own devices; they are known
preferences.

| Date | What the operator said or did | Device | Change | Where |
|---|---|---|---|---|
| 2026-11-15 | "Add a full screen option for mobile. I can F11 on the pc but not my phone or tablet." | Android phone and tablet | Full-screen menu row, HUD button on touch, iPhone home-screen hint and metas | plans/T12-app-shell.md:70-92 |
| 2026-11-15 | Reported "Full-screen works", then "Full-screen works on my android phone and tablet"; has no iPhone | Android phone and tablet over the tailnet | none (confirmation) | T12:223-227 |
| 2026-11-15 | "I want to add a way on mobile to re-enter the tour mode. Currently you can enter free flight, but you have to refresh the page to go back to tour mode." | phone/tablet | Back to tour button | T12:94-109 |
| 2026-11-15 | "The back to tour works" | Android phone and tablet | confirmation | T12:242-243 |
| 2026-11-15 | "Add the new city row along with the ability to enter your own seed number" | not stated | City row: typed seed, Go, New, `?seed=`, remembered | T12:111-136 |
| 2026-11-15 | "Let's make a few radio stations to choose from. I think 5 stations should be good, each with a distinct synthwave sound and billboard." | not stated | Five stations (T10 M6), Radio row, R key, billboards (T09) | T10:111-132, T12:138-154 |
| 2026-11-17 | Asked for free look on the tour; chose: the view drifts back after a drag, a pinch zooms the lens and the zoom stays for the tour, the mouse gets drag and wheel too, a double tap only leaves the tour | not stated | CAM-07 | T11:118-149, 293-321; architecture.md section 7 |
| 2026-11-17 | After trying it over the tailnet: hold longer and return slower; said drag and pan "feel right" | over the tailnet (device not stated) | `LOOK_HOLD` 2 to 5 s; return spring omega 2.4 to 1.6 (33 % slower) | T11:193-196, 310-314 |
| 2026-12-02 | Instruction to carry over Midnight Vector's iPhone silent-switch fix (no report of the problem here) | none | `navigator.audioSession.type = 'playback'` | T10:359-371, 516-519 |
| (this brief) | Pixel 9 Pro XL heats up at Medium | Pixel 9 Pro XL | the reason for the rewrite | caller's brief, not in the plans |

Other operator decisions recorded in the plans that bear on behaviour: no keyboard shortcut for full
screen (T12:330-332); radio buttons show frequencies because names do not fit 360 px (T12:334-335);
choosing a station before ENTER does not start audio, and the menu does not pause music
(T12:336-338). Open human checks never reported on: how the music sounds (H-T10-1, H-T10-6), clicks
on real speakers, the tour's comfort (H-T11-1), mouse feel, touch control on a real phone
(H-T11-3/4 partly answered by the 2026-11-17 "feel right"), pointer lock and audio start in a real
browser, the City and Radio rows on the operator's devices (H-T12-7, H-T12-8).

---

## 6. Sizes per file (my part)

| File | Bytes | Lines | Stripped | gz (stripped, alone) |
|---|---|---|---|---|
| src/city/districts.ts | 5,857 | 135 | 4,852 | 1,727 |
| src/city/index.ts | 2,256 | 53 | 2,064 | 835 |
| src/city/lanes.ts | 1,577 | 39 | 1,166 | 511 |
| src/city/massing.ts | 11,294 | 260 | 8,453 | 2,666 |
| src/city/queries.ts | 6,121 | 148 | 4,697 | 1,469 |
| src/city/sites.ts | 6,793 | 134 | 5,367 | 1,963 |
| **city** | **33,898** | | **26,599** | **9,171** |
| src/audio/index.ts | 1,228 | 24 | 385 | 203 |
| src/audio/mix.ts | 22,389 | 541 | 14,080 | 4,088 |
| src/audio/player.ts | 14,772 | 407 | 8,822 | 2,824 |
| src/audio/song.ts | 34,623 | 824 | 24,622 | 6,686 |
| src/audio/stations.ts | 7,977 | 285 | 5,359 | 1,665 |
| src/audio/theory.ts | 2,645 | 58 | 1,448 | 512 |
| src/audio/transport.ts | 4,111 | 108 | 2,447 | 908 |
| src/audio/voices.ts | 32,511 | 730 | 26,496 | 4,696 |
| **audio** | **120,256** | | **83,659** | **21,582** |
| src/camera/dom.ts | 6,609 | 170 | 4,764 | 1,511 |
| src/camera/flight.ts | 6,622 | 175 | 4,141 | 1,457 |
| src/camera/index.ts | 849 | 14 | 576 | 307 |
| src/camera/input.ts | 14,945 | 411 | 9,232 | 2,562 |
| src/camera/rig.ts | 22,809 | 622 | 16,449 | 4,674 |
| src/camera/tile.ts | 425 | 13 | 184 | 149 |
| src/camera/tour.ts | 32,462 | 854 | 23,407 | 6,683 |
| src/camera/viewpoints.ts | 4,607 | 106 | 3,339 | 1,283 |
| **camera** | **89,328** | | **62,092** | **18,626** |
| src/app/app.ts | 12,237 | 330 | 10,225 | 3,632 |
| src/app/debugApi.ts | 2,136 | 50 | 1,692 | 833 |
| src/app/fullscreen.ts | 3,076 | 73 | 2,132 | 648 |
| src/app/seed.ts | 1,651 | 40 | 925 | 465 |
| src/app/settings.ts | 4,168 | 118 | 3,095 | 1,136 |
| src/app/ui.ts | 8,816 | 237 | 7,120 | 2,109 |
| src/main.ts | 525 | 13 | 475 | 316 |
| **app + main** | **32,609** | | **25,664** | **9,139** |
| index.html | 18,211 | 327 | (CSS 12,808 raw) | 5,314 (whole file) |

Contracts read for this report (not counted above): `src/contracts/city.ts` 5,089, `constants.ts`
2,633, `audio.ts` 400, `camera.ts` 877, `quality.ts` 1,719, `moods.ts` 2,718; `src/core/random.ts`
1,852, `math.ts` 1,357, `clock.ts` 2,119.

The per-file gzip sums overstate a single packed bundle (shared vocabulary compresses once), and
minification would cut identifiers and types; a guess of 40 to 50 % of these totals for a straight
minified port **[inferred, not measured]** still leaves my four areas at roughly 25 to 30 kB, so a
faithful 64 kB rewrite needs real simplification in each, not only minification.
