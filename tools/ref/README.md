# tools/ref: the original as a yardstick

Task T01's tools. They put the original (Synthwave City at commit `9e8f90c`) beside this build and
measure what either costs per frame. Standard library plus Playwright, which the build already
has. Nothing here ships.

| Command | What it does |
|---|---|
| `npm run ref:setup` | Makes the scratch copy of the original in `.tmp/ref/original` and builds it twice |
| `npm run ref:shots` | Renders the reference pictures into `docs/reference/` |
| `npm run compare` | Writes the original and this build side by side, with a similarity number |
| `npm run measure` | Frame cost of any page: counts, passes, GPU and CPU time, start-up, audio, overdraw |

## The original, and the servers

The original's own folder is only read: `ref:setup` takes the tree at `9e8f90c` with
`git archive` (unpacked by `untar.mjs`, so no tar program is needed), runs
`npm ci --ignore-scripts` in the copy, builds its production site (`dist/`, what
`measure --original` serves) and its dev harness as a static build (`dist-harness/dev/`, what
`ref:shots` and `compare` render, written by a config file the setup adds to the copy). It takes
seconds with a warm npm cache. Run again, it says the copy is there and does nothing; `--force`
remakes it. The original's repository is found as the sibling folder `../Synthwave_City`, or
`SC_ORIGINAL`.

A command that needs the original serves the copy itself on `127.0.0.1`, at the first free port
from 5231 to 5239, and closes the server when it ends (the server lives inside the command's own
process). Several commands can run at once, one port each. If a crash ever leaves something
listening there, `npm run ref:setup -- --stop` stops it.

## ref:shots

```
npm run ref:shots                        every view of views.json into docs/reference/
npm run ref:shots -- --view street,top   some views
npm run ref:shots -- --out shots/T01     somewhere else
npm run ref:shots -- --cams              the original's named cameras at seed 1984, as numbers
```

