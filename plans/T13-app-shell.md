---
id: T13-app-shell
title: The page
status: draft
depends_on: [T03, T04, T05, T06, T07, T08, T09, T10, T11, T12]
owns: [src/main.ts, src/app/**, tests/app/**, plans/T13-app-shell.md]
reads: [architecture.md, AGENTS.md, src/**, docs/original/behaviour.md]
budget: 2900
updated: 2026-12-06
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
| APP-01 | Boot order, title over the flying city, progress | |
| APP-02 | Title and menu: every row, Esc, ≡, landscape fit | |
| APP-03 | HUD: chip, hint, toast, touch buttons, notice | |
| APP-04 | Stats overlay (`FEAT_STATS`) | |
| APP-05 | Sound starts on the first ENTER only | |
| APP-06 | Mood | |
| APP-07 | Detail, now live | |
| new | Frame rate row and first-run cap | |
| APP-08 | Full screen | |
| APP-09 | Back to tour on touch | |
| APP-10 | City row (`FEAT_SEED` for the typed field), `?seed=`, New | |
| APP-11 | Radio row and R | |
| APP-12 | Stored settings (the unused volume is dropped) | |
| APP-13 | First-run tier, step-down | |
| APP-14 | URL parameters | |
| APP-15 | Messages (no-script text only if the container carries it) | |
| APP-16 | Debug API (tooling only; the smoke run's flags stay) | |
| APP-17 | Page metadata | |
| APP-18 | UI colours and type; title stripes and shadows (`FEAT_LOGO`) | |
| CAM-09 | Photo mode's effect (`FEAT_PHOTO`) | |

## 7. Idempotence and recovery

Every command is safe to re-run; `dist/`, `.tmp/T13/` and `shots/T13/` are disposable. Browser
runs use throwaway profiles in `.tmp/T13/` and close every browser, also on failure. A failing
whole-app command in a file this task does not own is reported to its owner, not fixed (AGENTS.md
"Parallel tasks"). Switches turned off for the cap are listed in the Decision log so they can be
turned back on in one pass. Nothing outside this folder is written.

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
