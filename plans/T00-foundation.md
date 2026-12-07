---
id: T00-foundation
title: Foundation: toolchain, contracts, engine, harness, gate
status: ready
depends_on: []
owns: [package.json, package-lock.json, tsconfig.json, tsconfig.tests.json, vitest.config.mjs,
       src/contracts.ts, src/rand.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/engine.glsl, src/glsl.d.ts,
       dev/harness/**, tools/pack/**, tools/glslmin/**, scripts/**,
       tests/contracts/**, tests/pack/**, tests/glslmin/**, tests/engine/**,
       plans/T00-foundation.md]
reads: [architecture.md, AGENTS.md, docs/original/**]
budget: 5200
updated: 2026-12-06
---

# T00: foundation

## 1. Purpose

After this task anyone can type `npm run build` and get one packed HTML file that opens from disk
and draws a test scene through the real engine; every other task has a stub to replace, a harness
to look at its work alone, a command that measures its bytes and its draw calls, a per-task check,
and frozen contracts to build against. Nothing a viewer would call the city exists yet.

## 2. Context and orientation

- The design is `architecture.md`; read §2 to §5 whole. The way of working is `AGENTS.md`.
- Two neighbouring builds are read-only sources (never write there):
  - `C:\highsierralabs\Synthwave_City_html` ("the earlier build"): a 17 kB single-file city on raw
    WebGL2. Its `tools/pack`, `tools/glslmin`, `scripts/` (with `scripts/lib/`), `src/gl.ts`,
    `src/engine.ts`, `src/common.glsl`, `src/contracts.ts`, `dev/harness.ts`, `tsconfig*.json`,
    `vitest.config.mjs` and its tests are the starting point for most of this task. Read its
    `Agents.md` and `architecture.md` §3, §4 and §10 first: they explain why each tool is shaped
    as it is. Copy and adapt; do not re-derive.
  - `C:\highsierralabs\Synthwave_City` ("the original"): the city this build must match. Its
    `src/contracts/**` (constants, palette, moods, quality, city layouts, camera pose, the GLSL
    chunk), `src/core/**` and `dev/views.ts` are the source of the values the contracts carry.
    `docs/original/picture.md` §1 and §2 describe them with line citations.
- What is new here, compared with the earlier build: the original's world (6.4 km tile, 40 x 40
  cells, the original's constants, hashes, palette, moods and tiers); the **instance store and
  visible lists** (§3.5); the **frame cap**; the governor hook; feature switches; three browser
  engines in the smoke run; budgets read from plan frontmatter.

## 3. Scope

Owned paths: the frontmatter list. Read-only: everything else, including both neighbouring builds.

Non-goals: any layer, the real plan (T02; a small fixed stub plan is enough for the harness), the
governor's logic (T14; `src/gov.ts` here is a stub that keeps scale 1), reference pictures and
measurement tools (T01), the app shell.

`src/features.ts` (every switch on; T16's afterwards), `src/gov.ts`, `src/plan/index.ts`, `src/post/index.ts`, each layer's `index.ts`,
`src/audio/index.ts`, `src/camera/index.ts`, `src/app/index.ts` and `src/main.ts` are created
here **as stubs** (final export signatures, empty bodies, a comment naming the owning task) and
then belong to their own tasks; T00 does not touch them again.

Optional, first to go: nothing in the core is optional. If the core is over its budget, report it;
the orchestrator rebalances.

## 4. Interfaces

T00 writes the contracts; this section is their specification. The exact TypeScript and GLSL are
the files; change this section and the files together.

**`src/contracts.ts`** (exports only `const` numbers, typed arrays and `declare`d build flags):

- World constants with the original's values and meanings (`docs/original/picture.md` §2.2,
  `behaviour.md` §1.1): tile, cell, cell count, avenue spacing, street and avenue corridor,
  carriageway, lane and sidewalk widths, median, sky-lane offset and altitudes, loop seconds,
  the clock's beats per minute when sound is off (105), order bands.
- The tier table (§5.2 of the design) as one typed array with exported column offsets.
- The palette and the three moods' numbers (linear), as typed arrays.
- `F` and its slot offsets (§4.2 of the design): at least the view-projection of the current
  pass, the mirror's view-projection, camera (x, height, z, pass), time (seconds, loop phase,
  beats, pulse), beat (bar phase, step, energy, station), target size with tier and density, fade
  radii with fog density and exposure, camera right, up and forward with the tangents of the half
  field of view, the view wedge for culling, sun direction, the mood's eased colours, the eight
  palette colours, and one vector for glow, wetness, CRT amount and reduced motion.
- `P` (pose) with the original's `CameraPose` convention, and `S` (settings: mood, tier,
  frame-rate cap, sound, station, screen look, seed, mode, reduced motion) with slot offsets.
- Record layouts: the plan's box (the original's 12 floats), lane, site and landmark records, the
  cell bytes; site kinds; district and style ids.
- Texture units: 0 pass input, 1 mirror, 2 cells, 3 billboard atlas, 4 instance records, 5 to 7
  free to `post`.
- `DEV` and one `FEAT_*` boolean per optional feature. The list comes from the plans' "Optional,
  first to go" sections; collect it when you reach M3 and ask the orchestrator if a plan is not
  written yet.

**`src/common.glsl`**: the block `F`; the original's hashes and value noise, bit for bit
(`docs/original/picture.md` §2.1: the look depends on them); `place(anchor, local)` with the wrap
and the far fade; projection; fog amount, fog colour and `fog()`; `pal(i)`; `cube()` and `quad()`
from `gl_VertexID`; `rec(n)`, which reads texel `n` of the current instance's record from the
instance texture; the road-grid helpers; the filtered pulse and line helpers; the camera-facing
ribbon; the minimum-pixel-size helper. A unit test keeps every constant here equal to
`contracts.ts`.

**`src/gl.ts`**: as in the earlier build (`glInit`, `prog`, `tex`, `target`, `bindTarget`,
`bindTex`, `state` with its modes, the full-screen triangle), plus float-texture upload for the
instance store and an optional multisampled scene target with its resolve.

**`src/engine.ts`**:

- `boot(canvas)` (false without WebGL2), `run()`, `frame(seconds)` for the harness.
- `addLayer(order, draw, mirror)`, where `draw(pass)` is called with 0 for the main pass and 1 for
  the mirror pass, and `mirror` says whether the layer is drawn in the mirror at all.
- `addUpdate(fn)`, `onResize(fn)`, `setPost(fn)`.
- `addSet(records, texelsPerRecord, cellOf, nearRadius)` returning a set id; `drawSet(set,
  verticesPerInstance, first, count)`; `setCount(set)` and `setNear(set)` (how many ids are in
  the list this pass, and how many of them are within `nearRadius`); `setList(set)` and
  `commitList(set, count)` for a layer that fills its own list in an update; `cellSeen(cx, cz)`.
- `setTier(q)`, `setMood(m, snap)`, `setScale(s)`, and read-only `sceneW`, `sceneH`, `time`,
  `tier`, `scale`, `frameMs` (the last frame's CPU time and interval, for the governor).
- The frame cap reads `S` and skips ticks so that frames are evenly spaced.

**Module stubs** (the signatures every task builds against): `plan`: `buildPlan(seed)`, the typed
arrays and counts, `heightAt(x, z)`, `collide(...)`. Each layer and `post`: `init()`. `gov`:
`govInit()`, `govFrame()`. `audio`: `audioStart()`, `audioMute(on)`, `audioStation(i)`,
`audioHidden(hidden)`. `camera`: `cameraInit(element)`, `cameraMode(mode)`, `cameraView(n)`.
Settle argument and return types against how the original uses each (`docs/original/behaviour.md`
§2 to §4) and write them into the stubs.

### 4.1 Needs collected from the other plans

The planners of T02 to T13 each listed what they need from the contracts and tools. They are
gathered here so that M3 to M5 settle them once; each plan's section 4 has the detail. Where a
need is refused or met differently, say so in this plan's Decision log and tell the orchestrator,
who corrects the asking plan before it is set `ready`.

*Files and shapes*

- `src/rand.ts` (T00, frozen): the original's `core/random.ts` and integer hashes bit for bit
  (`createRng`, stream splitting, `hashInts`, `hashUnit`, `hashText`, and get/set of a stream's
  state), importable by every module. T02 checks it against the original's digests first thing.
- `src/features.ts`: every `FEAT_*` switch, all `true`; owned by T16 after you write it. The
  names so far: post `GRAIN`, `CA`, `CRT`; sky `SKY_BAND`, `SKY_LIGHTS`, `SKY_CLOUDS`,
  `SKY_RANGE3`; ground `GND_STOP`, `GND_FLOOR`, `GND_SLABS`, `GND_ZEBRA`, `GND_POOLS`,
  `GND_POSTS`; buildings `BLD_PLANT`, `BLD_HELIPADS`, `BLD_SHOP_ROOMS`, `BLD_SHAPES`,
  `BLD_ROOMS`, `BLD_BARS`, `BLD_REVEAL`, `BLD_GLASS`, `BLD_RING_SIGNS`, `BLD_LED_EXTRA`; street
  `WHEEL_RING`, `BUS_WINDOWS`, `CAR_TRIM`, `COAT`, `UNDERGLOW`, `BLOCK_PEOPLE`, `BIKES`; air
  `BEACON`, `SWAY`, `HULL_DETAIL`, `AIRSHIP_SCREEN`, `PATROL_LIGHT`, `PLUMES`, `HERO_DETAIL`;
  beams and holograms as T09 and T10 name them in their Scope; audio `AMBIENCE`, `SWING`,
  `VARIANTS`, `STATIONS5`; camera `GAMEPAD`, `PHOTO`, `LOOK`, `VIEW5`, `VIEWS`; app `STATS`,
  `KEYS`, `LOGO`, `SEED`; governor `PROBE`. Read each plan's Scope for the exact spelling.
- `S` is a `Float64Array` (a seed can be 4,294,967,295).
- `contracts.ts` may export packed strings for tables several modules share: the station table
  (frequency, name, genre, dial order; a station count that is 3 when `FEAT_STATIONS5` is off),
  read by T10, T11 and T13. Also the action codes the camera reports to the app.
- Record layouts as T02 specifies them (box 12 floats in the original's order; site stride 12 in
  creation order with the original's kind ids; lane stride 8; landmark stride 8; cell 4 bytes;
  both sky-lane altitude lists).

*The uniform block*

- The beat as the original defines it: pulse `(1 - fract(beat))^3`, bar phase `fract(beat / 4)`,
  `floor(beat) mod 16`, energy. Any raw beat count is wrapped (modulo 64). One packing function
  exported by the engine, used by the engine's own clock and by the audio. The engine copies the
  station from `S`.
- Per pass (so the mirror pass gets the mirror camera's): view-projection, camera height
  (negative in the mirror), right, up, forward, both half-field-of-view tangents.
- Also: ambient, star amount, all four fog numbers, glow, exposure, CRT amount, reduced motion,
  sky top, mid and horizon, sun colours and direction, the fog's two colours, target size, a
  projection scale for minimum pixel sizes, tier density.

*The engine*

- `addUpdate(fn)` with `fn(dt, time)`, `dt` 0 when the time is set by hand; updates run after
  the clock has written the default beat.
- `addSet` takes a horizontal reach and a top height per set, so the cell test does not cull a
  beam that leans 2.5 km or a panel floating above its cell's roofs; the near radius of a set
  can be changed every frame; the near count includes every id whose cell's nearest point is
  inside it. In the mirror pass a layer may draw its whole list or a prefix, as it chooses.
- Lists whose entries the layer encodes itself (street and air: one entry per K slots), with
  `recAt(id, n)` in GLSL; `drawSet` with any vertex count per instance, with an instance divisor
  of K, and with a static index array. Say in the Decision log if the divisor or the indexed
  form is refused; T07 and T08 have fallbacks.
- CPU helpers shared by the mover layers: `laneSpan(axis, across, radius, pad)` and
  `discSeen(x, z, r)`; say how a steep downward view is bounded.
- A way to replace a set's records, and an `onTier(fn)` hook; `onResize` callbacks also fire on
  a tier change.
- A writable table of target formats (tier by scene, mirror, bloom), half float by default, read
  whenever targets are allocated; mipmaps on the mirror target, generated after the mirror pass,
  with trilinear filtering.
- The canvas's drawing buffer is the scene size (the browser's compositor does the upscale),
  unless you find a reason against it; T03 counts its pixels on that assumption.
- A 24-bit depth buffer with near 1 m and far 14 km, or other constants stated in the contracts.
- A context-lost hook for the app; a touch-first flag readable in `init`; a DEV `devBlit(tex)`;
  a DEV flag that draws every set whole; DEV counters of draws, vertices and triangles per layer
  in `window.__S`.

*The helper and the GLSL chunk*

- `prog` compiles one source with extra defines (`FAR`, `MIRROR`).
- `state()` modes: opaque, two-sided opaque, additive depth-tested without depth write (with and
  without culling), sky (less-or-equal, no depth write), full-screen replace, full-screen
  additive.
- A texture straight from a canvas (mipmaps, repeat in u); a static per-vertex buffer for a mesh.
- In `common.glsl`: the far-fade factor on its own, `lap(laps, phase)` with the original's split
  of the loop phase, the hashes callable by name, the sprite, the ribbon with its end-on gain, a
  vertex helper for the full-screen triangle.

*The tools*

- `npm run build`, `size` and `shot` accept `--off FEAT_X` (repeatable).
- `shot.mjs`: `--param key=value` passed to the harness, an empty layer set, `--cpu N`,
  per-layer draw, vertex and triangle counts, blended fragments per pass if cheap to count.
- `npm run input` picks up scenario files from `tests/camera/` and `tests/app/`, can send
  multi-touch through CDP, and the harness can mount the camera.
- `smoke` prints the time to first frame and uses named ready and error flags.
- `verify` also compares culled against whole for lists the layers fill themselves.
- The esbuild and terser option sets are exported from `scripts/lib/` so a test can minify a
  module the way the build does.
- Vitest runs tests under `tests/**`; `DEV` is true there.
- Whether a no-script text can ride in the container: decide and say.

## 5. Plan of work

**M1. The toolchain, ported.** Copy `tools/pack`, `tools/glslmin`, their tests, `scripts/lib/`,
the TypeScript and Vitest configs from the earlier build and make them pass here. The container
default becomes `utf16l` (design §2.3). Add the `scripts` block to `package.json`. Proof:
`npm test` passes; a "hello" payload packed with `tools/pack` opens from `file://` in Chromium,
Firefox and WebKit (find all three in the Playwright cache; never install).

**M2. The instance store and visible lists, proven before anything leans on them.** In the
harness, with a synthetic plan of about 17,000 boxes spread over the 40 x 40 cells (heights from
a hash), build design §3.5: records in a float texture read with `texelFetch`; ids bucketed by
cell; the spiral walk with the view wedge, nearest cell first; the near count; one
`bufferSubData` and one instanced draw per set; the mirror prefix. Then measure and write the
numbers into this plan:

- CPU time of the walk and upload per frame, at 1x and with the CPU slowed 6x (CDP), for a street
  view, a skyline view and straight down;
- instances and vertices submitted, list against whole set, for the same views;
- that the culled picture equals the whole-set picture pixel for pixel in at least 12 views,
  including the tile edge and looking straight up and down (this becomes part of `verify`);
- that it draws correctly on the software rasteriser and in the Firefox and WebKit builds;
- the id type (16-bit if every set stays under 65,536 records, which the vehicle layers may not).

If the walk costs more than about 0.3 ms at 6x, or cannot be made exact, stop and report with the
numbers: the fallback (whole sets, sorted once per camera cell) is a design-level change of D-05
that the orchestrator decides.

**M3. The contracts.** `src/contracts.ts`, `src/rand.ts`, `src/features.ts` and `src/common.glsl` as §4 and §4.1 specify, with the parity
test (shown failing once). Port the original's hashes with a test that compares them against
values computed from the original's GLSL semantics for a handful of inputs.

**M4. The helper and the engine.** `gl.ts`, `engine.ts`, `engine.glsl` (the DEV-only blit):
boot, clock, frame cap, mood easing into `F`, matrices, the mirror camera, targets per tier
(float, depth, MSAA at High with resolve), passes in order, registries, live tier change, resize,
context loss, the governor hook. Proof: the harness shows the M2 boxes fogged under a flat sky in
all three tiers; `frame(t)` is repeatable; a tick counter shows 60 and 30 frames a second under
the cap while the page ticks at 144.

**M5. The harness and the scripts.** `dev/harness/` with the original's URL parameters and named
views (`dev/views.ts` of the original). `scripts/`: `build` (feature defines, DEV removal, terser
candidates, pack, the cap, `dist/size.json`), `size` (marginal bytes per module against the
`budget` in each plan's frontmatter), `shot` (from `file://`; prints renderer, console errors,
shader logs, image statistics, draw calls and triangles; `--mode software|nowebgl`; sequences),
`dev`, `verify` (packed against unminified, culled against whole; `--sabotage`), `smoke` (Chromium
on the GPU, Firefox, WebKit; request log; `--phone`; `--size`; `--q`), `input` (a skeleton that
T12 and T13 extend through change requests), `check`, `check-task`, `gate`. Proof: each command
runs and prints what `AGENTS.md` says; `verify --sabotage` fails.

**M6. Stubs and freeze.** A stub for every module with its final signatures; the whole app
bundles and packs; `npm run size` prints a row per module; `npm run gate` is green. Report the
core's measured bytes. From here the contracts are frozen.

## 6. Validation and acceptance

- `npm run gate` exits 0 and prints the packed size.
- `npm run smoke` passes in Chromium (renderer string names the NVIDIA GPU), Firefox and WebKit.
- `npm run verify` passes, and fails with `--sabotage`.
- `npm run size` lists every module of design §5.1 with its budget.
- `node scripts/shot.mjs --layers probe --view high --out shots/T00/high.png` draws the probe
  boxes; the picture was opened and described in this plan.
- The M2 numbers are in this plan.
- `npm run check:task -- T00` exits 0.

Human checks: none.

## 7. Idempotence and recovery

Every script is safe to re-run. `dist/`, `.tmp/` and `shots/` are disposable. Nothing outside
this folder is written.

## 8. Progress

- [x] 2026-12-06 Design phase: `package.json`, the lockfile and `scripts/plans-check.mjs`
  committed by the orchestrator (`T00: Pin the stack and add the plan tooling`).
- [x] 2026-12-06 Design 1 approved by the operator (tag `synthwave-city-64k-design-1`); plan set `ready` by the orchestrator.
- [ ] M1 the toolchain, ported
- [ ] M2 the instance store and visible lists, measured
- [ ] M3 the contracts
- [ ] M4 the helper and the engine
- [ ] M5 the harness and the scripts
- [ ] M6 stubs and freeze

## 9. Surprises and discoveries

- 2026-12-06 (orchestrator, design phase): a heredoc in the Bash tool stripped every backslash
  from a regular expression. Write scripts with the file tools.
- 2026-12-06 (orchestrator): the Playwright cache already holds Chromium 1248 (version 156),
  Firefox 1555 and WebKit 2370, which is what Playwright 1.64.1 expects; the earlier build's
  note that only Chromium 1234 exists is out of date.

## 10. Decision log

- 2026-12-06: the stack pins are the earlier build's, unchanged, because they are proven together
  on this machine (design §2.2).

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished.
