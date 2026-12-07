---
id: T17-release
title: Release
status: ready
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
  counts the ids in both and prints the difference: none).
- Every number in the README is found in `docs/SIZE.md`, `docs/PERF.md` or a plan's Outcomes.
- `node scripts/plans-check.mjs --unowned` passes; `npm run gate` exits 0.
- No user-home path, machine name or address appears in any tracked file (the `pre-push` scan
  passes when the orchestrator pushes).

Human checks: the operator reads the README.

## 7. Idempotence and recovery

Every step is a file written from other files and can be redone.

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
