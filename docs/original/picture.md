# Synthwave City: the frame and the static picture, feature by feature

Inventory of the original `C:\highsierralabs\Synthwave_City` for the 64k rewrite. Scope: `src/contracts/**`,
`src/core/**`, `src/engine/**`, `src/post/**`, `src/layers/{sky,ground,buildings}/**`, plans T02 to T05 and
T13. Moving layers (streetlife, airtraffic, beams, holograms), audio, camera, app and `src/city` are covered
by the other two inventories.

Paths below are relative to `Synthwave_City/`. `file:line` cites the source. Status marks:
**[R]** read in the code (the default; unmarked statements are [R]), **[P]** stated in a plan file (a
recorded measurement or decision, not re-run by me), **[I]** my inference, not tested, **[M]** from memory
of three.js / pmndrs behaviour, not re-read. Nothing was built or run in the original project; the only
things I ran were two read-only byte-counting scripts over its source.

"Stripped" byte counts below are GLSL with comments, indentation and spaces round operators removed but
identifiers kept; a name-mangling minifier would shrink them further.

---

## 0. The ten things that matter most for the redesign

1. **Every surface is emission + fog + bloom.** No lighting model anywhere. The look is: deep indigo L0
   surfaces (linear 0.007 to 0.04), lit windows L1 (0.4 to 1), neon lines L2 (1.5 to 4), small cores L3
   (4 to 10), all through height fog, a mip-chain bloom keyed at luminance 0.82, and a custom
   hue-holding tone curve. Get those four right and most of the picture follows.
2. **The world is one 6,400 m tile, wrapped per object anchor, camera at (0, y, 0).** `sc_place`
   (`src/contracts/glsl.ts:101`) is the whole trick, plus a far fade that sinks heights to zero between
   R0 and R1. Everything periodic in the ground divides 160 m.
3. **Buildings are 17,001 instanced boxes [P] drawn in 2 draw calls (box + 28-sided cylinder)**; the
   vertex shader makes every random facade decision and sends 14 `flat` vec4 varyings; the fragment
   shader evaluates patterns in metres on the face. This is the biggest code block (52 kB raw source,
   about 24 kB of GLSL once comments and spacing are stripped).
4. **The ground is one disc with the most expensive fragment shader in the project**: about 76
   integer hashes, 4 `texelFetch`, 5 `textureLod` mirror taps, 3 `fwidth`, ~13 `pow` per pixel at
   medium/high. It draws streets, markings, curbs, plazas and wet reflection with no road mesh.
5. **The reflection pass re-renders the whole scene** (minus the ground plane and a few no-reflect
   meshes) from a mirrored camera into a half-size half-float mipmapped target, at medium and high. It
   is the single largest avoidable cost: it doubles building vertex work and adds a quarter-resolution
   copy of every facade shader. Its result is then blurred by 5 mip taps, so the reflected image never
   needs facade detail [I].
6. **The sky is one cube drawn last at the far plane**, all analytic: gradient, 9-degree striped sun with
   halo, two star layers, three triangulated wireframe mountain ranges, cloud streaks, haze, a band of
   horizon lights. Worst case about 200 hashes per pixel in the mountain band, but early-z rejects
   every pixel the city covers.
7. **Derivative-based filtering is everywhere and is part of the look**: `sc_line`, `sc_pulse`,
   `sc_detail`, per-axis footprints on the ground, `px` from `dFdx(dir)` in the sky. Without it the
   window grids and road lines shimmer badly (that was the reason for it, T05/T04 decision logs).
8. **Per-frame CPU work in this part is tiny**: wrap the camera, ease ~12 mood uniforms, compute
   `uBeat`, rebuild the mirror camera and one 4x4 product, adaptive scale bookkeeping. Every layer
   `update()` in this part is empty. All animation is `uTime`/`uBeat` in shaders.
9. **The neon tone curve is short and decisive**: `mix(1-exp(-c), c*(1-exp(-L))/L, 0.45)` with an
   over-range fix, then a mid-contrast S-curve mixed 18%, vignette 0.42 before the curve, grain 0.035
   scaled by brightness, optional CRT scanlines+grille. ACES bleached the sun's stripes (T13).
10. **Quality tiers change surprisingly little in my part**: building count and facade detail are the
    same on every tier; low drops the reflection (ground compiles a cheap fake), MSAA, two sky noise
    octaves, half the lamps, and pulls the far fade from 3,100 m to 1,800 m. A phone-oriented rewrite has
    room to cut far more on its low tier than the original does.

---

## 1. The frame pipeline

### 1.1 Renderer, camera, uniforms

- `WebGLRenderer({antialias:false, alpha:false, depth:true, stencil:false, powerPreference:'high-performance'})`,
  clear colour black, `info.autoReset=false` (`src/engine/engine.ts:114-118`).
- Camera: `PerspectiveCamera(62 deg vertical, aspect, near 1, far 14000)`, rotation order `YXZ`, always at
  `(0, pose.y, 0)`, rotation `(pitch, yaw, roll)`; also enables three layer 1 so it sees no-reflect objects
  (`engine.ts:127-129, 226-233`; constants `src/contracts/constants.ts:52-54`).
- `scene.matrixAutoUpdate=false`; every mesh in my part sets `frustumCulled=false`, `matrixAutoUpdate=false`.
- Shared uniforms (`src/engine/uniforms.ts:34-69`), one object each, shared by reference into every material.
  Full list with meaning in section 2.2.

### 1.2 Per-frame order (`engine.ts:210-261`, `src/post/index.ts:79-84`)

1. `clock.advance(rafTimestamp)`: `dt` clamped to [0, 0.1] s, `time` wrapped into [0, 4096) in doubles
   (`src/core/clock.ts:6, 21-40`).
2. Camera driver writes the pose (other inventory). Engine wraps x, z into [0, 6400) on the CPU
   (`src/core/math.ts:18-24`), sets camera position/rotation, `updateProjectionMatrix` only if fov changed,
   `updateMatrixWorld(true)`.
3. `MoodDriver.update(dt)`: eases every mood uniform with `k = 1 - exp(-1.2 dt)` (time constant 0.83 s,
   about 3 s to settle): fogWarm, fogCool, skyTop/Mid/Horizon, sunTop/Bottom, ambient, sunDir (then
   renormalised), fog vec4, glow, stars, exposure, and all 8 palette entries times the mood tint
   (`uniforms.ts:90-121`). Runs every frame even when settled (cheap: ~60 float ops).
4. `uTime`, `uLoop`, `uCam = (camX, y, camZ)`, and
   `uBeat = ((1-frac(beat))^3, frac(beat/4), floor(beat) mod 16, energy)` (`engine.ts:236-247`). `beat`
   comes from the audio clock when audio runs, else `time/4096*7168` (105 BPM; `clock.ts:69-71`).
5. Each layer's `update(frame)`; all three of mine are empty (`sky/index.ts:42`, `ground/index.ts:135`,
   `buildings/index.ts:90`).
6. `renderer.info.reset()`, then `pipeline.render(frame)`.

### 1.3 Passes, in order, per tier

`QUALITY` (`src/contracts/quality.ts:25-38`):

| | low | medium | high |
|---|---|---|---|
| devicePixelRatio cap | 1 | 1.5 | 2 |
| adaptive render scale range (starts at max) | 0.5 to 0.85 | 0.6 to 1 | 0.7 to 1 |
| scene MSAA samples | 0 | 0 | 4 |
| reflection target | none | 0.5 x 0.5 of drawing buffer | 0.5 x 0.5 |
| density (lamps, other layers) | 0.35 | 0.6 | 1 |
| far fade R0 / R1 (m) | 1300 / 1800 | 1900 / 2400 | 2500 / 3100 |
| sky `SKY_DETAIL` | 0 | 1 | 1 |
| `sunShafts` | false | false | true (reserved, never built: T13 decision) |

Drawing buffer = CSS size x min(dpr, cap) x adaptive scale (`post/index.ts:65-73`). Note low starts at
0.85, so a 1x low-tier canvas is rendered at 85% from frame one.

**Pass 1: reflection** (medium, high; `src/post/reflection.ts`).
- Target: `WebGLRenderTarget` sized `floor(drawingW*0.5) x floor(drawingH*0.5)` (min 4), `HalfFloatType`
  RGBA, depth buffer, `generateMipmaps:true`, min filter `LinearMipmapLinear`, mag `Linear`, no MSAA
  (`reflection.ts:26-28, 64-66`; size set at `post/index.ts:72`). Mipmaps are rebuilt by three after the
  render [M].
