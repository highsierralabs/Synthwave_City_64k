---
id: T14-performance
title: A cool phone
status: draft
depends_on: [T13]
owns: [src/gov.ts, tests/gov/**, dev/lab/**, docs/PERF.md, plans/T14-performance.md]
reads: [architecture.md, AGENTS.md, src/**, tools/ref/**, docs/original/perf-baseline.md]
budget: 500
updated: 2026-12-06
---

# T14: a cool phone

## 1. Purpose

The build holds its frame budget by itself and leaves the phone headroom: the governor adjusts
resolution, then detail; R5 and R6 are measured and met; and the operator has a lab page to put on
the phone, whose readings decide the final tuning.

## 2. Context and orientation

- The design is `architecture.md`: R5, R6 and R7 (§1.2), the visible lists (§3.5), the pipeline
  per tier (§3.8), the tiers (§5.2), the frame-cost budgets (§5.3), the governor (§5.4), what
  cannot be verified here (§6.2) and the phone checkpoint (§6.3).
- **Why the original runs hot**, measured (`docs/original/perf-baseline.md`): at the phone's
  buffer size its frame is almost all geometry. It submits about 2.1 million triangles a frame at
  Medium, half of them in the mirror pass, whatever is in view; GPU time barely changes with
  resolution, so its automatic resolution scale does little; and it draws on every display tick.
  It also creates on the order of 170 audio nodes a second with two convolution reverbs running.
  This build's answers are the visible lists, the lighter mirror, the frame cap and the
  re-voiced audio. This task proves they worked, finishes the governor and tunes the phone tier.
- The phone is a Pixel 9 Pro XL: 1344 x 2992 pixels at a ratio of about 3 (448 x 998 CSS
  pixels), a 120 Hz screen, a Mali-G715 GPU. It cannot be reached from this PC. Everything
  measured here is a proxy; the operator's report at the checkpoint is the evidence that counts.
- `src/gov.ts` exists as T00's stub (`govInit`, `govFrame`, scale fixed at 1). The engine calls
  `govFrame` once a frame and offers `setScale`, `setTier`, `frameMs` and the tier table.
- `npm run measure` (T01) reports, for any page: draw calls, instances, triangles and passes per
  frame, main-thread CPU time per frame at 1x and with the CPU slowed, GPU time per pass through
  timer queries (Chromium on this desktop has them), audio nodes created per second, and frame
  intervals. `docs/original/perf-baseline.md` holds the original's numbers from the same tool.

### Handed over by earlier tasks

Open cost items found while building, for this task to measure and settle:

- **The visible lists' cost with the real mix of sets** (T00): one set of 16,789 boxes cost 0.07
  to 0.10 ms a frame with the CPU slowed six times; with eight or so cell-listed sets it is
  expected to pass the 0.1 ms budget [I].
- **Bloom's first step** (T03, design D-18): 36 texel fetches per half-size pixel, about 17
  texture reads per scene pixel for the whole chain against the original's 12.7, though with no
  full-size intermediate target. Whether that is a net win on a phone is not known.
- **The audio thread** (T11): node creation is 2 to 3% of the original's, but the thread's load
  is about the same (0.09 to 0.10 of its time against 0.08 to 0.13), because 30 oscillators run
  even when silent. Lever named by the executor: one bank of four pad voices instead of two.
- **Mipmapping the mirror every frame** (T03, T05): affordable on a phone or not.
- **Uniform tier branches in the sky and ground shaders** (T04, T05): register pressure on a
  phone; the plans allow splitting by define.

- **Start-up time** (T00's start-up work, 2026-12-06): from a fresh profile the first frame takes
  about 1.6 s in Chromium here (1.9 s with the CPU slowed four times), about 7.5 s in Firefox and
  WebKit, against the original's 1.9 s; the design's starting value is 1 s. Nearly all of it is
  linking 27 programs; the towers (765 ms alone, a 70.8 k-character translated fragment shader),
  the air hulls (about 580 each) and the ground disc (about 470 each) are the heavy ones. Android
  Chrome's compiler is not the one measured. The lab page shows the time to the first frame so the
  phone can say what it is there; the levers are fewer or cheaper programs (variants, tier
  branches).
- **List ids are uploaded as floats** since that work (4 bytes an id instead of 2): the per-frame
  upload doubled in size. Measure it in M2.
- **Fill** (T09, T10): the beams fill 70% of the original's against a 60% target; the holograms'
  share in this build's own mirror pass and a phone frame with a wire solid in view were not
  measured (T01's overdraw runner now reads the mirror target: fixed in the maintenance pass).
- **The street lists' CPU cost** (T07): 5 to 12 percent over its 0.2 ms bound with the CPU slowed
  six times on a busy machine; measure it idle.

- **WebKit draws half as many frames since the page went in** (the orchestrator's smoke runs):
  with T00's stub page 280 frames in 3 s (p95 14 to 16 ms); with the real page 123 to 125 frames
  (p95 30 ms), title and menu showing. Chromium and Firefox are unchanged. Something in the page's
  CSS over the canvas (the dimming layer, shadows, the title's gradient text) costs this WebKit
  build a compositing pass; an iPhone may pay the same. Find which rule, with the lab switches or
  by removing rules in a scratch copy, and whether it still costs after ENTER (HUD only).
- **`npm run smoke -- --phone` runs Chromium only** (T13's executor): a start-up fault that showed
  only in WebKit with touch emulation passed every check and was caught by eye. Add a WebKit
  phone run if it is cheap.
- **The engine reads the canvas's client size twice a frame** (review 2, finding 16): measured at
  6 to 8 microseconds with the CPU slowed six times and left; no forced layout was seen.
- **`release()` in the camera** calls `document.exitPointerLock` where a browser may not have it
  (T13's executor): harmless today because it is only reached after a lock.

### Reconciled with what was built (orchestrator, 2026-12-06)

Where a line here disagrees with the sections below, this wins; the code wins over both.

- **The operator's instruction for the checkpoint** (run log, design D-25): they may not be
  available when it is asked, and with no answer shortly the run stops cleanly and is resumed
  later. So M4 must leave everything a fresh session needs: the packed candidate and
  `dist/lab.html` reproducible from a command, a one-command local server for the two files
  (`127.0.0.1` only, port 5210; the operator adds the tailnet mapping themselves; no `tailscale`
  command is ever run by this build), the exact words of what the operator is asked to do, and
  what each answer would change, all written in this plan. M5 is done by whoever resumes.
- **Feature switches set for the cap** are in `src/features.ts` (recorded in
  `plans/T16-squeeze.md`); measure the build as it ships, and say which switched-off features
  would cost frame time if the squeeze brought them back.
- `npm run gate` now has seven steps (check, build, hashes, units, ready, verify, plans-check);
  `npm run smoke` prints the first frame and its completion on the GPU, and `-- --phone` the
  capped frame rates. `verify` passes only on identical pictures (AGENTS.md).
- **Take timings only when nothing else runs.** The orchestrator starts this task alone in the
  tree and runs nothing beside it; say in the report if a number looks disturbed anyway.
- The engine exports `onTier`, `frameMs`, `cpuMs`, `scale`, `tier`, `frames`, `touch`,
  `setScale`, `setTier`; `setTier` clamps the scale into the tier's range. The app (T13) keeps
  the Detail row and the stored tier in step through `onTier`.

## 3. Scope

Owned: `src/gov.ts`, `tests/gov/**`, `dev/lab/**`, `docs/PERF.md`. This task is also a **serial
window**: while it runs nothing else does, and it may change any path to lower frame cost,
logging each change (file, what, measured effect) in this plan.

In order: the lab page (the app with a readout of frame rate, frame time, render scale, tier,
which GPU probe works and what it reads, draw calls and triangles; switches for the mirror, bloom,
target format, pixel budget, frame cap and each layer; a one-minute bench with a summary to read
back); the measurement of this build against the original's baseline (`npm run measure`, three
runs each, idle machine) written to `docs/PERF.md`; the governor (design §5.4); the **phone
checkpoint** (design §6.3), which the orchestrator asks, not this task; then, with the operator's
answer, the final tuning of the phone tier.

Non-goals: changing what Medium or High look like on a desktop beyond what the fidelity pass
accepts; anything that needs the operator's phone to be judged without the checkpoint.

Optional, first to go: the GPU probe (`FEAT_PROBE`), if no probe proves useful on the phone.

## 4. Interfaces

- Consumes from `src/engine.ts`: `setScale`, `setTier`, `tier`, `scale`, `frameMs`, `addUpdate`;
  from `src/contracts.ts`: the tier table and the `S` slots for tier and frame-rate cap; from
  `src/gl.ts`: `gl`. If the probe needs a hook at the end of the frame, that is a contract change
  request to T00.
- Provides: `govInit()` and `govFrame()` (the stub's signatures), which must cost under 0.02 ms a
  frame on this desktop and allocate nothing.
- `dev/lab/` is a DEV entry bundled by `scripts/build.mjs --lab` into `dist/lab.html`; it is not
  size-capped and never shipped. If the build script needs a change for it, request it from T00.
- The governor's decision rule lives in a pure function (frame samples in, a new scale or tier
  out) in a file that imports nothing from the browser, so Vitest can drive it.

## 5. Plan of work

**M1. The lab page.** `dist/lab.html`: the whole app with a DEV panel that a thumb can use on a
448 px wide screen. Readouts: frames a second and the tick rate of the page, frame interval
median and 95th percentile over the last 10 s, render scale, tier, buffer size, draw calls and
triangles per frame (DEV counters in the helper), which probe is available
(`EXT_disjoint_timer_query_webgl2`, `fenceSync`) and its reading, the browser's renderer string.
Switches: mirror, bloom, target format, MSAA, pixel budget, frame cap 30 / 60 / off, each layer,
sound. **Bench**: one minute of tour at the current settings, ending on a block of text (settings,
frame statistics, probe reading, scale changes) that can be read aloud or photographed. Proof:
opened here from `file://` and with phone emulation; a bench summary pasted into this plan.

**M2. The measurement.** With nothing else running on the machine, `npm run measure` on the
packed build and on the original's scratch copy, at the phone viewport (448 x 998 at ratio 3,
touch emulation), Medium, on the tour, three runs each; then the same at 1920 x 1080 High.
`docs/PERF.md` gets the table R6 names, each figure with its spread, and a paragraph on what the
numbers do and do not say about a phone. If a figure misses R6, find out where the cost is (per
pass, per layer, with the lab switches) and take it to the owning plan through the orchestrator,
or change it yourself inside this window with a log entry.

**M3. The governor.** The pure rule first, with unit tests (shown failing once): it steps the
scale down quickly when frames run long and up cautiously after a calm spell; at the floor of the
tier's range it steps the tier down and remembers it; it never steps a tier up; it ignores the
first seconds and the frame after a resize; it treats a frame cap as the target interval. Then
the probe: where a timer query exists use it; else time a `fenceSync` from the end of a frame to
its signal, polled without stalling; else none. With a probe the target is headroom (start at 60%
of the frame interval busy); without one, hold the interval and rely on the touch tier's pixel
budget. Proof: `npm run smoke -- --phone` shows the scale falling under an injected GPU load and
recovering; the tier step is remembered across a reload.

**M4. Ready for the checkpoint.** Tell the orchestrator: the packed candidate and the lab page
are built, what to ask the operator to do (open both, run the bench at the default settings and
once with the mirror off, note the readings, say how warm the phone is after ten minutes of the
default), and what each possible answer would change. The orchestrator serves the files and asks.
This task stops here until the answer comes.

**M5. With the operator's answer.** Tune the touch tier (pixel budget, mirror size or its
absence, bloom levels, target format, densities and radii, the probe's target, precision) to what
the phone showed. Re-run M2. Record in `docs/PERF.md` what the operator reported, word for word,
and what was changed because of it.

## 6. Validation and acceptance

- `npm run check:task -- T14` exits 0; the governor's unit tests pass and were seen failing.
- `docs/PERF.md` holds the R6 table with spreads, the R7 run, the lab bench summaries from this
  PC, the operator's report and what followed from it.
- R5: `npm run smoke -- --phone` passes (Medium, 60 frames a second counted while the page ticks
  at this display's rate, 30 with the saver, scale reacts).
- R6: every row met, or the miss reported to the orchestrator with the evidence before the task
  is called done (R6 is agreed with the operator; a miss is theirs to decide).
- R7: `npm run smoke -- --size 2560x1440 --q 2` holds a 95th percentile under 18 ms, idle
  machine, vsync on.
- `npm run size -- gov` against the budget of 500.
- Every change made in other paths is in the Decision log with its measured effect, and
  `npm run verify` and `npm run compare` were re-run after the last of them.

Human checks (the operator's, at the checkpoint and at the end): how warm the phone gets in ten
minutes at the default settings; whether motion is smooth; whether the picture at the phone's
resolution is acceptable; the bench readings.

## 7. Idempotence and recovery

Measurements are repeatable and are re-run, not edited. `dist/` is disposable. Each change in
another task's path is one logged step that can be reverted alone.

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
