# Synthwave City 64k: architecture

Synthwave City 64k is [Synthwave City](https://github.com/highsierralabs/Synthwave_City), the
endless synthwave megacity you fly through, rebuilt as **one HTML file of at most 65,536 bytes**.
Two earlier builds bracket it: the original (a static site of about 980 kB on three.js) and the
demoscene build (`Synthwave_City_html`, 17,208 bytes, as small as the experience would go). This
one spends the whole 64k on **fidelity to the original**, and is designed from the first line to
**cost far less per frame**, because the original makes the operator's phone run hot.

Status: approved by the operator, 2026-12-06, tag `synthwave-city-64k-design-1`; revised on the
operator's word on 2026-12-07 (DC-02: the repository is public, MIT, with a hosted copy), tag
`synthwave-city-64k-design-2`.

This file is the design. How to work on the build is in [AGENTS.md](AGENTS.md). `§n` means section
n of this file. Numbers are starting values unless §7 fixes them.

**Evidence tags**, used here and in AGENTS.md: `[O]` observed in this build on this machine;
`[N: html]` and `[N: city]` observed in the earlier single-file build or in the original, on this
machine at the same pinned versions, carried over and not re-run here; `[W]` from a web source;
`[I]` inferred, not tested; `[M]` from memory. The original was read at commit `9e8f90c`; its
feature inventory, with `file:line` citations, is in [docs/original/](docs/original/README.md).

## 1. Overview

### 1.1 What the user gets

- **One file.** `synthwave-city-64k.html`, at most 65,536 bytes, opened from a disk, a phone's
  file manager or any web host. No install, no server, no network request, no library, no asset
  file.
- **The same city.** The same seed grows the same districts, the same towers and the same
  megatowers as the original, on the same 6.4 km street grid, so the two can be put side by side.
- **The same picture.** The striped sun, stars and wireframe mountains; wet streets that mirror
  the neon; towers with window grids, trim, shop fronts, sign panels, crowns and spires; streets
  full of cars, motorcycles and people; rivers of flying traffic and the big ships; searchlights,
  beacon pillars and laser fans; floating holographic billboards, wire holograms and ticker rings;
  fog, bloom and the tone curve that keeps neon saturated; the three moods.
- **The same ride.** The automatic tour, free look on the tour (drag, pinch, drift back), free
  flight with collision, the touch controls, full screen, Back to tour.
- **The radio.** The five stations, synthesized as they play, with the city pulsing on the beat.
- **The menu.** Mood, detail, frame rate, sound, radio, screen, city, full screen.
- **A cool phone.** On a phone it never draws more than 60 frames a second, lowers its own
  resolution to stay inside its budget, has a 30 fps saver, and does much less work per frame
  than the original at the same detail level.

When 64k cannot hold all of it, bytes are taken in the order the operator chose (R4): menu extras
first, then the radio, the picture last.

### 1.2 Requirements

| Id | Requirement |
|---|---|
| R1 | **One file, hard cap.** The build is one HTML file of at most 65,536 bytes on disk. It runs when opened from `file://` and from a static host, makes no network request, and needs no asset file and no library. The build fails above the cap. |
| R2 | **Same seed, same city.** For the same seed the city plan (each cell's district and height class, every building box, the megatowers and plazas) equals the original's. |
| R3 | **Picture fidelity.** Every feature the inventory classes as `signature` is present. Every other pictured feature is present, or is listed in the fidelity ledger as simplified or cut with the reason and the bytes it would cost. A fixed set of views is rendered from the original and from this build at the same seed, camera, time and mood, and each pair is looked at. |
| R4 | **Priority under the cap.** Bytes are taken first from menu extras (photo mode, the stats overlay, the gamepad, typed seeds), then from the radio (simpler arrangements, then fewer stations), and from the picture only when nothing is left in the first two. The size ledger shows the order was kept. |
| R5 | **Phone defaults.** On a touch-first device the build starts at Medium detail, never renders more than 60 frames a second whatever the screen's rate, lowers its internal resolution by itself to hold its frame budget, and offers a 30 fps saver in the menu. On a desktop it follows the display and starts at High. |
| R6 | **Lighter than the original.** Measured on this PC at the phone's viewport, at Medium, on the tour, against the original at Medium, with the same tool on both: (a) triangles submitted per frame at most 40% of the original's; (b) GPU time per frame at most 60% of the original's; (c) main-thread CPU time per frame no higher than the original's; (d) audio nodes created per second of music at most 25% of the original's. |
| R7 | **Desktop.** At High, 2560x1440, on the reference GPU (RTX 4070 SUPER) the tour holds 60 fps: the 95th percentile of frame intervals is under 18 ms. |
| R8 | **Endless and repeatable.** No world edge, no loading pause, no precision decay however far or long you fly. The same build, camera and time give the same frame, so the packed file can be proven against the unminified sources pixel for pixel. |
| R9 | **Controls.** Keyboard and mouse, and touch, with the original's bindings and gestures (§3.9). Sound starts on the first gesture, and the page declares its sound as playback audio, so that an iPhone set to Silent still plays it in Safari (the operator's condition at approval). |
| R10 | **Robustness.** A clear message, not a blank page, without WebGL2 or after a lost context; a hidden tab stops the loop and the sound; `prefers-reduced-motion` calms the tour and the strobes. |

### 1.3 Non-goals

- Pixel-identical output to the original. The plan is identical (R2); the shaders are re-expressed
  to fit, and are judged side by side, not by a pixel diff.
- A note-for-note copy of the music or a shot-for-shot copy of the tour. Both follow the
  original's rules and character; neither is compared event by event.
- Gameplay, multiplayer, a day-night cycle, WebGPU, a server.
- Tuning for Safari or an iPhone. The file is smoke-tested in Playwright's WebKit and Firefox
  builds; no Apple device is available.
- Browsers without `DecompressionStream` (older than about May 2023 [N: html]).
- Anything public during the build. (After it, on 2026-12-07, the operator took all three
  decisions this line left to them: the repository is public, the licence is MIT, and GitHub Pages
  serves the release file. DC-02.)

## 2. Tech stack

Language: **TypeScript 6** (strict) for the program, **GLSL ES 3.00** for shaders, plain **ES
modules (`.mjs`) on Node 24** for the build tools. Types cost nothing in the output and are what
keeps a dozen independently written modules honest.

### 2.1 What ships in the file

| Piece | Choice | Why |
|---|---|---|
| Rendering | **WebGL2**, hand-written | The original's renderer library alone is about 600 kB. WebGL2 has everything the picture needs (instancing, `gl_VertexID`, uniform blocks, integer hashes, float targets, `texelFetch`), and runs on the phone |
| Shading | **GLSL ES 3.00** | Every surface is procedural and emissive; there is no lighting model in the original either |
| Audio | **Web Audio API**, native nodes | Live synthesis, no samples, nothing rendered ahead of time |
| Billboard art | **Canvas 2D** into one texture at start-up | The system font is the only asset |
| Unpacking | **`DecompressionStream('deflate-raw')`** | The browser's own inflate. In Chromium 156, Firefox 157 and WebKit 27.2 [O]. `brotli` exists only in Firefox [O], so it is not used |
| Container | **UTF-16 with a byte order mark**, the stream as base-63,358 digits, decoded in blocks (linear time) | See §2.3 |

Runtime dependencies: **none**.

### 2.2 What builds the file (development only)

Installed in this folder on 2026-12-06; versions read from the lockfile [O]. They are the pins
the earlier single-file build proved together on this machine [N: html].

| Tool | Version | Job |
|---|---|---|
| TypeScript | 6.0.3 | Type checking only (`tsc --noEmit`) |
| esbuild | 0.28.2 | Strips types, bundles every module into one scope, serves the dev harness |
| terser | 5.51.2 | Minifies with top-level mangling |
| glslmin (in this repo, `tools/glslmin`) | ported from the earlier build | Strips and renames GLSL across all shaders with one name map |
| pack (in this repo, `tools/pack`) | ported from the earlier build | Deflates and writes the self-extracting container |
| @gfx/zopfli | 1.0.15 | Better deflate than zlib in the same format |
| Vitest | 5.1.0 | Unit tests of pure logic and of the build tools |
| Playwright (library) | 1.64.1 | Screenshots, comparisons, smoke runs and measurements in real browsers. Chromium 1248, Firefox 1555 and WebKit 2370 are already in its cache [O]; nothing is installed |
| Node | 24.14.1 | `>=24.14.1 <25` |

### 2.3 What the choices rest on

**The size problem, measured** [O: `.tmp/size/measure.mjs`, 2026-12-06]. The original's own code
(everything but three.js and the post-processing library) was bundled, minified with terser and
deflated at level 9:

```
node .tmp/size/measure.mjs C:/highsierralabs/Synthwave_City
ALL {"bundled":593904,"min":392835,"packed":137776}
GLSL text deflated alone: 54633 ; squeezed chars 111356 deflated 35985
module | source bytes | marginal minified | marginal packed
contracts 29097 | 10239 | 3734      streetlife 81254 | 46979 | 16241
core       5328 |  1187 |  480      airtraffic 78815 | 48299 | 15285
engine    19399 |  8097 | 3034      beams      32549 | 16987 |  5624
city      33898 | 11762 | 4662      holograms 100078 | 54990 | 19377
post      14249 |  7280 | 2978      camera     89328 | 31571 | 11390
sky       25729 | 17676 | 6088      app        32084 | 12340 |  4461
ground    40952 | 26175 | 9090      audio     120256 | about 21,000 (by difference)
buildings 52017 | 41894 | 13726
```

So a straight port would be about **138 kB** packed: a little over twice the cap. Stripping shader
comments and space alone takes the GLSL from 54.6 to 36.0 kB; the earlier build's minifier also
renames, which there brought GLSL to about 15% of its source size [N: html]. The rest of the gap
is closed by writing the JavaScript in the flat style the packer rewards (AGENTS.md), by the
three.js glue and test-only mirrors that simply go, and by real simplification where R4 allows it
first: the app shell, the radio, the hand-drawn billboard art (51 kB of source), the camera's
extras. §5.1 turns this into a budget per task. The budget is an estimate [I]; the size ledger
and the cut ladder (§5.1) are what make the cap certain whatever the estimate turns out to be.

**The container, measured** [O: `.tmp/probe/unpack.mjs`, 2026-12-06]. A 64,237-byte deflate
stream (181,060 characters of real minified program) in the earlier build's two containers,
Chromium 156, median of 5:

| CPU | `utf16` (one big number; 64,954-byte file) | `utf16l` (253-digit blocks; 65,098-byte file) |
|---|---|---|
| 1x | unpacked after 419 ms | 21 ms |
| slowed 4x | 1,443 ms | 88 ms |
| slowed 6x | 2,277 ms | 170 ms |

The block container costs 144 bytes more and starts twenty times sooner at this size, so it
ships. Its overhead at the cap is 861 bytes: **the program may deflate to about 64,600 bytes.**

**Other engines** [O: `.tmp/probe/engines.mjs`, 2026-12-06]. The earlier build's 17,208-byte
release file, which uses the same container family, was opened from `file://` in Playwright's
Chromium 156, Firefox 157 and WebKit 27.2 on this PC: all three decoded it as UTF-16LE, created
the canvas and drew the city with no error (pictures looked at). All three have WebGL2,
`EXT_color_buffer_float`, `fenceSync` and 8 MSAA samples. `EXT_disjoint_timer_query_webgl2` is in
Chromium only; `EXT_color_buffer_half_float` is missing in Firefox.

### 2.4 Rejected

| Option | Why not |
|---|---|
| three.js or any wrapper | Size |
| Porting the original's code as it stands | 138 kB packed (§2.3) |
| Starting from the demoscene build and adding detail | Its world is a smaller, different city (4.1 km tile, lanes and sites derived, two stations), so R2 and much of R3 would mean rewriting it anyway. Its tools, engine idioms and observed facts are reused |
| A context-mixing packer (Roadroller) | 12.6% smaller in the earlier build, but 0.9 s to first frame on this desktop at 17 kB and 4.2 s with the CPU slowed four times [N: html]; at four times the size that is unusable on a phone |
| Ray-marching the city | A full-screen march at phone resolution is the opposite of the performance goal |
| WebGPU | Narrower reach on phones; nothing here needs compute |
| The quadratic `utf16` unpacker | 2.3 s on a slowed CPU at this size (§2.3) |

## 3. System design

### 3.1 The three ideas the build hangs on

1. **The original's world, exactly.** One 6.4 km tile, wrapped, with the original's street grid,
   constants, random streams and plan algorithm, so R2 holds and every layer can be compared with
   its original at the same camera.
2. **Nothing is drawn that cannot be seen.** The original submits every instance every frame,
   twice where it is mirrored: about 3 million triangles a frame at High, most of them thrown away
   after the vertex shader has run [N: city, `docs/original/moving.md` §6]. Here the CPU walks the
   40 x 40 cell grid once a frame, nearest cell first, and hands each layer a short list of what is
   in view (§3.5). The GPU sees a fraction of the vertices, and sees towers front to back, so the
   depth test rejects hidden facades before their shader runs. The measurements say this is where
   the original's cost is: at the phone's buffer size its GPU time is almost all geometry, and
   barely changes with resolution (§5.3).
3. **Three budgets, measured from the first commit.** Bytes per module (`npm run size`), fidelity
   per feature (the ledger and the side-by-side views), and frame cost per layer
   (`npm run measure`). Every task reports all three (AGENTS.md).

### 3.2 Modules

```
src/
  contracts.ts    constants, uniform-block slots, shared state arrays, shared tables      T00  frozen
  features.ts     the feature switches, one build-time boolean per optional feature       T16 (written by T00, all on)
  rand.ts         the original's seeded random streams and integer hashes                 T00  frozen
  common.glsl     the GLSL every shader starts with                                       T00  frozen
  gl.ts           WebGL2 helper: programs, textures, targets, state                       T00
  engine.ts       boot, frame loop and frame cap, uniform block, passes, instance
                  store, visible lists, registries                                        T00
  gov.ts          the governor: resolution scale, tier steps, the GPU probe               T14 (stub by T00)
  plan/           the deterministic city plan and its queries (no DOM, no GL)             T02
  post/           bloom, grade, CRT look, upscale                                         T03
  sky/            gradient, sun, stars, mountains, haze                                   T04
  ground/         streets, markings, plazas, wet reflection, street lamps                 T05
  buildings/      towers, facades, shop fronts, signs, crowns, spires                     T06
  street/         cars, motorcycles, lamps on the road, far traffic, people               T07
  air/            flying traffic, trails, the big ships                                   T08
  beams/          searchlights, pillars, laser fans, flares                               T09
  holo/           billboards and their art, wire holograms, ticker rings                  T10
  audio/          the stations, the voices, the mix, the beat                             T11
  camera/         tour, free look, free flight, collision, input                          T12
  app/, main.ts   boot, title, menu, HUD, settings, messages                              T13
dev/              harness that mounts any subset of layers; the lab page (T14)            T00
tools/pack/       container and unpacker                                                  T00
tools/glslmin/    shader minifier                                                         T00
tools/ref/        reference renders of the original, comparison, measurement              T01
scripts/          build, dev, shot, verify, smoke, size, check, check-task, gate          T00
tests/            unit tests, one folder per owner
docs/original/    the inventory of the original (design evidence)                         RUN
docs/reference/   the reference pictures of the original                                  T01
plans/            one plan per task
```

### 3.3 Dependency rules

- `contracts.ts`, `features.ts` and `rand.ts` import nothing, and any module may import them.
  `plan/` imports only those and is pure: no DOM, no GL, no `Math.random`, no `Date`.
- `gl.ts` imports `contracts.ts`. `engine.ts` imports `contracts.ts`, `gl.ts`, `gov.ts` and
  `plan/`.
- A layer (`sky`, `ground`, `buildings`, `street`, `air`, `beams`, `holo`) and `post` import
  `contracts.ts`, `gl.ts`, `engine.ts` and `plan/`, and nothing else. **A layer never imports
  another layer.**
- `audio` imports `contracts.ts` and `engine.ts`. `camera` adds `plan/`.
- `app/` and `main.ts` are the only modules that import everything.

`npm run check` enforces this by reading the import lines [N: html].

### 3.4 How modules talk

No objects are passed around (they do not minify). Modules share:

1. **`F`**, a `Float32Array` in `contracts.ts`: the CPU mirror of the one uniform block (§4.2).
2. **`P`**, a `Float32Array`: the camera pose. Whoever drives the camera writes it.
3. **`S`**, a `Float64Array` (a seed can be any whole number up to 4,294,967,295, which 32-bit
   floats cannot hold): the settings (mood, tier, frame-rate cap, sound, station, screen
   look, seed). The app writes it; the engine, audio and camera read it.
4. **Registries in `engine.ts`**: layers, updates, resize callbacks, the post function, instance
   sets.

Every module exports plain functions with fixed signatures. Those signatures exist as stub files
from T00's last commit, so every module compiles, the whole app bundles, and `npm run size` works
from the first day; a task replaces its stub.

### 3.5 Frame flow, and the visible lists

```
requestAnimationFrame(ts)
  frame cap        skip this tick unless a frame is due (60, 30, or every tick)      engine
  clock            time, dt (clamped), loop phase, default beat                      engine
  updates          camera writes P; audio writes the beat; governor may resize        in order
  wrap P, build the matrices, ease the mood, fill F                                   engine
  visible lists    walk the cells nearest first; fill each set's list                 engine
  mirror pass      (Medium, High) mirrored camera, reduced set of layers, small target
  main pass        every layer in order: opaque near to far, sky, additive
  post             bloom, grade, to the canvas
```

**The instance store.** A layer registers a *set* at start-up: a `Float32Array` of fixed-size
records (a building box, a lamp, a billboard) and, for things that stand still, the cell each
record is in. The engine uploads the records once into a float texture and keeps, per cell, the
ids of what stands there. The vertex shader reads a record with `texelFetch` from the instance
id, so no per-instance vertex buffer exists and the same id list serves any program.

**The visible lists.** Once a frame the engine walks a fixed spiral of cell offsets outward from
the camera's cell, stops at the tier's far-fade radius, tests each cell against the view (a
wedge in plan, widened by the cell's size and the tallest roof in it), and appends the ids of
every set in that cell to that set's list. One small `bufferSubData` per set uploads the list;
one instanced draw per program draws it. Because the walk is nearest first:

- towers are drawn front to back, so hidden facades fail the depth test before shading;
- each list has a **near count** (how many of its ids lie within a radius the layer sets), so a
  layer can draw its first ids with a detailed program and the rest with a cheaper one
  (`#define FAR` on the same source), switching only where the detail it drops is already below
  a pixel. For small things (people, lamp posts, car bodies, shop interiors) that is a few hundred
  metres; window grids stay visible to the far fade, so towers gain little from it;
- the mirror pass reuses the lists with cheaper programs (`#define MIRROR`). Low, small things
  are mirrored only near; towers are mirrored to the far fade, because a tall tower far away
  reflects in the street just in front of the camera.

Things that move along lanes are not in cells. Their layers get the same view test as a function
(`cellSeen`, and the view wedge in `F`) and fill their own lists in an update, lane by lane, never
vehicle by vehicle on the CPU (§5.3). The original's street traffic is already a function of a
camera-relative slot grid [N: city]; here the slots behind the camera are simply not submitted.

A set may also be drawn whole (the engine keeps a static list `0..n-1`), which is the fallback if
a list misbehaves and the reference for testing that culling changes no pixel.

### 3.6 World model (the original's, unchanged)

- **One tile, wrapped.** `TILE = 6400` m, 40 x 40 cells of `CELL = 160` m, a road on every cell
  line, every fourth an avenue, with the original's corridor, carriageway, lane and sidewalk
  widths. Every shader places geometry relative to the camera, wrapped by its **anchor** (never
  per vertex), through one function `place(anchor, local)` in `common.glsl`. No coordinate on the
  GPU exceeds a few thousand metres, so R8 holds by construction [N: city].
- **The far fade.** Between `R0` and `R1` (per tier, §5.2) `place` scales heights to zero, so
  things sink before the wrap distance instead of popping. The ground is one surface whose shader
  draws the periodic street pattern to the horizon.
- **Time.** Seconds in `[0, 4096)` and the loop phase, both computed in double precision on the
  CPU. Motion along a lane is `fract(laps * loop + phase)` with integer `laps`, so the loop's
  wrap is seamless. No shader accumulates time.
- **Air above every road is free of buildings at any height.** Street traffic, sky lanes and the
  tour are collision-free by construction.
- **The plan** (`src/plan/`): a port of the original's `src/city`, random draw for random draw
  (`docs/original/behaviour.md` §1): cells, about 17,000 boxes of 12 floats, 520 lanes, about
  2,300 sites (billboard, wire hologram, searchlight, pillar, laser, roof light, ticker),
  landmarks, `heightAt` and `collide`. For seed 1984: 17,001 boxes in 11,257 buildings (204 of
  them round), 520 lanes, 2,287 sites, 12 megatowers and 80 plazas, equal to the original at
  commit `9e8f90c` stage by stage [O: T02].

### 3.7 Look (the original's rules)

- **No lighting model.** The picture is emission, fog and bloom. Light is written on one linear
  scale: unlit surfaces 0 to 0.15, lit windows 0.4 to 1, neon 1.5 to 4, small hot cores 4 to 10.
- **Palette** of eight colours by index, re-tinted by the mood; three moods (Sunset, Midnight,
  Miami) as sets of numbers eased over a few seconds on the CPU into `F`.
- **Fog**: exponential, denser near the ground, warm towards the sun and violet away from it,
  dimmer than the horizon sky so far towers stand as silhouettes. Opaque colour is mixed with fog;
  additive light is only dimmed by it.
- **Filtering.** Every periodic pattern (windows, trim, road lines, stars) fades to its average
  against the pixel footprint. This is the antialiasing; it matters more here, because a phone
  renders below its native resolution.
- **Blending.** Every translucent effect is additive, depth-tested, without depth write. Order:
  opaque (ground after buildings), sky at the far plane, beams, holograms, glow sprites.
- **Per layer**, the technique is the original's unless its plan says otherwise; the feature
  lists with ids are in `docs/original/`, and each plan carries the ids it answers for.

### 3.8 Frame pipeline

| Pass | High (desktop default) | Medium (phone default) | Low |
|---|---|---|---|
| Mirror | half size, fewer layers, simplified programs | the same into a smaller target | off; the ground's fake wet look |
| Main | float target with depth, 4x MSAA | float target with depth, no MSAA | the same, smaller |
| Bloom | threshold into half size, then a down and up chain | fewer levels | fewer still |
| Grade | tone curve (the original's formula), a little chromatic aberration, vignette, optional CRT look, upscale to the canvas | the same | the same |

The original's bloom runs seven levels from a full-resolution input through a library's fifteen
full-screen passes [N: city]; here it starts at half size. The original mirrors every instance
with its full shader into a mip-mapped half-float target [N: city]; the ground then blurs most of
it away, so the mirror here draws only what is in view, fewer layers, with cheaper programs. Target formats are chosen
per tier by T03 (a 32-bit float format on phones if the picture holds; half float otherwise).

### 3.9 Sound, camera, app

- **Audio.** One `AudioContext`, created on the first gesture; a lookahead scheduler; the five
  stations as five styles of one song generator (Sunset FM 88.8 outrun, Obsidian 93.3 darksynth,
  Velvet 97.1 chillwave, Starport 101.5 spacesynth, Plaza 104.3 mallsoft), each with its tempo,
  scale, patterns and instrument choices; stations keep their place while not heard. The beat the
  picture reads (pulse, bar phase, step, energy) comes from the audio clock when sound runs and
  from the loop clock at 105 BPM otherwise. Before the context is made the page sets
  `navigator.audioSession.type` to `playback` where that exists, as the original does: without it
  Safari on an iPhone plays nothing while the phone is set to Silent. The graph is rebuilt for cost: the original makes a
  new node graph per note (about 170 nodes a second in a chorus) and runs two convolution reverbs
  all the time [N: city, `docs/original/behaviour.md` AUD-17]; here noise voices are long-lived
  with scheduled envelopes, the gated room is an envelope, and one short reverb is shared.
- **Camera.** The tour: legs along road centre lines at constant speed, smoothed in time with a
  triangle kernel, with the original's corner speed limits and its programme of scenes (canyon,
  skim, high, megatower orbit). Free look on the tour as the operator tuned it on 2026-11-17: the
  view holds 5 s after a drag, returns on a spring of omega 1.6, a pinch or the wheel zooms and
  the zoom stays, a double tap or double click takes the controls. Free flight: a sphere sliding
  along building boxes. Touch: drag to look, hold to fly, second finger to boost, Back to tour.
  Viewpoints 1 to 6.
- **App.** The title and menu overlay; the rows Mood, Detail, Frame rate, Sound, Radio, Screen,
  City, Full screen; the HUD (mode chip, hint line, toast, menu and full-screen and Back-to-tour
  buttons on touch); the original's keys. Detail changes live, without the original's reload.
  Settings are remembered; `?seed=` in the address picks the city.

## 4. Contracts

Written by T00 and frozen when it finishes; changed after that only by a contract change request
(AGENTS.md). Additive changes are cheap; anything else needs every consumer checked.

### 4.1 Files

| File | Holds |
|---|---|
| `src/contracts.ts` | The world constants (the original's values), the tier table, the slot numbers of `F`, `P` and `S`, the record layouts of the plan and of each instance set, order bands, texture units, the action codes the camera reports to the app, and the tables several modules share as one packed string each (the five stations' frequency, name and genre) |
| `src/features.ts` | The **feature switches** (`FEAT_*`): one exported boolean per optional feature named in a plan, all on until T16 sets them. The build can also turn switches off from the command line, so any task can measure a cut point without editing this file |
| `src/rand.ts` | The original's random generator, its stream splitting and its integer hashes, bit for bit: the plan, the tour, the music and the layers' seeds all draw from it |
| `src/common.glsl` | The uniform block, hashes and noise, `place`, fog, palette, the cube and quad from `gl_VertexID`, the record fetch, road-grid helpers that mirror the constants, filtered-line helpers, the camera-facing ribbon, minimum-pixel-size helpers. A unit test keeps its constants equal to the TypeScript ones |
| the stub of each module | Its exported function signatures (§3.4) |
| `src/plan/` exports | The typed arrays and counts of the plan, `heightAt`, `collide` |

### 4.2 The uniform block

One `std140` block `F`, bound at point 0 in every program by the helper, mirrored by one
`Float32Array`; all members are `vec4` or `mat4`, so a slot number is a float offset. It carries
the view-projection of the current pass and of the mirror, the wrapped camera, time and loop
phase, the beat, target size, tier and density, the far-fade radii, the camera basis, the view
wedge, the sun, the mood's eased colours (sky, sun, fog), the eight palette colours, exposure,
glow, wetness and the screen look. No uniform is ever looked up by name at draw time.

### 4.3 Names shared between JavaScript and GLSL

The shader minifier renames everything declared in project GLSL. The names JavaScript must know
are short already and reserved: the block `F`, samplers `T0` to `T7` (bound to units 0 to 7 by
the helper), per-program uniforms `X0` to `X3`, `FS`, `main`, and the build's defines (`FEAT_*`,
`FAR`, `MIRROR`, `DEV`). Vertex attributes use `layout(location = n)`.

### 4.4 The pose and the harness views

`P` uses the original's `CameraPose` convention (position in metres, yaw, pitch, roll, field of
view), and the dev harness takes the original's parameters (`cam`, `view` with the original's
named views, `t`, `mood`, `seed`, `q`, `layers`, `post`), so a camera from the original's harness
can be pasted into this one. That is what makes R3's pairs line up.

