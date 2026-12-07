---
id: T13-app-shell
title: The page
status: in-progress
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
| APP-01 | Boot order, title over the flying city, progress | kept: title and status painted at about 25 ms in all three engines, "Raising the towers" shown through the compile; the city flies behind the menu. Simplified: four statuses, no progress bar (nothing can follow the compile), no loading glow |
| APP-02 | Title and menu: every row, Esc, ≡, landscape fit | kept; simplified look (one letter-spacing, one panel style, flat pressed colour, no loading glow); title size `min(9vw,14vh)` so a phone on its side keeps the title on one line and the menu scrolls; the original's extra tightening below 30rem tall was cut (30 bytes) |
| APP-03 | HUD: chip, hint, toast, touch buttons, notice | kept; fades by `Element.animate`; the hint wraps instead of running off a narrow phone |
| APP-04 | Stats overlay (`FEAT_STATS`) | kept behind the switch, three lines (fps, frame and CPU ms; scale, tier, city; radio, speed, altitude); no draw or triangle counts (not exported in the shipped build) and no audio state. Off in the candidate |
| APP-05 | Sound starts on the first ENTER only | kept: `audioStart` only in ENTER/Resume and Esc-resume handlers, wrapped so a browser without Web Audio still enters (Playwright WebKit) |
| APP-06 | Mood | kept (menu eased and silent, T with a toast, stored, `?mood=`) |
| APP-07 | Detail, now live | kept: `setTier`, no reload; the governor's changes come back through `onTier` |
| new | Frame rate row and first-run cap | kept: 30 / 60 / Display; first run is the engine's (60 on touch-first, display otherwise) |
| APP-08 | Full screen | kept: standard API with `navigationUI: 'hide'` (passed the packed-file test), state from `fullscreenchange`, hint where there is no API, nothing when launched standalone. Simplified: no webkit-prefixed pair (iPad Safari before 16.4 gets the hint); standalone detected by `display-mode` only |
| APP-09 | Back to tour on touch | kept |
| APP-10 | City row (`FEAT_SEED` for the typed field), `?seed=`, New | kept; with `FEAT_SEED` off the row shows the number and New |
| APP-11 | Radio row and R | kept, frequencies on the buttons, caption "NAME freq · GENRE"; three stations with `FEAT_STATIONS5` off. Simplified: no per-button title (the caption names the station) |
| APP-12 | Stored settings (the unused volume is dropped) | kept: one key `sc64`, a comma record, each field validated alone |
| APP-13 | First-run tier, step-down | kept (first-run tier is the engine's device default; the original's memory/cores rule is gone, as designed) |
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
- [ ] Left for others: `npm run gate` with default switches (needs `src/features.ts`, T16 / the
  orchestrator); first frame within 1 s here and 3 s at CPU 4x (T00's start-up work; not met by
  Firefox and WebKit, 1,146 ms in Chromium; the 4x run not made); the human checks of section 6.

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

## 11. Contract change requests

- (Withdrawn: smoke waiting for the first frame. T00 made that change while this task ran.)
- **To T12, `src/camera/rig.ts`:** `KeyH` in `KEYS` only with `FEAT_STATS`, as `KeyP` is with
  `FEAT_PHOTO` (camera imports features already), so H is not a dead key when the stats are off.
- **To T16 / the orchestrator, `src/features.ts`:** the defaults for the cap, section 12.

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
`npm run gate` with default switches; the webkit-prefixed full screen of old iPads (cut).
