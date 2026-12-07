# What this build costs per frame (R6, R7)

Measured on 2026-12-07 by T14 (`plans/T14-performance.md`, M2) on the build machine, alone in the
tree, the CPU at about 4% before the runs. Requirement R6 of `architecture.md` compares this build
with the original at Medium at the phone's viewport; the original's figures are from the same tool
on the same day, beside the design phase's `docs/original/perf-baseline.md`.

Tags: **[O]** observed in these runs. **[I]** inferred, not measured.

**This desktop is a stand-in, not a phone.** Nothing here ran on the operator's phone; every
statement about a phone is [I]. The phone's own readings come from the lab page at the checkpoint
(`plans/T14-performance.md`, "Ready for the checkpoint") and go in the last section.

## How it was measured

- Machine: Windows 10, Ryzen 9 3900X, RTX 4070 SUPER, Chromium 156 (Playwright's 1248) headless on
  the GPU (`ANGLE (NVIDIA ... Direct3D11)` in every run), fresh profile per run. **The display now
  ticks at 165 Hz** (the baseline's was 144): the original draws 165 frames a second, this build
  60 at the phone's viewport (the touch cap, R5) and 165 on a desktop.
- `npm run measure` (`tools/ref/measure.mjs`), three runs of 10 s after 5 s each, the tour:
  ```
  npm run measure -- --file dist/synthwave-city-64k.html --view P --q medium --cpu 6 --vsync-off
  npm run measure -- --original --view P --q medium --cpu 6 --vsync-off
  npm run measure -- --file dist/synthwave-city-64k.html --view D --q high --vsync-off
  npm run measure -- --original --view D --q high --vsync-off
  npm run measure -- --file dist/synthwave-city-64k.html --view P --q medium --only audio --stations 3 --enter "m>button" --station-key KeyR
  npm run measure -- --original --view P --q medium --only audio --stations 5
  ```
  View P is 448 x 998 CSS pixels at ratio 3 with touch (a 672 x 1497 buffer at Medium); D is
  1920 x 1080. Every timing is the median of the three runs' medians, with the range in brackets.
- The build measured is the release candidate after T14's changes: 65,356 bytes, `FEAT_PROBE` and
  `FEAT_HERO_DETAIL` off, post as three programs. The runner scripts and raw output are in
  `.tmp/T14/` (`measure-2.sh`, `m2-*.txt` and `.json`; the original's in `m-*-orig.*`).
- **The "uncapped" rows** use a scratch copy of the same packed file with one line changed: the
  touch default frame cap is 0 instead of 60 (`.tmp/T14/uncapped.mjs`), so this build keeps the
  GPU as busy as the original does. Not shipped; it exists only to separate work from clock.

## R6, at the phone's viewport, Medium, on the tour

| Row | Requirement | This build | The original | Ratio | |
|---|---|---|---|---|---|
| (a) | triangles per frame at most 40% | 37,500 [37,472..37,518] | 2,106,429 | 1.8% | **met** |
| (b) | GPU time per frame at most 60%, **judged with the GPU at full clock** (both builds drawing every tick, vsync off; DC-01, design D-28) | 0.227 [0.227..0.227] ms | 1.507 [1.503..1.508] ms | 15% | **met** |
| | quoted beside: as shipped, vsync on | 2.650 [2.634..2.675] ms | 2.035 [2.018..2.056] ms | 130% | (not the measure) |
| | quoted beside: as shipped, vsync off | 2.519 [2.298..2.567] ms (runs disagree by 11%) | 1.507 ms | 167% | (not the measure) |
| | quoted beside: uncapped copy, vsync on | 1.258 [1.196..1.275] ms | 2.035 ms | 62% | (not the measure) |
| | quoted beside: GPU busy time per second, as shipped, vsync on (time x frames a second) | 2.650 x 60.1 = 159 ms | 2.035 x 165 = 336 ms | 47% | (not the measure) |
| (c) | main-thread time per frame no higher | 0.409 [0.378..0.461] ms (and 0.456 [0.433..0.460] in the first pass) | 0.460 [0.439..0.480] ms (0.555 in the baseline) | 89 to 99% | **met** |
| | the same with the CPU slowed six times | 2.198 [1.952..2.274] ms | 3.149 [3.137..3.713] ms | 70% | met |
| (d) | audio nodes created per second of music at most 25% | 3.1, 4.0, 1.4 (stations 1 to 3) | 92.3, 172.4, 68.8, 178.4, 42.3 (stations 1 to 5) | 2 to 9% | **met** |

Row (c)'s runs disagreed by 20% in the second pass and 11% at 6x (the tool's warning); both
passes are given. This build's "per frame" divides the page's main-thread time by frames drawn,
and at a 60 cap on a 165 Hz display every drawn frame carries 1.75 ticks that drew nothing, so
the comparison does not flatter it.

**Re-run in M5** (after review round 6's governor and the probe's removal, 65,420 bytes; the only
M2 figure the governor could move, `.tmp/T14/m5-cpu.txt`, `npm run measure -- --file
dist/synthwave-city-64k.html --view P --q medium --cpu 6 --vsync-off --only frame,cpu`): main
thread 0.443 [0.372..0.457] ms a frame at 1x (96% of the original's 0.460) and 2.252
[2.209..2.630] at 6x (72% of 3.149), runs disagreeing by 19% (the tool's warning) as before; 41
draws, 37,512 triangles. Not re-run: GPU time (the governor holds the scale at 1.00 on this
unloaded tour, so the frame drawn is the same), audio, start-up, the original.

### Why (b) as shipped reads 130%, and how it is judged

**Decided** (2026-12-07, the operator's answer to DC-01, "Full clock (Recommended)"; design D-28):
(b) is judged with the GPU at full clock, 15%, met; the as-shipped figures are quoted beside it.
The text below is the case as it was put to the operator.

- **The frame is light; the GPU is slow because it is idle.** With the GPU kept busy (the
  uncapped copy, vsync off) the whole frame is 0.227 ms against the original's 1.507: 15%. As
  shipped, capped at 60 on a 165 Hz display with vsync on, the GPU has 0.227 ms of full-clock work
  in every 16.7 ms frame, idles nearly all the time and lowers its clock; the same frame then reads 2.650 ms, about 11.7 times its busy figure. The
  original is busy enough to keep its clock up and reads only 1.35 times its own busy figure.
  Every pass shows it: the scene pass is 0.116 ms busy and 1.377 ms as shipped; the final post
  pass, a one-triangle full-screen pass, 0.012 and 0.168.
- `docs/original/perf-baseline.md` already saw this effect (vsync on reads 20 to 45% higher) and
  chose vsync on so that R6 compares the builds "the way a display shows them". With a frame cap
  that the original does not have, the effect is not 20 to 45% but a factor of ten, and it runs
  against the lighter build: **as worded, (b) cannot be met by doing less work** while R5's cap
  stands [O: the runs above; I: that no plausible further cut gets a capped, mostly idle GPU
  under 1.22 ms].
- What it means for heat [I]: a GPU that idles at a low clock is the cheap case, not the
  expensive one. The quantities that follow energy are work at a fixed clock (15% here) and busy
  time per second (47% here, and on the phone 60 frames against the original's 120 [I]). A
  phone's GPU also scales its clock with load, so the same effect is expected there; the lab's
  timer query, where offered, and the operator's hand are the evidence that counts.
- **This is R6, agreed with the operator (architecture.md 7, A2), so T14 does not decide it.**
  Options for the operator: keep (b) as worded and accept the miss; or measure (b) with the GPU at
  full clock (vsync off, both uncapped: 15%, met); or by busy time per second (47%, met).

### Where the GPU time goes (busy GPU, uncapped copy, vsync off)

| Pass | Target | Draws | Triangles | ms | The original (vsync off) |
|---|---|---|---|---|---|
| Mirror | 336 x 748, R11F_G11F_B10F, mipmapped | 9 | 8,623 | 0.036 | 0.624 (19 draws, 1,019,656 triangles) |
| Scene | 672 x 1497, RGBA16F | 17 to 21 | 27,909 | 0.116 | 0.809 (26 draws, 1,086,758) |
| Post | 14 bloom passes from half size, then the final pass | 15 | 15 | about 0.075 | about 0.07 (16 passes, the first at full size) |

Before T14 split post into three programs (Decision log there; T03's Progress), the same busy
frame was 0.395 ms, post 0.249 of it and the final pass alone 0.118 ms: one program held all
four passes' code, so every pass paid for the largest one's registers [I: the cause]. The split
cost no bytes and changed no pixel (`verify`; software rasteriser, 0 of 1,440,000 pixels).

### Counts (exact; P, Medium)

| | This build | The original |
|---|---|---|
| Draw calls | 41 | 60 |
| Instances | 5,289 | 134,396 |
| Triangles | 37,500 | 2,106,429 |
| Programs used / switches / uniform calls | 26 / 33 / 8 | 25 / 41 / 193 |
| Framebuffer binds, mipmaps | 16, 1 | 18, 1 |
| Uploads per frame | 8,384 B by `bufferSubData` (the lists), 1,152 B by `bufferData` (F, twice) | none |
| Heap rise | 0.32 MB/s | 1.94 MB/s |
| Programs linked at start | 28 | 25 |

## Desktop, 1920 x 1080, High

| | This build | The original | Ratio |
|---|---|---|---|
| Triangles per frame | 124,838 | 2,992,207 | 4.2% |
| Draw calls | 44 | 60 | |
| GPU ms, vsync on | 1.992 [1.982..1.995] | 2.842 [2.837..2.850] | 70% |
| GPU ms, vsync off | 0.522 [0.520..0.523] | 2.651 [2.649..2.654] | 20% |
| Main thread ms a frame | 0.290 [0.286..0.304] | 0.432 [0.417..0.439] | 67% |
| First canvas draw | 1198 [1195..1230] ms | 1832 [1818..1836] ms | |

Both draw every tick here (165 a second), so the clock effect above is small: vsync on reads
about four times vsync off for this build, against 1.07 for the original.

## R7: desktop, High, 2560 x 1440

`npm run smoke -- --size 2560x1440 --q 2` (vsync on, idle machine): frame interval p95 **6.2 ms**
in both runs (495 and 498 frames in 3 s), against a budget of 18. **Met.** Re-run in M5 on the
65,420-byte file: p95 6.2 ms, 497 frames in 3 s, SMOKE OK. (This check draws the dev harness, which
has no governor; on the product page uncapped the governor aims at 30 a second since review round
6, far from a 6 ms frame.)

## R5 (the governor and the cap)

`npm run smoke -- --phone`: Medium (672 x 1497), 60.3 frames a second drawn while the page ticked
165 times; the saver 30.0; uncapped 164.9. The governor under an injected GPU load (a
full-screen shader of N iterations a pixel after the final pass, adding nothing, so a lower scale
relieves it; N grows by half until the scale moves): N = 50,625, Medium's scale from 1.00 to 0.90,
back to 1.00 1.8 s after the load went; 4N, Medium to Low in 7.8 s, never back up in 12 s without
load, and Low again after a reload (canvas 380 x 848). Then the product in WebKit with touch:
first frame 6.1 s, 35 frames in 3 s, no error.

Re-run in M5 after review round 6's rule and the probe's removal (65,420 bytes): 60.3 frames a
second, ticks 165.7; the saver 30.0, uncapped 165.0; load 50,625: Medium 672 to 604 px (0.90) and
back to 672 0.5 s after the load went; load 202,500: Low (380 px) in 3.3 s, stored tier 0, never
above 380 px in 12 s without load, 380 x 848 after a reload; WebKit with touch: first frame 6.0 s,
35 frames in 3 s. SMOKE OK, with the check's expectations unchanged. The walk to Low is faster
than before (3.3 s against 7.8 and 9.5) because the waits are counted in intervals of the cap
and at a 60 cap a loaded frame counts for its length (finding 5).

**WebKit and a resized canvas** [O, Playwright's WebKit 2370 on Windows only]: a WebGL2 canvas
whose drawing buffer changes size mid-run is captured blank from then on (the city in this build
after a governor step or a window resize; a 40-line page that only clears to red does the same;
Chromium and Firefox are fine). Here the governor steps the scale in WebKit, because this WebKit
draws the page at 40 to 45 frames a second, so `npm run smoke`'s WebKit picture shows the menu
over an empty canvas (it still passes: the menu has colours). Whether Safari does the same is not
known; this build is not tuned for Safari (non-goal), and no iPhone is at hand. Since M5 an
uncapped page aims at 30 a second, so WebKit's 40 frames a second no longer step the scale: `npm
run smoke`'s WebKit run on 65,420 bytes kept its canvas at 1280 x 720 with the city in the picture
(mean 54.6, 90,083 colours; 126 frames in 3 s, p95 31.0 ms).

## Start-up (first canvas draw, fresh profile)

| | This build | The original |
|---|---|---|
| P, 1x CPU | 1174 [1145..1187] ms | 1764 [1763..1854] ms |
| P, 6x CPU | 1991 [1975..2012] ms | 3100 [3066..3163] ms |
| Bytes moved | 63.8 KB (the file, from disk) | 278.8 KB gzipped, 11 files |

The design's starting value is 1 s here and 3 s at 4x; 1.17 s is over the first. The two extra
post programs did not move it (1195 ms before the split, 1174 after).

## Audio (P, after a real click on ENTER, 20 s a station)

| Station | Nodes created a second | Live nodes (median) | Audio thread load (median) |
|---|---|---|---|
| This build, 1 / 2 / 3 | 3.1 / 4.0 / 1.4 | 134 / 198 / 260 | 0.085 / 0.102 / 0.090 |
| The original, 1 to 5 | 92.3 / 172.4 / 68.8 / 178.4 / 42.3 | 1015 / 1333 / 1279 / 2258 / 593 | 0.101 / 0.109 / 0.113 / 0.109 / 0.085 |

Heavy nodes made: this build one convolver (2 channels, 1.5 s), one compressor, two wave shapers,
three delays; the original ten convolvers (five mixers of two), five compressors, eleven shapers,
22 delays. The audio thread's load is about the same in both: node creation is not what loads it
here (T11's executor named 30 oscillators running while silent; not changed, see below). The live
count rising 134, 198, 260 matches the nodes made in each 20 s (each is disconnected when it ends)
and is likely collection lag, not a leak [I].

## The visible lists and the street's lists (harness, every layer, phone viewport, Medium, tour)

`.tmp/T14/lists.mjs`, three runs each. `performance.now()` resolves to 0.1 ms on these pages.

| | 1x CPU | 6x CPU |
|---|---|---|
| The walk of every cell-listed set, with its uploads (DEV `bench`) | 0.022 ms | 0.16 to 0.17 ms |
| The engine's main-thread time a frame, every layer | 0.1 to 0.2 ms | 1.0 to 1.2 ms |
| The same without the street layer | 0.1 ms | 0.8 to 1.0 ms |

Against §5.3: under 0.25 ms a frame and under 1.5 ms at 6x, met. "Building the visible lists:
under 0.1 ms" is met at 1x (0.022) and not at 6x (0.16), as T00 expected with the real mix of
sets. The street's lists take about 0.2 to 0.3 ms at 6x.

## The lab page on this PC (bench summaries)

`dist/lab.html` (every picture switch on), Chromium, phone emulation, 15 s:

```
SC64K LAB BENCH (all picture switches) 2026-12-07T11:59Z
15.0 s: 902 frames = 60.1/s, 165.0 ticks/s
interval ms: median 18.2 p95 18.3 p99 18.4 max 72.7; long 0.1%
cpu ms/frame: median 0.20 p95 0.40
draws 44 triangles 48k (median a frame)
timer query: median 3.30 p95 11.84 ms (n 902)
fence: median 6.1 p95 16.5 ms, past 60% of the interval 25.1% (n 850)
governor probe off: 0 probes, 0% busy
scale 1.00 (0 changes)  tier M
buffer 672x1497  css 448x998 @3
first frame 1.5 s
tier M scale 1.00 cap 60 mirror on msaa tier ratio tier bloom on fmt default layers all sound on
```

`dist/lab-release.html` (the release's switches), 20 s, before post's split: 60.1 frames a
second, interval median 18.2 and p95 18.3 ms, draws 44, triangles 38 k, timer query median 3.77 ms,
fence past 60% of the interval on 24% of frames, scale 1.00 throughout. With the governor's probe
on (an earlier build): Medium walked down to Low in 8 to 15 s (`plans/T14-performance.md`,
Surprises). The lab's timer query wraps the engine's whole rAF callback at a downclocked GPU, so it
reads more than `measure`'s per-pass sum.

## Hand-over items (plans/T14-performance.md, section 2)

| Item | Outcome |
|---|---|
| The visible lists' cost with the real mix of sets | Measured: 0.022 ms at 1x, 0.16 to 0.17 at 6x (above) |
| Bloom's first step (36 fetches a half-size pixel) | Measured on this GPU: 0.026 ms busy, the original's full-size key plus first down 0.024: even here. On a phone: not known; the lab's bloom switch shows the whole chain's cost there |
| The audio thread | Measured: load 0.085 to 0.102 against 0.085 to 0.113. Left: the lever (one bank of pad voices) is T11's, changes the sound, and needs an ear |
| Mipmapping the mirror every frame | Inside the mirror pass's 0.036 ms busy (one generation a frame); affordable here. On a phone: the lab's mirror switch measures the whole mirror; M5 |
| Uniform tier branches in sky and ground | Not measured. Post's split shows the effect is real on this GPU (one program paying for its largest branch); sky and ground are the next candidates. Left for M5 or T16 with that pointer |
| Start-up time | Measured: 1.17 s (1x), 1.99 s (6x) against 1.76 and 3.10; over the design's 1 s at 1x |
| List ids uploaded as floats | Measured: 8,384 B a frame at the phone's viewport (33,016 B at desktop High), 0.5 MB/s at 60 frames. Left |
| Fill (beams, holograms in the mirror, a wire solid) | **Not measured**: `measure --only overdraw` returned no passes for this build (`m-O-64k.json`: no segments); a tool limit, reported, not fixed |
| The street lists' CPU cost, idle | Measured: about 0.2 to 0.3 ms at 6x (above), with 0.1 ms timer resolution |
| WebKit draws half the frames | Found (`.tmp/T14/webkit.mjs`, `lab-release.html`, 1280 x 720): over the title and menu WebKit draws 44 frames a second; after ENTER (HUD only) 60; with the overlay hidden 64. The overlay's full-screen gradient background is the largest single rule (55 without it); the title's gradient text, shadows, transforms and transitions are worth 0 to 3 each. Chromium draws 165 in every case. It costs only while the menu shows |
| `smoke --phone` runs Chromium only | Done: a WebKit phone run of the product added to `smoke --phone` |
| The canvas's client size read twice a frame | Left (6 to 8 microseconds at 6x, measured before) |
| `release()` and `exitPointerLock` | Left: not a frame cost, the camera's (T12), and review round 4's fixes are in that file |

## What the operator's phone showed

The phone checkpoint (architecture.md 6.3), 2026-12-07, on the operator's Pixel 9 Pro XL (Chrome
158, Mali-G715), with the candidate and the lab pages of that morning (65,388 bytes; served from
`dist/` by `npm run serve`). The operator's report, word for word:

> The phone went from ~81° to ~87° over the 10 minutes, much better than before where it reached
> 105°+. No audio or visual issues. The visual Fidelity looks good, I can only tell the differences
> because I know what to look for. The motion was smooth and clean. I've uploaded a markdown file
> with the Benchmark results.

Two battery-monitor screenshots came with it (battery temperature, Fahrenheit): **81.5 F, 2.0 W
(477 mA) at 08:20** and **87.8 F, 1.9 W (449 mA) at 08:30**, the ten minutes of step 6 (the
candidate at `?q=medium`). "Before" is the operator's own earlier reading on the same phone, taken
with the original build as far as this task knows [I: the report does not name the build].

The three bench texts, verbatim (`.tmp/phone/bench.md`): (1) `lab.html` as built, (2) the mirror
off, (3) the governor's fence probe on.

```
SC64K LAB BENCH (all picture switches) 2026-12-07T16:15Z
60.0 s: 3602 frames = 60.0/s, 120.0 ticks/s
interval ms: median 16.7 p95 16.8 p99 16.9 max 58.4; long (over 1.4x the target) 0.5%
cpu ms/frame: median 0.70 p95 0.90
draws 46 triangles 51k (median a frame)
timer query: not offered
fence: median 14.6 p95 18.7 ms, past 60% of the interval 100.0% (n 3078)
governor probe off: 0 probes, 0% busy
scale 1.00 (0 changes)  tier M
buffer 672x1495  css 448x997 @2.25
first frame 2.5 s
tier M scale 1.00 cap 60 mirror on msaa tier ratio tier bloom on fmt default layers all sound on
ANGLE (ARM, Mali-G715, OpenGL ES 3.2)
Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36

SC64K LAB BENCH (all picture switches) 2026-12-07T16:17Z
60.0 s: 3601 frames = 60.0/s, 120.1 ticks/s
interval ms: median 16.7 p95 16.8 p99 16.9 max 25.0; long (over 1.4x the target) 0.4%
cpu ms/frame: median 0.70 p95 1.00
draws 32 triangles 25k (median a frame)
timer query: not offered
fence: median 14.6 p95 18.5 ms, past 60% of the interval 100.0% (n 3211)
governor probe off: 0 probes, 0% busy
scale 1.00 (0 changes)  tier M
buffer 672x1495  css 448x997 @2.25
first frame 2.5 s
tier M scale 1.00 cap 60 mirror off msaa tier ratio tier bloom on fmt default layers all sound on
ANGLE (ARM, Mali-G715, OpenGL ES 3.2)
Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36

SC64K LAB BENCH (all picture switches) 2026-12-07T16:19Z
60.0 s: 3601 frames = 60.0/s, 119.9 ticks/s
interval ms: median 16.7 p95 16.8 p99 16.8 max 25.0; long (over 1.4x the target) 0.4%
cpu ms/frame: median 0.60 p95 0.90
draws 32 triangles 18k (median a frame)
timer query: not offered
fence: median 10.4 p95 11.7 ms, past 60% of the interval 94.4% (n 3561)
governor probe on: 3575 probes, 4.6% busy
scale 0.85 > 0.75 > 0.65 > 0.75 > 0.85 > 0.75 > 0.85 > 0.75 > 0.85 > 0.75 > 0.85 > 0.75 (11 changes)  tier L
buffer 336x747  css 448x997 @2.25
first frame 2.5 s
tier L scale 0.75 probe on cap 60 mirror none at L msaa tier ratio tier bloom on fmt default layers all sound on
ANGLE (ARM, Mali-G715, OpenGL ES 3.2)
Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36
```

What they say: Medium at full scale holds 60 a second on the phone with p99 16.9 ms and 0.5% long
frames, and the mirror off changes nothing in the frame rate (it halves the triangles); the fence
reads about one display interval (median 14.6 ms) whatever is drawn, so it cannot see headroom,
and with the probe on the governor walked Medium to Low (11 scale changes) while the frames were
on time. Chrome on the phone offers no timer query. These are rows 1 and 5 of the answer table in
`plans/T14-performance.md` ("Ready for the checkpoint", (d)).

**What was changed because of it** (the orchestrator's decisions, T14's Decision log, M5):

- **The touch tier: nothing.** No reading asks for a change.
- **The governor's fence probe is retired**: its code is gone from `src/gov.ts` and
  `src/gov/rule.ts`, and its row from the lab page. The governor holds the frame interval only,
  as the design allows where no probe works (5.4). (`FEAT_PROBE` was already off in the release.)

Not measured on the phone: the release file's own frame times (only the lab's all-switches build
was benched), the first frame of the release file, Firefox or another phone.
