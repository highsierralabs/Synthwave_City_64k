---
id: T12-camera
title: The ride
status: draft
depends_on: [T00, T02]
owns: [src/camera/**, tests/camera/**, plans/T12-camera.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/engine.ts, src/plan/index.ts, docs/original/behaviour.md]
budget: 4300
updated: 2026-12-06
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
`plazaCount`, `collide(v: Float64Array, r)`, `heightAt` (viewpoints only), `hashInts`, `rngSeed`,
`rnd`, `rndRange`, `rndInt`, `rndChance`, `rngGet`, `rngSet`.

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

Of these, T00's stub list has `cameraInit(element)`, `cameraMode(mode)` and `cameraView(n)`; the
`onAction` argument, `cameraInput` and `cameraSpeed` are asked of T00 (section 11 once filed).

**File layout.** Unit tests cannot import a module that imports `.glsl` (AGENTS.md), and
`engine.ts` may. So the logic is pure and lives apart from the wiring: `tour.ts` (generator and
evaluator), `rig.ts` (phases, free look, lens, join, blend, ease, free flight and its springs),
`input.ts` (the input state as module-level numbers and the recognisers for double tap, pinch and
wheel, fed plain numbers), `views.ts` (viewpoints), all importing only `contracts.ts` and
`plan/`; `index.ts` alone imports `engine.ts` and touches the DOM.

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

- [ ] Not started.

## 9. Surprises and discoveries

None yet.

## 10. Decision log

None yet.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished.
