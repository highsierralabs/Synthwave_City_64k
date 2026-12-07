---
owns: [architecture.md, AGENTS.md, CLAUDE.md, docs/GOVERNANCE.md, docs/RUN_LOG.md,
       docs/original/**, .gitattributes, .gitignore, .githooks/**, plans/README.md]
---

# Plans

One plan per task of [architecture.md](../architecture.md) §8. The rules for plans are in
[AGENTS.md](../AGENTS.md), "Plan files". Status lives only in each plan's frontmatter:
`node scripts/plans-check.mjs` lists it.

The frontmatter above is RUN's: the files that belong to the run and to no task. Only the
orchestrator edits and commits them, with `RUN: ` subjects.

| Plan | Delivers | Needs | Budget (packed bytes) |
|---|---|---|---|
| [T00-foundation](T00-foundation.md) | The toolchain, the packer and shader minifier, the contracts, the GL helper, the engine with its instance store and visible lists, the dev harness, every script and the gate, a stub for every module | none | 5,200 |
| [T01-reference](T01-reference.md) | The original as a yardstick: reference pictures, the side-by-side comparison, the frame-cost measurement | T00 | 0 (tools) |
| [T02-city-plan](T02-city-plan.md) | The original's city, seed for seed | T00 | 4,500 |
| [T03-post](T03-post.md) | Bloom, the tone curve and grade, the CRT look, the upscale; target formats per tier | T00 | 2,400 |
| [T04-sky](T04-sky.md) | Gradient, striped sun, stars, wireframe mountains, haze | T00, T03 | 3,200 |
| [T05-ground](T05-ground.md) | Streets, markings, plazas, the wet reflection, street lamps | T00, T02, T03 | 5,000 |
| [T06-buildings](T06-buildings.md) | The towers and everything on their faces | T00, T02, T03 | 8,500 |
| [T07-street-life](T07-street-life.md) | Cars, motorcycles, their lights, far traffic, people | T00, T02, T03 | 6,800 |
| [T08-air-traffic](T08-air-traffic.md) | Flying traffic, trails, the big ships | T00, T02, T03 | 5,800 |
| [T09-beams](T09-beams.md) | Searchlights, pillars, laser fans, flares | T00, T02, T03 | 3,000 |
| [T10-holograms](T10-holograms.md) | Billboards and their art, wire holograms, ticker rings | T00, T02, T03 | 5,400 |
| [T11-audio](T11-audio.md) | The five stations, the voices, the mix, the beat | T00 | 6,500 |
| [T12-camera](T12-camera.md) | Tour, free look, free flight, collision, input | T00, T02 | 4,300 |
| [T13-app-shell](T13-app-shell.md) | The page: boot, title, menu, HUD, settings, messages | T03 to T12 | 2,900 |
| [T14-performance](T14-performance.md) | The governor, the lab page, the measurements against the original, the phone checkpoint | T13 | 500 |
| [T15-fidelity-pass](T15-fidelity-pass.md) | Every reference view compared and retuned; the fidelity findings | T13 | 0 |
| [T16-squeeze](T16-squeeze.md) | The size ledger, the feature switches set, the file under the cap with room | T14, T15 | 0 |
| [T17-release](T17-release.md) | README, notices, the fidelity ledger, the release file | T16 | 0 |

```
T00  ->  T01, T02, T03, T11 (in parallel)  ->  T04 .. T10, T12 (in parallel)  ->  T13
     ->  review rounds and a stranger's-eyes pass, fixes
     ->  T14  ->  T15  ->  T14 again with the phone answer  ->  T16  ->  final review  ->  T17
```

## The working loop every layer task shares (T04 to T10)

1. Read your plan, `AGENTS.md`, `architecture.md` §3 to §5, the contracts, and your features in
   `docs/original/`. Open the original's source for anything the inventory leaves unclear
   (`C:\highsierralabs\Synthwave_City\src\layers\<id>\`, read-only).
2. Take a picture of your layer alone and with its neighbours:
   `node scripts/shot.mjs --layers sky,ground,<yours> --view street --t 12 --out shots/T##/street.png`.
   Open it.
3. Put it beside the original: `npm run compare -- --view street --layers <yours>`. Open both.
4. Measure: `npm run size -- <module>` against your budget, and the draw calls and triangles your
   module adds (printed by `shot.mjs`).
5. `npm run check:task -- T##` before every report.

Scratch goes in `.tmp/T##/` and `shots/T##/`. No task starts a server.

## Reading the original at the pinned commit

The design was written against the original at commit `9e8f90c`. A task that needs a file of it
exactly as it was (for a golden digest, or to run a piece of it in a test) reads it with
`git -C C:/highsierralabs/Synthwave_City show 9e8f90c:<path>` into its own `.tmp/T##/` folder.
That command only reads. Nothing is ever written, built or installed inside the original's
folder.
