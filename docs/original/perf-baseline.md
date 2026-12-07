# What the original costs per frame

Measured on 2026-12-06 on the build machine (Windows 10, Ryzen 9 3900X, RTX 4070 SUPER, 144 Hz
display), on a scratch copy of the original's production build at commit `9e8f90c`, served
locally and opened in Playwright's Chromium 156 with `--ignore-gpu-blocklist --use-angle=d3d11`
(renderer string: ANGLE, NVIDIA GeForce RTX 4070 SUPER, Direct3D11). The automatic tour, the
first five seconds skipped, three runs of each case. The WebGL context was wrapped from an init
script to count calls and to time each pass with `EXT_disjoint_timer_query_webgl2`.

**State of this file: first part.** Frame composition and GPU time are below. Main-thread CPU
time, the audio graph, overdraw, memory and start-up are being measured by the same run and are
added when it finishes; until then requirement R6's rows (c) and (d) have no baseline figure.

This desktop is a stand-in, not a phone. Its GPU is roughly twenty times faster than the
operator's Pixel 9 Pro XL and never throttles. The ratios between cases, and between the original
and the rebuild measured the same way, are what these numbers are for.

## 1. What a frame is made of

Views: **P** is the phone in portrait (448 x 998 CSS pixels at a device pixel ratio of 3, touch
and mobile emulation); **D** is a desktop at 1920 x 1080, ratio 1. Every count was identical in
all three runs.

| View, tier | Drawing buffer | Render scale | Draw calls | Instances | Triangles | Programs | Uniform calls | Buffer uploads |
|---|---|---|---|---|---|---|---|---|
| P, low | 380 x 848 | 0.85 | 39 | 57,780 | 846,287 | 23 | 131 | 0 |
| P, medium | 672 x 1497 | 1 | 60 | 134,396 | 2,106,429 | 25 | 193 | 0 |
| P, high | 896 x 1996 | 1 | 60 | | 2,992,207 | | 193 | 0 |
| D, low | 1632 x 918 | 0.85 | 39 | 57,780 | 846,287 | 23 | 131 | 0 |
| D, medium | 1920 x 1080 | 1 | 60 | 134,396 | 2,106,429 | 25 | 193 | 0 |
| D, high | 1920 x 1080 | 1 | 60 | | 2,992,207 | | 193 | 0 |

The triangle count does not depend on the view: every instance is submitted every frame.

Passes of one frame, P at medium, in order:

| Pass | Target | Format | Draws | Triangles |
|---|---|---|---|---|
| Mirror | 336 x 748 | RGBA16F with depth | 19 | 1,019,656 |
| Scene | 672 x 1497 | RGBA16F with depth | 26 | 1,086,758 |
| Bloom and effects | 672 x 1497 down to 6 x 12 and back, 14 targets | RGBA16F | 14 | 14 |
| To the canvas | 672 x 1497 | canvas | 1 | 1 |

At low there is no mirror pass: 24 draws and 846,272 triangles in the scene pass, then the same
post chain. At high the scene pass is multisampled and resolved (one more target).

## 2. Frame pacing

With vsync on, the frame interval was 6.94 ms (mean; median 6.9, 99th percentile 7.1) in every
case: the page drew on every tick of this machine's 144 Hz display. Nothing limited it to 60.

## 3. GPU time

Timer queries, one per pass, median over frames, then the median of three runs with their range.

| View, tier | Buffer | GPU ms per frame | Mirror | Scene | Post and canvas |
|---|---|---|---|---|---|
| P, medium | 672 x 1497 | 2.22 [2.21 to 2.35] | 0.96 | 1.17 | 0.08 |
| P, high | 896 x 1996 | 2.51 [2.51 to 2.52] | 0.94 | 1.40 | 0.17 |
| D, medium | 1920 x 1080 | 2.48 [2.48 to 2.48] | 0.83 | 1.52 | 0.13 |
| D, high | 1920 x 1080 | 2.87 [2.86 to 2.87] | 0.96 | 1.71 | 0.20 |

The same at high across buffer sizes:

| Buffer | Megapixels | GPU ms per frame |
|---|---|---|
| 960 x 540 | 0.52 | 2.48 [2.47 to 2.49] |
| 1280 x 720 | 0.92 | 2.51 [2.51 to 2.51] |
| 2560 x 1440 | 3.69 | 3.76 [3.76 to 3.78] |
| 3840 x 2160 | 8.29 | 6.72 [6.63 to 6.73] |

A straight line through these is about 2.2 ms plus 0.54 ms per megapixel. With vsync off the
figures were lower at small buffers (1.52 ms for P at medium, 1.96 ms at 960 x 540) and the same
at large ones (6.61 ms at 3840 x 2160), which suggests part of the fixed cost under vsync is the
GPU idling between frames at a lower clock; the conclusion does not change.

## 4. Where the cost is

Observed:

- At the phone's buffer size the frame's GPU time hardly depends on resolution. Going from 0.5
  to 0.9 megapixels changed it by 1%; the mirror pass, at a quarter of the scene's pixels, costs
  80% as much as the scene pass. What the two passes share is their triangle count (about a
  million each).
- The page renders at the display's rate.
- Post-processing is fifteen full-screen passes but only 4 to 7% of the GPU time on this desktop.

Inferred, not measured:

- On a phone GPU the geometry load (2.1 million triangles a frame at medium, 250 million a
  second at 120 Hz) is the main cost, and the original's automatic resolution scale cannot relieve
  it.
- Half-float targets at every level of the post chain cost a phone more in memory bandwidth than
  they cost here.

## 5. How to repeat it

The scripts are kept in `tools/ref/` (task T01); `npm run measure` runs them against any page.