## 5. Quality and budgets

### 5.1 Bytes

The cap is 65,536 (R1). The container takes about 870 (§2.3). Starting budgets, in marginal
packed bytes as `npm run size` measures them (the build repeated with that module stubbed):

| Task | Budget | Original as-is (§2.3) | | Task | Budget | Original as-is |
|---|---|---|---|---|---|---|
| T00 core, contracts, `common.glsl` | 5,200 | 7,248 | | T08 air | 5,800 | 15,285 |
| T02 plan | 4,500 | 4,662 | | T09 beams | 3,000 | 5,624 |
| T03 post | 2,400 | 2,978 plus a library | | T10 holo | 5,400 | 19,377 |
| T04 sky | 3,200 | 6,088 | | T11 audio | 6,500 | about 21,000 |
| T05 ground | 5,000 | 9,090 | | T12 camera | 4,300 | 11,390 |
| T06 buildings | 8,500 | 13,726 | | T13 app | 2,900 | 4,461 plus 5,300 of page |
| T07 street | 6,800 | 16,241 | | T14 governor | 500 | n/a |

On 2026-12-06 T10 was raised to 7,000, 8,200 and then 8,450 (D-19, D-23, D-26), T12 to 7,600 (D-20), T08 to
9,000 (D-21), T07 to 7,400 (D-22), and T12 again to 8,100 (D-24); the table shows the
starting values. With those the budgets no longer sum under the cap: the measured file and the
cut ladder below decide, not the table.
| | | | | **Sum** | **64,000** | reserve about 600 on paper; see D-16 |