- Mirror camera (`reflection.ts:41-62`): from the main camera's world matrix, `up = (e4, -e5, e6)`,
  `forward = (-e8, e9, -e10)` (the camera's -Z axis with y negated), position `(0, -y, 0)`,
  `lookAt(position + forward)`, same fov/aspect/near/far. No oblique clip plane (nothing in the city is
  below y = 0, so none is needed) [R: absent].
- `uReflMatrix = BIAS * mirror.projection * mirror.viewInverse`, BIAS maps clip [-1,1] to [0,1] in x, y, z
  (`reflection.ts:10-15, 57`).
- `renderer.clear()` then `renderer.render(scene, mirror)`. Mirror camera has the default layer mask
  (layer 0 only), so objects set to layer 1 (`SC_LAYER_NO_REFLECT`) are skipped. In my part only the
  **ground disc** is on layer 1 (`ground/index.ts:49`); the sky dome, both building meshes, aviation-light
  sprites, lamp posts and lamp glows are all reflected. (Beams and streetlife put some of their meshes
  on layer 1: `beams/index.ts:104`, `streetlife/index.ts:122`; not covered here.)
- Layers need no change for the mirror: shaders place geometry relative to the camera's x and z, and the
  mirror shares them (T02 surprise). `uResolution` stays the main buffer size during this pass, so
  `sc_minSize` sprites are sized for the main view, slightly too large in the mirror [I].
- When the tier has no reflection: `uReflTex` stays a 1x1 black texture, `uReflAmount = 0`, and the
  ground compiles without `G_REFLECT` (`ground/index.ts:43`).

**Pass 2: scene** (`post/index.ts:35-36`): pmndrs `EffectComposer(renderer, {frameBufferType:
HalfFloatType, multisampling: msaa})` + `RenderPass(scene, camera)`. Target = drawing buffer size, RGBA
half float, MSAA 4 on high. Draw order (`constants.ts:57`, three sorts opaque by `renderOrder`):
buildings box mesh, cylinder mesh and lamp posts at 0, ground disc at 1 (after the buildings, so early-z
rejects hidden ground before its expensive shader runs, `ground/index.ts:52`), sky dome at 50 (far plane,
depth test on, depth write off), then the transparent list: additive sprites at 300 (lamp glows, aviation
lights).

**Pass 3: bloom** (`post/index.ts:38-45`, pmndrs `BloomEffect`, values `POST_TUNING` `post/index.ts:12-20`):
- `luminanceThreshold 0.82`, `luminanceSmoothing 0.3`, `intensity 1.15`, `mipmapBlur true`, `radius 0.78`,
  `levels 7`. Blend function default `SCREEN`: `c = dst + src - min(dst*src, 1)` [R: node_modules
  postprocessing `build/index.js:2427`].
- What it does [R: `node_modules/postprocessing/build/index.js`]:
  - Luminance pass at **full** drawing-buffer size: `texel * smoothstep(0.82, 1.12, luma(texel))`
    (colour output, `index.js:3486-3497`, pass scale 1.0 `index.js:3721-3740`).
  - Mip blur (`index.js:3946-4095`): 7 downsample targets at 1/2, 1/4 ... 1/128 of the buffer, each a
    13-tap filter (4 inner taps weight 0.125, 9 outer weight 0.05556, border-clamped,
    `index.js:3816-3828`); then 6 upsample targets from 1/64 back to 1/2, each a 9-tap tent
    (0.25 centre, 0.125 edges, 0.0625 corners) blended `mix(downsampled[i], upsampled, radius=0.78)`
    (`index.js:3873-3883`). The bloom texture is the 1/2-size top level. All targets inherit the half-float
    type.
  - Composite: `bloom = texture(map, uv) * 1.15`, screen-blended onto the colour.
- Full-screen draws for bloom: 1 + 7 + 6 = 14, plus the final effect pass. (T02 reported "effects 12" draw
  calls for the probe scene [P]; I could not reconcile that with the 15 I count from the code.)

**Pass 4: the merged effect pass to the canvas** (`post/index.ts:54-56`): `EffectPass(camera, aberration,
bloom, grade)`, `dithering = true`. Convolution effects run first [Agents.md], so the order inside the one
shader is chromatic aberration, then bloom (screen), then the grade (`BlendFunction.SET`). Output is
encoded linear to sRGB by three's `colorspace_fragment` and gets three's ordered dithering
(`index.js:14688-14692`) [R]; renderer output colour space is three's default sRGB [M].

- **Chromatic aberration** (`post/index.ts:46-47`): `offset = (0.0011, 0.00066)`, `radialModulation true`,
  `modulationOffset 0.2`. Shader (`index.js:4593-4605`): `shift = offset * (1, aspect)`;
  `d = max(distance(uv, 0.5)*2 - 0.2, 0)`; R from `mix(uv, uv+shift, d)`, B from `mix(uv, uv-shift, d)`, G
  unshifted. The shift is a fixed diagonal direction whose size grows towards the edges (not a radial
  direction). 2 extra texture reads per pixel outside the centre circle.
- **Grade** (`src/post/grade.ts:42-79`), per pixel, `c` linear HDR:
  1. `c = max(c, 0) * uExposure` (mood exposure 1.0 / 1.1 / 0.92).
  2. Vignette **before** the curve: `q = uv - 0.5; v = dot(q,q); c *= 1 - 0.42 * smoothstep(0.08, 0.62, v)`.
  3. Tone curve, `uCurve = 0` (neon; `?tm=aces` switches to the Narkowicz ACES fit
     `clamp(x(2.51x+0.03)/(x(2.43x+0.59)+0.14))`):
     ```
     perChannel = 1 - exp(-c)
     L = dot(c, (0.2126, 0.7152, 0.0722))
     held = c * (1 - exp(-L)) / max(L, 1e-4)
     peak = max(held.r, held.g, held.b)
     if (peak > 1) held = mix(held/peak, vec3(1), clamp((peak-1)*0.25, 0, 0.6))
     c = clamp(mix(perChannel, held, 0.45), 0, 1)              // uHold = 0.45
     ```
     (`grade.ts:26-34`). The per-channel half lets L3 cores burn to white; the luminance-scaled half
     keeps saturated neon saturated.
  4. Mid contrast: `c = mix(c, c*c*(3-2c), 0.18)`.
  5. CRT, only if `uCrt > 0` (app sets 0 or 0.7 from the menu, `src/app/app.ts:15,175`): pitch
     `P = max(3, 3 * devicePx/cssPx)` device pixels (`grade.ts:92-100`, set at `post/index.ts:71`);
     `k = 2pi/P`; `lum = clamp(luma(c))`; `line = 0.5+0.5cos(px.y k)`;
     `scan = 1 - uCrt*0.6*(1-0.45 lum)*(1-line)`; aperture grille
     `0.5+0.5cos(px.x k + (0, -2pi/3, +2pi/3))` mixed in at `uCrt*0.3`; give-back factor
     `mix(1, 1/((1-0.5*uCrt*0.6)(1-0.5*uCrt*0.3)), 0.8)`; corner darkening
     `1 - uCrt*0.35*smoothstep(0.18, 0.5, v)` (`grade.ts:56-72`).
  6. Grain: `g = hash(px + uSeed*61) - 0.5` with the classic `fract(p*0.1031)` hash;
     `c += g * 0.035 * (0.02 + dot(c, 1/3))`; `uSeed = (frame mod 251)/251` (`grade.ts:36-40, 75-76`;
     `post/index.ts:81`).
  7. `outputColor = vec4(max(c,0), 1)`.

**Fallback pipeline** (`?post=0` or `src/post` fails; `src/engine/basicPipeline.ts`): scene into a
half-float target (tier MSAA), then one full-screen triangle: `aces(c * exposure)` then `pow(c, 1/2.2)`. No
bloom, no reflection pass (so `uReflAmount` stays 0). Not used in normal play.

### 1.4 Adaptive render scale (`src/post/adaptive.ts`)

- Input each frame: `frameMs = frame.dt * 1000`, i.e. the **rAF interval** (clamped by the clock at 100 ms),
  not GPU time (`post/index.ts:80`). Under vsync a frame that misses 60 Hz reads 33 ms.
- Ignore the first 3 s. EMA of frame time with weight `min(1, 4 dt)`. Target 16.7 ms.
- `ema > 19.2 ms` (target x 1.15): accumulate `over += dt`, reset `calm`. `ema < 17.4 ms` (x 1.04):
  `calm += dt`, `over -= dt`. Between: `calm = 0`, `over -= dt/2`.
- `over >= 1 s` and above min: scale -= 0.1. If the last step up was under 5 s ago, double
  `retryAfter` (start 6 s, cap 240 s).
- `calm >= retryAfter` and below max: scale += 0.05.
- After any change: `over = calm = 0`, `ema = 0`, 1.2 s cooldown. Returns true, and the pipeline calls
  `applySize()`: `renderer.setPixelRatio(base*scale)`, `composer.setSize(css)`, `uResolution = drawing
  buffer`, CRT pitch, reflection target size (`post/index.ts:65-73`). Each change reallocates every render
  target [I: pmndrs resizes all buffers on setSize].
- Consequence: on a 120/144 Hz display, frames are always "calm" and the scale sits at max.

### 1.5 Resize (`engine.ts:193-202`)

CSS size from `canvas.clientWidth/Height`, `pixelRatio = min(devicePixelRatio, cap)`, camera aspect and
projection, `pipeline.setSize` (then `applySize` above). Called once at start and by the app on window
resize and context restore (`engine.ts:291-295`).

### 1.6 Other frame details

- `warmUp()` binds the composer input buffer and `compileAsync(scene, camera)` before the first frame
  (`post/index.ts:91-97`).
- Context loss: pause and resync the clock (`engine.ts:284-297`).
- T13 budgets on the RTX 4070 SUPER [P]: all layers 59 draw calls, 2.98 M triangles per frame at high
  (counted across both passes, since `info` is reset once per frame), 0.85 M at low; median 6.9 ms (vsync
  capped); uncapped average 2.2 ms for everything; per layer alone: buildings 1.3 ms, ground 1.0, sky 0.8.
  CPU 0.3 ms per frame. These are desktop numbers only; nothing was ever measured on a phone (T13
  Outcomes).

---

## 2. The shared GLSL chunk and the contracts

### 2.1 `SC_COMMON` (`src/contracts/glsl.ts:15-170`; 6,541 bytes raw, about 4,226 stripped)

Prepended to every fragment shader; vertex shaders get `SC_COMMON + SC_VERTEX`. Compiled as GLSL ES 3.00 by
three's `ShaderMaterial` (so `gl_FragColor`, `attribute`, `varying` are three's aliases).

Defines (`glsl.ts:16-27`): `SC_TILE 6400`, `SC_CELL 160`, `SC_CELLS 40`, `SC_AVENUE_EVERY 4`,
`SC_STREET_CORRIDOR 12`, `SC_STREET_ROAD 8`, `SC_AVENUE_CORRIDOR 20`, `SC_AVENUE_ROAD 14`,
`SC_AVENUE_MEDIAN 2`, `SC_LOOP_SECONDS 4096`, `SC_PI`, `SC_TAU`.

Uniforms (`glsl.ts:29-54`; who writes them in brackets):

| Uniform | Meaning |
|---|---|
| `float uTime` | seconds in [0, 4096) [engine] |
| `float uLoop` | time/4096 [engine] |
| `vec4 uBeat` | x pulse `(1-frac(beat))^3`, y bar phase 0..1, z beat index 0..15, w energy [engine] |
| `vec3 uCam` | camera x, z wrapped to 0..6400, y altitude [engine] |
| `vec2 uFar` | far fade R0, R1 [tier] |
| `vec4 uFog` | x uniform density /m, y extra density at ground /m, z height falloff /m, w cap [mood] |
| `vec3 uFogWarm`, `uFogCool` | fog colour towards / away from the sun [mood] |
| `vec3 uSunDir` | unit vector to the sun [mood] |
| `vec3 uSkyTop`, `uSkyMid`, `uSkyHorizon` | sky gradient stops [mood] |
| `vec3 uSunTop`, `uSunBottom` | sun disc colours, HDR [mood] |
| `vec3 uAmbient` | lift for unlit surfaces [mood] |
| `vec3 uPalette[8]` | the neon palette times the mood tint [mood] |
| `float uGlow` | multiplier on neon emission [mood] |
| `float uStars` | star amount [mood] |
| `float uWet` | wetness, **always 1** (set once, `uniforms.ts:59`; nothing changes it) |
| `float uMotion` | 1, or 0.25 with reduced motion (`engine.ts:343-345`) |
| `vec2 uResolution` | drawing-buffer size [pipeline] |
| `highp sampler2D uCellTex` | 40x40 RGBA8 cell data, nearest, no mips (`uniforms.ts:17-25`) |
| `sampler2D uReflTex`, `mat4 uReflMatrix`, `float uReflAmount` | mirror image, its projection, 0/1 [pipeline] |
| `float uExposure` | mood exposure (declared here, used by the grade) |

`uCrt` exists in `SharedUniforms` but is read only by the grade and not declared in GLSL (`layer.ts:62-63`).

Functions:

| Function | One line | Used by (layers) |
|---|---|---|
| `sc_bits(v)` | `floatBitsToUint(v)` with -0 folded to 0 (`:57`) | all hashes (and streetlife directly) |
| `sc_hashu(x)` | 32-bit integer mix: `x^=x>>16; x*=0x7feb352d; x^=x>>15; x*=0x846ca68b; x^=x>>16` (`:58-61`) | all hashes |
| `sc_unit(h)` | top 24 bits to [0,1) (`:62`) | all hashes |
| `sc_hash11/21/31` | 1, 2, 3 floats to [0,1); 1, 2, 3 `sc_hashu` calls (`:63-65`) | 21: sky, ground, buildings; 31: sky, buildings; 11: buildings |
| `sc_hash22`, `sc_hash33` | 2 and 3 outputs; 3 and 5 `sc_hashu` calls (`:66-74`) | 22: buildings lights; 33: sky, ground, buildings |
| `sc_noise(p)` | 2D value noise, smoothstep fade, 4 `sc_hash21` (`:76-81`) | not used in my part (moving layers only) |
| `sc_fbm(p)` | 3 octaves of `sc_noise` (`:82-84`) | beams only |
| `sc_neon(i)` | `uPalette[int(clamp(i,0,7)+0.5)]` (`:87`) | all |
| `sc_luma(c)` | Rec.709 luminance (`:88`) | buildings |
| `sc_wrap(xz)` | `d = xz - uCam.xz; d - 6400*floor(d/6400 + 0.5)` (`:92-95`) | ground posts/sprites, buildings |
| `sc_farFade(rel)` | `1 - smoothstep(R0, R1, length(rel))` (`:97`) | ground, buildings |
| `sc_place(anchor, local)` | the wrap plus the far-fade sink, see below (`:101-106`) | ground posts/sprites, buildings |
| `sc_fogColor(dir)` | `mix(fogCool, fogWarm, t*t)`, `t = 0.5+0.5 dot(dir.xz^, sunDir.xz^)` (`:110-115`) | sky (and via `sc_fog`) |
| `sc_fogAmount(p)` | height-integrated exponential fog, below (`:117-128`) | all geometry |
| `sc_fog(c, p)` | `mix(c, sc_fogColor(normalize(v)), sc_fogAmount(p))` (`:130-133`) | ground, buildings |
| `sc_isAvenue(line)` | `1 - step(0.5, mod(line, 4))` (`:136`) | ground |
| `sc_gridLine(c)` | nearest line index, signed distance, avenue flag (`:139-144`) | **unused** |
| `sc_corridorHalf`, `sc_roadHalf` | mix street/avenue half-widths (`:145-146`) | ground |
| `sc_cell`, `sc_cellData` | cell index, `texelFetch*255` (`:149-150`) | ground uses its own wrapped copy |
| `sc_line(d, w, fw)` | AA line of half-width w; under a pixel it widens to `fw` and dims by `w/ww` (`:154-158`) | all |
| `sc_pulse(x, duty, fw)` | box-filtered square wave, exact integral over the footprint (`:160-166`) | all |
| `sc_detail(size, fw)` | `1 - smoothstep(0.35, 0.7, fw/size)`: 1 when resolvable, 0 under ~1.5 px (`:169`) | ground, buildings |
| `sc_project(p)` | `projection * view * p` (vertex, `:174`) | ground, buildings |
| `sc_sprite(c, corner, size)` | camera-facing quad from the view matrix rows (`:177-181`) | ground glows, buildings lights |
| `sc_minSize(c, size, px)` | `max(size, px * 2*dist/(resY*proj[1][1]))` (`:183-187`) | ground glows, buildings lights |
| `sc_axisBillboard`, `sc_axisFacing` | ribbons for beams and trails (`:190-201`) | beams, airtraffic only |

