---
id: T17-release
title: Release
status: done
depends_on: [T16]
owns: [README.md, LICENSE, THIRD-PARTY-NOTICES.md, docs/BUILD.md, docs/FIDELITY.md, docs/release/**,
       docs/screenshots/**, .github/workflows/pages.yml, plans/T17-release.md]
reads: [architecture.md, AGENTS.md, docs/**, plans/**]
budget: 0
updated: 2026-12-08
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
- [x] 2026-12-07 (phase 2) The orchestrator declared the tree final at `44ff745` (review round 8
  closed: 12 findings, 8 fixed, 1 left as the original's look, 3 not fixed; the second stranger's
  pass: 14 findings, no code change; 65,412 bytes, 124 room; no switch changed). This task had the
  serial window. Numbers refreshed in `README.md` and `docs/FIDELITY.md` (table below, "Phase 2"
  column); BEAM-03's row and the README now say CCR 1 landed and the one `sun` searchlight's cause
  was not found; the second stranger's findings are in the README's known limits and "what a
  viewer can find"; HOLO-01's note has the overlap at about 11 s.
- [x] 2026-12-07 (phase 2) M1. `npm run gate` over the committed tree (`git status` clean before
  it): `dist/synthwave-city-64k.html  65,412 bytes   change 0   room under 65,536: 124`, every step
  ok, `GATE OK` (`.tmp/T17/gate.txt`). Copied to `docs/release/synthwave-city-64k.html`.
  `node .tmp/T17/hash.mjs`: both 65,412 bytes, sha256
  `b14ed43e97fd3983c0ef27a64bcb2e1375e4accd488de79db9c457c9c6f5d59e`, the orchestrator's hash.
  A second `npm run build` (EXIT 0, `change 0`; deflate 64,582 + overhead 830, terser D, minified
  144,653): the gated build kept aside, the new `dist/` file and the release copy all three the
  same hash, `SAME: every file has the same bytes`. `git check-attr -a
  docs/release/synthwave-city-64k.html`: `binary: set`, `diff: unset`, `merge: unset`,
  `text: unset` (`eol: lf` is listed but has no effect with `text` unset), so git does not touch
  its line endings.
- [x] 2026-12-07 (phase 2) Acceptance, each run by this task:
  - `npm run smoke -- --file docs/release/synthwave-city-64k.html` (smoke takes `--file`, and does
    not build then): 65,412 bytes; Chromium 156 on the RTX 4070 SUPER (D3D11) first frame 1,421 ms,
    496 frames in 3 s, p95 6.2 ms; Firefox 157 first frame 6,317 ms, 496 frames, p95 6.1 ms;
    WebKit 27.2 first frame 6,746 ms, 125 frames, p95 30.0 ms; every canvas 1280 x 720 with a
    picture (mean 55.3, 55.7, 54.9 of 255); `SMOKE OK` (no console error, page error, shader log or
    request other than the file).
  - `node tools/glslmin/browser-test.mjs`: `PASS: 28 programs, every variant compiled, linked and
    matched` (Chromium on the GPU only; seven corpus entries print "skipped (original does not
    build)": their original text does not compile alone).
  - `npm run smoke -- --phone --no-build` on the same `dist/` file: product 60.3 frames a second at
    165.7 ticks, canvas 672 x 1497; saver 30.0 on the harness; the governor down to 0.90 and back in
    0.5 s, Low in 3.5 s under the heavy load, Low kept after a reload; WebKit with touch first frame
    6,739 ms; `SMOKE OK`.
  - `npm run input`: 94 `ok` lines, none failing, `INPUT OK` (a DEV bundle of the sources, not the
    packed file).
  - `node .tmp/T17/ids.mjs`: 159 ids, 159 rows, no difference, totals agree, 53 switch states agree
    with `src/features.ts`, `IDS OK: no difference`.
  - `node scripts/plans-check.mjs --unowned`: OK (also inside the gate).
  - The four written files and the plan scanned for this machine's name, its account name,
    user-home paths and tailnet names: none (below).
  - Every number in the README traced to its source (the next table).

**Numbers refreshed in phase 2**, where each is written and where it comes from:

| Number (phase 1) | Phase 2 | Where it is written | Source |
|---|---|---|---|
| 65,404 bytes, 132 under the cap | **65,412 bytes, 124 under** | `README.md` opening | this task's gate and second build; `docs/SIZE.md` "The answer" |
| Two builds give the same bytes | same, plus the copy's hash | `README.md` "Checked" | M1 above |
| 16 picture switches turned on by the squeeze | unchanged | `README.md` "Cost per frame", "How it was built" | `docs/SIZE.md` "The answer" (no switch changed in round 8) |
| Which switches are off | unchanged (25: 15 picture, 6 menu, 4 radio) | `README.md` Controls, What is in it, What a viewer can find; ledger rows | `src/features.ts`; `ids.mjs` checks 53 row states |
| Ledger totals 100 / 41 / 18 and the rest | unchanged | `docs/FIDELITY.md` Totals; `README.md` "Feature by feature" | `node .tmp/T17/ids.mjs` |
| 7 review rounds, 94 findings | **8 rounds, 106 findings** (16+18+11+8+17+16+8+12) | `README.md` "The run" | `docs/RUN_LOG.md` Reviews table, Findings column, summed by this task |
| One stranger's pass, 14 findings | **two passes, 14 and 14** | `README.md` "The run" | `docs/RUN_LOG.md` Progress, 00:45 and 14:10 rows |
| First frame 1.4 / 6.6 / 7.0 s | **about 1.4 / 6.3 to 6.4 / 6.7 s** | `README.md` "Not checked" (start-up) | this task's smoke of the release copy (1,421, 6,317, 6,746 ms) and the run log's 14:10 row (1,428, 6,372, 6,727 ms) |
| Pair similarities 98.2, 99.1, 98.7, 98.8 | unchanged (pairs not re-rendered) | `README.md` pairs table | `docs/compare/README.md`, T16 column |
| +2 draws, 5,800 to 10,400 triangles | unchanged | `README.md` "Cost per frame" | `docs/SIZE.md` Frame cost |
| 2,580 bytes taken out by the tools | unchanged | `README.md` "How it was built" | `docs/SIZE.md` |
| "The release file has not run on the phone" | unchanged, and round 8's two shader fixes added to it | `README.md` first "Not checked" bullet | the run log (no phone run after 08:38) |

**Every number in the README, with its source** (acceptance: "every number in the README is found
in `docs/SIZE.md`, `docs/PERF.md` or a plan's Outcomes"; the run log and this task's own runs are
named where they are the source):

| README number | Source |
|---|---|
| 65,536-byte cap | `architecture.md` R1 |
| 65,412 bytes, 124 room; sha256 `b14ed43e...` | this task's gate and builds (M1); `docs/SIZE.md` "The answer" |
| The 124 not spent, and why | `docs/SIZE.md` "The answer" |
| `DecompressionStream` since about 2023 | `architecture.md` §1.3 (`[N: html]`) |
| Port 5210 on 127.0.0.1 | `AGENTS.md` Commands (`npm run serve`); `docs/PERF.md` (the phone test) |
| 60 frames a second on touch; Medium; High on desktop | `architecture.md` R5; this task's phone smoke |
| Drift back after 5 s | `plans/T12-camera.md` §3, CAM-07 |
| Six viewpoints; 6.4 km grid; six seeds in three engines | `plans/T12-camera.md` (CAM-05); `architecture.md` §1.1; `plans/T02-city-plan.md` Outcomes |
| Frame rate 30 / 60 / Display, 30 and 60 on a phone | `plans/T13-app-shell.md` fidelity table ("new" row) |
| Stations 88.8, 93.3, 97.1 | `docs/original/behaviour.md` AUD-10; `src/features.ts` (`FEAT_STATIONS5` off) |
| 159 features; 100 / 41 / 18; seven signature simplified; 115 picture, 77 / 25 / 13 | `docs/FIDELITY.md` (`ids.mjs`) |
| 26 pairs; similarities 98.2, 99.1, 98.7, 98.8 | `docs/compare/README.md` (T16 column) |
| Eleven unseen details | `docs/SIZE.md` "R4 kept" (the unranked switches) and `docs/compare/README.md` ranking |
| 140 lit beams | `plans/T09-beams.md` Progress (maintenance pass) and fidelity row |
| 1,500 m ceiling; 1.8 m stand-off; overlap at about 11 s | `docs/RUN_LOG.md` 14:10 row and "Decisions made for the operator" |
| 1,594 against 1,000; 1.5 to 1.6 times; six seeds | `docs/RUN_LOG.md` 10:50 row; `architecture.md` D-31 |
| 65,356 bytes; 37,500 / 2,106,429 (1.8%); 41 / 60 draws; 0.227 / 1.507 ms (15%); 159 / 336 ms (47%); 2.650 / 2.035 ms; 165 Hz | `docs/PERF.md` R6 table and Counts |
| 0.443 / 0.460 ms (96%) on 65,420 bytes | `docs/PERF.md` "Re-run in M5"; `plans/T14-performance.md` Outcomes |
| 1.4 to 4 / 42 to 178 audio nodes a second | `docs/PERF.md` R6 (d) and Audio |
| 16 features; +2 draws, 5,800 to 10,400 triangles | `docs/SIZE.md` "The answer" and Frame cost; `plans/T16-squeeze.md` Outcomes |
| 60.0 frames a second, 0.5% long, 2.5 s, a minute; 65,388 bytes; 81.5 and 87.8 F; ten minutes; the quote | `docs/PERF.md` "What the operator's phone showed" |
| 2560 x 1440, p95 6.2 ms, budget 18, dev page | `docs/PERF.md` R7; `architecture.md` R7 |
| 2,580 bytes | `docs/SIZE.md` "The answer"; `plans/T16-squeeze.md` Outcomes |
| Design approved 2026-12-06; 18 tasks | `docs/RUN_LOG.md` Design approval; `plans/README.md` |
| 8 rounds, 106 findings; two stranger's passes, 14 and 14 | `docs/RUN_LOG.md` Reviews table and Progress |
| 16 fixed views (verify) | `AGENTS.md` Commands; the gate's `VERIFY OK` |
| 28 programs | this task's `browser-test.mjs` run |
| 60.3 frames a second at 165 ticks; 30.0 saver | this task's phone smoke |
| 94 input checks | this task's `npm run input` |
| First frame 1.4 / 6.3 to 6.4 / 6.7 s; design's 1 s; phone 2.5 s | this task's smoke and the run log's 14:10 row; `architecture.md` §5.6; `docs/PERF.md` |
| 17,208 bytes | `architecture.md` (opening) |
| Commit `9e8f90c` | `docs/original/README.md` |

The R6 table, R7's 6.2 ms and the phone's readings are measurements of earlier files (65,356,
65,420, 65,388 and the lab build) and stay as they are, each labelled with its file in the README.

- [x] 2026-12-07 16:54 (orchestrator, on the operator's "Yes, v1.0.1") **Version 1.0.1.**
  `docs/release/synthwave-city-64k.html` is the gated build of the tree with T13's fix to New:
  65,492 bytes, 44 under the cap, sha256
  `aca870a239b0165f02275e2f93147989a7cb92cbff0da260282302b8ddf65708`
  (two builds alike; it is byte for byte the candidate the operator ran from Downloads on the
  phone). `README.md`: the size, what 1.0.1 is, opening a downloaded copy on a phone, the phone
  session after the release, and the first "not checked" item rewritten (the release file has
  run on the phone; nothing was measured there). `docs/FIDELITY.md`: APP-10 says how New works
  where the address takes no query. Tag `synthwave-city-64k-v1.0.1`.

- [x] 2026-12-07 18:17 (orchestrator, on the operator's words in the session) **The repository is made
  fit to show and goes public.** The operator: the README "reads like a build log and not a page
  showcasing the build. The readme should be similar to the Synthwave_City readme. The build
  details should be moved off the readme", and "serve it on my GitHub.io so people can try it
  before downloading it"; then the build cost "at the end of the readme", as the End of week
  challenge does, and a comparison of size with the original.
  - `README.md` rewritten on the model of the original's; the text it replaces is
    `docs/BUILD.md`, with the cost per agent added. Six pictures in `docs/screenshots/`
    (`scripts/shot.mjs --layers all` at the views `sun`, `street`, `plaza`, `roof`, `high` at
    Midnight and `low` at Miami, 1600 x 900, the development harness of the release sources;
    saved as JPEG at quality 86).
  - Size beside the original: its live site downloaded on 2026-12-07, 11 files, 980,538 bytes,
    285,024 as sent with gzip; this file 65,492, and 65,472 through `gzip -9`.
  - Build cost: the End of week challenge's `tools/build-cost.mjs` over this session's
    transcripts and the usage meter's snapshot, read at 17:47.
  - `LICENSE` (MIT, the operator's choice) and `.github/workflows/pages.yml` (the 17 kB build's
    workflow, with its pinned actions: the release file as `index.html`, nothing rebuilt).
  - Not verified: the README's statements about the original's scripts beyond what was read in
    the downloaded files (three.js is in its main script, the post-processing library in the
    `post` script); that the run was on a subscription is inferred from the weekly meter.
- [x] 2026-12-07 18:19 (orchestrator) **The live page serves the release file.**
  `https://highsierralabs.github.io/Synthwave_City_64k/` and `/synthwave-city-64k.html` each
  return 65,492 bytes with the release file's sha256 (`aca870a2...f65708`); the header says
  `text/html; charset=utf-8` and the browser still reads the page as UTF-16LE (the byte order
  mark wins); 65,393 bytes are sent with gzip (the README's figure, was 65,472 from a local
  `gzip -9`). In Chromium on the GPU (`.tmp/NEW/live.mjs`): the menu after 1.6 s, New goes to
  `?seed=<number>` and shows that city, ENTER starts it, no error, and the only requests are
  the page itself. Not tried on the live page: Firefox, WebKit, the phone.
- [x] 2026-12-08 00:10 (orchestrator, on the operator's "Go ahead and release it") **Version 1.1.0:
  the Easter egg.** `docs/release/synthwave-city-64k.html` is the gated build of the tree with
  T10's Easter egg (`plans/T10-holograms.md`, Progress; design D-34): 65,268 bytes, 268 under the
  cap, 224 fewer than 1.0.1, sha256
  `1debfdf6b662480d43761f8757a2bb589be80d07b52e2cc7f95ccc2259a55e54`
  (three builds alike: two on 2026-12-07 and the gate's own at the release; copied from `dist/`
  and compared with `cmp`).
  - Checked on that file by the orchestrator: `npm run gate` GATE OK (at the release, on the
    final tree); `npm run smoke` SMOKE OK (first frame Chromium 1.5 s, Firefox 6.5 s, WebKit
    6.7 s); `npm run smoke -- --phone` SMOKE OK; `npm run input` INPUT OK (98 checks).
  - `README.md`: the size in two places, the room (268 bytes), the wrapper (832 bytes: the
    container's share of this file), "Two differences are on purpose" (the second is the egg,
    without saying what it shows or where), and the Build cost section says 1.1.0 came after its
    figures. `docs/BUILD.md`: what the two stand-in adverts are. `docs/FIDELITY.md`: the
    paragraph on the egg and `HOLO-16`'s row.
  - Tag `synthwave-city-64k-v1.1.0`.
  - **Not done.** The six pictures in `docs/screenshots/` are of 1.0.1's sources: every wide
    billboard's advert changed in 1.1.0 (fifteen in the round robin, and nine moved up a cell),
    so a wide billboard in a picture can show another advert than the file does at that view.
    They were not taken again. The phone has not run this file.
- [x] 2026-12-08 00:12 (orchestrator) **The live page serves 1.1.0.** After the push of `f261567`
  and the tag, the Pages run finished green (build 7 s, deploy 10 s).
  `https://highsierralabs.github.io/Synthwave_City_64k/` and `/synthwave-city-64k.html` each
  return 65,268 bytes with the release file's sha256 (`1debfdf6...9a55e54`); 65,171 bytes are
  sent with gzip, and they unpack to the same hash (the README's figure; a local `gzip -9` gave
  65,193). In Chromium on the GPU (`.tmp/NEW/live.mjs`): the menu after 1.6 s, New goes to
  `?seed=<number>` and shows that city, ENTER starts it, no error, and the only requests are
  the page itself. Not tried on the live page: Firefox, WebKit, the phone; the egg was not
  looked for there (the bytes are the checked file's).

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
- **Phase 2: where the four stand now.** 1 is corrected in `docs/SIZE.md` and in
  `docs/compare/README.md`'s method line (25 off, 15 picture). 4 is annotated in `docs/SIZE.md`.
  2 is corrected in `plans/T09-beams.md`'s fidelity row and in `docs/compare/README.md`
  "Differences that remain", but two lines of `docs/compare/README.md` still carry the old text:
  the `sun` pair's row ("until T09's CCR 1") and BEAM-03's row in its findings table ("once CCR 1
  lands"). 3 is unchanged in T15's table (the ledger is right; T15's is a copy).
- **The shader GPU proof runs in Chromium only.** `tools/glslmin/browser-test.mjs` launches
  Chromium on the GPU and nothing else (its header and output), but `AGENTS.md` ("The squeeze")
  and the phase 1 README said the macros were "proven in Chromium on D3D11, Firefox and WebKit".
  What Firefox and WebKit show is that the release file's shaders compile and link there with no
  shader log (`npm run smoke`); no pixel comparison runs in them. The README now says exactly that.
- `npm run input` drives a DEV bundle of the sources (`scripts/input.mjs`), not the packed file; the
  README says so. (Corrected by the orchestrator, 2026-12-07: that is true of the camera scenarios
  only, `target = 'harness'`. The page scenarios in `tests/app/` open the packed file,
  `PACKED` in `tests/app/lib.mjs`. The README line now says which is which.)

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
- 2026-12-07 **The orchestrator's decision on it** (recorded in the run log's "Decisions made for
  the operator"): section 5's "every `signature` feature must be kept" is read as the design's R3
  words it, *present*. All 29 are present; the seven simplified ones stay listed as simplified.
  The task does not stop on it.
- 2026-12-07 (phase 2) **The README states checks at their real reach.** Where a check ran on a
  development page or bundle rather than the packed file (the saver's 30, `npm run input`, R7), or
  in Chromium only (the shader proof), the README says so beside the claim.
- 2026-12-07 **How to open it on a phone.** The README says what the record shows (the operator
  opened it from `npm run serve` on the build computer) and that opening it from a phone's file
  manager was not tried, rather than repeating the design's promise. No tailnet detail is written.
- 2026-12-07 **The R6 table in the README** is `docs/PERF.md`'s, labelled with the file it measured
  (65,356 bytes, before the squeeze), with the squeeze's added draws and triangles beside it, not
  re-derived.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Done, 2026-12-07.

**Against Purpose.** The build can be handed over. `docs/release/synthwave-city-64k.html` is the
gated build byte for byte: 65,412 bytes, 124 under the cap, sha256
`b14ed43e97fd3983c0ef27a64bcb2e1375e4accd488de79db9c457c9c6f5d59e`, the same from the gate's build,
a second build and the copy, and the same as the orchestrator's gate run. It opens from `file://`
in Chromium on the GPU, Firefox and WebKit with no error and no request. `README.md` says what it
is, how to open it, the controls the page actually offers, what is in it, how it compares with the
original, how it was built and what was and was not checked. `docs/FIDELITY.md` has all 159 ids of
the inventory: 100 kept, 41 simplified, 18 cut; no `signature` or `supporting` feature cut; seven
`signature` features simplified and present (the orchestrator's reading of section 5, Decision
log). `THIRD-PARTY-NOTICES.md` says nothing third-party ships and lists the development tools.

**Bytes.** Budget 0; this task changed no source file. The file is what review round 8 left.

**Frame cost.** Not changed by this task. The README quotes `docs/PERF.md` (measured on 65,356 and
65,420 bytes, before the squeeze) and `docs/SIZE.md`'s added draws and triangles, labelled as such.

**Fidelity.** The ledger is the fidelity table of the whole build (`docs/FIDELITY.md`).

**Not verified.**

- The release file on the operator's phone, or on any phone: not run (the README's first limit).
- Pixel equality of the macro-written shaders in Firefox and WebKit: the GPU proof is Chromium only;
  those two engines showed compile, link and a picture with no shader log.
- The camera's controls on the packed file by scenario: `npm run input` drives them on a DEV
  harness (the page's scenarios do drive the packed file; orchestrator's correction). The
  orchestrator held each movement key in the packed file (`.tmp/R8b/keys.mjs`): each moved the
  picture.
- Timings: the smoke first-frame times are from runs on a machine not known to be idle.
- That the README is readable in five minutes and trustworthy: the operator's human check.
- Opening the file from a phone's file manager, Safari, an iPhone, the sound by ear: as the README
  lists.

**Retrospective.** Splitting the task in two kept the documents off the critical path while the
last review ran, and the id script made the refresh cheap: it recounts the ledger and checks every
switch a row names against `src/features.ts`, so a switch change after phase 1 would have failed it.
The phase 2 runs caught two claims that went further than their checks (the shader proof's engines,
the input runner's target); both came from wording carried over from the record, not from a run.
