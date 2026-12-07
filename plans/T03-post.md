---
id: T03-post
title: Bloom, grade and the targets
status: ready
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
node scripts/shot.mjs --layers none --extra card=1 --post 0 --out shots/T03/card_raw.png
node scripts/shot.mjs --layers none --extra card=1 --out shots/T03/card.png
node scripts/shot.mjs --layers none --extra card=1,fmt=b,grain=0 --mode software --out shots/T03/card_b_sw.png
node .tmp/T03/ref.mjs --out .tmp/T03/ref-card.png
npm run compare -- --view sun --layers sky
npm run size -- post
npm run check:task -- T03
```

`--layers none` stands for whatever T00's harness takes for "no layer"; correct the lines here once
the harness exists. Each shot must print a renderer string naming the NVIDIA GPU (or SwiftShader for `--mode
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
| Bloom key (luminance 0.82, smoothing 0.3) | |
| Bloom chain (levels per tier, radius 0.78, intensity 1.15, screen blend) | |
| Tone curve (neon, hold 0.45, over-range fix) and mid contrast | |
| Exposure per mood | |
| Vignette 0.42 before the curve | |
| Chromatic aberration (`FEAT_CA`) | |
| CRT scanlines, grille, give-back, corners (`FEAT_CRT`) | |
| Grain (`FEAT_GRAIN`) and dither | |
| Exact sRGB output, alpha 1 | |
| Upscale to the canvas | |

Bytes: `npm run size -- post` at most 2,400, and the saving of each switch recorded.

Frame cost, counted from the shaders and the shot output, not timed (timings are T14's): draws per
frame `2L` (L down, L-1 up, one final): High 14, Medium 12, Low 10, against the original's 15.
Per scene pixel at Medium: one full-size pass (the final) and no full-size intermediate; about 10
texture reads in all (13 taps at a quarter = 3.25, deeper downs about 1.1, ups about 1.3, final 4),
against the original's about 12.7 reads, two full-size passes and a full-size half-float target;
with format B, half the bytes per read and write.

Human checks: the operator's eye on the glow and the sun at the phone checkpoint (§6.3).

## 7. Idempotence and recovery

Every shot and `ref.mjs` run is safe to repeat; outputs go to `shots/T03/` and `.tmp/T03/`. The
format table defaults to format A, so deleting the M2 decision returns the safe state. Nothing
outside `src/post/` and this plan is written.

## 8. Progress

- [ ] Not started.

## 9. Surprises and discoveries

None yet.

## 10. Decision log

- 2026-12-06 (planner): "a 32-bit float format" read as `R11F_G11F_B10F`; to be confirmed by M2.
- 2026-12-06 (planner): bloom keyed on luminance as the original, not on the peak channel as the
  earlier build: fidelity, and the buildings balance luminance for it.
- 2026-12-06 (planner): in-place additive upsampling with per-pass gains, so no second set of
  targets and no `down_i` read in the up pass.

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

Not finished.