**`sc_place` exactly** (`glsl.ts:101-106`):
```
d = sc_wrap(anchor.xz);                       // nearest copy, -3200..3200
k = 1 - smoothstep(uFar.x, uFar.y, length(d));
alive = step(0.0005, k);
return vec3(d.x + local.x*alive, (anchor.y + local.y)*k, d.y + local.z*alive);
```
Heights (anchor and local) scale by k, so objects sink into the road between R0 and R1; beyond R1 the
whole object collapses to a point on the ground and rasterises nothing. The wrap is per anchor, never per
vertex, so objects stay whole.

**Fog exactly** (`glsl.ts:117-128`), render-space `p`, camera at `(0, cy, 0)`:
```
yc = |cy|;  dist = |p - (0,cy,0)|;  dy = p.y - yc;  k = uFog.z
a = exp(-k*yc);  b = exp(-k*max(p.y,0))
mean = |dy| > 1 ? (a - b)/(k*dy) : a          // mean of exp(-k*y) along the ray
tau = dist * (uFog.x + uFog.y*mean)
amount = min(1 - exp(-tau), uFog.w)
colour = mix(c, fogColor(normalize(v)), amount)
```
`|cy|` makes it valid for the mirror camera at -y. Example, sunset (0.00011, 0.00055, 1/260, 0.96): from
street level, 3 km away along the ground: tau about 1.98, fog 0.86. From 500 m up, 3 km out: about 0.66
[I: worked from the formula].

**Hashes**: integer, bit-exact on every GPU; fed only exact values (`floor`ed indices, seeds quantised as
`floor(seed*4096)` or `*16384`). Per-instance seeds reach the fragment shader as `flat` varyings (Agents.md:
interpolated constants turned into speckle).

### 2.2 Constants (`src/contracts/constants.ts`)

- `TILE 6400`, `CELL 160`, `CELLS 40`, `AVENUE_EVERY 4` (lines 0, 4, 8 ... are avenues: 10 per axis).
- Street: corridor half 12 (centre line to building line), road half 8 (to curb), lanes at 2 and 6,
  sidewalk 4. Avenue: corridor 20, road 14, lanes 4, 8, 12, median half 2, sidewalk 6 (`:27-28`).
- Sky lanes x `[90,170,260,360]`, z `[130,215,310,410]`, offset 9, weave 6 (`:39-44`; other inventory).
- `LOOP_SECONDS 4096`, `BPM 105`, 7,168 beats per loop (`:47-50`).
- Camera near 1, far 14000, fov 62 (`:52-54`). Render order bands opaque 0, sky 50, beams 100,
  holograms 200, sprites 300 (`:57`). `SC_LAYER_NO_REFLECT = 1` (`:60`).

### 2.3 Palette (`src/contracts/palette.ts:29-40`), stored linear

| i | name | sRGB | linear | luminance |
|---|---|---|---|---|
| 0 | hot magenta | `#ff2bd6` | 1.000, 0.024, 0.672 | 0.278 |
| 1 | electric cyan | `#19f0ff` | 0.010, 0.871, 1.000 | 0.697 |
| 2 | ultraviolet | `#9b4dff` | 0.328, 0.074, 1.000 | 0.195 |
| 3 | sunset orange | `#ff7a1a` | 1.000, 0.195, 0.010 | 0.353 |
| 4 | laser yellow | `#ffe14d` | 1.000, 0.753, 0.074 | 0.756 |
| 5 | acid green | `#49ff7a` | 0.067, 1.000, 0.195 | 0.743 |
| 6 | signal red | `#ff2740` | 1.000, 0.020, 0.051 | 0.231 |
| 7 | ice white | `#dff4ff` | 0.738, 0.905, 1.000 | 0.876 |

Luminance spans 4.5x; bloom keys on luminance, which is why buildings use `sb_even` (section 3.3).

### 2.4 Moods (`src/contracts/moods.ts:36-91`)

`hex(s, g)` = sRGB to linear, times gain g. All colours linear.

| Field | sunset (default) | midnight | miami |
|---|---|---|---|
| skyTop | `#06021c` | `#010210` | `#1b0a52` |
| skyMid | `#3a0d6e` x0.9 | `#07103a` x0.9 | `#b03aa8` x0.9 |
| skyHorizon | `#ff3f8e` x1.1 | `#2a2a9c` x0.9 | `#ffb07a` x1.2 |
| sunTop | `#ffe85a` x6.0 | `#e8f4ff` x3.0 | `#fff3a0` x6.0 |
| sunBottom | `#ff2f8a` x4.0 | `#56c8ff` x2.4 | `#ff5a5a` x4.5 |
| sunDir (normalised) | (0, 0.0748, -0.9972): 4.3 deg up, due -z | (0.3266, 0.1493, -0.9333): 8.6 deg up, 19 deg to +x | (-0.2412, 0.1061, -0.9647): 6.1 deg up, 14 deg to -x |
| fogWarm | `#a8247c` x0.3 (T13 retune from `#c02a86` x0.42) | `#2c3aa8` x0.4 | `#d0607a` x0.5 |
| fogCool | `#2c1670` x0.45 | `#100e40` x0.5 | `#46309a` x0.5 |
| fog (x, y, z, w) | 0.00011, 0.00055, 1/260, 0.96 | 0.00009, 0.00045, 1/300, 0.95 | 0.00013, 0.0006, 1/240, 0.96 |
| ambient | `#20104a` x0.5 | `#0a0c38` x0.5 | `#3a1a66` x0.6 |
| stars | 0.8 | 1.6 | 0.35 |
| exposure | 1.0 | 1.1 | 0.92 |
| glow | 1.0 | 1.1 | 0.95 |
| tint (palette multiplier) | 1, 1, 1 | 0.9, 1.0, 1.15 | 1.05, 1.0, 0.95 |

Order `sunset, midnight, miami` (`:93`). Switching eases over about 3 s (section 1.2).

### 2.5 City-plan data my layers read (`src/contracts/city.ts`)

- `uCellTex` texel per cell: r district (0 lowrise, 1 midtown, 2 downtown, 3 plaza, 4 mega), g primary
  palette index 0..7, b tallest box / 4 m (capped 255), a random byte (`city.ts:8-19`).
- Box, 12 floats: centre x, base y, centre z, size x/y/z, style, colour A, colour B, seed, flags, building id
  (`city.ts:22-38`). Styles: 0 podium, 1 shaft (punched windows), 2 glass, 3 slab (ribbon windows),
  4 strip (vertical strips), 5 crown, 6 spire, 7 mega segment, 8 kiosk (`city.ts:40-59`). Flags: 1 roof,
  2 street, 4 round, 8 landmark (`city.ts:62-71`).
- Seed 1984 plan: 17,001 boxes, 520 lanes, 2,094 sites [P: T01 Progress]. Buildings 9,000 expected [I:
  architecture.md 4.5].
- `roofLight` sites: one on every non-plaza building with a spire (size 3 on megatowers, 1.6 others, at
  spire top + 0.8 m) or a roof at 140 m or higher (size 1.2, roof + 1.5 m), always palette 6 red
  (`src/city/sites.ts:44-48`). Count at seed 1984: not determined.

### 2.6 Core (`src/core`)

`clock.ts` (above); `math.ts`: clamp, lerp, smoothstep, `wrap`, `wrapDelta`, `damp(rate, dt) = 1-exp(-rate dt)`,
`angleDelta`; `random.ts`: `hash32` (same mix as `sc_hashu`), `hashInts`, `hashUnit`, mulberry32 `createRng`
with `fork`. The packer uses `hashUnit(planSeed, building, 0x5b)` for the building seed
(`buildings/pack.ts:85`).

---

## 3. Feature lists

Cost character keys: **V** vertex-heavy, **F** fill/ALU-heavy per pixel, **O** overdraw, **T** texture reads,
**B** per-pixel branches. Bytes: raw source / stripped GLSL (comments and spacing removed, names kept).

### 3.1 Sky (`src/layers/sky/`; 1 draw call, both passes)

Geometry: one `BoxGeometry(2,2,2)` cube (12 triangles), normals and uvs deleted, `DoubleSide`, `depthTest`
on, `depthWrite` off, `renderOrder 50`; vertex shader
`gl_Position = (projection * vec4(mat3(view)*position, 1)).xyww` so it sits on the far plane and follows the
rotation only (`sky/index.ts:17-35`, `shaders.ts:13-21`). `vDir = position`, normalised per pixel. Defines
`SKY_DETAIL` 0 on low, 1 otherwise. All parameters in `params.ts:36-114`; the GLSL is generated from them
(three range functions with their loop bounds compiled in).

Shared per-pixel setup (`shaders.ts:200-215`): `d = normalize(vDir)`; derivatives first: `px =
max(|dFdx d|, |dFdy d|)` (angle per pixel), `tanEl = d.y/|d.xz|`, `gt = (dFdx tanEl, dFdy tanEl)`; `hp =
max(d.y,0)`; `cs` = cosine of azimuth to the sun; `warm = (0.5+0.5cs)^2`; `fogCol = sc_fogColor(d)`. Every
later block may branch; no derivative is taken after a branch.

Composition order: gradient, stars, clouds, sun halo, sun disc, mountains, haze, horizon lights.

