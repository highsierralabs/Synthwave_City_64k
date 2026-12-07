---
id: T01-reference
title: The original as a yardstick
status: draft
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

- [ ] Not started.

## 9. Surprises and discoveries

None yet.

## 10. Decision log

None yet.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished.
