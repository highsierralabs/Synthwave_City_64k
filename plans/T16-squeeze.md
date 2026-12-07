---
id: T16-squeeze
title: Under the cap, with a ledger
status: ready
depends_on: [T14, T15]
owns: [src/features.ts, docs/SIZE.md, plans/T16-squeeze.md]
reads: [architecture.md, AGENTS.md, src/**, tools/**, scripts/**]
budget: 0
updated: 2026-12-07
---

# T16: under the cap, with a ledger

## 1. Purpose

The file is under 65,536 bytes with room to spare, and `docs/SIZE.md` says what every byte buys:
each module's cost, each feature switch's cost and state, and proof that bytes were taken in the
order the operator chose (menu extras, then the radio, the picture last).

## 2. Context and orientation

- R1 and R4 of `architecture.md`, and §5.1: the budgets, the feature switches and the cut ladder.
  §2.3 has the measurements the budgets came from.
- The only size that counts is the file `npm run build` writes. `npm run size` repeats the build
  with each module stubbed and prints the marginal bytes; `--off FEAT_X` builds with a switch
  off. The container's overhead is about 870 bytes at this size.
- `src/features.ts` holds one boolean per optional feature. T00 wrote it with everything on. If
  the assembled file was over the cap when T13 landed, the orchestrator turned some switches off
  to keep the gate green and recorded each in this plan's Progress: start by reading that list.
- The earlier single-file build's squeeze is the model for method (its `SIZE.md` and
  `plans/T14-squeeze-release.md`, in `C:\highsierralabs\Synthwave_City_html`): what was tried,
  what each step saved, and which ideas cost bytes instead.

### After the phone checkpoint (orchestrator, 2026-12-07)

- **What this task is for now.** The phone holds 60 frames a second at Medium and stays cool, and
  the operator finds the picture good at phone size. What is left to win is fidelity: 42 switches
  are off, among them every `subtle` picture feature and one `supporting` one
  (`FEAT_HERO_DETAIL`, 218 bytes), because the page costs about 4,350 bytes against a budget of
  2,900. Every byte this task wins goes back into the picture.
- **The order for turning switches back on** is the fidelity pass's ranking, made from the
  pictures (`docs/compare/README.md`, "what a viewer misses most"; the pairs are in
  `docs/compare/switches/`): 1 `FEAT_BLD_SHOP_ROOMS` with `FEAT_BLD_SHAPES` (shop fronts are flat
  slabs without them); 2 `FEAT_HULL_DETAIL` (near haulers and drones are unlit grey slabs);
  3 `FEAT_BLD_ROOMS` with `FEAT_BLD_GLASS` and `FEAT_BLD_REVEAL` (near facades are flat squares);
  4 `FEAT_BLD_RING_SIGNS`; 5 `FEAT_SKY_CLOUDS`; 6 `FEAT_GND_POSTS`; 7 `FEAT_SKY_LIGHTS`;
  8 `FEAT_BLD_BARS`; 9 `FEAT_BLD_HELIPADS`; 10 `FEAT_CAR_TRIM`; 11 `FEAT_HERO_DETAIL`;
  12 `FEAT_GND_ZEBRA` and `FEAT_GND_STOP`; 13 `FEAT_CA`; 14 `FEAT_SWAY`; 15 `FEAT_GND_POOLS`;
  nothing was seen from the rest. **This order replaces the design's class order inside the
  picture** (D-32: `FEAT_HERO_DETAIL` is the one `supporting` switch off, and the pictures put it
  eleventh, because no hero ship is near in any reference view). Where a rung does not fit the
  room and a later, cheaper one does, take the later one and say so: the aim is the most missed
  picture per byte, in rank order. A group named together goes on together or not at all, unless
  the pictures show one of them alone is worth it.
- **More billboards are in** (D-31, the operator's request; about 42 bytes in `src/plan/index.ts`).
  They are not a rung: do not switch them off to pay for anything.
- **Page cuts that pay for picture** (the orchestrator's decision, in the spirit of R4: the picture
  last). Three things on the page that are not in R4's list of menu extras but are not picture
  either, as T13 measured them: the favicon (88 bytes), the second full-screen icon (48: one icon
  for both states), the theme colour and home-screen meta (32). Take each one only when what it
  buys turns a picture switch on that would otherwise stay off, and enter it in the ledger and in
  this plan's Decision log; the orchestrator lists it among the decisions made for the operator.
- **`FEAT_PROBE`** is unused since T14's last milestone (the governor's probe was removed after
  the phone showed it misreads the display): delete its line.
- **Room.** End M3 with at least 256 bytes of room, as the design says: the final review's fixes
  come out of it. After that review the orchestrator may ask for one more rung to be turned on if
  the room left allows, keeping at least 64.
- **The pairs.** After M3, render the reference pairs again from the final tree into
  `docs/compare/` (the fidelity pass's folder: granted for this window) and correct its README
  where a switch turned on has made a line false.

## 3. Scope

Owned: `src/features.ts`, `docs/SIZE.md`. This task is a **serial window**: while it runs nothing
else does. It may edit any path to save bytes without changing behaviour (each step measured with
`npm run build`, kept only if `npm run verify` still passes), and it sets the feature switches.

If there is room under the cap, it is spent in the reverse of R4's order: picture features that
were cut come back first, then the radio, then menu extras.

Optional, first to go: nothing ships from this task.

## 4. Interfaces

Consumes the build, `size` and `verify` scripts and every module's switches. Provides the final
state of `src/features.ts` and `docs/SIZE.md`. A change to a build tool (`tools/**`,
`scripts/**`) that only saves bytes is made here and logged; one that changes what a tool does is
a request to T00's plan through the orchestrator.

## 5. Plan of work

**M1. The baseline.** `npm run build` and `npm run size` on the tree as it stands: the file, the
split of the program into GLSL and JavaScript, each module's marginal bytes against its budget,
and the cost of every switch (one build each with it off). All of it into `docs/SIZE.md`.

**M2. Lossless squeeze.** Steps that change no pixel and no behaviour, one at a time, each
measured and kept only if the file shrank and `verify` passed: the compressor's settings; terser
option sets; the shader minifier's naming; repeated-but-not-identical text made identical across
modules (the same helper call, the same spelling of the same number); tables as packed strings;
dead helpers and stale shaders removed; DEV-only code proven absent from the packed program. A
log row per step: what, before, after, kept or not.

**M3. The ladder.** With the squeezed file measured: if it is over the cap, turn switches off in
R4's order (design §5.1) until it is under with at least 256 bytes of room, taking the rung that
saves the most within the current class before moving to the next class. If it is under, turn
back on what was off, in the reverse order, as far as the room allows. A picture switch is never
off while a menu or radio rung that would have paid for it is on. Each switch's final state and
measured cost goes in the ledger, with a picture of what an off switch removes where it is a
picture feature.

**M4. Prove the result.** `npm run gate`; `npm run smoke` in the three engines; `npm run compare`
on the views any changed switch touches; `npm run measure` to confirm the frame cost did not
rise. The final file size, the room left, and the build's reproducibility (two builds, same
bytes).

## 6. Validation and acceptance

- The packed file is at most 65,536 bytes (R1), with the room left stated.
- `docs/SIZE.md` has: the final size; each module's marginal bytes against its budget; every
  feature switch with its cost and state; the squeeze log; and a short section showing R4 was
  kept (which classes have rungs off, and that no later class does while an earlier one has rungs
  on).
- `npm run gate` exits 0; `npm run verify` passes; smoke passes in three engines.
- The Decision log names every edit outside the owned paths.

Human checks: none beyond the release's.

## 7. Idempotence and recovery

The build is reproducible, so every measurement can be repeated. Each squeeze step is one commit
or one logged change that can be reverted alone.

## 8. Progress

- [ ] Not started.

- 2026-12-06 (orchestrator, at T13's landing; design §5.1) **Forty switches turned off so the
  committed tree passes the gate.** With the real page in, the file was 70,778 bytes with every
  switch on, 5,242 over the cap: the page costs 5,348 against a budget of 2,900. T13's executor
  measured the ladder in the agreed order (its plan, Outcomes, has each rung's bytes); the
  orchestrator set them in `src/features.ts`: 65,332 bytes, 204 under the cap, with the governor
  still a stub. Off, in ladder order:
  - menu extras: `FEAT_STATS`, `FEAT_PHOTO`, `FEAT_GAMEPAD`, `FEAT_KEYS`, `FEAT_LOGO`,
    `FEAT_SEED` (1,060 together);
  - radio: `FEAT_AMBIENCE`, `FEAT_SWING`, `FEAT_VARIANTS`, `FEAT_STATIONS5` (570);
  - picture, every `subtle` or unclassed switch (about 3,900): `FEAT_CRT`, `FEAT_GND_POSTS`,
    `FEAT_HULL_DETAIL`, `FEAT_BLD_SHOP_ROOMS`, `FEAT_BLD_PLANT`, `FEAT_BEAM_MOTES`,
    `FEAT_BLD_HELIPADS`, `FEAT_SKY_CLOUDS`, `FEAT_BUS_WINDOWS`, `FEAT_CAR_TRIM`,
    `FEAT_BLD_GLASS`, `FEAT_BLD_ROOMS`, `FEAT_SWAY`, `FEAT_BLD_SHAPES`, `FEAT_GND_SLABS`,
    `FEAT_GRAIN`, `FEAT_CA`, `FEAT_BLD_BARS`, `FEAT_BLD_REVEAL`, `FEAT_BLD_RING_SIGNS`,
    `FEAT_SKY_BAND`, `FEAT_PLUMES`, `FEAT_GND_STOP`, `FEAT_GND_ZEBRA`, `FEAT_GND_FLOOR`,
    `FEAT_COAT`, `FEAT_WHEEL_RING`, `FEAT_BEACON`, `FEAT_SKY_LIGHTS`, `FEAT_GND_POOLS`.
  No `signature` or `supporting` switch is off. **This is a holding position, not the release's
  choice:** every `subtle` picture feature being off is far more than the design expected, and it
  is the page's overrun that pays for it. This task's first job is to win those bytes back
  (the page first: 5,348 against 2,900; then structure everywhere) and turn picture switches back
  on in the reverse of the ladder. The governor (T14, about 500) still has to fit.
- 2026-12-06 (orchestrator) Unit tests now load `src/features.ts` with every switch on
  (`vitest.config.mjs`), so a switch set here cannot fail a feature's own tests; the packed
  file's behaviour with the switches as set is checked by `npm run input` and `npm run smoke`.
- 2026-12-07 (T14, the one edit to this file its brief allowed; reasons in
  `plans/T14-performance.md`, Decision log) Two more switches off:
  - `FEAT_HERO_DETAIL` (`supporting`, T08; the first picture rung of the brief's ladder): the
    governor without its probe was 65,574, 38 over; off, 65,356 (218 bought, room 180).
  - `FEAT_PROBE` (the governor's own probe): on the RTX with vsync on, its fence at 60% of the
    interval walked Medium down to Low in 15 s; off in the release until the phone checkpoint
    says whether it helps there (about 80 to 100 bytes to turn back on).
  Room at T14's M4: 180 bytes. `FEAT_HERO_DETAIL` needs 218 to come back.

## 9. Surprises and discoveries

- 2026-12-06 (maintenance pass, T00's executor; T10's granted request) `src/features.ts` gained
  twelve switches under `// holograms (T10)`, all `true`: `FEAT_HOLO_TICKERS`,
  `FEAT_HOLO_SUBLINES`, `FEAT_HOLO_WIRES`, `FEAT_MOTIF_GRID`, `FEAT_MOTIF_SKYLINE`,
  `FEAT_MOTIF_BULBS`, `FEAT_MOTIF_CHECKER`, `FEAT_MOTIF_LASERS`, `FEAT_MOTIF_BARS`,
  `FEAT_MOTIF_HALFTONE`, `FEAT_MOTIF_MOON`, `FEAT_MOTIF_SPEED` (80 switches in all, from 68). What each saves
  (`npm run size -- holo --off ...`, measured one after another on 2026-12-06): wires 1,134 (with
  the stage glow), tickers 586, sublines 258, skyline 88; the other motifs' isolated figures are in
  `plans/T10-holograms.md` section 11. With every switch on the file did not change (holo 8,442).

## 10. Decision log

None yet.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished.