| Id | What it looks like, when | How it is made (key constants) | Motion / beat | Cost | Source | Bytes | Class |
|---|---|---|---|---|---|---|---|
| SKY-01 gradient | Indigo overhead through violet to a hot pink horizon, hottest towards the sun; per mood | `col = top + (mid-top)exp(-4.2 hp) + (H-mid)exp(-kH hp)`, `H = mix(hor*0.42 + mid*0.9, hor, warm)`, `kH = mix(16, 10.5, warm)` | eases with mood | 2 exp; cheap | `shaders.ts:217-220`; `params.ts:37-44` | 983 / 658 (with setup) | signature |
| SKY-02 sun disc | 9 deg radius disc, centre 4 to 9 deg above the horizon, horizon cuts its lower part; L3 yellow top to near-L1 pink bottom | Disc radius as chord `R = 2 sin(4.5 deg) = 0.15692`; edge AA over +-0.75 px (`disc = 1 - smoothstep(-.75,.75,(|d-sun|-R)/px)`); colour `mix(sunBottom*0.42, sunTop*0.85, pow(gv, 2.2))`, gv 0 at the horizon to 1 at the top | none | few ALU | `shaders.ts:222-227, 271, 277-279`; `params.ts:51-70` | 319+1100 / 196+771 (with SKY-03, -04) | signature |
| SKY-03 sun stripes | Horizontal cut-outs through which the sky shows (at 0.75 of the sky behind, without halo), starting 0.5 R above centre, widening downwards to the horizon line, scrolling slowly down | `v` = height on disc in radii; `depth = clamp((0.5-v)/(0.5-vHorizon))`, `vHorizon = clamp(-sunDir.y/R, -1, 0.1)` (sunset -0.48, midnight -0.95, miami -0.68); `gap = sc_pulse(v/0.17 + fract(uLoop*384), 0.66*sqrt(depth), px/(R*0.17))` | 384 stripe periods per 4,096 s loop (0.094 periods/s), loop-seamless | 1 pulse; cheap | `shaders.ts:272-279` | in SKY-02 | signature |
| SKY-04 sun halo | Soft glow round the disc | `mix(sunBottom, sunTop, 0.12) * (0.07 exp(-2.8 o) + 0.028 exp(-0.75 o))`, o = radii beyond the edge; added before the disc | none | 2 exp | `shaders.ts:270` | in SKY-02 | supporting |
| SKY-05 bright stars + sparkles | Sparse brighter stars, some with 4-point cross sparkles; fade below 1 to 17 deg and near the sun; amount per mood (0.8, 1.6, 0.35) | Cube-face grid (arctangent-warped), 18 cells per face side, density `min(0.5*amount, 0.96)`, one jittered Gaussian per cell, radius 0.0009 to 0.0021 rad but at least 0.8 px, peak 5.0; sparkle share `0.035*min(amount,1.5)` with arms 0.021 rad long; tint ice white, some cyan or yellow | twinkle `1 + (0.28 + 0.3 sparkle) uMotion sin(t(0.8+3.5r) + 97r)` | 2 `sc_hash33` (10 hashes), exp x3, tan, atan; B (mask) | `shaders.ts:150-183, 229-251`; `params.ts:71-83` | 1999+1280 / 1192+903 (SKY-05..07) | supporting |
| SKY-06 fine stars | Dense small stars, clustered and thinned by noise | Same function, 96 cells, density `min(0.3*amount*(0.25 + 1.5 clump^2 + 1.2 band), 0.6)`, radius 0.00045 to 0.0012, peak 1.5; `clump = noise3(d*5.5+9)` | twinkle as above | +10 hashes + 1 `sky_noise3` (8 `sc_hash31` = 24 hashes) | as above | in SKY-05 | supporting |
| SKY-07 star band | Faint milky band along a great circle, normal (0.42, 0.52, -0.74) normalised, width 0.17 | `band = exp(-(dot(d,n)/0.17)^2)`; glow `band*(0.3+0.7 noise3(d*7+3))*(0.5+clump)` (low tier: `band*0.6`) in `mix(skyMid, violet, 0.5)*0.07*amount`; it also raises fine-star density | none | +1 noise3 (24 hashes) on medium/high | `shaders.ts:233-234, 244-250` | in SKY-05 | subtle |
| SKY-08 cloud streaks | Thin horizontal wisps low in the sky (d.y 0.012 to 0.34), tinted horizon/sun, brighter sunward | 3D value noise on the direction rotated about y and stretched 11x vertically, scale 4.2; 2 octaves (0.62, 0.38 at x2.07) medium/high, 1 on low; `smoothstep(0.52, 0.8, n)`; colour `mix(skyHorizon, sunBottom*0.22, 0.45) * mix(0.3,1,warm) * 0.22` | rotate one full turn per loop (very slow) | 1 to 2 noise3 (24 to 48 hashes); B | `shaders.ts:253-266`; `params.ts:84-91` | 736 / 535 | subtle |
| SKY-09 wireframe mountains | Three ridge ranges all round the horizon, tallest on the sun's flanks, notched in front of the sun so the stripes stay visible; dark faceted fill, glowing ridge line and triangle-mesh lines; up to ~10 deg tall | Per range: ridge vertices on integer columns of azimuth (150, 180, 210 round the horizon); height `SKY_BASE + amp*(peak(k) - sink)`, `peak = (0.12+0.88 m^2)(0.5+0.5 r)` with a smooth massif swell every 6/6/7 columns; slope rows (5, 4, 3) in perspective spacing `u = s/(rho + s(1-rho))` with hashed jitter (0.42/0.42/0.35 of a row); one diagonal per cell; all line distances converted to pixels with the screen gradients of t and x, ridge half-width 0.00085 rad, mesh 0.00042 rad; mesh fades out when a cell is under 2 to 5 px; fill `= mix(fillNear, fillFar, aerial) * (0.6+0.8 hash(facet)) * (0.7+0.6u)`, `fillNear = ambient*0.25 + skyTop*0.35`, `fillFar = mix(fillNear, fog, 0.4)`; lines `palette * uGlow * (ridge*1.5/1.9/1.7 + mesh*0.7/0.8/0.8*(0.4+0.6u))`. Envelope `mix(awayScale, 1, smoothstep(-0.4, 0.85, cs)) * (1 - notch*exp(-(1-cs)/0.014))`. Range table: amp 0.18/0.11/0.055 (tan elev), sink 0.12/0.2/0.3, awayScale 0.5/0.6/0.75, notch 0.76/0.68/0.45, rho 0.5/0.55/0.65, colours violet/magenta/cyan, aerial 1/0.5/0; base -0.002, foot -0.012. Drawn far range first, each `mix(col, m.rgb, coverage)` | none | Heaviest block: per range 2 `sky_peak` (6 hashes each) + rows x 2 `sc_hash21` + 1; about 90 hashes for all three, many divisions and lengths; only in the band tanEl -0.022 to 0.188 (B) | `shaders.ts:38-101, 189-198, 281-290`; `params.ts:92-104` | 2654 template (generated x3) + 398 call (x3) + 793 + 497 / 1965 + 315 + 340 + 355; generated GLSL is about 3x the template | signature (looking at the sun), supporting elsewhere: the city hides it in most views [I] |
| SKY-10 horizon haze | The sky rises out of the fog colour in a thin band at the horizon; below the horizon the dome is fog colour; this is what makes far towers and the ground meet the sky with no edge | `col = mix(fogCol, col, exp(-0.009 / max(d.y, 1e-5)))` (about 40% sky at sin(el) 0.009; 77% at 2 deg); applied after the mountains, so it also hazes their feet | eases with mood | 1 exp | `shaders.ts:292-293`; `params.ts:45-50` | 169 / 56 | supporting (its absence shows a hard horizon line: T03 surprise 2) |
| SKY-11 horizon lights | A sparkling strip of distant city lights along the horizon line, in 4 rows just above it | 1,500 cells round the horizon x 4 rows of tan height 0.0034 from tanEl -0.0015; per cell 2 `sc_hash33`; lit if `hash < 0.55*(1 - 0.7 row/4)`; Gaussian of radius max(0.0006, 0.8 px), shaped to stay in the cell; brightness `0.3 + 2.4 h^4`; colour orange/yellow mix, or magenta (55%), cyan (34%), white (14%) by thresholds; gain `1.6*uGlow`; average `0.06*rowShare` when rows are under 1.2 to 2.4 px | twinkle `0.72 + 0.28 uMotion sin(t(1.5+4h)+61h)` | 10 hashes, 1 exp; only in the 4-row band (B) | `shaders.ts:295-318`; `params.ts:105-113` | 1363 / 1006 | subtle |

Not built: weather; sun shafts (T13 decision). The bloom of the L3 disc tints the sky above the sun
brownish (T03 surprise 5) and was left that way, so it is part of the shipped look.

Sky per-pixel cost [I, counted from the code]: always about 25 ALU-heavy lines + 4 derivatives + 6 exp. Upper
sky: + about 68 hashes (two star layers, two noise3). Low sky band (el 0.7 to 10 deg): + clouds 48 +
mountains about 90 + lights 10, so about 216 hashes at worst. The dome runs only where no opaque geometry
wrote depth (drawn after the opaques with depth test), and the reflection pass draws it again at 1/4 of
the pixels. `resolved` factors fade stars and the light strip in a small reflection target.

### 3.2 Ground (`src/layers/ground/`; 3 draw calls: disc, posts, glows)

#### Geometry and counts

- **Disc** (`layout.ts:197-222`, `index.ts:19, 37-53`): rings of radius 2, 4, 8 ... 16,384, then 24,500 m
  (`1.75 x far`), 48 segments; 721 vertices, 1,392 triangles. Small triangles near the camera keep the
  interpolated position exact at millimetre pixels. Vertex shader: `vP = position; gl_Position =
  sc_project(position)` (`shaders.ts:74-80`). Layer 1 (not reflected), `renderOrder 1`.
- **Lamp posts** (`index.ts:55-93`, `layout.ts:224-272`): one post mesh of 24 vertices, 36 triangles (a
  4-sided tapered pole: rings radius 0.17 at 0, 0.10 at 6.1 m, 0.08 at the bend, 0.07 at the arm end; arm
  2.6 m over the road; head box 1.24 x 0.18 x 0.40 m). Instances: one 640 m lamp pattern (`LAMP_PATTERN =
  160 x 4`) repeated on a 4 x 4 lattice that follows the camera in whole 640 m steps (`POST_LATTICE 2`):
  4,096 posts at spacing 40 m (high), 2,048 at spacing 80 m (low, medium). Triangles: 147,456 high,
  73,728 low/medium [P matches code].
- **Lamp glows** (`index.ts:95-127`): one 2-triangle quad per lamp in the whole tile, `lampCount = 4 x 40 x
  6400/spacing`: 25,600 at high (51,200 tris), 12,800 at low/medium (25,600 tris). Additive, depth write
  off, `renderOrder 300`.
- Lamp layout (`layout.ts:143-168`): pairs facing each other across every road, `spacing` apart starting at
  half a spacing from the crossings; pole `roadHalf + 0.9` m from the centre line; head 7 m (street) or 9 m
  (avenue) high, reaching 2.6 m back over the road (head 1.7 m inside the curb); colour orange (palette 3)
  on even grid lines (all avenues), cyan (1) on odd.
- Totals per pass: 200,048 triangles high, 100,720 low [P]. Posts and glows are in both passes.

#### Ground fragment shader: shared setup (`shaders.ts:193-238`)

- `tile = uCam.xz + vP.xz`; `fw = max(fwidth(vP.xz), 1e-4)` per axis; `viewDist`, `cosT = |camY|/viewDist`.
- Cell frame: cell index, offset `u` in the cell, avenue flags of the lines below and above, curb and
  building-line half-widths; `sdCurb` = signed distance to a rounded box (corner radius 3 m) bounded by the
  curbs, positive on the carriageway; `sdBlock` = distance to the building-line box (no rounding).
  `road = clamp(sdCurb/fwidth(sdCurb) + 0.5)`, `inBlock = clamp(0.5 - sdBlock/fwidth(sdBlock))`,
  `walk = 1 - road - inBlock`. One distance field gives carriageway mask, rounded curbs, gutter and spill
  (T04 decision).
- Cell data, box-filtered: 4 `texelFetch` of the 2x2 cells round the fragment, blended with a smoothstep
  whose width is the pixel footprint (exact near, blended far): `cellCol` (palette of the cell), `plaza`
  flag, `tall` (height/255); `cellCol` fades to the mean of magenta, cyan, violet once a cell is under about
  2 px (`sc_detail(320, fmax)`) (`:218-229`).
- Nearest road on each axis: index, offset, avenue flag (`:232-234`). `g_marks` and `g_pool` run twice, once
  per axis.
- Filtering rules: each pattern is filtered against the footprint of the axis it varies along, never the
  larger one (a street-level pixel is centimetres wide, tens of metres long); lines thinner than a pixel
  dim as coverage^0.7 (`g_line` with `LIGHT.keep = 0.3`, `:98-100`) so the grid still reads from 2.4 km;
  every lattice index is wrapped with integer arithmetic before hashing so the tile repeats exactly (T04
  decisions).

#### Features

