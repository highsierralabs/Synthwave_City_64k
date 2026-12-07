---
id: T02-city-plan
title: "The original's city, seed for seed"
status: done
depends_on: [T00]
owns: [src/plan/**, tests/plan/**, plans/T02-city-plan.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/rand.ts, docs/original/behaviour.md]
budget: 4500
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
  here a plain `number[]` (float64) with a fixed stride `BI_N`, which feeds sites and landmarks.
  *Golden*: digests computed once from the original and committed in `tests/plan/golden.json`.
- **As built by T00 (amended 2026-12-07, checked against the files):** the random helpers are
  T00's, in `src/rand.ts`, frozen, with a golden test in `tests/contracts/`; `src/plan/random.ts`
  is not written. One stream lives in `RNG` (`Uint32Array` [state, base]); `rngFork(label)` forks
  the *current* stream, so the original's `createRng(seed).fork(l)` is `rngSeed(seed);
  rngFork(l)`; `rngGet(out)` / `rngSet(src)` take a `Uint32Array(2)`; `pick(items)` is
  `items[rndInt(0, items.length - 1)]` (bit-identical: `0 + floor(next() * len)`). `boot()` in
  `src/engine.ts` calls `buildPlan(S[S_SEED])` with a float64 seed (default 1984). The record
  layouts and world constants in `src/contracts.ts` are the ones section 4 asked for, value for
  value. `scripts/size.mjs` measures the plan by replacing `src/plan/index.ts` with a stub made by a
  regular expression from its `export function|let|const` lines.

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

**As built (amended 2026-12-07).** Everything is in one file, `src/plan/index.ts` (Decision log).
The random helpers are not the plan's: layers import them from `src/rand.ts`, which §3.3 allows
every module. Exported, all module-level bindings reassigned by `buildPlan`, so read them after
`boot()` and never cache one across a rebuild:

| Export | Type | What |
|---|---|---|
| `cells` | `Uint8Array(6400)` | CB_N bytes per cell, index `cz * 40 + cx`: district, palette 0..6, height `min(255, round(cellTop / 4))` with spires counted, seed byte |
| `boxes`, `boxCount` | `Float32Array(boxCount * 12)` | B_* layout. A building's boxes are consecutive, base first; `B_BUILDING` is its id (0 .. buildingCount - 1) |
| `boxCell` | `Uint16Array(boxCount)` | cell of each box centre, for `addSet(boxes, 3, boxCell, ...)` |
| `buildingCount` | number | |
| `sites`, `siteCount` | `Float32Array(siteCount * 12)` | SI_* in creation order; slots 10 and 11 are 0. x and z wrapped into [0, 6400) |
| `lanes`, `laneCount` | `Float32Array(520 * 8)` | LA_*: `fixed` wrapped into [0, 6400), `dir` +1 or -1, ground lanes y 0, sky lanes y = altitude |
| `landmarks`, `landmarkCount`, `megaCount`, `plazaCount` | `Float32Array(landmarkCount * 8)` | LM_*: `[0, megaCount)` megatowers by spire tip descending (x, z building centre, height = spire tip), then `plazaCount` plazas (block centre, height 0), then one downtown (cell centre of the peak cell, height = its height byte x 4) |
| `buildPlan(seed)` | | builds all of the above; leaves the shared `RNG` on the sites' stream |
| `heightAt(x, z)` | | top of the tallest box covering the point (round boxes as discs), 0 on roads; wrap-aware |
| `collide(v, r)` | | `v` a `Float64Array(3)` x, y, z in the caller's unwrapped frame, mutated; `r` capped at 11 m; true when moved |
| for the tests | | `field`, `peakCell`, `megaCells`, `plazaCells`, `buildings` (BI_N float64 each: cell, district, x, z, baseX, baseZ, top, spireTop, crown, colorA, colorB, segment index, segment count), `segments` (y0, h, sx, sz per megatower segment), `BI_*` |

The original's text of this section follows, as written before T00 existed.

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
  520 lanes, ~~2,094~~ **2,287** sites (amended: 2,094 was the original's count at its first plan
  commit, Surprises); `npx vitest run tests/plan -t "rng"` passes for all six seeds.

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
| `buildings` | float64 per building in id order: cell, district, x, z, baseX, baseZ, top, spireTop, hasCrown, colorA, colorB, the segment count, then the mega segments (y0, h, sx, sz) |
| `boxes` | the `Float32Array` of `boxCount * 12` floats as stored |
| `cells` | the final 6,400 cell bytes |
| `lanes` | float64 per lane: kind, axis, fixed, y, dir, line, slot |
| `sites` | float32 per site, creation order: kind, x, y, z, w, h, d, yaw, color, seed (the original's float64 values through `Math.fround`, which is what the records hold) |
| `landmarks` | float32: kind, x, z, height, cellX, cellZ, in order |
| `heightAt` | float64 results at 4,096 points k: x = `hashUnit(seed, k, 1) * 6400`, z = `hashUnit(seed, k, 2) * 6400`; k % 4 = 1 shifted -6400 in x, k % 4 = 3 shifted +6400 in z, to test the wrap |
| `heightAtRound` (added) | float64 results at two points per round box, at 0.9 to 1.1 of its inscribed radius |
| `collide` | float64 [moved, x, y, z] after one call for 2,048 spheres: x, z as above, y = 600 u^3 (u = `hashUnit(seed, k, 3)`), r cycling 1, 1.8, 2, 11, 15; then three spheres per round box (beside the wall, over the cap, at the rim under the top) |

Counts in clear per seed: boxCount, buildingCount, laneCount, siteCount, sites per kind, megaCount,
plazaCount, peakCell.

## 6. Validation and acceptance

- `node tests/plan/make-golden.mjs` writes the golden and prints, for seed 1984,
  `1984 boxes 17001 lanes 520 sites 2287` (amended from 2094, Surprises). Running it twice gives
  the same file (compare the sha256 of `golden.json`).
- `npx vitest run tests/plan` passes: every stage for every seed. **Shown failing once:** change one
  constant in `src/plan/massing.ts` (the lowrise base height 12 to 12.5, which moves every lowrise
  box), run, and see `rng`, `districts` and `lanes` pass while `boxes` and `buildings` fail for every
  seed; revert; paste the failing output's summary under Progress. (A change to a probability is a
  poor sabotage: it alters the city only when a draw lands in the gap.)
- `node tests/plan/engines.mjs` prints one line per engine and form, ~~all equal to the golden~~
  (amended, Decision log): `chromium plain OK`, `chromium min A OK` (and B, C: every terser set the
  build tries), and the same for `firefox` and `webkit`, where OK means **every stage equal to the
  original's src/city run in the same engine**; each line also lists its differences from the
  Node golden, which may only be float64 intermediates (`buildings`, `collide`) and must be the
  same as the original's in that engine.
- `npm run check:task -- T02` exits 0; `src/plan` imports only `src/contracts.ts` and `src/rand.ts`
  (§3.3; amended). The unit test `src/plan reads no clock and no Math.random` finds no
  `Math.random`, `Date` or `performance` in `src/plan`.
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
| §1.2 random streams, `hash32`, `hashInts`, `hashUnit`, mulberry32, `fork` | kept (T00's `src/rand.ts`; stage `rng` equal for six seeds) |
| §1.3 peaks, field, classification | kept, bit for bit (stage `districts`) |
| §1.3 megatower cells, plazas | kept (stage `districts`, counts) |
| §1.3 cell bytes (district, palette, seed) | kept (stages `districts`, `cells`) |
| §1.4 blocks, `split`, `colours` | kept (stages `buildings`, `boxes`) |
| §1.4 plaza kiosks | kept |
| §1.4 megatower segments, crown, spire | kept |
| §1.4 lowrise lots | kept |
| §1.4 midtown and downtown: podium, round, crown, setbacks, spire | kept |
| §1.4 cell height byte | kept (stage `cells`) |
| §1.5 lanes | kept (stage `lanes`, 520 for every seed) |
| §1.6 roof lights, mega pillars and tickers, searchlights, lasers, roof panels | kept (stage `sites`, per-kind counts) |
| §1.6 plaza hologram objects, pillars, searchlight rings | kept |
| §1.6 road panels, mega side panels, `panelClear` | kept (panel altitudes written out as the five and six values the original's filter yields) |
| §1.7 landmarks | kept (stage `landmarks`) |
| §1.8 box index, `heightAt`, `collide` (with round towers), `volumeBlocked` | kept (stages `heightAt`, `heightAtRound`, `collide`; `volumeBlocked` through `sites`) |

## 7. Idempotence and recovery

`make-golden.mjs` rebuilds `.tmp/T02/` from scratch each run and rewrites the golden only when its
content changed; delete `.tmp/T02/` at will. The golden is regenerated only if the original's
commit or this plan's canonical layouts change, and then with a Decision log entry. `engines.mjs`
uses a throwaway browser profile in `.tmp/T02/profile` and closes every browser it opened, also on
failure. Nothing outside this folder is written.

## 8. Progress

- [x] 2026-12-07 Sections 2 and 4 checked against the files as built and amended (rand.ts, one
  file, exports table, imports).
- [x] 2026-12-07 M1: `tests/plan/digest.ts`, `make-golden.mjs`, `golden.json` (commit `9e8f90cd8bc5`,
  ten blob ids). Run twice: `golden.json unchanged`, sha256 `487ad71bb15d...` both times. Seed lines:
  `1984 boxes 17001 lanes 520 sites 2287`, `1 boxes 16772 ... 2239`, `7 boxes 17179 ... 2007`,
  `873145 boxes 16548 ... 2097`, `2147483648 boxes 16497 ... 1973`, `4294967295 boxes 16972 ... 2269`.
- [x] 2026-12-07 M2 to M6: the port in `src/plan/index.ts`. Written in one pass, not stage by
  stage (Decision log); the first run of `npx vitest run tests/plan` passed every stage for every
  seed: `Tests 71 passed (71)` (ten stages x six seeds, counts, five others). After the golden
  gained `heightAtRound` and the round-box spheres: `Tests 77 passed (77)`.
- [x] 2026-12-07 Shown failing once: lowrise base 12 to 12.5 in `src/plan/index.ts` gave
  `Tests 36 failed | 35 passed`: `boxes`, `buildings`, `cells`, `sites`, `heightAt`, `collide`
  failed for all six seeds; `rng`, `districts`, `lanes`, `landmarks` and `counts` passed. Reverted;
  77 pass. Mutations of the cylinder branches (`.tmp/T02/mutate.mjs`, each restored): cap test
  `d <= rad * 0.97` 6 failing (collide); push-up test `- 0.5` 6 failing (collide); heightAt circle
  `* 0.97` 12 failing (heightAt, heightAtRound); radial push `+ 0.01` 6 failing (collide).
- [x] 2026-12-07 M7: `node tests/plan/engines.mjs`, after the last code change: `chromium plain OK`,
  `chromium min A OK`, `min B OK`, `min C OK`, the same four for `firefox` (157.0) and `webkit`
  (27.2), Chromium 156.0.8078.4: 12 OK lines, 0 DIFFERS, exit 0. Differences from the Node
  golden, identical in the original run in the same engine (the same numbers before and after the
  size shaping): Chromium `collide`
  1 of ~11,000 values, 1 ulp, seeds 873145 and 2147483648; Firefox `buildings` 22 to 31 values of
  ~134,000, max 2 ulp, and `collide` 1 to 6 values, 1 ulp, every seed; WebKit `buildings` 80 to
  128 values, max 5 ulp, `collide` 2 to 6 values, 1 ulp. No `moved` flag differs anywhere.
- [x] 2026-12-07 Bytes and shaping (section 12). `npm run check:task -- T02`: `PASS T02-city-plan`
  (typecheck 0 errors, tests ok 77, import rules 0, plan 0 problems).
- [x] 2026-12-06 (maintenance pass, T00's executor; T09's granted request, `plans/T09-beams.md`
  section 11) `export let siteData: number[]`: the sites' values in float64, the same array the
  Float32Array `sites` is made from (`sites = new Float32Array(siteData = data)` in `buildSites`;
  `buildLanes` then assigns a new `data`). New test in `tests/plan/plan.test.ts`: `siteData` has
  `siteCount * 12` values, rounds to `sites` exactly, and holds at least one value that is not a
  float32. Seen failing first (`expected +0 to be 27444` with the assignment taken out), then
  `tests/plan` 78 of 78 with every golden digest unchanged. Bytes: see T09's note (the plan and the
  beams were measured together).
- [x] 2026-12-07 review round 1, finding 9 (`.tmp/review/r1-findings.md`), the original's
  behaviour, left: `collide` skips a round box when the sphere's centre is above the roof and
  outside the cylinder's radius, so it misses the upper rim. The original's `collide`
  (`src/city/queries.ts` at 9e8f90c) has the same branch line for line, and on the reviewer's case
  (seed 1984, box 298, sphere 1.8 m at 5385.013, 174.785, 121.200) both return false and leave
  the point where it was (`node .tmp/R1/collide.mjs`, the original extracted read-only with
  `git show`). No change; golden digests untouched.
- [x] 2026-12-07 by T15 in its serial window (architecture.md D-31, more billboards): extra
  mid-block banners after the original's sites were built and tested here, then **taken out
  again** at T15's byte line (+42 bytes for twice the original's chance; +88 with a test keeping
  them off other panels, over the cap). `src/plan/index.ts` and `tests/plan/**` are as committed;
  the variant is `.tmp/T15/m0/billboards-2x-nocheck.patch`, and the measurements are in
  `plans/T15-fidelity-pass.md` Progress (M0). The orchestrator decides.
- [x] 2026-12-07 10:20 by the orchestrator's executor, 2026-12-07, D-31: **the extra billboards are
  in**, T15's 2x variant without the keep-apart test, as the orchestrator decided. `src/plan/index.ts`:
  the mid-block loop is `banners(at)`, called `banners(0.5)` where it was (the chance divided by
  `at + at`, exactly 1 there) and `banners(0.25)` after the megatower panels, with `firstExtra`
  marking the first extra site (the same stream continued: the original's draws are all made by
  then). Taken from `.tmp/T15/m0/` after `git diff --stat HEAD` showed the tree clean and a `diff`
  of each saved copy against the committed file showed only the billboard change; the unused
  `EXTRA_BANNERS` constant of the saved copy was left out and the `banners` comment corrected.
  Tests: `tests/plan/ours.ts` hashes and counts the first `firstExtra` sites against the golden;
  `tests/plan/plan.test.ts` pins the extras per seed (panels only, between a sixth again and
  twice the original's panels, a digest of this build's own) and their placement (on a road line,
  40 m past a crossing), that no extra meets a mid-street panel, and that at most 3 per seed meet
  any panel (the saved copy's "never on another panel" turned into that bound: Decision log).
  `npx vitest run tests/plan`: **90 of 90**, every golden stage of the six seeds unchanged.
  Counts (original panels / extras, panels x): seed 1 1,018 / 562 (x1.55); 7 963 / 519 (x1.54);
  1984 1,000 / 594 (x1.59); 873145 967 / 558 (x1.58); 2147483648 952 / 487 (x1.51); 4294967295
  1,027 / 532 (x1.52). Extras meeting another panel's slab, all off-street (roof or megatower)
  panels: 0, 1, 1, 0, 3, 2. Bytes: **65,420 to 65,462 (+42)**, as T15 measured. Canyon view at
  High (`shot.mjs --layers all --cam 4483,110,6200,0,0.02 --q 2 --seed 1984`,
  `shots/D31/canyon.png`): holo set 10 lists 371 of 1,594 records, main pass 4 draws and 12,324
  vertices; the large "ORBIT AIRLINES" avenue billboard hangs across the canyon mid view, as in
  T15's `docs/compare/billboards/canyon-after.jpg`; no console error (one warning, the holo atlas
  time). **Outside this plan's paths:** the first `npm run gate` failed in T10's
  `tests/holo/pack.test.ts`, which pins seed 1984's packed panels at 1,000 (`expected 1594 to be
  1000`); the one number was changed to 1,594 with a comment naming D-31, reported to the
  orchestrator to confirm or take back (T10's plan not edited). `npm test` 381 of 381 after it,
  and `npm run gate` GATE OK on the final tree.

## 9. Surprises and discoveries

- **Seed 1984 has 2,287 sites at `9e8f90c`, not 2,094.** The 2,094 in `architecture.md` §3.6 and in
  the original's `plans/T01-city-plan.md` line 100 was measured at its first plan commit `1f08354`;
  its next commit to `src/city/sites.ts`, `afd0b35` ("more billboard sites downtown; plaza sites and
  landmarks at the block centre"), added sites. Boxes (17,001) and lanes (520) are as stated. Per
  kind for 1984: holoPanel 1000, holoObject 57, searchlight 217, pillar 59, laser 14, roofLight 907,
  ticker 33. For the orchestrator: §3.6's number is stale.
- **Engines differ in the last bit, and the original with them.** Firefox and WebKit compute some
  of `Math.pow`, `exp`, `hypot` (not isolated which) a few ulp away from V8, so the float64
  building table and some `collide` results differ from the Node golden; Chromium 156's V8 differs
  from Node 24's in one `collide` value for two seeds. The arrays the layers read are float32 and
  came out identical in all three engines for all six seeds. For every other task: a CPU float64
  computation can differ by an ulp between browsers; do not let a decision hinge on float64
  equality, and do not expect a float64 port to match the original across engines, only within one.
- **`npm run size -- plan` undercounts while the plan's readers are stubs.** Today nothing calls
  `heightAt` or `collide` and nothing reads `sites`, `lanes` or `landmarks`, so terser drops them.
  With a stand-in that reads every export (`.tmp/T02/consumers.ts`): 4,458 against 3,880; `collide`
  is about 400 bytes of that and `heightAt` about 100.
- **The first golden barely tested round towers in `collide`:** the 2,048 random spheres reached the
  cylinder branch 4 to 12 times per seed and the cap case once in six seeds (`.tmp/T02/coverage.ts`).
  Hence the added round-box spheres and the `heightAtRound` stage.
- `scripts/size.mjs` stubs the plan by regular expression from `export function|let|const` lines in
  `src/plan/index.ts`; a name re-exported from another file would be missing from the stub and
  break the stubbed build of any importer. Worth knowing for every module with more than one file.
- `src/rand.ts` matched the original for all six seeds (stage `rng`: 64 draws of the root stream
  and of forks 1 to 3, and 1,600 `hashUnit` values). No defect in T00's paths.

## 10. Decision log

- 2026-12-07 **One file, `src/plan/index.ts`,** not one per original file: everything a reader
  imports must be declared there for size's stub (Surprises), and one scope packs best. Section
  headers in the file name the original file each part ports.
- 2026-12-07 **No re-export of the random helpers:** layers import `src/rand.ts` directly (§3.3).
- 2026-12-07 **The port was written in one pass,** then validated: every stage passed for every seed
  at the first run, so the stage-by-stage order of section 5 did not get to isolate a failure. The
  sabotage and the four mutations show each stage digest is discriminating.
- 2026-12-07 **Stage `districts` from the final cells:** the test zeroes the height byte of the
  final cell bytes, which equals the original's cells after districts because massing writes only
  that byte. The golden takes the original's cells before massing runs.
- 2026-12-07 **Golden strengthened before any commit:** the `buildings` stage carries each
  building's segment count; stage `heightAtRound` and three spheres per round box in `collide`
  were added (Surprises). The golden was regenerated once for that, then twice unchanged.
- 2026-12-07 **Engines acceptance restated, not loosened.** The plan asked for every engine to equal
  the Node golden; the language does not promise that (trap 5), and the original itself does not
  (shown). R2 is "the same seed gives the same city as the original", so `engines.mjs` runs the
  original's src/city in the same page engine and requires equality, every stage, every seed,
  every form; it also prints each difference from the Node golden with its size in ulp. Every
  array R2 names (cells, boxes, the landmarks) and every other stored array equals the Node golden
  in all three engines.
- 2026-12-07 **Shaping for bytes, each proven by the golden and measured with the consumer
  stand-in** (4,586 before): district bytes written straight into `cells` and floors of
  non-negative values as `|0`, noise without its no-op clamp and negative fold (4,522); the mega side
  panel's position from the wrapped neighbour cell, since every use of it wraps first (4,506);
  panel altitudes written out (4,474); palette weights as literals (4,466). Tried and dropped:
  `heightAt` reshaped like `collide` (no gain within the 8-byte noise from siblings' edits), a
  module `PI` (+8).
- 2026-12-07 Browser profiles go where T00's `launchEngine` puts them, `.tmp/profiles/`, deleted by
  Playwright on close, rather than `.tmp/T02/profile`.

- 2026-12-06 (orchestrator): budget raised from 4,200 to 4,500. Measured: 3,880 while the plan's
  readers are stubs, 4,458 with a stand-in that reads every export. Nothing more comes out
  without dropping data R2 fixes or the round-tower collision. The 300 bytes come from the
  reserve (the core measured 1,360 under its own budget). `architecture.md` D-15.
- 2026-12-07 (orchestrator's decision, D-31; entered by its executor): **the extra billboards may
  overlap a panel.** Nothing keeps an extra off another panel (`panelClear` tests buildings only),
  and a keep-apart test costs 46 bytes more and is over the cap. Accepted: a few extras per seed
  cut through a corner roof billboard (0 to 3 per golden seed, 7 in the six), as up to 7 of the
  original's own panels per seed meet another. The test bounds it instead of forbidding it: no
  extra meets a mid-street panel, and at most 3 per seed meet any panel. The extras continue the
  shared random stream after the original's last site rather than a fork of their own (D-31 says
  "a separate random stream"): the original's sites are proved bit for bit either way, so T15
  used no fork (a fork's cost was not measured).

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

**Result against Purpose:** the same seed grows the same city as the original. For seeds 1984, 1, 7,
873145, 2147483648 and 4294967295 every stage (random streams, districts, building table, boxes,
cells, lanes, sites, landmarks, `heightAt` at 4,096 points and at every round box, `collide` for
2,048 spheres plus three per round box) hashes equal to the original's src/city at `9e8f90c` in
Node, and equal to the original run in the same engine in Chromium 156, Firefox 157 and WebKit 27.2,
plain and through all three terser option sets.

**Seed 1984:** 17,001 boxes, 11,257 buildings, 204 round boxes, 520 lanes, 2,287 sites (holoPanel
1000, holoObject 57, searchlight 217, pillar 59, laser 14, roofLight 907, ticker 33), 12 megatowers,
80 plazas, 93 landmarks, peak cell 1428.

**Bytes:** `npm run size -- plan` **3,880** against the budget of 4,200 (2026-12-07, with eleven
modules still stubs). With a stand-in reader of every export, which is what the plan costs once the
camera and the layers exist: **4,458**, 258 over the budget and 204 under the original as-is (4,662,
§5.1). Nothing left to cut without dropping data R2 fixes or `collide`'s round towers, which the
plan keeps; the orchestrator should expect about 4,460 when T12 lands and rebalance or accept.

**CPU (not on an idle machine; siblings were running):** `buildPlan(1984)` median of 5 in Node
16.2 ms on a first run, 26.9 and 30.8 ms on later runs; in Chromium 10.6 to 13.0 ms, and 25.9 to
29.5 ms with the CPU slowed 4x (targets 60 and 400 ms). `heightAt` 1.1 to 1.8 us and `collide` 1.0
to 1.7 us per call in Node.

**Frame cost:** none; the plan runs once at boot.

**Not verified:** seeds beyond the six (the algorithm has no seed-specific branch, but a last-bit
case could in principle flip a threshold for some other seed in some engine, in the original as
much as here); that the plan's bytes equal the original's on a phone browser (Chrome on Android
uses V8 like Chromium here, inferred, not run); the plan inside the full packed program (the
minified check bundles the plan with the test adapter, not with the app).
