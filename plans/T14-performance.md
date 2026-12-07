---
id: T14-performance
title: A cool phone
status: done
depends_on: [T13]
owns: [src/gov.ts, src/gov/**, tests/gov/**, dev/lab/**, docs/PERF.md, plans/T14-performance.md]
reads: [architecture.md, AGENTS.md, src/**, tools/ref/**, docs/original/perf-baseline.md]
budget: 500
updated: 2026-12-07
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

### Ready for the checkpoint (M4, 2026-12-07)

Everything the phone checkpoint needs, for whoever runs it (the orchestrator, or a fresh session
resuming after D-25's clean stop). This section is the record; the run log says when it was asked.

**(a) Rebuild the candidate and the lab pages** (from the build folder; about 40 s):

```
npm run build; npm run lab
```

`npm run build` writes `dist/synthwave-city-64k.html` (the candidate, 65,396 bytes after review
round 5 on 2026-12-07);
`npm run lab` writes `dist/lab.html` (every picture switch on) and `dist/lab-release.html` (the
release's switches). Neither lab file is capped or shipped.

**(b) Serve them** on 127.0.0.1 only, port 5210, stopping by itself after 45 minutes:

```
npm run serve -- --for 45
```

It blocks (run it in the background) and logs every request with its time, so you can see when
the phone has opened a page. It serves only the regular files directly inside `dist/` (never a
symbolic link out of it); `/` lists them; a malformed request gets 400 and the server stays up
(review round 5).
The operator maps their own tailnet address to this PC's port 5210; this build runs no `tailscale`
command. Stop it with Ctrl+C or let `--for` end it; check that nothing listens on 5210 afterwards.

**(c) The words to give the operator** (replace ADDRESS with the address they use for this PC's
port 5210):

> The city is ready for your phone. Two pages, about 20 minutes, screen on the whole time
> (set the screen timeout to 10 minutes or more first).
>
> 1. Open ADDRESS/lab.html. Wait for the menu (a few seconds).
> 2. Tap the yellow LAB button (bottom left), then BENCH 60 s. Don't touch the phone for a minute.
> 3. A block of text appears. Tap COPY and paste it into your reply (or take a photo). Tap CLOSE.
> 4. Tap LAB, then in the mirror row tap off, then BENCH 60 s. Copy or photo again.
> 5. Tap LAB, set mirror back to on, in the gov probe row tap fence 60%, then BENCH 60 s. Copy or
>    photo again.
> 6. Open ADDRESS/synthwave-city-64k.html?q=medium and tap ENTER. Leave it flying for 10 minutes
>    at these settings, screen on, sound as you like.
> 7. Reply with the three texts and: how warm the phone got (cool, warm or hot), whether the
>    motion looked smooth, whether the picture looks good enough at the phone's size, and anything
>    that looked or sounded wrong.

If a text begins with `INTERRUPTED: page was hidden for N s`, the screen went off or the page
was left during that bench: the hidden time is left out and the bench ran that much longer, so
the numbers still describe a minute of drawing, but ask for that bench again if the operator can
(a phone that slept may have cooled). The summary says `mirror none at L` when the governor ended
the bench at Low, `bloom gain 0 (first bloom pass still runs)` for the bloom switch, and `probe not
in this build` in `lab-release.html`.

Why each step: 2 is the build as it would ship (with every picture feature on, which is what the
final squeeze will try to bring back); 4 says what the mirror costs on the phone; 5 says whether
the GPU probe helps or, as on this desktop, walks the tier down; 6 is the candidate itself, which
the lab cannot replace for heat (`?q=medium` starts at Medium whatever the lab left stored; since
review round 5 a governor step from there never raises the stored tier). If the
operator has time for more, `ADDRESS/lab-release.html` and one bench there says what the
switched-off features cost.

**(d) What each answer changes in M5:**

| The operator reports | It means | M5 does |
|---|---|---|
| Bench 1: about 60 frames/s, "long (over 1.4x the target)" under 1%, scale 1.00 with 0 changes; phone cool or warm after 10 min | Medium holds 60 at full size with headroom the governor cannot see but the hand can | Nothing to the touch tier; `FEAT_PROBE` stays off and its code can go (T16 gets about 0 bytes back, it is already off); record the readings in `docs/PERF.md` |
| Bench 1 holds 60 at scale 1.00, but the phone is hot after 10 min | The work per frame is too much for the phone's sustained power, though it meets the deadline | Lower Medium's cost: ratio cap 1.5 to 1.25 (or Medium's scale range to 0.6 to 0.85), then the mirror target smaller (0.5 to 0.35); if bench 3 held its tier with fewer scale changes, turn `FEAT_PROBE` on (80 to 100 bytes of the 180 of room) |
| Bench 1: scale changes, or tier ends at L | The phone cannot hold Medium at full size | Compare bench 2: if the mirror off holds 60 at 1.00, make Medium's mirror smaller or drop layers from it on touch; otherwise lower the ratio cap. Check the floor's render height (Decision log) |
| Bench 2 (mirror off) clearly better than bench 1 (more frames, fewer scale changes, fence median well down) | The mirror pass is the phone's main cost | Smaller mirror target on Medium, fewer mirrored layers, or no mirror mipmaps on touch (hand-over item) |
| Bench 3 (probe on) ends at L or many scale changes while bench 1 held 1.00 | The busy-share target fights the phone's clock as it did here | `FEAT_PROBE` stays off; T16 may cut its code |
| Bench 3 holds Medium with few changes, its "past 60%" share is small, and the phone was hot | The fence is a usable headroom signal on this phone | `FEAT_PROBE` on in the release; re-run M2 |
| "timer query: median ..." (offered) | Android Chrome exposes the timer | A timer-query probe could replace the fence (more bytes; only if the fence misreads) |
| First frame over 3 s | Start-up on the phone is slow | Fewer or cheaper programs on the touch tier (the towers' fragment shader first) |
| Smooth "no", though benches say 60 | Pacing, not throughput: p99 and max intervals; the cap's 3 ms tolerance at 120 Hz | Look at p99/max in the texts; tune the engine's cap tolerance (T00's) |
| Picture "not good enough" (soft) at the phone's size | Too few pixels | Raise Medium's ratio cap or scale floor, measured against heat |
| Something looked wrong (bands, specks, black blocks) | A phone-only precision or format defect (16-bit `mediump`, R11F mirror) | Reproduce with the lab's targets switch (16F, 11F, 8bit) and the software rasteriser; owner plan fixes |
| No answer | D-25 | The run stops cleanly; this section is how to resume |

### Handed to M5 by review round 6 (orchestrator, 2026-12-07)

Review round 6 (`.tmp/review/r6-findings.md`; the run log's Reviews table) read the rewritten
governor and found more. None of it changes what the phone test measures (the phone is capped at 60
on a 120 Hz screen), and the governor's constants are M5's to tune with the phone's readings, so
these wait for M5. Each is to be confirmed by a failing test before it is fixed.

- **1.** With no frame cap the target is 60 a second whatever the display: a healthy 30 Hz display
  is stepped from High to Low in 14 s and the tier is stored. The governor needs the display's own
  rate (or a floor on what it calls slow) when there is no cap.
- **4.** A scale that failed is retried every 334 frames under unchanged load: 33 slow frames and
  two reallocations each time. A backoff on the calm spell after a failed step up would stop it.
  **If a bench on the phone shows the scale going 0.9 > 1.0 > 0.9 again and again, this is it.**
- **2.** One frame counts at most twice the target, so four good frames and one 100 ms frame (30 a
  second on average) never step.
- **5.** The waits are counted in frames, so a very slow device waits longest: at 250 ms a frame,
  30 s to the first step.
- **6.** A rotation on the very frame a tier step is due stores the step before the resize is seen.
- **8.** At the top of the range the step up that changes nothing still restarts the 30-frame wait.
- **9, 10, 12 (the probe, off in the release, used by the lab's third bench).** Its lateness test
  starts from a deadline set inside a callback that may itself be late; a busy answer every third
  frame on a fast display is diluted by the frames between; it starts 30 frames before the wait
  after ENTER ends. Read the third bench with that in mind.
- **13, 14, 15 (the lab).** After an interruption a fence sample can include hidden time and the
  frame count is short by one a return; "probe on" is shown with the governor held.
- Not to be fixed: 11 (a file swapped for a link between the server's check and its read) and 16
  (a `#` in a file name breaks the server's index link): a local tool serving three files the
  build wrote.

### Review round 7: not fixed

Review round 7 (`.tmp/review/r7-findings.md`, the reviewer's text in `.tmp/review/r7-out.txt`)
found eight; 1 and 4 are fixed in T13, 5 and 8 here (Progress). The orchestrator left these four,
for the reasons given in the findings file:

- **2.** A display or power mode that ticks at 30 while the cap is 60 (the touch default) reads as
  load: Low in 5.3 s, stored. True, and not new (every rule so far aimed at the cap). The page
  cannot tell a 30 Hz tick from a device drawing 30 on a 60 Hz display by intervals alone; a guard
  ("the scale steps did not help") costs code the file has no room for. A known limit, for the
  README and the decisions list. The 30 fps saver in the menu makes the target 30.
- **3.** Nineteen good frames and one 650 ms stall, again and again (20.7 a second uncapped): the
  scale steps up. Any clip has such a pattern; a stall of 650 ms every second is not render load
  the scale could cure, and stepping up there does no harm.
- **6.** A resize after a successful step up restarts the age, so a later step down counts as a
  failed step up: one doubling (10 s instead of 5 s) once. With finding 5's ceiling the cost is
  bounded.
- **7.** One-second frames: first cut after 25 s, tier after 53 s. At 250 ms a frame it is 6 s and
  15 s; a device drawing one frame a second is past what the governor can help.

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

- [x] (2026-12-07) Started, M1 to M4 only (M5 is for whoever resumes after the phone checkpoint).
  Packed file at the start: 65,428 bytes, 108 bytes of room, `gov` still T00's stub.
- [x] (2026-12-07) M3, the rule: `tests/gov/rule.test.ts` (9 tests) written first and seen failing
  against a placeholder that returned the scale unchanged (5 failed, the 4 "holds still" cases
  passed); then `src/gov/rule.ts`; 9 of 9 pass. `src/gov.ts` applies it, with the fence probe
  behind `FEAT_PROBE`.
- [x] (2026-12-07) Bytes: the first rule (three counters) cost 186 packed bytes, the probe 88 more
  (65,702). Rewritten around one counter: governor 146, probe about 100. Every rule variant measured
  lands between 65,574 and 65,612 without the probe (zopfli noise of about 40), all over the cap.
  `FEAT_PROBE` off (step 2 of the brief): 65,574, still 38 over. `FEAT_HERO_DETAIL` off (step 3, the
  first rung): **65,356, room 180** (it bought 218). The probe was tried back on (65,436, room 100)
  and then left off for the reason in the Decision log.
- [x] (2026-12-07) M1: `npm run lab` builds `dist/lab.html` (every picture switch on, and the probe
  with a runtime switch) and `dist/lab-release.html` (the release's switches). Opened in Chromium
  phone emulation from `file://` and over http (`scripts/serve.mjs`), and in WebKit phone emulation
  from `file://`: no console error; the panel's switches change what they say (mirror off: draws
  44 to 34, triangles 50 k to 36 k; street off: 47 k); a bench ran and its summary was copied
  (Clipboard API on http(s)/file, the textarea fallback elsewhere). Pictures: `shots/T14/`.
- [x] (2026-12-07) M3, the proof: `npm run smoke -- --phone` now loads the packed file with an
  injected GPU load (each full-screen triangle drawn again N times): load 120, Medium's scale 1.0 to
  0.70, back to 1.0 6.8 s after the load went; load 600, Medium to Low in 12 s, never back up in
  12 s without load, and Low again after a reload (canvas 380 x 848). Plus a WebKit phone run of
  the product (a hand-over item).
- [x] (2026-12-07) After post's split that load no longer loaded the GPU (`smoke --phone` failed:
  the scale did not move; each repeated post draw had become ten times cheaper). The load is now
  a full-screen shader of N iterations a pixel drawn after the final pass, adding 0 to the picture,
  with N grown by half every 4 s until the scale moves: N 50,625, Medium 1.0 to 0.9, back to 1.0
  1.8 s after the load went; 4N = 202,500, Medium to Low in 7.8 s, never back up in 12 s without
  load, Low after a reload. SMOKE OK.
- [x] (2026-12-07) M2, first pass (`.tmp/T14/measure-all.sh`, logs `.tmp/T14/m-*.txt`): both
  builds at P Medium and D High, three runs each, audio, R7. GPU at P: 4.04 ms a frame as shipped
  against the original's 2.04, post 2.5 ms of it. Found the cause (one post program), split it
  (Decision log), pictures identical, 0 bytes.
- [x] (2026-12-07) M2, second pass (`.tmp/T14/measure-2.sh`, `m2-*.txt`): this build again, the
  uncapped copy, the lists, WebKit, R7. `docs/PERF.md` written: R6 (a), (c), (d) met; **(b) missed
  as worded** (2.650 ms against 2.035, 130%) while the same frame with the GPU kept busy is 15% of
  the original's; R7 met (p95 6.2 ms). Every hand-over item measured or left with a reason
  (`docs/PERF.md`, last table).
- [x] (2026-12-07) M4: "Ready for the checkpoint" (section 5) written: commands, the serve script
  (tried: 200, 404 out of `dist/`, 405 for POST, `--for` ends it), the operator's steps, the
  answer table. `dist/` rebuilt after the last change (65,356 bytes; both lab files).
- [x] (2026-12-07) Final checks on the tree as left: `npm run check:task -- T14` PASS (9 tests);
  `npm run gate` GATE OK (verify OK); `npm run smoke` SMOKE OK (Chromium p95 6.2 ms; WebKit's
  picture is the menu over a blank canvas, Surprises); `npm run smoke -- --phone` SMOKE OK;
  `npm run input` INPUT OK. No server, browser or watcher left running.
- [x] 2026-12-07 (orchestrator) The block below is taken over as design change request DC-01
  (`docs/RUN_LOG.md`, "Design changes"; design D-28): put to the operator with the phone checkpoint,
  with the full-clock reading recommended and used provisionally. The plan is `in-progress` again:
  nothing in M5 waits on the answer except the wording of the R6 table.
- [x] 2026-12-07 06:35 (orchestrator) **DC-01 answered by the operator: "Full clock (Recommended)".**
  R6 (b) is judged at full clock (15%, met), with the as-shipped figures quoted beside it. M5 words
  the R6 table in `docs/PERF.md` that way when it re-runs the measurement. The phone-test question
  was answered "Not now": M5 waits for the operator.
- [x] (closed by DC-01, above) **Blocked (2026-12-07): R6 (b) as worded cannot be met by doing less work while R5's cap
  stands** (`docs/PERF.md`, "Why (b) misses"). R6 is agreed (architecture.md 7, A2): the operator
  chooses between accepting the miss, measuring (b) with the GPU at full clock (15%, met), or by
  GPU busy time per second (47%, met). Nothing in M5 waits on it except the wording of the R6
  table; the checkpoint can be asked as M4 says.
- [x] M5 (2026-12-07, done: the two M5 entries at the end of this list): with the operator's answers, the table at the end of "Ready for the
  checkpoint".
- [x] 2026-12-07 (review round 4, the orchestrator's finding G, executor for the orchestrator) **The
  governor acted while the title or menu was showing.** WebKit here, at the first menu with no load
  added (`.tmp/R4/wkmenu.mjs`, before the fix): about 45 ticks a second, the canvas 1280 to 896 px
  wide within 5 s, and the stored tier 1 three seconds after ENTER. Chromium with each frame made
  45 ms long while the city is not shown (`tests/app/e-review4.input.mjs`, G): 1280 px and tier 2
  to 896 px and stored tier 1 after 14 s at the title and menu. Now `src/gov/rule.ts` has
  `govWait(k)`, which sets the frame counter: the rule starts held (`n = -1 / 0`, nothing moves),
  the app calls `govWait(-90)` at each ENTER and Resume (120 frames ignored, as the start was) and
  `govWait(-1 / 0)` when the menu opens. The leaky count keeps running while held; it decays by
  0.95 a frame, so by the 120th frame after ENTER what the menu left is under 0.3% of itself.
  After: G passes (1280 px and tier 2 throughout, and 2.5 s after ENTER); WebKit at the menu 1280
  px for 40 s; `npm run smoke` shows WebKit's canvas 1280 x 720 (was 1152 x 648). `npm run smoke
  -- --phone` still passes its governor check unchanged (it enters with `?autostart=1`, whose
  `go()` calls `govWait(-90)`): Medium 672 down to 604 under load and back in 1.8 s; tier 0 under
  the heavy load, kept after a reload (380 x 848). Unit test added in `tests/gov/rule.test.ts`
  (nothing moves before the first `govWait(-90)` however long the frames; 120 frames ignored after
  it; held again at -1 / 0 for both stepping down and up; 120 ignored after Resume): it failed on
  the old rule at its first assertion (the scale reached 0, a tier step, at the title). The other
  nine tests now start from `govWait(-90)`, as the app leaves the rule at ENTER; their assertions
  are unchanged. Cost about 8 bytes (whole file, the change taken back out, zopfli noise about
  the same size).

- [x] 2026-12-07 (review round 5, executor for the orchestrator; findings 1, 2, 5, 10 the rule, 11
  the probe, 13, 14, 15 the lab; 3 and 16 in T00's server, 4 and 6 in T13's page, 8 in T00's
  engine). Each confirmed first on the code as it was:
  - `tests/gov/rule.test.ts`, eight new cases (`.tmp/R5/rule-before.txt`: 5 failed on the old rule).
    1: the reviewer's 75 Hz sequence asked for the tier at frame 275 (120 after the warm-up); of
    the engine's own cap simulated on 60 to 165 Hz displays at cap 60 and 30 (and 1 ms jitter),
    75 Hz cap 60 and 90 Hz cap 60 with jitter stepped. 2: 40 ms frames to the floor, then good
    frames: tier step at the 31st good frame (the reviewer's number), and at the first one when
    the load ran into the wait. 10: from 0.8 the scale never rose in 12,000 frames. 5: a 4 s drag
    (a resize every third frame, 35 ms frames) stepped the tier. Passing on both: a slow device
    (25 and 45 ms) steps, a pause (interval 0, or one 5 s interval), the start and the hold.
  - The page (`tests/app/e-review5.input.mjs`, 5 and 8 there; `.tmp/R5/base.html`, the release
    before the round): 5 a 3 s drag with four 35 ms frames after each resize took the canvas from
    1280 to 1080 px with the window at 1200 and the stored tier from 2 to 1; 8 all 3 record
    uploads of a governor tier step came after a list upload in the same frame.
  - The lab (`tests/gov/lab-review5.mjs` on `.tmp/R5/old/dist`, the lab as it was): 15 a 6 s bench
    with the page hidden 5 s read 10.6 frames/s and no word of it; 14 `mirror on` at Low, `probe
    on` in `lab-release.html`; 13 `bloom off`; 11 172 probes in 3 s under the menu, and 0 of 72
    probes busy with the main thread made late (12 ms busy waits back to back).
  After: 18 of 18 rule tests, the page checks and `LAB OK` (60.1 frames/s and `INTERRUPTED: page
  was hidden for 5.0 s`; `mirror none at L`; `probe not in this build`; `bloom gain 0 (first bloom
  pass still runs)`; 0 probes at the menu, 149 in 4 s after ENTER; 73 of 73 late checks busy).
  `npm run smoke -- --phone` passes with its timing unchanged: load 50,625, Medium 672 to 604 px
  and back in 2.0 s; load 202,500, Low (380 px) in 9.5 s (7.8 s before), kept after a reload.
  Bytes (whole file, level max, each step added to HEAD in `.tmp/R5/old`, `.tmp/R5/variants.mjs`;
  zopfli moves a single number by 8 to 16): HEAD 65,404; the rule and gov.ts 65,388; + govSized on
  resize 65,388; + the governor first in the frame 65,404; + govSized on visibility 65,388; + the
  page's two fixes 65,388. Final file 65,388, room 148.

- [x] 2026-12-07 08:25 (M5 part one, executor; review round 6, findings 1, 4, 2, 5, 6, 8 of "Handed
  to M5 by review round 6"). **No build ran** (the operator's phone test was being served from
  `dist/`): only `npx vitest run tests/gov`, `npm run typecheck` and scratch scripts in `.tmp/T14/`
  that load `src/gov/rule.ts` through Node's type stripping. So no byte count, no packed-file run,
  no smoke. Each finding was reproduced by a test in `tests/gov/rule.test.ts` (block "governor
  rule, review round 6") and seen failing before its fix; `.tmp/T14/r6-on-r5.txt` is the whole file
  run against round 5's rule (`.tmp/T14/rule-r5.ts`): 8 failed, 16 passed. The failures seen:
  - **1 confirmed.** `1: with no frame cap there is no target, so nothing moves` failed:
    `"30 Hz no cap: 0 at frame 122"` (also 24 Hz, and 30 Hz with 1 ms jitter): the first cut 2 frames
    after the warm-up, then down to a tier step. Fix: the target is the cap's interval only
    (`ms * cap / 1e3`, the `|| 60` removed), so uncapped the ratio is 0, and with the counter now
    advanced by that ratio (finding 5) nothing moves at all uncapped. Source: minus 6 characters.
  - **4 confirmed.** `4: a scale that failed is retried ever more rarely` failed:
    `expected 119 to be less than 8` (119 returns to 1.0 in 40,000 frames, every 334, as the reviewer
    said). Fix: the calm spell before a step up is a variable, 300, doubled when a step down comes
    within 300 intervals of a step up, back to 300 at any other step down. Now 7 retries in 40,000
    frames, at 368, 992, 2216, 4640, 9464, 19087, 38308; when the load goes, the next retry stays.
    Source: two module `let`s and about 40 characters in the expression.
  - **2 confirmed.** `2: four 16.67 ms frames and one 100 ms frame ... step the scale down` failed:
    `expected 1 to be less than 1` (no step in 6,400 frames). Fix: the average moves a thirtieth of
    the way a frame (was a tenth) and a frame counts at most 5 (was 2): two constants, no new state.
    Now the reviewer's pattern steps at frame 79, one 200 ms frame in ten (28.6 a second) at 109, one
    400 ms frame in twenty at 159; one 50 ms frame in ten (50 a second) still holds; a single 5 s
    stall at any of 40 phases of a jittered 75, 90, 144 or 165 Hz cadence at cap 60 holds
    (`.tmp/T14/shape.mjs`, shape D). Source: 0 characters.
  - **5 confirmed.** `5: a very slow device (250 ms frames ...)` failed: `expected 30.5 to be less than 8`
    (30.75 s on round 5's rule, the reviewer's figure). Fix: the counter advances by each frame's
    ratio (at most 5) instead of 1, so the waits and the calm spell are intervals of the cap, not
    frames. 250 ms: first cut 6.25 s after ENTER, tier step 15.0 s (round 5: 30.75 and 72.0); 45 ms:
    2.21 and 5.80 s (5.54 and 12.96); 25 ms: 2.50 and 7.50 s (3.17 and 7.80)
    (`.tmp/T14/numbers.mjs`). Source: about 8 characters (`const x=` and `(n+=x)` for `n++`).
  - **6 confirmed; the fix is in `src/engine.ts` (T00's): contract change request 1 (section 11).**
    `.tmp/T14/f6.mjs` (Medium at its floor, 200 on-time frames after ENTER, k frames of 33.3 ms, then
    a rotation on a 33.3 ms frame): round 5's rule in the engine's order (rule, then `govSized`)
    `k 2: engine order: TIER STEP on the rotation frame; govSized first: kept` (the reviewer's case);
    today's rule `k 8: engine order: TIER STEP on the rotation frame; govSized first: kept`. A test
    of the order the request asks for passes (`6: a resize told to the rule before it judges the
    frame keeps the tier`). Nothing changed in this task's files for it.
  - **8 confirmed.** `8: at the top of the range the calm spell changes nothing` failed:
    `expected [ '391: slow frame 33', ... ] to deeply equal []` on round 5's rule (the reviewer's 33),
    and `'388: slow frame 24'` after fixes 1, 4, 2 and 5. Fix: no step up when the scale is at the top
    (`s < hi` added to the condition). Now slow frame 9 whenever the load comes. Source: 6 characters.
  Existing tests changed, each because it pinned what a finding calls a defect (Decision log):
  uncapped 40 ms frames now move nothing (finding 1); the window-drag test runs at the 60 cap
  (uncapped it would pass vacuously); the warm-up and post-step waits are checked in intervals
  (`warm()` in the test file) instead of 120 and 30 frames, the first test now feeds 200 frames of
  200 ms (finding 5); the first step at 40 ms within 8 frames, not 6 (finding 2's slower average);
  the hidden-tab test needs 8 slow frames, not 5, to step without `govSized` (same reason); the slow
  device's tier step is bounded from ENTER (under 7.8 s at 25 ms, 12.9 s at 45 ms: round 5's own
  times) instead of 5 and 8 s after the warm-up, since the warm-up itself shrank. Kept as they were:
  no step at 60, 75, 90, 120, 144 or 165 Hz at caps 60 and 30 with and without jitter; 25 ms frames
  cut within a second of the warm-up; the scale recovers; never a tier step up; held until govWait.
  Result: `npx vitest run tests/gov` 24 passed; `npm run typecheck` exit 0.
  **Bytes, not measured** (no build allowed): estimated from the minified form only, rule changes
  about +45 characters in all, so perhaps +30 to +45 packed; each fix is a separate edit (1: the
  `|| 60`; 2: the two constants; 4: `calm`, `wentUp` and their uses; 5: `x` and `n += x`; 8: `s < hi`)
  and can be measured and dropped alone, with two ties: 2 without 5 fails the slow device's bound
  (25 ms: about 9.9 s from ENTER to the tier step, against round 5's 7.8), and 1 relies on 5 to
  freeze the counter uncapped (without 5, uncapped steps up toward the top every 300 frames and
  never down; harmless, but not "nothing moves").

- [x] 2026-12-07 08:38 to 09:10 (M5 part two, executor, alone in the tree; the phone test over,
  builds allowed). The operator's answer (`docs/PERF.md`, "What the operator's phone showed") and
  the orchestrator's decisions A to E (Decision log). Bytes, each measured by `npm run build` on
  the tree as it stood, in order (zopfli moves a single number by 8 to 24 here):
  - part one as left: **65,436, room 100** (+48 on 65,388);
  - B, the probe retired (`src/gov.ts`, the rule's `busy` and `govOn`, the lab's row): **65,460,
    room 76** (+24, though the minified text fell 19 characters: the packer's noise);
  - C, `cap || 30`: **65,460, room 76** (0);
  - D, finding 6 in `src/engine.ts`: +42 as requested, +24 in a smaller form: over 16, **not
    made**, the engine restored (65,460);
  - T13's finding 3 (`appBoot`): **65,444, room 92** (-16);
  - T13's finding 7 (sound off on a context loss): **65,420, room 116** (-24).
  Nothing dropped: 116 bytes of room against the 60 asked for, finding 8 kept.
  Tests: `tests/gov/rule.test.ts` without the probe's case and with C's uncapped cases (30 Hz with
  0, 1 and 2 ms of jitter and 165 Hz hold; 50 ms frames step; on a 165 Hz desktop the wait after
  ENTER is 660 frames, 4 s, and a 50 ms load is cut 1.15 s later), 23 passed; `npm test` 368
  passed; `npm run typecheck` clean. `tests/app/e-review6.input.mjs` (T13's findings 3 and 7) seen
  failing before the fixes and passing after (`plans/T13-app-shell.md` Progress).
  `tests/app/e-review5.input.mjs` check 5 opens with the 60 cap stored. The lab: the probe row and
  accounting removed; round 6's 13 and 14 fixed; `tests/gov/lab-review5.mjs` loses its probe
  checks (11, and 14's release half) and gains "no probe row" in both lab files.
  Acceptance, each run here on the final tree (65,420 bytes):
  - `npm run gate`: **GATE OK** (`.tmp/T14/gate-1.txt`: check, build 65,420 room 116, hashes,
    units, ready, target, view, verify OK, plans-check --unowned OK).
  - `npm run smoke`: **SMOKE OK** (Chromium p95 6.2 ms; Firefox p95 6.1 ms; WebKit 126 frames in
    3 s, p95 31.0 ms, canvas 1280 x 720 with the city in it: Surprises).
  - `npm run smoke -- --phone`: **SMOKE OK**, expectations unchanged (60.3 frames a second; load
    50,625: 672 to 604 px and back in 0.5 s; load 202,500: Low in 3.3 s, stored, 380 x 848 after a
    reload; WebKit touch: first frame 6.0 s).
  - `npm run input`: **INPUT OK**, twice (`.tmp/T14/input-1.txt` before check 5's change, `input-2.txt`
    on the final tree: G, 5, 6, 8 and round 6's 3 and 7 all ok).
  - `npm run lab` and `node tests/gov/lab-review5.mjs`: **LAB OK** (15, 14, 13 and "no probe row"
    in `lab.html` and `lab-release.html`).
  - `npm run smoke -- --size 2560x1440 --q 2` (R7): p95 6.2 ms, SMOKE OK.
  - M2 re-run, main thread (`npm run measure ... --only frame,cpu`): 0.443 ms a frame at 1x (96% of
    the original's), 2.252 at 6x (72%); 41 draws, 37,512 triangles. GPU time, audio and start-up
    not re-run (the governor does not change the frame drawn on an unloaded tour).
- [x] 2026-12-07 10:30 **Review round 7, finding 5** (`.tmp/review/r7-findings.md`), by the
  orchestrator's executor: the calm spell has a ceiling. New test in `tests/gov/rule.test.ts`
  ("governor rule, review round 7", 5: the reviewer's case, 33.33 ms at 1.0 and 16.67 ms at 0.9 at
  a 60 cap, eight failed retries, then the load clears), seen failing on the rule as round 6 left
  it: `AssertionError: expected 1279.9833333333333 to be less than or equal to 61` (seconds back to
  1.0: the reviewer's 1,280 s). Fix in `src/gov/rule.ts`: `calm = wentUp && n < 300 ? Math.min(3e3,
  calm * 2) : 300`, so the spell runs 300, 600, 1,200, 2,400, then 3,000 intervals (50 s at a 60
  cap) however many retries fail. After: back to 1.0 in 3,000 frames, 50.0 s (`.tmp/R7/back.ts`);
  round 6's test 4 now sees 15 retries in 40,000 frames with gaps 624, 1,224, 2,424, then 3,024
  each (it asserted fewer than 8 retries, which only an unbounded doubling gives: restated,
  Decision log). `npx vitest run tests/gov`: 24 passed. Bytes, back to back from 65,462: `Math.min(3e3,
  calm * 2)` **0** (65,462); `Math.min(3600, ...)` +8; `Math.min(2400, ...)` +8 (65,470 each);
  `calm < 2e3 ? calm * 2 : calm` (ceiling 2,400) +6. The smallest kept.
- [x] 2026-12-07 10:30 **Review round 7, finding 8** (DEV only, `dev/lab/index.ts`): the uncapped
  bench judges "long" (`1400 / (S[S_CAP] || 30)`) and the fence cutoff (`600 / (S[S_CAP] || 30)`)
  against the governor's uncapped target of 30 a second, not 60. No test (as asked); `npm run lab`
  built both lab files and `node tests/gov/lab-review5.mjs` said LAB OK (15, 14, M5 both files, 13).
  No shipped bytes (the lab is not the product).
- [x] 2026-12-07 10:40 **Acceptance for review round 7 (with T02's extra billboards, D-31, and
  T13's findings 1 and 4), run on the final tree, 65,462 bytes, room 74:** `npm run gate` **GATE
  OK** (`.tmp/R7/gate2.txt`; the first run failed in T10's `tests/holo/pack.test.ts`, the panel
  count pinned before D-31: `plans/T02-city-plan.md` Progress); `npm run smoke` **SMOKE OK**
  (Chromium p95 6.2 ms, Firefox 6.1, WebKit 30.0, 128 frames); `npm run smoke -- --phone` **SMOKE
  OK** (60.0 frames a second at 672 x 1497; load 50,625 to 604 px and back in 0.5 s; load 202,500:
  380 px in 3.5 s, stored tier 0, 380 x 848 after a reload); `npm run input` **INPUT OK** (94
  checks, e-review6 and e-review7 included); `npm run lab` then `node tests/gov/lab-review5.mjs`
  **LAB OK**. Nothing left listening on ports 5210 to 5239.

## 9. Surprises and discoveries

- **WebKit's smoke picture is the city again** (M5): with an uncapped page aiming at 30 a second,
  WebKit's 40 to 45 frames a second at 1280 x 720 no longer step the scale, so Playwright's WebKit
  no longer blanks the resized canvas in `npm run smoke` (canvas 1280 x 720, mean 54.6, 90,083
  colours). The blanking itself (Playwright's WebKit on a resized WebGL2 canvas) is unchanged.
- **Removing the probe's dead code grew the packed file by 24 bytes** (65,436 to 65,460) while the
  minified text fell 19 characters: the probe was already off, so only the rule's `busy` term and
  `govOn` went, and the packer's choices moved. A reminder that one build-to-build difference under
  about 24 bytes is not a cost.
- **The walk to Low under `smoke --phone`'s heavy load fell from 7.8 to 9.5 s to 3.3 s** and the
  recovery from the moderate load from 1.8 to 0.5 s: the waits counted in intervals of the cap
  (finding 5) explain the walk [I]; why the recovery is faster was not examined (the check's
  timing of the load is its own, `scripts/smoke.mjs`).

- **The fixed rule walks a hitchy 50 a second down where round 5 stepped once** (review round 6,
  `.tmp/T14/phone.mjs`, the operator's case, a 60 cap on a 120 Hz display): with the engine's cap
  cadence and 0 to 3 ms of jitter both rules hold 1.0 for 20,000 frames. With one 50 ms frame in
  ten as well (50.0 frames a second, an average ratio of 1.2 against the line at 1.25) and 2 or 3 ms
  of jitter, round 5's rule stepped once (0.9) and today's steps to the tier below, in a run where
  the frames do not get cheaper as the scale falls (a CPU-bound hitch). With 0 or 1 ms of jitter
  both hold. The cause is fix 2: a long frame now counts for what it costs, so a 50 a second pattern
  reads 1.2 instead of 1.1, and the average's ripple reaches the line. An average moving a
  sixtieth a frame holds there (and still catches the reviewer's pattern), but then 25 ms frames
  take 10.7 s from ENTER to the tier step, and one 400 ms frame in twenty escapes again
  (`.tmp/T14/rule-rate60.ts`). Not tuned here: the phone's bench (p95, p99 and the "long" share)
  says which side of the line its cadence sits.
- **Uncapped, the governor now does nothing on a desktop** (finding 1's fix): the desktop default is
  uncapped (R5: "on a desktop it follows the display"), so a slow desktop is helped only if its
  user picks the 60 or 30 cap in the menu. Three of T13's page checks drive the governor on an
  uncapped desktop (contract change request 2): `e-review5` 6 and 8 will now wait 90 s for a step
  that never comes and fail; `e-review4` G and `e-review5` 5 will pass without testing anything.
  Not run (no build).

- **The scale's last step to the floor can be a wasted one** (review round 5, seen in the rule
  tests): the scale is stepped in doubles, the tier table holds float32. On High (floor 0.7,
  float32 0.69999999) three steps give 0.7000000000000001, above the floor, so a fourth step
  "lowers" it to 0.69999999: a reallocation at the same size and a 31-frame wait before the tier
  step (about a second under load). Medium (0.6 is float32 0.60000002) and Low reach their floor
  exactly. Not changed (not a finding; about 5 bytes, `s > lo + .01`); for M5 or T16.
- **A frame interval read one at a time cannot tell cadence from load** (review round 5): a 60
  cap on a 75 or 90 Hz display draws two interval lengths in turn, one of them 1.33 to 1.6 times
  the target, while holding 60 a second exactly. Only an average over a few frames sees that.

- **A fence made outside the frame's task is not flushed** (Chromium 156 on the RTX, 2026-12-07):
  the governor's first probe (a `fenceSync` in a timeout after the frame) read busy on 93% of
  frames while the timer query read 1.7 ms a frame, and stepped Medium to Low in 8 s. With
  `gl.flush()` after the fence: 1% busy while idle under the menu.
- **A busy-share target fights the GPU's clock** [O on the RTX; I for a phone]: even flushed, on
  the tour with vsync on the fence was still out at 10 ms (60% of the 60 cap) on 8% of frames, in
  bursts, while the timer query's median was 2 ms; the rule then walked Medium to Low in 15 s on a
  GPU about twenty times the phone's. The lab's own fence (made in the frame's task, polled every
  millisecond or so) read median 5 to 8 ms and was past 60% of the interval on 3 to 36% of frames
  depending on the minute. A GPU that lowers its clock when it idles stretches a light frame; a
  governor that answers by lowering the resolution never reaches a floor it is happy with. Whether
  the phone does the same is what the lab's "fence ... past 60%" line will say.
- **This desktop's display now ticks at 165 Hz**, not 144 (every smoke run today: 164 to 165
  ticks a second). A 60 cap then draws every 12.1 or 18.2 ms; the rule's long-frame line (1.4 x
  the target, 23.3 ms) is clear of both.
- **WebKit here draws the phone viewport (448 x 998 at ratio 3) at 9 to 18 frames a second**
  (the lab and the product), first frame 6.0 s; its renderer string says only "Apple GPU". The
  governor lowered the scale there within a few seconds, as it should.
- **One post program for four passes cost four to ten times the work of the passes themselves**
  on this GPU (Decision log, post is three programs). The same shape (uniform branches by tier in
  one program) is in the sky and ground shaders (a hand-over item): the next place to look.
- **A capped build reads ten times its work in GPU time with vsync on** (`docs/PERF.md`): 0.227
  ms a frame with the GPU busy, 2.650 ms capped at 60 with vsync on; the original, uncapped, reads
  1.35 times its busy figure. This is what makes R6 (b) miss as worded.
- **WebKit loses its frames to the menu's overlay** (`docs/PERF.md`): 44 frames a second over the
  title and menu, 60 after ENTER, 64 with the overlay hidden; the overlay's full-screen gradient is
  the largest single rule (55 without it). For T13, if an iPhone ever matters: only while the menu
  shows.
- **`npm run measure -- --only overdraw` returns no passes for this build** (`.tmp/T14/m-O-64k.json`:
  `segs` empty, no error). The fill hand-over item stays unmeasured; tools/ref is T01's.
- **The lists' walk is 0.16 ms at 6x CPU** with the real mix of sets (0.022 at 1x), over §5.3's
  0.1 ms if that is meant at 6x, as T00 expected.
- **Playwright's WebKit blanks a WebGL2 canvas resized mid-run** (`docs/PERF.md`, R5 section;
  `.tmp/T14/wkmin.html` reproduces it with a canvas that only clears to red). The governor now
  steps the scale in WebKit (it draws this page at 40 to 45 frames a second at 1280 x 720), so
  `npm run smoke`'s WebKit picture is the menu over an empty canvas (mean 26.7, 1,954 colours; it
  passes). A window resize did the same before the governor existed. Not this build's defect as
  far as the minimal page shows; whether Safari does it is not known.
- **`performance.now()` resolves to 0.1 ms** on these pages (not cross-origin isolated), so the
  engine's `cpuMs` and every per-frame CPU figure taken in the page are in tenths.
- **Writing a script through a heredoc halved its backslashes again** (a regular expression in
  `scripts/lib/features.mjs`, fixed with the file tool before anything ran it). AGENTS.md says so.

## 10. Decision log

- 2026-12-07, **plan owns `src/gov/**`.** The pure rule needs a file that imports nothing from the
  browser; `src/gov/rule.ts` sits in the governor's own module for the import rules (module id
  `gov`), so `scripts/lib/imports.mjs` needs no change. Nobody else owned the folder.
- 2026-12-07, **the rule** (`src/gov/rule.ts`): long frame = interval over 1.4 x the target (the
  cap's interval, 60 a second uncapped), or the probe busy; a leaky count (x 0.95 a frame) over 3
  steps the scale down 0.1, and at the tier's floor answers "the tier below"; nothing in the first
  120 frames or the 30 after a step; up 0.1 only 300 frames after the last step and once the
  count is under 0.01. Why 1.4: a 60 cap on a 144 Hz display alternates 13.9 and 20.8 ms, and 20.8
  is 1.25 x 16.7 to the hundredth; at 165 Hz it is 12.1 and 18.2. One counter for start, pause and
  calm: half the bytes of three. The tier step goes through `setTier`, whose `onTier` callback in
  the app (T13) stores it as the tier to keep: remembered for free.
- 2026-12-07, **`FEAT_PROBE` off in the release** (the governor's own switch; brief step 2). The
  fence at 60% of the interval walked a desktop twenty times the phone's down to Low (Surprises);
  shipping it blind could do the same to every phone. Kept in the code with `gl.flush()`; the lab
  carries it behind a runtime switch (off by default, as released), so the operator can try it.
  Turning it on costs about 80 to 100 bytes; room now 180. M5 decides with the phone's numbers.
- 2026-12-07, **`FEAT_HERO_DETAIL` off** (brief step 3, the first rung allowed): the governor
  without the probe was 38 bytes over (65,574). Off bought 218 bytes (65,356, room 180).
  Fidelity cost: the hero craft's detail (`AIR-10` containers and mast, `AIR-11` fins, `AIR-12`
  wings and fins; T08's fidelity table). `src/features.ts` is T16's: noted in its Progress.
- 2026-12-07, **the lab builds two files**, not one with a switch: the picture switches are decided
  at build time (`#ifdef` and `const`), so a runtime switch between the switch sets would mean
  shipping both. `lab.html` turns on every picture switch (sections T03 to T10 of
  `src/features.ts`) and `FEAT_PROBE`; `lab-release.html` has the release's.
- 2026-12-07, **the lab duplicates `src/main.ts`'s boot order** in `dev/lab/index.ts`, with
  `devLayer(name)` before each layer's init, so the engine's new DEV-only `devOff` can switch a
  layer off by name. The two must be kept in step: the lab's header says so; `src/main.ts` (T13's)
  was not edited.
- 2026-12-07, **the governor's lowest render height** (the orchestrator's question about the
  street's 12 m pad, good down to about 215 px). Render height = CSS height x min(ratio,
  tier's cap) x scale; floors: Low 0.5 at cap 1, Medium 0.6 at 1.5, High 0.7 at 2. On the Pixel 9
  Pro XL [I: CSS sizes from its 1344 x 2992 panel at ratio 3, browser bars estimated]: portrait
  about 870 to 998 CSS px tall, so at least 435 px at Low's floor; **landscape about 390 CSS px
  with the address bar (448 full screen), so 195 px at Low's floor (224 full screen)**, and 351 at
  Medium's. Only Low's floor in landscape goes under 215. Not changed here (it would be the tier
  table in `src/contracts.ts`, T00's): either set the pad for 190 px, or raise Low's scale floor
  from 0.5 to 0.56 (0.56 x 390 = 218), which costs no bytes. The lab's summary prints the CSS size,
  so the checkpoint gives the real landscape height if the operator turns the phone.
- 2026-12-07, **post is three programs** (`src/post/index.ts`, `src/post/post.glsl`, T03's; noted
  in its Progress). M2's first pass showed post costing 2.5 ms of the shipped frame's 4.0 at the
  phone's viewport (the final pass alone 1.13 ms; the original's whole post 0.07). With the GPU kept
  busy (a scratch copy with the touch cap off, vsync off) the frame was 0.395 ms and still the final
  pass 0.118 of it: one program held all four passes, so every pass paid for the largest one's
  registers [I: the cause; O: the effect]. Split by the build's reserved defines (`MIRROR` the first
  down, `FAR` the final): busy GPU 0.395 to 0.233 ms a frame (post 0.249 to 0.078), final pass
  0.118 to 0.012. **Measured effect on the file: 0 bytes** (65,356 at level max before and after).
  Pictures identical (`verify` OK; software rasteriser street view, 0 of 1,440,000 pixels differ).
  The final pass alone in its own program was tried first: 0.288 ms.
- 2026-12-07, **`scripts/serve.mjs`** (T00's path): 127.0.0.1 only, port 5210 by default, files
  directly inside `dist/` only, `/` lists them, `cache-control: no-store`, every request logged,
  `--for <minutes>` stops it by itself (the orchestrator's request). `npm run serve`.
- 2026-12-07 (review round 4, G) **The governor counts only while the city is flown**, told by the
  app through `govWait` in the rule's file (one counter, already there, set from outside) rather
  than a flag read every frame. Starting held means every page without the app (the dev harness,
  `tests/engine/view-gpu.mjs`) has no governor at all; the lab page runs the app, so its governor
  now also waits for ENTER, as the product's does: a lab bench taken at the menu no longer moves
  the scale.

- 2026-12-07 (review round 5) **The rule is a smoothed interval, not a count of long frames**
  (`src/gov/rule.ts`). Each frame moves an average a tenth of the way to its interval over the
  target, capped at 2 (busy probe: 2). Down 0.1 over 1.25, up 0.1 under 1.05 once 300 frames have
  passed since the last step or resize; the average is held at 1 while waiting (120 frames after
  ENTER, 30 after a step, a resize or the page being shown again), so nothing from a wait or from
  before a step carries over. Why these numbers: every cadence of the engine's cap on 60 to 165 Hz
  at cap 60 and 30, with 2 ms of jitter, peaks at 1.10 (the 75 Hz sequence at 1.04); one 50 ms
  frame in ten peaks at 1.15, one in five at 1.24, one in four steps; the cap of 2 means one stall
  of any length adds at most 0.1, so three long frames in a row are the least that steps. 1.25 is
  about 48 frames a second at a 60 cap: a steady 22 ms device now steps (the old rule never did,
  its line was 23.3 ms), a steady 50 a second does not. Only this shape was built and measured (16
  bytes under the old rule); a block mean over a fixed window was considered and not built, as it
  needs a second running sum.
- 2026-12-07 (review round 5) **The engine tells the rule about reallocations** (`govSized` in the
  rule's file, called from the engine's resize branch and its visibilitychange handler). It sets
  the counter to 0 unless the counter is already lower, so a resize never shortens the start's
  wait or releases a hold. The governor's own steps come through it as well (they resize), which
  is what the design's "ignores the frame after a resize" meant; the step itself also sets 0.
- 2026-12-07 (review round 5) **The governor runs first in the frame** (finding 8; the engine is
  T00's, noted there): a tier step's `setTier` then replaces the street's and air's records before
  any update fills a list, and a scale step is drawn in the same frame. 0 bytes net (the variant
  steps measured 16 up and 16 down; zopfli noise).
- 2026-12-07 (review round 5) **The probe** (finding 11): a check that runs more than 2 ms after
  its deadline counts as busy (it cannot tell a fence that signalled in time from one that
  signalled late, and the main thread missed the deadline either way); no probe is issued unless
  the rule counts (`govOn()`: not held, past the 120 frames after ENTER). Release cost 0
  (`FEAT_PROBE` off).
- 2026-12-07 (review round 5) **The lab**: a hidden spell is left out of the bench and the bench is
  extended by it, rather than restarted (a phone screen that times out once should not throw away
  a minute; the summary's first line says INTERRUPTED with the hidden time so the reader knows);
  the frame with interval 0 after it is not counted as an interval. Bloom: labelled `gain 0 (first
  bloom pass still runs)` rather than made really off, because making it off means a change in
  `src/post` (T03's), whose final pass reads the first level. Mirror and probe readouts say what is
  really running.

- 2026-12-07 (review round 6, finding 1) **Uncapped, the governor does nothing**, rather than learn
  the display's interval during a wait. With no cap the page cannot tell a 30 Hz display from a
  device drawing 30 a second on a 60 Hz one: both give steady 33 ms frames. An interval learned
  during the wait after ENTER is the device's own rate whenever the load is already there at ENTER
  (the city is flown during that wait), so it would only catch load that grows later, at the cost
  of new state and the question of when to relearn (a window moved to another display). Doing
  nothing is the smaller change (it removes `|| 60`) and the honest one. It costs nothing on a
  phone: R5 gives every touch-first device a cap (60, or the 30 saver), and the rule at a cap is
  unchanged by this fix (the ratio was already the cap's). A desktop user who wants the governor
  picks a cap in the menu. The existing assertion that uncapped 40 ms frames step was changed to
  "move nothing": it pinned the defect.
- 2026-12-07 (review round 6, finding 4) **A backoff on the calm spell, not a ceiling.** A failed
  step up (a step down within 300 intervals of it) doubles the calm spell before the next one; any
  other step down sets it back to 300. A ceiling at the failed scale would never retry, so a scene
  that was heavy for a minute would cost resolution for the rest of the visit. A step down long
  after a step up is not counted as its failure, so separate spikes over a long flight do not
  stack the spell up.
- 2026-12-07 (review round 6, finding 2) **A longer memory, not a larger cap alone.** Within an
  average that moves a tenth a frame no per-frame cap works: whether a pattern of one long frame in
  k steps depends on k, not on its average rate (`.tmp/T14/clamp.mjs`: at a cap of 2.5 one 41.7 ms
  frame in 8, 50.5 a second, steps while one 200 ms frame in 9, 27 a second, holds), because a
  long frame that comes back less often than the average remembers looks like a single stall. A
  thirtieth a frame with a cap of 5 sees patterns up to one long frame in twenty, a single stall
  adds at most about 0.13 (none of 40 phases of a 5 s stall on four jittered cadences steps), and it
  is two constants. Considered and not built: a second, slow average beside the fast one (catches
  the same and keeps the fast reaction, but is new state, about 30 bytes). The cost: the average
  needs about 6 frames of 40 ms (was 3) or 21 of 25 ms (was 7) to cross the line, so the existing
  test "first step within 6 frames" was widened to 8, the hidden-tab test needs 8 slow frames
  (was 5) to step without `govSized`, and the slow device's tier step is bounded from ENTER (with
  finding 5 the walk is still no slower from ENTER than round 5's). A busy probe now adds 2 to a
  frame's ratio instead of making it 2 (the probe is off in the release; finding 10's dilution is
  left for the probe's own round). The hitchy-50 case under Surprises is this decision's price.
- 2026-12-07 (review round 6, finding 5) **The waits are counted in intervals of the cap**: the one
  counter advances by each frame's ratio (the same capped value the average takes, at most 5)
  instead of by 1. So the 120 after ENTER are 2 s at a 60 cap on any device drawing at least 12 a
  second (4 s at the 30 saver; below 12 a second a frame counts 5, so 250 ms frames wait 6 s), the
  30 after a step 0.5 s, the calm spell 5 s; at the cap's own rate nothing changes. A single
  stall advances the counter by at most 5, so it cannot end a wait or fill a calm spell by itself.
  Uncapped the ratio is 0 and the counter stands still (finding 1). The tests that checked "the
  first 120 frames" and "30 frames after a step" now check the frames those intervals make at the
  frame's interval (`warm()` in the test file).
- 2026-12-07 (review round 6, finding 8) **No step up at the top of the range**: the condition
  gains `s < hi`. The scale reaches the top exactly (it is `Math.min(hi, ...)` or `setTier`'s
  value), so the comparison is safe in float.
- 2026-12-07 (review round 6, finding 6) **Fixed in the engine, not here** (contract change request
  1). `src/gov.ts` could read the canvas size itself, but the canvas is the engine's (not exported;
  `gl.canvas` is typed `HTMLCanvasElement | OffscreenCanvas` and would need a cast), and the engine
  already reads that size every frame.

M5 part two, the orchestrator's decisions after the phone checkpoint (given to this task as written
here, 2026-12-07):

- **A. The touch tier is not changed.** Nothing in the readings asks for it (bench 1: 60.0 a
  second, long frames 0.5%, p99 16.9 ms, scale 1.00 with 0 changes at Medium; the phone 81 to 87 F
  over ten minutes).
- **B. The fence probe is retired.** On the phone it reads about one display interval whatever is
  drawn (fence median 14.6 ms in benches 1 and 2, past 60% of the interval on 100% of frames) and
  walked Medium to Low (bench 3: 11 scale changes, ended at Low), as it did on the PC, and the phone
  offers no timer query. Its code is removed from `src/gov.ts` and `src/gov/rule.ts` (the rule's
  `busy` input and `govOn` with it: nothing else fed or read them) and its row and accounting from
  the lab page, with the tests that only tested it (`counts a frame the probe saw busy as long`;
  `tests/gov/lab-review5.mjs` 11 and the release half of 14). Round 6's findings 9, 10, 12 and 15
  are closed as **removed, not fixed**. `FEAT_PROBE` stays in `src/features.ts` (T16's), unused;
  `scripts/build.mjs` (T00's) still turns it on for `lab.html`, to no effect.
- **C. Finding 1: uncapped, aim at 30 a second** (`cap || 30`), replacing part one's "nothing
  uncapped". Reason (the orchestrator's): with no governor at all a weak laptop at High, uncapped by
  default on a desktop (R5), gets no help, a bigger change than the finding asks for. With a 30
  target a healthy 30 Hz display reads 1 and holds (with up to 2 ms of jitter, tested), and an
  uncapped device drawing under about 24 a second is stepped down (50 ms frames step, tested; 40 ms
  hold). **A 24 Hz display is on the line and is accepted as borderline**: its cadence reads 1.25
  and stepped at frame 1,048 in the unit test, which no longer pins it. Waits uncapped are counted
  in intervals of 33 ms: on a 165 Hz desktop the 120 after ENTER are 4 s (660 frames, tested), the
  30 after a step 1 s, the calm spell 10 s; a 50 ms load is then cut within 1.5 s (tested).
  Part one's own assertion "uncapped 40 ms frames move nothing" still holds under C.
- **D. Finding 6: the engine change only if it costs 16 packed bytes or fewer, measured back to
  back.** Measured on the tree after B and C (65,460): the change as requested (two lets, the two
  comparisons, `cw` and `ch` reused below) **65,502, +42**; a smaller form (one let holding
  `width + height / 1e4`, `if (cssKey != (cssKey = cw + ch / 1e4)) govSized();`) **65,484, +24**.
  Both over 16, so **not made**: `src/engine.ts` is as it was (both variants kept in `.tmp/T14/`,
  `engine-d1-twolets.ts` and `engine-d2-key.ts`). Finding 6 is **confirmed and not fixed**: a
  rotation on the exact frame a tier step is due stores one tier lower; the user can raise it in
  the menu.
- **E. Finding 2's fix stands as written** (the phone's p99 16.9 ms and 0.5% long frames are far
  from the hitchy case under Surprises).
- 2026-12-07 (M5) **The lab's findings 13 and 14 fixed** (a few lines in `dev/lab/index.ts`, no
  bytes at stake): a fence still out when the page hides is deleted, so a hidden spell is never
  read as GPU time (13); the bench's frame count is the engine's `frames` since the bench began,
  not the number of intervals, so the first frame after each return (interval 0, rightly left out
  of the interval statistics) is counted (14). Not checked by a script (the summary prints neither
  the fence's maximum nor the interval count); the lab review script's remaining checks pass.
- 2026-12-07 (review round 7, finding 5; the orchestrator's executor) **The calm spell's ceiling is
  3,000 intervals,** inside the orchestrator's 2,400 to 3,600 and the smallest form measured
  (`Math.min(3e3, calm * 2)`, 0 bytes). **Round 6's test 4 restated, not loosened in intent:** it
  asserted fewer than 8 retries in 40,000 frames and every gap above 1.8 times the last, which
  holds only for an unbounded doubling, the defect round 7 found. It now asserts the doubling up to
  the ceiling, gaps of at least 3,000 from there (more than five of them), none above 3,100, and
  fewer than 16 retries (15 seen).

## 11. Contract change requests

1. **`src/engine.ts` (T00), review round 6 finding 6, 2026-12-07.** In `render()`, tell the governor
   about a change of the canvas's CSS size *before* it judges the frame: the interval of the frame on
   which a rotation or a window resize is first seen holds the browser's own work for it, and today
   `govFrame()` runs first and the resize branch calls `govSized()` after it, so a tier step that
   was nearly due is taken and stored on that frame (`.tmp/T14/f6.mjs`; the reviewer's case with
   round 5's rule, k = 8 slow frames with today's). The change: two module lets (`let cssW = 0,
   cssH = 0;`) and, just before `if (live) govFrame();`,
   ```ts
   const cw = canvas.clientWidth, ch = canvas.clientHeight;
   if (cw != cssW || ch != cssH) cssW = cw, cssH = ch, govSized();
   ```
   with the two lines below using `cw` and `ch` in place of `canvas.clientWidth` and
   `canvas.clientHeight` (one read each a frame, as now). Keep the `govSized()` in the resize branch:
   the governor's own steps come through it. On the first frame the call does nothing (the rule is
   held until ENTER). Estimated +20 to +30 packed bytes, not measured. The unit test
   `6: a resize told to the rule before it judges the frame keeps the tier` is the rule's side of
   it and passes.
   **Outcome (M5 part two):** granted for the serial window only at 16 bytes or fewer; measured +42
   and, in a smaller form, +24: not made (Decision log, D). Closed.
2. **`tests/app/e-review5.input.mjs` and `tests/app/e-review4.input.mjs` (T13), finding 1's
   consequence, 2026-12-07.** Since an uncapped page has no governor, the desktop scenarios that
   drive it must store the 60 cap: in `e-review5.input.mjs` the `LOW` init script's stored settings
   `'0,0,0,1,0,0,1984,0,0,0,-1'` become `'0,0,60,1,0,0,1984,0,0,0,-1'` (field 2 is `S_CAP`; a stored
   cap is applied off touch, `appBoot`), else checks 6 and 8 wait 90 s for a step that never comes
   and fail; and check 5 there and check G in `e-review4.input.mjs` should open with the 60 cap
   stored too, or they pass without exercising the governor. Check 5's own frames (35 ms after each
   resize) still read as load at the 60 cap, so it stays a real test. Not run here (no build).
   **Outcome (M5 part two):** with decision C (uncapped aims at 30) checks 6 and 8 pass as they are
   (45 ms frames read 1.35 at a 30 target) and so does G (its 45 ms frames would read as load, so it
   still tests the hold). Check 5's 35 ms frames read 1.05 at a 30 target, not load, so it now opens
   with the 60 cap stored (`CAP60`), by T14 in its serial window (`plans/T13-app-shell.md`). Closed.
3. **`AGENTS.md` (orchestrator).** The governor paragraph ("The governor (`src/gov.ts`, rule in
   `src/gov/rule.ts`) ...") describes round 5's rule: a tenth a frame, 2 at most, 120 and 30 frames,
   and nothing about the uncapped case. The header of `src/gov/rule.ts` has the current wording.

## 12. Outcomes and retrospective

Done, 2026-12-07 09:10.

- **Against the Purpose.** The build holds its frame budget by itself: the governor lowers the
  render scale, then the tier, under load, and comes back up when the load goes (`smoke --phone`
  on the packed file). The phone has headroom by the operator's own measure: 60.0 frames a second
  at Medium and full scale, p99 16.9 ms, 0.5% long frames, and the battery from 81.5 to 87.8 F over
  ten minutes at 1.9 to 2.0 W, against 105 F and more "before"; "the motion was smooth and clean",
  "no audio or visual issues", the fidelity "looks good". R5 met (`smoke --phone`); R6 (a), (c),
  (d) met and (b) met as judged at full clock (DC-01, D-28: 15%; 130% as shipped, quoted beside);
  R7 met (p95 6.2 ms). The lab page did its job at the checkpoint.
- **The phone's verdict** (the operator, word for word, `docs/PERF.md`): "The phone went from ~81°
  to ~87° over the 10 minutes, much better than before where it reached 105°+. No audio or visual
  issues. The visual Fidelity looks good, I can only tell the differences because I know what to
  look for. The motion was smooth and clean." Nothing in the touch tier changed because of it; the
  governor's GPU probe was retired because of it.
- **Bytes:** the file is **65,420, room 116**. `npm run size -- gov`: **208** against the budget of
  500 (162 at M4; review round 6's rule and C's uncapped target added, the probe went). Paid for at
  M4 by `FEAT_HERO_DETAIL` off (218). M5's own steps: part one +48, the probe's removal +24, C 0,
  T13's findings 3 and 7 -16 and -24 (Progress).
- **Frame cost:** at the phone's viewport, 41 draws and 37,512 triangles a frame (the original 60
  and 2.1 million); GPU 0.227 ms at full clock (15%); main thread 0.443 ms at 1x after M5 (96% of
  the original's 0.460) and 2.252 at 6x (72%); audio 1.4 to 4 nodes a second. On the phone: draws
  46, triangles 51 k, main thread 0.70 ms median (the lab's all-switches build).
- **The governor:** interval over the cap's target (30 a second uncapped), smoothed a thirtieth a
  frame with one frame counting 5 at most; down 0.1 over 1.25, then the tier; up 0.1 under 1.05
  after a calm spell that doubles when a step up fails; none at the top; waits counted in
  intervals of the cap; never a tier up; held until ENTER. Review round 6: findings 1, 2, 4, 5 and
  8 fixed with failing tests first; 6 confirmed and not fixed (its engine fix measured +24 to +42
  bytes against a limit of 16); 9, 10, 12 and 15 removed with the probe, not fixed; the lab's 13
  and 14 fixed; T13's 3 and 7 fixed in T13's files in this serial window.
- **Not verified:** the release file on the phone (only the lab's all-switches build was benched
  there, and the candidate flown for ten minutes; the governor's round 6 rule was not on the phone
  at all: it went in after the test); finding 6's case on a real rotation; the hitchy-50 case
  (Surprises) on a real device; that the lab's 13 and 14 fixes behave on the phone (no script
  checks them); `e-review5` check 5 with `govSized` removed (not shown to fail without it); fill;
  the sky and ground tier branches; Low's landscape render height; Firefox's and WebKit's
  governor under load; a 24 Hz display (accepted as borderline, not tested to hold).
