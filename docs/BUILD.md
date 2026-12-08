# Build notes

How Synthwave City 64k compares with the original feature by feature, what a frame costs, how it
was built, and what was and was not checked. The [README](../README.md) is the short version.
Until version 1.0.1 this text was the README: where a plan or the run log cites a section of the
README by name ("What was checked, and what was not"), it is the section of that name here.
File names in `code style` are paths from the top of the repository.

## Opening it: the details

- **From a computer:** open the file in a browser (double-click it). It needs WebGL2 and the
  browser's own `DecompressionStream`, which browsers have had since about 2023. It was run from
  disk in Playwright's builds of Chromium, Firefox and WebKit; Safari itself was never run.
- **On a phone:** for the phone test the operator opened it from the build computer, served by
  `npm run serve` (port 5210, `127.0.0.1` only, so another device needs its own route to it).
  A copy downloaded to the phone and opened from Chrome's Downloads runs too (the operator, on
  Android). There the address starts with `content://`, and Chrome will not load it a second
  time, so New builds the next page from the file's own script instead (since 1.0.1; in 1.0.0
  New ended on the browser's "file couldn't be accessed" page).
- The title shows over the city, already flying. **ENTER** starts the ride and the sound; nothing
  plays before it.
- On a touch-first device it starts at Medium detail and never draws more than 60 frames a second;
  on a desktop it starts at High and follows the display. When frames run late it lowers its own
  resolution, then its detail level; it raises the resolution again when they recover, but never
  the detail level (the menu does that).
- In the address: `?seed=7` another city, `?q=low|medium|high` a detail level for this visit,
  `?mood=sunset|midnight|miami`, `?autostart=1` straight in, without sound.

## Beside the original

**Feature by feature** (`docs/FIDELITY.md`, one row for each of the original's 159 inventoried
features): 100 kept, 41 simplified, 18 cut. No `signature` feature is cut; seven are simplified
(the mountains at Low, the wet reflection at Medium, the car lamps, the pillars' shimmer, and in the
sound the stations, the voices and the mix). Of the 115 picture features, 77 are kept, 25
simplified and 13 cut.