| Id | What it looks like, when | How it is made (key constants) | Motion / beat | Cost | Source | Bytes | Class |
|---|---|---|---|---|---|---|---|
| GND-01 asphalt | Near-black indigo carriageway with damp patches and grain | `(0.0075, 0.0068, 0.0185) + ambient*0.3`, times `0.82 + 0.7(damp-0.5) + 0.5 grain`, darkened 50% in puddles; `damp` = 3 octaves of tile-periodic value noise at 40, 8, 2 m, each faded by `sc_detail`; grain at 0.2 m | none | 4 value noises (32 hashes) | `shaders.ts:240-251` | 742 / 549 | supporting |
| GND-02 puddles | Mirror-sharp dark patches on the road, more along the gutters | `smoothstep(0.585, 0.665, damp + 0.09 exp(-sdCurb/1.3)) * road * dMid` | none | in GND-01 | `:246-247` | in GND-01 | supporting (part of the wet look) |
| GND-03 wet reflection (medium, high) | The towers, signs, sun and sky mirrored in the road, streaked vertically and rippled; near-mirror in puddles and on plazas; strongest at grazing angles | Project `(vP.x, 0, vP.z)` and a point `0.04*viewDist` above it through `uReflMatrix`; `rup` = unit screen direction of "up the reflected wall"; ripple slide = two value noises (1.25 /m and 0.25 /m, scrolling) times per-surface amplitude (asphalt 0.026, puddle 0.004, walk 0.012, block 0.012, plaza 0.003), mostly along `rup`, 22% sideways; 5 `textureLod` taps at offsets 0, +-0.5, +-1 times `spread` along `rup`, weights 0.3, 0.22, 0.22, 0.13, 0.13, at `lod = log2(max(spread * texHeight * 0.55, 1))`; spread per surface asphalt 0.075, puddle 0.006, walk 0.075, block 0.085, plaza 0.012 (uv units). Weight `mirror = mix(0.07, 1, (1-cosT)^4) * gloss * uWet`, gloss asphalt `0.5+0.5(damp-0.5)`, puddle 0.95, walk 0.24, block 0.16, plaza 0.75 | ripples scroll with `uTime` | **T**: 5 trilinear taps from a mip chain; 2 value noises (16 hashes); dependent reads | `:293-302, 323-341` | 574+1330 / 361+827 | signature |
| GND-04 fake reflection (low; also computed under the real one) | Sky colour in the road, darker in tall districts, a sun glint, and streaks of neon from the block beside the road pointing at the viewer | `skyR` from the reflected direction (horizon, mid, top bands) times `mix(0.45, 0.07, canyon)`, canyon = `clamp(tall*4)`; glint `pow(max(dot(rh, sunh),0), 900) * exp(-((rdir.y - sun.y)/0.1)^2) * sunBottom * 0.4`; streaks: two value noises over the **bearing** from the camera (512 and 128 cells round the circle), colour `mix(cellCol, mix(magenta, cyan, nB), 0.4) * (0.03 + 0.5 canyon) * (0.25 + 0.75 exp(-sdCurb/6)) * (0.3 + 1.4 nA^2)` | none | 2 noises (16 hashes), 1 atan, 1 pow 900 | `:304-321` | 1267 / 793 | supporting (low tier's whole wet look) |
| GND-05 neon curb | A neon line along every block edge, in the cell's palette colour, with rounded corners and a soft spill on the wet ground both sides; from the air it draws the whole street grid in colour out to the horizon | `g_line(sdCurb + 0.14, 0.14, fwidth(sdCurb)) * cellCol * 2.6`; spill `cellCol * 0.06 * exp(-|sdCurb|/max(2.4, fw))*(2.4/..)` | none | 1 pow (g_line) | `:346-351` | in GND-13 | signature |
| GND-06 lane markings | Ice-white dashed lane dividers (street at 4 m, avenue at 6 and 10 m from centre; half-width 0.07; dashes 10 m period, 35% on) and solid edge lines (0.55 m inside the curb, half-width 0.06, at 55%); stop 1.6 m outside the cross road's building line | `g_line` and `sc_pulse`, x `LIGHT.paint 1.5`, masked by `open` | none | per axis: 3 g_line, 1 pulse | `:130-143` | 2699 / 1448 (whole `g_marks`, GND-06..10) | supporting |
| GND-07 street centre line | Double yellow line, lines at +-0.24 m, half-width 0.06, L2 1.9 | `g_line(a - 0.24, 0.06, fl) * yellow * 1.9` | none | 1 g_line | `:146, 152` | in GND-06 | supporting |
| GND-08 avenue median tube | On avenues: violet median edges at +-2 m (half-width 0.08, 1.3) and a centre tube of light (half-width 0.17, L2 2.8) alternating cyan/magenta from one avenue to the next, with 20 m dashes of extra brightness flowing at 10 m/s | `tubeLevel = (0.6 + 0.4 mix(0.5, flow, uMotion)) * (1 + 0.35 uBeat.x uMotion)` | flows with uTime; **pulses +35% on the beat** | 2 g_line, 1 pulse | `:147-154` | in GND-06 | supporting (a strong line from above) |
| GND-09 zebra crossings | White stripes, 1.4 m period, 50% duty, across the carriageway where the cross road's sidewalk zone is (from cross curb + 0.8 to cross building line - 0.5), L1 0.62 | `g_band` x `sc_pulse` | none | 2 bands, 1 pulse | `:156-159` | in GND-06 | subtle |
| GND-10 stop bars | Signal-red bar 0.7 to 1.25 m outside the cross road's building line, only on the lanes driving towards the crossing (keep right), L2 2.1 | `g_band(ad, cK+0.7, cK+1.25) * g_band(a, ...) * step(0, lat*crossD*flip)` | none | 2 bands | `:161-164` | in GND-06 | subtle |
| GND-11 sidewalk | Slightly lighter indigo slabs, 2 m, with dark joints (half-width 0.03) and per-slab tone | `(0.021, 0.017, 0.043) + ambient*0.5`, `(1 + 0.4 tone + 0.25 grain)(1 - 0.6 joint)`; tone = `sc_hash21` of the wrapped slab index | none | 2 sc_line, 1 hash21 | `:253-258` | 500 / 378 | subtle |
| GND-12 block floor | Between buildings: dark floor with a faint 8 m grid in the cell colour | `(0.011, 0.0085, 0.027) + ambient*0.4 + cellCol*(0.008 + 0.16 grid)`, grid half-width 0.05 via `g_grid` (fades to its average) | none | 2 g_grid | `:260-263` | 314 / 198 | subtle |
| GND-13 compose / block tint | Sum: `base + lamp pools + refl*mirror + (curb + marks + plaza + spark)*uGlow`, then `sc_fog`. Block tint is the cell colour reaching the ground only through the curb, spill, floor grid and plaza | `base = asphalt*road + walk*walkCol + mix(floor, plaza, plazaFlag)*inBlock`, `*= mix(1.5, 1, uWet)` (no-op, uWet = 1) | | fog: 3 exp, 2 normalize | `:343-353` | 720 / 504 | (mechanism) |
| GND-14 plazas | Plaza cells: polished dark floor (gloss 0.75, near-mirror), a bright 8 m grid (half-width 0.08, L2 2.0) dimmed 60% in the ring zone, concentric rings every 12 m (half-width 0.14, L2 2.6) from 6 to 54 m radius, a hub disc of 4 m | rings `g_grid(r, 12, 0.14, fr)` with a radial footprint; ring colour `mix(cellCol, white, clamp(0.18 + 0.8 wave))`; wave `exp(-|r - beatFrac*62|/7) * (1 - 0.7 beatFrac) * uMotion`; grid brightness `x(1 + 0.9 wave)`, rings `x(0.42 + wave)`, hub `x(0.3 + 0.5 uBeat.x uMotion)` | **a ring of light sweeps out to 62 m on every beat**; hub pulses | 3 g_grid, 1 exp | `:265-279` | 1117 / 740 | supporting |
| GND-15 lamp pools | Soft pools of orange or cyan light on the ground under the lamp rows, weak on the road (0.04 of lamp colour), stronger on sidewalks (0.2) and block floors (0.12) | Analytic: lamps are periodic, so per axis the nearest row is at lateral `roadHalf - 1.7` and along `fract(along/spacing)`; Gaussian sigma 5 m convolved with the pixel footprint (`sqrt(s^2 + fw^2/4)`); fades to the row average when lamps are under 2 px | none | 4 exp, 4 sqrt (per 2 axes) | `:169-179, 237-238, 349` | 688 / 411 | subtle (supporting at street level) |
| GND-16 far-field sparkle | Beyond the far fade, where the buildings have sunk: a scatter of small twinkling points inside blocks (not plazas), warm (1, 0.7, 0.4) or the cell colour, so the plain still reads as city; gone once a pixel spans 120 to 260 m | Two octaves of "at most one light per s-metre cell", s = 25 x 2^level (level from the footprint, clamped -3..6), 30% of cells lit, pixel-sized Gaussian `exp(-0.9 |d/fw|^2)`, blended between octaves; x2.6 | twinkle `0.7 + 0.3 sin(1.7t + 60h)` | 2 `sc_hash33` (10 hashes), 2 exp | `:183-191, 281-291` | 557+790 / 277+538 | subtle (T13: the far plain stays sparse by decision) |
| GND-17 lamp posts | Dark thin poles bending into an arm, with a flat L3 head (7 x mix(lamp, white, 0.5)); within 520 to 760 m of the camera | Instanced (above). Vertex: snap the lattice to the camera in 640 m steps, `sc_wrap`, fade by `1 - smoothstep(520, 760, dist)` (scales the post to nothing), lift vertices above 3 m to the lamp's head height, rotate to face the road, **thicken the pole to at least 1.1 px** (`radial * max(1, 0.55 metresPerPixel / r)`), then `sc_place`. Fragment: pole `(0.016, 0.013, 0.034) + ambient*0.4 + lamp*0.1 smoothstep(0.55,1, height)`, head L3; fogged | none | V (4,096 x 24 verts) | `shaders.ts:357-407`; `layout.ts:224-272` | 2261+2242 / 1329+1526 | subtle |
| GND-18 lamp glows | A glow at every lamp head in the tile: rows of orange and cyan points along every street out to the far fade | Instanced quad, `sc_place(head, 0)`, half-size 2.2 m but at least 2 px (`sc_minSize`); gain `farFade * (2.2/size)^1.35 * (1 - fogAmount)`; fragment: halo `exp(-r^2 mix(5.5, 2.3, vFar)) * (1 - smoothstep(.55, 1, r)) * 0.55` + core `exp(-110 r^2) * 6` near, spread into the halo `* 1.6` when held at minimum size (`vFar = 1 - ratio`), core tinted 60% white; additive | none | V-light; small O (25,600 tiny additive quads) | `shaders.ts:409-448`; `index.ts:95-127` | 1557 / 990 | supporting |

Ground shader cost [I, counted]: with `G_REFLECT`, per pixel about 76 `sc_hashu` (8 value noises = 64,
2 `sc_hash33` for the far field = 10, slab 2), 4 `texelFetch`, 5 `textureLod`, 3 `fwidth`, 2 full
`g_marks` (8 `g_line` with `pow`, 4 `g_band`, 3 `sc_pulse` each), about 13 `pow` (including one `pow(x,
900)`), about 15 `exp`, 1 `atan`, the fog. No per-pixel branches (all masks multiplied). Without
`G_REFLECT`: 2 fewer noises and no taps. It runs on every ground pixel not hidden by a building or car;
the order trick (`renderOrder 1`) relies on early-z.

### 3.3 Buildings (`src/layers/buildings/`; 3 draw calls)

#### Geometry and counts

- Unit **box** (`geometry.ts:23-51`): 4 side faces + top, no bottom; 20 vertices, 10 triangles; per-vertex
  `aFace = (faceId 0..3 sides / 4 top, u 0..1, v 0..1)` and normals.
- Unit **cylinder** (`geometry.ts:53-89`), 28 segments (`index.ts:19`): wall with a duplicated seam column
  (58 vertices, 56 triangles) + cap fan (30 vertices, 28 triangles): 88 vertices, 84 triangles. Wall face
  id 0, u runs once round.
- Instances: one per plan box, every tier (17,001 at seed 1984 [P]; the packer ignores tier and density,
  `pack.ts:45-89`). Square and round boxes go to two meshes sharing **one** material (`index.ts:51-66`).
  Round share: 6% of downtown-eligible towers or 12% (`src/city/massing.ts:206`); exact count not
  determined. Triangles therefore about 170 k (all square) plus 74 per round box per pass [I].
- Per-instance attributes (`pack.ts:7-23`): `aPos` (centre x, base y, centre z), `aSize` (x, y, z), `aStyle`
  (style, palette A, palette B, flags), `aSeed` (box seed, building seed `hashUnit(planSeed, building,
  0x5b)`, roof height of the whole building without spires). 13 floats per instance.
- **Aviation lights** (`index.ts:68-82`, `pack.ts:103-121`, `shaders/lights.ts`): one additive quad per
  `roofLight` site, `renderOrder 300`, reflected.

#### How the shader is organised

- **Vertex shader decides, fragment shader draws** (`shaders/vertex.ts`, T05 decision). Per vertex:
  `p = sc_place(aPos, position*aSize)`; face size in metres `W` (side faces: x or z size; cylinder wall:
  `pi * sx`; top: x size) and `H` (side: y size; top: z size); then **8 `sc_hash33`** (40 integer hashes)
  from the quantised box, building and face seeds, and every facade choice, sent as 14 vec4 varyings, 12
  of them `flat` (`shared.ts:29-54`): `vPu` (render position, u in metres), `vNv` (normal, v in metres),
  `vFace` (W, H, face id, flags), `vSeed` (face seed, building seed, style, base y), `vGrid` (window cell
  w/h, glazed share u/v), `vLit` (lit share, zone size in cells, accent share), `vDeco` (band spacing,
  fin spacing, trim half-width, trim gain), `vPanel` (u0, v0, w, h), `vPanelK` (kind, LED pitch u/v,
  seed), `vShop` (height, bay width, seed, sign height), `vC1`, `vC2` (window colours, roof height,
  variant), `vTrimA`, `vTrimB` (trim colours, panel palette indices). WebGL2 guarantees 15 varying vectors;
  this uses 14.
- **Building-level vs face-level randomness**: hashes `hb, hc, hd, he` from the building seed (so all boxes
  of a setback tower share window size, lit share, colours, trim, bands, fins); `hx` per box (zones);
  `hf, hg, hh` per face (shop bays, panels).
- **Fragment** `main` (`fragment.ts:159-180`): `fw = fwidth(face u,v)` taken first; `uv` clamped to the face
  (MSAA silhouette guard: an unclamped coordinate overshot by hundreds of metres and an `exp` produced
  1e30, which bloom smeared over the frame, T05 surprise); branch on flat data: top face -> `sb_roof`,
  crown -> `sb_crown`, spire -> `sb_spire`, else `sb_facade`; `clamp(col, 0, 12)`; `sc_fog`.
- **`sb_even(c, p) = c / max(luma(c), 0.05)^p`** (`shared.ts:60`): palette colours equalised in luminance,
  power 0.75 for tubes and signs, 0.5 for windows, so a violet tube blooms like a cyan one (T05 decision).
- **`sb_tube(d, w, fw)`** (`panels.ts:7-13`): `sc_line` with a hot core and dimmer shoulders when several
  pixels wide, and a **floor of 0.3** under the sub-pixel dimming so far towers stay outlined.
- Wall: `sb_wall() = (0.011, 0.007, 0.032) + ambient*0.45` (`tops.ts:4`).

#### Facade style parameters (`vertex.ts:56-95`; `mix(a, b, hash)` per building)

| Style | Window cell w x h (m) | Glazed share u, v | Lit share |
|---|---|---|---|
| default (crown, spire use it nominally) | 3.0 x 3.6 | 0.6, 0.55 | 0.45 |
| 1 shaft (punched) | 2.4-3.6 x 3.3-4.0 | 0.42-0.74, 0.42-0.66 | 0.30-0.62 |
| 2 glass (curtain) | 1.5-2.8 x 3.5-4.2 | 0.86-0.94, 0.86-0.94 | 0.30-0.60 |
| 3 slab (ribbon) | 4.5-11 x 3.2-3.9 | 1.0, 0.36-0.60 | 0.38-0.72 |
| 4 strip (vertical) | 2.0-3.6 x 7-16 | 0.30-0.60, 1.0 | 0.42-0.78 |
| 0 podium | 3.6-6.5 x 4.0-5.2 | 0.70-0.90, 0.55-0.80 | 0.50-0.85 |
| 7 mega | 2.8-3.6 x 3.8-4.4 | 0.55-0.80, 0.50-0.70 | 0.34-0.52 |
| 8 kiosk | 2.6 x whole height | 0.86, 0.80 | 1.0 |

Cells are then rounded so a whole number fits the face (no window cut by a corner). Zones: blocks of 9-30
m by 14-64 m (in whole cells) sharing a mood; accent share 0.08-0.35.

#### Features

| Id | What it looks like, when | How it is made (key constants) | Motion / beat | Cost | Source | Bytes | Class |
|---|---|---|---|---|---|---|---|
| BLD-01 massing | Thousands of dark indigo boxes and round towers on the block grid: podiums, shafts, setbacks, crowns, spires, megatowers to about 1,080 m; sink into the ground between R0 and R1 | Instanced unit box / 28-gon cylinder, `sc_place` per box anchor (so each box sinks whole) | none | V: about 17k x 20 to 88 verts, each running 8 hash33 + the spec, twice per frame with the reflection | `vertex.ts:18-39`; `geometry.ts` | 1470 / 949 (+ geometry.ts 2414 TS, pack.ts 2762 TS) | signature |
| BLD-02 window grid | Rows and columns of windows on every face, sized per style (table above), framed glass in the wall | `g = uv/cell`; `mask = sc_pulse(g.x - m0.x, duty.x, gf.x) * sc_pulse(g.y - m0.y, duty.y, gf.y)` (box-filtered, so far grids average instead of shimmering); per-axis detail `dx, dy = sc_detail(1, gf)` | none | 2 pulses | `fragment.ts:42-51` | 3341 / 2217 (BLD-02..07 together) | signature |
| BLD-03 lit pattern | Some windows lit, in zones (dark, ordinary, busy), a few rows lit end to end, accent-coloured zones, a slow drift of windows switching | per window `hz` (zone), `hr` (row), `hw` (window) hashes; `pZone = clamp(lit*(0.25 + 1.5 smoothstep(.15,.9,hz)))`; 7% of rows all lit; 14% of windows re-roll every 1/0.06 = 16.7 s on their own clocks; at distance blends to the zone, row and facade averages per axis (`amount = mix(pZone + 0.07(1-pZone), mix(pRow, lit, dx), dy)`) | drift every ~17 s | 3 hash calls (11 hashes) | `fragment.ts:53-63` | in BLD-02 | signature (zones survive distance) |
| BLD-04 window colours | Warm amber, cool cyan or the building's palette colours, with dimmer windows deeper in hue rather than greyer; curtain glass grades from one colour at the street to the other at the roof | Vertex picks a pair per building: 30% warm `(1,0.5,0.15)*0.9` + palette A; 20% cool `(0.3,0.82,1)*0.8` + palette B; 28% A + B; 22% A-warm mix + cool (palette via `sb_even(.,0.5)*0.7`); fragment chooses per window by accent share (0.92 in 26% of zones), `pane = mix(pane^2/max, pane, h) * (0.45+0.55h)`; mean `* 0.75` for distance | none | ALU | `vertex.ts:109-122`; `fragment.ts:64-70` | 507 / 367 (+ BLD-02) | signature |
| BLD-05 rooms behind the glass | Seen close, each lit window shows a box room: lit ceiling with strips, dim floor, walls with bands, doorways on the back wall, parallax as you move | Interior mapping, no loop: ray-box hit in room units (`sb_roomHit`), room = one cell wide, a floor high, 4.5 m deep; per surface brightness (ceiling 1.0/1.8 strips, floor 0.3, back wall 0.6+0.3y + door, sides banded) `* mix(1.2, 0.5, depth)`; only when both window axes are resolvable (`dd > 0.01`), else 0.85 | parallax only | B (per-pixel, but coherent by distance); 3 divisions | `street.ts:8-36`; `fragment.ts:71-76` | 409+576 / 322+389 | subtle |
| BLD-06 glazing bars | Wide panes split by thin mullions (0.05 m) and tall ones by floor slabs (0.12 m) | `parts = round(paneSize / (1.7, 3.8))`, `sc_line` on the in-pane coordinate, near only | none | 2 lines | `fragment.ts:77-82` | in BLD-02 | subtle |
| BLD-07 glass and sky reflection | Unlit glass a little lighter than the wall, catching the sky colour at grazing angles (curtain glass and kiosks double), with a faint trim-colour gradient up the tower | `glass = wall*0.45 + sb_sky(reflect(view, n)) * min(fresnel, 0.45) * 0.3 * glassy + mix(trimA, trimB, heightFrac) * 0.02 * glassy`; `sb_sky` = cheap 3-band sky towards/away from the sun | none | 1 pow | `fragment.ts:13-21, 86-90` | 404 / 338 | subtle |
| BLD-08 window reveal | A thin rim (0.13 m) round each window catching wall and window light, so the glass sits in the wall | Second pulse pair widened by the rim, minus the mask | none | 2 pulses | `fragment.ts:91-94` | 364 / 207 | subtle |
| BLD-09 street wash | Walls lit faintly by the street glow near the ground | `wall += (trimA + trimB) * (0.002 + 0.012 exp(-y/22))` | none | 1 exp | `fragment.ts:38-40` | in BLD-02 | subtle |
| BLD-10 edge trim | Neon tube along the roof line of every face and up every vertical corner (not on round towers), palette A, L2; half-width 0.14-0.3 m (x(1 + roofHeight/300)), megatower and landmark boxes 0.8 m and gain 2.2, kiosks 0.1; plus a soft glow `0.05 exp(-0.7 d)` | `sb_tube(et - tw, tw, fw.y)`, `sb_tube(eu - tw, tw, fw.x)`, gain 1.3-2.0 x uGlow; colour `sb_even(A, 0.75)` | none | 2 tubes, 2 exp | `fragment.ts:111-119`; `vertex.ts:103-107, 182` | 364 / 264 | signature (what is left of a tower at 2 km) |
| BLD-11 light bands | Horizontal neon bands every 4 to 15 floors (rounded to whole window rows), not on the base or roof line, half-width 0.18 or 0.42 m, palette B, x0.75 gain, with a soft halo; on 55% of buildings and every megatower; hidden behind signs and shops | `sc_line(d, bw, fw.y) * sc_detail(s, 4 fw.y)` | none | 1 line, 1 exp | `fragment.ts:127-135`; `vertex.ts:98-100` | 436 / 258 | supporting |
| BLD-12 fins | Thin vertical tubes (half-width 0.1 m) every 6 to 22 m on mullion lines, palette A or B, x0.7 gain; on 36% of square buildings, 70% of round ones, never kiosks | `sc_line(d, 0.1, fw.x) * sc_detail(s, 4 fw.x)` | none | 1 line | `fragment.ts:136-143`; `vertex.ts:101-102` | 377 / 235 | supporting |
| BLD-13 shop fronts | Along every street-level face (flag `street`, not spires or crowns): a band about 6.6 m high (whole window rows; strip 6.5 m, mega 3 rows, kiosks full height) split into bays of 5-9 m: 0.3 m piers, a low plinth to 0.45 m, glass up to the sign; a third lit warm white, the rest soaked in one palette colour | `cover = clamp((hS - v)/fw.y + 0.5)`; bay index from u; 2 `sc_hash33` per bay; `light = 1/3 white (1,0.86,0.68), else mix(warm, colour, 0.88)` | none | 10 hashes + shop room | `street.ts:80-123`; `vertex.ts:124-134` | 2406 / 1622 (window part) | supporting (signature at street level) |
| BLD-14 shop interiors | Close up: each shop a room 7 m deep with ceiling strips, a floor that catches the light, back wall of posters (palette colours) and side shelves of goods; dark goods silhouettes standing in the window (0.55 m columns); glazing bars (2-4) and a transom at 72% | Interior mapping as BLD-05 with `sb_shopRoom`; only when bays are over about 9 px (`near = sc_detail(bayW, 9 fwm) > 0.01`) | parallax | B; +5 to 7 hashes | `street.ts:40-67, 103-114` | 1298 / 961 | subtle |
| BLD-15 shop window neon shapes | A neon ring (20%), triangle (18%) or diamond (14%) hung in the window, palette colour, x2.4 | `sb_tube` on an SDF (`sb_triangle` for the triangle) | none | small | `street.ts:70-77, 115-119` | 240 / 180 (+ in BLD-13) | subtle |
| BLD-16 shop sign strips | A strip above each shop window (1.3-2.0 m high, margins 0.5-1.7 m), L2 x2.1: 40% scrolling-free glyph text on a 9-row LED grid, 20% two horizontal tubes, 20% a light box with glyphs cut out, 20% chasing theatre bulbs; 20% of signs blink; the sign washes the fascia | `sb_glyph` (5x7 pseudo-glyphs from hashes, mirrored so they read as characters); detail fade at `sc_detail(1, 0.5 max(gf))` | bulbs chase at 4 steps/s, blink 0.6-1.6 Hz | +6 hashes (glyph) | `street.ts:125-159`; `panels.ts:17-24` | 1906 / 1281 + 432 / 356 | supporting |
| BLD-17 shop cornice | A tube (half-width 0.09 m, palette B, x0.8 gain) along the top of the shop band for the whole block length, and a wash on the wall above (`0.04 exp(-d/4)`) | `sb_tube(v - hS, 0.09, fw.y)` | none | 1 tube, 1 exp | `fragment.ts:121-126` | 319 / 150 | supporting |
| BLD-18 framed sign panels | Big animated LED billboards on facades: framed panels (dark one-LED border inside a palette-B tube frame at 0.3 m, half-width 0.16, x1.7), 12 to 60 m tall (40 to 130 m on megatowers), set in by 8-24% margins at a hashed height; LED pitch 0.6-1.2 m (x2 on megatowers), at least 6 LEDs, 78% LED duty; on square faces at least 14 m wide with 9 m free, on 30% of eligible faces (50% podium, 90% mega) | `sb_panel` (`panels.ts:27-146`): pattern evaluated at each LED centre (piecewise constant), only the LED grid filtered with `sc_pulse`, pattern fades to its average brightness `avg` when LEDs go sub-pixel; colour `mix(sb_even(palA), sb_even(palB), tone)`, hot LEDs towards (1.6); `col = (0.012, 0.008, 0.03) + pc * led * inner * (0.03 + I * 1.45 * uGlow)`. Kind = `floor(hf.z*8)`, uniform over the 8 kinds below | see kinds | B (8-way on flat data: coherent); +5 to 11 hashes | `panels.ts:27-50, 129-146`; `vertex.ts:136-178` | 749+884 / 593+556 (frame) + 2332 / 1621 (vertex panel logic) | supporting |
| BLD-18a chevrons | Chevrons marching up or down | `ph = (row + |col-centre| * ratio * sign)/per + 0.7 t sign`, per 6-11 | 0.7 periods/s | ALU | `panels.ts:51-58` | 353 / 224 | (kind) |
| BLD-18b equaliser | 12 bars that jump on every beat and fall back, top LED hot | `lv = (0.18 + 0.82 hash(bar, uBeat.z, seed)) * (0.42 + 0.58 pulse)`; gaps between bars | **driven by `uBeat`: new heights each beat, decaying with the pulse** | 1 hash31 | `panels.ts:59-70` | 560 / 374 | (kind) |
| BLD-18c rings | Circles, squares or diamonds growing out of the centre | `r` = Euclid/Chebyshev/Manhattan, `ph = r/(5..10) - 0.55 t` | 0.55 periods/s | ALU | `panels.ts:71-78` | 401 / 251 | (kind) |
| BLD-18d wipes | 3-6 stacked bands sliding against each other | per band hash, `ph = x(0.6+h) + dir t(0.1+0.22h) + 7h` | slow | 1 hash31 | `panels.ts:79-88` | 415 / 260 | (kind) |
| BLD-18e checker shimmer | Blocks of 2-4 LEDs flickering on and off | per block hash33, re-rolled at 0.5-2 Hz | flicker | 1 hash33 | `panels.ts:89-97` | 360 / 243 | (kind) |
| BLD-18f rain | A bright head falling down each column with a cubic tail | per column hash33, speed 7-23 LEDs/s | falls | 1 hash33 | `panels.ts:98-107` | 410 / 229 | (kind) |
| BLD-18g striped sun | The synthwave sun in magenta to yellow with scrolling cut-outs, on a sign | disc radius 0.43 min(size), 11 stripes in the lower 56%, `fract(y*11 - 0.18 t)` | scrolls | ALU | `panels.ts:108-118` | 459 / 323 | (kind) |
| BLD-18h glyph text | Lines of invented 5x7 glyphs scrolling sideways | `sb_glyph(col + floor(t(5+9h)), row)` | scroll 5-14 LEDs/s | 3 to 7 hashes | `panels.ts:119-127` | 307 / 188 | (kind) |
| BLD-19 effect towers | About 7% of eligible towers (shaft, glass, strip; not podium, slab or mega; faces over 9 m wide with 24 m above the shops): the **whole facade** plays one pattern with its windows as the LEDs: equaliser (3% of all eligible), rain (1.7%), chevrons (1.5%), wipes (1.3%), in the building's palette A/B | Same `sb_panel` with `SB_WHOLE` added to the kind; LED pitch = window cell, LED shape = window glazed share, no frame | equaliser on the beat | as BLD-18 | `vertex.ts:143-150` | in BLD-18 | supporting (very visible where present) |
| BLD-20 ring signs | Round towers: a band of LED sign one or two window rows high wrapping all the way round, at 30-85% of the height; kinds glyph text 40%, chevrons 20%, wipes 20%, checker 20%; one visible joint where the unrolled wall meets (T05 gap, left as is) | `vertex.ts:168-178`, drawn by `sb_panel` | as kinds | as BLD-18 | `vertex.ts:168-178` | in BLD-18 | subtle |
| BLD-21 megatower spine | On every face of a megatower: a wide band of light up the middle (half-width `max(2.5, 0.04 W)` m, palette B x1.35) with dashes climbing it (26 m period, 7.8 m/s), flanked by two palette-A tubes (half-width 0.35 at +1.6 m), and a broad light band (half-width 1.5 m, x0.85, 30% towards white) 5 m under each tier's parapet | `fragment.ts:144-154` | dashes climb continuously | 1 pulse, 1 tube, 1 line | `fragment.ts:144-154` | 639 / 360 | signature (megatowers dwarf everything) |
| BLD-22 crowns | Lit caps (style 5) on top of towers, palette A pattern x(0.85, +0.5 on landmarks): 40% vertical louvres (0.9-2 m spacing, brighter at the bottom), 30% horizontal bars (about 1.4 m), 30% a chase of segments (5-10 m) running round; top, bottom and corner tubes in palette B pushed 25-65% towards white | `sb_crown` | half the crowns **pulse +50% on the beat**; the chase runs at 0.35 periods/s | 2-3 pulses, 3 tubes | `tops.ts:55-81` | 1242 / 963 | supporting (skyline accents) |
| BLD-23 spires | Thin masts with a bright palette-A core line (half-width 0.2 W), rings every 7 m (12 m on megatowers) in palette B 50% white, a pulse of light climbing the mast (60/120 m period, 15/30 m/s), and a glow fading up the mast; spire tops are a flat palette-A L2 | `sb_spire`; spire roof in `sb_roof` (`tops.ts:16`) | climbing pulse | 2 lines | `tops.ts:84-97` | 634 / 498 | supporting |
| BLD-24 roof parapet | Thin tube round the roof edge (at 0.15 m + tw inside, half-width 0.8 tw <= 0.32 m, x0.7) and its spill on the roof deck | `sb_tube(e - tw - 0.15, ...)` where e = distance to the edge (or radius for round) | none | 1 tube, 1 exp | `tops.ts:7-21` | 2095 / 1489 (whole roof) | subtle (visible from above) |
| BLD-25 roof plant | 7 m grid of hinted cooling units (34% of cells), vents, and small lights (20%) warm or palette B, away from the edge | per cell hash33; lights fade to 0.012 average | none | 5 hashes | `tops.ts:23-37` | 824 / 584 | subtle |
| BLD-26 helipads | On 40% of exposed roofs wider than 30 m: a dark disc, ring at 8 m (half-width 0.3) and an "H", yellow or palette B | `tops.ts:39-50` | none | small | `tops.ts:39-50` | 568 / 393 | subtle |
| BLD-27 aviation lights | Red (palette 6, `sb_even`-like 0.75 power) glow sprites on spire tops and roofs over 140 m; three habits per site: slow beacon (45%), double flash (35%), breathing steady lamp (20%); never smaller than 2.2 px; dimmed by fog | Vertex: `sc_place`, hashed phase at 0.55-0.9 Hz, `level = mix(0.7, 0.12 + flash, uMotion)`, size `max(w*3.2 m, 2.2 px)`; fragment `core exp(-22 r^2)*7 + halo^2*0.9`; additive, reflected | blink | V-light | `lights.ts:4-42` | 1504 / 1069 | supporting |
| BLD-28 level of detail | Patterns fade to their averages instead of shimmering: windows per axis (rows survive along an avenue after columns blur), rooms and bars skipped under ~2 px, bands and fins at 4x footprint, shop interiors at 9x, LED patterns to `avg`, roof plant at 3x, sign glyphs; `sb_tube` keeps 30% of a sub-pixel tube; far fade sinks whole boxes | `sc_detail`, `sc_pulse`, `sb_tube` floor, `sc_place` | | | throughout | | (mechanism, essential) |

Building fragment cost [I, counted]: a typical facade pixel: 1 `fwidth`, 3 hash calls (11 `sc_hashu`),
4 `sc_pulse`, 2 `sb_tube`, about 6 `exp`, 1 `pow` (fresnel), the room hit near the camera, then `sc_fog`.
Shop pixels add about 23 hashes and a second room hit; panel pixels add 5 to 11 hashes. Branches are on
flat (per-instance) data except `dd > 0.01` and `near > 0.01`, which are coherent by distance. Vertex cost
is high for a vertex shader (40 hashes + about 100 lines), multiplied by about 340 k+ vertices per pass and
run in both passes.

---

## 4. Importance and where it could be cheaper

### 4.1 Classes at a glance

- **Signature**: SKY-01 gradient, SKY-02/03 striped sun, SKY-09 mountains (towards the sun); GND-03 wet
  reflection, GND-05 neon curbs; BLD-01 massing, BLD-02/03/04 windows (grid, lit zones, colours), BLD-10
  edge trim, BLD-21 megatower spine. Plus the mechanisms: far-fade sink, fog, bloom, neon tone curve.
- **Supporting**: SKY-04 halo, SKY-05/06 stars, SKY-10 haze; GND-01/02 asphalt and puddles, GND-04
  (the low tier's wet look), GND-06/07/08 markings and median tube, GND-14 plazas with the beat wave,
  GND-18 lamp glows; BLD-11 bands, BLD-12 fins, BLD-13/16/17 shop fronts and signs, BLD-18 sign panels,
  BLD-19 effect towers, BLD-22 crowns, BLD-23 spires, BLD-27 aviation lights.
- **Subtle**: SKY-07 star band, SKY-08 clouds, SKY-11 horizon lights; GND-09 zebras, GND-10 stop bars,
  GND-11 slabs, GND-12 block floor grid, GND-15 pools, GND-16 far sparkle, GND-17 posts; BLD-05 rooms,
  BLD-06 bars, BLD-07 glass sky, BLD-08 reveal, BLD-09 wash, BLD-14 shop interiors, BLD-15 window
  shapes, BLD-20 ring signs, BLD-24/25/26 roof parapet, plant, helipads.

These classes are my judgement from the code and the plans' descriptions [I]. Nobody has judged the
original in motion on a real display (T13 Outcomes); the open human checks H-T03-1 (sun), H-T04-1 (wet
look) and H-T05-1 (facade variety) bear directly on them.

### 4.2 Cheaper with little visible change [I]

**Pipeline**
- Reflection pass: draw buildings in it with a reduced shader (trim, bands, averaged windows, signs as
  their `avg` colour) and skip rooms, shops, panels, roof detail. The ground blurs the mirror with 5 taps
  at a mip level of 2 to 5 on asphalt (spread 0.075 of the target height); only puddles and plazas
  (spread 0.006 to 0.012) see sharp detail. A quarter-size target or 0.35 scale would also hold for
  asphalt. Skipping the sky's stars and mountains in the mirror is nearly free to the eye.
- Bloom: 7 levels at full-resolution luminance input. A 5-level chain starting from a half-size
  thresholded copy would look nearly the same [I]; radius 0.78 and screen blend define the wide halo.
- MSAA is only used on high; analytic filtering already does most of the antialiasing on facades and
  ground.

**Sky**
- Replace the two `sky_noise3` (3D, 8 hashes each) for clump/band/clouds with 2D noise on a projection, or
  bake star brightness into a small cubemap once per mood; star positions are static (only twinkle moves).
- Mountains: compile rows 3/3/2 instead of 5/4/3, or two ranges instead of three; the third (nearest, cyan,
  amp 0.055) is often under the city line. The sky shader only runs where the city leaves sky visible.
- The whole sky is direction-only plus time; the static part (gradient, mountains, star field, haze, light
  strip without twinkle) could be rendered once into a cubemap per mood change and the sun stripes, twinkle
  and clouds added on top. This is the cheapest path on a phone but costs bytes and a mood-change rebake.

**Ground**
- Value noise count (8 per pixel, 64 hashes) is the main ALU cost. The fine grain (0.2 m) and the second
  ripple field are subtle; dropping them and the 0.125 m `nFine` octave keeps the look [I].
- The fake reflection is computed and thrown away under the real one (`mix(refl, mirrored, uReflAmount)`
  with `uReflAmount = 1`): moving it under `#ifndef G_REFLECT` saves 2 noises, an `atan` and a
  `pow(.., 900)` per pixel at medium/high with no visible change.
- 5 mirror taps could be 3 at a slightly higher mip.
- `g_marks` runs for both axes everywhere; it could early-out by mask (zero inside blocks) if the
  derivatives are taken first, which the code already does.
- Lamp glows: 25,600 instances of which most are past the far fade or under 2 px; the posts lattice is
  already the cheap trick.

**Buildings**
- Facade spec per vertex (8 hash33, ~100 lines) runs for 20 to 88 vertices per box, per pass; computing
  it once per instance on the CPU into attributes, or per box in a texture, removes that, at the cost of
  attribute bandwidth and bytes [I]. In a 64k build the GLSL version is probably smaller.
- Rooms, shop rooms, glazing bars, reveal, glass sky reflection, roof plant and helipads are subtle and
  near-only; they are a large share of bytes (BLD-05/06/07/08/14/15/25/26 about 4.5 kB stripped) and of
  near-field ALU.
- Eight LED kinds can be five (chevrons, equaliser, rings, rain, glyphs) with little loss; the equaliser is
  the only beat-driven one and the most recognisable.
- Overdraw: instances inside one draw are not depth-sorted (three sorts objects, not instances), so
  overlapping towers can shade the same pixel several times with the full facade shader [I]. A
  front-to-back order of boxes (by cell, once per frame or per camera cell) or a depth pre-pass would cut
  it; neither exists in the original.

### 4.3 What cannot be made cheaper without visible change [I]

- Analytic filtering of windows, trim and road lines (`sc_pulse`, `sc_line`, `sc_detail`, `sb_tube`
  floor, `g_line` keep): removing it brings back the shimmer the plans measured and fixed.
- The tone curve with hue hold, and bloom keyed at about luminance 0.82 with a wide radius: the neon
  "glow" and saturated colours depend on both, and on `sb_even` luminance balancing.
- Fog with warm/cool direction and the sky haze band: they hide the tile repeat and make far towers
  dark silhouettes against the horizon glow.
- The wet reflection on asphalt at grazing angles (or at least the fake): the street-level picture is
  half reflection.
- Window zones and per-building colour pairs: variety from 2 km comes from these, not from per-window
  detail.

---

## 5. Per-frame CPU work and GPU hot spots

### 5.1 CPU, every frame, in this part

| Where | What |
|---|---|
| `clock.ts:21-40` | dt clamp, time wrap |
| `engine.ts:218-233` | pose wrap, camera position/rotation, `updateMatrixWorld` (projection only on fov change) |
| `uniforms.ts:90-121` | mood easing: 9 vec3, 1 vec4, 3 floats, 8 palette vec3, a normalise |
| `engine.ts:236-247` | `uTime`, `uLoop`, `uCam`, `uBeat` |
| `post/index.ts:80-81` | adaptive scale update (a few compares), grade seed |
| `reflection.ts:41-62` | mirror camera: `lookAt`, `updateProjectionMatrix`, `updateMatrixWorld`, BIAS x P x V |
| three.js [M] | render-list build and sort, uniform upload per program per pass (shared uniforms: about 30 values plus the 8-entry palette array), state changes; two scene passes plus 15 full-screen passes |
| layers | `update()` empty in sky, ground, buildings; no attribute updates |

T13 measured 0.3 ms CPU per frame for the whole app on the desktop [P].

### 5.2 GPU hot spots [I, from the code; ranking by T13 per-layer times where available]

1. **Reflection pass** (medium, high): a second render of every building instance (full vertex spec and
   full facade shader at 1/4 the pixels), the sky, posts, glows and other layers' reflected meshes, plus
   mipmap generation of a half-float target.
2. **Buildings fragment** (1.3 ms alone at 2560x1440 high on the RTX [P]): moderate per-pixel ALU, high
   coverage of the frame, unsorted instance overdraw, and heavy vertex work (17k instances x 20-88
   vertices x 40 hashes, twice).
3. **Ground fragment** (1.0 ms alone [P]): the heaviest per-pixel shader (about 76 hashes, 9 texture
   reads, 13 pow, 15 exp), but early-z hides it under buildings; full cost wherever the street or plaza is
   visible, for example looking down an avenue or from above.
4. **Sky fragment** (0.8 ms alone [P], but that was the sky filling the whole screen): up to about 216
   hashes per pixel in the mountain band, about 70 in the upper sky; only where the city leaves sky
   showing.
5. **Bloom**: a full-resolution luminance pass plus 13 small passes; bandwidth-heavy on a phone [I] with
   half-float targets.
6. **Effect pass**: full resolution, 3 texture reads (CA) + 1 bloom read + grade ALU.

Derivative use: `fwidth(vP.xz)`, `fwidth(sdCurb)`, `fwidth(sdBlock)` (ground, `shaders.ts:195, 212-213`);
`fwidth(face uv)` (buildings `fragment.ts:163`); `dFdx/dFdy` of the direction and of `tanEl` (sky
`shaders.ts:203-208`). All taken at the top of `main` before any branch (Agents.md rule; on D3D11 a
derivative under a branch drew outlines round cells). The posts and sprites use none.

Overdraw: buildings (unsorted instances, opaque, full shader); additive lamp glows (25,600 tiny quads,
mostly 4x4 px, depth-tested) and aviation lights; the sky is drawn once per uncovered pixel (far plane,
after opaques); the ground after buildings.

Precision: the code relies on `highp` (the desktop reports 23 bits for `mediump`, so precision was never
tested); coordinates stay under about 3,200 m by construction and time under 4,096 s.

---

## 6. Sizes

Source bytes per file (UTF-8, as on disk) and bytes inside `/* glsl */` template literals (including
`${...}` interpolations):

| File | Bytes | GLSL |
|---|---|---|
| `src/contracts/audio.ts` | 400 | 0 |
| `src/contracts/camera.ts` | 877 | 0 |
| `src/contracts/city.ts` | 5,089 | 0 |
| `src/contracts/constants.ts` | 2,633 | 0 |
| `src/contracts/glsl.ts` | 8,873 | 8,071 |
| `src/contracts/layer.ts` | 5,735 | 0 |
| `src/contracts/moods.ts` | 2,718 | 0 |
| `src/contracts/palette.ts` | 1,053 | 0 |
| `src/contracts/quality.ts` | 1,719 | 0 |
| `src/core/clock.ts` | 2,119 | 0 |
| `src/core/math.ts` | 1,357 | 0 |
| `src/core/random.ts` | 1,852 | 0 |
| `src/engine/basicPipeline.ts` | 2,454 | 447 |
| `src/engine/engine.ts` | 12,501 | 0 |
| `src/engine/uniforms.ts` | 4,444 | 0 |
| `src/post/adaptive.ts` | 2,757 | 0 |
| `src/post/grade.ts` | 4,731 | 2,944 |
| `src/post/index.ts` | 4,266 | 0 |
| `src/post/reflection.ts` | 2,495 | 0 |
| `src/layers/sky/index.ts` | 1,951 | 0 |
| `src/layers/sky/params.ts` | 7,336 | 0 |
| `src/layers/sky/shaders.ts` | 16,442 | 14,264 |
| `src/layers/ground/index.ts` | 6,314 | 0 |
| `src/layers/ground/layout.ts` | 11,629 | 0 |
| `src/layers/ground/shaders.ts` | 23,009 | 20,495 |
| `src/layers/buildings/geometry.ts` | 3,450 | 0 |
| `src/layers/buildings/index.ts` | 4,355 | 0 |
| `src/layers/buildings/pack.ts` | 4,363 | 0 |
| `src/layers/buildings/shaders/fragment.ts` | 8,383 | 7,736 |
| `src/layers/buildings/shaders/lights.ts` | 1,665 | 1,384 |
| `src/layers/buildings/shaders/panels.ts` | 6,420 | 6,112 |
| `src/layers/buildings/shaders/shared.ts` | 3,154 | 2,515 |
| `src/layers/buildings/shaders/street.ts` | 7,886 | 7,765 |
| `src/layers/buildings/shaders/tops.ts` | 4,480 | 4,391 |
| `src/layers/buildings/shaders/vertex.ts` | 7,861 | 7,513 |
| **Total** | **186,771** | **83,637 (45%)** |

By area: contracts 29,097 (8,071 GLSL); core 5,328; engine 19,399 (447); post 14,249 (2,944); sky 25,729
(14,264); ground 40,952 (20,495); buildings 52,017 (37,416, 72%).

GLSL stripped of comments and spacing (names kept), from line ranges [measured]: `SC_COMMON` about
4.2 kB + `SC_VERTEX` 1.0 kB; grade 1.6 kB; sky about 9.3 kB as written, about 14 kB after the three range
functions are generated (the range function template is 2.0 kB stripped, its call 0.3 kB, both emitted
three times); ground fragment about 11 kB, posts 1.3 kB, sprites 1.0 kB; buildings vertex 5.1 kB, shared
1.1 kB, facade and `main` 4.9 kB, panels 3.8 kB, street 4.8 kB, tops 3.0 kB, lights 1.1 kB (buildings about
23.8 kB in all). Per-feature raw/stripped sizes are
in the tables above. Note that the original never shipped minified GLSL; three.js string templates are
kept verbatim in the bundle [I: Vite does not minify template literal contents].

---

## 7. What I could not determine

- Exact counts at seed 1984 of round boxes, `roofLight` sites, crowns, spires and effect towers, and so the
  exact building triangle count: they need the plan to be run, which I did not do.
- Why T02 recorded 12 effect draw calls where the code implies 15 full-screen passes.
- Any phone or integrated-GPU cost: the original has no such measurement (T13 Outcomes).
- Whether three's mipmap generation for the reflection target happens every frame as I assume [M].
- How the shipped picture looks in motion to a person: every judgement in the plans is from stills and
  frame differences, and the "importance" classes here are mine.
