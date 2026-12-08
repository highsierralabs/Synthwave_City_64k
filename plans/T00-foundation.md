---
id: T00-foundation
title: Foundation: toolchain, contracts, engine, harness, gate
status: done
depends_on: []
owns: [package.json, package-lock.json, tsconfig.json, tsconfig.tests.json, vitest.config.mjs,
       src/contracts.ts, src/rand.ts, src/common.glsl, src/gl.ts, src/engine.ts, src/engine.glsl, src/glsl.d.ts,
       dev/harness/**, tools/pack/**, tools/glslmin/**, scripts/**,
       tests/contracts/**, tests/pack/**, tests/glslmin/**, tests/engine/**,
       plans/T00-foundation.md]
reads: [architecture.md, AGENTS.md, docs/original/**]
budget: 5200
updated: 2026-12-08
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

**Evidence, 2026-12-06** (all run by the T00 executor on this machine):

- `npm run gate`: "ok check (CHECK OK) / ok build (dist/synthwave-city-64k.html 4,372 bytes,
  room under 65,536: 61,164) / ok hashes (HASHES OK) / ok verify (VERIFY OK) / ok plans-check
  --unowned (OK) / GATE OK".
- `npm run smoke`: Chromium 156.0.8078.4 on "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 SUPER ...
  D3D11)", first frame 324 ms, 434 frames in 434 ticks, p95 7.0 ms; Firefox 157.0 first frame
  249 ms, 434 frames; WebKit 27.2 first frame 213 ms, 187 frames, p95 17.0 ms; no error, no
  request; "SMOKE OK". The picture is black and not required yet (every layer and post are stubs).
  `--phone`: 672 x 1497, 60.3 frames/s at 144 ticks/s; cap 30 30.3; uncapped 144.0; "SMOKE OK".
  `--size 2560x1440 --q 2`: harness p95 7.0 ms (machine not idle; not R7's evidence).
- `npm run verify`: 16 views, 32 comparisons "same", "VERIFY OK"; `--sabotage`: 30 DIFF lines,
  "VERIFY FAILED".
- `npm run size`: a row per module of design §5.1 with its plan's budget (core 3,840 of 5,200;
  container 604; plan 40; audio -8 (noise); every other stub 0).
- `node scripts/shot.mjs --layers probe --view high --out shots/T00/high.png`: drew the probe
  boxes (4 draws main, 2 mirror; 3,752 of 16,789 records listed). Looked at: the towers fill the
  lower half, window grids on the nearest, flat colours behind, fogging into a pink band at the
  horizon under a violet sky with a yellow sun, whose reflection shows in the mirror floor.
- `npm run check:task -- T00`: "PASS T00-foundation".
- The M2 numbers: section 9.

## 7. Idempotence and recovery

Every script is safe to re-run. `dist/`, `.tmp/` and `shots/` are disposable. Nothing outside
this folder is written.

## 8. Progress

- [x] 2026-12-06 Design phase: `package.json`, the lockfile and `scripts/plans-check.mjs`
  committed by the orchestrator (`T00: Pin the stack and add the plan tooling`).
- [x] 2026-12-06 Design 1 approved by the operator (tag `synthwave-city-64k-design-1`); plan set `ready` by the orchestrator.
- [x] 2026-12-06 M1 the toolchain, ported. `tools/pack`, `tools/glslmin`, `tests/pack`,
  `tests/glslmin`, `scripts/lib/`, `tsconfig*.json`, `vitest.config.mjs` copied from the earlier
  build; pack defaults to `utf16l`; one browser finder (`scripts/lib/browser.mjs`, three engines,
  profiles in `.tmp/profiles/`). Evidence: `npx vitest run` 7 files, 73 tests passed (the new
  default was seen failing first: `expected 'utf16l' to be 'utf16'`);
  `node tools/pack/browser-test.mjs --level fast`: utf16l, utf16, ascii and the all-units page PASS
  from `file://` and four HTTP deliveries in Chromium 156.0.8078.4, Firefox 157.0 and WebKit 27.2
  ("all passed"; utf16l from file:// 339 / 114 / 18 ms first open); `node
  tools/glslmin/browser-test.mjs`: "PASS: 10 programs, every variant compiled, linked and matched"
  after the fixtures were ported to the new `common.glsl` (they failed first: 17 checks).
- [x] 2026-12-06 M2 the instance store and visible lists, measured (evidence in section 9, "M2
  numbers"). Built into `src/engine.ts` directly (addSet, the walk, drawSet), not a throwaway;
  the probe is `dev/harness/probe/`.
- [x] 2026-12-06 M3 the contracts: `src/contracts.ts`, `src/rand.ts`, `src/features.ts` (74
  switches, all on), `src/common.glsl`, `src/glsl.d.ts`. Evidence: `npx vitest run tests/contracts`
  14 passed; seen failing with three mutations at once (an avenue width in common.glsl, the U_LOOK
  slot, one hash32 multiplier): 5 failed. Golden values from the original at 9e8f90c by
  `node tests/contracts/golden.mjs` (git show, read-only) into `tests/contracts/golden.json`.
  `node tests/contracts/hashes-gpu.mjs`: common.glsl's hash11/21/31/22/33 on the RTX and on
  SwiftShader equal the original's GLSL semantics for six inputs ("HASHES OK"); with one hash
  multiplier changed: "HASHES FAILED (5 rows)".
- [x] 2026-12-06 M4 the helper and the engine: `src/gl.ts`, `src/engine.ts`, `src/engine.glsl`.
  Evidence: `shots/T00/m4-canyon-q0.png`, `-q1`, `-q2` (probe, canyon view, 960 x 540) opened:
  Low is drawn at 816 x 459 (scale 0.85, the original's Low start) with a flat floor and no
  mirror (4 draws); Medium and High add the mirror pass (6 draws: towers and the sun reflected in
  the floor below the street), High with 4x MSAA has visibly smoother edges; window grids near,
  fog paling the far towers into a violet-pink horizon under the flat sky gradient and the sun.
  `frame(t)` repeatable: the same page shot six times and six fresh loads of one query gave 0
  differing pixels (`.tmp/T00/repeat.mjs`), and verify's 16 views are identical across builds.
  Frame cap (`npm run smoke -- --phone`, Chromium, page ticking at 144/s): product as a phone
  672 x 1497 (Medium), 60.3 frames/s; harness cap 30: 30.3; cap 60: 60.2; uncapped: 144.0.
  Context loss (`.tmp/T00/lost.mjs`, `WEBGL_lose_context`): frames 75 before, 75 after 0.3 s and
  1 s, no console error.
- [x] 2026-12-06 M5 the harness and the scripts: `dev/harness/` (index, views, blit, probe),
  `scripts/` build, size, shot, dev, verify, smoke, input, check, check-task, gate, `lib/`
  (browser, bundle, features, imports, png), `tests/engine/features.test.mjs`. Evidence in section
  6 below and in the report; `verify --sabotage` fails (30 DIFF lines).
- [x] 2026-12-06 M6 stubs and freeze: stubs for plan, post, sky, ground, buildings, street, air,
  beams, holo, audio, camera, app, gov and main; `src/features.ts`. The whole app bundles and
  packs (4,372 bytes); `npm run size` prints a row per module; `npm run gate` green. The core's
  marginal bytes: 3,840 of 5,200. **From here the contracts are frozen.**
- [x] 2026-12-06 Maintenance pass after wave 2 (one executor, the only agent in the tree). Bytes are
  the packed file from `npm run build`, measured back to back; "quick" is the zlib-9 size of the
  winning terser set, which does not depend on zopfli's luck.
  - **gl.ts** `texParams` and `mipmaps` bind on unit 7 (the helper's scratch unit, which no shader
    samples) instead of the active unit, so creating, resizing or mipmapping a texture never
    replaces a layer's binding. Proof: `tests/engine/units-gpu.mjs` (new, in `npm run gate`) binds
    a texture to each of units 0..6, calls `tex`, `canvasTex`, `floatTex` (new and in place),
    `target` (new and resized, MSAA) and `mipmaps`, and reads the bindings back: before the fix
    "UNITS FAILED (42 bindings changed)", every helper on every active unit, `mipmaps` too; after
    "UNITS OK". The engine's own `mipmaps(mirror)` after the mirror pass had the same defect.
    Bytes 65,494 -> 65,484 (quick 68,424 -> 68,416). Pictures identical (below).
  - **engine.ts** `laneSpan` reads each plane's norm from `planes[24 + plane]`, computed once in
    `camera()` (`planes` grows from 24 to 28 values). The same doubles as before (`Math.hypot` of the
    same three stored values). Bytes 65,484 -> 65,468 (quick 68,416 -> 68,424: +8 in zlib, -16 in
    the file). Pictures identical.
  - **engine.ts, DEV only:** post's draws are counted under `post` in `window.__S` (`devCount(-2)`
    after `post()`); `sets()` also says whether the engine fills a set's list from cells and the
    instances per entry; `setLayers()` names the layer of each set. The file did not change
    (65,468, minified 152,807 before and after).
  - **shot.mjs** prints the post row and set lines that say what they count: "N of R records listed
    from cells" for an engine-filled list, "N entries filled by the layer x D instances = I
    instances, M near; the set holds R records" for a layer-filled one, with the layer's name.
  - **harness**: a viewport meta (`width=device-width,initial-scale=1`): under measure's phone view
    P (448 x 998, ratio 3, touch) the page is now 448 x 998 and the Medium scene 672 x 1497; the
    previous harness gave 980 x 2184 and 1470 x 3276 (`.tmp/MAINT/item8.mjs`, both versions).
    `reduced=1` sets `S[S_MOTION]` (uLook.z 0.25; 1 without it, read back in the page). The probe
    raises `cellTop` instead of overwriting it (section 9).
  - **verify.mjs**: a page error before the first frame fails at once with its message (it was a
    silent 60 s timeout); the identical-pair rule with up to five pictures each and the SwiftShader
    witness (Decision log). **gate.mjs**: the `units` step, and `--keep-going`.
  - Pictures, all layers (`sky,ground,buildings,street,air,beams,holo,post`), t 12, 1600 x 900,
    `street`, `plaza`, `roof`, `high`, `away`, `mega` (Miami) at High, `street` at Medium (Midnight),
    `canyon` at Low (`.tmp/MAINT/shots.mjs`, compared by `.tmp/MAINT/cmp.mjs`): after the gl.ts,
    engine and harness changes every view has an identical pair with the shots taken before them
    (`shots/MAINT/i12` and later sets; one-pixel differences between single shots of `away`,
    `street` and `mega` vanished on reshooting, which is the GPU variation of section 9).
- [x] 2026-12-06 Start-up pass (one executor; T13 rewriting `src/main.ts` and `src/app/**` at the
  same time, so the packed files measured here are built from a scratch tree, `.tmp/START/treestub`:
  today's sources with the committed stub `main.ts` and `app/index.ts`). Where the time went and
  why: section 9. What changed:
  - **gl.ts** `prog` no longer waits for the link; new `ready(fn)` (Decision log). **engine.ts**
    `run()` starts the loop inside `ready`; `devBlit` calls `ready` for its own program.
    **dev/harness** draws and sets `__READY` inside `ready`.
  - **engine.ts** the visible lists are uploaded as floats (Decision log), which removes the
    vertex-shader compile per program at the first draw.
  - **scripts/smoke.mjs** also prints "through the GPU", and waits (up to 60 s) for the first
    frame before it counts frames: with an app that boots asynchronously the page is live during
    the compile, and the 3.5 s window had ended before the first frame in Firefox and WebKit
    (T13's live app failed smoke there with the committed T00 files as well as with these).
    **tests/engine/ready-gpu.mjs** (new, in `npm run gate`): READY OK; with the sampler loop
    removed from a scratch copy of gl.ts, READY FAILED (8).
  - Effect, `npm run smoke` on the packed file (stub main), medians of 3, before -> after: first
    frame (canvas resized) Chromium 7,198 -> 1,557 ms, Firefox 9,177 -> 7,410, WebKit 9,853 ->
    8,128; through the GPU Chromium 8,981 -> 1,641, Firefox 9,441 -> 7,520, WebKit 9,824 -> 7,843.
    With the CPU slowed 4x (Chromium, `.tmp/START/trace.mjs`, through the GPU): 9,616 -> 1,902 ms.
    A second visit on the same profile (warm caches): 0.52 -> 0.42 s. The original: 1.87 s, and
    2.80 s at 4x. T13's main of 22:25 with these files: 1.81 s (Chromium, through the GPU, one
    run; 9.08 s with the committed T00 files).
    Design 5.6's 1 s is not reached; 3 s at 4x is.
  - Bytes, back to back on the stub tree at level max: 65,460 before; 65,502 with `ready` alone
    (+42); 65,524 with the float lists too (+22, +64 in all). The live tree (T13's app) is over
    the cap by T13's work: `npm run gate -- --keep-going` built 70,882 bytes.
  - Pictures: `street`, `high`, `plaza` at t 12, every layer, High, 1600 x 900, before and after
    (`shots/START/treehead-*` and `treestub-*`): identical (street after a reshoot: the first pair
    differed in 1 pixel by 1 level, the second pair in none).
  - A broken shader (`.tmp/START/errtest.mjs`, a syntax error injected into the ground disc's
    fragment shader): packed, `window.__E` 1 entry "Fragment shader is not compiled.", one console
    error, the rest of the city drawn (`.tmp/START/err-packed.png` looked at); harness (DEV), the
    same plus "ERROR: 0:428: 'this' : Illegal use of reserved word" and "fragment line 428: this
    is not glsl;", 1,352 frames drawn.
- [x] 2026-12-07 Review round 1, T00's findings (`.tmp/review/r1-findings.md`; one executor, T13
  rewriting `src/main.ts` and `src/app/**` at the same time, so bytes are measured on a scratch
  tree, `.tmp/R1B/tree`: today's sources with HEAD's stub `main.ts` and `app/index.ts`, built by
  `.tmp/R1B/bytes.mjs` at level max, back to back; "quick" is zlib 9). HEAD 65,540 bytes (quick
  68,536); all six fixes and the ground literal 65,710 (quick 68,626): +170 (+90). Per step in the
  order landed (`.tmp/R1B/seq.sh`): 7 +0 (+0, the file byte-identical), 13 +32 (+26), 1 +58
  (+32), 5 +46 (+16), 15 -22 (+8), 2 +30 (+8), ground literal +34 (+6); then 1 without `| 0`
  -8 (-6). Level max moves 20 to 50 bytes either way between neighbours (15 came out at -22), so
  the quick column is the steadier marginal.
  - **7 (pack) confirmed, fixed on the packing side.** `tests/pack/blocks.test.mjs` (new): a valid
    512-byte stored stream with bytes 496..503 zero comes back from the shipped loop as 504 bytes
    that do not inflate (16 lost for two zero words); `utf16lFile` failed first on it with the old
    path (`padStream` then `buildContainer`: "unexpected end of file"), passes now. The build had a
    round trip before (`pack` inflated `extractStream`'s output and compared it with the input,
    so such a file would have failed the build, not shipped), but it decoded with a Node rewrite
    of the loop and gave up instead of padding differently. Now `decodeUnitsBlocks` runs the
    shipped text of `UTF16L_TAIL` itself (`node:vm`), `padCandidates` lists every valid padding
    shortest first, `utf16lFile` takes the first one the shipped loop reads back exactly (throws if
    none), and `pack`'s final check is unchanged. The shipped file is byte-identical.
  - **13 (gl.ts ready) confirmed, fixed.** `tests/engine/ready-gpu.mjs` extended: with a program
    that paints the canvas red bound, `useProgram(broken)` left the red one current and a
    full-screen draw painted the canvas red (READY FAILED (4) with HEAD's gl.ts, with and without
    KHR_parallel_shader_compile); now useProgram of a failed program binds none, the draw is
    refused and the canvas keeps its colour (READY OK: Chromium GPU and SwiftShader; Firefox and
    WebKit through a scratch copy launched with `launchEngine`). Relinking the program from a pair
    that draws nothing was the brief's suggestion: it works (a fragment shader must write an
    output or ANGLE refuses every draw, "Active draw buffers with missing fragment shader
    outputs") but cost +130 (+80); the wrapper of `gl.useProgram` costs +32 (+26). A broken
    shader injected into the packed file (`.tmp/R1B/errtest.mjs`): one `window.__E` entry, one
    console error, no page error, the city drawn.
  - **1 (gl.ts target) confirmed in principle, guarded.** `getInternalformatParameter(RENDERBUFFER,
    RGBA16F, SAMPLES)` here: [8, 4, 2, 1] in Chromium 156 (GPU), Firefox 157, WebKit 27.2; [4] on
    SwiftShader; also [8, 4, 2, 1] for R11F_G11F_B10F, RGBA8, DEPTH_COMPONENT24
    (`.tmp/R1B/samples.mjs`). `target` now takes the smaller of the count asked for and the
    largest offered (an empty list gives none). `tests/engine/target-gpu.mjs` (new, in the gate)
    stubs the query to [] and [2, 1] and makes `renderbufferStorageMultisample` refuse a count not
    offered: with HEAD's gl.ts the framebuffer was incomplete (36054) and the resolved pixel
    0,0,0,0; now complete, with no multisampling, and with 2 (SwiftShader gives 4 for 2). The
    other spelling, `checkFramebufferStatus` after the attachments with a fall back to no samples,
    measured the same quick size; not taken (it errors once per resize on such a driver).
  - **5 (gl.ts target) confirmed, fixed.** Down from High the else branch now deletes the
    multisample framebuffer and both renderbuffers and clears the handles; up again creates new
    ones. The same test: before, after `target(1920, 1080, 1, t, RGBA16F, 0)` the old framebuffer
    and both renderbuffers still existed (1920 x 1080 x 4 samples each); now `isFramebuffer` and
    `isRenderbuffer` are false on them, and the step back up gives new 1920-wide 4-sample ones and
    a complete framebuffer. TARGET OK in Chromium GPU, SwiftShader, Firefox, WebKit.
  - **15 (engine setTier) confirmed, fixed.** The scale is clamped into the new tier's range at
    both ends. `tests/engine/view-gpu.mjs` (new, in the gate): `setTier(0); setScale(0.5);
    setTier(2)` left 0.5 with HEAD's engine.ts, now 0.7 (High's minimum, as float32); 0.3 then
    Medium gives 0.6.
  - **2 (engine update order) confirmed, fixed.** Measured first (`.tmp/R1B/turn.mjs`: harness,
    every layer, seed 1984, t 12, frame at yaw A twice, then B once (stale) and B again; entries of
    the right list absent from the stale one): the camera's turn rates are 1.3 rad/s by key or pad
    (0.022 rad a frame at 60 Hz, 0.043 at 30) and at most 1.85 rad/s for the free look's return
    spring (pi x 1.6 / e; 0.031 and 0.062); a drag has no cap (0.0045 rad per touch pixel, 0.0022
    per mouse pixel). Phone (448 x 998, Medium), street view: 12 of 402 entries missing at 0.022
    rad, 20 of 407 at 0.062, 66 of 444 at 0.2 (a 44-pixel swipe in a frame), 322 of 443 at pi;
    desktop 1600 x 900 High, street: 12 of 1,297, 26, 100, 1,142. Beams fill at their first draw
    and missed none. Pictures of the stale frame against the right one: at 0.022 and 0.062 rad
    identical (no pixel differs by more than 24 levels in six cases); at 0.2 rad over the city
    (`high`) 92 pixels (phone) and 2,134 (desktop) differ by up to 212 levels (air traffic at the
    edges, `shots/R1B/stale-desk-high-swipe-*.png`; not visible to me side by side at that size).
    So a realistic turn costs nothing visible, a fast drag does, for one frame. Fix: the scene
    size is set before the updates, then the camera's update (registered `addUpdate(fn, 1)`, the
    one change in `src/camera/index.ts`), then the view (P wrapped, basis, planes), then the other
    updates, the governor, the settings and the mood. A scale or tier the governor sets now takes
    effect on the next frame (it is a stub today). After: 0 missing in all 24 cases. The test
    (view-gpu) has an update registered before the camera's see the cells ahead after a half turn:
    with HEAD's engine.ts it saw the old ones (VIEW FAILED (5) with finding 15's three), now OK;
    also with P set between frames as the harness does. Pictures before and after with every
    layer (`.tmp/R1B/pics.mjs`, HEAD's gl.ts, engine.ts and camera/index.ts against today's):
    street, high, plaza at High, canyon and roof at Medium, mega at Miami: 0 pixels differ in five,
    1 pixel by 1 level in mega. `npm run verify`: VERIFY OK. The pads: the street's 12 m and the
    air's 130 m each include a frame of camera motion that no longer exists; in a scratch copy
    with 6 m (the largest car half-length is 5.75 m) and 120 m the lists shrink by 1 to 3% (phone
    street 402 to 390, desktop street 1,297 to 1,288); those lines are T07's and T08's, not
    changed here (no picture was compared with the smaller pads).
  - Checks: `npm run check` CHECK OK (33 files, 330 tests). `npm run gate -- --keep-going`:
    every step ok except build (T13's live tree, 70,778 bytes, 5,242 over; known); the new steps
    `target` and `view` ok. `node scripts/smoke.mjs --file .tmp/R1B/final-all.html --no-build`:
    SMOKE OK in three engines; `--phone`: Medium at 672 x 1497, 60.0 frames/s capped, the
    harness's 30 and 60 caps held.

- [x] 2026-12-07 Review round 2, T00's findings 4, 10, 14, 16 and T12's 11, 18 (`.tmp/review/r2-findings.md`;
  one executor, T13 rewriting `src/app/**` and `src/main.ts` meanwhile, so bytes are measured on a
  scratch tree, `.tmp/R2B/tree`: the committed tree with this round's files copied in one at a
  time, built by `.tmp/R2B/bytes.mjs` at level max, back to back; "quick" is zlib 9). Committed
  tree 65,356 (quick 68,384); the tree reproduces `npm run build` byte for byte (same SHA-256).
  - **4 (engine `frames`) confirmed, fixed.** `frames++` ran first in `render()`, so a frame that
    threw counted. `tests/engine/view-gpu.mjs` extended: a post that throws (test double) through
    `frame()` and through the loop (four failing frames, then good ones): before, frames 3 -> 4 for
    the failed `frame()` and +10 for 10 loop frames of which 4 failed (VIEW FAILED (3)); now the
    increment is the last statement of `render()` (after post), and frames rises only for completed
    frames (VIEW OK, GPU and SwiftShader). Readers of `frames` in `src/`: the app's four-frame check
    (now four completed frames, as meant), the beams' list key (`listedFrame != frames`, initial -1:
    still changes once between two frames; only a frame that threw after the beams drew leaves the
    next frame on the same list), the harness's `info().frames` and the audio live test (both
    differences). Bytes 65,324 (quick 68,392): -32 (+8).
  - **10 (pack) confirmed, fixed.** `pack('void ' + JSON.stringify('a'.repeat(500000)))` threw
    "utf16lFile: no padding gives blocks the shipped unpacker reads back exactly" at every level
    (fast, normal, max): the stream is mostly zero bytes, every padding of every stream (zlib and
    zopfli) has an interior block whose top word is zero, so no other deflate parameter set would
    help. `pack` now tries every stream and skips one that throws or does not round-trip; with
    `utf16l` it falls back to the `utf16` form (one number, no blocks) only when no stream fits
    `utf16l`, and fails only when nothing is left, listing each form, compressor and error.
    `tests/pack/fallback.test.mjs` (new): 2 of 4 failed first with that error; now 4 of 4 (the
    case packs to a `utf16` file under 2,000 bytes that unpacks exactly, at fast and normal; an
    ordinary program stays `utf16l`). The real program: the original and the changed packer on the
    committed build's `dist/app.js` at level max both give 65,356 bytes, SHA-256
    `1b08c428...4103511`, and `npm run build` before and after the change printed 65,356 with the
    same SHA-256 (`.tmp/R2B/identity.mjs`). Not tested: the "nothing left" message (no natural
    input found that fails both forms).
  - **14 (gl.ts `target`) confirmed, fixed.** `tests/engine/target-gpu.mjs` part 3 (Medium, then
    High, then Medium on one target): before, the single-sample depth renderbuffer survived the
    step up at 1920 x 1080 (TARGET FAILED (1)); now a multisampled target deletes it and clears
    `t[2]` before the attach (the attach of null releases it), and the step down makes a new one,
    attached, 1920 x 1080. TARGET OK in Chromium GPU, SwiftShader, Firefox, WebKit. Bytes after 4:
    65,340 (quick 68,384): +16 (-8); 4 and 14 together -16 (+0).
  - **16 (engine size reads) measured, left as it is.** `.tmp/R2B/layout.mjs`: the packed file in
    Chromium on the GPU, CPU slowed 6x, 3 s traces (about 495 animation frames each), desktop
    1280 x 720 and phone emulation 448 x 998, title showing and flying (`?autostart=1`), 3 runs,
    each against the same page with the canvas's two getters answered from a cache refreshed on
    `resize` (the alternative). A pair of clean reads costs 5.9 to 7.9 us at 6x (one outlier 20.5
    us in the first page of the first run; the cached getter 0.17 to 0.23 us): about 1 us a frame
    at full speed. Title: no style or layout work at all. Flying: something restyles every frame
    (about 495 recalcs in 3 s either way); the read forces that recalc inside the animation frame
    (desktop 495 of 495, phone 174 to 181), the cached page runs it later in the frame, and the
    totals match within the machine's spread (desktop 66, 99, 73 ms against 69, 75, 101; phone
    107, 81, 48 against 72, 81, 57): the work moves, it is not added. No forced Layout in any run.
    The alternative (read only after a `resize`, which also loses a devicePixelRatio change that
    fires no resize) measured +48 (+0) with `addEventListener('resize', ...)` and +8 (+8) with
    `onresize =`. Negligible cost and a larger file: not changed.
  - **The two pads of round 1 (T07's and T08's literals, by the brief): street 12 -> 6 m, air
    130 -> 120 m, landed.** `.tmp/R2B/pads.mjs` renders the harness with every layer from two
    scratch trees that differ only in the two literals, at the same frames, and compares pixels and
    the layer-filled lists. On the GPU the comparison cannot decide: the same tree rendered twice
    differs as much (high: 5,112 pixels by up to 106 levels; mega: 816 by up to 143; 58 of 169
    frames), the driver's known two states. On SwiftShader: 13 poses (desktop 1280 x 720 High:
    street, plaza, roof, high, canyon, side, low, mega, foot; phone 448 x 998 Medium: street, high,
    canyon, plaza), each a turn of 13 frames over 1.56 rad, at t 10 (169 frames) and with time
    stepping 0.37 s a frame (117 frames, the six required views and three phone ones): 0 frames
    differ, 0 pixels. Entries the smaller pads drop: street 77 to 211 of 1,898 to 7,684 a pose
    (1 to 9%), air 20 to 152 of 1,680 to 7,673 (0.3 to 4%). Pictures `shots/R2B/pad-software-*.png`
    (looked at: street and phone plaza show cars, people and craft at the edges).
  - Bytes, the release's switches, in the order landed (level max, quick): committed 65,356
    (68,384); 4: 65,324 (68,392); 14: 65,340 (68,384); 11 and 18 (camera): 65,340 (68,384), the
    minified program byte-identical (FEAT_GAMEPAD off; `FEAT_VIEWS && x` folds to x); the pads:
    65,332 (68,384). In all -24 (+0).
  - **Stranger's report A (engine `setTier`) confirmed, fixed.** Low then High kept Low's render
    scale (0.85), because the round-1 fix only clamped the scale into the new tier's range and
    nothing raises it. `tests/engine/view-gpu.mjs`'s round-1 test now asks for the new rule (a
    tier change starts the scale at the tier's `T_SCALE_MAX`) and checks the canvas: before, High
    after Low 0.85, High again at 0.5 gave 0.7, Medium from 0.3 gave 0.6, and the canvas stayed at
    223 x 167 through High, Low, High (VIEW FAILED (4)); now VIEW OK. `setTier` sets
    `scale = TIERS[o + T_SCALE_MAX]` (one statement instead of the clamp). `.tmp/R2B/tiersize.mjs`
    (engine alone, canvas `inset:0`): desktop 1280 x 720, High 1280x720, Low 1088x612, High
    1088x612 before and 1280x720 after; phone emulation 448 x 998 dpr 3 (touch-first, with a
    viewport meta): Medium 672x1497, High 896x1996, Medium 672x1497 before and after (Medium and
    High both have scale maximum 1). Bytes after the pads: 65,324 (68,376), -8 (-8). Chromium only
    (the rule is the engine's arithmetic; the tester saw the same in Firefox and WebKit).

- [x] 2026-12-06 (orchestrator, at T13's landing) With switches off in `src/features.ts` eight
  unit tests failed (they test features the release has switched off, and one asserted that every
  switch is on). `vitest.config.mjs` now loads `src/features.ts` with every switch on for unit
  tests, and `tests/engine/features.test.mjs` takes its example switches from the file as it
  stands. Seen failing (8 of 330) before the change, 330 of 330 after.

- [x] 2026-12-07 (review round 3, finding 5, executor for the orchestrator) Switching to Low dropped the
  mirror target without deleting its framebuffer, mipmapped texture and depth buffer; the next
  Medium made a new set. `tests/engine/view-gpu.mjs` now counts the framebuffers, textures and
  renderbuffers made and not deleted across ten Medium / Low switches: before the fix "live objects
  (Medium/Low) 3/3 6/6 9/9 ... 30/30" (VIEW FAILED (1)); after "3/2 5/2 5/2 ... 5/2", VIEW OK.
  `render` deletes the three objects when a tier without a mirror replaces one with
  (`mirror = m ? target(...) : void (mirror && (gl.delete...))`). Bytes in the whole file (release
  switches, back to back): +16 max / +24 quick taken out of the final tree.

- [x] 2026-12-07 (T14's serial window; each change is in `plans/T14-performance.md`, Decision log)
  - `scripts/build.mjs --lab` (`npm run lab`): `buildLab()` writes `dist/lab.html` (dev/lab with
    every picture switch on, sections T03 to T10 of `src/features.ts`, and `FEAT_PROBE`) and
    `dist/lab-release.html` (the release's switches). DEV on, shaders minified, not packed, not
    capped. The product build is unchanged (65,356 bytes either way).
  - `scripts/lib/features.mjs`: `featuresSource(root, off, on)` and `onSet(root, off, on)` take
    switches to turn on; `pictureSwitches(root)`. `scripts/lib/bundle.mjs`: `bundleOptions` and
    `minifyAllGlsl` take that `on` list (as `on` and `up`). Defaults are empty: every other caller
    builds exactly as before.
  - `scripts/serve.mjs` (`npm run serve`): `dist/` on 127.0.0.1 only, port 5210, `--for minutes`
    ends it by itself; for the phone checkpoint. `package.json`: the `lab` and `serve` entries.
  - `scripts/smoke.mjs --phone`: the governor check on the packed file (an injected GPU load, a
    full-screen shader of N iterations a pixel grown until the scale moves: the
    scale falls and recovers; a heavy load steps the tier down, remembered across a reload) in place
    of the "not checked" line; then the product in WebKit with touch (first frame, frames, no error).
  - `src/engine.ts`: `devOff` (DEV only, a layer name to 1 skips its draws in every pass), for the
    lab's layer switches. Not in the shipped program (checked: absent after terser, `.tmp/T14/devoff.mjs`).
- [x] 2026-12-07 (review round 4, finding 3, executor for the orchestrator) **After a start-up failure
  the loop went on drawing and throwing every frame** under the failure message: the loop asks for
  its next frame before it draws. Shown first in `tests/app/e-review4.input.mjs` (the final pass
  throwing in every frame): 7,146 draw calls in the second after the message (7,598 all on). Now
  `loop` sets `lost = frames < 4` before `render` and `lost = false` after it: a frame that throws
  before four are drawn leaves `lost` true and the next callback returns; after four nothing
  changes (an error then does not stop the city). `lost` is a boolean now. A context loss cannot
  be overwritten by the `false`: `webglcontextlost` comes as a task of its own, not inside a GL
  call, in Chromium, Firefox and WebKit here (`.tmp/R4/syncloss.mjs`: the listener had not run
  when `loseContext()` returned, and had 200 ms later). After: 0 draw calls in that second. Cost
  16 bytes on the whole file (65,388 to 65,404; a variant keeping `lost` a number, set to 2 and
  masked with `&= 1` after, measured the same).
- [x] 2026-12-07 (review round 5, executor for the orchestrator; findings 5 and 8 in the engine, 3
  and 16 in `scripts/serve.mjs`; the governor's side is in T14's Progress and Decision log)
  - `src/engine.ts`: **the governor runs first in `render`** (before the sizes), not after the
    updates: a governor tier step's `setTier` used to replace the street's and the air's records
    after their updates had uploaded this frame's lists (finding 8; `tests/app/e-review5.input.mjs`
    check 8: 3 of 3 record uploads came after a list upload in the same frame before, 0 after). A
    scale step is now drawn in the same frame. **`govSized()`** (from `src/gov/rule.ts`) is called
    at the end of the resize branch and in the visibilitychange handler: the governor ignores the
    30 frames after any reallocation, a window being dragged included (finding 5: a 3 s drag with
    four 35 ms frames after each resize took the canvas 1280 to 1080 px and the stored tier 2 to 1
    before; unchanged after). Bytes: 0 net (`.tmp/R5/variants.mjs`, T14's Progress).
  - `scripts/serve.mjs`: **regular files only** (`lstat`, which does not follow a link, must say
    file; a link is neither served nor listed) and **400 for a path that will not decode**, with
    any other error in a request answered 500, so the server stays up. Before
    (`.tmp/R5/serve-before.mjs`, `serve-crash.mjs`): a symbolic link in `dist/` to a file outside
    served its contents (200, "SECRET OUTSIDE DIST"); `/%E0%A4%A` killed the process (URIError,
    exit 1; the next request refused). After: 404, 400, and the next request 200. `respond` and
    `serve` take a `dir` (default `dist/`) for the new `tests/engine/serve.test.mjs` (3 tests, a
    scratch folder with a file link and a junction under `.tmp/`, removed after). Not covered: a
    hard link in `dist/` (it is a regular file to `lstat`); nothing here makes one.
  - `scripts/smoke.mjs`: not changed; its governor check passes with the new rule as it stands.
- [x] 2026-12-07 (review round 8, findings 2, 3, 4, 5 and 8; executor for the orchestrator). Each
  test was seen failing on the code before the fix and passing after. **None changed today's
  output:** the minified shader set (release and harness, `.tmp/R8/glsl-snap.mjs`), the four
  terser sets after `hoistShaders` and `aliasGlobals` (`.tmp/R8/js-snap.mjs`) and the built file
  are byte-identical before and after (65,404 bytes, sha256 a7084c91...2697b both times).
  - Finding 2, `scripts/lib/bundle.mjs` `hoistShaders`: a space goes in where the name put in place
    of a shader literal would join a word before or after it (terser prints `return"..."` and
    `"..."in o`). New `tests/pack/bundle.test.mjs`: before, `ReferenceError: return$0 is not
    defined`; after, both shapes run and return the shader.
  - Finding 3, `tools/glslmin/squeeze.mjs` `constructorInts`: only a canonical decimal (no leading
    zero) of at most 2^24, which a float and an int both hold exactly, becomes an int, and a negated
    zero stays a float. `tests/glslmin/squeeze.test.mjs`: before, `vec4(010,08,4294967296,-0)`
    (octal eight, an illegal octal, a 32-bit overflow, a lost sign); after, `vec4(10.,8.,
    4294967296.,-0.)`.
  - Finding 4, `tools/glslmin/squeeze.mjs` `mergeDeclarations`: the token after a directive line
    starts a statement only if no directive line since the last `;`, `{` or `}` outside every
    conditional followed an unfinished statement. Not the reviewer's fix (never start after a
    directive line): that would also stop safe merges after a directive that follows a whole
    statement, which a guard test keeps. `tests/glslmin/squeeze.test.mjs`: before, `uniform\n#endif\n
    float a,b;` (both uniforms in the FS build), also through an `#else` branch; after,
    `float a;float b;`.
  - Finding 5, `scripts/lib/bundle.mjs` `aliasGlobals`: refuses (throws, naming the place) a
    shorthand property `{Math}`, any binding named `Math` (parameter, `let`, `catch`, ...) and an
    assignment to it, instead of rewriting them into a different program. Before, `{Math}` became
    `{$A}` and the tests' four shapes went through; after, each throws. The product has none (the
    build passes).
  - Finding 8, `scripts/build.mjs` `releaseSets()` and `scripts/verify.mjs`: verify minifies its
    packed harness with the terser set the last product build shipped (`dist/size.json`), and fails
    with "run npm run build first" when there is none (the gate builds before it verifies). Before:
    verify's harness was built with set A by the fast pack's quick ranking while the product
    shipped D (`.tmp/R8/verify-set.mjs`); after, D. Test in `tests/pack/bundle.test.mjs`.
  - Seen while proving findings 1, 6 and 9: the software rasteriser does **not** always give one
    picture here. Views 1 (`away`, t 40), 6 (`roof`) and 10 (`edge`) of `verify` took one of two
    pictures from one tree (1 level in 58, 14 and 13 pixels), switching between runs; the other 13
    views and six street-level views repeated exactly.
- [x] 2026-12-08 (after the release, on the operator's word; a small fix inside `scripts/gate.mjs`)
  **The gate no longer hides `same*`.** On a step that passed, the gate printed only lines opening
  with a fixed set of words, and `same*` was not among them: a `verify` pair that was identical
  only on the software rasteriser, and the `same* N:` count at the end, were dropped while
  `VERIFY OK` was kept. So a GATE OK did not say whether it had leaned on the fallback, and no
  gate result in `docs/RUN_LOG.md` can say it either: for the gate runs recorded there it is
  unknown, not "none". The filter now also keeps lines opening with `same*`. Proof: a probe that
  reads the filter out of `scripts/gate.mjs` and applies it to lines shaped as `verify.mjs` prints
  them failed before the change (both `same*` lines dropped) and passes after; the sample lines
  are built from the format strings, not captured from a run. No shipped byte changes. Then
  `npm run gate`'s script over the working tree (`node scripts/gate.mjs`, 2026-12-08): GATE OK,
  nine steps, 65,268 bytes, change 0, the build's sha256 equal to the release file's; `verify`
  printed its renderer line and VERIFY OK and no `same*` line, so that run did not lean on the
  fallback. Not done: a run in which a `same*` line really occurs, seen through the gate.

## 9. Surprises and discoveries

- 2026-12-06 (orchestrator, design phase): a heredoc in the Bash tool stripped every backslash
  from a regular expression. Write scripts with the file tools.
- 2026-12-06 (orchestrator): the Playwright cache already holds Chromium 1248 (version 156),
  Firefox 1555 and WebKit 2370, which is what Playwright 1.64.1 expects; the earlier build's
  note that only Chromium 1234 exists is out of date.

- 2026-12-06 (T00 M2): WebKit (Playwright 27.2) screenshots a WebGL canvas black when the frame was
  drawn once and not redrawn (`preserveDrawingBuffer` off); the same page with the loop running
  shows the picture (mean 93/255 against 0.0, `.tmp/T00/webkit.mjs`). The harness therefore
  redraws a frozen frame on every tick (`frame(t)` is repeatable). Chromium and Firefox do not need
  it. Anyone screenshotting a single drawn frame in WebKit will meet this.
- 2026-12-06 (T00 M2): 10 `chrome.exe` and 10 `node.exe` processes were already running when the
  timings were taken (another job on the machine): the machine was **not quiet**.

- 2026-12-06 (T00 M5): with the harness redrawing a frozen frame on **every** tick, `verify` saw
  1 to 6 pixels (of 518,400) differ by one level between two loads of the same page, in different
  views each run, in both comparisons; repeated screenshots of one page were identical. Limiting
  the redraw to three ticks made it rarer but not gone (one DIFF of 32 in one run, then 0 in four
  runs). Cause not found [I: something in Chromium's capture of a canvas that is being redrawn].
  verify now shoots a differing pair once more and fails only if the difference repeats
  (Decision log).
- 2026-12-06 (T00 M5): a std140 uniform block is active even in a program that does not use it,
  so every draw needs a buffer of the block's size at binding 0 (the first GPU hash check drew
  nothing: `INVALID_OPERATION`, "uniform buffer that is too small"). The engine always has F bound;
  a standalone test page must bind one.
- 2026-12-06 (T00 M5): under phone emulation (`isMobile`) a page without a viewport `<meta>` is
  laid out 980 px wide, so the phone check first saw a 1470 x 3276 drawing buffer. The payload must
  write the viewport meta (the main stub does; T13's app must).
- 2026-12-06 (T00): a Bash heredoc-free `node -e` with a template literal inside double quotes had
  its backticks run as shell commands and silently emptied several lines of `scripts/verify.mjs`;
  repaired with the file tools. Edit code with the file tools only, not through shell quoting.
- 2026-12-06 (T00, end): the M2 timings re-taken at the end with no other browser running
  (0 chrome.exe; the other node processes were other projects' idle preview servers): High 6x
  street 0.096 / 0.090 / 0.086 ms, high 0.093 / 0.086 / 0.086, down 0.047 / 0.045 / 0.043;
  Medium 6x street 0.069 / 0.064 / 0.065, high 0.072 / 0.065 / 0.060, down 0.039 / 0.035 / 0.037.
  The same as during the busy run within the spread.

- 2026-12-06 (maintenance pass) **The one-level flicker is the GPU, not this code.** One page, the
  same query redrawn with `__H.go()` at 0, 50, 300, 1500 and 4000 ms and read back with
  `readPixels` in the same task (no compositor, `.tmp/MAINT/flicker2.mjs`): the picture switches
  between two states over time within one load, and back. With every layer the two states differ in
  31,907 pixels by up to 12 levels; with `FEAT_GRAIN` off in 24 to 145 pixels by one level; sky alone
  (no post) in 145 pixels near the horizon. F, P and S read back between the two states are
  identical, value for value (`.tmp/MAINT/flicker3.mjs`). On SwiftShader the same test gives one
  picture every time (sky and post; and every layer, three loads x five draws). Disabling
  Chromium's GPU program and shader disk caches changes nothing. Ruled out: capture (readPixels shows
  it), the CPU inputs, accumulated state between frames (a frame does not read the last one),
  Chromium's caches. Not found: which compiled form the driver switches between, or why [I: the
  D3D11 driver running two compilations of the same shader whose last bits differ]. Post's grain
  hash (`grainHash(px + k)`, k non-integer, a `fract` of values near 1e4) turns a last-bit difference
  into a whole-level one in about 2% of pixels; reported to T03, not changed (not T00's file).
- 2026-12-06 (maintenance pass) **verify's culled/whole failures with every layer were the probe.**
  `dev/harness/probe` wrote its synthetic heights into `cellTop`, so with the real layers mounted
  (verify's default `probe,all`) the walk culled real towers that stand in view: culled against
  whole differed by up to 229 levels in seven of sixteen views (`sun` 468,681 pixels), every run.
  Each layer alone, and every layer without the probe, gave identical pictures. The probe now
  raises `cellTop` and never lowers it; the seven views pass.
- 2026-12-06 (maintenance pass) **verify's 60 s timeout with every layer was a page error in the
  packed build**: `getContext('2d', { willReadFrequently: 1 })` in `src/holo/atlas.ts` after terser
  set C (`booleans_as_integers`) turned `true` into `1`; Chromium 156 takes `willReadFrequently` as
  an enum and throws "The provided value '1' is not a valid enum value of type
  CanvasWillReadFrequently". The product (`dist/app.js`, set C wins) contains the same call, so the
  shipped file throws in the hologram layer's init [I: not opened in a browser as the product;
  verify's packed harness threw]. Fix options, not taken here (neither path is this pass's to change
  for it): T10 drops the option (only the DEV atlas preview reads pixels back), or T00 drops
  `booleans_as_integers` from set C (measured: 65,494 -> 65,590 bytes, quick +24). Any other
  WebIDL enum given a boolean literal would break the same way.
- 2026-12-06 (maintenance pass) The whole-app harness takes about 6.9 s from load to the first
  frame on the RTX (every program compiled in `init`), against 60 s allowed; verify's 16 views took
  1 min 12 s to 1 min 27 s per run.
- 2026-12-06 (maintenance pass) **Texture unit 7 is now the helper's scratch unit**: every texture
  created, resized or mipmapped is left bound there, so no shader may sample `T7`, including post,
  which by the contracts had units 5 to 7 (it uses 0 and 5).
- 2026-12-06 (maintenance pass) A command waiting on standard input (`python -` in a Bash call)
  was started by this executor and stopped two minutes later with TaskStop; nothing else ran.

- 2026-12-06 (start-up pass) **Start-up was 27 program links waited on one at a time.** Traced
  by wrapping every WebGL2 call from an init script (`.tmp/START/tracer.js`, `trace.mjs`; packed
  file, fresh profile, Chromium 156 on the RTX, 1280 x 720): 6.5 s of the 6.9 s to the first frame
  were `getProgramParameter(LINK_STATUS)` waits, one per program, each right after its own link,
  so ANGLE compiled the 27 programs one after another. Serial compile and link per program
  (`.tmp/START/bench.mjs`, packed shaders, Chromium): towers 765 ms, towers FAR 564, towers
  FAR+MIRROR 433; air HULL 586, HERO+HULL 577, lights / FAR / MIRROR 214 / 207 / 208, HERO 149;
  ground disc 486, its FAR variant 453; sky 434, its MIRROR 139; street body 228, walker 145, far
  122, lamp 90; beams 118 / 88; post 90; holo near 79, far 78, wire 43, ticker 37; ground glows
  29, posts 35; building lights 32. Sum 6,432 ms. The fragment stage dominates: ANGLE's HLSL for
  the towers' fragment shader is 70,766 characters (`.tmp/START/hlsl/`).
- 2026-12-06 (start-up pass) **A 16-bit integer vertex attribute cost a second vertex shader per
  program on D3D11, compiled at the first draw.** The list id (attribute 0) was `UNSIGNED_SHORT`
  read as a float. ANGLE on D3D11 has no float view of that format, so at a program's first draw it
  compiled another vertex shader that converts it: 1.73 s of GPU-process work after the first
  frame was submitted (a one-pixel read-back after the first frame returned at 8,575 ms against
  6,847 ms for the frame), invisible to `smoke`'s canvas-resize time. Re-typed as `HALF_FLOAT` from
  an init script (wrong ids, same timing test) the read-back came 110 to 130 ms after the frame.
  Firefox paid it inside the first frame's tick (1.8 s). Any non-float attribute format read as a
  float will do the same [I for other formats].
- 2026-12-06 (start-up pass) Engines differ in how links run (`trace.mjs`): Chromium links in
  parallel whether or not `KHR_parallel_shader_compile` is enabled, and its `COMPLETION_STATUS_KHR`
  poll does not block. Playwright's Firefox 157 has no `KHR_parallel_shader_compile`; WebKit 27.2
  has it, but its first `COMPLETION_STATUS_KHR` poll blocked 7.1 s. In both the first status query
  waits for every queued link, one after another (Firefox: a status check one program a frame
  still blocked 6.7 s on the first one), so their start-up stays about 7 s; only fewer or cheaper
  programs shorten it. The brief's "Firefox has the extension" did not hold here.
- 2026-12-06 (start-up pass) Unpacking takes 30 ms in Chromium (navigation to `eval`), 21 to 27 ms
  in WebKit, 270 to 280 ms in Firefox (its BigInt decode, presumably [I]). Context creation is
  about 100 ms in Chromium; `buildPlan` about 20 ms (76 ms at 4x CPU); the hologram atlas 70 to
  118 ms of drawing plus 37 to 55 ms of upload and mipmaps (435 + 180 ms at 4x).
- 2026-12-06 (start-up pass) The original (`.tmp/ref/original/dist`, served on 127.0.0.1, fresh
  profile, same tracer) finishes its first frame at 1.87 s in Chromium (1.82 / 1.92 / 1.87), 2.80 s
  at 4x CPU, 5.4 s in Firefox and 1.8 s in WebKit. Whether its first frame draws every one of its
  25 programs was not checked, so the WebKit gap (1.8 s there against 7.6 s here) is a lead, not a
  finding.

### M2 numbers (2026-12-06)

Probe: 16,789 synthetic boxes over the 40 x 40 cells (6 to 15 per cell, taller towards the
centre), 2 texels each, one set, near radius 600 m. Walk + upload = `__H.bench(400)` (the walk
and its `bufferSubData`, mean per call), three runs each after a 50-call warm-up, Chromium 156 on
the RTX 4070 SUPER, viewport 448 x 998 (the phone's), `.tmp/T00/m2.mjs time`. With the block
pre-pass (121 blocks of 4 x 4 cells tested first; it halved the times measured without it,
0.21 / 0.21 / 0.19 ms at High 6x):

| Tier | View | 1x (three runs, ms) | 6x (three runs, ms) | List of 16,789 | Near | Vertices: list against whole |
|---|---|---|---|---|---|---|
| High | street | 0.021 / 0.014 / 0.013 | 0.104 / 0.097 / 0.095 | 1,421 (8.5%) | 103 | 51,156 against 604,404 |
| High | high (skyline) | 0.021 / 0.012 / 0.012 | 0.093 / 0.086 / 0.087 | 1,437 (8.6%) | 76 | 51,732 against 604,404 |
| High | down (straight down, 400 m) | 0.016 / 0.006 / 0.006 | 0.047 / 0.046 / 0.045 | 241 (1.4%) | 241 | 8,676 against 604,404 |
| Medium | street | 0.016 / 0.009 / 0.009 | 0.072 / 0.067 / 0.066 | 925 (5.5%) | 103 | 33,300 against 604,404 |
| Medium | high | 0.016 / 0.008 / 0.008 | 0.070 / 0.063 / 0.061 | 951 (5.7%) | 76 | 34,236 against 604,404 |
| Medium | down | 0.008 / 0.007 / 0.005 | 0.038 / 0.035 / 0.036 | 241 (1.4%) | 241 | 8,676 against 604,404 |

At the desktop's 1600 x 900 the lists are longer (wider view): 3,752 at `high`, 3,802 at
`street` (verify's output). The cost is under M2's 0.3 ms stop line at 6x in every case, and at
or under design §5.3's 0.1 ms for one set. It grows with the number of cell-listed sets (each
visible cell is tested once per set that has ids in it); with the eight or so the layers plan,
expect it above 0.1 ms at 6x [I]: T14 measures the real mix.

Exactness: `npm run verify` (scripts/verify.mjs) compares, at 16 views (the original's eleven
named views, the tile's edge, straight up, straight down, high over the city, a camera at
x 6390 z 10 at loop time 4095.9 s, one more; every tier and mood), the culled lists against
`whole=1` (every set whole, same order) pixel for pixel: 16 of 16 "same", 0 differing pixels. It
was seen failing with `--sabotage` (culling against half the view: 30 DIFF lines across both
comparisons). On the software rasteriser (SwiftShader), in Firefox 157 and in WebKit 27.2, six
views each, culled against whole: 18 of 18 "same", 0 differing pixels, no console errors
(`.tmp/T00/m2.mjs engines`). Pictures looked at: `shots/T00/m2-high.png` (GPU: towers with lit
window grids near, flat colour far, fogged into a pink horizon, a sun, its reflection in the
mirror floor), `shots/T00/m2-chromium-0.png` (SwiftShader: the same picture),
`shots/T00/m2-webkit-1.png` (WebKit street view: window grids on both sides, the reflected towers
in the floor below the horizon).

Id type: 16-bit (`Uint16Array` lists, `UNSIGNED_SHORT` read as a float attribute). Every planned
set stays under 65,536 records; T07 and T08 encode their own 16-bit entries.

## 10. Decision log

- 2026-12-06: the stack pins are the earlier build's, unchanged, because they are proven together
  on this machine (design §2.2).
- 2026-12-06 (M2) **Visible lists.** One walk a frame over a fixed spiral of cell offsets
  (-20..20 per axis, keeping the 40 per axis whose centres are within half a tile, so each cell is
  visited once at the copy where its anchors are drawn); blocks of 4 x 4 offsets are tested first.
  A cell is tested as a box from its 160 m square widened by the set's `reach`, from -h to +h with h
  its `cellTop` plus the set's `top`, against the four side planes of the view through the eye:
  the box and its reflection, so **one list serves both passes** and the mirror needs no walk of its
  own. Cells whose nearest point lies beyond R1 are skipped (their anchors are collapsed by
  `place`). This needs R1 below 3,120 m in every tier (a test holds it). Near ids (cell's nearest
  point within the set's near radius) are written first, the rest after, both in walk order. The
  view test is the frustum, not a plan wedge, so a steep downward view is bounded by construction.
- 2026-12-06 (M2) Ids are 16-bit and reach the vertex shader as the float attribute `ID` at
  location 0 (declared in common.glsl), `UNSIGNED_SHORT` not normalised. A float attribute, not
  `uint`, so a program without a list (attribute 0 disabled) has no type mismatch. **Layers'
  own per-vertex attributes therefore start at location 1** (`setMesh` puts them there).
- 2026-12-06 (M2) Each set has its own RGBA32F record texture (REC_ROW = 64 records per row,
  width 64 x texels per record), bound to unit 4 by `drawSet`; `rec(n)` / `recAt(id, n)` derive the
  texels per record from the texture's width, so no per-set uniform exists.
- 2026-12-06 (M2) `whole` (DEV) draws every set whole in the walk's order, so culled and whole
  differ only by what is culled; `whole = -1` culls against half the view on purpose (verify
  `--sabotage`).
- 2026-12-06 (M3) **Random helpers live in `src/rand.ts`** (T00, frozen), not in `src/plan/`:
  `hash32`, `hashInts(...v)`, `hashUnit(...v)`, `hashText`, `layerSeed(seed, id)`, `rngSeed(seed)`,
  `rngFork(label)`, `rnd`, `rndRange`, `rndInt`, `rndChance`, `rngGet(out)`, `rngSet(src)`, and the
  stream `RNG` (Uint32Array [state, base]). Changed from T02's §4: `rngFork(label)` forks the
  **current** stream (the original's `createRng(seed).fork(label)` is `rngSeed(seed);
  rngFork(label)`), and `rngGet`/`rngSet` copy two numbers through a `Uint32Array(2)` instead of
  returning one number (a stream is two 32-bit words and does not fit one float64 exactly).
  `pick(items)` is `items[rndInt(0, items.length - 1)]`. T02, T07, T08, T09 and T12 import these
  from `src/rand.ts`; T02 need not write `src/plan/random.ts` (it may re-export).
- 2026-12-06 (M3) **The seed:** `S` is a `Float64Array` with `S_SEED` (default 1984). `boot()`
  calls `buildPlan(S[S_SEED])`, so the app writes `S[S_SEED]` before `boot()` and does not call
  `buildPlan` itself (changes T13's §4 line about passing the seed to `buildPlan`).
- 2026-12-06 (M3) **F layout** (slots in contracts.ts, block in common.glsl, a test keeps them
  equal): uVP, uMirrorVP (mat4s), uCam (x, height, z, pass), uTime (seconds, loop, beats mod 64,
  pulse), uBeat (bar phase, beat mod 16, energy, station), uRes (w, h, tier, density), uFade (R0,
  R1, metres per pixel at 1 m, -), uRight/uUp (xyz, tangents), uFwd, uLook (**wetness, CRT,
  motion**), then the mood block eased together: uFog (4 numbers), uSun, uLevel (**stars,
  exposure, glow**), uSkyTop, uSkyMid, uSkyHorizon, uSunTop, uSunBottom, uFogWarm, uFogCool,
  uAmbient, uPal[8]. Changed from §4 of this plan: glow is in uLevel with stars and exposure (all
  three are the mood's), not in the "look" vector; exposure is not in uFade. T03 reads exposure
  from `U_LEVEL + 1`, CRT from `U_LOOK + 1`.
- 2026-12-06 (M3) **The mirror camera:** the main camera's view-projection with its y column
  negated (the scene reflected in y = 0, seen from the main camera), so the mirror image lines up
  with the main view: the ground can sample it at `gl_FragCoord.xy / uRes.xy` (or through
  `uMirrorVP`). Per pass, F carries that camera's height (negative) and basis (y components
  negated); fog uses |height|, as the original. Winding flips in the mirror pass.
- 2026-12-06 (M3) **Projection:** near 1 m, no far plane (depth 1 at infinity, where the sky is
  drawn with `screen()`), 24-bit depth. `FAR` = 14,000 m stays as the modelling distance.
- 2026-12-06 (M3) The beat: `beat(b, energy)` in engine.ts writes F's beat slots as the original
  (third value `floor(beat) mod 16`, beats over four bars; raw beats wrapped modulo 64 in
  `uTime.z`). The engine's clock calls it every frame with energy 1 (the original's default); the
  audio calls it again from its update. The engine copies `S[S_STATION]` into `uBeat.w`.
- 2026-12-06 (M3) Feature switches are in `src/features.ts` (design §4.1), not in contracts.ts as
  T03, T09 and T10 wrote. `#ifdef FEAT_X` blocks are decided at bundle time in every build (the
  harness too), so no switch name ships; `--off FEAT_X` turns one off in build, size and shot.
  Station count with `FEAT_STATIONS5` off is the consumer's `FEAT_STATIONS5 ? STATIONS : 3`
  (contracts.ts imports nothing).
- 2026-12-06 (M3) Action codes (contracts.ts `ACT_*`) follow T12's list: menu, mute, stats, mood,
  photo, station, now-tour, now-free, and `ACT_VIEW + n` for viewpoint n; `onAction(action)` takes
  one number.
- 2026-12-06 (M3) Refused: blended fragments per pass in `shot.mjs` (counting them needs an
  overdraw pass per layer; T01's `measure` owns fragment counts). `shot.mjs` prints draws,
  vertices and triangles per layer and pass.
- 2026-12-06 (M3) No no-script text in the container: the page needs JavaScript to unpack at all,
  and a text before `<script>` would stay on screen unless every app removed it.
- 2026-12-06 (M5) **verify retries a difference once** (both pages shot afresh) and fails only if
  it repeats. This loosens "any differing pixel fails" for one reason: a few pixels (at most 6,
  one level) differed between loads of the same page about once in twenty comparisons with no
  change to anything (section 9). A real fault differs on every load: `--sabotage` still gives
  30 DIFF lines after the retry.
- 2026-12-06 (M5) **The harness draws a frozen frame, then redraws it on the next two ticks and
  stops** (WebKit needs a frame drawn in a tick; continuous redrawing made Chromium flakier).
- 2026-12-06 (M5) `smoke` requires a non-empty picture only once `post` and one of sky, ground or
  buildings are no longer stubs (`dist/size.json` lists the stubs); until then it reports the
  picture. Frames drawn are counted by wrapping `requestAnimationFrame` and `clear()` before the
  page runs, so the packed product needs no test hook. Time to first frame is the first resize of
  the canvas by the engine. `--phone` checks the default tier by the drawing-buffer size (Medium:
  672 x 1497) and the cap on the product, the saver and uncapped on the harness (the product has
  no menu yet); the governor's scale step is T14's and not checked. `--size WxH --q n` runs the
  harness with the probe and every layer, live.
- 2026-12-06 (M5) `gate` = check, build (fails over the cap), the GPU hash check
  (`tests/contracts/hashes-gpu.mjs`), verify, `plans-check --unowned`.
- 2026-12-06 (M5) `package.json` points `ref:setup`, `ref:shots`, `compare` and `measure` at
  `tools/ref/setup.mjs`, `shots.mjs`, `compare.mjs`, `measure.mjs`: T01 creates files of those
  names (or asks for the entries to change).
- 2026-12-06 (M5) `input` loads scenario files `tests/camera/*.input.mjs` and
  `tests/app/*.input.mjs` (`target`, `layers`, `run(t)`), so T12 and T13 add files, not code;
  a built-in check proves two CDP fingers arrive as two pointers.
- 2026-12-06 (M5) Harness parameters come from the URL query (and the hash, which wins); scripts
  use the query. `--param k=v` lands in the query for layers' DEV code to read from
  `location.search`.
- 2026-12-06 (M5) The engine keeps no default post in the product; the harness sets its own blit
  (dev/harness/blit.glsl) before layers init, and `devBlit(t)` (DEV) stays for T03's test card.
  `post` starts as a no-op so a stubbed post cannot crash the shipped file.
- 2026-12-06 (M6) The main stub wires every module as the app will (canvas, viewport meta, boot,
  every init, govInit, cameraInit, appStart, audioStart on the first pointerup, run). T13 replaces
  it; `src/app/index.ts` exports `appStart()` as its stub.
- 2026-12-06 (M3) Vitest runs `tests/**` only (not `src/**/*.test.ts`); T09's unit test needs
  `tests/beams/**` in its plan's owns (RUN's call).

- 2026-12-06 (maintenance pass) **verify passes a comparison only on an identical pair, now with
  up to five pictures of each page, then a SwiftShader witness.** This replaces the M5 rule (one
  retry). Why: section 9's GPU variation is not rare once every layer is mounted: in each whole-app
  run 2 to 6 of the 32 comparisons differ at first (1 to 6 pixels, one level), and under the old
  rule a run without the hologram layer failed on `roof` (packed: 4 pixels, then 3 on the retry).
  Evidence, all on a scratch copy of the tree with only T10's `willReadFrequently` option removed
  (`.tmp/MAINT/copy`, section 9), every layer and the probe: with up to five pictures each and no
  witness, 3 of 4 runs passed; the fourth kept a 1-pixel, one-level difference at `roof`
  culled/whole after five pictures each. With the witness, 4 of 4 runs passed (4 to 6 comparisons
  needed a second or third picture; none reached the witness). Forced with `--tries 1`, three
  comparisons went to SwiftShader and were identical there (`same*`; VERIFY OK, 1 min 58 s).
  `--sabotage --tries 1`: 29 DIFF lines, every one of them also "on SwiftShader DIFF", VERIFY
  FAILED (7 min 8 s; a SwiftShader page with every layer takes several seconds). No pixel count or
  level threshold exists anywhere. What this gives up: a difference that only this GPU shows
  between the packed and unminified shaders would pass if SwiftShader agrees; `smoke` still runs the
  packed file on the GPU.
- 2026-12-06 (maintenance pass) `npm run gate -- --keep-going` runs every step after a failure and
  fails at the end naming them, so verify runs while the build is over the cap. The default still
  stops at the first failure.
- 2026-12-06 (maintenance pass) **Unit 7 is the helper's scratch unit** (section 9); the cheapest
  fix found: `bindTex(7, t)` in place of `gl.bindTexture(3553, t)` in `texParams` and `mipmaps`,
  -10 bytes.
- 2026-12-06 (start-up pass) **`prog()` returns at once; `ready(fn)` checks.** `prog` compiles and
  links and queues the program; `ready(fn)` (gl.ts) polls `COMPLETION_STATUS_KHR` once an
  animation frame where the extension exists (the page paints meanwhile), then checks every queued
  program in order (link status; samplers T1..T7; on failure the program's info log to
  `console.error` and `window.__E`, DEV adds each shader's log and the offending lines) and calls
  `fn`. The engine's `run()` is `ready(() => requestAnimationFrame(loop))`, so the app's boot order
  and every layer's `init` are unchanged. The harness draws and sets `__READY` inside `ready`.
  Rejected: checking synchronously after the last init without the poll (same 1.45 s in Chromium,
  measured with the extension hidden, but the page is frozen about 0.8 s and the title cannot
  paint; the poll costs 8 packed bytes, 65,516 against 65,524); one program a frame where the
  extension is missing (in Firefox the first wait blocks for every queued link anyway, and the 27
  extra frames added 157 ms). The shipped log is the program's info log only ("Fragment shader is not compiled."):
  the shaders' logs are DEV's, to save bytes.
- 2026-12-06 (start-up pass) **The visible lists go to the GPU as floats.** The CPU lists stay
  `Uint16Array` (`setList`'s type is unchanged, so no layer changes); `commitList` copies the
  entries into one shared `Float32Array(65536)` and uploads that, attribute 0 is `FLOAT`
  (`drawSet`'s offset is `first * 4`). The copy is a plain loop (no `subarray`), at most a few
  thousand entries a set a frame. Rejected for now: `setList` returning a `Float32Array` (no copy,
  fewer bytes, but `src/street/lanes.ts` types its lists as `Uint16Array`: a contract change for
  T07); a normalised `UNSIGNED_SHORT` (native on D3D11, but `ID` would need a scale in
  `common.glsl`).
- 2026-12-06 (start-up pass) **No variant is skipped by tier.** On Medium and High only the
  ground's FAR disc program (453 ms serial) goes unused; on Low the four MIRROR programs and the
  ground's reflecting disc do. Compiling them only when needed belongs to the layers (they choose
  programs by tier) and would make a live tier change stall on the compile and draw a frame or two
  before its samplers are set; measured gain in Chromium 75 ms at 1x and none at 4x, so not
  proposed (section 11 keeps it as an option). A tier change costs no compile today.
- 2026-12-06 (start-up pass) `smoke` also prints "through the GPU": after the first drawn tick it
  reads one pixel back, which returns when the GPU has finished that frame. The canvas-resize time
  stays the headline, unchanged.

- 2026-12-07 (review round 1) **A failed program binds no program.** `ready()` wraps
  `gl.useProgram` on a link failure so that `useProgram(failed)` binds null: the failed layer's
  draws are refused (INVALID_OPERATION, logged by the browser up to its limit) instead of running
  with the previous layer's program. Rejected: relinking the failed program from a pair that draws
  nothing (no GL error, but +130 packed against +32); `useProgram(null)` before each layer in the
  engine (does not cover a layer whose second program failed).
- 2026-12-07 (review round 1) **The container is made safe on the packing side.** The shipped
  unpacker stays as it is (its text costs twice in UTF-16); `utf16lFile` chooses a padding whose
  blocks the shipped loop reads back exactly, and the build's own decode is the shipped loop's
  text run in `node:vm`. No change to the file for any stream seen so far.
- 2026-12-07 (review round 1) **`target` asks the driver for its sample counts** and uses at most
  the largest offered; leaving multisampling frees its framebuffer and renderbuffers.
- 2026-12-07 (review round 1) **Frame order: size, camera, view, updates.** `addUpdate(fn, 1)`
  registers the camera's update; the engine runs it first and computes the view before the other
  updates, so lists filled in an update use this frame's frustum. The scene size moved before the
  updates, so the governor's scale or tier applies on the next frame. The 12 m and 130 m pads in
  the street and air layers include a frame of lag that is gone (their owners' call).
- 2026-12-07 (review round 2) **`frames` counts completed frames.** The increment is the last
  statement of `render()`; the loop still asks for the next animation frame first, so one frame
  that throws does not stop the loop.
- 2026-12-07 (review round 2) **`pack` skips a candidate it cannot carry.** Every deflate stream
  is tried in `utf16l`; the `utf16` form is the fallback when none fits, so the shipped file is
  unchanged for every program that packed before. Rejected: a different deflate parameter set as
  the fallback (on the reviewer's input zlib and zopfli both give unencodable streams).
- 2026-12-07 (review round 2) **A multisampled target has no single-sample depth buffer.**
  Deleted on the step up, made again on the step down, mirroring the multisample buffers.
- 2026-12-07 (stranger's report A) **A tier change starts the render scale at the tier's
  maximum,** replacing round 1's clamp: only the governor lowers the scale, so a clamp could keep a
  lower tier's resolution forever.
- 2026-12-07 (review round 2) **The canvas size is still read every frame.** About 1 us a frame
  (6 us with the CPU slowed 6x), and the style work the read forces is moved within the frame, not
  added; reading only after `resize` cost +48 or +8 packed bytes and would miss a pixel-ratio
  change without a resize (Progress, 2026-12-07).

- 2026-12-07 Review round 3, finding 5: the mirror is freed on Low, not kept at 1 x 1. Measured back to
  back in the same tree: freeing in the assignment 65,430 / 68,464 (max / quick), freeing in an
  `if` statement 65,430 / 68,480, one target kept and shrunk to 1 x 1 behind `mirror = m ? spare :
  undefined` 65,428 / 68,472, the same with a flag in `pass` 65,444 / 68,456; no fix 65,428 /
  68,448. Freeing is as small as shrinking within zopfli's noise and leaves nothing behind.
- 2026-12-07 Review round 4, finding 3: **only a frame that throws before the fourth stops the loop.**
  Moving the loop's next-frame request after the draw would have stopped it on any thrown frame
  (not built or measured), but a single stray error after the menu would then freeze the city with nothing
  on screen to say so; before the fourth frame the app has already turned any error into the
  start-up failure, so stopping there loses nothing.
- 2026-12-07 Review round 5, finding 8: **the governor moved to the start of the frame** rather than
  deferring its step to the next frame with a flag: the frame's interval is known when `loop` calls
  `render`, so the decision can be made first; a step then takes effect at once with no state
  carried between frames, at 0 bytes net. Finding 5: the engine calls the rule's `govSized` on
  every reallocation rather than the rule detecting resizes itself, because only the engine knows
  when it reallocated.
- 2026-12-07 Review round 5, findings 3 and 16 (`scripts/serve.mjs`): a link is refused rather than
  resolved and checked to lie inside `dist/` (`realpath`): nothing in `dist/` is ever a link, so
  refusing them all is the smaller rule to trust.

## 11. Contract change requests

None. For the orchestrator: `src/contracts.ts`'s texture-unit comment and design section 4 still
give post units 5 to 7; unit 7 is now the helper's (section 9).

Start-up pass, 2026-12-06 (requests to other owners, for the orchestrator to route; times are
Chromium on the RTX, packed file, fresh profile, first frame finished on the GPU, medians of 3):

1. **T03, `src/post/index.ts`: look `X0` up at the first draw.** Line 29
   `const x0 = gl.getUniformLocation(p, 'X0');` becomes `let x0: WebGLUniformLocation | null = null;`
   and the `setPost` callback gets `x0 ||= gl.getUniformLocation(p, 'X0');` after
   `gl.useProgram(p);`. Today the lookup in `init` waits for post's own link before any other layer
   has queued a program. Saving with the old main (stub): 1,657 -> 1,551 ms at 1x, 1,902 -> 1,732
   ms at 4x CPU; with T13's main (per-layer paints removed): 1,754 -> 1,586 ms and 2,045 -> 1,855 ms.
   Bytes: +10 (65,524 -> 65,534, stub tree, level max, back to back with the T00 changes in).
2. **T13, `src/main.ts`: the boot order.** `boot(canvas)`, then every layer's `init` back to back,
   then `govInit`, `cameraInit`, `run()`. The inits now return in milliseconds (they queue
   programs); the wait for the compile is inside `run()`, which starts the loop only when every
   program has linked, and the page paints meanwhile where the browser allows. So: no
   `await paint()` between layers (it delays queueing the next layer's programs by a frame each:
   1,919 -> 1,754 ms at 1x, 2,073 -> 2,045 at 4x, with this pass's T00 files); nothing may call
   `useProgram`, draw, or `frame()` before `run()`'s loop has started (`frames` stays 0 until
   then, which `appReady`'s `frames < 4` already waits on). Until request 1 lands, calling post's
   `init` last instead of first saves most of the same time (harness, every layer: 1,617 -> 1,484
   ms). A progress bar cannot follow the compile without a new hook (none exists; the time from
   `run()` to `frames >= 1` is the compile).
3. **Option, not requested: T05, `src/ground/index.ts` line 25** compiles the FAR disc (`fake`,
   used only on Low) on every tier: 453 ms of serial compile, 75 ms of wall time in Chromium at 1x
   (none measurable at 4x), about 0.45 s in Firefox and WebKit, which compile one program after
   another. Compiling it on the first switch to Low would stall that switch about 0.45 s and draw
   its first frames before `ready()` sets its samplers.
4. **For the owners of the slowest shaders (compile cost, routing only):** section 9 lists the
   serial compile time per program. The towers (T06: 765 + 564 + 433 ms), the air hulls (T08: 586
   + 577 ms) and the ground disc (T05: 486 + 453 ms) are 3.9 of the 6.4 s; in Chromium the towers'
   765 ms program bounds the parallel compile from below, and in Firefox and WebKit the sum is the
   start-up. No cause inside those shaders was looked for.

## 12. Outcomes and retrospective

Done against Purpose: `npm run build` gives one packed file (4,372 bytes with every module a
stub) that opens from disk in three engines and runs the real engine; the harness draws the probe
through the instance store and visible lists; every module has a stub with its signatures; every
command of AGENTS.md "Commands" that T00 creates exists; the gate is green; the contracts are
frozen.

Bytes: the core (contracts, features, rand, gl, engine, common.glsl, the main stub) measures
3,840 marginal packed bytes against a budget of 5,200, before any layer uses common.glsl's
helpers or rand.ts (unused helpers are pruned now, so the core's real cost grows as layers call
them; that growth is shared, not T00's alone). Container: 604 bytes for an empty program.

Frame cost: the engine adds no draw of its own in the product. Per frame on the CPU: the walk
and one `bufferSubData` per cell-listed set (section 9), one uniform upload per pass, and the
mood easing over 76 floats.

Not verified: anything on a phone; the walk's cost with the real mix of eight or so sets (only
one set measured); the governor hook beyond its stub; R7 on an idle machine; the cause of the
one-level flake in verify (section 9); `npm run input` with real scenarios (none exist yet); the
mirror's mip chain against the ground's sampling (T05); MSAA with an R11F_G11F_B10F scene (only
RGBA16F was drawn).