**Side by side**, the original above and this build below, same seed, camera, time and mood
(`docs/compare/README.md` has all 26 pairs and what differs in each; the similarity figure is the
comparison tool's guide, not a verdict):

| Pair | Similarity |
|---|---|
| [Street level, Sunset](compare/pairs/street.jpg) | 98.2 |
| [Among the rooftops](compare/pairs/roof.jpg) | 99.1 |
| [Over the city at Miami](compare/pairs/high-miami.jpg) | 98.7 |
| [The canyon on a phone, Medium](compare/pairs/canyon-phone.jpg) | 98.8 |

**What a viewer who knows the original can still find:**

- Switched off for the cap: the hero ships' detail (containers, mast, fins), the craft's weave and
  bank, the lamp pools on the ground, and eleven details not seen in any comparison view (film
  grain, the star band, sidewalk slabs, the block floor grid, roof plant, wheel rings, bus windows,
  the long coat, belly beacons, exhaust plumes, motes in the beams). `docs/SIZE.md` gives each one's
  cost.
- Never built: four effects on the billboards (glitch bands, colour fringing, a rolling bar, bob
  and sway) and the cone and floor ring under the wire holograms.
- The radio: two stations (Starport, Plaza) and the per-station instruments are off, so all three
  stations play Sunset FM's instruments, each with its own tempo, scale, keys, groove and patterns.
  The billboards of the two missing stations show stand-in adverts: KIRO NOODLE BAR and, since
  version 1.1.0, the Easter egg, which is on one panel of each city only (before 1.1.0 the second
  was a wide NOVA COLA).
- Code differences: puddles lie in other places; on a phone at Medium they read as dark purple
  patches where the original's mirror the lit facades; the lamp post is straight where the
  original's bends over the road; a few advert motifs differ; one searchlight in the `sun` view
  points at another angle (all 140 lit beams were measured equal to the original's; the cause of
  this one was not found).
- Shared with the original: from the 1,500 m ceiling the city's edge shows against the grid plain;
  New reloads the page to the title.
- In free flight, pressed against a tower, the camera stops 1.8 m off the wall and looks into the
  lit rooms behind the glass, which can read as being inside the building.

**One difference is on purpose.** There are more billboards than in the original: for seed 1984,
1,594 billboards and banners where the original has 1,000 (1.5 to 1.6 times across six seeds), at
the operator's request after the phone test, when the billboards felt sparse. The original's
own are all in their places; the new ones are added after them. A few may cut through a roof
billboard at a corner, as some of the original's own do, and on the default tour, at about 11 s,
one overlaps a large panel.

**Cost per frame** (`docs/PERF.md`; measured on the build machine at the phone's viewport, Medium,
on the tour, against the original measured the same way the same day; the file then was 65,356
bytes, before the squeeze, and the main-thread figure is the re-run on the 65,420-byte file):

| | This build | The original | |
|---|---|---|---|
| Triangles a frame | 37,500 | 2,106,429 | 1.8% |
| Draw calls a frame | 41 | 60 | |
| GPU time a frame, GPU at full clock | 0.227 ms | 1.507 ms | 15% |
| GPU busy time a second, as shipped | 159 ms | 336 ms | 47% |
| Main-thread time a frame | 0.443 ms | 0.460 ms | 96% |
| Audio nodes made a second | 1.4 to 4 | 42 to 178 | |

Two cautions. As shipped, with vsync on, this build's GPU time reads 2.650 ms against the
original's 2.035: drawing only 60 frames on a 165 Hz display, its GPU idles and lowers its clock, so
the same light frame reads slower. The operator chose to judge the requirement at full clock (DC-01
in the run log). And the squeeze afterwards turned on 16 picture features: in the phone views they
add 2 draws and 5,800 to 10,400 triangles (the lamp posts) and some shader work; the table was not
measured again.

**On the operator's phone** (Pixel 9 Pro XL, Chrome), before the squeeze: a lab build with every
picture feature on held 60.0 frames a second at Medium and full resolution for a minute, 0.5% of
frames long, first frame in 2.5 s; then ten minutes of the tour on that morning's release
candidate (65,388 bytes) took the battery from 81.5 to 87.8 F. In the operator's words:

> The phone went from ~81° to ~87° over the 10 minutes, much better than before where it reached
> 105°+. No audio or visual issues. The visual Fidelity looks good, I can only tell the differences
> because I know what to look for. The motion was smooth and clean.

On a desktop (RTX 4070 SUPER, 2560 x 1440, High) 95% of frame intervals were 6.2 ms or less,
against a budget of 18 (measured on the development page, which has no resolution governor, before
the squeeze).

## How it was built

**The stack.** TypeScript 6 and GLSL ES 3.00 on raw WebGL2, Web Audio and Canvas 2D; no library.
The build bundles with esbuild, minifies with terser and a shader minifier of its own
(`tools/glslmin`), deflates with zopfli, and writes the stream into a UTF-16 page that unpacks
itself with the browser's `DecompressionStream`. The squeeze took 2,580 bytes out of the tools
alone and spent them on 16 picture features (`docs/SIZE.md`).

**The run.** The design (`architecture.md`) was approved by the operator on 2026-12-06. The build
was then run by an orchestrating agent with the `go-claude-go` skill, as 18 tasks (`plans/T00` to
`plans/T17`), each with a plan that owns its paths and records its fidelity table, bytes, frame
cost and what it did not verify. Claude agents wrote the code. Codex (`gpt-6.2-astra`), a different
model family, reviewed it: 8 rounds, 106 findings. Most were confirmed by a test that failed
first and then fixed; the rest were dismissed or left, each with its reason in the run log.
Twice, a Claude agent that wrote none of the code and read none of it used the page as a stranger
would (14 findings each time; the second pass asked for no code change). The operator ran it on
the phone once, mid-build. The record of the run is `docs/RUN_LOG.md`.

**Commands** (Node 24; `AGENTS.md` has the full list):

```
npm ci
npm run build      # dist/synthwave-city-64k.html, with its size and the room under 65,536
npm run gate       # types, unit tests, build under the cap, packed file against the sources, plans
npm run smoke      # the packed file from disk in Chromium, Firefox and WebKit
npm run input      # every control with real mouse, key and touch events
```

## What was checked, and what was not

**Checked**, each by a command or a person, as recorded:

- The size: the build fails above 65,536 bytes; two builds of the final tree give the same bytes,
  and the release copy is byte for byte the gated build (sha256 `aca870a2...ddf65708`,
  `plans/T17-release.md`).
- The release copy opens from disk in Chromium on the GPU, Firefox and WebKit, with no error and
  no network request (`npm run smoke -- --file docs/release/synthwave-city-64k.html`).
- The same seed gives the same city as the original, every stage hashed, for six seeds, in Node and
  in all three engines (`plans/T02-city-plan.md`).
- The packed file draws the same pixels as the unminified sources at 16 fixed views (`npm run
  verify`, inside the gate).
- The shaders as shipped, with the macros the squeeze added: in Chromium on Direct3D 11 the
  minified programs compile, link and draw the same pixels as their sources
  (`node tools/glslmin/browser-test.mjs`, 28 programs, on the final tree); in Firefox and WebKit
  the release file's shaders compile and link with no shader log (`npm run smoke`). Those two
  engines were not compared pixel for pixel.
- Phone behaviour in Chromium's phone emulation, on the final file: Medium, 60.3 frames a second
  drawn while the display ticked 165 times; the resolution falling under load and coming back.
  The 30 saver gave 30.0 a second on the development page (`npm run smoke -- --phone`).
- The controls with real mouse, key and touch events in Chromium (`npm run input`, 98 checks): the
  page's scenarios (title, menu, settings, touch buttons, sound, the review cases) drive the packed
  file; the camera's (look and zoom on the tour, free flight, touch steering) drive a development
  harness of the same sources. Each movement key was also held in the packed file and moved the
  picture.
- On the operator's phone: smooth, cool, no audio or visual issues (above).
- On the operator's phone again, after the release (2026-12-07): version 1.0.0, served from the
  build computer and as a downloaded copy ("Fidelity to the original looks really good"), and
  this file as a downloaded copy, where New gave another city each time. No frame rate or
  temperature was read in that session.
- New where the address cannot be loaded again, by script: a top-level `blob:` page stands in for
  `content://`, with storage working and refused, three times New and then ENTER
  (`tests/app/f-new.input.mjs`, in `npm run input`; it fails on version 1.0.0). The same passed by
  hand-run script in Firefox and WebKit.

**Not checked, or known limits:**

- **Nothing was measured on the phone after the squeeze.** The frame rate, the resolution and the
  temperature were read on the build of that morning. The operator has since flown the release
  file on the phone and found the picture good, so it starts and draws there with the shaders
  as the squeeze writes them (through `#define` macros). No figure was taken in that session:
  how the governor's later rule (review rounds 6 and 7) and the 16 features switched back on
  behave there over ten minutes is not known.
- New on a downloaded copy was tried on one phone, in Chrome on Android. Other Android browsers
  and file managers were not. If the graphics context is lost and restored on such a copy, the
  page reloads its address, which is expected to fail there the way New did (not tried; open
  the file again).
- **Heat** was measured once, for ten minutes, on one phone. The "before" figure is the operator's
  own earlier reading; the record does not say which build it came from.
- **Safari and the iPhone** were never run: only Playwright's WebKit on Windows, which has no Web
  Audio. The page declares its sound as playback so that an iPhone set to Silent still plays it;
  that it works on an iPhone is not verified.
- **The sound** was checked by measurements (levels, clicks, timing, node counts); only the
  operator has listened.
- **Start-up** on the build machine: first frame in about 1.4 s in Chromium, against the design's
  starting value of 1 s; about 6.3 to 6.4 s in Firefox and 6.7 s in WebKit, which do not compile
  shaders in parallel here (two smoke runs on the final file; not a timing taken on an idle
  machine). On the phone 2.5 s, measured before the squeeze.
- Controls were driven by script in Chromium only. No hand check of them on a phone or a desktop
  is recorded (the camera plan's human checks are still open). In particular, whether the first
  Escape after a mouse drag in free flight opens the menu in a real desktop browser: in headless
  Chromium it did not, but Escape under pointer lock does not behave there as in a browser.
- On a phone held sideways the menu is taller than the screen and scrolls, with nothing to show
  that it does.
- Fill cost (beams, holograms, the mirror) was not measured: the tool could not read it for this
  build.
- Known and left: a display or power-saving mode that runs at 30 while the cap is 60 reads as load,
  and the page ends at Low (the 30 saver avoids it); turning the phone on the exact frame the page
  lowers its detail stores one level lower; there is no GPU-load probe (none worked on the phone);
  if a shader fails to link, the message shows over the city and the page cannot be entered.
- Playwright's WebKit blanks a WebGL canvas that is resized mid-run; whether Safari does is not
  known.

## Build cost, by agent

The table behind the README's "Build cost": one row for the main session and one for each
subagent, from their transcripts (`build-cost.mjs`, linked there), up to 17:47 Pacific on
7 December 2026. Tokens are counted once per API response. The rows named "Review round" are the
Claude agents that confirmed and fixed what the Codex review found, not the review itself.

| Agent | API responses | Output | Cache writes | Cache reads | First to last response |
|---|---:|---:|---:|---:|---:|
| Main session, Claude Fable 5.2 (design, plans, orchestration, checks, release) | 601 | 762,048 | 2,418,038 | 167,178,219 | 1561 min |
| Subagent: Review round 2: engine, camera, packer | 181 | 115,845 | 389,071 | 46,625,463 | 54 min |
| Subagent: Inventory original: picture layers | 35 | 74,013 | 565,134 | 6,841,372 | 11 min |
| Subagent: T14 performance M1 to M4 | 206 | 203,945 | 493,059 | 69,926,361 | 106 min |
| Subagent: Execute T10 holograms | 92 | 88,179 | 346,256 | 24,353,984 | 23 min |
| Subagent: T14 M5 governor findings | 166 | 163,763 | 787,072 | 45,949,164 | 61 min |
| Subagent: Plan bodies: beams, holograms | 33 | 74,505 | 304,831 | 7,117,689 | 13 min |
| Subagent: Stranger's-eyes test of the build | 90 | 69,430 | 759,188 | 16,897,997 | 44 min |
| Subagent: T16 squeeze | 302 | 222,382 | 508,218 | 99,151,776 | 124 min |
| Subagent: Continue T12 camera M2-M5 | 96 | 152,898 | 355,388 | 26,874,691 | 49 min |
| Subagent: Review round 1: engine and tools | 150 | 124,041 | 334,566 | 36,929,970 | 39 min |
| Subagent: T13 M5: squeeze the page's bytes | 193 | 165,786 | 393,917 | 53,489,907 | 66 min |
| Subagent: Plan bodies: post, sky, ground | 26 | 87,344 | 463,222 | 4,500,307 | 15 min |
| Subagent: Finish T10: wire holograms | 183 | 176,812 | 480,210 | 62,107,725 | 49 min |
| Subagent: Round 8 review fixes | 89 | 60,851 | 471,011 | 14,663,436 | 39 min |
| Subagent: T15 fidelity pass | 240 | 140,953 | 478,774 | 70,088,678 | 53 min |
| Subagent: Compile picture switch table | 27 | 16,051 | 90,290 | 1,545,858 | 3 min |
| Subagent: Continue T10 holograms M2-M5 | 128 | 108,879 | 354,487 | 33,713,548 | 29 min |
| Subagent: T17 release documents | 106 | 98,996 | 745,654 | 31,687,919 | 74 min |
| Subagent: Execute T02 city plan | 88 | 123,264 | 289,863 | 19,473,608 | 21 min |
| Subagent: Measure original's frame cost | 133 | 140,649 | 336,864 | 28,082,615 | 88 min |
| Subagent: Stranger's-eyes pass 2 | 64 | 66,266 | 322,499 | 12,379,442 | 25 min |
| Subagent: Review round 3: nine small fixes | 135 | 110,137 | 331,164 | 32,067,594 | 64 min |
| Subagent: Plan body: buildings | 21 | 100,114 | 473,810 | 3,282,249 | 16 min |
| Subagent: Execute T03 post | 88 | 95,790 | 296,785 | 20,036,753 | 22 min |
| Subagent: Inventory original: moving layers | 31 | 67,394 | 372,309 | 7,007,550 | 10 min |
| Subagent: Review round 1: confirm and fix in layers | 156 | 81,259 | 285,157 | 29,850,450 | 34 min |
| Subagent: Maintenance pass on shared files | 246 | 145,866 | 412,517 | 75,702,248 | 90 min |
| Subagent: Execute T08 air traffic | 139 | 161,900 | 451,251 | 44,272,730 | 48 min |
| Subagent: Plan bodies: street life, air traffic | 35 | 101,278 | 257,132 | 5,815,086 | 17 min |
| Subagent: Plan bodies: city plan, camera, app | 40 | 78,247 | 275,303 | 7,616,548 | 13 min |
| Subagent: Start-up time: profile and cut | 146 | 132,725 | 348,515 | 37,068,026 | 53 min |
| Subagent: Execute T07 street life | 167 | 175,735 | 498,443 | 58,942,282 | 50 min |
| Subagent: Execute T04 sky | 69 | 72,629 | 290,877 | 14,896,030 | 18 min |
| Subagent: Execute T01 reference tools | 105 | 109,290 | 324,398 | 24,827,992 | 29 min |
| Subagent: Execute T13: the app shell | 170 | 188,271 | 462,350 | 55,440,939 | 64 min |
| Subagent: Plan body: audio | 20 | 63,669 | 390,655 | 3,061,849 | 11 min |
| Subagent: Execute T06 buildings | 129 | 116,645 | 397,546 | 39,297,796 | 32 min |
| Subagent: Review round 4 fixes | 93 | 84,278 | 259,053 | 18,112,082 | 41 min |
| Subagent: Execute T05 ground | 119 | 113,546 | 412,151 | 36,844,039 | 32 min |
| Subagent: Execute T11 audio | 126 | 236,262 | 706,036 | 43,609,438 | 65 min |
| Subagent: Execute T00 foundation | 172 | 231,281 | 516,379 | 61,008,640 | 55 min |
| Subagent: Billboards and review 7 fixes | 90 | 47,909 | 195,374 | 14,560,704 | 25 min |
| Subagent: Inventory original: sound, camera, app | 35 | 69,949 | 693,841 | 7,272,804 | 10 min |
| Subagent: Execute T09 beams | 135 | 142,218 | 416,804 | 41,074,480 | 46 min |
| Subagent: Execute T12 camera | 67 | 129,449 | 358,458 | 16,045,616 | 23 min |
| Subagent: Review round 5 fixes | 92 | 98,793 | 305,752 | 21,252,511 | 39 min |

## Where it came from

The original is [Synthwave City](https://github.com/highsierralabs/Synthwave_City), the operator's
three.js build, read at commit `9e8f90c`; its features were inventoried (`docs/original/`) and
rebuilt here. The packer and the shader minifier come from the operator's earlier single-file
build, [Synthwave City HTML](https://github.com/highsierralabs/Synthwave_City_html), which made the
city as small as it would go (17,208 bytes); this one spends the whole 64k on likeness instead.

The original credits [Afterglow City](https://github.com/J-o-h-n-M/afterglow-city) by John (MIT), a
dusk city you fly through, drawn with raw WebGPU in a single HTML file, itself based on
[Abyssal Garden](https://github.com/Noniv/abyssal-garden) by Maksymilian Dendura. The idea of a
procedural city you fly through, with viewpoints on the number keys, detail levels and a synthesized
soundscape, comes from there. No code of either is used. The page's own credit line says "Inspired
by Afterglow City".

Nothing third-party ships in the file: `THIRD-PARTY-NOTICES.md`.
