# What the original costs per frame

Measured on 2026-12-06 by a measuring agent on the build machine, on a scratch copy of the
original at commit `9e8f90cd8bc58d1bcfa1c1d5ce364770d0609a48` (taken with `git archive`; the
original's own folder was not written to). This file is that agent's report, edited only for
layout. Requirement R6 of `architecture.md` is measured against these numbers.

Tags: **[O]** observed in these runs. **[C]** read in the original's source. **[I]** inferred,
not measured. **[M]** from memory.

**This desktop is a stand-in, not a phone.** Nothing here was measured on the operator's phone;
every statement about a phone is [I]. CPU throttling is not calibrated to it, and nothing here
emulates a tile-based GPU, heat or throttling.

## How it was measured

- **Machine:** Windows 10, AMD Ryzen 9 3900X, NVIDIA GeForce RTX 4070 SUPER (driver
  32.0.16.2124), 144 Hz display. Renderer string, checked in every run:
  `ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 SUPER (0x00002783) Direct3D11 vs_5_0 ps_5_0, D3D11)`.
- **Browser:** Playwright 1.64.1 driving its cached Chromium 1248 (HeadlessChrome 156), headless,
  `--ignore-gpu-blocklist --use-angle=d3d11`, a fresh throwaway profile per run.
  `EXT_disjoint_timer_query_webgl2` is exposed [O].
- **Builds of the copy:** the production build (what was measured), served gzipped on a local
  port; the same commit unminified, only for the CPU and allocation profiles; the dev harness
  built for production with a `refl=0` switch added in the copy, only for the per-layer runs.
- **Views:** **P** = 448 x 998 CSS pixels at device pixel ratio 3 with mobile and touch
  emulation (the page sees a coarse pointer and ratio 3 [O]). **D** = 1920 x 1080 at ratio 1.
  Size sweep at ratio 1: 960 x 540, 1280 x 720, 2560 x 1440, 3840 x 2160.
- **Runs:** the automatic tour, the first 5 s skipped. Every timing was taken three times and is
  given as the median of the run medians with its range. CPU load was about 1% before the batch.
- **Counting:** the WebGL2 context was wrapped from an init script. Triangles are counted by
  primitive mode times instances. GPU time is a `TIME_ELAPSED` query started at every draw
  framebuffer bind and ended at the next bind or the end of the frame callback.

## How a tier is chosen [C]

- `?q=low|medium|high` in the address wins; otherwise the tier stored from the menu.
- First run, coarse pointer (a phone): Medium if `deviceMemory >= 8` and
  `hardwareConcurrency >= 8` (a missing value counts as 8), else Low. Otherwise: Low if memory or
  cores are 4 or fewer, High if both are 8 or more, else Medium. A boot that never reached its
  fourth frame steps down one tier and remembers it.
- A Pixel 9 Pro XL has 8 cores and 16 GB [M], so it gets Medium [I], which matches the operator's
  report. Medium caps the pixel ratio at 1.5, so its buffer is 672 x 1497: 1.01 megapixels, a
  quarter of the 1344 x 2992 panel [C; O in view P].

## 1. What a frame is made of [O]

Ten seconds of tour, three runs. Every counter was identical in every frame and every run.

| View | Tier | Buffer | Scale | Draws | Instances | Triangles | Programs | Program switches | Uniform calls | Buffer or texture uploads |
|---|---|---|---|---|---|---|---|---|---|---|
| P | low | 380 x 848 | 0.85 | 39 | 57,780 | 846,287 | 23 | 23 | 131 | none |
| P | medium | 672 x 1497 | 1.0 | 60 | 134,396 | 2,106,429 | 25 | 41 | 193 | none |
| P | high | 896 x 1996 | 1.0 | 60 | 195,174 | 2,992,207 | 25 | 41 | 193 | none |
| D | low | 1632 x 918 | 0.85 | 39 | 57,780 | 846,287 | 23 | 23 | 131 | none |
| D | medium | 1920 x 1080 | 1.0 | 60 | 134,396 | 2,106,429 | 25 | 41 | 193 | none |
| D | high | 1920 x 1080 | 1.0 | 60 | 195,174 | 2,992,207 | 25 | 41 | 193 | none |

The whole city is drawn every frame; nothing is culled. Medium and High generate the mirror
target's mipmaps once a frame.

Passes of one frame, P at medium:

| Pass | Target | Format | What |
|---|---|---|---|
| Mirror | 336 x 748 | RGBA16F with 24-bit depth | 19 draws, 59,149 instances, 1,019,656 triangles; mipmapped afterwards |
| Scene | 672 x 1497 | RGBA16F with 24-bit depth | 26 draws, 75,232 instances, 1,086,758 triangles |
| Bloom luminance | 672 x 1497 | RGBA16F | full size |
| Bloom down | 336 x 749 down to 6 x 12 | RGBA16F | 7 levels |
| Bloom up | 11 x 24 up to 336 x 749 | RGBA16F | 6 levels |
| Canvas | 672 x 1497 | default | one pass: chromatic aberration, bloom, grade |

High: the scene target is multisampled four times with a resolve blit; the mirror is 448 x 998.
Low: no mirror pass; 24 scene draws; an 8-level bloom chain.

## 2. Frame pacing [O, C]

Thirty seconds of tour, three runs, no wrapper. Every P and D case at 1x and 4x CPU: 144.0
frames a second, frame interval median 6.90 ms, 95th percentile 7.00, 99th 7.10. At 6x: 141 to
143.5 (one run had a 99th percentile of 13.9 ms). In every run the app drew exactly one frame per
display tick.

- The frame function draws on every tick with no cap [C], so a 120 Hz phone gets 120 frames a
  second [I].
- The adaptive scale aims at a 16.7 ms interval and steps down only when the smoothed interval
  stays above 19.2 ms (about 52 frames a second) for about a second [C]. It held its maximum in
  every run [O], and would at 60 or 120 Hz [I].
- It measures the frame interval, not GPU time, so a phone that keeps up while running hot is
  never told to do less [C, I].

## 3. Main-thread CPU per frame [O]

`Performance.getMetrics` deltas over 30 s divided by frames, three runs.

| Case | CPU slowed | Task ms per frame | Script ms per frame |
|---|---|---|---|
| P medium | 1x | 0.555 [0.533 to 0.604] | 0.414 |
| P medium | 4x | 2.346 [2.313 to 2.360] | 1.880 |
| P medium | 6x | 3.965 [3.886 to 4.777] | 3.141 |
| P high | 1x | 0.536 | 0.403 |
| P high | 4x | 2.318 | 1.856 |
| P high | 6x | 3.529 [3.467 to 4.234] | 2.854 |
| D medium | 1x | 0.510 | 0.391 |
| D high | 1x | 0.487 | 0.374 |
| P medium, sound on | 1x | 0.588 [0.562 to 0.600] | 0.435 |
| P medium, sound on | 4x | 2.586 [2.546 to 2.741] | 2.022 |

Layout is zero; style recalculation under 0.01 ms a frame.

CPU profile (unminified build, 10 s, one run per case), as a share of busy time: three.js's
renderer and uniform upload 45 to 56%; GL calls 12 to 16%; native time the profiler cannot
attribute 25 to 34%; engine and post glue 2 to 4%; the camera tour 0.5 to 1.9%; the
post-processing library 0.2 to 1.2%; audio scheduling 0.8 to 1.6% with sound on; the layers'
updates 0.2% or less; garbage collection 0.6% or less. App code is under 6%.

## 4. GPU cost [O]

### 4a. Per pass, on the tour

| Case | Vsync | Total ms | Mirror | Scene | Resolve | Post |
|---|---|---|---|---|---|---|
| P medium | on | 2.220 [2.207 to 2.350] | 0.957 | 1.173 | | about 0.09 |
| P high | on | 2.514 | 0.939 | 1.400 | 0.070 | about 0.10 |
| D medium | on | 2.478 | 0.829 | 1.518 | | about 0.13 |
| D high | on | 2.866 | 0.961 | 1.706 | 0.078 | about 0.12 |
| P medium | off | 1.517 | 0.625 | 0.817 | | about 0.08 |
| P high | off | 2.374 | 0.835 | 1.364 | 0.052 | about 0.12 |
| D medium | off | 2.162 | 0.654 | 1.372 | | about 0.14 |
| D high | off | 2.769 | 0.862 | 1.712 | 0.061 | about 0.13 |

With vsync on the GPU is mostly idle and lowers its clock, so the same pass reads 20 to 45%
higher than with vsync off. **R6 compares the two builds with vsync on, the way a display shows
them, and quotes the vsync-off figures beside them.**

### 4b. Against buffer size, High

| Buffer | Megapixels | Vsync on | Vsync off | Mirror (off) | Scene (off) |
|---|---|---|---|---|---|
| 960 x 540 | 0.52 | 2.479 | 1.963 | 0.835 | 1.054 |
| 1280 x 720 | 0.92 | 2.511 | 2.155 | 0.839 | 1.208 |
| 2560 x 1440 | 3.69 | 3.764 | 3.715 | 0.902 | 2.441 |
| 3840 x 2160 | 8.29 | 6.716 | 6.612 | 1.068 | 4.607 |

Least-squares fit of `ms = a + b x megapixels`, vsync off, 18 runs: whole frame a = 1.512,
b = 0.609 (r squared 0.995); mirror 0.802 and 0.031; scene 0.725 and 0.465; post about 0 and
0.108. With vsync on the frame fit is 1.834 and 0.569.

### 4c. Per layer (dev harness, P medium, vsync off)

Street view at 2 m and a high view at 650 m. Runs agree within 1% except one street-life run
(1.09 ms against 0.54 in the other two).

| Layer | Mirror ms | Scene ms (street / high) | Triangles (mirror + scene) |
|---|---|---|---|
| sky | 0.033 | 0.080 / 0.065 | 12 + 12 |
| ground | 0.042 / 0.014 | 0.126 / 0.164 | 99 k + 101 k |
| buildings | 0.18 | 0.431 / 0.308 | 187 k + 187 k |
| street life | 0.175 | 0.300 / 0.267 | 397 k + 460 k |
| air traffic | 0.078 | 0.137 | 308 k + 308 k |
| beams | 0.014 | 0.016 / 0.027 | 2 k + 5 k |
| holograms | 0.032 | 0.024 | 26 k + 26 k |

All layers: 1.486 ms (street) and 1.405 ms (high). With the mirror off: 0.882 and 0.815. With
post bypassed: 0.836 and 0.770; post alone is about 0.06 ms.

## 5. Overdraw [O]

Every fragment shader was rewritten to add 1 per fragment after its own `main` (discards still
apply), to one channel for draws made with blending off and to another for draws made with
blending on, with additive blending forced and the depth test left as the app set it; each pass
was read back as floats. P medium.

| View | Opaque fragments per pixel, mean | 90th / 99th percentile / max | Blended, mean | Blended where present | Blended coverage |
|---|---|---|---|---|---|
| street | 3.27 | 8 / 19 / 37 | 0.83 | 1.69 | 49% |
| canyon | 3.85 | 8 / 16 / 28 | 0.20 | 1.61 | 12% |
| skyline | 2.40 | 6 / 11 / 18 | 0.37 | 1.17 | 31% |
| tour, 7 samples | 2.61 to 3.86 | 6 to 8 / 11 to 16 / 17 to 26 | 0.21 to 0.33 | 1.4 to 1.7 | 13 to 22% |
| mirror pass | 1.6 to 3.1 | | | | |
| street, depth test off | 4.42 | | 1.08 | | |
| skyline, depth test off | 3.94 | | 0.61 | | |

The draw order defeats most of the depth test: with it on, only 26 to 39% of the opaque fragments
that would be drawn without it are rejected. The overdraw is concentrated in the distant skyline
band and on near facades. The ground is drawn with blending on.

## 6. Audio [O]

A real click on ENTER, then each station for 5 s of settling and 20 s measured; three runs,
node rates agreeing within 2%.

| Station | Audio nodes created per second | Source nodes started, not ended | Audio thread load, median / max |
|---|---|---|---|
| Sunset (from the start) | 92 to 93 | 28 to 38 | 0.10 to 0.11 / up to 0.175 |
| Obsidian | 171.5 | 50 to 60 | 0.11 to 0.12 |
| Velvet | 66.3 | about 50 | 0.11 to 0.13 / up to 0.198 |
| Starport | 180 | 47 to 54 | 0.12 |
| Plaza | 42.3 | about 22 | 0.08 to 0.09 |
| Sunset (later in its song) | 115 | 25 | 0.11 to 0.13 / up to 0.209 |

The load is the share of its render time the audio thread uses, from the CDP `WebAudio` domain's
realtime data (`AudioContext.renderCapacity` is not exposed in this Chromium). The context ran at
48 kHz. Nodes made are mostly gain, oscillator, biquad and stereo panner.

Each mixer, built at start and again on every station change while the old one fades [C]: one
dynamics compressor; two or three wave shapers with 4097-point curves; **two stereo convolvers**
(a hall of 1.9 to 3.8 s and a 0.3 s room); four or five delays. Sound adds 0.03 ms a frame to the
main thread at 1x (within noise) and 0.24 ms at 4x.

## 7. Memory and garbage [O]

The heap is a sawtooth with a flat trend, rising at 1.6 to 1.7 MB a second: about 11.5 KB
allocated per frame, sound on or off. By the sampling heap profiler, 73% of it is inside three.js
(uniform setters, the render list and its sort), 10% in the camera tour, 3% in the
post-processing library, 2.5% in the engine. Garbage collection takes 0.1 to 0.6% of busy time
on this machine.

## 8. Start-up [O]

Fresh profile per run (cold HTTP and shader caches).

| Case | CPU slowed | First canvas draw |
|---|---|---|
| P medium | 1x | 1809 ms [1774 to 1812] |
| P medium | 4x | 2491 ms [2449 to 2618] |
| D high | 1x | 1787 ms [1767 to 1793] |
| D high | 4x | 3115 ms [2610 to 3116] (runs disagree) |

Eleven files, 980,538 bytes raw, 278.8 KB gzipped at level 9. 23 to 25 programs are linked at
start.

## 9. Where the cost is

**GPU (heat), most important first:**

1. **No frame cap** [C, O]: 120 frames a second on the phone's screen [I]. Capping at 60 halves
   every per-second cost [I].
2. **2.1 million triangles and 134,000 instances every frame, nothing culled** [O]: about 253
   million triangles a second at 120 Hz [I]. On this GPU about 1.5 ms a frame does not depend on
   resolution [O]. A tile-based GPU has to bin all of it before shading [M], so this is likely
   the largest cost on the phone [I].
3. **The mirror pass redraws the city**: 40% of GPU time, almost all of it geometry; without it
   half the triangles go [O].
4. **Scene fill**: 0.47 ms per megapixel [O]. Buildings cost most per pixel, then street life
   [O]. Opaque overdraw is 2.4 to 3.9 per pixel because the draw order defeats the depth test [O].
5. **Post** is 0.06 to 0.14 ms here [O], but its eighteen or so render-target switches a frame
   into half-float targets likely cost a tile-based GPU more [M, I].
6. **MSAA** is on High only [C].

**CPU:**

1. **Main thread**: 0.55 ms a frame here, 2.3 at 4x and 4.0 at 6x [O]; at 120 Hz that would be
   8%, 28% and 48% of a core [I]. Three.js and the GL calls dominate; app code is under 6% [O].
   The browser's GPU process was not measured.
2. **Allocation**: about 11.5 KB a frame [O], which means regular minor collections on a phone [I].
3. **Audio**: 42 to 180 nodes a second and two convolvers per mixer [O]; the audio thread is at 8
   to 13% of its budget here (21% at peak) [O], likely several times that on the phone [I].
4. **Start-up** is a one-time 1.8 to 3.1 s [O].

## 10. Not measured

The phone itself; GPU energy and temperature; per-draw GPU cost; the browser's GPU process;
absolute audio-thread CPU time; a breakdown of the 1.5 s between `load` and the first frame.

## 11. Repeating it

The scripts are in the build's ignored scratch folder `.tmp/perf-baseline/` (a generic WebGL
wrapper, an audio wrapper, and runners for frame composition, GPU, CPU, allocation, overdraw,
audio and start-up, each taking the page's URL). Task T01 tidies them into `tools/ref/measure/`
behind `npm run measure`. They work on a `file://` URL; the page should set a ready flag; the
wrappers are test-only and never ship.