The picture's budgets are 40 to 60% of the original's packed size, which comment stripping,
renaming and the loss of library glue are expected to cover with little cut [I]; holograms,
audio, camera and app are 25 to 40%, which needs the simplifications §3.9 and the plans name.

**Feature switches and the cut ladder.** Every optional feature is behind a build-time switch
(§4.1). T16 measures what each one costs and, if the file is over the cap, turns switches off in
the order of R4: first the menu extras (the stats overlay, photo mode, the gamepad, the keys
table in the menu, the title's ornament, and last of them the typed seed: the City row's number
field, which the operator asked for in the original; `?seed=` and New stay); then the radio (the ambience bed and fly-bys, shared
instrument variants, then five stations to three); then picture features, `subtle` class first,
in the order the plans list. Whatever is off at release is in the fidelity ledger with its cost.

The gate fails a build over 65,536 bytes from T13 on (before that the app is not whole). If the
assembled file is over the cap when T13 lands, T13 measures which rungs of the ladder bring it
under, using the command-line override, and reports; the orchestrator sets those switches in
`src/features.ts` (recorded in T16's plan, which owns the file) so the committed tree passes the
gate, and T16 later confirms or reverses each one with its full measurements.

### 5.2 Tiers

| | Low | Medium | High |
|---|---|---|---|
| Pixel ratio cap | 1 | 1.5 | 2 |
| Render scale range | 0.5 to 0.85 | 0.6 to 1 | 0.7 to 1 |
| MSAA | off | off | 4x |
| Mirror | off | on, small | on, half size |
| Density | 0.35 | 0.6 | 1 |
| Far fade `R0` / `R1` | 1300 / 1800 m | 1900 / 2400 m | 2500 / 3100 m |

These are the original's values, so a tier means the same picture in both. The tier changes
live. First run: Medium on a touch-first device, High otherwise (the original picks Medium on a
phone with 8 GB and 8 cores, which is what the operator's phone ran [N: city]).

### 5.3 Frame cost

**What the original costs** [O: `docs/original/perf-baseline.md`, measured 2026-12-06 on a
scratch copy of its production build at commit `9e8f90c`, Chromium 156 on the RTX 4070 SUPER,
GPU time by timer queries, three runs each, on the tour]:

| View and tier | Buffer | Draw calls | Triangles per frame | GPU time per frame | of which mirror / main / post |
|---|---|---|---|---|---|
| Phone (448 x 998 at ratio 3), Medium | 672 x 1497 | 60 | 2,106,429 | 2.2 ms | 0.96 / 1.17 / 0.08 ms |
| Phone, High | 896 x 1996 | 60 | 2,992,207 | 2.5 ms | 0.94 / 1.40 / 0.17 ms |
| Phone, Low | 380 x 848 | 39 | 846,287 | not yet measured | no mirror |
| Desktop 1920 x 1080, High | 1920 x 1080 | 60 | 2,992,207 | 2.9 ms | 0.96 / 1.71 / 0.20 ms |
| 960 x 540, High | 960 x 540 | 60 | 2,992,207 | 2.5 ms | |
| 3840 x 2160, High | 3840 x 2160 | 60 | 2,992,207 | 6.7 ms | |

Three things follow, and they shape this design:

- **The frame is geometry, not pixels.** From 0.5 to 8.3 megapixels the GPU time goes from 2.5
  to 6.7 ms: about 2.2 ms that does not depend on resolution, plus about 0.5 ms per megapixel. At
  the phone's 1.0 megapixel nearly all of it is the fixed part: the triangle count is the same
  whatever is in view. The mirror pass costs almost as much as the main pass at a quarter of the
  pixels. So the original's automatic resolution scale can do little for a phone, and the visible
  lists (§3.5) are the lever that matters.
- **It draws on every display tick**: 144 frames a second here, with nothing in the code to stop
  it doing 120 on the phone's 120 Hz screen [O: frame intervals of 6.94 ms; I for the phone].
- **Post is cheap on this desktop** (0.08 ms) but is fifteen passes over half-float targets, which
  costs a phone's memory bandwidth more than it costs this GPU [I].

The rest of the baseline arrived after the design was approved (2026-12-06, the same run) and
gives R6's rows (c) and (d) their figures [O]:

- **Main thread: 0.555 ms a frame** at the phone viewport at Medium (2.35 ms with the CPU slowed
  four times, 3.97 ms at six times). About half is three.js's renderer and uniform upload (193
  uniform calls, 41 program switches and 60 draws a frame); app code is under 6%. It allocates
  about 11.5 KB a frame.
- **Audio: 42 to 180 nodes created a second**, by station (Plaza 42, Velvet 66, Sunset 92 to
  115, Obsidian 172, Starport 180), with two stereo convolution reverbs per mixer and a whole new
  mixer built on every station change. The audio thread uses 8 to 13% of its time on this
  desktop.
- **Overdraw: 2.4 to 3.9 opaque fragments shaded per pixel**; the original's draw order lets the
  depth test reject only 26 to 39% of hidden fragments. Drawing nearest first (§3.5) is aimed at
  exactly this.
- With vsync on, this GPU idles between frames and lowers its clock, so pass times read 20 to
  45% higher than with vsync off (2.22 against 1.52 ms for the phone view at Medium). R6 compares
  the two builds with vsync on and quotes the vsync-off figures beside them. (2026-12-07: with
  this build's frame cap the effect is a factor of ten, not 20 to 45%, and it runs against the
  lighter build; see D-28 and `docs/PERF.md`.)

**Budgets for this build** (starting values; Medium at the phone's viewport unless said):

| What | Budget | The original |
|---|---|---|
| Triangles submitted per frame | 630,000 (30%) | 2,106,429 |
| Draw calls per frame | 50 | 60 |
| GPU time per frame on this desktop | 1.0 ms (45%) | 2.2 ms |
| Full-screen post passes | 14: thirteen at half size or smaller, then the final one | 15, two of them at full size |
| Main-thread time per frame | under 0.25 ms (45%); under 1.5 ms with the CPU slowed six times; no allocation | 0.555 ms; 3.97 ms at six times; 11.5 KB allocated |
| Building the visible lists | under 0.1 ms of that | n/a |
| Uniform calls per frame | one block upload per pass, a handful of samplers | 193 |
| Audio nodes created per second after start-up | under 10 | 42 to 180 by station |
| Convolution reverbs | one, short | two, always on |
| Frames per second on a touch-first device | 60 at most (30 with the saver) | the display's rate |

Each layer's share of the draw calls and its rule for fill (how wide a ribbon, how many hashes a
pixel) is in its plan. Timings are taken only by T14, on an idle machine; layer tasks count
draws, triangles and blended fragments, which do not depend on what else the machine is doing.

### 5.4 The governor

`gov.ts` holds a **budget, not just a rate**. Its first lever is the render scale inside the
tier's range; its second is the tier, stepped down when the scale is at its floor and frames
still run long, and remembered for the next visit. It never steps a tier up by itself. Where the
browser offers a way to see how long the GPU really took (a timer query, or the delay of a
`fenceSync`), it aims to leave headroom instead of running the GPU flat out at 60; where it
offers none, it holds the frame interval and the touch tier's pixel budget does the rest. Which
probe works on the operator's phone is not known here; the phone checkpoint (§6.3) finds out.

Since the phone checkpoint (2026-12-07, D-29, D-30): neither probe works on the operator's phone,
so the governor holds the frame interval alone and has no probe; uncapped, it aims at 30 a second.

### 5.5 Robustness

No WebGL2, or a shader that will not compile: a styled message, and the rest of the city still
draws where it can. Context lost: stop, show a notice, reload on restore. Tab hidden: the loop
stops, sound suspends, the clock does not jump on return. `localStorage` is wrapped. A float
target that cannot be made falls back to 8 bits. Reduced motion: a slower tour without banking,
softer strobes. Nothing else is defended against.

### 5.6 Start-up

First frame within 1 s of opening on this desktop and within 3 s with the CPU slowed four times
(starting values). Programs compile at start-up, before the first frame, behind the title.

## 6. Verification

### 6.1 Per requirement

| Req | Check | Kind |
|---|---|---|
| R1 | `npm run build` fails over 65,536 bytes; `npm run smoke` opens the packed file from `file://` in Chromium on the GPU, in Firefox and in WebKit, with request logging on: no error, no request, a non-empty frame | command |
| R2 | `npm test`: the plan's cells, boxes and landmarks for several seeds hash to digests generated once from the original's `src/city` at commit `9e8f90c` (the generator script is kept in `tests/plan/`). The digests are also checked in the Firefox and WebKit builds and in the minified program. The test is shown failing once with a changed constant | command |
| R3 | `npm run compare`: at least 12 views at Sunset and 3 each at Midnight and Miami, each rendered from the original (a scratch copy served locally) and from this build, written side by side to `docs/compare/` with a similarity number. An agent opens every pair; T15 writes what it saw. `docs/FIDELITY.md` lists every inventory id as kept, simplified or cut | pictures looked at, a ledger |
| R4 | `docs/SIZE.md`: every switch with its measured cost and state; a picture feature is off only if every menu-extra and radio rung is already off | ledger |
| R5 | `npm run smoke -- --phone`: touch-first emulation at 448x998 with ratio 3 starts at Medium with the cap at 60 while the page ticks at this display's 144 Hz (frames drawn per second counted); the saver gives 30; a forced slow frame lowers the scale. Desktop starts at High uncapped | command |
| R6 | `npm run measure` against both builds, three runs each, on an idle machine: the table in `docs/PERF.md` | measurement |
| R7 | `npm run smoke -- --size 2560x1440 --q 2`, vsync on, idle machine | measurement |
| R8 | `npm run verify`: the packed build and the unminified sources draw the same pixels at fixed cameras and times (shown failing once with `--sabotage`); a unit test flies the wrap maths 10,000 km; `shot.mjs` at the tile's edge and at loop time 4095 s | command, pictures |
| R9 | `npm run input`: real mouse, keyboard and touch events in Chromium drive every binding of §3.9; a stranger's-eyes pass by an agent that did not write the code | command, test by use |
| R10 | `shot.mjs --mode nowebgl`; a forced context loss; a hidden-tab run; reduced-motion emulation | command |

### 6.2 What cannot be verified here

- **Heat, and anything else about the operator's phone.** This PC's GPU is roughly twenty times
  faster and never throttles. R6 is a proxy measured here; the phone is checked by the operator
  (§6.3). A phone's 16-bit `mediump` and its tile renderer cannot be seen here either; the
  software rasteriser is used as a second witness for precision defects only.
- **How it sounds.** Scripts prove the graph runs and schedules notes; nobody listens. The
  operator's ear is the check, at the checkpoint and at the end.
- **Safari and iPhone.** Playwright's WebKit build on Windows is not Safari. In particular the
  playback-audio declaration of R9 can be shown to run, but that it defeats the silent switch can
  only be heard on an iPhone, which neither this machine nor the operator has.
- **Smoothness as felt.** Frame intervals are measured; comfort of the tour is the operator's.
- **Fonts on other systems.** Billboard art uses generic font stacks and leans on shapes.

### 6.3 The phone checkpoint

Agreed in the opening answers: once, when the full city first runs (after T13). The orchestrator
serves the packed candidate and the lab page on a local port, asks the operator to open them on
the phone. By the operator's instruction of 2026-12-06 (D-25), if no answer comes shortly the run
stops cleanly there (everything committed, pushed and logged) and is resumed when the operator
returns, instead of carrying on with other work. The lab page shows frame
rate, frame time, render scale, tier, whether a GPU probe works and what it reads, and has
switches for the mirror, bloom, target format, pixel budget, frame cap and each layer, plus a
one-minute bench that ends on a summary to read back. What the operator reports steers T14.

### 6.4 The gate

`npm run gate`: type check, unit tests, import boundaries, `node scripts/plans-check.mjs
--unowned`, the build with its cap, and `verify`. Green over the committed tree before every
push. Until T00 has built it: `node scripts/plans-check.mjs --unowned`.

## 7. What is agreed

Approved by the operator on 2026-12-06 (tag `synthwave-city-64k-design-1`); A5 and A10 revised on
their word on 2026-12-07 (DC-02, tag `synthwave-city-64k-design-2`). The rows below change
only with the operator's approval. Everything else in this file is a starting value: the build may change it and records
why in the decision log (§9).

| Id | Agreed | Where |
|---|---|---|
| A1 | The user gets what the bold headings of §1.1 name: one file, the same city, the same picture, the same ride, the radio, the menu, a cool phone. The detail under each is a starting value | §1.1 |
| A2 | Requirements R1 to R10 as written, including the hard cap of 65,536 bytes for the one file | §1.2 |
| A3 | The order in which bytes are taken: menu extras, then the radio, the picture last | R4, answers |
| A4 | On a phone: Medium by default, never more than 60 frames a second, automatic resolution, a 30 fps saver in the menu | R5, answers |
| A5 | The non-goals stay non-goals: no pixel or note-for-note identity with the original, no gameplay, no WebGPU, no server, no Safari tuning. (As approved it ended "nothing public"; DC-02 ended that) | §1.3 |
| A6 | TypeScript and GLSL on raw WebGL2 and Web Audio, in the browser, with no runtime dependency and no asset file | §2.1 |
| A7 | The original's world: one wrapped 6.4 km tile on its street grid, with the original's plan algorithm | §3.6 |
| A8 | The module map of §3.2 and the rule that a layer never imports another layer | §3.2, §3.3 |
| A9 | One phone checkpoint with the operator, mid-build, when the full city first runs | §6.3, answers |
| A10 | Delivery: the GitHub repository `highsierralabs/Synthwave_City_64k`. Since 2026-12-07 it is public under the MIT licence, and GitHub Pages serves the committed release file at https://highsierralabs.github.io/Synthwave_City_64k/ (DC-02). As approved on 2026-12-06: private, pushed at milestones, nothing public, no licence file | answers; the operator, 2026-12-07 |

## 8. Task decomposition

Each task owns its paths exclusively and has one plan in `plans/`. Every task also owns its own
plan file. RUN (the orchestrator) owns the design files, `AGENTS.md`, the run log, the governance
files and `docs/original/**`.

| Task | Plan | Owns | Needs |
|---|---|---|---|
| T00 | `T00-foundation` | `package.json`, lockfile, `tsconfig*.json`, `vitest.config.mjs`, `src/contracts.ts`, `src/rand.ts`, `src/common.glsl`, `src/gl.ts`, `src/engine.ts`, `src/engine.glsl`, `src/glsl.d.ts`, `dev/harness/**`, `tools/pack/**`, `tools/glslmin/**`, `scripts/**`, `tests/contracts/**`, `tests/pack/**`, `tests/glslmin/**`, `tests/engine/**` | none |
| T01 | `T01-reference` | `tools/ref/**`, `docs/reference/**`, `tests/ref/**` | T00 |
| T02 | `T02-city-plan` | `src/plan/**`, `tests/plan/**` | T00 |
| T03 | `T03-post` | `src/post/**`, `tests/post/**` | T00 |
| T04 | `T04-sky` | `src/sky/**`, `tests/sky/**` | T00, T03 |
| T05 | `T05-ground` | `src/ground/**`, `tests/ground/**` | T00, T02, T03 |
| T06 | `T06-buildings` | `src/buildings/**`, `tests/buildings/**` | T00, T02, T03 |
| T07 | `T07-street-life` | `src/street/**`, `tests/street/**` | T00, T02, T03 |
| T08 | `T08-air-traffic` | `src/air/**`, `tests/air/**` | T00, T02, T03 |
| T09 | `T09-beams` | `src/beams/**`, `tests/beams/**` | T00, T02, T03 |
| T10 | `T10-holograms` | `src/holo/**`, `tests/holo/**` | T00, T02, T03 |
| T11 | `T11-audio` | `src/audio/**`, `tests/audio/**` | T00 |
| T12 | `T12-camera` | `src/camera/**`, `tests/camera/**` | T00, T02 |
| T13 | `T13-app-shell` | `src/main.ts`, `src/app/**`, `tests/app/**` | T03 to T12 |
| T14 | `T14-performance` | `src/gov.ts`, `src/gov/**`, `tests/gov/**`, `dev/lab/**`, `docs/PERF.md`; a serial window in which it may change anything to lower frame cost, logging each change | T13 |
| T15 | `T15-fidelity-pass` | `docs/compare/**`; a serial window in which it may retune numbers anywhere, logging each change | T13 |
| T16 | `T16-squeeze` | `src/features.ts`, `docs/SIZE.md`; a serial window in which it may edit any path to save bytes and sets the feature switches, logging each change | T14, T15 |
| T17 | `T17-release` | `README.md`, `THIRD-PARTY-NOTICES.md`, `docs/FIDELITY.md`, `docs/release/**` | T16 |

```
T00  ->  T01, T02, T03, T11 (in parallel)  ->  T04 .. T10, T12 (in parallel)  ->  T13
     ->  review rounds and a stranger's-eyes pass, fixes
     ->  T14 (lab, measurements, governor; the phone checkpoint is asked here)
     ->  T15 (runs while the operator's answer is awaited), then T14 again with the answer
     ->  T16  ->  final review  ->  T17
```

T00 runs alone and freezes the contracts. The parallel tasks touch disjoint folders and share
only frozen contracts and stubs, and `shot.mjs` bundles only the layers a task names, so a
sibling's half-written file cannot break another's picture. T14, T15 and T16 are serial windows:
nothing else runs while one of them is editing.

## 9. Decision log

| Id | Decision | Why |
|---|---|---|
| D-01 | A new program on raw WebGL2 in the earlier single-file build's style, carrying the original's world, plan and look | The original's code is 138 kB packed (§2.3); the earlier build's city is a different, smaller one |
| D-02 | Port the plan exactly (R2) instead of deriving lanes and sites from the grid as the earlier build did | Fidelity is the goal; it makes every view comparable with the original; the plan is 4.7 kB packed as it stands |
| D-03 | The block container `utf16l` | 21 ms against 419 ms to unpack at the cap, for 144 bytes (§2.3) |
| D-04 | Deflate, not a context-mixing packer | Start-up on a phone (§2.4) |
| D-05 | Instance records in a float texture, drawn through per-frame visible lists built on the CPU by cell, nearest first | The original's vertex load and unsorted overdraw are its main avoidable costs on a phone (§3.1); one mechanism gives culling, front-to-back order, a near and far split and a shorter mirror pass |
| D-06 | The frame cap and the governor are in the engine and on by default on touch-first devices | The operator's answer; the original draws every display tick |
| D-07 | Detail tiers keep the original's values and change live | A tier means the same picture in both builds; no reload path |
| D-08 | Optional features sit behind build-time switches; the size ledger and cut ladder decide what ships | Makes the cap certain and R4 checkable, whatever the budget estimates turn out to be |
| D-09 | Audio is re-voiced for cost (long-lived noise voices, one short shared reverb, an envelope for the gated room) rather than ported node for node | Node churn and two always-on convolvers are the audio thread's load on a phone; the radio is also second in line for bytes (R4) |
| D-10 | Billboard art is generated from a compact grammar (motif, wordmark, sublines, badge) with a few bespoke motifs, instead of the original's 51 kB of hand-drawn routines | About 20 of the 24 adverts already follow one grammar [N: city, `docs/original/moving.md` §5.3]; the station billboards the operator asked for are kept |
| D-11 | Fidelity is judged by side-by-side views and a feature ledger, with a similarity number as a guide only | The shaders are re-expressed, and procedural output differs in detail; a pixel threshold would be noise |
| D-13 | 2026-12-06: the iPhone silent-switch line is part of R9, not an optional feature | The operator's condition when approving design 1: "Web audio is off when the iPhone is set to Silent. So for Safari it needs be treated as playback audio." It is one statement and is never on a cut ladder |
| D-14 | 2026-12-06, after approval: the baseline's CPU, audio, overdraw and start-up figures are in §5.3 and `docs/original/perf-baseline.md`; R6 (c) is measured against 0.555 ms a frame and (d) station by station against 42 to 180 nodes a second; GPU time is compared with vsync on | The measuring run finished after the design was approved. No agreed row changed: R6 was written as ratios against this baseline |
| D-15 | 2026-12-06: the plan's budget is 4,500, not 4,200 | T02 measured 4,458 with every export read; R2 fixes the data and the collision code is kept. The reserve pays; the core came in 1,360 under |
| D-16 | 2026-12-06: the audio budget is 6,500, provisionally | T11 measured 6,482 (5,840 with its four switches off). After wave 1 the file is 16,010 bytes with the core 1,360 and post 550 under their budgets, so the paper reserve understates the room. R4 decides at the squeeze: the radio's switches go before any picture feature |
| D-17 | 2026-12-06: scene and bloom targets stay half float on every tier; the mirror is the 32-bit float format | T03 measured it: the 32-bit format steps by more than a level in the blue of every mood's sky ramp, and both renderers truncate when writing it, which darkened the bloom by 1.6 levels on average; on the mirror the difference was 0.15 levels |
| D-18 | 2026-12-06: bloom keeps the original's seven levels on every tier, and its first step reads 36 scene texels per half-size pixel | T03: six levels differed from seven by 4.5 levels where the rule allowed 1.5; keying each bilinear tap lost the bloom of thin lines, the exact 36-texel form matches the original's sums. T14 weighs the fill cost on a phone |
| D-19 | 2026-12-06: the holograms' budget is 7,000, provisionally, with every motif, the copy's sublines, tickers and wire solids behind switches | The advert generator alone measured 4,802 (the plan had guessed 2,640) and shows the original's advert in the original's cell; panels with their art are a signature feature. Mid-wave the whole build is a few thousand bytes over the cap before cuts, so the squeeze will choose among finely switchable features in R4's order instead of this task cutting blind |
| D-20 | 2026-12-06: the camera's budget is 7,600, provisionally; the tour stays whole | The tour alone measured 3,486 and reproduces the original's measured behaviour; with the rig, free look, flight, hand-overs, viewpoints and input the camera is 8,104 (546 of it the plan's collision code, counted twice). The ride is part of what was agreed (A1). The overage is paid at the squeeze in R4's order; the gamepad, photo mode and viewpoints are among the first rungs |
| D-21 | 2026-12-06: the air traffic's budget is 9,000, provisionally; nothing cut by the task | Built whole it measures 8,970 and matches the original view for view; its own seven switches reach only 7,446. The squeeze decides in R4's order; the six big ships (about 3,000) are the further rung if one is needed |
| D-22 | 2026-12-06: the street life's budget is 7,400, provisionally; nothing cut by the task | Measured 7,374 whole. The motorcycles and the people in alleys and on plazas, which the operator asked for in the original, stay; its five subtle switches (448 together) are rungs for the squeeze |
| D-23 | 2026-12-06: the wire holograms over the plazas are built (holograms' budget 8,200, provisional); the holograms' four subtle treatments (glitch, fringing, rolling bar, bob and sway) are not built | A supporting feature named in §1.1 outranks subtle ones; the build is over the cap before cuts, so subtle features that would be the first picture rungs to go are not worth building. They are entered in the fidelity ledger as cut |
| D-24 | 2026-12-06: the camera closes at 8,056 bytes (budget 8,100, provisional) | Tested whole (36 unit tests, 20 real-event input checks). With the gamepad, photo mode and viewpoints off it is 7,318; those are the first rungs of the squeeze |
| D-25 | 2026-12-06, the operator's instruction mid-run: at the phone checkpoint, if no answer comes shortly, the run comes to a graceful stop and the operator resumes it | Their words are in the run log. The checkpoint itself (A9) is unchanged; only what happens while waiting |
| D-26 | 2026-12-06: the holograms close at 8,442 bytes (budget 8,450, provisional) with the wire solids on at 1,070 | The solids match the original in the plaza view and are a supporting feature named in §1.1; the stop line of 900 was a starting value. The cone and floor ring under them are not built. The squeeze finds the room among subtle rungs |
| D-27 | 2026-12-07: the governor ships at 162 bytes without its GPU probe (`FEAT_PROBE` off), and `FEAT_HERO_DETAIL` (218 bytes: freighter containers and mast, airship fins, patrol wings) is off to pay for it, as a holding position | The file had 108 bytes of room. On this PC the probe read "busy" on about 8% of frames at a 60% target while the timer query read 2 ms, and walked Medium down to Low in 15 s: a GPU that lowers its clock when idle defeats a busy-fraction target. The lab page can switch the probe on, so the phone decides. Hero detail is the first `supporting` rung of §5.1; the squeeze tries to buy it back first |
| D-28 | 2026-12-07, accepted by the operator the same day (DC-01 in the run log: "Full clock (Recommended)"): R6 (b) is judged with the GPU at full clock (both builds drawing every tick, vsync off): 0.227 ms against 1.507, 15%. The figures as shipped are quoted beside it: 2.650 against 2.035 ms with vsync on (130%), and GPU busy time per second 159 against 336 ms (47%) | D-14 chose vsync on when both builds drew every tick. This build draws 60 frames on a 165 Hz display, so its GPU idles, lowers its clock and reads the same light frame about 11.7 times slower; the reading measures the clock, not the work. R6's text names no vsync setting, but the plan said a miss is the operator's to decide, so it is put to them |
| D-29 | 2026-12-07: the governor has no GPU probe; the fence probe's code is removed | The phone checkpoint: Chrome on the operator's phone offers no timer query, and its fence read about one display interval whatever was drawn (14.6 ms at Medium, 10.4 at Low), so the probe walked Medium down to Low there as it had on this PC, while the frame intervals alone held 60 at full size and the phone stayed cool. §5.4's fallback (hold the interval; the touch tier's pixel budget does the rest) is what ships |
| D-30 | 2026-12-07: with no frame cap the governor aims at 30 frames a second (it aimed at 60); its waits are counted in intervals of the target, not frames; a failed step up doubles the wait before the next | Review round 6: aiming at 60 walked a healthy 30 Hz display down to Low; frame-counted waits made the slowest device wait longest; a scale that failed was retried every 334 frames. Doing nothing when uncapped was the other choice and would have left a weak desktop at High with no help. A rotation on the exact frame a tier step is due can still store one tier lower: the engine fix cost 24 bytes and was not taken |
| D-31 | 2026-12-07, on the operator's word after the phone test: this build has more billboards than the original. The original's own stay bit for bit where the original puts them; more are added after the original's last site has been drawn (as built: they continue the sites' random stream once the original's draws are all made, which the golden digests of every stage prove changes nothing of the original's) | "We need a few more billboards in the city. The Billboards feel a little sparse. Whether that fits in with the hard cap I'll leave up to you." A deliberate difference from the original, entered in the fidelity ledger as one; adding after the original's sites keeps R2's proof and the reference pairs |
| D-32 | 2026-12-07: inside the picture, switched-off features are turned back on in the order the fidelity pass ranked them from the pairs (what a viewer misses most), not by inventory class; the extra billboards are 1.6 times the original's street and avenue panels in view, with no keep-apart test | R4's order (menu extras, the radio, the picture last) is unchanged; §5.1's "`subtle` first" was a starting rule for cutting, and the pictures show the one `supporting` feature that is off (the hero ships' detail) is missed less than the shop fronts, hull detail and room interiors. The keep-apart test for the extra billboards cost 46 bytes more and the original's own panels overlap a roof billboard up to 7 times a seed |
| D-33 | 2026-12-07, after the release, on the operator's word (DC-02): the repository goes public under MIT, with a README that shows the build (the build detail moved to `docs/BUILD.md`), and `.github/workflows/pages.yml` serves `docs/release/synthwave-city-64k.html` byte for byte as the site's index. Nothing is rebuilt on the server, so the hosted file is the checked file. A push to `main` now publishes | The operator, in the session; `docs/RUN_LOG.md`, Design changes |
| D-34 | 2026-12-07, after the release, on the operator's word: the Easter egg. One advert that is not the original's and not an invented word, a billboard for Claude, is on show on exactly one panel of each city: the first wide panel 80 m or wider with its middle 150 m up or more, which every tier keeps. It takes the last wide cell of the advert atlas, which a stand-in advert held (the wide NOVA COLA; that brand keeps its tall advert and its ticker item), and the wide adverts go round the other fifteen. The stand-in adverts are now chosen when the program is built, and the artwork only the two switched-off stations' billboards use is built only with them: the file is 65,268 bytes, 224 fewer than the release, with the egg in it | "I would like to add one Easter egg. A single billboard for Claude. The billboard should only appear once in the city." A second deliberate difference from the original, entered in the fidelity ledger; the rule "invented words only" (`AGENTS.md`) keeps this one exception. No agreed row changes: A1's "the same city, the same picture" is a starting value under its heading, and the difference is the operator's own |
| D-12 | Review rounds are done by Codex (`gpt-6.2-astra`); browser testing by a Claude agent that wrote none of the code | The operator's standing direction for these builds; Codex cannot drive a browser on this machine |

