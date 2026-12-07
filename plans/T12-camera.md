---
id: T12-camera
title: The ride
status: in-progress
depends_on: [T00, T02]
owns: [src/camera/**, tests/camera/**, plans/T12-camera.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/engine.ts, src/plan/index.ts, docs/original/behaviour.md]
budget: 7600
updated: 2026-12-07
---

# T12: the ride

## 1. Purpose

The city is seen from a drone on an endless tour that cruises avenues, banks through
intersections, skims the street, climbs and orbits a megatower. The viewer can look around
without leaving the tour, take the controls and fly, with buildings solid, and hand control back;
with a mouse and keys, or with fingers.

## 2. Context and orientation

- Design: `architecture.md` §3.4 (`P` is the pose, written by whoever drives the camera; `S` the
  settings), §3.5 (updates run before the engine wraps `P` and builds the matrices), §3.6 (air above
  every road is free at any height: that is why the tour cannot hit anything), §3.9 "Camera", §4.4
  (the pose convention), §5.5 (reduced motion). Way of working: `AGENTS.md`, especially "Hot paths"
  and "Writing for the packer".
- What to build, feature by feature: `docs/original/behaviour.md` §3, `CAM-01` to `CAM-09`, and §5
  (the operator's tuning of 2026-11-17: `LOOK_HOLD` 2 to 5 s, return omega 2.4 to 1.6, drag and pan
  "feel right").
- The original (read-only, `C:\highsierralabs\Synthwave_City`): `src/camera/tour.ts` (route
  generator and pose evaluator: read it whole, it is the heart of this task), `rig.ts` (phases, free
  look, lens, join and blend, viewpoint glide), `flight.ts` (free flight, `moveAndSlide`,
  `stepTowards`, `springValue`), `input.ts` and `dom.ts` (bindings, double tap, pinch, wheel, pointer
  lock, focus rule), `viewpoints.ts`, `tile.ts`, `src/contracts/camera.ts`; its tests in
  `tests/unit/camera/` (the list of behaviours worth testing), and `plans/T11-camera.md` (the
  measurements: no collision in 30 simulated minutes, at least 3.76 m from the building line, 6.1
  to 6.8 microseconds a pose).
- The flat model: `C:\highsierralabs\Synthwave_City_html\src\camera\` (a module-state tour and an
  input array `IN` written by listeners) and its `plans/T11-camera.md`.
- Terms. *Leg*: a straight run along a road centre line between intersections. *Segment*: one
  record of the route ring (13 float64: start time, duration, start position, velocity, look kind,
  target, height, strength). *Smooth*: the route convolved with a triangle kernel of half-width 2.6 s,
  integrated exactly by Simpson's rule. *Phase*: tour, free, join, blend, ease (`CAM-03`). *Free
  look*: the viewer's offset on the tour (`CAM-07`).
- The tour does not have to repeat the original shot for shot (design §1.3); it follows its rules
  and constants. Its random stream is T02's mulberry32 (`rngSeed`, `rnd`), kept apart with
  `rngGet` / `rngSet`, so the tour is a pure function of (plan, seed, time) as R8 needs.

## 3. Scope

Owned: `src/camera/**`, `tests/camera/**`.

Features answered for: `CAM-01` to `CAM-09` (`docs/original/behaviour.md` §3). The free look on
the tour is kept exactly as the operator tuned it on 2026-11-17 (hold 5 s, return spring of omega
1.6, a pinch or wheel zoom that stays, a double tap or double click to take over, drag follows
the pointer), and the touch controls as they play-tested them (drag to look, hold to fly, second
finger to boost).

The tour keeps the original's core (legs along road centre lines at constant speed, a triangle
kernel in time, the corner speed limits) and its programme of scenes; the extras around it are
where bytes come from.

Per-frame CPU work is counted: the tour's pose is a handful of arithmetic per frame, with no
allocation.

Optional, first to go, in order: the gamepad (`FEAT_GAMEPAD`); `CAM-09` photo mode
(`FEAT_PHOTO`, shared with the app shell); the look-at-landmark kernel; the five-tap view
smoothing reduced to three; `CAM-05` viewpoints 1 to 6 (`FEAT_VIEWS`).

## 4. Interfaces

**Consumed from `src/contracts.ts`** (T00's; what T12 needs, for T00 to check):

- `P` with the original's `CameraPose` slots (x, y, z, yaw, pitch, roll, fov in degrees): yaw 0
  looks along -z, positive yaw turns left, positive pitch looks up, order yaw then pitch then roll.
- `S` slots read every frame: reduced motion (0 or 1, kept live by the app).
- Constants: `TILE`, `CELL`, `CELLS`, avenue spacing, corridor half-widths 12 and 20, field of
  view 62.
- **Action codes** (numbers), for the camera to tell the app what happened: menu (Esc, or pointer
  lock lost unasked), mute (M), stats (H), mood (T), photo (P), station (R), now-tour, now-free,
  and viewpoint `n` (0 to 5). The app turns them into toasts and HUD changes (T13).
- Switches: `FEAT_GAMEPAD`, `FEAT_PHOTO`, `FEAT_LOOK` (look-at-landmark kernel), `FEAT_VIEW5`
  (five taps; three when off), `FEAT_VIEWS`.
- `DEV` defined as true under Vitest, so DEV-only counters can be read by unit tests.

**Consumed from `src/engine.ts`:** `addUpdate(fn)`, with `fn` given the clamped `dt` in seconds and
the engine time; `dt` is 0 when the harness or `?t=` sets the time by hand (the original's
"scrub": the tour time then equals the engine time).

**Consumed from `src/plan/index.ts`** (T02): `cells` (height byte), `landmarks`, `megaCount`,
`plazaCount`, `collide(v: Float64Array, r)` (mutates `v`, returns true when it moved; looks only at
the boxes of the cell `v` is in; `r` capped at 11), `heightAt` (viewpoints only). Landmarks are
`LM_N` float32 each: megatowers tallest first, then plazas, then the one downtown at index
`megaCount + plazaCount`. All are module bindings that `buildPlan` reassigns: read them after
`boot()`, never cache them at load.

**Consumed from `src/rand.ts`** (T00; amended 2026-12-06, the plan said `plan/`): `hashInts`,
`rngSeed`, `rnd`, `rndRange`, `rndInt`, `rndChance`, `rngGet`, `rngSet` on the one shared stream
`RNG`. `buildPlan` leaves it on its last fork, so the tour `rngSet`s its own saved stream before
every draw and `rngGet`s it back after.

**Consumed from `src/contracts.ts`, as built** (amended 2026-12-06): `P` is a `Float32Array(8)` that
the engine wraps into the tile in place each frame, so the camera keeps float64 state and writes
`P` wrapped; `S[S_MOTION]` (reduced motion, written by the app) and `S[S_MODE]` (written by the
camera); `S[S_SEED]` seeds the tour; `ACT_MENU` 1, `ACT_MUTE` 2, `ACT_STATS` 3, `ACT_MOOD` 4,
`ACT_PHOTO` 5, `ACT_STATION` 6, `ACT_TOUR` 7, `ACT_FREE` 8, `ACT_VIEW + n` (10 + n).

**Provided by `src/camera/index.ts`** (replacing T00's stub):

- `cameraInit(element: HTMLElement, onAction: (action: number) => void): void`: starts the tour
  from the opening shot, registers the update that writes `P`, listens for pointer, wheel and touch
  on `element` (and sets its `touch-action` to `none`), keys, blur and visibility on the window,
  pointer-lock changes and, under `FEAT_GAMEPAD`, gamepads.
- `cameraMode(mode: number): void`: 0 tour (Back to tour, as Space), 1 free.
- `cameraView(n: number): void`: glide to viewpoint `n`, 0 to 5 (`FEAT_VIEWS`).
- `cameraInput(on: boolean): void`: the app turns input off while its menu is open (the original
  detached it; the tour keeps flying). Esc is reported even when off.
- `cameraSpeed` (live binding, metres per second) for the stats overlay.

All five are already in T00's stub as built (`src/camera/index.ts`), with these signatures;
nothing is asked of T00 (amended 2026-12-06).

**The harness and the runner, as built** (amended 2026-12-06): `dev/harness/index.ts` mounts the
camera with `tour=1` and passes `() => {}` as `onAction`, so scenarios read actions from a DEV hook
the camera sets (`window.__C`). With `t=` the harness draws frozen frames through `frame(t)` (`dt`
0: a scrub, tour time = `t`); without `t` it runs the live loop. `scripts/input.mjs` opens
`?tour=1&t=0`; a scenario that needs real time reloads the page without `t`.
`node scripts/shot.mjs --tour 1 --layers probe,post --t T --frames N --dt s` takes a tour sequence.

**File layout.** Unit tests cannot import a module that imports `.glsl` (AGENTS.md), and
`engine.ts` may. So the logic is pure and lives apart from the wiring: `tour.ts` (generator and
evaluator), `rig.ts` (phases, free look, lens, join, blend, ease, free flight and its springs),
`input.ts` (the input state as module-level numbers and the recognisers for double tap, pinch and
wheel, fed plain numbers), `views.ts` (viewpoints), all importing only `contracts.ts` and
`plan/`; `index.ts` alone imports `engine.ts` and touches the DOM. **As built** (Decision log
2026-12-06): two pure files, `tour.ts` and `rig.ts` (rig, flight, viewpoints and the input state
in one, since the rig zeroes the input it consumes and an ES import binding cannot be assigned
from another module), plus `index.ts`.

## 5. Plan of work

**M1. The tour's core, and its bytes.** The riskiest part: it is the largest piece (the original's
`tour.ts` is 6.7 kB gzipped stripped), and it must never leave a road corridor. Port `CAM-01` and
`CAM-02` into module state: the segment ring (`Float64Array(256 * 13)`), `rewind` with the opening
shot and the 20 s pre-roll, rejoin starts, `pickScene` and its weights, `decide` (turn weights with
`interest`, leg lengths, altitude with `SLOPE` 0.26, speeds), `decideMega` (route, orbit, leave),
`cornerLimit` by bisection (19.0, 24.6, 31.3 m/s times 0.97) and the entry, cruise and exit
sections, `rebase` by whole tiles, `ensure` with the drop and rewind, `smooth`, `leftAccel`, `pose`
(path pitch, bank `0.24 tanh(lateral / 11)`, the look kernel under `FEAT_LOOK`) and `sample` (five
taps, weights 1, 2, 3, 2, 1 over 9; three taps under `!FEAT_VIEW5`). The tour's stream: save with
`rngGet` before generating, restore after. Proof: `tests/camera/tour.test.ts` corridor and
continuity tests (§6) pass for seeds 1984, 7 and 873145; `npm run size -- camera` with only the
tour wired is written into Progress. If the tour alone is over 2,200 packed bytes, stop and report:
the budget split below assumes it is not.

Working split of the 4,300 [I, to be replaced by measurements]: tour 2,100; rig with free look,
lens, flight, join and blend 1,100; input and DOM 800; viewpoints 300 (switch).

**M2. The rig on the tour.** Tour time by `dt * rate`, the scrub rule, reduced motion eased at
rate 2/s (`CAM-08`: clock times 0.6, bank 0), free look (`CAM-07`: offset added to the tour's yaw
and pitch, held `LOOK_HOLD` 5 s, then `springValue` with omega 1.6 from rest, the short way round,
total pitch within +-1.5), the lens (`tan(fov/2)` zoom between 25 and 85 degrees, followed at
14/s, back to 62 at 3/s off the tour, rounded to 0.05 degree), `P` written from float64 state with
x and z wrapped into the tile. Wire `index.ts` with `addUpdate`. Proof: the free-look and lens tests
pass; the harness with the camera mounted (§6) shows the tour flying.

**M3. Free flight and the hand-overs.** `CAM-04` (sphere 1.8 m, ceiling 1,500 m, pitch +-1.5,
`topSpeed`, response 3/s integrated exactly in steps of at most 1/120 s, `moveAndSlide` in moves of
at most 1.5 m, at most 96), the speed zoom and the lean (`CAM-03`), take-over keeping the velocity
and the panned view, the return (`startJoin`: nearest reachable road line probed every 1.5 m with
`collide`, the climb when boxed in, a new tour seeded `hashInts(seed, epoch)`, `stepTowards` with
omega 1.6 and reach 120, the turn spring omega 1.1, settle rules and 9 s timeout), the 2.5 s
quintic blend. Proof: the flight and rig tests pass.

**M4. Input.** `CAM-06` and `CAM-07`: the key table (W S A D and Up Down, Q E, Left Right turning
at 1.3 rad/s, Shift, Space, 1 to 6 and the numpad, Esc, M, H, T, P under `FEAT_PHOTO`, R), Ctrl,
Meta or Alt held ignored, auto-repeat of action keys ignored, a focused button or field keeps its
keys except Esc (typing a seed must not jump to viewpoint 1), blur and hidden reset held input;
mouse at 0.0022 rad/px, pointer lock on a left click in free flight with the held-button fallback,
lock lost unasked reported as menu once within 350 ms, never when the camera released it itself;
on the tour a drag pans and never locks, the wheel zooms (factor `e` per 667 px, `e` per 100 px
with Ctrl, clamped to +-1 per event) and is captured only on the tour; touch at 0.0045 rad/px, the
first finger steers and in free flight flies, a second finger boosts, the next finger steers from
where it is; pinch on the tour (ignored under 8 px apart); double tap and double click (300 ms,
12 px, 350 ms gap, 40 px; a second finger, a cancel or a change of pointer kind breaks it), a
double click also locking. Proof: the input tests pass.

**M5. Viewpoints and gamepad.** `CAM-05` under `FEAT_VIEWS`: the six poses from the downtown
landmark, the tallest megatower and the plaza nearest downtown, the rooftop search with
`heightAt`, each pushed out with `collide` (r 2, up to four times), a 1 s quintic glide (a cut
under reduced motion, or when `dt` is 0), then free flight. The gamepad under `FEAT_GAMEPAD`
(polled only once one connected; left stick, right stick at 1.3 rad/s, triggers, A or right bumper
to boost, dead zone 0.16 rescaled). Proof: the viewpoint tests pass; `npm run size -- camera` with
each switch off, recorded.

**M6. The browser run, the count, the bytes.** The scenarios of §6 in Chromium with real events;
the CPU count; the bytes against the budget, cutting from the Scope list in order if over.

## 6. Validation and acceptance

- `npx vitest run tests/camera` passes, including at least:
  - **Corridor:** 30 simulated minutes at 60 Hz for seeds 1984, 7 and 873145: at every frame the
    tour position lies inside a road corridor (within the line's corridor half-width minus 1 m of a
    grid line, in x or in z), `collide` with r 1.8 does not move it, y stays above 5 m, nothing is
    NaN. The minimum distance to the building line is printed (the original measured 3.76 m).
  - **Continuity:** per 1/60 s frame the position moves no more than speed times dt plus 1 mm,
    velocity changes by less than 0.4 m/s, yaw rate stays under 60 degrees a second, roll within
    +-0.24, pitch within +-1.2; the same time gives the same pose whatever was asked before
    (rewind), and the tour still answers after six simulated hours with wrapped coordinates.
  - **Free look:** after a drag the offset is unchanged at 4.9 s; from 5 s it returns from rest
    without overshoot, the short way round, and 3 s later is under 5% of where it started
    (critically damped from rest at omega 1.6: 4.8%); pitch plus offset stays within +-1.5 and
    dragging back answers at once; a zoom stays for the tour and eases back to 62 when it is left.
  - **Free flight:** the same path at 30, 60 and 144 Hz (to 1.5% of the distance flown); a 945 m/s
    boost with 100 ms frames does not tunnel through a wall; it slides along a wall; it stays
    between 1.8 m and 1,500 m; it crosses the tile edge without a jump.
  - **Hand-overs:** take-over keeps velocity and view; the return never enters a box (sampled every
    frame with `collide`), ends on the tour, and the blend lasts 2.5 s and ends exactly on it; boxed
    in, it climbs over the roofs first.
  - **Input recognisers:** double tap and its failures (slow, far, long, moving, pinching,
    cancelled, mixed kinds), wheel and pinch factors, the focused-field rule.
  - **Count:** DEV counters show, per tour frame, at most 5 poses (3 with `!FEAT_VIEW5`), 10
    `smooth` integrals and 45 route lookups, and per free-flight frame at 945 m/s at 60 Hz at most 2
    steps and 192 `collide` calls; the test prints microseconds per frame (not asserted: timings
    belong to T14 on an idle machine). Reading the update path finds no `new`, closure, array
    literal, spread or template string (AGENTS.md "Hot paths").
- **Browser run, real events** (Chromium on the GPU, the harness with the camera mounted, DEV on):
  `npm run input` with this task's scenarios in `tests/camera/` (the runner and its flag are T00's).
  Mouse drag on the tour turns the view without taking over and drifts back after 5 s; the wheel
  zooms and the zoom stays; a double click takes over; W held 1 s moves more than 30 m forward;
  Shift boosts; Space returns to the tour within 12 s; Esc and a lost lock report menu once. Touch
  through CDP `Input.dispatchTouchEvent` (multi-touch): one-finger drag looks, a held finger on the
  tour does not fly, a double tap takes over, then a held finger flies and a second finger boosts;
  two fingers pinch-zoom on the tour. Keys 1 to 6 reach six poses; digits typed in a focused text
  field move nothing; a window blur releases a held W. Each scenario prints one PASS line.
- `npm run check:task -- T12` exits 0.
- **Bytes:** `npm run size -- camera` at or under 4,300, and the cost of each switch, in Outcomes.
- **Frame cost:** the camera draws nothing; its CPU is the count above, and T14's `npm run measure`
  reports it on the tour.
- **Human checks** (eyes, hands, a real device): the tour's comfort over ten minutes (no queasy
  turns, the megatower orbit reads well; H-T11-1 was never answered); drag, hold and drift-back,
  pinch zoom and double tap on the operator's Android phone; hold to fly, second-finger boost and
  Back to tour there; mouse feel and pointer lock with Esc in a real desktop browser (headless
  Chromium may refuse the lock, so only the held-button path is tested by script).

**Fidelity table** (end state filled by the executor: kept / simplified (how) / cut (why, bytes)):

| Id | Feature | End state |
|---|---|---|
| CAM-01 | Route generator: opening shot, rejoin starts, scenes and weights, turning with interest, leg lengths, altitude, speeds, corner limits and sections, megatower visit and orbit | |
| CAM-01 | Looks at megatowers and the sun (`FEAT_LOOK`) | |
| CAM-02 | Pose: triangle kernel, look-ahead pitch, bank | |
| CAM-02 | View smoothing, five taps (`FEAT_VIEW5`) | |
| CAM-03 | Phases tour, free, join, blend, ease; take-over; return with climb; speed zoom; lens; lean | |
| CAM-04 | Free flight with sliding collision | |
| CAM-05 | Viewpoints 1 to 6 (`FEAT_VIEWS`) | |
| CAM-06 | Keys, mouse and pointer lock, touch, focus rule, blur reset | |
| CAM-06 | Gamepad (`FEAT_GAMEPAD`) | |
| CAM-07 | Free look on the tour: drag, 5 s hold, omega 1.6 return, pinch and wheel zoom, double tap | |
| CAM-08 | Reduced motion | |
| CAM-09 | Photo mode key (`FEAT_PHOTO`; the effect is T13's) | |
| (dead) | `resumeSuggested` (never read by the original's app) | cut by design |

## 7. Idempotence and recovery

The tour is a pure function of (plan, seed, time), so every test re-runs to the same numbers.
Browser runs use a throwaway profile under `.tmp/T12/` and close the browser, also on failure;
screenshots go to `shots/T12/`. If a scenario hangs, the runner's timeout ends it; check that no
browser process is left before reporting. Nothing outside this folder is written.

## 8. Progress

- [x] 2026-12-06 Plan sections 2 and 4 checked against the files as built and amended (Decision
  log). `status: in-progress`.
- [x] 2026-12-06 M1 code: `src/camera/tour.ts` (generator and evaluator, module state, the tour's
  own random stream). `tests/camera/tour.test.ts`, 9 tests, all pass (`npx vitest run
  tests/camera/tour.test.ts`, about 19 s):
  - corridor, 30 simulated minutes at 60 Hz: seed 1984 building line at least 3.76 m, y 6.3 to
    671.4 m, speed 13.5 to 58.5 m/s, yaw rate peak 41.0 deg/s, roll peak 10.3 deg; seed 7: 3.76 m,
    6.6 to 793.4 m, 13.5 to 61.2 m/s, 45.6 deg/s, 10.3 deg; seed 873145: 3.77 m, 6.1 to 744.2 m,
    13.4 to 60.6 m/s, 44.2 deg/s, 10.3 deg (the original measured at least 3.76 m, 6 to 793 m,
    13.5 to 61.9 m/s, 37.7 to 45.6 deg/s, peak roll 10.3 deg). `collide(r 1.8)` never moved it.
  - continuity (20 min), rewind (same pose after the buffer dropped the start), six hours,
    rejoin start on the given road, the count (exactly 5 poses, 10 integrals, 45 route lookups a
    frame; 7.5 microseconds a frame, not asserted, siblings running).
  - Seen failing once: `LIMIT2` (avenue corners) raised to 45 m/s made the corridor test fail:
    "seed 1984 t 199.77: 0.89 m from the building line at 4499.1, 1900.1". Restored.
- [x] 2026-12-06 Code written for M2 to M5 as well, in `src/camera/rig.ts` (rig, free look, lens,
  flight, join, blend, ease, viewpoints, the input state and recognisers) and
  `src/camera/index.ts` (DOM, pointer lock, focus rule, gamepad poll). Typecheck clean. **Not yet
  tested** beyond one tour sequence in the browser (below): no rig, flight, input or viewpoint
  unit tests, no `npm run input` scenario, no reduced-motion run.
- [x] 2026-12-06 Browser, the camera mounted: `node scripts/shot.mjs --tour 1 --layers probe,post
  --t 30 --frames 3 --dt 4 --size 800x450 --out shots/T12/tour.png`, RTX 4070 SUPER (D3D11), no
  console error. Poses: t 30 (4480, 118.8, 5260.3) yaw -0.007; t 34 (4491.1, 115.6, 5136.4) yaw
  -1.07, roll -0.168; t 38 (4604.6, 116.4, 5120) yaw -1.477. Seen in `tour_1.png`: the probe city
  from about 115 m, banked about 10 degrees into a right turn from the avenue x = 4480 onto the
  street z = 5120.
- [x] 2026-12-06 `npm run check:task -- T12`: PASS (0 type errors in T12's paths, tests/camera 9
  of 9, 0 import violations, plan ok).
- [x] 2026-12-06 **Bytes, and the M1 stop line.** `npm run size -- camera`: **8,104** against
  4,300 (whole program 62,818 quick-packed; file 59,718, room 5,818, still stubs: app, gov).
  Breakdown with `.tmp/T12/measure.mjs` and `measure2.mjs` (the same build as `size`, chosen files
  stubbed): **the tour alone 3,486** (after one restructuring pass; 3,646 before), so over the
  plan's 2,200 stop line; rig and index about 4,100; and 546 of the 8,104 are T02's `collide` and
  `heightAt`, which only the camera reaches, so they leave with it (T02 measured its 4,458 "with
  every export read", so they are counted twice). Switches, each alone: `FEAT_GAMEPAD` 186,
  `FEAT_PHOTO` 0, `FEAT_LOOK` 410, `FEAT_VIEW5` 8, `FEAT_VIEWS` 538; all five off 6,948 (tour
  3,100 then). One pass of structural compaction (poses as 9-float arrays, one mix helper for the
  blend and the glide, component loops in the physics, merged short-leg cases) saved about 480.
- [ ] **Stopped here, as M1 says** ("If the tour alone is over 2,200 packed bytes, stop and
  report"). `status: blocked` until the orchestrator decides the camera's budget (section 10,
  last entry, lists the options measured). To resume: M2 to M6 below, in order, on the code that
  is already in `rig.ts` and `index.ts`: unit tests (free look hold and spring, lens, flight at
  30/60/144 Hz, tunnelling at 945 m/s, slide, ceiling, tile edge, hand-overs, recognisers, count),
  each seen failing once; the `npm run input` scenarios (section 6); reduced motion emulated; the
  six viewpoints in pictures; then bytes again, cutting from the Scope list in order if the
  budget decided needs it.

## 9. Surprises and discoveries

- **The camera is about twice its budget as the original is built.** The original's camera is
  18,626 bytes gzipped stripped; the 4,300 assumed a cut to 23%. Ported faithfully in the flat
  style it packs to about 7,550 of its own (41%), and the tour alone to 3,486 against the 2,100 the
  plan's working split gave it. Minified camera code packs at only about 2.1 to 1 here.
- `npm run size -- camera` counts 546 bytes of T02's code (`collide`, `heightAt` and their
  helpers): nothing else calls them, so stubbing the camera drops them too.
- The tour as ported reproduces the original's measured envelope to the printed digit (3.76 m,
  10.3 degrees, 45.6 deg/s for seed 7), which says the port is faithful, not just safe.
- In TypeScript 6 with `noUncheckedIndexedAccess`, a compound assignment on a typed-array element
  (`a[i] += x`) is an error (TS2532); write `a[i] = a[i]! + x`.

## 10. Decision log

- 2026-12-06. **Plan amended to the files as built** (sections 2 and 4): `hashInts` and the `rng*`
  functions are in `src/rand.ts`, not `plan/`; all five exports of `index.ts` already exist in
  T00's stub with the signatures this plan asked for, so nothing is asked of T00; the action
  codes, `S_MOTION`, `S_MODE`, `S_SEED` and how the harness and `npm run input` mount the camera
  are recorded in section 4.
- 2026-12-06. **Two pure files instead of four.** `tour.ts`, and `rig.ts` holding the rig, flight,
  viewpoints and the input state: the rig zeroes the input it consumes, and an ES import binding
  cannot be assigned from another module (a shared typed array would cost an index on every
  access). `index.ts` alone touches the DOM and the engine.
- 2026-12-06. **The tour sets its own stream and does not restore the shared one.** It
  `rngSet`s its saved stream before generating and `rngGet`s it back after; AGENTS.md has every
  user of `rand.ts` set its own stream before drawing, so restoring would be bytes for nothing.
- 2026-12-06. **Corner limits hardcoded**, 19.02, 24.55 and 31.33 m/s: the original's bisection
  times 0.97, rounded down (19.0269, 24.5588, 31.3385); the test recomputes them.
- 2026-12-06. **A short leg flies at one speed** whenever it lacks room for both corner sections
  and 12 m of cruise; the original split the middle case into two corner sections. The speed is
  at most each corner's limit, so the corridor guarantee holds (the corridor tests pass).
- 2026-12-06. **With `FEAT_LOOK` off, the generator also stops drawing the look choices,** so the
  route differs from the switch-on route (the same build is still deterministic).
- 2026-12-06. **One input accumulator for look and pan.** The phase when an event arrives decides
  whether a drag is the tour's free look or free flight's view; per-finger last positions replace
  the original's separate anchor (the next finger steers from where it is, as before).
- 2026-12-06. **The speed readout is 0 during a viewpoint glide** (the original differenced the
  glide); the glide's velocity is used by nothing else.
- 2026-12-06. **In DEV only, `cameraInit` reads `prefers-reduced-motion` into `S[S_MOTION]`** (the
  harness has no app to do it) and keeps a log of actions in `window.__C` for the scenarios.
- 2026-12-06. **Stopped at the M1 stop line; the budget is the orchestrator's call.** Measured
  options: (a) everything as the original, 8,104 (7,558 of the camera's own); (b) the plan's
  whole "Optional, first to go" list off, 6,948; (c) the tour itself made smaller (the megatower
  visit and orbit, the programme of scenes, the looks), which this task cannot decide alone:
  architecture.md 3.9 names the programme of scenes and R4 (A3) puts the tour and the controls
  last, after the menu extras, the radio and the picture. At the time of measuring the file was
  59,718 with app and gov still stubs (2,900 and 500 budgeted), so option (a) leaves about 2,400
  under the cap if nothing else grows.

- 2026-12-06 19:35 (orchestrator) **Ruling on the M1 stop line: the tour stays whole; continue,
  budget 7,600, provisional.** Reasons and conditions:
  - The tour as built reproduces the original's measured figures (3.76 m from the building line,
    the same scenes and limits) and is the first thing a viewer sees. It is "the same ride" of the
    agreed list (A1) and is not cut by this task or by the orchestrator. 3,486 bytes is its price.
  - 546 of the camera's 8,104 are the plan's `collide` and `heightAt`, which only the camera
    calls; they were already counted in T02's 4,458. The camera's own code is about 7,560.
  - The rest (rig, free look, lens, flight, hand-overs, viewpoints, recognisers, DOM, pointer
    lock, gamepad) is about 4,070 bytes and is **untested**. Finish and test it first (M2 to M5 as
    the plan says: the operator tuned these gestures on their own phone). Then spend one bounded
    pass on its size: one recogniser table instead of separate handlers, one listener function,
    shared easing. Keep a change only if `npm run size -- camera` drops and the tests and the
    input run still pass.
  - The whole build is running a few thousand bytes over the cap before cuts. The squeeze (T16)
    pays in R4's order, and this task's own switches are among the first rungs: `FEAT_GAMEPAD`
    (186) and `FEAT_PHOTO` are menu extras; `FEAT_VIEWS` (538) and `FEAT_VIEW5` follow them.
    `FEAT_LOOK` (410, the look-at-landmark kernel) is part of the ride and goes with the picture.
    Each must stay a real, measured cut point.
  Design D-20.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished: stopped at the M1 stop line (section 8).
