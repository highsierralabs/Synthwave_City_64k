---
id: T15-fidelity-pass
title: Side by side with the original
status: draft
depends_on: [T13]
owns: [docs/compare/**, plans/T15-fidelity-pass.md]
reads: [architecture.md, AGENTS.md, src/**, tools/ref/**, docs/original/**, docs/reference/**]
budget: 0
updated: 2026-12-06
---

# T15: side by side with the original

## 1. Purpose

Every reference view is rendered from the finished build and looked at beside the original, in
all three moods; what differs is retuned or written down. After this pass the claim "it looks like
the original" rests on pictures someone opened, not on each layer's own check.

## 2. Context and orientation

- R3 and D-11 of `architecture.md`: fidelity is judged by pairs of pictures and a ledger of
  features; the similarity number is a guide, never a verdict. §3.7 is the shared light scale
  every layer writes on.
- `tools/ref/views.json` (T01) is the list of views; `docs/reference/` holds the original's
  pictures of them; `npm run compare` renders this build at the same seed, camera, time, mood and
  tier and writes each pair side by side with its number. During this task the pairs are written
  to `docs/compare/` and committed, so the claim can be checked by anyone later.
- Each layer plan (T03 to T10) ends with a fidelity table of its feature ids (`docs/original/`)
  as kept, simplified or cut. Those tables are the starting point; this task checks them against
  the pictures.
- The original's own last pass (`plans/T13-art-pass.md` in the original) records which balances
  were hard to get right there: bloom washing out the frame, holograms losing against lit
  facades, fog hiding the tile repeat. Read its findings before starting.

## 3. Scope

Owned: `docs/compare/**`. This task is a **serial window**: while it runs nothing else does, and
it may retune numbers in any path (levels, colours, densities, distances, timings), logging each
change in this plan. A structural change goes back to the plan that owns the code.

It balances the layers against each other on the shared light scale (design §3.7), checks motion
with frame sequences (shimmer, popping at the far fade, the tile repeat from altitude), and
collects each plan's fidelity table into the findings that T17 turns into `docs/FIDELITY.md`.

Optional, first to go: nothing ships from this task.

## 4. Interfaces

Consumes `npm run compare`, `scripts/shot.mjs`, the reference pictures and every layer's source.
Provides `docs/compare/` (the pairs, a contact sheet per mood, and `README.md` with what was
seen in each pair) and, in this plan, the list of every number it changed.

## 5. Plan of work

**M1. The first full comparison.** `npm run compare` for every view at High on the desktop
viewport, and for the six most telling views at Medium on the phone viewport. Open every pair.
For each write two or three lines in `docs/compare/README.md`: what matches, what differs, and
which feature id the difference belongs to. Rank the differences by how soon a viewer would see
them.

**M2. Balance.** Work down the ranking, one change at a time, re-rendering the affected pairs
after each: overall exposure and bloom against the original's; each layer's levels on the L0 to
L3 scale; fog density and colour by distance; window lit fraction and colour mix; traffic and
air-traffic density; beam and hologram brightness against lit facades; the three moods. Every
change is logged with the pair it improved and re-checked against a view it might have harmed.

**M3. Motion.** Frame sequences (time stepping at a fixed camera, and the camera moving at tour
speed) for: window and road-line shimmer at distance at the phone's resolution; the far fade
(nothing pops); the tile repeat from high altitude; traffic and craft moving as the original's
do; sign and hologram animation rates; the beat on the median tube, plazas, equaliser facades and
crowns. Software-rasteriser renders of two sequences as a second witness for flicker.

**M4. The findings.** Every feature id of `docs/original/` gets its end state confirmed from the
pictures (kept, simplified, cut), with a pointer to the pair that shows it. Differences that
remain and cannot be closed by numbers are listed, each with what closing it would take; those
that belong to a layer's structure go to the orchestrator for the owning plan.

## 6. Validation and acceptance

- `docs/compare/` holds a pair for every view in `tools/ref/views.json`, rendered from the
  committed tree at the end of the task, and its README describes each.
- No `signature` feature is missing from the pictures (R3); any that is, is reported to the
  orchestrator as a blocker, not listed as a finding.
- The similarity number of each pair is recorded before and after the pass.
- `npm run gate` is green after the last change; `npm run size` shows the file still under the
  cap; the frame-cost counters of the views used by T14 have not risen (or the rise is reported).
- The Decision log lists every number changed, with the reason.

Human checks (the operator's): whether the side-by-side pairs look close enough; the moods; the
motion as it feels on a real display.

## 7. Idempotence and recovery

`npm run compare` is repeatable and overwrites its output. Each retune is one logged change that
can be reverted alone.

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