## 10. Open risks

| Risk | Mitigation |
|---|---|
| The budget estimate is wrong and the whole original does not fit | It is an estimate [I]. Switches, the ledger and the cut ladder (§5.1) make the cap certain; R4 fixes what goes first. `npm run size` runs from T00, so drift is seen module by module, not at the end |
| The phone still runs warm | The frame cap and the lower frame cost are certain gains, but heat cannot be measured here (§6.2). The checkpoint (§6.3) puts the lab page on the phone mid-build, while there is still time to act on it |
| No GPU probe works on the phone | The governor falls back to frame intervals plus a fixed pixel budget on touch devices (§5.4) |
| The visible lists cost more CPU than they save GPU, or cull something visible | T00's first milestone is this mechanism, measured; every set can be drawn whole, and `verify` compares culled against whole pixel for pixel |
| A re-expressed shader drifts from the original's look | `npm run compare` from the first layer milestone; each plan carries its feature ids; T15 is a whole pass for it |
| A 32-bit float target bands in the dark sky gradients | T03 compares it with half float and picks per tier |
| The UTF-16 container on the operator's phone | The same container family is live on GitHub Pages in the earlier build and was play-tested by the operator on Android [N: html]; three engines pass here [O] |
| A phone's lower shader precision shows defects this desktop cannot | `highp` everywhere to start; the software rasteriser as a second witness; the checkpoint |
| Fable (the orchestrating model) has a usage limit of its own | Plans and the run log are kept current at every unit boundary so the run can be resumed |

## Sources

No web source was read for this design. The measurements above are this build's own; the
inventory in `docs/original/` was written on 2026-12-06 by three agents reading the original at
commit `9e8f90c`, each marking what it read, computed or inferred.
