---
id: T03-post
title: Bloom, grade and the targets
status: done
depends_on: [T00]
owns: [src/post/**, tests/post/**, plans/T03-post.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, src/gl.ts, src/engine.ts, docs/original/picture.md]
budget: 2400
updated: 2026-12-07
---

# T03: bloom, grade and the targets

## 1. Purpose

The frame glows the way the original's does: neon blooms wide without bleaching to white, the tone
curve keeps colour in the highlights, there is a little chromatic aberration and a vignette, and
the optional CRT look is in the menu. On a phone the same result comes from far fewer and smaller
passes than the original's library runs.

## 2. Context and orientation

- Design: `architecture.md` §3.7 (look), §3.8 (frame pipeline and the per-tier pass table), §4.2
  (uniform block `F`), §4.3 (reserved names), §5.2 (tiers), §5.5 (robustness: a float target that
  cannot be made falls back to 8 bits). Way of working: `AGENTS.md`, especially "Raw WebGL2" and
  "GLSL ES 3.00".
- What the original does, exactly: `docs/original/picture.md` §1.3 passes 2 to 4 (bloom, the merged
  effect pass, the grade step by step) and §0 item 9. The source behind it (read-only):
  `C:\highsierralabs\Synthwave_City\src\post\grade.ts` (the grade shader, lines 20 to 79),
  `src\post\index.ts` (the numbers in `POST_TUNING`, lines 12 to 20; CRT pitch, line 71; grain seed,
  line 81). The bloom is the pmndrs library's `BloomEffect` with `mipmapBlur`; its filters are
  described in picture.md §1.3 with line numbers in the library build.
- The model for writing this in the flat, packer-friendly style: the earlier build's
  `C:\highsierralabs\Synthwave_City_html\src\post\index.ts` and `post.glsl` (one program for every
  pass, `X0.x` picks the pass, levels resized in `onResize`, in-place additive upsampling, the NaN
  guard by exponent bits) and its plan `plans/T09-post.md` (section 9: `clamp(NaN)` is not 0 on
  ANGLE D3D11; a compiler folds `z / z`, so a real NaN must come from bits). Its tone curve and peak
  keyed bloom are **not** the original's and are not copied.
- Terms. *Scene target*: the engine's float colour target the main pass draws into (resolved from
  4x MSAA at High). *Mirror target*: the engine's target for the mirror pass, read by the ground.
  *Level i*: the bloom target at 1/2^i of the scene size, i = 1 first. *Format A*: `RGBA16F`
  (64 bits a pixel). *Format B*: `R11F_G11F_B10F` (32 bits a pixel, no alpha, no sign, 6/6/5-bit
  mantissas). "A 32-bit float format" in §3.8 is read as format B: `RGBA32F` is 128 bits a pixel and
  is not filterable on most phones without `OES_texture_float_linear` [M]. Both A and B are
  renderable under `EXT_color_buffer_float` and filterable in core WebGL2 [M].
- The original's chain in one paragraph (picture.md §1.3): luminance pass at full size keeping
  `c * smoothstep(0.82, 1.12, luma(c))`; 7 downsamples to 1/2 ... 1/128, each the 13-tap filter (4
  inner taps 0.125, 9 outer 0.05556); 6 upsamples back to 1/2, each a 9-tap tent (0.25, 0.125,
  0.0625) mixed `mix(down_i, up, 0.78)`; then one pass: chromatic aberration on the scene, bloom
  `x1.15` screen-blended (`c = a + b - min(a*b, 1)`), the grade, linear to sRGB (the exact piecewise
  curve), and about half an 8-bit level of dither [M: three's `dithering`]. 15 full-screen draws and
  a full-size half-float intermediate.
- Facts a newcomer will trip on: the sRGB encode must be the exact piecewise curve, not `pow(1/2.2)`
  (at the sunset zenith, linear 0.0018, they give 6 and 14 of 255); the vignette is applied **before**
  the tone curve; the grain hash is the classic `fract(p * 0.1031)` one, not the integer hash;
  luminance, not the peak channel, keys the bloom (the buildings balance palette luminance for it,
  picture.md §3.3 `sb_even`).

## 3. Scope

Owned: `src/post/**`.

Features answered for: the post chain of `docs/original/picture.md` §1.3 to §1.6: the bloom's
character (it keys at luminance 0.82 with 0.3 of smoothing, seven levels, radius 0.78, intensity
1.15, screen blend), the tone curve and grade formula, chromatic aberration, vignette, the CRT
look (scanlines and grille sized in CSS pixels, grain), and the upscale from the render scale to
the canvas.

Decided here, with pictures and measurements: the bloom chain per tier (it starts at half size;
how many levels each tier keeps), and the colour format of the scene, mirror and bloom targets
per tier (design §3.8: a 32-bit float format on phones if dark gradients do not band, half float
otherwise).

Non-goals: the mirror pass itself (the engine draws it; the ground reads it), the governor.

Optional, first to go, in order: CRT grain (`FEAT_GRAIN`); chromatic aberration (`FEAT_CA`); the
CRT look as a whole (`FEAT_CRT`).

## 4. Interfaces

Consumed (all T00's; the plan names what it needs, `src/contracts.ts` and the stubs have the text):

- `src/engine.ts`: `setPost(fn)`, called once per frame after the main pass with the resolved scene
  texture; `onResize(fn)`, which must also fire when the tier changes (targets are reallocated);
  read-only `sceneW`, `sceneH`, `tier`, `time`.
- `src/gl.ts`: `prog`, `target`, `bindTarget` (null = canvas), `bindTex`, `state` (a full-screen
  replace mode and an additive mode), `tri()` (the full-screen triangle).
- `src/common.glsl`: block `F` and a full-screen-triangle vertex helper.
- `F` slots: mood exposure; the vector holding glow, wetness, CRT amount, reduced motion; target
  size with tier. Samplers: the level being read on `T0` (unit 0, "pass input"), the scene on `T5`
  for every pass. Per-program uniform `X0` (pass kind, gain, CRT pitch, grain seed), looked up once
  in `init`.
- `src/contracts.ts`: `FEAT_GRAIN`, `FEAT_CA`, `FEAT_CRT`, `DEV`.

**As built by T00 (checked 2026-12-06; the files win, Decision log):** `setPost`, `onResize`
(called after the engine reallocates its own targets, on window, tier and scale changes), `tier`,
`time`, `frames` in `engine.ts`; `prog`, `target(w, h, depth, old, format)`, `bindTarget`,
`bindTex`, `state(FULL | FULL_ADD)`, `tri()`, `floatTex` in `gl.ts`; `screen()` and `luma()` in
`common.glsl`. Exposure is `uLevel.y` (`F[U_LEVEL + 1]`), the CRT amount `uLook.y`
(`F[U_LOOK + 1]`); `uRes.xy` still holds the scene size when post runs (the main pass is the last
to upload F). The switches are in `src/features.ts`, decided at bundle time in GLSL. The format
table is `FORMATS` in `contracts.ts` (`Uint16Array`, row = tier, columns `FMT_SCENE`,
`FMT_MIRROR`, `FMT_BLOOM`, all RGBA16F by default); the engine reads it when it allocates. The
canvas's drawing buffer is the scene size (T00 did (2)). `devBlit` exists but clamps and gamma
encodes (it is the harness's display blit), so it cannot carry an HDR card: the card is drawn by a
DEV-only program of this task's own (`src/post/card.glsl`). `shot.mjs` takes `--param k=v`
(repeatable), not `--extra`, and `--off FEAT_X`; "no layer" is `--layers post` alone. The grain
seed comes from `uTime.x` in the shader (`floor(t * 60) mod 251`), so no `X0.w` and no CPU work,
and frozen frames are repeatable for `verify`.

Provided: `init()` (the stub's signature), which compiles one program, sizes the levels in its
resize callback and registers the post function; and the per-tier target formats (below).

Needs from T00 (also in the final report): (1) a writable per-tier format table, three tiers by
three targets (scene, mirror, bloom), that the engine reads whenever it allocates targets and that
post's `init` may set; T00 fills it with format A; (2) the canvas drawing buffer sized to the scene
(render scale applied), so the browser's compositor does the upscale and the final pass shades
scene-size pixels only; if T00 decides otherwise, the final pass samples with linear filtering and
the plan's pixel count changes; (3) a DEV-only `devBlit(texture)` in `engine.ts` that draws a
texture into the current target (T00's `engine.glsl` already has the blit), for the test card;
(4) `shot.mjs` passes extra harness URL parameters (`--extra card=1,fmt=b`), and `size` can build
with a switch off (`--off FEAT_CA`); (5) every feature switch above in `contracts.ts`.

Cross-task note: with `FEAT_CRT` off the menu's Screen row has nothing to set; T13 hides it.

## 5. Plan of work

**M1. The test card and the reference, before any chain.** Goal: a way to judge post against the
original's formulas with no layer present. Work: in `src/post/card.ts`, inside `if (DEV)`, build a
`Float32Array` card (1024 x 512) and, when the harness URL has `card=1`, register an opaque layer
that `devBlit`s it into the scene target. Card contents: patches of each palette colour (picture.md
§2.3) at 0.05, 0.3, 1, 2, 4 and 10 on a dark indigo ground of 0.01; 1-pixel and 3-pixel lines at 2
and 6; a NaN patch and a +Inf patch (`NaN` and `Infinity` written into the array); the three moods'
sky gradients (skyTop to skyMid to skyHorizon, picture.md §2.4) as 512-pixel ramps; a linear ramp
0 to 0.02. Then write `.tmp/T03/ref.mjs`, a Node script that computes the original's chain on the
same card in float (luminance pass, 7 levels, 13-tap and 9-tap filters, radius mix, CA, screen
blend, the grade of `grade.ts` with grain off, exact sRGB) and writes a reference PNG. Proof: the
card shot with `--post 0` shows every patch; `ref.mjs` writes `.tmp/T03/ref-card.png` and its
patch-centre values match a hand calculation of the tone curve for three patches.

**M2. The format experiment (riskiest).** Goal: a format per target per tier, from evidence. Work:
with a minimal final pass (grade only, no bloom yet) and the format table settable in DEV from
`fmt=a|b`, shoot the card and later the real sky in both formats, with grain and dither off (DEV
flag `grain=0`), on the GPU and with `--mode software`. Measure on the 8-bit output: along each
gradient ramp, the number of neighbouring-pixel steps larger than one level, and the number of
distinct levels; the maximum and mean difference between A and B per region; crops of the darkest
stretch enlarged 4x and levels stretched x8, opened and looked at. **Rule:** a target uses format B
on a tier when, on both renderers, B adds no step larger than one level, keeps at least 90% of A's
distinct levels on every ramp, differs from A by at most 2 levels (max) in the gradients and 1
level (mean) on the bloom patches and halos, and shows no hue banding in the crops; otherwise A.
High keeps A for the scene regardless (desktop bandwidth is not the limit); the mirror and bloom
targets are judged on their own (they hold blurred, mostly bright light). Repeat the gradient check
on the real sky (`--layers sky --view away --mood 1`, the darkest) once T04 lands, and with MSAA at
`--q 2`. Proof: a table of the numbers in section 10, and the format table set in `init`.

**M3. The bloom chain.** Goal: the original's halo from half size. Work: one program, `X0.x` picks
the pass. Down pass 1 reads the scene (`T5`) with the original's 13-tap filter at level-1 texel
spacing, applying the NaN guard and `c * smoothstep(0.82, 1.12, luma(c))` to each tap; down passes
2 to L read `T0` with the same 13 taps, no threshold. Up passes go from level L-1 to 1 **in place**
with `state` additive: the up pass into level i draws `X0.y * tent(level i+1)`, where the tent is 4
bilinear taps at (+-0.5, +-0.5) source texels (the original's 3x3 tent exactly at texel centres).
With gain 0.78/0.22 for the first up pass and 0.78 for the rest, level 1 ends as the original's
top level divided by 0.22, so the final pass reads it times 0.22 x 1.15. Levels: High 7 (1/2 to
1/128, as the original), Medium 6, Low 5, then decided by picture: shoot the card's 10-patch and
`--view sun` with 7, 6 and 5; keep the fewest whose final frame differs from 7 levels by at most
1.5 levels mean in a 400 x 400 crop round the brightest patch and whose halo radius, read from the
radial profile, is within 10%. Proof: the radial profiles of the 2, 4 and 10 patches against
`ref.mjs`'s within 2 levels at every radius; numbers in section 10.

**M4. The final pass.** Goal: the original's effect pass. Work, in this order per pixel: scene with
the NaN guard; chromatic aberration (`FEAT_CA`): `d = max(distance(uv, 0.5) * 2 - 0.2, 0)`, R from
`mix(uv, uv + shift, d)`, B from `mix(uv, uv - shift, d)`, `shift = (0.0011, 0.00066) * (1, aspect)`
as picture.md §1.3 reads it; bloom from level 1, screen-blended; exposure; vignette
`1 - 0.42 * smoothstep(0.08, 0.62, dot(q, q))`; the neon curve with hold 0.45 and the over-range fix
(`grade.ts:26-34`); mid contrast 0.18; CRT (`FEAT_CRT`, only when the CRT amount is above 0) with
pitch `max(3, 3 * bufferPx / cssPx)` computed on the CPU in the resize callback; grain
(`FEAT_GRAIN`) `(hash(px + seed * 61) - 0.5) * 0.035 * (0.02 + dot(c, 1/3))` with
`seed = (frame mod 251) / 251` taken from `floor(time * 60)`; exact sRGB; dither of half a level
(kept when `FEAT_GRAIN` is off); alpha 1. Proof: with bloom off (DEV `bloom=0`) every card patch
centre equals `ref.mjs` within 1 level; with bloom on, the whole card within 2 levels mean.

**M5. Real layers and cut points.** Goal: post judged on the city, and each switch a real cut.
Work: as T04 and T05 land, compare views (section 6); build with each switch off and measure what
it saves. Proof: pictures looked at and recorded; `npm run size -- post` with each `--off`.

## 6. Validation and acceptance

Commands (T00 creates them; flags as section 4 asks):

```
node scripts/shot.mjs --layers post --param card=1 --param raw=1 --size 1024x512 --q 1 --out shots/T03/card_raw.png
node scripts/shot.mjs --layers post --param card=1 --size 1024x512 --q 1 --out shots/T03/card.png
node scripts/shot.mjs --layers post --param card=1 --off FEAT_GRAIN --size 1024x512 --q 2 --out shots/T03/card_nograin.png
node tests/post/ref.mjs --variant build --levels 7 --out .tmp/T03/ref-card.png --gpu shots/T03/card_nograin.png
node scripts/shot.mjs --layers post --param card=1 --param fmt=bbb --off FEAT_GRAIN --size 1024x512 --q 1 --mode software --out shots/T03/fmt_bbb_software.png
node .tmp/T03/formats.mjs          # after the eight fmt_* shots (aaa baa aab bbb, gpu and software)
npm run compare -- --view sun --layers sky
npm run size -- post
npm run check:task -- T03
```

(Corrected 2026-12-06 to the harness as built: `--param` for harness parameters, `--layers post`
for "no layer", the card at 1024 x 512 so a card texel is a scene pixel; `ref.mjs` lives in
`tests/post/` so it is kept.) Each shot must print a renderer string naming the NVIDIA GPU (or SwiftShader for `--mode
software`), no console error, no shader warning, 0.0% transparent pixels.

What must be visible: on the card, 0.05 and 0.3 patches with no halo; 2 with a clear halo in its
own colour; 10 near white in the core with a wide coloured halo; magenta stays magenta and violet
stays violet at 2 and 4; the NaN and Inf patches dark and **nothing around them changed** (black
pixels outside the patch: 0; show the guard failing once with it removed: a black block). With
sky and ground: the sun's L3 core burns white with an orange halo and visible stripes (the original
chose this curve because ACES bleached the stripes), and the brownish tint above the sun that the
original kept (picture.md §3.1, note under the table). Compare against the original's named views
`sun`, `away` and `street`, and `top` once buildings land.

| Feature | End state |
|---|---|
| Bloom key (luminance 0.82, smoothing 0.3) | kept: per scene texel, exactly the original's sums (36 keyed fetches in the first down) |
| Bloom chain (levels per tier, radius 0.78, intensity 1.15, screen blend) | kept: 7 levels on every tier, from half size; model equals the original (max 0.00); GPU within 1.1 levels at every card patch centre, mean 0.34 |
| Tone curve (neon, hold 0.45, over-range fix) and mid contrast | kept: GPU equals the reference within 1.0 level at every patch centre with bloom off |
| Exposure per mood | kept: `uLevel.y` (1.0, 1.1, 0.92) |
| Vignette 0.42 before the curve | kept |
| Chromatic aberration (`FEAT_CA`) | kept: the original's fixed diagonal shift, 2 extra reads |
| CRT scanlines, grille, give-back, corners (`FEAT_CRT`) | kept: period measured 3 px at ratio 1, 6 px at ratio 2 (3 CSS px) |
| Grain (`FEAT_GRAIN`) and dither | kept: seed per 60th of a second from `uTime` (the original: per frame); dither +-0.5 level as three's |
| Exact sRGB output, alpha 1 | kept: piecewise curve; 0.0% transparent in every shot |
| Upscale to the canvas | kept: the compositor scales the scene-size drawing buffer (T00) |

Bytes: `npm run size -- post` at most 2,400, and the saving of each switch recorded.

Frame cost, counted from the shaders, not timed (timings are T14's). Planned: draws `2L` by tier,
about 10 reads per scene pixel. **Measured (2026-12-06):** 14 full-screen draws on every tier (7
down, 6 up, 1 final; 13 of them at half size or smaller) against the original's 15 (2 of them full
size). Reads per scene pixel: first down 36 point fetches at 1/4 = 9.0; downs 2 to 7, 13 bilinear
at 1/16 + 1/64 + ... = 1.08; ups, 9 bilinear at 1/4 + 1/16 + ... = 3.0 (plus the blend's
read of the destination); final 4 (scene, 2 for aberration, bloom): **about 17.1**, against the
original's about 12.7 (key 1, first down 3.25, deeper downs 1.08, ups 10 x 1/3 = 3.33, final 4).
Memory traffic is lower all the same: no full-size intermediate (the original writes and reads a
full-size RGBA16F key target, 16 bytes a pixel), and the 36 fetches of the first down are
neighbouring texels shared by neighbouring pixels. Targets: scene RGBA16F (unchanged), mirror
R11F_G11F_B10F on Medium and High (half the bytes), 7 bloom levels RGBA16F totalling a third of
the scene's pixels. `shot.mjs` does not count post's draws (they run after the main pass).

Human checks: the operator's eye on the glow and the sun at the phone checkpoint (§6.3).

## 7. Idempotence and recovery

Every shot and `ref.mjs` run is safe to repeat; outputs go to `shots/T03/` and `.tmp/T03/`. The
format table defaults to format A, so deleting the M2 decision returns the safe state. Nothing
outside `src/post/` and this plan is written.

## 8. Progress

- [x] 2026-12-06 Sections 2 and 4 checked against T00's files and amended (section 4, "As built").
- [x] 2026-12-06 M1: `src/post/carddata.ts` (the card), `card.ts` + `card.glsl` (DEV layer,
  `card=1`), `tests/post/ref.mjs` (the original's chain in Node, and this build's), unit test
  `tests/post/grade.test.mjs` (tone curve and grade against hand calculations; 2 of its 5 cases
  failed once on hand-calculation slips, then were corrected and pass). `card_raw.png` shows every
  patch, the four lines, the NaN patch black and the Inf patch white.
- [x] 2026-12-06 M3 (done before M2, the format test needs the chain): one program, 7 downs, 6
  in-place additive ups, final. With bloom off (`bloom=0`) the GPU card equals `ref.mjs` within
  1.0 level at every patch centre; with bloom on (High, MSAA, 7 levels, grain off) within 1.1 at
  every patch centre, whole card mean 0.34 levels, isolated patch radial profile within 0.13
  levels at every radius (dither is +-0.5 level). Levels: 7 on every tier (Decision log).
- [x] 2026-12-06 M2: formats decided (Decision log): scene A, bloom A, mirror B on Medium and High.
  Still owed: the gradient check on the real sky (`--layers sky --view away --mood 1`) when T04
  lands, and the mirror check on the real ground when T05 lands.
- [x] 2026-12-06 M4: the final pass as section 5 (CA, screen blend, exposure, vignette, neon curve,
  contrast, CRT, grain, exact sRGB, dither, alpha 1). Bytes after M2: `npm run size -- post` 1,800.
- [x] 2026-12-06 M4 checks: the guard shown failing once (guard removed: `clamp` maps NaN and Inf
  to the 4096 cap on D3D11 and half the card goes white, `shots/T03/card_noguard.png`; restored).
  With it: 0 black pixels within 24 px outside the NaN and Inf patches, on the GPU and SwiftShader.
  SwiftShader card (fmt aaa) against the reference: patch centres worst 1.0 level, mean 0.33,
  isolated profile within 0.04. CRT (`crt=0.7`, DEV): line period 3 px at ratio 1 and 6 px at
  ratio 2 (`.tmp/T03/pitch.mjs`). Grain: 3 frames 1/60 s apart change 56.6% of values, mean 0.75
  level.
- [x] 2026-12-06 M5 (the part that needs no other task): switch savings measured; `npm run verify`
  VERIFY OK with post among the layers (16 views, packed against unminified, 0 differing pixels);
  probe scene looked at near (`street`, Medium), far (`far`, Midnight) and from above (`top`,
  Miami, Low); the DEV card is absent from the product bundle (`.tmp/T03/ship.mjs`).
- [x] 2026-12-07 (orchestrator, from the fidelity pass: `plans/T15-fidelity-pass.md` and
  `docs/compare/README.md`) Done by T15. Real sky: the cheaper scene format fails this plan's rule
  on the GPU and on the software rasteriser at Medium and High (about 3,950 extra steps of more
  than one level, up to 3 levels), so the scene stays half float, as decided (D-17). Mirror on the
  real ground: the cheaper format differs by a mean of 0.21 to 0.24 levels, at most 4, with no
  banding, and holds. The `sun`, `away`, `street` and `top` pairs are described in the README.
  The item as first written: the M2 gradient check on the real sky (T04:
  `--layers sky,post --view away --mood 1`, A against `fmt=baa`, on both renderers, and at
  `--q 2`), the mirror check on the real ground (T05: `fmt=aba` against `aaa`), and
  `npm run compare -- --view sun|away|street|top` against the original (T01's tool does not exist
  yet; T04, T05 and T06 for the scenes). Then `status: done`.

- [x] 2026-12-06 (orchestrator, a small fix asked for by the start-up work, `plans/T00-foundation.md`
  section 11) `init` no longer looks up `X0` at once: the lookup waited for post's own link before
  any other layer had queued a program. It is now looked up at the first frame (`x0 ||= ...`).
  Measured by the start-up executor: about 110 to 190 ms sooner to the first frame, +10 bytes.
  `npm run check:task -- T03` PASS.

- [x] 2026-12-07 (review round 3, finding 10, DEV only) Post's DEV init wrote `Number(q.get('crt'))`
  into `S[S_CRT]` with no `crt` parameter, overwriting a CRT choice the app had restored (seen in
  `tests/app/e-review3.input.mjs`, a DEV app bundled with FEAT_CRT on: "S_CRT 0" after a stored
  0.7). Now only when `?crt=` is present; the check passes (S_CRT 0.7). The shipped file is
  byte-identical (same sha1 with and without the change).
- [x] 2026-12-07 (T14's serial window; `plans/T14-performance.md`, Decision log) **Post is three
  programs from the one file**: `#define MIRROR` the first down, no define the other downs and the
  ups (X0.x 1 or 2), `#define FAR` the final pass (`src/post/index.ts`, `src/post/post.glsl`). As
  one program every pass paid for the largest one's registers: `npm run measure` at the phone's
  viewport, Medium, on the RTX with the GPU kept busy (touch cap off, vsync off): frame 0.395 to
  0.233 ms (post 0.249 to 0.078, the original 0.07); final pass 0.118 to 0.012 ms; first down
  0.034 to 0.026; the 336 x 749 up 0.034 to
  0.009. As shipped (cap 60, vsync on) the frame went from 4.04 to about 2.7 ms. Packed file
  65,356 bytes before and after (level max). Pictures: `verify` OK; street view on the software
  rasteriser before and after, 0 of 1,440,000 pixels differ.

## 9. Surprises and discoveries

- 2026-12-06: **keying each bilinear tap of the first down, as this plan first said, loses the
  bloom of thin lines**: a tap at a 2:1 step averages a 2 x 2 block, so a 1-px line at 6 averages
  under the knee. Against the original on the card: max 112.8 levels, mean 0.97; the isolated
  ice-white 2 patch's profile off by 7.7 levels. At a 2:1 step the 13-tap filter is exactly a 6 x 6
  box of scene texels (0.05556 / 4 each) plus the central 4 x 4 (0.125 / 4 more), so the first
  down now fetches those 36 texels and keys each one: the same sums as the original's full-size
  luminance pass with no full-size pass (model: original 7 vs this build 7, mean 0.000, max 0.00).
  Exact for even scene sizes; for an odd size the 2X mapping drifts by up to half a scene texel
  across the frame.
- 2026-12-06: **both renderers here truncate (round toward zero) when writing R11F_G11F_B10F**
  [O: NVIDIA D3D11 and SwiftShader]. With the bloom levels in format B the card is darker by 1.0
  to 1.6 levels on average (max 7) where the Node model with round-to-nearest predicted 0.07 to
  0.09; a round-toward-zero model matches the GPU picture to 0.34 mean (the dither). The in-place
  additive ups truncate once per pass, so the loss adds up.
- 2026-12-06: R11F_G11F_B10F renders, blends additively and builds mipmaps without error on both
  renderers (EXT_color_buffer_float), as used for the mirror target.
- 2026-12-06: the scene in format B adds steps over one level in the **blue** channel of every
  mood's sky ramp (5-bit mantissa): 6 (sunset), 6 to 8 (midnight), 22 to 25 (miami) columns with
  steps up to 1.6 levels, on the GPU, SwiftShader and the model alike.

## 10. Decision log

- 2026-12-06 (planner): "a 32-bit float format" read as `R11F_G11F_B10F`; to be confirmed by M2.
- 2026-12-06 (planner): bloom keyed on luminance as the original, not on the peak channel as the
  earlier build: fidelity, and the buildings balance luminance for it.
- 2026-12-06 (planner): in-place additive upsampling with per-pass gains, so no second set of
  targets and no `down_i` read in the up pass.
- 2026-12-06 (executor): plan amended to the harness and helper as built (section 4): no `devBlit`
  card (it clamps), a DEV card program in `src/post/card.glsl` instead, dropped from the shipped
  file with its import; `--param`, not `--extra`; the grain seed from `uTime.x` in the shader, not
  from `X0.w` (repeatable frozen frames for `verify`, no CPU work); the CRT pitch from
  `h / innerHeight` (the canvas fills the window in the product and the harness), avoiding a cast
  of `gl.canvas`; `ref.mjs` kept in `tests/post/` rather than `.tmp/` so it survives.
- 2026-12-06 (executor): **the first down keys each of 36 scene texels** instead of each of 13
  bilinear taps (Surprises). Cost: 36 point fetches per level-1 pixel = 9 per scene pixel, against
  the 3.25 bilinear reads the plan counted; the original spends 1 read and 1 full-size RGBA16F
  write per pixel on its luminance pass, then 3.25 bilinear reads. Fidelity first; T14 may
  revisit with the phone's numbers.
- 2026-12-06 (executor): **seven levels on every tier.** By the M3 rule (at most 1.5 levels mean
  in a 400 x 400 crop round the brightest patches, radius within 10%), on the card in the model:
  6 levels differ from 7 by 4.49 mean (max 14.8) round the 10 row and 2.28 round the isolated
  patch; 5 levels by 11.3 and 5.1; the isolated 10 patch's profile moves 4.1 levels (6) and 14.3
  (5). The GPU equals the model (M3 evidence), so the model decides. The two deepest levels are
  1/4,096 and 1/16,384 of the scene's pixels. Draws: 14 per frame on every tier (7 down, 6 up, 1
  final): 13 at half size or smaller plus the final. architecture.md 5.3 budgets "at most 13
  full-screen post passes, starting at half size"; read as 13 passes at half size and below, this
  meets it; read as 13 in all, it is one over (reported to the orchestrator).
- 2026-12-06 (executor): **formats (M2), by the rule of M2.** Scene: A on every tier (B adds
  steps over one level in the blue of every sky ramp, on both renderers). Bloom: A on every tier
  (B darkens halos 1.6 levels mean, max 7, on both renderers: truncation). Mirror: B on Medium
  and High (on the probe's mirror floor, street view, Medium: B against A mean 0.153 / 0.156
  levels, max 2, no value off by more than 2, GPU / SwiftShader). Low has no mirror. Numbers:

  | Region (card, Medium, grain off) | model B-A | GPU B-A | SwiftShader B-A |
  |---|---|---|---|
  | scene B: sky ramps, steps > 1 level added (R/G/B) | +10/0/+6 sunset, 0/0/+6 midnight, +2/0/+23 miami | +7/0/+6, 0/0/+6, 0/+5/+22 | +3/0/+6, 0/0/+6, 0/0/+23 |
  | scene B: distinct levels kept on ramps | 97 to 100% | | |
  | scene B: patches and halos | mean 0.04, max 1 | mean 0.19, max 3 | mean 0.19, max 3 |
  | bloom B: sky ramps | mean 0.01 to 0.07, max 1 | mean 0.33 to 1.27, max 5 | mean 0.32 to 1.26, max 4 |
  | bloom B: patches and halos | mean 0.09, max 1 | mean 1.64, max 7 | mean 1.66, max 7 |
  | mirror B: probe floor, street | | mean 0.153, max 2 | mean 0.156, max 2 |

## 11. Contract change requests

None. Everything was done with T00's files as built (section 4). For the orchestrator, not a
request: architecture.md 5.3's "at most 13 full-screen post passes, starting at half size" is
met only if read as 13 at half size and below (this chain has those 13 plus the final).

## 12. Outcomes and retrospective

Interim (2026-12-06; the plan stays `in-progress` until the checks that wait on T01, T04 and T05
are run, Progress).

- **Against Purpose:** the chain is the original's, number for number: in the Node model this
  build's sums equal the original's (max difference 0.00 levels on the card); the GPU and
  SwiftShader pictures equal the model within the +-0.5 dither (patch centres within 1.1 levels,
  mean 0.33 to 0.34). It starts at half size with no full-size intermediate, in 14 draws.
- **Bytes:** `npm run size -- post` 1,800 of 2,400. Switches save: `FEAT_GRAIN` 40, `FEAT_CA` 48,
  `FEAT_CRT` 104, all three 232 (1,568).
- **Frame cost:** section 6 (14 draws on every tier; about 17.1 texture reads per scene pixel, 9.0
  of them the first down's keyed fetches; no full-size intermediate; mirror target at half the
  bytes on Medium and High).
- **For the layer tasks:** write linear HDR on the shared scale; post blacks out NaN and infinity
  (per texel, before bloom), clamps negatives to 0 and caps values at 4096. Only luminance above
  0.82 (full at 1.12) blooms, judged per scene pixel, so a 1-px line blooms when its own pixels
  are that bright. Alpha is ignored everywhere. **The mirror target is R11F_G11F_B10F on Medium
  and High: no alpha (reads 1), no negatives, 6/6/5-bit mantissas, truncated on write**; T05 must
  not keep anything in the mirror's alpha. Units 0 and 5 are post's (unit 5 holds the scene
  texture between frames: a layer program must never sample `T5`).
- **Not verified:** anything on a phone (precision, tile bandwidth, whether 36 point fetches cost
  more than they save there); the formats against the real sky and ground; the picture beside
  the original (no compare tool yet, no sky, ground or buildings); timings (T14's).
