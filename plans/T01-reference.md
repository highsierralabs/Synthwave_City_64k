---
id: T01-reference
title: The original as a yardstick
status: done
depends_on: [T00]
owns: [tools/ref/**, docs/reference/**, tests/ref/**, plans/T01-reference.md]
reads: [architecture.md, AGENTS.md, docs/original/**, scripts/lib/**]
budget: 0
updated: 2026-12-06
---

# T01: the original as a yardstick

## 1. Purpose

After this task anyone can put the original and this build side by side with one command, and can
measure what either of them costs per frame. Three things exist that did not: the **reference
pictures** (the original rendered at a fixed set of views, in the repository); `npm run compare`,
which renders the same views from this build and writes each pair side by side with a similarity
number; and `npm run measure`, which reports draw calls, triangles, passes, main-thread CPU time
and GPU time per frame for any page, so R6 can be checked against the baseline in
`docs/original/perf-baseline.md`.

## 2. Context and orientation

- R3 and R6 of `architecture.md`, §6.1 (how each is verified) and D-11 (pairs looked at; the
  number is a guide). `plans/README.md` has the loop every layer task runs, which calls this
  task's commands.
- The original is at `C:\highsierralabs\Synthwave_City`, read-only. Its `Agents.md` says how its
  dev harness is driven: `npm run dev` serves `/dev/?layers=...&view=...&cam=x,y,z,yaw,pitch&t=
  seconds&q=tier&mood=...&seed=...&post=0`, and the page sets `window.__SC_READY` when the frame
  is drawn. Its named cameras are in `dev/views.ts` (`high`, `away`, `sun`, `canyon`, `street`,
  `side`, `roof`, `plaza`, `mega`, `top`, `low`). Its `scripts/shot.mjs` and `scripts/lib/` show
  how a picture is taken there.
- This build's harness (T00, `dev/harness/`) takes the same parameters and the same named views
  (design §4.4), and `scripts/shot.mjs` opens it from `file://`. `scripts/lib/browser.mjs` finds
  the browsers.
- The design phase measured the original with scratch scripts that are still on disk in
  `.tmp/perf-baseline/` (ignored, so they may be gone after a cleanup: if they are, the method is
  described in `docs/original/perf-baseline.md` and the scripts are rewritten from it): a generic
  WebGL2 wrapper injected as an init script (`glwrap.js`: counts per frame, the passes of a frame
  with target sizes and formats, a timer query per pass), an audio wrapper (`audiowrap.js`), and
  runners for frame composition, CPU, GPU, audio and overdraw.
- Other agents share the machine. Pictures are unaffected. Timings are not: `measure` prints a
  warning when the three runs of a case disagree by more than a tenth, and its timing figures are
  only quoted from a run on an idle machine (T14 does that).

## 3. Scope

Owned: `tools/ref/**`, `docs/reference/**`, `tests/ref/**`. The `package.json` entries that
call these tools (`ref:setup`, `ref:shots`, `compare`, `measure`) are T00's and already point here.

The original is never built or run in its own folder. `ref:setup` makes a scratch copy at commit
`9e8f90c` under `.tmp/ref/original` (`git archive`, `npm ci`), serves its dev harness on a local
port in the range 5231 to 5239 for the length of a run, and stops it.

The view list (`tools/ref/views.json`) is the contract of R3: at least 12 views at Sunset covering
street level, a canyon, rooftops, a plaza, a megatower, the skyline towards and away from the sun,
from above, and the far field; 3 each at Midnight and Miami; each with seed, camera, time, mood and
tier. Views use the original's named cameras where one exists.

The measurement scripts start from the ones the design phase left in `.tmp/perf-baseline/`; they
are tidied, parameterised by URL or file, and kept here.

Non-goals: judging the pictures (T15), the lab page (T14), the plan digests (T02 makes its own).

Optional, first to go: nothing ships from this task, so nothing is cut for bytes.

## 4. Interfaces

Provides, as commands (the `package.json` entries are T00's):

- `npm run ref:setup`: the scratch copy of the original, or a message that it is already there
  and at the right commit.
- `npm run ref:shots [-- --view name]`: starts the original's dev server on a free port in 5231
  to 5239 bound to 127.0.0.1, renders every view of `tools/ref/views.json` (or one) with the
  whole city and, where the view asks for it, with single layers, writes `docs/reference/<view>.png`
  (1280 x 720, and 448 x 998 for the views marked `phone`), and stops the server. It prints the
  renderer string and fails if it does not name the NVIDIA GPU.
- `npm run compare [-- --view name --layers a,b --q tier --out dir]`: renders the same views from
  this build's harness, writes `<out>/<view>.png` with the original on the left and this build on
  the right under a one-line caption, and prints a similarity number per pair. The default output
  is `shots/compare/`; T15 passes `--out docs/compare`. With `--layers`, both sides show only
  those layers, so a layer task can compare its own work before its neighbours exist.
- `npm run measure -- --file path | --url url [--view P|D --q tier --seconds n --runs n --cpu n
  --json out]`: the frame-cost table for any page. For this build's packed file it must work
  from `file://`; for the original it takes the URL of the scratch copy's production build, which
  `measure --original` builds and serves itself.

Consumes: `scripts/lib/browser.mjs` and `scripts/lib/png.mjs` (T00); the harness's parameters and
ready flag; the original's harness. If the harness lacks something these tools need (a parameter,
a flag), that is a contract change request to T00.

**As built (checked against the foundation on 2026-12-06; the files win, see the Decision log):**

- This build's harness (`dev/harness/index.ts`) sets `window.__READY` (not `__SC_READY`), takes
  `q` as a number 0, 1, 2 and `mood` as a number 0, 1, 2, defaults `seed` to 1984 (`S[S_SEED]`),
  and has no `hud` or `layers` URL parameter: the layers are chosen when the entry is bundled
  (`scripts/lib/bundle.mjs` `writeEntry`, `parseLayers`, `bundle`, `pageFor`, `scratchDir`).
  `compare` bundles its own entry the way `scripts/shot.mjs` does and opens it from `file://`.
  The original's harness takes `q=low|medium|high`, `mood=sunset|midnight|miami`, `hud=0`,
  `layers=a,b|all`, sets `window.__SC_READY` after four frames and exposes `window.__sc`.
  `tools/ref/lib.mjs` translates between the two.
- This build's named views are computed from this build's plan (`dev/harness/views.ts`), which is
  T02's and a stub until T02 lands, so a name gives a different camera in each build until then.
  `tools/ref/views.json` therefore stores every camera as explicit numbers
  (`cam: [x, y, z, yaw, pitch]`), read once from the original's `window.__sc.views`, and both
  sides are driven with `cam=`, never `view=`.
- The original's layer ids differ from this build's: `streetlife`, `airtraffic`, `holograms`
  against `street`, `air`, `holo` (`sky`, `ground`, `buildings`, `beams` and `post` are the same).
  `--layers` takes this build's names and maps them for the original. The original's harness has
  no `post` layer (post is `post=0`); with `--layers` that omit `post`, both sides run without
  post.
- `scripts/lib/png.mjs` decodes PNGs only; the PNG encoder `compare` needs is in
  `tools/ref/png-out.mjs`.
- Pictures are taken at device scale 1: `1280 x 720`, and `448 x 998` for the `phone` views.

The similarity number: both pictures reduced to 1/8 size with a box filter, then one minus the
mean absolute difference in a perceptual colour space, as a percentage. It is printed with the
caption "guide only". The exact formula is this task's to settle and document in
`tools/ref/README.md`; it must give 100 for identical pictures, and a noticeably lower number for
the same view with one layer removed (a test).

## 5. Plan of work

**M1. The scratch copy and one picture.** `ref:setup`, then one view (`street`) rendered from the
original's harness. Proof: the picture is opened and shows the street with traffic; the command
left no server running (a process listing); a second `ref:setup` does nothing.

**M2. The view list and the reference pictures.** Write `tools/ref/views.json`. Start from the
original's named cameras; add cameras for what they miss (the far field beyond the fade from
altitude, the tile edge, a megatower from its foot, a plaza with a wire hologram, a street-level
view along an avenue towards the sun, looking straight down). Fix the time of each so that
something of every moving layer is in frame. Render them all; open every picture; replace any
that shows nothing useful. Commit-ready output in `docs/reference/` with a `README.md` table of
the views (name, what it shows, seed, camera, time, mood, tier). Keep each PNG under about
1.5 MB; the folder under about 30 MB.

**M3. Compare.** The side-by-side writer and the similarity number, with its unit tests
(`tests/ref/`: identical pictures score 100; a blanked half scores about half; the caption and
layout are stable). Until this build has layers, prove it by comparing the original with itself
at two tiers. Proof: a pair opened and described; the tests seen failing once.

**M4. Measure.** Port the design phase's scripts into `tools/ref/measure/`, with the page under
test as a parameter and no dependence on three.js: frame composition (draws, instances,
triangles, programs, uniform and buffer calls, the passes with size and format), frame pacing,
main-thread CPU per frame at 1x and with the CPU slowed (CDP), GPU time per pass where the timer
extension exists, audio nodes created per second and the heavy nodes alive after a synthetic
gesture, heap growth, time to first frame. Output: a table on the console and a JSON file. Proof:
`npm run measure -- --original --view P --q medium` reproduces the triangle and draw counts of
`docs/original/perf-baseline.md` exactly (they do not depend on timing), and its GPU figure
within a tenth when the machine is idle.

**M5. Hand-over.** `tools/ref/README.md`: each command, its options, what its numbers mean and do
not mean, and how to refresh the reference pictures. Tell the orchestrator anything in
`docs/original/perf-baseline.md` that the tidied scripts measure differently.

## 6. Validation and acceptance

- `npm run ref:setup`, `ref:shots`, `compare` and `measure` each run from a clean `.tmp/` and
  print what section 4 says.
- `docs/reference/` holds at least 18 pictures (12 Sunset, 3 Midnight, 3 Miami) and its README;
  every picture was opened and is described in one line there.
- `npm run check:task -- T01` exits 0; the tests in `tests/ref/` pass and were seen failing.
- After any of these commands, no process is listening on ports 5231 to 5239 and no browser
  started by them is running.
- Nothing was written outside this build folder; `git -C C:/highsierralabs/Synthwave_City status
  --short` prints what it printed before.
- No machine-specific text in tracked output (no user-home path in a README or JSON).

Human checks: none. The pictures are for T15 and the operator to judge.

## 7. Idempotence and recovery

Every command can be re-run. `.tmp/ref/` can be deleted and rebuilt with `ref:setup` (a few
minutes of `npm ci`). `docs/reference/` is regenerated by `ref:shots`; because the original is
deterministic at a fixed seed, camera and time, a refresh should change no picture except through
GPU driver differences. A server left behind by a crash is found by its port and stopped by
`ref:setup --stop`.

## 8. Progress

- [x] 2026-12-06 Section 4 checked against the foundation as built; amended ("As built").
- [x] 2026-12-06 M1: `npm run ref:setup` from an empty `.tmp/ref/` made the copy (173 files of
  `9e8f90c` via `git archive`, `npm ci --ignore-scripts`, `vite build` to `dist/`, the harness to
  `dist-harness/`) in 5 s from a warm npm cache; the built `dist/assets` names match the design
  phase's build (same content hashes). A second run printed "the scratch copy is already there at
  9e8f90c ...: nothing to do". `ref:shots -- --view street` wrote a picture of the avenue with
  cars, people, shop fronts and the sun at its end (opened); 60 draws, 2,992,207 triangles at High,
  renderer `ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 SUPER ...)`. Afterwards `netstat` showed nothing
  listening on 5231..5239 and no `chrome.exe` running.
- [x] 2026-12-06 M2: `tools/ref/views.json` (23 views: 14 Sunset at High on the desktop, 3
  Sunset at Medium on the phone, 3 Midnight, 3 Miami; cameras explicit, read from the original's
  named views with `ref:shots -- --cams`); every picture rendered into `docs/reference/`, opened,
  and described in one line in `docs/reference/README.md`. Replaced after looking: `down` (400 m
  straight down fell into a gap between two towers and showed two walls; `top` already looks
  straight down), `street-midnight` and `street-miami` (at street level the moods differ only in
  the sky, which that view barely shows: replaced by `away-midnight` and `high-miami`). Two
  consecutive full runs differ by at most 2 pixels by one level per picture (after the grain fix,
  section 9): `away.png: 0 differing`, `high.png: 2 differing pixels, max 1`, ... (scratch
  `.tmp/T01/diffdirs.mjs`). Folder 31 MB, 23 PNGs plus README.
- [x] 2026-12-06 M3: `npm run compare` with `tools/ref/similarity.mjs`; tests in
  `tests/ref/similarity.test.mjs` and `tests/ref/lib.test.mjs` (18). Seen failing: with the mean
  halved, the caption at two decimals and the gap at 10, 3 of 8 failed ("expected 75.00000016 to be
  close to 50", the caption and layout mismatches); with `street` mapped to `street` and pax paths
  ignored, 2 of 18 failed; restored, all pass. Proof pairs opened: `--self medium` at `street`
  (High above, Medium below: same street, Medium's denser near traffic, 96.4); this build's
  `street` and `high-phone` (all modules still stubs: the right side is black, 54.2 and 49.8);
  `--layers sky,ground,post` at `street` (the original's sky, sun, mountains, road and lamps alone
  against this build's black, 66.3). One layer left out of the original: the table under "The similarity number" in
  `tools/ref/README.md` (buildings 87.7 to 92.9, ground 94.9 at `street`, a layer not in view
  100.0).
- [x] 2026-12-06 M4: `npm run measure` (`tools/ref/measure.mjs`, `measure/`); against
  `docs/original/perf-baseline.md` with siblings running: `--original --view P --q medium --cpu 4`
  printed `draws 60  instances 134,396  triangles 2,106,429`, `programs 25  program switches 41
  uniform calls 193`, the same 18 passes (mirror `336x748 ... draws 19 instances 59,149 triangles
  1,019,656`, scene `672x1497 ... draws 26 instances 75,232 triangles 1,086,758`), `GPU ms per frame
  (vsync on): 2.215 [2.088..2.275]` (baseline 2.220), mirror 0.946 and scene 1.169 (0.957 and
  1.173), `main thread at 1x CPU: task 0.594 [0.521..0.642] ... WARNING: runs disagree by 20%`,
  first canvas draw 1810 ms (1809), 278.8 KB. `--view D --q high`: `draws 60 instances 195,174
  triangles 2,992,207`, GPU 2.970 ms (2.866). Audio: 92.3 nodes/s at Sunset, render capacity 0.109,
  two convolvers (2.60 s and 0.30 s). Overdraw: scene 3.86, mirror 2.30 opaque fragments per pixel.
  This build's packed file from `file://` (`--file`, stubs plus whatever post had landed) measured
  without error.
- [x] 2026-12-06 M5: `tools/ref/README.md` (every command, options, what the numbers mean and do
  not mean, refreshing the pictures, the baseline comparison and what is measured differently).
- [x] 2026-12-06 Acceptance (section 6), all run by T01: `rm -rf .tmp/ref` then `ref:setup` (5 s;
  again: "nothing to do"), `ref:shots -- --view foot`, `compare -- --view foot` (stored picture, no
  server started), `compare -- --view foot --layers buildings` (live), `measure -- --original
  --view D --q high --only frame,gpu`: each printed what section 4 says. `netstat` afterwards:
  nothing listening on 5231..5239; the only Chromium running belonged to another task (its parent
  was `node .tmp/T11/...`). `git -C C:/highsierralabs/Synthwave_City status --short` printed
  nothing, before and after. `npm run check:task -- T01`: PASS.
- [x] 2026-12-06 (maintenance pass, T00's executor, for the defects T10 reported) **`top` view**:
  `tools/ref/views.json` pitch -1.5697963 -> -1.55, inside the original harness's clamp
  (`dev/flyCamera.ts`: `Math.max(-1.55, Math.min(1.55, ...))`), so this build is now driven with the
  pitch the original actually drew. `npm run ref:shots -- --view top` re-rendered
  `docs/reference/top.png`: 2 of 921,600 pixels differ from the old picture by one level (the
  original had always drawn -1.55), and `docs/reference/README.md`'s row says -1.55. `npm run
  compare -- --view top`: similarity 99.5, and the pair lines up in `shots/compare/top.png` (the
  avenues and the crossing at the same pixels; before, this build's picture was offset by about 12
  pixels, as AGENTS.md records; the old similarity was not re-measured).
- [x] 2026-12-06 (maintenance pass) **`tools/ref/measure/glwrap.js`**, overdraw mode: the float
  test is one helper, `isFloatColor`, true for a format name ending in F or an unsized f16/f32
  (R11G11B10F was read as bytes, GL error 1282, 0 counted); `odRewrite` renames every `void main()`
  of a source, not the first (a source with three mains under `#ifdef`s failed to compile). Both
  helpers are on `window.__glw` for `tests/ref/glwrap.test.mjs` (new), which runs the file in a bare
  VM context: before the fix 2 of 3 tests failed ("expected [ 'R11G11B10F', false ] to deeply
  equal [ 'R11G11B10F', true ]"; "expected [ Array(3) ] to have a length of 1 but got 3"), after it
  21 of 21 in `tests/ref`. In the runner (`.tmp/MAINT/od.mjs`: `overdrawRun` on this build with
  sky, ground, buildings and post at `street`, Medium, 672 x 1497): before, the mirror target
  `336x748 R11G11B10F` read glError 1282 with 0 blended and the lamp program failed to compile
  ("'main' : function already has a body"); after, glError 0, blended 0.0444 and opaque 1.0619 per
  pixel in the mirror, no shader error. Note: R11G11B10F holds 6 mantissa bits in red and green,
  so a pixel's count is exact only up to 128.

## 9. Surprises and discoveries

- **The original's pictures were not repeatable at first.** Half the views differed between two
  runs in 75 to 82% of their pixels by up to 25 levels. Cause: the grade's grain is seeded by the
  frame counter (`src/post/index.ts` at `9e8f90c`: `uSeed = (frame.frame % 251) / 251`), and the
  number of frames drawn before a capture varies. Fix in `tools/ref/original.mjs`: stop the loop
  and `renderNow()` until the last frame drawn is 0 mod 251. After it, at most 2 pixels by 1 level.
  T15 should know that this build's grain (if it has one) needs the same pinning for pairs to be
  repeatable.
- The reference set is 31 MB, over the plan's "about 30": the pictures are dense (bloom, grain,
  window grids) and lossless re-encoding at level 9 with per-row filters saved only 4%. `top.png`
  is 2.0 MB, the rest at most 1.63 MB. No single-layer reference pictures were added for that
  reason (layer tasks get them live with `compare --layers`).
- Pairs of desktop views side by side are 2568 px wide, against AGENTS.md's 1920 for review
  pictures; they are stacked instead (decision below).
- The similarity number barely moves for thin features (section "The similarity number" in
  `tools/ref/README.md`): a guide, as D-11 says.
- `npm ci` in the copy took seconds, not minutes: the npm cache already held every package.
  From an empty npm cache it needs the network.

## 10. Decision log

- 2026-12-06 Cameras in `views.json` are explicit numbers, not names (this build's names follow
  its own plan; section 4 "As built").
- 2026-12-06 The original's harness is built statically (`vite build` with a config that
  `ref:setup` writes into the copy) and served by a static server inside the command, instead of
  running its Vite dev server: no hot reload during a shot, faster runs, one server for both the
  harness and the production site, and the process cannot outlive the command. The design phase
  built its per-layer runs the same way. The original's source has no `import.meta.env` in `src/`
  or `dev/`, so the production build of the harness runs the same code as its dev server.
- 2026-12-06 `npm ci --ignore-scripts` in the copy: no install script is needed to build, and none
  can touch the Playwright cache.
- 2026-12-06 Reference views: 14 desktop Sunset (the original's eleven named views plus `far`,
  `edge` and `foot`), 3 phone Sunset at Medium, 3 Midnight and 3 Miami chosen for their sky. The
  plan's other wishes were already covered: `plaza` has the wire hologram, `street` looks along an
  avenue towards the sun, `top` looks straight down. Time t = 10 for all: every moving layer shows
  in some view (traffic and people in `street` and `side`, craft in `sun`, `canyon` and `mega`,
  beams in `high`, holograms in `plaza` and `edge`).
- 2026-12-06 Pairs wider than 1920 px are stacked: original above, this build below, and the
  caption says "top" and "bottom" (AGENTS.md keeps review pictures at or under 1920 px). Phone
  pairs (904 px) stay side by side, original left.
- 2026-12-06 Similarity formula: 1/8 box filter in linear light, OKLab, `100 x (1 - mean(min(1,
  distance)))` (tools/ref/README.md). The "blanked half scores about half" test uses a white
  picture, for which it is exactly 50.
- 2026-12-06 `compare` reads `docs/reference/<view>.png` for the left side only when the request is
  the view exactly as listed; anything else (layers, tier, mood, time, size) renders the original
  live. So a layer task's `compare --layers` starts the original's server inside the command
  (ports 5231..5239, closed when it ends).
- 2026-12-06 `measure` divides main-thread time by frames drawn, not by display ticks (the design
  phase's scripts used ticks or the original's own frame counter): this build caps at 60 on a
  touch device while this display ticks at 144. For the original the two agree (1162 of 1162).
- 2026-12-06 Not ported from `.tmp/perf-baseline/`: the CPU profile grouped by module and the
  allocation profiler (`cpu.mjs --profile`, `alloc.mjs`, `profile-groups.mjs`), `fit.mjs`,
  `summarize.mjs`, `probe.mjs`, and the per-layer GPU runs, which needed a `refl=0` change in the
  original's harness. They were the design phase's analysis; R6 needs counts, GPU, CPU, audio and
  heap, which are here.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Done against Purpose: the reference pictures exist (23 in `docs/reference/` with a README line
each); `npm run compare` writes the original beside this build with a similarity number, for the
whole city or any set of layers, any tier, mood, time or size; `npm run measure` reports counts,
passes, GPU time per pass, main-thread time, heap, start-up, audio and overdraw for the original's
production build, this build's packed file from `file://`, or any URL.

Bytes: none (budget 0); nothing here ships.

Frame cost: not applicable. The tool reproduces the baseline's counts exactly (P medium and D high)
and its GPU figure within 1% (P medium) and 4% (D high) on a machine that was not idle; with
`--vsync-off` (one run) 1.539 ms against the baseline's 1.517.

Fidelity table: not applicable (no product feature).

Not verified: timings on an idle machine (siblings were running throughout; the CPU runs disagreed
by 20 to 48% and were flagged by the tool's own warning); `ref:setup` from an empty npm cache (the
cache held every package); `measure`'s audio part against this build (its audio is still T11's
work in progress) and its CPU and start-up parts against a finished product (the packed file was
mostly stubs); `--stations` above 1 and the `--url` form were not run;
`ref:setup -- --stop` ran only with nothing listening ("nothing is listening on 5231..5239");
`--mode software` for `compare`.
