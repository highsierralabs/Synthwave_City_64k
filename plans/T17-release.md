---
id: T17-release
title: Release
status: in-progress
depends_on: [T16]
owns: [README.md, THIRD-PARTY-NOTICES.md, docs/FIDELITY.md, docs/release/**, plans/T17-release.md]
reads: [architecture.md, AGENTS.md, docs/**, plans/**]
budget: 0
updated: 2026-12-07
---

# T17: release

## 1. Purpose

The build can be handed over: a README that says what it is, how to open it, how it was built and
what was and was not checked; the fidelity ledger; the release file itself in the repository.

## 2. Context and orientation

The design is `architecture.md` (§6.2 lists what cannot be verified on the build machine); the
run's record is `docs/RUN_LOG.md`. The sources for this task are the finished plans' Outcomes and
fidelity tables, `docs/SIZE.md` (T16), `docs/PERF.md` (T14) and `docs/compare/` (T15). The
repository is private and stays so; nothing here assumes a public page.

### What the run has settled since this plan was written (orchestrator, 2026-12-07)

Read these before writing a line; each must show in the README or the ledger.

- **The operator's phone** (`docs/PERF.md`, "What the operator's phone showed"): the build at
  Medium held 60 frames a second at full size and the battery went from 81.5 to 87.8 F in ten
  minutes; the operator's words are there and may be quoted. The README's performance paragraph
  is built on that and on the R6 table as worded after DC-01 (GPU time judged at full clock, the
  as-shipped figures beside it).
- **A deliberate difference from the original** (D-31): this build has about 1.5 to 1.6 times the
  original's billboards and banners, at the operator's request; the original's own are all in
  their places. The ledger says so in its totals and in the holograms table; it is not a defect.
- **Known limits, for "What was checked, and what was not"** (the run log's "Decisions made for
  the operator" and Reviews table have each): a display or power-saving mode that ticks at 30
  under the 60 cap reads as load and ends at Low (the 30 fps saver avoids it); turning the phone
  on the exact frame the governor lowers the tier stores one tier lower; no GPU probe; if a shader
  fails to link the page shows the message over the city and does not let the user enter; a few
  extra billboards per city may cut through a roof billboard; Safari on an iPhone was never run
  (Playwright's WebKit only, which has no Web Audio: the Silent-switch behaviour of R9 is
  declared in the page and unverified); the new governor rule was not run on the phone itself
  (the phone ran the build before review round 6's fixes); heat was measured over ten minutes,
  once.
- **What is off at release** comes from `docs/SIZE.md` and `src/features.ts` as the squeeze left
  them, not from any earlier list; `docs/compare/README.md` has what each missing feature looks
  like and the differences that need code.
- **Reviews**: the README's "how it was built" says who reviewed (Codex, `gpt-6.2-astra`, the
  number of rounds and of findings from the run log's Reviews table) and that a Claude agent that
  wrote none of the code tested the page as a stranger.
- No tailnet or machine name, no user-home path, no account name in anything you write: the
  `pre-push` hook scans for them.

## 3. Scope

Owned: `README.md`, `THIRD-PARTY-NOTICES.md`, `docs/FIDELITY.md`, `docs/release/**`.

`docs/FIDELITY.md` lists every feature id of `docs/original/` as kept, simplified (how) or cut
(why, and the bytes it would cost), from the plans' fidelity tables and T15's findings.
`docs/release/synthwave-city-64k.html` is the gated build, byte for byte. No licence file: that is
the operator's decision. The README's section "What was checked, and what was not" repeats design
§6.2 as it actually turned out.

Optional, first to go: nothing.

## 4. Interfaces

Consumes the finished tree. Provides the four owned paths. It changes no source file.

## 5. Plan of work

**M1. The release file.** `npm run gate` over the committed tree; copy
`dist/synthwave-city-64k.html` to `docs/release/`; confirm the copy's bytes equal the build's
(a hash of each) and that a second build gives the same bytes.

**M2. `docs/FIDELITY.md`.** One table per area (frame and post, sky, ground, buildings, street
life, air traffic, beams, holograms, audio, camera, app, the plan), one row per feature id: its
class from the inventory, its end state, how it was simplified or why it was cut, and where to
see it (a pair in `docs/compare/`). Totals at the top: how many kept, simplified, cut, by class.
Every `signature` feature must be kept; if one is not, stop and report.

**M3. `README.md`.** What it is, in two sentences; the file's size; how to open it (from disk,
on a phone, the controls); what is in it; how it compares with the original (the totals, three or
four pairs, the cost per frame from `docs/PERF.md`); how it was built (the stack, the commands);
"What was checked, and what was not", honestly; where it came from (the original, the earlier
single-file build, and the demos that prompted the original, as the original's README credits
them). Plain words; no claim a check does not back.

**M4. `THIRD-PARTY-NOTICES.md`.** What ships that is not the operator's own: expected to be
nothing (no runtime dependency). Say so, and list the development tools by name and licence as
installed, as information.

## 6. Validation and acceptance

- `docs/release/synthwave-city-64k.html` exists, is at most 65,536 bytes, equals the gated build,
  and opens from `file://` (`npm run smoke -- --file docs/release/synthwave-city-64k.html`).
- `docs/FIDELITY.md` has a row for every feature id found in `docs/original/*.md` (a script
  counts the ids in both and prints the difference: none). The script is
  `node .tmp/T17/ids.mjs`, run from the build folder; read-only. It prints the ids in each, the
  difference both ways and any duplicate; recounts the totals from the rows and fails if the
  ledger's Totals table disagrees; lists the `signature` and `supporting` features that are not
  `kept`; prints the counts by area for the README; and fails if a row says a `FEAT_X` is on or
  off where `src/features.ts` says otherwise. It must end `IDS OK: no difference`. (`.tmp/` is
  git-ignored, so the script is scratch: if it is lost, its rules are the ones just listed.)
  `node .tmp/T17/licences.mjs` prints the development tools' licences for M4, also read-only.
- Every number in the README is found in `docs/SIZE.md`, `docs/PERF.md` or a plan's Outcomes.
- `node scripts/plans-check.mjs --unowned` passes; `npm run gate` exits 0.
- No user-home path, machine name or address appears in any tracked file (the `pre-push` scan
  passes when the orchestrator pushes).

Human checks: the operator reads the README.

## 7. Idempotence and recovery

Every step is a file written from other files and can be redone.

## 8. Progress

The task runs in two phases on the orchestrator's instruction (2026-12-07): phase 1 writes the
documents while a final review round and a second stranger's-eyes pass run on the tree; phase 2,
when the orchestrator says the tree is final, refreshes every number that moved, makes the release
copy (M1), runs the acceptance and closes the plan. Phase 1 ran no `build`, `gate`, `size`,
`verify`, `smoke`, `lab` or `compare` (other agents may be writing `src/`, `tests/`, `tools/` and
`dist/`); only `node scripts/plans-check.mjs --unowned` and the two read-only scripts in `.tmp/T17/`.

**Settled after section 2 was written** (the orchestrator, 2026-12-07, after the squeeze; folded
into the documents):

- The file is 65,404 bytes, 132 under the cap, as of commit `e297157` (may move by a few bytes in
  phase 2).
- T16 turned 16 picture switches back on in T15's ranked order (ranks 1 to 10, 12, 13). Still off
  in the picture: hero detail, sway, lamp pools and the unranked ones; every menu extra and radio
  rung is off. `src/features.ts` and `docs/SIZE.md` are the authority.
- One page cut paid for a picture feature: the touch full-screen button shows one icon in both
  states.
- The shipped shaders are written through `#define` macros since the squeeze: proven in Chromium
  (D3D11), Firefox and WebKit here; the phone ran the build before the squeeze (and a lab build
  with every picture switch on), so the release file's shaders have not met the phone's Mali
  compiler. In the README under "What was checked, and what was not".
- First frame after the squeeze: Chromium 1.4 s, Firefox 6.6 s, WebKit 7.0 s (design's starting
  value 1 s: not met in Chromium). On the phone 2.5 s, before the squeeze.
- Phone views cost 2 more draws and 5,800 to 10,400 more triangles than before the squeeze (the
  lamp posts).
- Reviews: seven Codex rounds in the run log; round 8 and a second stranger's pass running.

- [x] 2026-12-07 (phase 1) M2: `docs/FIDELITY.md` written, 159 rows (every id of
  `docs/original/*.md`), one table per area, totals at the top. `node .tmp/T17/ids.mjs` was seen
  failing first (the totals table still held zeros: `FAIL totals row for signature says 0, 0, 0,
  0; the rows give 22, 7, 0, 29`), then: 159 ids, 159 rows, no difference either way, no
  duplicate, totals agree, 53 switch states checked against `src/features.ts`, `IDS OK: no
  difference`.
- [x] 2026-12-07 (phase 1) M3: `README.md` written.
- [x] 2026-12-07 (phase 1) M4: `THIRD-PARTY-NOTICES.md` written; `node .tmp/T17/licences.mjs`:
  0 runtime dependencies; 7 direct development dependencies; 104 packages in the lockfile (82 MIT,
  12 MPL-2.0, 6 Apache-2.0, 2 BSD-3-Clause, 1 ISC, 1 BSD-2-Clause).
- [x] 2026-12-07 (phase 1) `node scripts/plans-check.mjs --unowned`: OK. The four written files
  scanned for this machine's name, its account name, user-home paths and tailnet names: none.
- [ ] Phase 2: refresh the numbers below that moved; M1 (the copy and its hashes); the acceptance;
  Outcomes; `status: done`.

**Numbers to refresh in phase 2**, where each is written and where it comes from:

| Number (as written in phase 1) | Where it is written | Source |
|---|---|---|
| 65,404 bytes, 132 under the cap | `README.md` opening ("The file") | `npm run build` on the final tree; `docs/SIZE.md` "The answer" |
| Two builds give the same bytes | `README.md` "Checked" | M1's own second build and hashes; `docs/SIZE.md` Reproducibility |
| 16 picture switches turned on by the squeeze | `README.md` "Cost per frame" cautions and "How it was built" | `docs/SIZE.md` |
| Which switches are off: hero detail, sway, lamp pools and eleven unranked; H, P, gamepad, typed city number, keys table; Starport, Plaza and the per-station instruments | `README.md` "Controls" (the "Not in this file" line), "What is in it" (the radio), "What a viewer ... can still find"; `docs/FIDELITY.md` rows naming a `FEAT_*` and its cost | `src/features.ts`, `docs/SIZE.md` "Every switch" (costs); `ids.mjs` fails on a row whose on/off no longer matches |
| Ledger totals: 100 kept, 41 simplified, 18 cut; signature 22/7/0, supporting 34/15/0, subtle 17/5/14, none 27/14/4; by area 77/25/13, 11/4/2, 12/12/3; seven signature simplified | `docs/FIDELITY.md` Totals and its bullets; `README.md` "Feature by feature" | `node .tmp/T17/ids.mjs` |
| 7 review rounds, 94 findings (16+18+11+8+17+16+8) | `README.md` "The run" | `docs/RUN_LOG.md` Reviews table, Findings column |
| One stranger's-eyes pass, 14 findings | `README.md` "The run" | `docs/RUN_LOG.md` Progress, 2026-12-07 00:45 row, and the second pass's row when logged |
| First frame: Chromium 1.4 s, Firefox 6.6 s, WebKit 7.0 s | `README.md` "Not checked" (start-up) | the run log's last `npm run smoke` row (13:08: 1,385, 6,562, 6,997 ms), or phase 2's own smoke run |
| Pair similarities 98.2, 99.1, 98.7, 98.8 | `README.md` pairs table | `docs/compare/README.md`, T16 column (only if the pairs are re-rendered) |
| +2 draws, 5,800 to 10,400 triangles in the phone views | `README.md` "Cost per frame" | `docs/SIZE.md` Frame cost |
| 2,580 bytes taken out by the tools | `README.md` "How it was built" | `docs/SIZE.md` |
| "The release file has not run on the phone" | `README.md` first "Not checked" bullet | the run log, if the operator runs it before the release |

Numbers that are measurements of earlier files and stay as they are, each labelled with its file in
the README: the R6 table (65,356 bytes; main thread on 65,420), R7's 6.2 ms (65,420), the phone's
readings (65,388 and the lab build).

## 9. Surprises and discoveries

- **The record contradicts itself in four places** (phase 1; none is this task's to fix, all
  reported to the orchestrator):
  1. `docs/SIZE.md` "R4 kept" says "Picture: 12 switches off" and then lists 14, plus `FEAT_CRT`
     (15); `docs/compare/README.md` says "26 switches off, among them 12 picture switches".
     `src/features.ts` has 25 off: 6 menu extras, 4 radio, 15 picture (CRT included). `docs/SIZE.md`
     also says "26 off" in one place and "25 stay off" in another (`FEAT_PROBE` was deleted in
     between). The ledger follows `src/features.ts`.
  2. BEAM-03: `plans/T09-beams.md`'s fidelity row and Outcomes and `docs/compare/README.md` (`sun`
     pair; "Differences that remain") say the searchlights wait on T09's contract change request 1,
     but T09's own Progress records it done in the maintenance pass of 2026-12-06 (140 of 140 lit
     beams equal the original's at High). T15 still saw one searchlight in `sun` at another angle,
     after that; the cause is not in the record. The ledger says so in BEAM-03's row.
  3. T15's findings table gives no class (`?`) to STR-03 to STR-06, AIR-02, AIR-03, BEAM-04 and
     HOLO-13, which the inventory classes by range (`STR-02..06` subtle, `AIR-01..03` supporting,
     `BEAM-03/04` signature, `HOLO-12/13` supporting). The ledger uses the inventory's ranges.
  4. `src/features.ts` has `FEAT_HOLO_ROLL`, `FEAT_HOLO_FRINGE`, `FEAT_HOLO_GLITCH` and
     `FEAT_HOLO_BOB` on, and `docs/SIZE.md` lists them as on, but they guard nothing: the four
     effects were never built (D-23). The ledger records HOLO-04, -05, -07 and -10 as cut.
- With `FEAT_STATIONS5` off, the billboards of the two stations off the air are replaced by
  stand-in adverts (`src/holo/atlas.ts`), so HOLO-16 lost something to the radio's rung; no plan
  says so.

## 10. Decision log

- 2026-12-07 **The ledger's states.** `kept` = the owning plan records the original's behaviour;
  `simplified` = the plan's end state names a simplification (including "kept, simplified" and an
  id one of whose sub-rows is simplified) or one of several switches of the id is off; `cut` =
  absent from the release (switched off, or never built). Rule-based rather than judged row by row,
  so a reader can check each row against the plan it cites. Where a plan says "kept" but notes a
  difference (STR-01's draw distance, HOLO-01's advert assignment by tier), the row keeps "kept"
  and says the difference.
- 2026-12-07 **Classes.** The inventory's own, ranges expanded; `none` where it gives none
  (mechanisms, sign kinds, most of the camera and the page, AUD-13 to AUD-17). AUD-10, AUD-11 and
  AUD-12 carry mixed or partial labels in `behaviour.md`; they are counted `signature`, the strict
  reading, so they show up in the signature check.
- 2026-12-07 **Signature features simplified, not cut: reported, not decided.** Section 5 says
  "every `signature` feature must be kept; if one is not, stop and report". None is cut; seven are
  `simplified` by the rule above (SKY-09, GND-03, STR-08, BEAM-01, AUD-10, AUD-11, AUD-12), all
  present in the release, which is what R3 asks ("present"). The documents say so plainly; whether
  "kept" in section 5 means "present" is the orchestrator's call, put to it in the phase 1 report.
- 2026-12-07 **How to open it on a phone.** The README says what the record shows (the operator
  opened it from `npm run serve` on the build computer) and that opening it from a phone's file
  manager was not tried, rather than repeating the design's promise. No tailnet detail is written.
- 2026-12-07 **The R6 table in the README** is `docs/PERF.md`'s, labelled with the file it measured
  (65,356 bytes, before the squeeze), with the squeeze's added draws and triangles beside it, not
  re-derived.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished.
