---
id: T13-app-shell
title: The page
status: done
depends_on: [T03, T04, T05, T06, T07, T08, T09, T10, T11, T12]
owns: [src/main.ts, src/app/**, tests/app/**, plans/T13-app-shell.md]
reads: [architecture.md, AGENTS.md, src/**, docs/original/behaviour.md]
budget: 2900
updated: 2026-12-07
---

# T13: the page

## 1. Purpose

Opening the file shows the title over the city already flying, then ENTER starts the sound. The
menu has Mood, Detail, Frame rate, Sound, Radio, Screen, City and Full screen; choices are
remembered; the HUD says which mode you are in and how to steer; on a phone there are buttons for
the menu, full screen and Back to tour. This is where the parts become the one file.

## 2. Context and orientation

- Design: `architecture.md` §1.1 and R1, R4, R5, R9, R10; §3.4 (`S` is written by the app and read
  by the engine, audio and camera); §3.5 (frame flow); §3.9 "App"; §5.1 (the cut ladder and the
  rule that the gate fails over 65,536 bytes from this task on); §5.2 (tiers); §5.5 (robustness);
  §5.6 (start-up: first frame within 1 s here, 3 s with the CPU slowed 4x); §6.1 rows R1, R5, R9,
  R10. Way of working: `AGENTS.md`, "Writing for the packer" ("One string for markup").
- What to build: `docs/original/behaviour.md` §4, `APP-01` to `APP-18`, every visible string
  quoted there, and §5 (the operator's requests and decisions: full screen on Android, Back to
  tour, the City row, five stations with frequencies on the buttons, the menu does not pause the
  music, choosing a station before ENTER does not start the sound).
- The original (read-only, `C:\highsierralabs\Synthwave_City`): `index.html` (markup lines
  240 to 327, CSS above them, metadata lines 4 to 13), `src/app/app.ts` (boot and the action
  handlers), `ui.ts` (row building, captions, aria labels), `settings.ts` (storage, `pickTier`,
  step-down), `fullscreen.ts`, `seed.ts`, `src/main.ts`; `plans/T12-app-shell.md` for the
  reasoning behind each operator request.
- The flat model: `C:\highsierralabs\Synthwave_City_html\src\main.ts` builds the whole page with
  one `innerHTML` assignment of markup and style, using unknown one-letter tags as cheap style
  hooks, and keeps page state in classes on `<body>`; its `plans/T12-app-shell.md`.
- The container (T00's `tools/pack`) hands the program a document and runs it; everything the user
  sees, including `<title>` and the metadata, comes from the program's one markup string.

### Reconciled with what was built (orchestrator, 2026-12-06)

This plan was drafted before the contracts existed. Where a line below disagrees with sections 3
to 6, **the line below wins**; the code wins over both.

- **The seed lives in `S`.** `S` is a `Float64Array` (`src/contracts.ts`), so `S[S_SEED]` holds
  every seed exactly. The app writes `S[S_SEED]` (and nothing else has to) **before**
  `boot(canvas)`; `boot` calls `buildPlan` itself. The app never calls `buildPlan`. So
  "Surveying the city" and "Raising the towers" cannot be two calls: show one status before
  `boot` and the next before the layers' `init` calls (the program compiles are the long part),
  with a painted frame between.
- **Device defaults are the engine's.** `boot` sets `touch` (1 on a touch-first device), the
  tier (Medium on touch, High otherwise) and `S[S_CAP]` (60 on touch, 0 otherwise). The app
  applies stored settings and `?q=` **after** `boot`, with `setTier`, `setMood(m, 1)` and
  plain writes to `S` (`S_CAP` 0, 60 or 30; `S_SOUND` 0 off, 1 on; `S_STATION`; `S_CRT` 0 or
  0.7; `S_MOTION` 0 or 1, kept live from the media query's change event).
- **Hooks that exist:** `onLost(fn)` (context lost), `onTier(fn)` (the governor or anyone changed
  the tier: keep the Detail row and the stored setting in step), `frameMs`, `cpuMs`, `scale`,
  `tier`, `frames`, `touch` exported from `src/engine.ts`. The governor (`src/gov.ts`) is a stub
  until T14; call `govInit()` as the stub entry does.
- **The entry today** is T00's stub (`src/main.ts`, `src/app/index.ts` with an empty
  `appStart`): it shows the order the modules were tested in. You replace both files.
- **Stations.** `STATION_TABLE` (one packed string) and `STATIONS` are in `src/contracts.ts`;
  the menu reads them. With `FEAT_STATIONS5` off only the first three are on air: the Radio row
  and the R key follow it. With `FEAT_CRT` off the Screen row has nothing to set: hide it.
- **Audio:** `audioStart()` only inside a gesture handler (it makes the playback-audio
  declaration for an iPhone on Silent, design R9, before it creates the context: do not create
  or resume a context anywhere else); `audioMute(on: boolean)`; `audioStation(i)`;
  `audioHidden(on)`.
- **Camera:** `cameraInit(canvas, onAction)` with the `ACT_*` codes of `src/contracts.ts`
  (`ACT_VIEW + n` for a viewpoint); `cameraInput(false)` when the menu opens and `true` when it
  closes; `cameraMode(0)` for Back to tour; the camera writes `S[S_MODE]`. `tests/camera/*.input.mjs`
  show how an input scenario is written for `npm run input`; yours go in `tests/app/`.
- **The page has no doctype** (the container writes none), so it renders in quirks mode in every
  engine; Firefox says so in its console. Write CSS that does not depend on standards mode, and
  look at the menu in all three engines.
- **The cap and the switches.** `src/features.ts` is not yours. With every switch on the
  assembled file will be several thousand bytes over 65,536, and `npm run gate` fails at the
  build step until switches are off. Use `npm run build -- --off FEAT_A --off FEAT_B` (and the
  same on `size`, `smoke`, `shot`) for your candidate. In M4, measure the ladder in the order of
  design §5.1 (menu extras: the stats overlay, photo mode, the gamepad, the keys table, the
  title's ornament, and last of them the typed seed field; then the radio: `FEAT_AMBIENCE`,
  then `FEAT_VARIANTS` and `FEAT_SWING` in the order of T11's plan, then `FEAT_STATIONS5`;
  then `subtle` picture switches, cheapest loss of fidelity per byte first,
  using each layer plan's own switch table), and **report the list that brings the file to at
  most 65,280** (256 bytes of room) with the bytes each rung saved, measured cumulatively in that
  order. The orchestrator sets the defaults in `src/features.ts`. Every row and key whose switch
  is off must vanish cleanly (no dead button, no dead key, no keys-table row).
- **Bytes are the first risk, so measure first.** The budget of 2,900 is a starting value; the
  planner's own estimate was 3,000 to 3,600. Report the number after M1 in Progress and keep
  going; do not stop for it. What matters is the whole file and that nothing the operator asked
  for in the original (full screen, Back to tour, the City row, the Radio row with frequencies)
  is lost.

## 3. Scope

Owned: `src/main.ts`, `src/app/**`, `tests/app/**`.

Features answered for: `APP-01` to `APP-18` (`docs/original/behaviour.md` §4), with these
differences from the original, all from the design: Detail changes live, with no reload; a new
**Frame rate** row (30, 60, Display; 60 by default on a touch-first device, Display otherwise,
design R5); first run picks Medium on a touch-first device and High otherwise.

Kept because the operator asked for them in the original (`behaviour.md` §5): full screen on
Android (menu row and HUD button), Back to tour, the Radio row and R key, the City row, and the
decisions recorded with them (frequencies on the radio buttons, the menu does not pause the
music, choosing a station before ENTER does not start the sound).

The whole page (markup, CSS, title art) is built by the program from one string each; the
original's page is 5.3 kB gzipped on its own and has to come down several-fold.

From this task on the gate fails a build over 65,536 bytes. If the assembled file is over, this
task turns off switches in the order of design §5.1 until it fits, records each, and leaves the
measuring to T16.

Optional, first to go, in order (this is R4's menu ladder): `APP-04` the stats overlay
(`FEAT_STATS`); photo mode (`FEAT_PHOTO`); the keys table in the menu; the title art's stripes and
shadows; the typed seed field (`FEAT_SEED`; `?seed=` and New stay).

## 4. Interfaces

**Consumed from `src/contracts.ts`** (T00's; what T13 needs, for T00 to check):

- `S` slots it writes: mood (0 Sunset, 1 Midnight, 2 Miami), tier (0 Low, 1 Medium, 2 High),
  frame-rate cap (0 display, 30, 60), muted, station (0 to 4 in dial order), screen look (0 clean,
  0.7 CRT), reduced motion. **Not the seed:** `S` is a `Float32Array` (design §3.4), which cannot
  hold every seed from 1 to 4294967295 exactly (above 16,777,216 it rounds). The app keeps the seed
  as a number and passes it to `buildPlan` (see the final report; T00 decides where the seed
  lives).
- The action codes the camera reports (menu, mute, stats, mood, photo, station, now-tour,
  now-free, viewpoint `n`).
- The station text (frequency, name, genre for the five stations, `behaviour.md` AUD-10), as one
  packed string, shared with T11.
- Switches: `FEAT_STATS`, `FEAT_PHOTO`, `FEAT_KEYS` (keys table), `FEAT_LOGO` (title stripes and
  shadows), `FEAT_SEED`, plus T12's `FEAT_VIEWS` (the viewpoint names and the keys-table row).

**Consumed from the modules** (signatures are the stubs T00 writes; T13 calls, never edits):
`buildPlan(seed)` (T02); `boot(canvas)`, `run()`, `setTier(q)`, `setMood(m, snap)`, `frameMs`,
`scale`, `tier` and a context-lost hook (asked of T00: the loop is stopped while lost, so an update
cannot notice it) from `engine.ts`; each layer's and `post`'s `init()`; `govInit()`;
`audioStart()`, `audioMute(on)`, `audioStation(i)`, `audioHidden(hidden)` (T11); `cameraInit(canvas,
onAction)`, `cameraMode(mode)`, `cameraView(n)`, `cameraInput(on)`, `cameraSpeed` (T12).

**Provided:** `src/main.ts`, the entry of the shipped file. It provides nothing to other modules.
`src/app/settings.ts` (pure, no DOM: parse and write the stored settings, parse a seed, the first-run
tier, the step-down rule) is what `tests/app/` unit-tests.

## 5. Plan of work

**M1. The page and the boot order, with the size known at once.** The risk is bytes: the menu
text, the keys table, the hints and the CSS together may not fit 2,900 [I: the earlier build's
smaller page and the original's 1.6 kB gzipped body suggest about 3,000 to 3,600 before switches].
Write the one markup string (every element of the table below) and the one style string, then the
boot, in this order (`APP-01`, design §5.6):

1. Build the page; read `?` parameters and the stored settings; choose the seed (`APP-10`); `coarse
   = matchMedia('(pointer: coarse)')`; reduced motion; the first-run tier and frame cap.
2. Show the title with status "Booting the grid"; wait one animation frame so it paints.
3. "Surveying the city": `buildPlan(seed)`. "Raising the towers": `boot(canvas)`; false shows the
   no-WebGL2 message and stops.
4. Write `S`, `setTier`, `setMood(m, true)`; `init()` post, then sky, ground, buildings, street,
   air, beams, holograms (programs compile here, behind the title); `cameraInit(canvas, onAction)`;
   `govInit()`. Any exception shows the start-up failure message.
5. Listeners: resize is the engine's; reduced-motion change; visibility (`audioHidden`, save); the
   context-lost hook. `run()`. After four frames: clear the step-down mark, save, status "Ready",
   the menu with ENTER focused; `?autostart=1` enters without a gesture (no sound).

Proof: `npm run size -- app` with the full markup, written into Progress before anything else is
added; the title picture over the flying city; the no-WebGL2 picture.

**M2. The menu.** Every row (`APP-02`, table below) wired to `S`, the engine, audio and camera:
Mood eased, no toast; Detail live through `setTier`, no reload; Frame rate; Sound; Radio (tunes at
once if playing, else only chooses, never starts the sound); Screen; City (Go with a valid new
number stores it, sets `?seed=` and reloads with `location.replace`; invalid marks the field
magenta, shows the note and focuses it, typing clears the mark; same number does nothing; New rolls
`1 + floor(random * 999999)`, never the current, eight tries); Full screen (`APP-08`: standard API
with `navigationUI: 'hide'`, state from `fullscreenchange` only, the hint where there is no API, the
row hidden when launched standalone). ENTER: the first time `audioStart()` inside the click, then
Resume. Opening the menu (Esc, ≡, lock lost) calls `cameraInput(false)`, leaves photo mode, keeps
the music and the tour going; Esc in the menu after a first entry resumes. Stored settings
(`APP-12`, `APP-13`) and URL parameters (`APP-14`). Proof: the unit tests and the menu pictures.

**M3. The HUD, keys and messages.** `APP-03` chip, hint (fades after 7 s, again on every mode
change), toast (1.8 s), the three touch buttons (tapping one gives up focus); the camera's actions
(keys table below); photo mode and stats under their switches; `APP-15` and design §5.5 messages;
reduced motion turns off CSS transitions and is written to `S`. Proof: pictures of each HUD state
on desktop and on touch emulation, and of the context-loss notice.

**M4. The whole file.** With every module real: the gate, smoke in three engines, the phone run,
the input run, start-up time, the size against the cap (§6). **If the file is over 65,536 bytes:**
turn switches off in the order of design §5.1 (photo, stats, gamepad, typed seed; then T11's radio
switches in their plan's order; then picture switches, `subtle` first, in the plans' order), one at
a time, rebuilding after each, until it fits. This task does not own `src/contracts.ts`, so it uses
the build's switch override (asked of T00) for the candidate and files a contract change request
for the defaults. Each switch goes into the Decision log with the bytes it saved; reaching the
picture rung is reported to the orchestrator at once. The ledger itself is T16's.

**M5. The page's bytes (reopened 2026-12-07).** The page cost 5,348 packed bytes with every switch
on and 4,306 with its own optional switches off, against 2,900; forty switches, every `subtle`
picture feature among them, were turned off to fit the cap, so each byte out of the page turns
picture back on. Goal: at or under 3,400 all on and 2,900 at the release's switches, **without
changing what the page does or shows**. Work: measure the whole file first (`.tmp/T13/m5.mjs`:
T00's stub page, the page at the M5 start (commit 07aa3cb) and the working tree, back to back, same
switches; all on from `.tmp/T13/allon`, a copy of the tree with every switch on); split the page's
cost by stubbing each part (`.tmp/T13/split.mjs`); take bytes out biggest first, one idea at a
time, keeping only what made the file smaller. Also in M5: the review round 2 findings in this
task's files (orchestrator, 2026-12-07), each confirmed by a failing check before its fix
(`tests/app/d-review.input.mjs`, `tests/app/settings.test.ts`), with its byte cost reported apart
from the squeeze. Proof: every check of section 6, the input scenarios on the release's switches and
on an all-on build, smoke and phone smoke, and fresh pictures (`shots/T13/g-*`) beside the `f-*`
set.

**What the user sees** (exact text; menu labels and buttons shown in capitals by CSS as in the
original):

| Element | Text |
|---|---|
| Title | "Welcome to" / "Synthwave City" / "The sun never sets on the neon" |
| Loading | bar; status "Booting the grid", "Surveying the city", "Raising the towers", "Ready" |
| Enter | "Enter", then "Resume" |
| Mood | "Mood": "Sunset", "Midnight", "Miami" |
| Detail | "Detail": "Low", "Medium", "High" |
| Frame rate (new) | "Frame rate": "30", "60", "Display" |
| Sound | "Sound": "On", "Off" |
| Radio | "Radio": "88.8", "93.3", "97.1", "101.5", "104.3"; caption "Sunset FM 88.8 · Outrun"; each button's title "Sunset FM · Outrun" and accessible name "Sunset FM 88.8, Outrun" |
| Screen | "Screen": "Clean", "CRT" |
| City | "City": number field (numeric keyboard, 10 characters, Go key), "Go", "New"; note "A whole number from 1 to 4294967295" |
| Full screen | "Full screen": "Off", "On"; or "Use Share → Add to Home Screen, then open it from there" |
| Keys (desktop, `FEAT_KEYS`) | Drag / wheel: Look / zoom on the tour; Double-click: Fly yourself; Mouse: Look; W A S D: Fly; Q / E: Down / up; Shift: Boost; Space: Tour on / off; 1 – 6: Viewpoints; T: Next mood; R: Next station; M: Mute; P: Photo mode; H: Stats; Esc: Menu (rows of switched-off features omitted) |
| Touch help (coarse) | "On the tour: drag to look · pinch to zoom · double tap to fly yourself" / "Flying: drag to look · hold to fly · second finger to boost · Back to tour returns to the ride" |
| Credit | "Everything you see and hear is generated by code. Inspired by Afterglow City." (link) |
| Mode chip | "Tour" / "Free flight" (hidden in free flight on touch) |
| Hints | desktop tour "Drag to look · wheel to zoom · double-click or W A S D to fly · Esc for the menu"; desktop free "W A S D to fly · Shift to boost · Space returns to the tour"; touch tour "Drag to look · pinch to zoom · double tap to fly · ≡ for the menu"; touch free "Hold to fly · Back to tour to ride along" |
| Toasts | "Sunset" / "Midnight" / "Miami" (T); "Sound off" / "Sound on" (M); "93.3 Obsidian" style (R); "Tour" / "Free flight" (mode); "Sunset Avenue", "Downtown Canyon", "Rooftop", "Panorama", "Megatower", "Plaza" (1 to 6) |
| Touch buttons | "≡" (menu), full-screen corner marks (inline SVG, enter and leave), "Back to tour" |
| Messages | no WebGL2: "Synthwave City needs **WebGL2**, and this browser or device is not offering it. Try a current Chrome, Edge, Firefox or Safari, and check that hardware acceleration is switched on."; start-up failure: "The city could not be started on this device." with the error in a code block; context lost: "Graphics context lost. Waiting to recover…", then a reload on restore (design §5.5) |
| Page | title "Synthwave City"; description, theme colour `#06021c`, the sun favicon, `viewport-fit=cover`, the home-screen metas (`APP-17`) |

**Keys** (reported by the camera as actions, `behaviour.md` CAM-06): Esc menu or resume; M mute
with toast; H stats (`FEAT_STATS`); T next mood with toast; P photo (`FEAT_PHOTO`); R next station
with toast; Space and 1 to 6 are the camera's own, the app shows the toast and HUD change.

**Stored settings and parameters.** One `localStorage` key of this build's own (not the original's
`synthwave-city/v1`: both builds may share an origin), every access wrapped, each field validated
alone, garbage giving defaults: tier, mood, muted, CRT, station, frame cap, step-down mark, seed.
Saved on every menu change and when the page is hidden, which also keeps a tier the governor
stepped down (design §5.4). Parameters: `?seed=`, `?q=` (this load only), `?mood=`, `?autostart=1`,
and `?t=` if the engine offers a way to pin its clock (else cut, recorded).

## 6. Validation and acceptance

- `npx vitest run tests/app`: settings round trip and garbage; seed parsing (digits only, 1 to
  4294967295, spaces trimmed, 4294967295 kept exactly); first-run tier and cap for coarse and fine
  pointers; the step-down rule (a boot that finds its own mark drops one tier, not below Low).
  Shown failing once.
- `npm run gate` exits 0 and the build prints a size at or under 65,536.
- `npm run smoke` passes in Chromium (renderer names the NVIDIA GPU), Firefox and WebKit, from
  `file://`: no error, no request, a non-empty frame, first frame within 1 s; and within 3 s with
  the CPU slowed 4x. `npm run smoke -- --phone` starts at Medium capped at 60 while the page ticks
  at 144, the saver gives 30, and the desktop run starts at High uncapped (R5).
- R10: `node scripts/shot.mjs --mode nowebgl` shows the WebGL2 message (picture opened); a forced
  context loss shows the notice and reloads on restore; a hidden tab stops the loop and suspends the
  sound, with no clock jump on return; reduced-motion emulation slows the tour and stops the CSS
  transitions.
- `npm run input` with this task's scenarios in `tests/app/` (the runner is T00's): ENTER starts
  the `AudioContext` (state `running`); a station chosen before ENTER starts nothing; Esc opens the
  menu and the music keeps playing; Resume; every row changes `S` and survives a reload; Detail
  changes without a navigation; City Go reloads with `?seed=`, an invalid number marks the field,
  New loads another city; Full screen toggles `document.fullscreenElement`; M, T, R, H, P show
  their toasts; on touch emulation the ≡, full-screen and Back to tour buttons work. One PASS line
  each.
- `npm run check:task -- T13` exits 0.
- **Bytes:** `npm run size -- app` at or under 2,900, the cost of each switch, and the whole
  file's size and room under 65,536, in Outcomes.
- **Frame cost:** the page draws nothing per frame; the stats overlay refreshes at most every
  400 ms. The original dims the canvas behind the title with a CSS `filter`; on a phone that can
  cost a compositing pass every frame [I], so dim with a translucent layer instead unless T14
  measures otherwise.
- **Human checks:** the menu and HUD on the operator's Android phone and tablet (Full screen,
  Back to tour, the City and Radio rows were H-T12-7 and H-T12-8 in the original, never
  answered); the title's look beside the original's; whether the frame-rate saver feels right.

**Fidelity table** (end state filled by the executor: kept / simplified (how) / cut (why, bytes)):

| Id | Feature | End state |
|---|---|---|
| APP-01 | Boot order, title over the flying city, progress | kept: title and status painted at about 25 ms in all three engines, "Raising the towers" shown through the compile; the city flies behind the menu. Simplified: three statuses ("Ready" dropped in M5: the menu replaced it in the same task, never painted), no progress bar (nothing can follow the compile), no loading glow; a program that will not link shows the start-up failure message instead of the menu (M5) |
| APP-02 | Title and menu: every row, Esc, ≡, landscape fit | kept; simplified look (one letter-spacing, one panel style, flat pressed colour, no loading glow); title size `min(9vw,14vh)` so a phone on its side keeps the title on one line and the menu scrolls; the original's extra tightening below 30rem tall was cut (30 bytes) |
| APP-03 | HUD: chip, hint, toast, touch buttons, notice | kept; fades by `Element.animate`; the hint wraps instead of running off a narrow phone |
| APP-04 | Stats overlay (`FEAT_STATS`) | kept behind the switch, three lines (fps, frame and CPU ms; scale, tier, city; radio, speed, altitude); no draw or triangle counts (not exported in the shipped build) and no audio state. Off in the candidate |
| APP-05 | Sound starts on the first ENTER only | kept: `audioStart` only in ENTER/Resume and Esc-resume handlers, wrapped so a browser without Web Audio still enters (Playwright WebKit) |
| APP-06 | Mood | kept (menu eased and silent, T with a toast, stored, `?mood=`) |
| APP-07 | Detail, now live | kept: `setTier`, no reload; the governor's changes come back through `onTier` |
| new | Frame rate row and first-run cap | kept: 30 / 60 / Display, and on a touch-first device 30 / 60 only, a stored Display restoring as 60 (R5, M5); first run is the engine's (60 on touch-first, display otherwise) |
| APP-08 | Full screen | kept: standard API with `navigationUI: 'hide'` (passed the packed-file test), state from `fullscreenchange`, hint where there is no API, nothing when launched standalone. Simplified: no webkit-prefixed pair (iPad Safari before 16.4 gets the hint); standalone detected by `display-mode` only, and tested before the API (M5); the HUD keeps inside the safe area under `viewport-fit=cover` (M5) |
| APP-09 | Back to tour on touch | kept |
| APP-10 | City row (`FEAT_SEED` for the typed field), `?seed=`, New | kept; with `FEAT_SEED` off the row shows the number and New |
| APP-11 | Radio row and R | kept, frequencies on the buttons, caption "NAME freq · GENRE"; three stations with `FEAT_STATIONS5` off. Simplified: no per-button title (the caption names the station) |
| APP-12 | Stored settings (the unused volume is dropped) | kept: one key `sc64`, a comma record, each field validated alone |
| APP-13 | First-run tier, step-down | kept; since M5 a mark caps the next boot at one tier under it, so a forced `?q=` converges to Low too (first-run tier is the engine's device default; the original's memory/cores rule is gone, as designed) |
| APP-14 | URL parameters | kept `?seed=`, `?q=low|medium|high` (this load), `?mood=sunset|midnight|miami`, `?autostart=1`; cut `?t=` (the engine has no way to pin the live clock) |
| APP-15 | Messages (no-script text only if the container carries it) | kept: no WebGL2 (shortened: "Try a current browser, with hardware acceleration switched on."), start-up failure with the error, context lost with reload on restore; no no-script text (the container carries none) |
| APP-16 | Debug API (tooling only; the smoke run's flags stay) | cut from the shipped file; DEV only `window.__A` (S, the kept tier, the mark) for tests |
| APP-17 | Page metadata | simplified: title, viewport with `viewport-fit=cover`, theme colour, `apple-mobile-web-app-capable`, an orange sun-disc icon; cut: description, `mobile-web-app-capable`, the status-bar style, the icon's stripes (about 70 bytes together) |
| APP-18 | UI colours and type; title stripes and shadows (`FEAT_LOGO`) | simplified palette (ink, magenta, cyan, yellow, orange, paper); stripes, two drop shadows and the overlay scanlines behind `FEAT_LOGO` (off in the candidate); reduced motion stops the transitions |
| CAM-09 | Photo mode's effect (`FEAT_PHOTO`) | kept behind the switch (HUD hidden, menu turns it off); off in the candidate |

## 7. Idempotence and recovery

Every command is safe to re-run; `dist/`, `.tmp/T13/` and `shots/T13/` are disposable. Browser
runs use throwaway profiles in `.tmp/T13/` and close every browser, also on failure. A failing
whole-app command in a file this task does not own is reported to its owner, not fixed (AGENTS.md
"Parallel tasks"). Switches turned off for the cap are listed in the Decision log so they can be
turned back on in one pass. Nothing outside this folder is written.

## 8. Progress

- [x] 2026-12-06 M1: `src/app/settings.ts` (pure: seed, stored record, step-down) with
  `tests/app/settings.test.ts` (11 tests, shown failing once with a sabotaged `stepDown` and seed
  limit); `src/app/index.ts` (one markup string, one style string, the HUD, the menu, the
  handlers) and `src/main.ts` (boot order, a painted frame before each slow step and between the
  layers' inits). **App bytes after M1: 5,388** packed (whole file 70,906 against 65,518 with T00's
  stub app and main, same build, `.tmp/T13/real.mjs`), against the budget of 2,900. First version
  was 6,240; the style was cut from about 2,040 to 1,478 quick bytes (one letter-spacing, one panel
  look, fewer colours) and the fades moved to `Element.animate`.
- [x] 2026-12-06 M2, M3: every row, ENTER/Resume, Esc, the keys' toasts, the touch buttons, full
  screen, the City row, stored settings, messages; `tests/app/a-desktop`, `b-touch`, `c-messages`
  `.input.mjs` drive the PACKED file (all switches on, 70,898 bytes): 31 checks, all ok.
- [x] 2026-12-06 M4: the ladder measured (quick and real, section 12); the candidate (40 switches
  off) built into `.tmp/T13/cand.html` (`node .tmp/T13/cand.mjs`) at **65,252 bytes**; app bytes
  in it 4,306 (65,252 against 60,946 for T00's stub app and main with the same switches).
- [x] 2026-12-06 Boot order changed after T00's start-up work (orchestrator's note): inits back to
  back, no paint between them, no progress bar (section 10). Every check re-run on the 65,252
  candidate: `npm run check:task -- T13` PASS; `npm run smoke -- --file .tmp/T13/cand.html` SMOKE OK
  (Chromium on the RTX 4070 SUPER, first frame 1,146 ms; Firefox 5,987 ms; WebKit 6,169 ms);
  `--phone` SMOKE OK (672 x 1497, 60.0 frames/s at 165 ticks/s; harness 30.0 / 59.9 / 164.9);
  `SC_PACKED=.tmp/T13/cand.html npm run input` INPUT OK (50 ok, 30 of them the app's, no FAIL).
- [x] 2026-12-07 M5 measured first (`.tmp/T13/m5.mjs`, whole file, T00's stub page against the
  page, back to back): at the M5 start the page cost 4,336 max / 4,642 quick at the release's
  switches and 5,068 / 5,492 all on (other modules had moved since the 5,348 and 4,306 of M4).
  Breakdown in section 9. Squeeze kept: see section 10 (about -48 max at the release's switches).
- [x] 2026-12-07 M5 review round 2: each finding confirmed failing before its fix on a build of the
  page before the fixes (`.tmp/T13/pre.html`, `pre-allon.html`; `.tmp/T13/run-one.mjs`): 2 "Display
  offered true; pressed ... 22"; 6 stored "2,2,0,0,1,0,77,0,0,NaN,-1" over "2,0,30,..."; 7 classes
  "Q F", toast "sunset avenue"; 1 classes "Q" (menu over the failed program); 9 165 frame requests
  in 1 s after the loss; 13 row and button shown; 15 15 allocations; 17 (all on) the text changed
  under the menu; 8 `[2, 1, 2, 1, 2]` in `tests/app/settings.test.ts`. After the fixes all pass
  (`tests/app/d-review.input.mjs`, 13 unit tests). The tester's no-WebGL2 line check failed on the
  old page and passes now (`c-messages`).
- [x] 2026-12-07 M5 proofs on `.tmp/T13/final.html` (release switches, 65,356 bytes) and
  `.tmp/T13/allon.html` (every switch on, 70,826): `npm run check:task -- T13` PASS (13 unit tests);
  `SC_PACKED=.tmp/T13/final.html npm run input` INPUT OK (59 ok, 39 of them the app's, no FAIL);
  `SC_PACKED=.tmp/T13/allon.html npm run input` INPUT OK (61 ok, 41 the app's: stats, photo, keys
  table, typed seed, five stations, Screen row, finding 17); `npm run smoke -- --file
  .tmp/T13/final.html` SMOKE OK (Chromium on the RTX 4070 SUPER first frame 1,209 ms, Firefox
  7,460, WebKit 6,443, other jobs running); `--phone` SMOKE OK (60.0 frames/s at 165.3 ticks/s).
  Pictures `shots/T13/g-{chromium,firefox,webkit}-{desktop,phone,land}-{title,hud,menu}.png`,
  `g-allon-*` (Chromium and WebKit, all on), `g-nowebgl.png`; compared with `f-*` and `c-*-land-*`.
- [x] 2026-12-07 Review round 3 (orchestrator's executor; findings 6, 2, 1, 4, 11 in this task's
  files, 3, 5, 9, 10 in others'). New scenario `tests/app/e-review3.input.mjs`, run first on the
  page before the fixes (`.tmp/R3/pre.html`, release switches, 65,356; `pre-allon.html`, 70,826)
  with `.tmp/R3/run-one.mjs`: 6 "url changed to seed=816998" after a tap where New was 92 ms after
  ENTER (desktop and phone, ENTER and Resume; Tab on the phone focused the credit link in `o`);
  2 "at the notice: BUTTON in o" (title, menu after Esc, and lost at the first draw: "H1 in o");
  1 `["","raising the towers"]` for ever with the first scene target's sample query answering
  null; 4 stored "0,2,0,..." over the other tab's "0,2,30,1,1,..."; 3 gain 0.1849 after 1 s with
  M pressed at audio time 0.021 s (and 0.0559 for the unmute with the sound stored off); 11 (all
  on) the stats text changed under photo mode; 10 (DEV, FEAT_CRT) S_CRT 0 after a stored 0.7.
  After the fixes every check passes on `.tmp/R3/fix3.html` (65,428) and `fix3-allon.html`
  (70,930). `.tmp/R3/cross.mjs` ran 6, 2 and 1 in Chromium, Firefox and WebKit, desktop and phone
  emulation (448 x 998, ratio 3, touch): CROSS OK; pictures `shots/R3/cross-*`.
- [x] 2026-12-07 Review round 4 (orchestrator's executor; findings 5, 4, 6, 2 here, 3 in T00's
  engine, 1 and 7 in T12's camera, the orchestrator's G with T14, P in T07). New scenario
  `tests/app/e-review4.input.mjs`, run first on the page before the fixes (`.tmp/R4/pre.html`,
  release switches, 65,356; `pre-allon.html`, 71,122) with `.tmp/R4/run-one.mjs`: 5 "Q L" after
  Esc behind the notice with one audio context made (?autostart=1, Esc, loss, Esc) and "Q L R"
  (lost while running, Esc twice); 4 `["Q", "...could not be started..."]`, the menu over the
  failure, with a microtask thrown at the end of the fourth drawn frame; 3 7,146 draw calls in the
  second after the failure message (the final pass throwing every frame); 6 focus BODY at once
  after Esc (BUTTON[m] on a phone), Enter did not resume, Tab from there went nowhere in the menu;
  also in Firefox and WebKit, desktop and phone (`.tmp/R4/focus.mjs`, 12 of 12 failing: the
  overlay's computed visibility was `hidden` at that moment); 2 the hidden unchanged tab stored
  "0,2,0,1,0,..." over the other's "0,2,30,1,1,..."; G 1280 px and tier 2 at the menu went to
  896 px and stored tier 1 after 14 s of 45 ms frames, tier 0 after ENTER (also WebKit with no
  injected load, `.tmp/R4/wkmenu.mjs`: 896 px within 5 s at the menu, about 45 ticks a second,
  stored tier 1 after ENTER); all on, 1 "SecurityError ... gamepad is disallowed" served from
  127.0.0.1 with `Permissions-Policy: gamepad=()`, and 7 166 getGamepads calls in the second after
  the last pad went. After the fixes every check passes on the release (`npm run input` INPUT OK,
  83 ok) and all on (`.tmp/R4/fin-allon.html`, 71,178); `focus.mjs` FOCUS OK in the three
  engines; `.tmp/R4/fade.mjs` shows the overlay still fading both ways (300 ms into hiding opacity
  about 0.2 and visible, 300 ms into showing about 0.8 and visible) in the three engines.
  The fixes:
  - 5: `onLost` sets `entered = 0`, so Esc (`appAction`) has nothing to resume behind the notice.
    Lost while running, the HUD stays until Esc or the touch menu button closes it; neither can
    enter again (checked on a phone: the touch menu button then a tap where ENTER was).
  - 4: `appReady` returns first thing once `stopped`, before the four-frame test.
  - 6: the overlay's own transition is `opacity .6s`; the hidden state (`.R o`, and the HUD's)
    carries `transition:.6s`. Showing makes the overlay visible at once, so `openMenu`'s focus
    lands; hiding keeps it visible to the end of the fade, as before.
  - 2: no save on `visibilitychange`. Every write of a stored field already saves: `choose`
    (mood, detail, frame rate, sound, radio, screen), `city`, `onTier` (the governor's tier step),
    `appBoot` (tier, cap, mark), `appReady` (the mark cleared). Nothing else writes those slots in
    the product (`S[S_CRT]` from `?crt=` is DEV only).
  - G: `go()` calls `govWait(-90)` (the governor counts again, 120 frames ignored), `openMenu()`
    `govWait(-1 / 0)`; the rule starts held (T14's Progress).
  Bytes, whole file at level max: 65,356 before, 65,404 after (+48), room 132. Each item taken
  back out of the finished tree (`.tmp/R4/shares.mjs`; zopfli moves single numbers by 8 to 16,
  so these overlap and do not add up): G 8, the CSS of 6 8, 5 8, 4 8, R4-3's engine change 16,
  P 16, 2 0 (removing the save gained nothing measurable). Gamepad 0 (FEAT_GAMEPAD off: no
  `getGamepads` in the shipped script).
- [x] 2026-12-07 Review round 5 (orchestrator's executor; findings 4 and 6 here, with T14's governor
  and T00's server and engine). New scenario `tests/app/e-review5.input.mjs`, run first on the
  release as it was (`.tmp/R5/base.html`, 65,404) with `.tmp/R5/run-one.mjs`: 4 after a context
  loss in flight, R, T, M, R stored "0,2,0,1,0,..." -> "1,2,0,0,2,..." (mood, sound and station
  changed and saved behind the notice), classes "Q R L", the HUD visible (on a phone its touch
  buttons too); 6 Low stored, `?q=high`, a governor step to Medium stored the tier kept as 1
  ("...,0,0,1,-1"). After: both pass on the release (`npm run input` INPUT OK, 88 ok) and all on
  (`.tmp/R5/fin-allon.html`). The fixes:
  - 4: `onLost` calls `openMenu()` (camera input off, so no key reaches `appAction`; R removed,
    so the HUD hides; the governor held), then `entered = 0` as before, so Esc still enters
    nothing. The overlay itself stays hidden under `.L o`, so the focus `openMenu` gives Resume
    lands nowhere.
  - 6: `onTier` keeps a tier only downwards (`x < keep && (keep = x)`). A menu choice sets `keep`
    before its `setTier`, so a tier the user picks still stores as picked, up or down.
  Bytes: the two together 0 on the whole file (65,388 before and after, `.tmp/R5/variants.mjs`);
  `Math.min(keep, x)` measured 8 more than the comparison.
- [ ] Left for others: `npm run gate` with default switches (needs `src/features.ts`, T16 / the
  orchestrator); first frame within 1 s here and 3 s at CPU 4x (T00's start-up work; not met by
  Firefox and WebKit, 1,146 ms in Chromium; the 4x run not made); the human checks of section 6.

- [x] 2026-12-07 (orchestrator, review round 6; waiting, to be confirmed by a failing test first)
  **3.** Low stored, `?q=high`, the context lost before four frames: the forced reload's crash
  mark picks Medium and stores it over the saved Low. **7.** After a context loss the radio plays
  on behind the recovery notice with the mute key now inert (round 5 made the keys inert); hiding
  and showing the page starts it again. Stopping the sound on a loss is the likely fix.
- [x] 2026-12-07 (by T14 in its serial window, M5; `plans/T14-performance.md` Progress) **Round 6,
  findings 3 and 7, fixed.** `tests/app/e-review6.input.mjs` (in `npm run input`), seen failing on
  the packed file first:
  `FAIL 3: ... stored after the loss "0,2,0,1,0,0,1984,0,0,0,2", after the second load
  "0,1,0,1,0,0,1984,0,0,1,-1"` (the kept tier, field 9, raised from Low to Medium) and
  `FAIL 7: ... audio context: flying "running", 1 s after the loss "running", after hiding and
  showing "running"`.
  - 3: `appBoot` keeps a step-down only downwards, as `onTier` keeps a governor step:
    `t < keep && (keep = t)` in place of `if (t != (q >= 0 ? q : keep)) keep = t`. Without `?q=` the
    two are the same (a step-down is never above the tier it steps from); with `?q=` a step-down
    from a forced tier above the kept one no longer raises it, and one below it is still kept.
    After: field 9 stays 0. Measured: **-16 bytes** (65,460 to 65,444, back to back).
  - 7: `onLost` stops the sound (`audioHidden(flag('L', (stopped = true)))`), and the
    visibilitychange handler passes `document.hidden || stopped`, so showing the page again does
    not resume it. After: "suspended" after the loss and after hiding and showing. Measured:
    **-24 bytes** (65,444 to 65,420, back to back; zopfli's noise, the source grew).
  - `tests/app/e-review5.input.mjs` check 5 now opens with the 60 cap stored (a `CAP60` init
    script): since round 6 an uncapped page aims at 30 a second, where its 35 ms frames are not
    slow, so it passed without exercising the governor. `npm run input`: INPUT OK.
- [x] 2026-12-07 10:30 **Review round 7, findings 1 and 4** (`.tmp/review/r7-findings.md`), by the
  orchestrator's executor. New scenarios in `tests/app/e-review7.input.mjs` (run by `npm run
  input`), seen failing on the packed file first (65,462 bytes, with T02's extra billboards in):
  `FAIL 1: High stored, a ?q=low visit, then a visit without it: the city starts at High and High is
  kept: stored in the ?q=low visit "0,0,0,1,0,0,1984,0,0,0,-1", in the next visit
  "0,0,0,1,0,0,1984,0,0,0,-1"` (the ?q=low of one visit stored as the tier kept, field 9) and
  `FAIL 4: after an unrelated error, hiding and showing the page starts the sound again: audio
  context: flying "running", hidden "suspended", shown again "suspended"`, `FAIL 4: and Resume
  after the menu plays it ...: audio context after Resume "suspended", body classes "Q R"`.
  - 1: `appBoot` keeps the step-down only when the crash mark itself lowered the tier asked for (the
    `?q=` tier, else the kept one) and only downwards: `t < asked && t < keep && (keep = t)`. After:
    the `?q=low` visit stores `...,0,2,-1` (used Low, kept High) and the next visit starts at High.
    Round 6's scenario 3 (a mark from a forced High under a kept Low) still keeps Low. Measured
    **-2 bytes** (65,462 to 65,460; noise).
  - 4: the visibilitychange handler passes `document.hidden || !entered` instead of `|| stopped`:
    `onLost` clears `entered` and nothing sets it again in that visit (the menu is hidden under L,
    Esc needs `entered`, `appReady` returns once stopped), while an unrelated error (appFail through
    `onerror`) sets `stopped` but leaves `entered`. Before the first ENTER there is no context, and
    `audioHidden` does nothing. After: "running" again after hiding and showing, and after Esc and
    Resume. Measured **+2 bytes** (65,460 to 65,462; noise). Tried first and dropped:
    `|| body.classList.contains('L')` (the reviewer's suggestion), **+32** (65,460 to 65,492).
  - Both scenario files run alone on the final packed file (`.tmp/R7/one.mjs`): e-review7 1, 4, 4
    and the injected-error check ok; e-review6 3 and 7 ok. The full `npm run input` on the final
    tree: see the acceptance under T14's Progress for round 7.
- [x] 2026-12-07 (orchestrator; made by the squeeze's executor in T16's serial window, under the
  run log's decision that a page cut may pay for a picture switch) **The second full-screen icon is
  cut**: the touch button shows the one "enter" icon in both states (the second path and its two
  style selectors are gone). With it, zebra crossings, stop bars and colour fringing fit; without
  it the same switch set builds to 65,508 against 65,404 (`docs/SIZE.md`, M3). The input scenarios
  and the phone smoke pass on the final file. Not seen on a real phone.
- [x] 2026-12-07 (orchestrator, after the release, on the operator's report from the phone) **New
  works on a copy downloaded on Android (version 1.0.1).** The operator opened the release file
  from Chrome's Downloads; New ended on "Your file couldn't be accessed", ERR_FILE_NOT_FOUND. Over
  http New worked. Three routes, in order:
  - A: on such an address reload it, the number in storage and the tab's name (65,444 bytes).
    Passed here on a `blob:` frame; **the phone gave the same error page**: Chrome on Android
    loads a `content://` address again neither with a query nor by `location.reload()`.
  - B (shipped): `city()` replaces the page with a `blob:` page built from the file's own script
    text (`document.scripts[0].text`, kept by `appPage` before it writes the page) with
    `;name=<number>` added at its end, wherever `location.protocol` sorts before `f` (content:,
    blob:, data:); `appPage` reads the number from `?seed=`, then storage, then the tab's name.
    65,492 bytes (80 more than 1.0.0). **The operator, on the phone, from Downloads:
    "candidate-b-blob.html works, when I tap new the world refreshes with a new seed."**
  - C: the top page hosts the city in a `srcdoc` frame and New reloads the frame: 65,542 bytes,
    6 over the cap; not run, not pursued.
  Checks on B: `tests/app/f-new.input.mjs` (new: a top-level `blob:` page, storage working and
  refused, New three times, then ENTER; it fails on the 1.0.0 file, where New throws and the
  number stays); the same by `.tmp/NEW/new-top.mjs` in Firefox and WebKit; `npm run gate`,
  `npm run smoke`, `npm run smoke -- --phone` and `npm run input` (98 checks) on the final tree.
  Not verified: other Android browsers; a restored graphics context on such a copy (the handler
  still calls `location.reload()`, which is expected to fail there as New did).

## 9. Surprises and discoveries

- **The app is 5.3 kB packed, not 2.9 kB** [O]: a full menu (eight rows, the City form, the HUD,
  touch buttons, messages, stored settings, step-down) with one lean style string. The style alone
  is about 1,400 quick bytes, the markup and text about 800, the code about 2,600.
- **`npm run smoke` failed WebKit on the real app, not on the stub** [O], until T00's smoke began
  waiting up to 60 s for the first frame: the app paints its title and yields, so `load` came
  before WebKit's 6 to 8 s first frame and outside the 3 s window [mechanism I]. Fixed by T00.
- **Firefox blocks the page through the compile** [O]: the title and status paint at 25 ms, but a
  screenshot taken at 0.7 s waits until the menu is up (about 5.7 s), while Chromium and WebKit
  show "Raising the towers" then (`shots/T13/f-*-early.png`). T00's start-up work.
- **Playwright's WebKit has no `AudioContext`**, so `audioStart` threw and ENTER did nothing
  there; ENTER now enters whatever `audioStart` does [O].
- **A synthetic `visibilitychange` must bubble**: the browser's does (the engine and the app
  listen on window) [O].
- **`dist/` is shared**: a sibling rebuilt it all-on between my build and my test. Candidate
  tests use `.tmp/T13/cand.html` with `SC_PACKED` (tests/app/lib.mjs) [O].
- **Real per-rung savings are noisy**: zopfli's choices move a rung by up to about 100 bytes
  (FEAT_PHOTO 8 quick, 104 real; FEAT_SWING 8 quick, 98 real), and other modules changed while I
  measured (the candidate moved 65,212 to 65,292 in an hour with no change of mine). Only the
  whole-file number of a candidate is firm.
- With `FEAT_STATS` off the camera still reports H (`KEYS` in `src/camera/rig.ts` lists `KeyH`
  always, unlike `KeyP`), so H is swallowed with nothing shown: a dead key in T12's paths.
  (Fixed by T12 since: `KeyH` only with `FEAT_STATS`.)
- **M5: the page is near its floor for what it shows** [O]. Split at the release's switches
  (max bytes; quick in brackets), each part stubbed alone (`.tmp/T13/split.mjs`): style 1,108
  (1,182); messages 208 (226); rows table and loop 224 (240); settings 202 (424, the B set won);
  hints and view names 176 (176); head (title, metas, icon) 168 (216); title lines, lost notice and
  credit 152 (210); full screen 152 (192); touch buttons 136 (160); main's two paints 56 (48);
  statuses 8 (32); the rest (choose, sync, press, the actions, listeners, boot glue) about 1,730.
  About 370 of the page's bytes are other modules' code that only the page calls (`audioMute`,
  `audioStation` with its tuning sweep, `audioHidden`, `cameraInput`, `cameraMode`): 4,336 with
  them, 3,966 with those five as no-ops (`.tmp/T13/v/noext`).
- **Structure ideas lost or tied** [O, quick / max, back to back]: capitals in the source instead
  of `text-transform` +112 / +96 (lower-case text matches the rest of the program; upper case does
  not); buttons carrying action numbers into `appAction` (no `press`) -8 / 0, not worth the test
  churn; `onfullscreenchange` for `addEventListener` 0 / 0; a CSS property dictionary decoded at
  run time +72 quick (`.tmp/T13/cssdict.mjs`): deflate already pays about two bytes for a repeated
  property name.
- **WebKit with phone emulation never started the page** [O] after finding 7's first fix:
  `cameraInput(false)` called before `cameraInit` ran the camera's `release()`, which compared
  `document.pointerLockElement` (undefined in WebKit on a phone) with the camera's element (not set
  yet, undefined), found them equal and called `exitPointerLock`, which WebKit on a phone does not
  have: "TypeError: document.exitPointerLock is not a function", the start-up failure message.
  Chromium, Firefox and desktop WebKit passed everything; `npm run smoke -- --phone` runs Chromium
  only, so only the pictures (`look.mjs`) showed it. Moved after `cameraInit` in `src/main.ts`.
- **The no-WebGL2 sentence broke into three lines** (the tester's t8 picture) [O]: `g` is a grid,
  so the `<b>` was a grid item of its own. Pre-existing since M1.
- **WebKit's labels wrapped** (FRAME RATE 87 px, FULL SCREEN 94 px against an 86 px column at a 13
  px root; Chromium and Firefox 79 and 84) and the ≡ sat 3 to 4 px under centre in all three
  engines (the button's padding) [O: `.tmp/T13/labels.mjs`]. Both pre-existing (`f-*` pictures).
- **A page cannot load a `content://` address a second time in Chrome on Android** (a query added
  or a plain reload: ERR_FILE_NOT_FOUND), but it can move to a `blob:` page it made [O: the
  operator's phone, 2026-12-07]. Stand-ins on a desktop mislead: Chromium blocks a page from
  reloading a top-level `data:` address, and a `blob:` address dies with the page that made it,
  so a blob page cannot reload itself; a `blob:` frame of a living page can [O: `.tmp/NEW/`].

## 10. Decision log

- 2026-12-06 Visible words are lower case in the source and capitals by CSS, so the menu, the
  toasts, `?mood=` and `?q=` share one spelling.
- 2026-12-06 Buttons carry their action in `value`; one click handler per button calls `press`.
  A menu choice is "row, choice", so `sync` sets every `aria-pressed` in one loop.
- 2026-12-06 Toast and hint fade with `animate({opacity: [k, 0]})`: the opacity is clamped at 1
  until the last 1/k of the time, so no timers and no CSS for the fade (-60 quick bytes).
- 2026-12-06 The touch help joined the keys table under `FEAT_KEYS` ("the controls help"): it is
  the touch form of the same menu extra, and the HUD hint still teaches the controls.
- 2026-12-06 Each switch's CSS rides with it (`FEAT_SEED`, `FEAT_KEYS`, `FEAT_STATS`,
  `FEAT_PHOTO`, `FEAT_CRT`): -154 and -50 quick bytes in the candidate.
- 2026-12-06 Cut for bytes, all measured back to back: the description meta, the status-bar style
  and `mobile-web-app-capable` metas, the icon's stripes (-46 quick together); the tightening
  below 30rem tall (-30, replaced by the title's `min(9vw,14vh)`); the radio buttons' titles; the
  loading glow (now plain ink); `?t=`.
- 2026-12-06 **The ladder** (section 12): menu extras in the design's order, then T11's radio
  order, then `FEAT_CRT` (a menu option, off by default, so no default picture is lost), then
  every `subtle` and unclassed picture switch ranked by visible loss per byte (my judgement from
  the layer plans and `docs/original/picture.md`; the street-level and close-up details first,
  the far-view ones (`FEAT_SKY_LIGHTS`, `FEAT_GND_POOLS`) last). No `signature` or `supporting`
  switch is in the candidate list.
- 2026-12-06 **Boot order (final, after T00's background linking):** `appPage` (markup, settings
  and the address into S, "Booting the grid"), a paint, "Surveying the city", a paint, `boot`,
  `appBoot` (tier from storage, `?q=`, step-down; frame cap; the mark saved; `onTier`,
  `onLost`), "Raising the towers", then post, sky, ground, buildings, street, air, beams, holo
  back to back, `govInit`, `cameraInit`, `run`, and `appReady` polls until four frames are
  drawn ("Ready", the menu, ENTER focused). The status stays on "Raising the towers" through the
  compile, which `run` waits for while the page paints. Nothing draws before `run`'s loop.
- 2026-12-06 The progress bar is cut (about 60 bytes): nothing can follow the compile, and three
  steps of a bar said no more than the status line (orchestrator's note: do not fake one).
- 2026-12-07 **M5 squeeze, kept** (each measured back to back at the release's switches; quick /
  max): the Screen row's words only with `FEAT_CRT`; only `-webkit-user-select` and
  `-webkit-background-clip` (all three engines take them, `CSS.supports`); no `touch-action` on
  the canvas (the camera sets it); no second `letter-spacing` on the toast; `activeElement.blur()`
  for the focus; free flight kept in a number for the hint (together -40 / -48); every
  state-hidden thing in one `display:none` rule (-8 / -24); the keys table's and stats' selectors
  only with their switches; no "ready" status: the menu replaced it in the same task, so it was
  never painted (-8 / -16). Nothing visible changed by these.
- 2026-12-07 **Review round 2 fixes** (orchestrator's list; each first seen failing, section 8),
  cumulative cost at the release's switches, quick / max: finding 8, the step-down caps at one
  under the mark (`stepDown(mark, t) = mark >= 0 ? max(0, min(t, mark - 1)) : t`) +8 / -8;
  finding 6, saving on hide only from `appBoot` on 0 / 0; finding 2, a touch-first device offers 30
  and 60 only and a stored 0 restores as boot's 60 (`stored >= touchFirst`) +16 / +16; finding 7,
  `cameraInput(false)` after `cameraInit` 0 / +8; finding 9, `appReady` stops polling once lost
  +8 / -8; finding 1, `window.__E` at the fourth frame shows the start-up failure message with the
  logs instead of the menu (the city keeps drawing behind the title where it can; the user cannot
  enter) +24 / +16; finding 13, standalone tested before the API -8 max; finding 15, a Detail press
  on the tier in use only remembers it (`(keep = c) != S[S_TIER]`, so a press during a `?q=` load
  still keeps the choice) +8 / +16; finding 17, the stats text only while running and visible 0 at
  the release (+8 / +24 all on). Finding 12: kept `viewport-fit=cover` and inset the HUD (`w`) by
  `env(safe-area-inset-*)`, the touch buttons positioned in it (+32 / +32), rather than drop
  `cover` (-8 / -24): without `cover` a notched iPhone or a phone with a camera cut-out in full
  screen letterboxes the city, a change to the picture on the operator's kind of device [I: no such
  device here].
- 2026-12-07 **Tester's notes:** the no-WebGL2 sentence in one `<p>` (+3 characters); the label
  column 8rem instead of 7rem (same bytes; every engine's buttons start 13 px further right at a
  13 px root, `g-*` beside `f-*`); `padding:0` on the touch buttons (the ≡ now centred, +10
  characters). Left: the title's jump when the menu appears (keeping the menu's space from the
  first paint needs the menu laid out but hidden, about +10 bytes [I, not built], leaves an empty
  menu-sized area under the loading title and the no-WebGL2 message, and the status line still
  goes); a scroll cue for the landscape menu (no free form found).
- 2026-12-07 Not taken, for the orchestrator (visible or behavioural, measured at the release's
  switches, max): no favicon -88; one full-screen icon for both states -48; no theme colour and no
  `apple-mobile-web-app-capable` -32; the lost notice without its box -8.
- 2026-12-07 **Review round 3 fixes** (each seen failing first, section 8). Bytes at the release's
  switches, max / quick, whole file 65,356 / 68,416 before and **65,428 / 68,472** after all nine
  (+72 / +56). The marginal cost of each, taken back out of the tree one at a time before the last
  two reshapes (`.tmp/R3/loo.mjs`, tree 65,444 / 68,472; zopfli moves single numbers by up to
  about 40): 6 +2 / +8 (measured in the tree before), 2 +8 / 0, 1 +40 / +16, 4 +32 / +8, 11 0 / 0
  (byte-identical). Then 1's `appReady` went back to its old shape (the `stopped` test inside the
  frame wait) and 4 read `document.hidden` once into a const: 65,428 / 68,472 (`.tmp/R3/v14b.mjs`;
  -16 max together, quick unchanged).
  - 6: `el('o').inert = flag('R', on)` in `go` and `openMenu`. `inert` takes the closing overlay
    out of hit testing and out of the Tab order at once. Not taken: `pointer-events:none` in the
    hiding rule (0 / 0) stops taps and drags but not Tab: Tab right after ENTER focused a menu
    button, which Enter would then press (`.tmp/R3/f6css.html`, the scenario's Tab check).
  - 2: `.L o{display:none}` in the one hiding rule: the title and menu go when the context is lost
    (their controls with them; Enter on the focused ENTER does nothing), the notice shows over the
    last frame.
  - 1: `onerror = appFail` in `src/main.ts`, and `appFail` sets `stopped` (formerly `lost`) and
    keeps the first error: an error thrown in a frame before the menu shows the start-up failure
    message, and `appReady` stops polling. After the menu it writes only into the hidden loading
    line, so nothing changes on screen and no listener is removed. Nothing harmless reaches it:
    resource errors do not bubble to `onerror`, rejections go to `unhandledrejection`, and smoke
    sees no uncaught error in three engines. **The error's text is muted in Chromium** ("Script
    error.", `.tmp/R3/muted.mjs`): the container runs the program with `.then(eval)`, an eval with
    no script frame, whose errors Chromium mutes; WebKit mutes every error of a `file://` page (not
    over http); Firefox gives the text. Firefox shows "TypeError: can't access property 0,
    Ia.getInternalformatParameter(...) is null". The engine was not changed.
  - 4: save on `visibilitychange` only when hidden.
  - 11: the stats timer also skips while P is on (`FEAT_PHOTO &&`), inside `FEAT_STATS`: 0 bytes at
    the release.
- 2026-12-07 Review round 5.
  - 4: **`openMenu()` on a loss**, not a `stopped` test in `appAction` and `press`: for the reason
    round 4 gave (`appFail` sets `stopped` after the menu too), and because the menu's state is
    exactly "nothing acts but the menu", whose own controls `.L o` already hides.
  - 6: **the governor never raises `keep`**; the menu always sets it. Not done: telling a
    governor step from a user's choice inside `onTier` by a flag (more bytes, same effect).
- 2026-12-07 Review round 4.
  - 2: **the save on hiding is gone**, not narrowed. It only ever wrote what an earlier save had
    already written, except when another tab had written since, which is the finding; every path
    that changes a stored field saves at once (Progress lists them). A tab that changes something
    still writes its whole record, so its other fields win over another tab's: that is the
    record's shape (one string), not this finding, and is left.
  - 5: **`entered = 0` on a loss**, not a check of `stopped` in `appAction`: `appFail` (the
    window's onerror) also sets `stopped` after the menu, and a stray error there must not take
    Esc-to-resume away. Not done: closing the HUD or stopping the radio on a loss (the radio plays
    under the menu too; the HUD's buttons cannot enter again).
  - 6: **CSS, not a deferred focus.** A focus after a timer or a frame depends on when each engine
    starts the transition's clock; making the overlay visible at the start of showing is exact.
    The HUD's hiding transition goes from 0.5 to 0.6 s (it shares the rule): not visible.
  - G: **the app tells the governor** (`govWait` in `src/gov/rule.ts`, T14's) at the two places
    that already switch the camera's input, ENTER/Resume and the menu. The camera could not do it
    (design 3.3: camera imports only engine and plan). The app imports `../gov/rule` directly,
    because `npm run size`'s stub of gov is made from `src/gov.ts`'s own `export` lines and does
    not follow a re-export: under `size -- gov` the 10 or so bytes of `govWait` count to the app.

- (Withdrawn: smoke waiting for the first frame. T00 made that change while this task ran.)
- **To T12, `src/camera/rig.ts`:** `KeyH` in `KEYS` only with `FEAT_STATS`, as `KeyP` is with
  `FEAT_PHOTO` (camera imports features already), so H is not a dead key when the stats are off.
- **To T16 / the orchestrator, `src/features.ts`:** the defaults for the cap, section 12.
- M5, savings in other owners' files: none found worth 20 bytes. The page's own copy of the
  engine's touch-first test is the engine's exact text, so deflate makes it nearly free; the page
  calls five exports of audio and camera worth about 370 bytes together, which are those modules'
  features, not the page's.
- M5, **to T00 (`scripts/smoke.mjs`):** `--phone` runs Chromium only, so a fault that shows only in
  WebKit with phone emulation (as the M5 start-up one did) passes smoke; a WebKit phone run would
  have caught it. **To T12 (`src/camera/index.ts`):** `release()` compares
  `document.pointerLockElement` with `element` by `==`, true when both are undefined (before
  `cameraInit`, in WebKit on a phone), and then calls an `exitPointerLock` that may not exist; the
  page no longer calls it before `cameraInit`, so nothing is broken today.
- Review round 3, **to T00 (`tools/pack/container.mjs`), an option:** `.then(t=>(0,eval)(t))` in
  `UTF16L_TAIL` instead of `.then(eval)` lets Chromium report the program's errors with their text
  (the start-up failure message then reads "Uncaught TypeError: Cannot read properties of null
  (reading '0')" instead of "Script error.", seen in `.tmp/R3/cont.html`, a copy of the tree with
  that change). Cost +20 bytes (ten UTF-16 characters of container overhead): 65,464 against
  65,444 for the same tree at the time.
- 2026-12-07 Review round 7 (the orchestrator's executor).
  - 1: **the kept tier is lowered at boot only by the crash mark's own step-down**, and only
    downwards: `t < asked && t < keep`, `asked` the `?q=` tier or else the kept one. A `?q=` is a
    tier for one visit, as the record's comment in `settings.ts` says.
  - 4: **`!entered`, not the L class,** keys "do not restart the sound": the same signal round 4's
    finding 5 chose so that a stray error does not take Esc-to-resume away (`onLost` clears
    `entered`; `appFail` does not). Measured against the reviewer's `body.classList.contains('L')`:
    65,462 against 65,492.
- 2026-12-07 (after the release) New on an address that sorts before `f` builds a `blob:` page
  from the file's own script, and does not reload. Why not the frame route: 6 bytes over the cap
  and a frame around the city from the first load on such a copy. Why the number goes in the
  tab's name as well as storage: whether a `content://` page has storage was not established.
  Why the test for the address is `location.protocol < 'f'`: http, https and file keep `?seed=`
  exactly as before; everything that sorts earlier cannot carry a query.

## 12. Outcomes and retrospective

**Result against Purpose.** The file opens on the title over the flying city, ENTER starts the
sound, the menu has every row (Screen only with `FEAT_CRT`), choices are remembered, the HUD says
the mode and how to steer, and a touch-first phone has the menu, full-screen and Back to tour
buttons. Everything the operator asked for in the original is in the candidate: full screen on
Android (row and HUD button, `navigationUI: 'hide'` tested in the packed file), Back to tour, the
City row (`?seed=` and New; the typed field is `FEAT_SEED`, off in the candidate), the Radio row
with frequencies (three stations with `FEAT_STATIONS5` off), the menu not pausing the music, a
station chosen before ENTER not starting the sound. R9: `audioStart` is called only from the ENTER,
Resume and Esc-resume handlers, and the packed-file test saw the session set to `playback` before
the context was made.

**Bytes.** App and entry: 5,348 with every switch on (70,882 against 65,534 for T00's stub app and
main, same build), 4,306 in the candidate; budget 2,900. `npm run size -- app` prints 12,352: its
stub of `src/app/index.ts` also drops the audio module, which only the app imports now, so that row
is not the app's cost.

**Bytes after M5** (`.tmp/T13/m5.mjs`, full build pipeline, T00's stub page, the page at the M5
start (07aa3cb) and the page now, back to back on 2026-12-07; quick in brackets):

| | M5 start | M5 end | change |
|---|---|---|---|
| page, release switches | 4,322 (4,642) | 4,354 (4,674) | +32 (+32) |
| page, every switch on | 5,060 (5,486) | 5,108 (5,558) | +48 (+72) |
| whole file, release switches | 65,324 | **65,356** (180 under the cap, 76 over 65,280) | +32 |
| whole file, every switch on | 70,778 | 70,826 | +48 |

The targets (3,400 all on, 2,900 at the release's switches) are **not met**. The squeeze took out
about 48 at the release's switches and 40 all on; the review fixes and the tester's notes put back
about 80 and 90 (section 10, each measured). What is left (section 9) is the style (1,108: the
title, the panels, the HUD; no rule found that the browser default or another rule already gives),
about 370 of other modules' code that the page calls, and text the plan requires word for word
(messages, hints, statuses, credit, head). Measured options that would change what is seen or how
the page behaves are in section 10 (favicon -88, one full-screen icon -48, the two metas -32).
The 65,280 margin of M4 is lost by 76 bytes at the default switches: the orchestrator's call
(T16).

**The ladder** (cumulative, in this order; real bytes are `npm run build`'s pipeline,
`.tmp/T13/realladder.mjs`, all on 70,890 at the time; sources of other tasks changed during the
25-minute run, so single rungs are noisy by up to about 100 bytes and only the candidate's whole
number below is firm):

| # | Switch | Rung | Saves | Cumulative | Viewer loses |
|---|---|---|---|---|---|
| 1 | FEAT_STATS | menu extra | 258 | 258 | the H stats overlay |
| 2 | FEAT_PHOTO | menu extra | 104 | 362 | P photo mode |
| 3 | FEAT_GAMEPAD | menu extra | 232 | 594 | gamepad flying |
| 4 | FEAT_KEYS | menu extra | 194 | 788 | the keys table / touch help in the menu |
| 5 | FEAT_LOGO | menu extra | 128 | 916 | title stripes, glows, scanlines |
| 6 | FEAT_SEED | menu extra | 144 | 1,060 | typing a city number (New and `?seed=` stay) |
| 7 | FEAT_AMBIENCE | radio | 96 | 1,156 | fly-by whooshes and the bed |
| 8 | FEAT_SWING | radio | 98 | 1,254 | Plaza's swing |
| 9 | FEAT_VARIANTS | radio | 272 | 1,526 | per-station instruments |
| 10 | FEAT_STATIONS5 | radio | 104 | 1,630 | Starport and Plaza stations |
| 11 | FEAT_CRT | picture (menu option, off by default) | 114 | 1,744 | the Screen row's CRT look |
| 12 | FEAT_GND_POSTS | subtle | 368 | 2,112 | lamp posts (glows stay) |
| 13 | FEAT_HULL_DETAIL | subtle | 668 | 2,780 | lit hull details on near craft |
| 14 | FEAT_BLD_SHOP_ROOMS | subtle | 344 | 3,124 | shop interiors |
| 15 | FEAT_BLD_PLANT | subtle | 146 | 3,270 | roof plant |
| 16 | FEAT_BEAM_MOTES | subtle | 112 | 3,382 | motes in the beams |
| 17 | FEAT_BLD_HELIPADS | subtle | 120 | 3,502 | helipads |
| 18 | FEAT_SKY_CLOUDS | subtle | 128 | 3,630 | thin low cloud wisps |
| 19 | FEAT_BUS_WINDOWS | subtle | 114 | 3,744 | bus windows and sign, van door window |
| 20 | FEAT_CAR_TRIM | subtle | 176 | 3,920 | car skirts, stripes, taxi sign, light bars |
| 21 | FEAT_BLD_GLASS | subtle | 120 | 4,040 | sky reflection in glass |
| 22 | FEAT_BLD_ROOMS | subtle | 256 | 4,296 | rooms behind near windows |
| 23 | FEAT_SWAY | subtle | 98 | 4,394 | flying traffic's weave, bank, bob |
| 24 | FEAT_BLD_SHAPES | subtle | 144 | 4,538 | neon shapes in shop windows |
| 25 | FEAT_GND_SLABS | subtle | 74 | 4,612 | slab joints |
| 26 | FEAT_GRAIN | unclassed (post) | 40 | 4,652 | film grain (dither stays) |
| 27 | FEAT_CA | unclassed (post) | 88 | 4,740 | chromatic aberration |
| 28 | FEAT_BLD_BARS | subtle | 64 | 4,804 | glazing bars |
| 29 | FEAT_BLD_REVEAL | subtle | 72 | 4,876 | window reveals |
| 30 | FEAT_BLD_RING_SIGNS | subtle | 72 | 4,948 | ring signs |
| 31 | FEAT_SKY_BAND | subtle | 24 | 4,972 | milky star band |
| 32 | FEAT_PLUMES | unclassed | 24 | 4,996 | hero ships' exhaust plumes |
| 33 | FEAT_GND_STOP | subtle | 112 | 5,108 | stop bars |
| 34 | FEAT_GND_ZEBRA | subtle | 56 | 5,164 | zebra crossings |
| 35 | FEAT_GND_FLOOR | subtle | 16 | 5,180 | block floor grid |
| 36 | FEAT_COAT | subtle | 26 | 5,206 | the long-coat walker |
| 37 | FEAT_WHEEL_RING | subtle | 22 | 5,228 | wheel accent rings |
| 38 | FEAT_BEACON | subtle | 66 | 5,294 | belly beacons |
| 39 | FEAT_SKY_LIGHTS | subtle | 176 | 5,470 | sparkling city lights on the horizon |
| 40 | FEAT_GND_POOLS | subtle (supporting at street level) | 104 | 5,574 | lamp light pools |
| next | FEAT_HERO_DETAIL | supporting | 234 | 5,808 | freighter containers and mast, airship fins, patrol wings |
| then | FEAT_PATROL_LIGHT | supporting | 158 | 5,966 | patrol craft's searchlight cone |
| then | FEAT_HOLO_WIPE | supporting | 114 | 6,080 | wipe between adverts |

**The candidate** = rungs 1 to 40, built after the last change of this task: **65,252 bytes**, 28
under 65,280 and 284 under the cap. It needs every `subtle` picture switch and every unclassed one;
the four holo switches ROLL, FRINGE, GLITCH, BOB save 0 (never built). If a later build of the same
list lands above 65,280, the next rung is FEAT_HERO_DETAIL, the first `supporting` one.

**Frame cost.** The page draws nothing per frame: no timers (fades are `animate`), the stats
refresh every 400 ms only with `FEAT_STATS` and its class on, the title's dim is a translucent
gradient on the overlay (no `filter` on the canvas), and the overlay is `visibility: hidden`
while running.

**Looked at** (`shots/T13/`, packed file): title, HUD and menu in Chromium, Firefox and WebKit at
1280 x 720, at 448 x 998 ratio 3 with touch, at 998 x 448 and 360 x 640; the loading title
("Raising the towers") in Chromium and WebKit; the no-WebGL2 message and the lost-context notice.
Seen and fixed on the way: the title's italic Y clipped in WebKit (padding), WebKit's serif ENTER
(`system-ui` without a fallback), the hint running off a phone (now wraps), two-line labels (label
column 7rem), the title on two lines with a phone on its side (`min(9vw,14vh)`), the City row's
number top-aligned with `FEAT_SEED` off. No title picture of the original exists in
`docs/reference/`; I compared against the original's `index.html` styles, not a rendering.

**Not verified.** A real phone or tablet (Full screen, Back to tour, City and Radio rows: H-T12-7,
H-T12-8 still open); Safari on an iPhone (R9 is checked only as the order of calls); the start-up
times at CPU 4x; first frame within 1 s (Chromium 1,146 ms, Firefox and WebKit about 6 s);
`npm run gate` with default switches; the webkit-prefixed full screen of old iPads (cut). M5: the safe-area inset and finding 12 on a notched iPhone or a cut-out phone in full screen (env() is 0 everywhere here); finding 13 only with `matchMedia` stubbed (no standalone launch here); finding 1 only with a link status forced false (no real failing shader); Playwright WebKit with phone emulation is not Safari on iOS; `npm run gate` not run (default switches are T16's, and `dist/` is shared).