Each picture is the original's harness at the view's camera, frozen time, mood, tier and size,
in Chromium on the GPU at device scale 1. The command fails if the renderer is not a hardware GPU,
if the page reports an error, or if a picture is nearly black. Pictures are re-encoded losslessly
(`png-out.mjs`, about 4% smaller than Chromium's).

The original's grade adds grain seeded by its frame counter (`frame % 251`), so a picture used to
depend on how many frames had been drawn before it was taken. `ref:shots` stops the original's
loop and draws with the frozen clock until the last frame drawn is 0 mod 251. With that, two full
runs differ by at most two pixels by one level per picture.

**The view list** is `views.json`, the contract of R3. Every camera is explicit numbers, never a
view name: this build's named views come from this build's plan, which is not the original's
until T02 lands, so a name would give two different cameras. To add a view, add a line (name,
camera, and any of `t`, `mood`, `q`, `seed`, `phone`), run `npm run ref:shots -- --view <name>`,
open the picture, and describe it in `docs/reference/README.md`.

## compare

```
npm run compare                                  every view, whole city, into shots/compare/
npm run compare -- --view street                 one view
npm run compare -- --view street --layers street       a layer alone on both sides (no post)
npm run compare -- --view street --layers sky,ground,post   several, with post
npm run compare -- --phone                       448 x 998 at Medium
npm run compare -- --q medium --mood miami --t 12 --size 960x540   override the view
npm run compare -- --out docs/compare            where T15 keeps its pairs
npm run compare -- --live                        render the original now instead of reading docs/reference
npm run compare -- --self low                    the original against itself at another tier
```

**Layer tasks** (T04 to T10) run `npm run compare -- --view <view> --layers <yours>` and then the
same with their neighbours (`--layers sky,ground,<yours>,post`). `--layers` takes this build's
names (`sky ground buildings street air beams holo post`) and maps them to the original's
(`streetlife`, `airtraffic`, `holograms`). Without `post` in the list both sides run without post;
with it, both run with it. Only the whole city at a view's own settings reads the stored
reference picture; anything else renders the original live, which needs `npm run ref:setup` once.

This build's side is the dev harness bundled the way `scripts/shot.mjs` bundles it, with the
layers asked for (all of them by default), opened from `file://`, driven with the view's numbers
through `cam=`, `t=`, `q=` (0, 1, 2), `mood=` (0, 1, 2) and `seed=`.

Each pair is written as one PNG: a caption line on top, then the original on the left and this
build on the right, or, when two side by side would be wider than 1920 pixels (any desktop view),
the original above and this build below. The caption names the view, mood, tier, time, size,
layers, which side is which, and the similarity. Pairs are at most 1920 pixels wide so they are
seen unscaled.

### The similarity number: a guide only

Both pictures are reduced to 1/8 size with a box filter in linear light, each reduced pixel is
taken to OKLab (where black to white is a distance of 1), and the number is
`100 x (1 - mean(min(1, distance)))`. Identical pictures give 100; a white picture against the
same with half of it black gives 50 (`tests/ref/similarity.test.mjs`).

What it does and does not say (measured on the original, street, high and plaza views, one layer
left out at a time, 2026-12-06):

| Left out | street | high | plaza |
|---|---|---|---|
| nothing (rendered twice) | 100.0 | 100.0 | 100.0 |
| sky | 99.3 | 91.5 | 97.7 |
| ground | 94.9 | 99.7 | 97.7 |
| buildings | 87.7 | 92.9 | 89.1 |
| street life | 97.8 | 99.8 | 99.5 |
| air traffic | 99.8 | 98.8 | 99.1 |
| beams | 100.0 | 95.4 | 96.7 |
| holograms | 100.0 | 99.0 | 97.0 |

It follows large areas of colour and light. A missing thin feature (a beam, a craft, a sign)
moves it by a point or less, and a layer that is not in view does not move it at all. The original
at High against itself at Medium scored 96.4 at `street`, mostly from different traffic. So: a
low number means look; a high number does not mean the picture is right. Look at every pair.

## measure

```
npm run measure -- --original --view P --q medium            the original's production build
npm run measure -- --file dist/synthwave-city-64k.html --view P --q medium   this build, from file://
npm run measure -- --url "http://127.0.0.1:5232/x.html?q={q}" any page
```

Options: `--view P|D|S|T|Q|U` (P is 448 x 998 at ratio 3 with touch emulation, the phone; D is
1920 x 1080), `--q low|medium|high`, `--query` (default `q={q}&autostart=1`; `{q}` is the tier's
name, `{qn}` its index), `--runs n` (default 3), `--seconds n` (default 10), `--skip n` (default
5), `--cpu n` (also with the CPU slowed n times), `--vsync-off` (GPU also with vsync off), `--only
frame,gpu,cpu,startup,audio,overdraw` (default the first four), `--audio-seconds`, `--stations`,
`--station-key`, `--enter` (the button that starts the sound; default `#enter`, else the middle of
the page), `--json path` (default `.tmp/ref/measure-<time>.json`). Every run is a fresh browser
with a throwaway profile; the page under test is wrapped from an init script
(`measure/glwrap.js`, `measure/audiowrap.js`), so it needs no hook of its own. It is ready when it
sets `__SC_READY` or `__READY`, or after 30 frames that drew, or after 15 s.

What each part reports:

- **frame**: per frame, draws, instances, triangles (primitive count times instances), programs
  used, program switches, uniform calls, framebuffer binds, clears, blits, mipmap generations,
  bytes uploaded; and the passes of one frame with each target's size and format. These are
  counts: exact, and the same on a busy machine. The line says whether every counter was the same
  in every frame.
- **gpu**: a `TIME_ELAPSED` timer query per pass (from one draw-framebuffer bind to the next), the
  whole frame, and the frame interval. Only where `EXT_disjoint_timer_query_webgl2` exists
  (Chromium on this desktop).
- **cpu**: main-thread task and script time per frame drawn, from CDP `Performance.getMetrics`
  deltas; frames drawn per second; heap rise in MB per second (the sum of the heap's rising edges,
  a lower bound on allocation). Run without the GL wrapper. "Per frame" divides by frames drawn
  (display ticks in which the page made a draw call), so a page capped at 60 on this 144 Hz display
  is not flattered.
- **startup**: navigation to the first draw to the canvas, to the page's ready flag, programs
  linked, bytes transferred (gzipped as served; a `file://` page reports its file).
- **audio**: after a real click, audio nodes created per second (wrapped `create*` methods and
  constructors), nodes alive and the audio thread's render capacity (CDP `WebAudio`), and the heavy
  nodes made (convolvers with their length, compressors, wave shapers, delays).
- **overdraw**: every fragment shader rewritten to count fragments that pass the depth test
  (opaque draws and blended draws counted apart), one frame read back per pass.

**Timings depend on the machine.** Each timing is the median of the runs' medians with its range,
and a `WARNING: runs disagree by N%` is printed when a case's runs differ by more than a tenth.
Only a run on an idle machine gives figures to quote (T14 does that). With vsync on, this GPU
idles between frames and reads 20 to 45% slower per pass than with vsync off; R6 compares with
vsync on (`docs/original/perf-baseline.md` section 4).

### Against the baseline

Run on 2026-12-06 with sibling tasks using the GPU and CPU, `npm run measure -- --original --view
P --q medium --cpu 4` reproduced `docs/original/perf-baseline.md`:

| | baseline | this tool |
|---|---|---|
| draws, instances, triangles | 60, 134,396, 2,106,429 | 60, 134,396, 2,106,429 |
| programs, switches, uniform calls | 25, 41, 193 | 25, 41, 193 |
| mirror pass, scene pass | 336 x 748: 19 draws, 1,019,656 triangles; 672 x 1497: 26 draws, 1,086,758 | the same |
| GPU per frame (vsync on) | 2.220 [2.207..2.350] ms | 2.215 [2.088..2.275] ms |
| of which mirror / scene | 0.957 / 1.173 ms | 0.946 / 1.169 ms |
| main thread per frame, 1x / 4x | 0.555 / 2.346 ms | 0.594 / 2.314 ms (runs disagreed: 20% and 48%) |
| heap rise | 1.6 to 1.7 MB/s | 1.72 MB/s |
| first canvas draw, 1x / 4x | 1809 / 2491 ms | 1810 / 2738 ms; 278.8 KB transferred in both |
| audio, Sunset from the start | 92 to 93 nodes/s, render capacity 0.10 to 0.11 | 92.3 nodes/s, 0.109 (one run) |
| overdraw, scene / mirror, opaque mean | 2.61 to 3.86 / 1.6 to 3.1 on the tour | 3.86 / 2.30 (one sample) |

Measured differently from the design phase's scripts: CPU time per frame divides by frames drawn,
not display ticks (the same for the original, which draws on every tick: 1162 of 1162 in one
run); each run is a new browser with a new context rather than a persistent profile; read-outs
of the original's `window.__sc` (render scale, its own draw count) are gone, since the
production page has no such object and this build has none either. Not carried over: the CPU
profile grouped by module and the allocation profiler (`cpu.mjs --profile`, `alloc.mjs`), the
size-sweep fit (`fit.mjs`) and the per-layer GPU runs, which needed a `refl=0` switch added to the
original's harness.

### For T14

```
npm run measure -- --original --view P --q medium --cpu 6 --vsync-off --json docs/...   the original
npm run measure -- --file dist/synthwave-city-64k.html --view P --q medium --cpu 6 --vsync-off
npm run measure -- --original --only audio --stations 5      node rates station by station
```

This build's file must understand the query it is given: by default `?q=<name>&autostart=1`
(T13's plan names `?q=` and `?autostart=1`). If T13 takes the tier as a number, pass
`--query "q={qn}&autostart=1"`. For audio, pass the start button with `--enter "<selector>"`.
