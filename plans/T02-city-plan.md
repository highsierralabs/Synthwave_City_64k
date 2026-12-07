---
id: T02-city-plan
title: "The original's city, seed for seed"
status: ready
depends_on: [T00]
owns: [src/plan/**, tests/plan/**, plans/T02-city-plan.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, docs/original/behaviour.md]
budget: 4200
updated: 2026-12-07
---

# T02: the original's city, seed for seed

## 1. Purpose

The same seed grows the same city as the original: every cell's district and height class, every
building box, the megatowers and plazas, the lanes and the sites where billboards, searchlights,
pillars and lasers stand. Every layer and the camera read this plan; requirement R2 is proven
here.

## 2. Context and orientation

- Design: `architecture.md` §3.3 (the plan imports only `src/contracts.ts`; no DOM, GL,
  `Math.random` or `Date`), §3.6 (world model, counts for seed 1984), §4.1 (record layouts live in
  `src/contracts.ts`), §6.1 row R2. Way of working: `AGENTS.md`, "Writing for the packer" and
  "TypeScript 6".
- The algorithm, every constant and the order of every draw: `docs/original/behaviour.md` §1.1 to
  §1.9. The inventory has no feature ids for the plan, so this plan cites its sections (§1.3 and
  so on).
- The authority is the original's source at commit `9e8f90c` (`C:\highsierralabs\Synthwave_City`,
  read-only, its `HEAD` today). Read these ten files whole before writing a line (34 kB):
  `src/core/random.ts`, `src/core/math.ts`, `src/contracts/city.ts`, `src/contracts/constants.ts`,
  `src/city/index.ts`, `districts.ts`, `massing.ts`, `lanes.ts`, `sites.ts`, `queries.ts`. Its
  `tests/unit/city/plan.test.ts` gives sanity bounds; its `plans/T01-city-plan.md` counts and times.
- A flat, packer-friendly plan module exists in the earlier build
  (`C:\highsierralabs\Synthwave_City_html\src\plan.ts`): module-level typed arrays filled by
  `buildPlan(seed)`. Copy its shape, not its algorithm (its city is a different one).
- Terms. *Stream*: one mulberry32 generator. The plan uses three, `fork(1)` districts, `fork(2)`
  massing, `fork(3)` sites, each used whole before the next starts, so one module-level state
  re-seeded per stage reproduces them. *Building table*: the original's `BuildingInfo` objects,
  here a `Float64Array` with a fixed stride, which feeds sites and landmarks. *Golden*: digests
  computed once from the original and committed in `tests/plan/golden.json`.

### Traps (each one breaks R2 silently)

1. **Draw order inside arguments.** JavaScript evaluates arguments left to right, and the original
   draws inside them: `push(..., rng.pick(LOW_STYLES), ...)` draws the style before `push` draws
   the box seed; `add(kind, ..., rng.range(9, 14), ...)` draws before `add` draws the site seed;
   a site's colour coin (`rng.chance(0.6) ? A : B`) is drawn only when `panelClear` passed;
   `chance(p) ? cellPalette : int(0, 4)` draws the int only when the coin fails. Port each call
   site in the same order, and write the port's helper so it draws its seed last.
2. **Float32 where the original stores float32.** `field` is a `Float32Array`: classification,
   the peak cell, the megatower filter, `fn` in massing and `boost` in sites all read the rounded
   value. Boxes are rounded once into a `Float32Array`; the box index, `volumeBlocked`, `heightAt`
   and `collide` read the rounded values.
3. **Float64 where the original keeps float64.** `cellTop`, `y`, `w`, `d` and every building field
   (`x`, `z`, `top`, `spireTop`, `baseX`, mega segments) stay float64. Never read them back from
   the float32 box array: the cell height byte (`Math.round(cellTop / 4)`) and every site position
   would drift.
4. **Expression shape.** IEEE addition and multiplication are commutative but not associative.
   Keep each expression's grouping: `0.3 * N * (0.35 + f)` is `(0.3 * N) * (0.35 + f)`;
   `split` computes `(usable * w) / total`; the noise blend is
   `a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz`.
5. **Library maths.** Use `Math.exp`, `Math.pow`, `Math.hypot`, `Math.sin`, `Math.cos`,
   `Math.round` exactly where the original does: `Math.hypot(a, b)` is not
   `Math.sqrt(a * a + b * b)` to the last bit, and `Math.round` is not `floor(x + 0.5)` for every
   input. The spec lets engines differ in the last bit of `exp`, `pow`, `sin`, `cos` and `hypot`;
   the golden is made in Node (V8), so M7 runs the digests in Firefox and WebKit as well, and in
   the minified build (terser must not turn `Math.pow` into `**` or reassociate anything).
6. **Integers.** `hash32` and mulberry32 need `Math.imul`, `|0` and `>>>0` exactly as written;
   every hashed value goes through `|0` (seed 4294967295 becomes -1, `seed ^ 0x51` is negative).
7. **Sorting.** The megatower order sorts 1,600 cells by `hashUnit(seed, i, 21)` with a stable
   `Array.prototype.sort`; the hash can tie. Sort with the key and then the index
   (`k[a] - k[b] || a - b`), which equals the stable result. Megatower landmarks sort by
   `spireTop` descending, ties in creation order, the same way.
8. **`wrap`** keeps its fold (`s >= period ? 0 : s`) and `wrapDelta` its `floor(d / p + 0.5)`.

## 3. Scope

Owned: `src/plan/**`, `tests/plan/**`.

This is a port of the original's `src/city` and `src/core/random.ts`, random draw for random draw,
into the flat style `AGENTS.md` asks for (typed arrays and functions, no classes or records).
`docs/original/behaviour.md` §1 gives the algorithm with every constant and the order of every
draw; the original's source (`C:\highsierralabs\Synthwave_City\src\city`, read-only) is the
authority where the two differ.

Features answered for: the whole of `behaviour.md` §1 (districts, massing, lanes, sites,
landmarks, the cell bytes, `heightAt`, `collide`).

R2's proof is made here: a script in `tests/plan/` bundles the original's `src/city` from a scratch
copy at commit `9e8f90c` (pure TypeScript, no dependency) and writes digests of its cells, boxes,
lanes, sites and landmarks for several seeds (1984, 1, 7, 4294967295 and two more) to a golden
file; the unit test requires this build's plan to hash the same.

Non-goals: drawing anything; choosing vehicle speeds or phases (the traffic layers do that, as in
the original).

Optional, first to go: nothing in the data (R2 fixes it). If the budget is short the savings are
in code shape only; report rather than drop a site kind or a massing rule.

## 4. Interfaces

**Consumed from `src/contracts.ts` (T00 writes it; this is what T02 needs, for T00 to check):**

- World constants with the original's values: `TILE` 6400, `CELL` 160, `CELLS` 40, avenue every 4
  lines, corridor half-width 12 (street) and 20 (avenue), lane offsets 2, 6 (street) and 4, 8, 12
  (avenue), sky-lane offset 9, sky-lane altitudes 90, 170, 260, 360 (along x) and 130, 215, 310,
  410 (along z). The plan does not use the carriageway, median or sidewalk widths.
- Cell bytes: stride 4, offsets district 0, palette 1, height 2, seed 3; height unit 4 m.
- District ids lowrise 0 .. mega 4; box styles podium 0 .. kiosk 8; box flags roof 1, street 2,
  round 4, landmark 8 (`behaviour.md` §1.1).
- **Box record**: 12 floats in the original's order (cx, y0, cz, sx, sy, sz, style, colorA,
  colorB, seed, flags, building), so the box bytes hash directly against the original's.
- **Site record**: one array of every site in creation order, kind as a field, stride 12 (three
  texels): kind, x, y, z, w, h, d, yaw, color, seed, then two zeros. Kind ids in the original's
  order: holoPanel 0, holoObject 1, searchlight 2, pillar 3, laser 4, roofLight 5, ticker 6.
  Layers filter by kind at `init`; one array keeps the creation order the digest needs.
- **Lane record**: stride 8: kind (street 0, avenue 1, sky 2), axis, fixed, y, dir, line, slot, 0.
- **Landmark record**: stride 8: kind (megatower 0, plaza 1, downtown 2), x, z, height, cellX,
  cellZ, 0, 0; megatowers tallest first, then plazas, then the one downtown.
- No feature switch.

**Provided by `src/plan/index.ts`** (replacing T00's stub; module-level bindings that
`buildPlan` fills, read live by importers):

- `buildPlan(seed: number): void`. The seed is an integer 1 to 4294967295 passed as a number.
- `cells` (`Uint8Array`, 6,400), `boxes` (`Float32Array`), `boxCount`, `buildingCount`,
  `boxCell` (`Uint16Array`, the cell of each box: the box index's by-product, ready for the
  engine's `addSet(..., cellOf, ...)`), `sites` and `siteCount`, `lanes` and `laneCount` (520),
  `landmarks`, `landmarkCount`, `megaCount`, `plazaCount`.
- `heightAt(x: number, z: number): number` (§1.8; wrap-aware).
- `collide(v: Float64Array, r: number): boolean`: `v[0..2]` is x, y, z, mutated as the original
  mutates `pos`, keeping its unwrapped frame. The camera keeps its position in float64 and passes
  that array; never `P`.
- The random helpers, for layers that hash as the original does (for example the beams'
  `createRng(hashInts(seed, cx, cz, 77))`, `behaviour.md` and `moving.md` §BEAM-04): `hash32`,
  `hashInts(...v)`, `hashUnit(...v)`, `rngSeed(seed)` (= `createRng(seed)`), `rngFork(seed,
  label)` (= `createRng(seed).fork(label)`), `rnd()`, `rndRange(a, b)`, `rndInt(a, b)`,
  `rndChance(p)`, and `rngGet()` / `rngSet(state)` so a runtime user such as the tour can keep its
  own stream on the one shared state.
- Exported for the tests only (they exist anyway, so exporting costs nothing): `field`,
  `peakCell`, the megatower and plaza cell lists with their counts, and the building table.

Files: `src/plan/random.ts`, `districts.ts`, `massing.ts`, `lanes.ts`, `sites.ts`,
`queries.ts`, `index.ts`, one per original file so each can be read beside its original.

## 5. Plan of work

The order follows the original's data flow, and each milestone ends with its own stage digest
matching the golden for all six seeds, so a mismatch is always in the code just written.

**M1. The golden, and the random streams.** The riskiest part is the tooling, so it goes first.

- `tests/plan/digest.ts`: pure functions that turn plan data into canonical byte arrays (the
  table below), and `sha256(bytes)` (via `node:crypto`). Used by both sides.
- `tests/plan/make-golden.mjs` (Node, kept in the repository so the golden can be remade):
  1. For each of the ten files in §2, `git -C C:/highsierralabs/Synthwave_City show
     9e8f90c:<path>` into `.tmp/T02/original/<path>`. `git show` only reads; never run a git
     command that writes in that folder (no `worktree`, no `checkout`).
  2. Write `.tmp/T02/entry.ts`, which imports the original's `createCityPlan`, `createRng`,
     `hashUnit`, `buildDistricts`, `buildMassing`, `buildBoxIndex`, `buildLanes`, `buildSites`,
     `heightAt`, `collide`, and `tests/plan/digest.ts`, and computes every stage digest for a seed.
     Bundle it with esbuild (`platform: 'node'`, `format: 'esm'`) to `.tmp/T02/original.mjs`.
  3. Import it, run seeds **1984, 1, 7, 873145, 2147483648, 4294967295**, and write
     `tests/plan/golden.json`: commit id, the ten files' blob ids (`git rev-parse
     9e8f90c:<path>`), and per seed the counts in clear and one sha256 per stage.
- `src/plan/random.ts`, then `tests/plan/plan.test.ts` with one `it` per stage per seed.
- Proof: `node tests/plan/make-golden.mjs` prints six seed lines, seed 1984 showing 17,001 boxes,
  520 lanes, 2,094 sites; `npx vitest run tests/plan -t "rng"` passes for all six seeds.

**M2. Districts** (§1.3): peaks, the float32 field with `peakCell`, classification, megatower
cells (trap 7), plazas, cell bytes without the height. Proof: stage `districts` passes; the mega
count is 10 to 14 and plazas 31 to 92 for every seed.

**M3. Massing** (§1.4): blocks, `split`, `colours`, plaza kiosks, the megatower, lowrise,
midtown and downtown with podium, round, crown, setbacks and spire, the building table in float64,
the cell height byte (trap 3). Grow boxes in a plain array and make the `Float32Array` once at the
end, as the original does (init code; simplest and exact). Proof: stages `boxes`, `cells` and
`buildings` pass.

**M4. Lanes** (§1.5). Proof: stage `lanes` passes; 520 lanes.

**M5. Box index and sites** (§1.6, §1.8 box index and `volumeBlocked`): the four site passes in
order (buildings, plazas, road panels, mega side panels), `panelClear`. Proof: stage `sites`
passes; per-kind counts equal the golden's.

**M6. Landmarks and queries** (§1.7, §1.8): landmarks, `heightAt`, `collide` (round towers
included; the cylinder branch is part of R2's world). Proof: stages `landmarks`, `heightAt`,
`collide` pass.

**M7. Engines, minifier, bytes, time.** `tests/plan/engines.mjs` bundles `src/plan` with an entry
that returns the canonical arrays as base64, once plain and once through the build's own esbuild
and terser options, opens it from `file://` in Chromium, Firefox and WebKit
(`scripts/lib/browser.mjs` finds them; never install), and hashes the arrays in Node against the
golden. Then the rest of §6.

**What is hashed** (canonical layouts in `tests/plan/digest.ts`; the golden adapter builds them from
the original's objects, the test from this build's records):

| Stage | Bytes hashed |
|---|---|
| `rng` | float64: the first 64 `next()` of `createRng(seed)` and of its `fork(1)`, `fork(2)`, `fork(3)`; `hashUnit(seed, i, 21)` for i < 1600 |
| `districts` | the float32 `field`; the cell bytes after districts only (height byte 0); int32 `peakCell`, mega cells, plaza cells in order |
| `buildings` | float64 per building in id order: cell, district, x, z, baseX, baseZ, top, spireTop, hasCrown, colorA, colorB, then the mega segments (y0, h, sx, sz) |
| `boxes` | the `Float32Array` of `boxCount * 12` floats as stored |
| `cells` | the final 6,400 cell bytes |
| `lanes` | float64 per lane: kind, axis, fixed, y, dir, line, slot |
| `sites` | float32 per site, creation order: kind, x, y, z, w, h, d, yaw, color, seed (the original's float64 values through `Math.fround`, which is what the records hold) |
| `landmarks` | float32: kind, x, z, height, cellX, cellZ, in order |
| `heightAt` | float64 results at 4,096 points k: x = `hashUnit(seed, k, 1) * 6400`, z = `hashUnit(seed, k, 2) * 6400`, a quarter of them shifted by -6400 or +6400 to test the wrap |
| `collide` | float64 [moved, x, y, z] after one call for 2,048 spheres: x, z as above, y from 0 to 600, r cycling 1, 1.8, 2, 11, 15 |

Counts in clear per seed: boxCount, buildingCount, laneCount, siteCount, sites per kind, megaCount,
plazaCount, peakCell.

## 6. Validation and acceptance

- `node tests/plan/make-golden.mjs` writes the golden and prints, for seed 1984,
  `1984 boxes 17001 lanes 520 sites 2094` (the numbers in §3.6 of the design and in the original's
  plan). Running it twice gives the same file (compare the sha256 of `golden.json`).
- `npx vitest run tests/plan` passes: every stage for every seed. **Shown failing once:** change one
  constant in `src/plan/massing.ts` (the lowrise base height 12 to 12.5, which moves every lowrise
  box), run, and see `rng`, `districts` and `lanes` pass while `boxes` and `buildings` fail for every
  seed; revert; paste the failing output's summary under Progress. (A change to a probability is a
  poor sabotage: it alters the city only when a draw lands in the gap.)
- `node tests/plan/engines.mjs` prints one line per engine and form, all equal to the golden:
  `chromium plain OK`, `chromium min OK`, and the same for `firefox` and `webkit`.
- `npm run check:task -- T02` exits 0; `npm run check` shows `src/plan` imports only
  `src/contracts.ts`. `grep -rn "Math.random\|Date" src/plan` prints nothing.
- **Bytes:** `npm run size -- plan` at or under 4,200, recorded under Outcomes. If over: shape the
  code (shared helpers for the four similar site passes, one loop for the four neighbours), never
  the data; report if still over.
- **CPU:** the build time of `buildPlan(1984)`, median of 5, printed by the test (not asserted;
  timings belong to an idle machine): in Node, and in Chromium with the CPU slowed 4x (CDP
  `Emulation.setCPUThrottlingRate`) from `engines.mjs`. Starting targets: 60 ms and 400 ms, against
  the design's start-up budget (§5.6). `collide` and `heightAt` per call, averaged over the 2,048
  query points.
- Human checks: none. The picture is the layers' to judge.

**Fidelity table** (end state filled by the executor: kept / simplified / cut, with the reason):

| Feature (`behaviour.md`) | End state |
|---|---|
| §1.2 random streams, `hash32`, `hashInts`, `hashUnit`, mulberry32, `fork` | |
| §1.3 peaks, field, classification | |
| §1.3 megatower cells, plazas | |
| §1.3 cell bytes (district, palette, seed) | |
| §1.4 blocks, `split`, `colours` | |
| §1.4 plaza kiosks | |
| §1.4 megatower segments, crown, spire | |
| §1.4 lowrise lots | |
| §1.4 midtown and downtown: podium, round, crown, setbacks, spire | |
| §1.4 cell height byte | |
| §1.5 lanes | |
| §1.6 roof lights, mega pillars and tickers, searchlights, lasers, roof panels | |
| §1.6 plaza hologram objects, pillars, searchlight rings | |
| §1.6 road panels, mega side panels, `panelClear` | |
| §1.7 landmarks | |
| §1.8 box index, `heightAt`, `collide` (with round towers), `volumeBlocked` | |

## 7. Idempotence and recovery

`make-golden.mjs` rebuilds `.tmp/T02/` from scratch each run and rewrites the golden only when its
content changed; delete `.tmp/T02/` at will. The golden is regenerated only if the original's
commit or this plan's canonical layouts change, and then with a Decision log entry. `engines.mjs`
uses a throwaway browser profile in `.tmp/T02/profile` and closes every browser it opened, also on
failure. Nothing outside this folder is written.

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
