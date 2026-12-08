# AGENTS.md

Synthwave City 64k is [Synthwave City](https://github.com/highsierralabs/Synthwave_City) rebuilt as
**one HTML file of at most 65,536 bytes**: the highest fidelity to the original that fits, at a
much lower cost per frame, so that it runs cool on a phone. TypeScript and GLSL on raw WebGL2 and
Web Audio, no runtime dependency, no asset file.

Design lives in [architecture.md](architecture.md) and is not repeated here. This file is how to
work on the build. `§n` means section n of architecture.md. Read §1, §3, §4, §5 and your row in §8
before your first change.

**Evidence tags.** `[O]` observed in this build on this machine (`[O: T04]` names the task).
`[N]` observed in a neighbouring build on this machine at the same pinned versions and carried
over, not yet re-run here: `[N: html]` is the earlier single-file build
(`C:\highsierralabs\Synthwave_City_html`), `[N: city]` is the original
(`C:\highsierralabs\Synthwave_City`). `[W]` from a web source listed at the end. `[I]` inferred,
not tested. `[M]` from memory. When you confirm an `[N]`, `[I]` or `[M]` item here, tell the
orchestrator so the tag becomes `[O]`. When one turns out wrong, say so; the line gets fixed.

## Start here

### Commands

Run from the build folder. Installed and working today [O]:

```
npm ci                                     # install exactly what the lockfile says
node scripts/plans-check.mjs               # every plan parses, dependencies resolve, no path has two owners
node scripts/plans-check.mjs --unowned     # the same, and every file has exactly one owner
node scripts/plans-check.mjs --owner src/engine.ts    # who owns a path
```

Built by T00 and run by the orchestrator on 2026-12-06 [O]:

```
npm run build                  # dist/synthwave-city-64k.html; prints the size, the change, and the room under 65,536
npm run build -- --off FEAT_X  # the same with a feature switch off (repeatable); size and shot take --off too
npm run size                   # build, then the marginal packed bytes of every module against its plan's budget
npm run size -- street         # the same for one module
npm run verify                 # packed against unminified, and culled lists against whole sets, pixel for pixel, 16 views
npm run smoke                  # the packed file from file:// in Chromium (GPU), Firefox and WebKit: errors, requests, first frame
npm run smoke -- --phone       # touch-first emulation: default tier, the frame cap counted, the governor under an injected load
npm run lab                    # dist/lab.html (every picture switch on) and dist/lab-release.html: DEV, not capped, never shipped
npm run serve -- --for 45      # dist/ on 127.0.0.1:5210 only; stops by itself after 45 minutes (no --for: until stopped)
node tests/gov/lab-review5.mjs # after npm run lab: the lab page's probe and labels (by hand; in no gate)
npm run input                  # runs tests/camera/*.input.mjs and tests/app/*.input.mjs with real mouse, key and touch events
npm run typecheck              # tsc --noEmit (product and tests)
npm test                       # vitest run (tests/** only; DEV is true there)
npm run check                  # typecheck + tests + import boundaries + plans-check
npm run check:task -- T06      # the same gates, counted only for the paths that plan owns
npm run gate                   # check + build (fails over 65,536 bytes) + GPU hash check + texture-unit check + verify + plans-check --unowned
npm run gate -- --keep-going   # the same, but runs every step after a failure and still fails at the end, naming the steps
npm run dev -- --layers sky,buildings          # harness with rebuild on save; blocks; prints its URL

node scripts/shot.mjs --layers sky,ground,buildings --view street --t 12 --out shots/T06/a.png
node scripts/shot.mjs          # with no arguments: every flag (--cam, --q, --mood, --post, --size, --frames, --dt, --mode, --param k=v, --off, --cpu)
npx vitest run tests/plan/plan.test.ts -t "deterministic"
```

`shot.mjs` bundles the harness with the layers you name (`probe` is T00's test boxes), opens it
from disk on the GPU, and prints the renderer string, console errors, shader logs, image
statistics, and **draws, vertices and triangles per layer and per pass**, with how many records
of each set were in the visible list. Harness parameters are the original's (`view`, `cam`, `t`,
`q`, `mood`, `seed`, `post`), read from the URL query; `whole=1` (DEV) draws every set whole.
`smoke` only reports the picture until `post` and one of sky, ground or buildings are real, then
requires it not to be empty. `verify` passes a comparison only on an **identical** pair, taking
up to five pictures of each page (`--tries`); if the GPU never gives one, both pages are drawn on
the software rasteriser and must be identical there (printed `same*`). There is no pixel or level
tolerance. The reason: on this GPU one page redrawing the same frame switches between two states
over time (same `F`, `P` and `S`; a last-bit difference that post's grain hash turns into up to
12 levels in thousands of pixels; the software rasteriser nearly always gives one picture: three
of the 16 `verify` views were seen to take one of two, 1 level apart in 13 to 58 pixels, from one
tree [O: review 8's fixes], so shoot a software pair twice before blaming a change). The driver's
cause was not found [O: T00 maintenance]. A whole-app `verify` takes about 80 s. **`npm run build`
takes about 110 s since the squeeze** (it packs every terser set at the packer's full strength and
keeps the smallest file), and the gate with it [O: T16].

T01 creates these [I]:

```
npm run ref:shots              # the fixed reference views, rendered from the original (a scratch copy)
npm run compare -- --view street               # original and this build side by side, with a similarity number
npm run measure -- --file dist/synthwave-city-64k.html   # frame cost: draws, triangles, CPU ms, GPU ms per pass
```

### Who edits this file

The orchestrator. An agent that learns something the next agent needs writes it under Surprises in
its plan; the orchestrator carries it here.

### Source of truth, highest first

1. The operator's instruction in the session.
2. `architecture.md` for design; `src/contracts.ts`, `src/common.glsl` and the stub signatures for
   interfaces. If they disagree, stop and report it; do not pick one.
3. For how a feature should look, sound or behave: the original. Its source is at
   `C:\highsierralabs\Synthwave_City` (read-only), its inventory is in `docs/original/`, and
   `npm run compare` shows it beside this build.
4. What the browser actually does, shown by a run on this machine. It beats this file and memory.
5. This file, for how to work.
6. Your plan, for scope and steps inside the paths you own.

### Never

- Edit a path your task does not own (§8). That includes `src/contracts.ts`, `src/common.glsl`,
  `src/gl.ts` and `src/engine.ts` unless you are T00, and this file, `architecture.md` and
  `docs/RUN_LOG.md`, which are the orchestrator's.
- Write anything outside this build folder. `C:\highsierralabs\Synthwave_City`,
  `C:\highsierralabs\Synthwave_City_html` and every other folder on the machine are read-only.
  Nothing under `C:\RHACO` or `C:\highsierralabs\RHACO` is touched at all.
- Run a git command that writes (`add`, `commit`, `stash`, `reset`, `restore`, `checkout`, `clean`)
  unless you are the orchestrator. Never push, add a remote, or change history.
- Write code for a task whose plan does not exist yet.
- Add a runtime dependency (there are none), or install, remove or upgrade a development package
  outside T00. Never run `npx playwright install` or `npm audit fix --force`.
- Add an asset file, or make the shipped file fetch anything.
- Ship debugging code. Wrap it in `if (DEV)`; the build removes it.
- Decide a change to what is agreed (§7). See "How this run is governed".

### This machine

- Windows 10. PowerShell 5.1 has no `&&`: write `A; if ($?) { B }`. In the Bash tool use forward
  slashes; backslashes in `C:\...` get mangled [N: city].
- **Heredocs mangle backslashes and fail on quotes here** [O: a regular expression written through
  one lost every backslash, 2026-12-06], and a `node -e "..."` command line has its backticks run
  by the shell [O: T00, where it silently emptied lines of a script]. Write every script and long
  file with the file tools, and run it as a file.
- Scratch work goes in `.tmp/T##/` and screenshots in `shots/T##/`, inside this folder; both are
  git-ignored. Do not use a shared temp folder: siblings have overwritten each other's files there
  [N: city].
- A browser driven by a script gets a throwaway profile inside `.tmp/`. Stop every server, watcher
  and browser you start, and check none is left before you report.
- Paths resolve case-insensitively on this disk, so a wrong-case import passes here and fails on
  Linux [N: city]. Match case exactly.
- `core.autocrlf=true` is set machine-wide. `.gitattributes` pins LF and marks `*.html` binary:
  the packed file is UTF-16 and any line-ending rewrite destroys it.
- Node is v24.14.1. Bare `python` is 3.8.6 and is not used by this build.
- Other agents share the GPU and the CPU. Pictures are unaffected; **timings are not**. Only the
  performance task takes timings, with nothing else running.

## How this run is governed

This build is run autonomously by an orchestrating agent (the `go-claude-go` skill) for an operator
who approved the design once and is not watching. Three rules follow.

- The rows under "What is agreed" in `architecture.md` (§7) change only with the operator's
  approval. An agent that finds one of them has to change does not decide it: it records what it
  found and the evidence in its plan, sets the plan `blocked`, and reports to the orchestrator.
- Everything else is decided by whoever owns the path, and logged: in the plan's Decision log, or
  through the orchestrator in `architecture.md` §9 for anything wider than one task.
- The record of the run is `docs/RUN_LOG.md`, written only by the orchestrator. Things that go
  wrong with the run itself (a model limit, a hook that misfired, lost work, a process left
  running) go in your report so the orchestrator can log them.

Executors run on the model the orchestrator names when it starts them. Review rounds are done by
a different model family (Codex), never by the agents that wrote the code.

## The three budgets

Every task is measured against three things, and reports all three.

1. **Bytes.** The only size that counts is the final file. Your plan has a `budget` in marginal
   packed bytes; `npm run size -- <module>` measures it. The cap of 65,536 is hard (§1, R1). When
   your module will not fit its budget, cut in the order your plan's "Optional, first to go" list
   gives, and say what was cut and what it saved. Never spend another module's budget.
2. **Fidelity.** Your plan lists the original's features you are responsible for, by id from
   `docs/original/`. Each ends the task as `kept`, `simplified` (say how) or `cut` (say why and
   what it would cost). `npm run compare` puts the original beside your work; open both images.
3. **Frame cost.** §5 gives each layer a budget in draw calls and a rule for fill. The phone is
   the target: fewer pixels shaded, fewer passes, less overdraw, nothing drawn that cannot be seen,
   nothing computed per frame on the CPU that a shader or `init` could do.

## Writing for the packer

Carried from the earlier single-file build, where each was measured [N: html].

**Measure every size idea; keep it only if the file got smaller.** Intuition about minified size
is often wrong after deflate.

**Structure beats golf.** terser already does the syntax tricks. What it cannot do is change the
shape of the program:

- **Module scope, not objects.** State is module-level `let` and typed arrays; behaviour is
  top-level functions. The bundler puts every module in one scope and terser renames every
  top-level name. Names you choose are free; be descriptive.
- **Property names are not renamed.** Every `.foo` you invent ships as `foo`, every time. So: no
  classes, no `this`, no option bags, no records. A record becomes parallel typed arrays or a
  stride into one array, with exported `const` numbers for the offsets.
- **Platform names are not renamed either.** `createBiquadFilter`, `bindFramebuffer` and
  `addEventListener` ship in full. Deflate makes the second use cheap, so use few *distinct* API
  methods and reuse them.
- **Constants are exported `const` numbers,** which the minifier inlines. Never an object or array
  of constants, never a TypeScript `enum`, namespace, parameter property or decorator: each emits
  run-time code.
- **Same idea, same text.** Deflate rewards exact repetition and punishes near-misses. Write the
  same operation the same way everywhere: same helper, same argument order, same spelling of the
  same number. Prefer a helper in `gl.ts` or `common.glsl` to a private variant that is slightly
  better.
- **Generate, do not tabulate.** A seed and a hash instead of a table. Where a table is the
  honest answer (a chord progression, a drum pattern, a word list), pack it in one string and read
  it with `charCodeAt` or `split`.
- **One string for markup.** A single `innerHTML` assignment and a single `<style>` text.
- **No defensive code** beyond what §5 "Robustness" lists.
- **Types are free.** Annotate everything; cast nothing. `import type` for type-only imports.
- **Never compare a boolean with `=== true` or `=== false`:** the minifier turns `true` into `1`.
- **`DEV`** is a build-time boolean. `if (DEV) { ... }` vanishes from the shipped file.
- **Feature switches** are exported `const` booleans in `src/features.ts` (§4), all on until the
  squeeze sets them. Wrap each optional feature of your plan in its switch, in JavaScript with
  `if (FEAT_X)` and in GLSL with `#ifdef FEAT_X`, so it can be turned off and measured without
  editing your code. You do not edit `src/features.ts`: to see what a cut saves, use the build's
  command-line override (`npm run size -- <module> --off FEAT_X`).
- Target is ES2022 with no down-levelling. Use what the language has.

**In GLSL,** the minifier renames every identifier declared in project shaders, strips comments
and space, and shortens numbers. Globals share one name map across all shaders; locals and
parameters are named per function.

- Write clear names and comments; they cost nothing.
- All GLSL lives in `.glsl` files, never in TypeScript strings, so one minify call sees it all.
  Delete a shader you stop using: a stale file keeps the helpers it calls alive.
- Reserved names the minifier will not touch are listed in §4. A uniform or sampler that
  JavaScript looks up must have a reserved name; nothing else crosses by name.
- `#ifdef FEAT_X` is decided when the shader is bundled, in every build including the harness, so
  no switch name ships. `prog` takes extra defines (`FAR`, `MIRROR`) for variants of one source.
- Anything that looks like a declaration is renamed. Do not hide a type behind a macro, do not
  build a name inside a macro, and do not give your own things the names of built-ins.
- A helper used by two shaders belongs in `common.glsl`: ask with a contract change request. Two
  private copies cost twice.
- A literal used once is cheaper than a named `const`.

## TypeScript 6

- `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax` and
  `isolatedModules` are on; `moduleResolution` is `bundler` [N: html].
- **esbuild strips types without checking them.** A page that runs proves nothing about types;
  run `npm run typecheck`.
- `noUncheckedIndexedAccess` applies to typed arrays: write `a[i]!`, which is erased. Never
  `?? 0`, which ships a branch and hides out-of-range bugs [N: city].
- `.glsl` files import as strings. One file per program serves both stages: fragment code inside
  `#ifdef FS`, vertex code in its `#else` [N: html].
- Never route round a contract with `any` or a cast. File a contract change request.

## Raw WebGL2

`src/gl.ts` wraps the calls. Layers use the helper, never `gl.createShader` and friends directly:
one way of doing a thing is smaller than two.

- Every shader is `header + common.glsl + your text`. Do not write your own `#version` or
  `precision`.
- The uniform block needs no binding call: every block starts at binding point 0, where the
  engine keeps it [N: html]. A program never looks up a uniform by name at draw time.
- Compile everything in `init`, before the first frame. **`prog()` returns at once and the
  programs link in the background; `run()` starts the loop when all are ready** (`ready(fn)` in
  `gl.ts`). So an `init` must not ask anything of a program that waits for its link
  (`getUniformLocation`, `getProgramParameter`, a draw): one such call made the other 26 programs
  queue behind it and cost seconds. Look a uniform up at the first frame (`x0 ||= ...`). Boot
  order: `boot`, every `init` back to back, `govInit`, `cameraInit`, `run`; nothing draws before
  the loop starts. A failure goes to `console.error` and `window.__E` [O: T00 start-up work].
- First frame from a fresh profile on this desktop: Chromium about 1.6 s, Firefox and WebKit about
  7.5 s (neither compiles in parallel here), the original 1.9 s. Linking is nearly all of it: the
  towers (765 ms alone), the air hulls and the ground disc are the heavy programs. `npm run smoke`
  prints the time to the first frame and to its completion on the GPU [O: T00 start-up work].
- **Never call `gl.getError`, `readPixels` or `finish` in a frame** [M]: each stalls the pipeline.
- Geometry comes from `gl_VertexID` where it can. Per-instance data lives in the engine's instance
  store and is read in the vertex shader with `rec(n)` (§3); layers do not make their own instance
  buffers unless their plan says why. **Attribute location 0 is the engine's list id** (the float
  attribute `ID`, declared in `common.glsl`); a layer's own per-vertex attributes start at
  location 1, where `setMesh` puts them [O: T00].
- A `std140` uniform block is active in a program even when the shader does not use it, so a
  standalone test page must bind a buffer at point 0 or the draw fails [O: T00].
- The mirror pass is the main camera's view reflected in the road: the mirror image lines up with
  the main view (sample it at `gl_FragCoord.xy / uRes.xy`), the camera height in `F` is negative
  there, and winding flips; the engine handles the winding [O: T00].
- The projection has near 1 m and no far plane (depth 1 at infinity) [O: T00].
- **Draw only what the engine's visible lists give you** (§3). Do not draw a whole set every frame
  because it is simpler.
- GL enums are written as numbers with the name in a comment (`gl.depthFunc(515); // LEQUAL`): a
  `gl.FOO` property ships its name [N: html].
- Set blend and depth state through `state(mode)` at the top of every draw. Never assume what the
  previous layer left.
- The final pass must write alpha 1; `alpha: false` on the context does not make the canvas opaque
  [N: city].
- Rendering to a float target needs `EXT_color_buffer_float` (Chromium, Firefox and WebKit builds
  here all have it; Firefox lacks `EXT_color_buffer_half_float`) [O: probe, 2026-12-06]. The
  helper asks and falls back.
- `EXT_disjoint_timer_query_webgl2` exists in Chromium on this desktop and not in the Firefox or
  WebKit builds [O: probe, 2026-12-06]. Nothing in the product may depend on it.

**Hot paths.** In a draw or an update: no `new`, no closures, no array literals, no spread,
`.map`, `.slice()`, `.subarray()` or template strings. Keep scratch arrays at module scope. The
per-frame CPU budget for the whole program is in §5; a layer's share of it is close to nothing.

## GLSL ES 3.00

- **Place everything with `place(anchor, local)`** (§3). Never write your own wrap, and never
  apply the wrap per vertex.
- **Move along lanes with `fract(laps * loop + phase)`, `laps` an integer** (§3). Use plain time
  only for cosmetic flicker.
- **Write light on the shared scale** (§3, "Light levels"). Unlit surfaces stay under 0.15, large
  lit areas under 1.0, neon 1.5 to 4, small cores up to 10. Opaque colour goes through `fog()`;
  additive colour is scaled by `1.0 - fogAmount(p)` instead, because `fog()` would add the fog
  colour a second time [N: html].
- **Filter anything periodic.** Take `fwidth` of the coordinate before `fract`, and fade a pattern
  to its average once a cell is smaller than about two pixels. A raw `step` shimmers at distance.
  Phones render below native resolution, so this matters more here than in the original.
- Take derivatives before any branch that depends on per-pixel data, and do not `return` or
  `discard` under a non-uniform condition above derivative-dependent code: on D3D11 that drew
  outlines around cells [N: city].
- **Per-instance values go to the fragment shader as `flat` varyings**, and hashes are fed exact
  values (`floor`ed indices, integer seeds). An interpolated constant is not bit-exact across a
  triangle, and hashes turn that into speckle [N: city].
- **Clamp before `pow`, `sqrt`, `exp`, `log` or a division.** One NaN is smeared by bloom into a
  black block over half the frame, and `--post 0` hides it, so test with post on. Under MSAA a
  varying is extrapolated outside its triangle at edge samples [N: city].
- Avoid undefined built-ins: `smoothstep` with `edge0 >= edge1`, `clamp` with min above max, `pow`
  with a negative base, `%` on negative ints [M].
- `patch`, `sample`, `filter`, `input`, `output`, `common`, `active` and `partition` are reserved
  words in ESSL 3.00 [N: city, M]. The minifier hides that in the packed build, not in the dev
  build.
- **Precision is declared `highp` everywhere to start with.** A phone GPU really has a 16-bit
  `mediump`; this desktop does not, so a `mediump` bug cannot be seen here [N: city]. Lowering
  precision is a performance-task decision, made with the software rasteriser as a second witness
  and the operator's phone as the third.
- Fragment-only code (`fwidth`, `dFdx`, `gl_FragCoord`, `discard`) goes inside `#ifdef FS`.
- **Do not depth-test against a polygon that runs from the camera to the horizon.** The ground
  is given a constant depth behind the whole city, so nothing may be modelled below y = 0
  [N: html, where interpolated ground depth cut car lights on a coarser rasteriser]. Set it in
  the vertex shader (`gl_Position.z = k * gl_Position.w`), not with `gl_FragDepth`: writing
  fragment depth switches off early depth rejection [M], and the ground is the heaviest shader
  per pixel, drawn after the buildings so that rejection hides most of it. That the vertex form
  holds on a coarser rasteriser is inferred [I]: T05 proves it with the steady-lights check on
  the software rasteriser.
- **One GPU cannot rule out a precision defect.** Before calling a flicker unreproducible, render
  the same frames on the software rasteriser (`shot.mjs --mode software`) [N: html].
- Additive ribbons face the camera and are drawn with culling off; with culling on about half
  vanish [N: city].
- Dynamic indexing of a vector (`p[i]`) draws an ANGLE warning in every program; use swizzles
  [N: html].

## The plan, post and the tools (learned in wave 1)

- **Read the plan's arrays after `boot()`, every time.** Each export of `src/plan/index.ts` is a
  module-level binding that `buildPlan` reassigns: do not cache one at module load [O: T02].
- `buildPlan(seed)` leaves the shared random stream on its last fork. Anything that draws from
  `src/rand.ts` afterwards (a layer's seeds, the tour, the music) seeds or sets its own stream
  first [O: T02].
- Site values are rounded to 32-bit floats; the original kept 64-bit on the CPU, so a CPU
  calculation ported from it can differ in the last place. And browsers differ from each other in
  the last bit of 64-bit maths (the original does too): never branch on exact float equality
  [O: T02].
- **`npm run size -- <module>` undercounts a module whose readers are still stubs** (unused
  exports are dropped): the plan measured 3,880 alone and 4,458 with every export read [O: T02].
  The size stub of a module is built from the `export` lines of its `index.ts`, so export from
  there, not by re-export from another file.
- **What a layer writes:** linear HDR, finite. Post turns NaN and infinity black per texel before
  bloom, clamps negatives to 0 and caps at 4096. Bloom starts at luminance 0.82 and is full at
  1.12, judged per scene pixel. Alpha is ignored everywhere [O: T03].
- The mirror target is `R11F_G11F_B10F` on Medium and High: no alpha, no negatives, truncated on
  write. Texture units 0 and 5 are post's; unit 5 still holds the scene into the next frame, so a
  layer never samples `T5` [O: T03].
- **`npm run compare -- --view street --layers sky,ground,<yours>,post`** writes the original above
  this build to `shots/compare/` with a similarity number that is a guide only (thin features
  barely move it). Layer names are this build's (`sky ground buildings street air beams holo
  post`). A view exactly as listed reads the stored reference picture; any `--layers`, `--q`,
  `--mood`, `--t` or `--size` renders the original live from a scratch copy and needs
  `npm run ref:setup` once (already done on this machine; the copy is in `.tmp/ref/`). It serves
  the original's harness on 127.0.0.1, ports 5231 to 5239, for the length of the command. Views
  are in `tools/ref/views.json` with explicit cameras; `tools/ref/README.md` has the rest
  [O: T01].
- The original seeds its film grain from the frame counter, so its pictures differed between
  runs until the reference tool pinned it; this build's grain comes from the time uniform, which
  a frozen frame holds still [O: T01, T03].
- Playwright's WebKit build here has **no Web Audio at all** (`AudioContext` is undefined), so no
  audio check runs in it; Firefox's `OfflineAudioContext` has no `suspend()` [O: T11].

## Porting the original's shaders and layers (learned in wave 2)

- **Names differ from the original's.** `common.glsl` has no `sc_` prefix (`hashu`, `hash21`,
  `line`, `pulse`, `laps`, `ray`, `screen`, `place`, `fogAmount`). The original's
  `uBeat = (pulse, bar phase, beat mod 16, energy)` is split here: the pulse is `uTime.w` and the
  other three are `uBeat.xyz`. Its `uGlow` is `uLevel.z`, its `uMotion` is `uLook.z`. A port that
  keeps the original's swizzles reads the wrong beat: two layers did, and found it only beside
  the original [O: T08, T10].
- **Only plain `#ifdef FEAT_X` and `#ifndef FEAT_X` lines are resolved by the build.**
  `#if defined(FEAT_X)` is never true, and an `#ifdef` on any other name ships as written. The
  only define names the minifier leaves alone for shader variants are `FAR` and `MIRROR`
  [O: T05, T09]. A switch saves nothing until the GLSL and the program it guards are behind it
  too [O: T05].
- A hash split into 10-bit fields gives 0 once in 1,024 values; the original's
  `step(r, share)` with a share of 0 then lights spurious points. Centre the field [O: T04].
- **`drawSet` binds one set's records to unit 4**, so everything one draw reads must be in one
  set (the air layer keeps lanes, hull corners and craft in one). An indexed set cannot also draw
  non-indexed: use two sets over the same table [O: T07, T08]. `recAt` is vertex-only; a
  fragment shader reads the record texture with `texelFetch(T4, ...)` [O: T07].
- **Unit 7 is the helper's scratch unit.** `tex`, `canvasTex`, `floatTex`, `target` and `mipmaps`
  create, resize and mipmap on unit 7 and leave it active, so a texture you bound to your own unit
  stays there (`tests/engine/units-gpu.mjs`, in the gate). No shader samples `T7`; a new texture
  is not on your unit until you `bindTex` it there [O: T00 maintenance].
- **A `true` in an options bag ships as `1`** (the build's terser set turns booleans into
  integers). An API that takes an enumeration there throws in the packed file only:
  `getContext('2d', { willReadFrequently: true })` broke the whole page in Chromium while every
  harness picture looked right. Pass no boolean option you can do without, and **run
  `npm run smoke` on the packed file** for anything that calls a platform API with options
  [O: T10, found by the maintenance pass].
- The harness's `probe` layer only raises `cellTop`; before the fix it overwrote it and culled
  real towers under `verify`'s `probe,all` [O: T00 maintenance].
- The engine's block pre-test uses the largest `reach` of any cell-listed set, so one set with a
  very long reach slows the walk for every layer. The beams fill their own list instead
  [O: T09].
- The camera's update runs first (`addUpdate(fn, 1)`), then the engine computes the view, then the
  other updates run: `laneSpan`, `cellSeen` and `discSeen` in an update see this frame's view
  (`tests/engine/view-gpu.mjs`, in the gate). The street's pad is 14 m and the air's 130 m:
  6 m and 120 m were tried after review 2 and review 3 showed by geometry that they could cut a
  lamp halo at low resolution and a hauler's trail tip; 14 covers a halo down to a render height
  of about 190 pixels, the lowest a phone reaches [O: T07; T00 after reviews 1 to 4].
- A frame that throws before four are drawn stops the engine's loop (`lost` is set around
  `render` while `frames < 4`) [O: T00, review 4].
- An error thrown in a frame before the menu reaches `appFail` through `onerror` (`src/main.ts`);
  Chromium shows only "Script error." for it, because the container runs the program through
  `.then(eval)` [O: T13, review 3].
- **Pictures from the GPU cannot decide a small difference**: the same tree rendered twice differs
  in thousands of pixels in some views (grain and last-bit effects). Compare two variants on the
  software rasteriser (`shot.mjs --mode software`), where a picture is repeatable [O: T00, review 2].
- A tier change starts the render scale at the new tier's maximum (`setTier`); `frames` counts
  frames that completed [O: T00, review 2].
- **GPU timer readings with vsync on measure the GPU's clock as much as the work.** Capped at 60
  on this 165 Hz display the GPU idles and lowers its clock: the same frame reads 2.65 ms as
  shipped and 0.227 ms with the GPU kept busy (uncapped, vsync off). Compare work with vsync off
  and both builds uncapped; quote the as-shipped figure beside it (`docs/PERF.md`) [O: T14].
- The governor (`src/gov.ts`, rule in `src/gov/rule.ts`): each frame's interval over the target
  (the cap's interval, or 30 a second when uncapped, which is offered only off touch) counts at
  most 5, and a running average moves a thirtieth of the way to it each frame, so a cadence that
  holds the cap reads about 1 whatever the display, and one stall adds at most about 0.13. Above
  1.25 the scale steps down 0.1, at the tier's floor the tier; under 1.05, after a calm spell of
  300 intervals since the last step or resize, it steps up 0.1, never at the top of the range; a
  step up that fails (a step down within 300 intervals of it) doubles the next calm spell, up to
  3,000 intervals (50 s at a 60 cap). It
  never steps a tier up. Its waits are counted in intervals of the cap, not frames: nothing moves
  until the app calls `govWait` (held while the title or menu shows; 120 intervals ignored after
  each ENTER or Resume: 2 s at a 60 cap, 4 s uncapped), nor for 30 after a step, a resize or the
  page being shown again (`govSized`, called by the engine); the average is held at 1 through
  every wait. It runs first in a frame. The dev harness never calls `govWait`, so it has no
  governor. There is no GPU probe: a fence probe was tried and retired after it walked Medium to
  Low on this PC and on the operator's phone, whose fence read about one display interval
  whatever was drawn and which offers no timer query. Known and accepted: a rotation on the exact
  frame a tier step is due stores one tier lower (review 6, finding 6: the engine fix cost 24
  bytes); a 24 Hz uncapped display sits on the line [O: T14, M5].
- **The operator's phone** (Pixel 9 Pro XL, Chrome 158, Mali-G715, 2026-12-07): Medium holds 60.0
  frames a second at scale 1.00 in a 672x1495 buffer, 0.5% long frames, first frame 2.5 s, and
  the battery went from 81.5 to 87.8 F in ten minutes (the original: over 105 F). The mirror
  being on or off made no difference there. The texts are in `docs/PERF.md` [O: the operator].
- Post is three programs since T14 (first down pass; the other downs and ups; the final pass),
  split by the build's `MIRROR` and `FAR` defines: the final pass fell from 1.13 to 0.17 ms as
  shipped at 0 bytes [O: T14].
- **Unit tests load `src/features.ts` with every switch on** (`vitest.config.mjs`), whatever the
  release has switched off; the packed file as switched is checked by `npm run smoke` and
  `npm run input`, whose app scenarios read the switch state from `src/features.ts` and the
  build's `--off` list [O: T13's landing].
- The ground is at depth 0.9999 (20 km): anything at or above y = 0 nearer than that draws in
  front; nothing may be modelled below y = 0. Order: posts and the ground disc at `O_GROUND`,
  glow sprites at `O_SPRITES` [O: T05].
- Towers are mirrored to the far fade with the whole visible list and the `MIRROR` program
  [O: T06].
- **`npm run size -- <module>` drifts by 50 to 150 bytes while other modules change**, because
  the compression context is shared. Compare two variants back to back, never against a number
  from an hour ago [O: T05, T09].
- A plain `npm run compare` with no `--view` re-renders every reference view into
  `shots/compare/`: always name the view. (The `top` view's 12-pixel offset is gone: its
  pitch is now inside the original harness's clamp) [O: T05, T06, T01].
- Do not delete "the newest folder" in a shared scratch directory such as `.tmp/shot/`: it may
  be a sibling's. Bundle into your own `.tmp/T##/` [O: T09].
- No command that waits on standard input (`python -`, `cat > /dev/null && ...`, a heredoc into
  an interpreter): it hangs in the background [O: T03, T07, T10].

## The squeeze (learned in T16)

- `npm run verify` minifies its packed harness with the terser set the last product build chose
  (`dist/size.json`), so run alone it needs a build first; the gate builds first [O: review 8].
- **Only a full-strength pack decides between two variants.** The quick size (zlib 9) ranked the
  terser sets wrongly by 144 bytes; the build now packs each set and keeps the smallest [O: T16].
- **A whole-file figure moves by up to about 100 bytes between near-identical inputs.** Choose a
  set of switches by building that set, never by adding up single costs (`docs/SIZE.md`) [O: T16].
- **The bytes were in the tools, not the modules**: 2,580 bytes came out with no module edited.
  Putting like text side by side (every shader hoisted into one `let` at the top of the program,
  `common.glsl` first) gained about 500; the shader minifier merging declarations, writing whole
  numbers as ints and writing frequent words through `#define` macros gained about 970; source
  golf after that gained nothing [O: T16].
- **The shipped shaders now open with `#define` macros for frequent words, keywords included**
  (`tools/glslmin/squeeze.mjs`). A macro name expands after a dot too, so no macro and no source
  `#define` may be named like a swizzle letter; the minifier guards it and a test holds it. The
  GPU proof (`node tools/glslmin/browser-test.mjs`, 28 programs) runs with the macros, as the
  build does. That proof is pixel for pixel in Chromium on D3D11 only; in Firefox and WebKit the
  shipped shaders compile, link and draw with no shader log (`npm run smoke`), with no pixel
  comparison; **not yet on the phone's Mali compiler** [O: T16, T17; the last part is a gap].
- `npm run input` drives the packed file in the page's scenarios (`tests/app/`, `PACKED` in
  `tests/app/lib.mjs`) and a DEV harness in the camera's (`tests/camera/`, `target = 'harness'`)
  [O: T17's release check].
- First frame on this desktop after the squeeze, with 16 more picture switches on: Chromium
  1.4 s, Firefox 6.6 s, WebKit 7.0 s (before: 1.2, 6.0, 6.2) [O: T16, the orchestrator's smoke].
- Removing the favicon is not free: without a `<link rel=icon>` a browser asks a static host for
  `/favicon.ico`, a request R1 forbids. It stays [I: T16].

## After the release (versions 1.0.1 and 1.1.0)

- **A copy downloaded on Android opens from `content://`, and Chrome there will not load that
  address again from the page**: `location.replace('?seed=7')` and `location.reload()` both end
  on ERR_FILE_NOT_FOUND. A `blob:` page the page builds from its own script does load. So New
  (`city()` in `src/app/index.ts`) takes that route wherever `location.protocol` sorts before
  `f` (content:, blob:, data:) and the number travels in the tab's name [O: the operator's
  phone, 2026-12-07]. The context-restored handler still reloads and is expected to fail there
  [I].
- No desktop browser opens `content://`. The stand-in is a top-level `blob:` page made by a
  routed page (`tests/app/f-new.input.mjs`). Two stand-ins mislead: Chromium blocks a page from
  reloading a top-level `data:` address, and a `blob:` address dies with the page that made it
  [O].
- A fix for a platform this machine cannot run is a guess until the operator's device has run
  it: say so, and when a second guess would be needed, give the operator a probe page that tries
  every route at once instead [O: two rounds lost].
- **A unit test of the release's own switch state mocks `src/features`** (`vi.mock`, with the
  original's exports spread and the one switch overridden: `tests/holo/egg.test.ts`). Without it
  a test sees every switch on, and code that only runs with a switch off is never run [O: the
  Easter egg].
- **Text for a switched-off feature ships unless the choice is made at build time.** The advert
  copy carried the billboards of the two stations that are off, picked or not when the atlas was
  drawn; choosing with `FEAT_STATIONS5 ? a : b` inside the string expression took them out and
  paid for the Easter egg. Check with the atlas's PNG hash that not a pixel moved [O: the Easter
  egg].
- **Where the Easter egg is** (so a picture of it can be taken): the first wide panel in site
  order that is 80 m or wider with its middle 150 m up or more. Seed 1984: (5360, 314, 80),
  facing along x, beside the megatower near the tile's z = 0 edge; `--cam
  5480,250,260,0.588,0.3,0,62` looks up at it from the south-east [O].

## Web Audio

- Create or resume the `AudioContext` inside a gesture handler. One made earlier starts
  `suspended` [N: city].
- Schedule with a lookahead timer (about 25 ms, scheduling the next 100 ms), never from
  `requestAnimationFrame` [N: city].
- Source nodes are one-shot. Make a new source per note, reuse the `AudioBuffer`, disconnect on
  `onended`, and cap polyphony [N: city]. **Node churn and convolvers are the audio thread's cost
  on a phone**: prefer few long-lived nodes with scheduled parameters to many short-lived ones.
- Use `AudioParam` methods for anything timed, not `.value`.
- On hidden: suspend, stop the timer, and reset the next-note time on return so no burst plays.
- Keep the master bus under a limiter and start quiet: nothing louder than -6 dBFS peak [I].
- A phone speaker has no bass. Give the kick and the bass line harmonics above 150 Hz [M].

## Canvas 2D

- Draw once in `init`, upload once, never redraw.
- Generic font stacks only; capitals and digits only; do not depend on a glyph being present.
- Invented words only. No real brands, logos, people or song titles. The one exception is the
  operator's: the Easter egg, a billboard for Claude on a single panel of each city (D-34,
  `src/holo/atlas.ts`, `src/holo/pack.ts`). It is a wordmark and a twelve-pointed burst, not a logo.

## Build tools (Node 24, `.mjs`)

- Standard library first. A new development dependency goes through T00.
- Tools are pure functions with a thin command line on top, so Vitest can call them.
- Deflate output must be **raw**. `DecompressionStream('deflate-raw')` rejects a zlib header and
  rejects trailing bytes after the final block, so padding goes in front of the stream [N: html].
- `DecompressionStream` takes `deflate-raw` in Chromium 156, Firefox 157 and WebKit 27.2; `brotli`
  only in Firefox [O: probe, 2026-12-06]. The container is deflate.
- A build must be reproducible: the same sources give the same bytes.

## Vitest 5

- Pure logic only, in the `node` environment. No jsdom. Anything needing a DOM or WebGL is checked
  in the browser with `shot.mjs`, `verify` or `smoke`.
- A module that imports `.glsl` cannot be imported in a unit test. Keep testable logic in files
  that do not.
- Use `vitest run`; bare `vitest` can sit in watch mode.
- A gate that cannot fail is not evidence. Show a new test failing once before it passes.

## Playwright 1.64

- Used as a library from scripts, not through its test runner.
- The browser cache holds Chromium 1234 and 1248, Firefox 1555 and WebKit 2370; this Playwright
  expects 1248, 1555 and 2370 [O: 2026-12-06]. Scripts find the executable themselves
  (`scripts/lib/browser.mjs`) and nothing is ever installed into that cache.
- Pages are opened from `file://`, as a user would open the product.
- GPU flags for Chromium: `--ignore-gpu-blocklist --use-angle=d3d11`. `--disable-gpu` gives
  SwiftShader, not "no WebGL" [N: city]. Scripts print the renderer string: check it names the
  NVIDIA GPU before believing a picture, and never believe a timing taken on SwiftShader.
- Headless `requestAnimationFrame` here follows the display, which ticks at 165 Hz (about 6 ms)
  [O: T14; the neighbours' notes say 144].
- **Playwright's WebKit blanks a WebGL2 canvas that is resized mid-run** (a page that only clears
  to red shows it; Chromium and Firefox are fine). Since the governor, WebKit's smoke picture can
  be the menu over a blank canvas and still pass. Whether Safari does it is not known [O: T14].
- `recordVideo` does not run here; for motion take a frame sequence [N: city].
- **WebKit screenshots a WebGL canvas black when the frame was drawn once and not redrawn**; the
  harness redraws a frozen frame on the next two ticks for that reason [O: T00].
- Phone emulation lays a page out 980 px wide unless it has a viewport meta; the product writes
  one itself, and so does the harness now (`reduced=1` there sets reduced motion) [O: T00].
- **Never judge smoothness with vsync off**, and take timings only on an idle machine [N: city].
- Keep review screenshots at or under 1920 px wide so they are viewed unscaled.

## Plan files

### When a plan is required

- Every task in §8 has a plan, written before that task's first line of code.
- After that: any change that spans several files, has more than one reasonable approach, or
  touches a contract, ownership or a gate gets a plan (a new one, or a revision of the owning one).
- Skip it only for a small fix inside one module you own that an existing check proves. Note the
  fix under Progress in that module's plan.

### Where plans live

- `plans/T##-slug.md`, with the ids from §8. `plans/README.md` is the index.
- Plans are never moved, renamed or deleted. A finished plan stays as the record.

### What a plan contains

A plan must be **self-contained**: an agent with only the plan, this file, `architecture.md`, the
contracts and `docs/original/` can do the task without asking anyone. It is also a **living
document**, kept current as work proceeds. Frontmatter carries ownership; prose carries reasoning;
checkboxes appear only in Progress.

```yaml
---
id: T06-buildings
title: Neon towers
status: ready        # draft | ready | in-progress | blocked | done | abandoned
depends_on: [T00, T02]
owns: [src/buildings/**, tests/buildings/**, plans/T06-buildings.md]
reads: [architecture.md, AGENTS.md, src/contracts.ts, src/common.glsl, docs/original/**]
budget: 8000         # marginal packed bytes, measured by `npm run size`
updated: 2026-12-06
---
```

Then these headings, in this order: 1 Purpose. 2 Context and orientation. 3 Scope (owned paths,
what is read-only, non-goals, and **"Optional, first to go"**: the features that are cut, in
order, if the budget is short). 4 Interfaces (cited by path, never copied). 5 Plan of work
(milestones `M1`, `M2`, ...; each has a goal, the work and a proof; the riskiest first). 6
Validation and acceptance (commands and what they must print; what must be visible in which
picture; **the fidelity table**: each feature id with its end state; human checks). 7 Idempotence
and recovery. 8 Progress (dated checkboxes). 9 Surprises and discoveries. 10 Decision log. 11
Contract change requests. 12 Outcomes and retrospective (result against Purpose, measured bytes
against budget, frame cost, what was not verified).

### Status

| Status | Meaning |
|---|---|
| `draft` | Being written. No code yet. |
| `ready` | Checked against `architecture.md` and the contracts by the orchestrator. May be executed. |
| `in-progress` | Being executed. A `done` plan returns here if a defect is found in its paths. |
| `blocked` | Waiting on a contract change, a dependency, or a decision that is the operator's. The reason is in Progress. |
| `done` | Acceptance has run, evidence is in the plan, Outcomes is written. |
| `abandoned` | Stopped on purpose, with the reason in Outcomes. |

Status lives only in the plan's frontmatter. Bump `updated` with every change.

### Keeping a plan alive

- Update Progress at every stop, so a fresh agent can resume from the plan alone.
- Log surprises and decisions when they happen, not at the end.
- If the plan and the disk disagree about what exists, the disk wins and the plan is corrected.
- Once a plan is `ready`, run it through without waiting for approval of each step. Stop only for
  a contract change you cannot work without, or for a change to what is agreed.

### Deviations

- **Small course change:** amend the plan and add a Decision log entry.
- **Contract change needed:** do not widen a type locally or route round it with a cast. File the
  request in section 11, work round it inside your own paths if you can, set `blocked` only if you
  cannot, and tell the orchestrator, who has T00's files changed between waves. Additive changes
  are normally granted at once.
- **A change to what is agreed** (§7): do not decide it. Record what you found and the evidence,
  set `blocked`, and report to the orchestrator, who takes it to the operator.
- **Defect in another task's paths:** do not edit it. Record it in your plan with evidence and
  report it; the owner reopens their plan.
- **Over budget:** cut from your "Optional, first to go" list, in order, behind feature switches,
  until you fit, and record what each cut saved. If the list is empty and you still do not fit,
  report the measured bytes and what they buy; the orchestrator rebalances budgets.
- **Acceptance:** never loosen a threshold to get a pass without a Decision log entry saying why.
  A check is never relaxed to make a gate pass.

### Parallel tasks

1. **Disjoint `owns` lists.** `node scripts/plans-check.mjs` fails if two plans own the same path.
2. **Shared files have one owner.** T00 owns the manifest, the lockfile, configs, contracts, the
   helper, the engine, the tools and the scripts. The orchestrator owns the design files, this
   file and the run log (RUN). Everyone else asks.
3. **Contracts freeze before parallel work starts.**
4. **One executor per plan,** and only the executor writes to that plan.
5. **No shared server.** `shot.mjs` bundles only the layers you name and opens the result from
   disk, so a sibling's half-written file cannot break your picture. If a whole-app command
   (`build`, `size`, `verify`) fails in a file you do not own, wait a minute and retry; do not fix
   it.
6. **Use `npm run check:task -- T##` while siblings are running.** The whole-tree gate is for the
   orchestrator once the wave has landed.
7. **Parallel executors run no git command that writes.** The orchestrator commits each task's
   owned paths when the task reports done, so the index is never contended.

### On completion

1. Run the acceptance list and paste the short evidence into the plan.
2. Fill in the fidelity table and write Outcomes, including bytes, frame cost and what was not
   verified.
3. Set `status: done` and bump `updated`.
4. Do not extend scope quietly. Follow-ups go in a new plan or a change request.

## Definition of done

A task is done only when all of these are true, each from a run you made yourself:

1. The plan's acceptance list passes, with the evidence in the plan.
2. `npm run check:task -- T##` exits 0.
3. **For anything visual, you looked,** and you looked at the original beside it. Take the
   pictures with `shot.mjs` and `npm run compare`, open the images, and write down what you saw:
   at least one near view, one far view and one from above. A still cannot show shimmer, so
   anything periodic also needs a short sequence with the camera or the time stepping.
4. The shot output shows no console errors and no shader warnings you have not explained.
5. **You measured bytes:** `npm run size -- <module>` against the budget, in the plan.
6. **You counted frame cost:** draw calls and triangles your module adds, in the plan.
7. The fidelity table is filled in.
8. Your report lists what ran, the result, and what was not verified.

Never claim a check you did not run. A check proves only what it tested: `tsc` proves types, a
screenshot on the RTX says nothing about a phone, and "it renders" is not "it looks like the
original".

## Git

- Branch `main`. Commit subjects open with what the commit belongs to: `T06: ` or `T06 M2: ` for a
  plan's work, `RUN: ` for the run's own files. The `commit-msg` hook enforces it, with ASCII only
  and a subject of 72 characters or fewer.
- **Only the orchestrator commits and pushes.** During the first build it commits each finished
  unit on its own; after the release, only when the operator asks.
- **The repository is public since 2026-12-07** (`highsierralabs/Synthwave_City_64k`, MIT), and **a
  push to `main` publishes**: `.github/workflows/pages.yml` copies
  `docs/release/synthwave-city-64k.html` to the site's index and deploys it to
  https://highsierralabs.github.io/Synthwave_City_64k/. Nothing is rebuilt there: the site changes
  only when the committed release file does. No user-home paths, machine or tailnet names,
  addresses or credentials in tracked files. The `pre-push` hook scans for them.
- No AI attribution or co-author trailers, whatever a tool suggests.
- Hooks live in `.githooks/`; a fresh clone switches them on with
  `git config core.hooksPath .githooks`.
- Not tracked: `node_modules/`, `dist/`, `.tmp/`, `shots/`.
- The rest is in `docs/GOVERNANCE.md`.

## Sources

Read for this build: nothing from the web yet. Carried over through the neighbouring builds'
notes and not re-read here: OpenAI's ExecPlans
(https://developers.openai.com/cookbook/articles/codex_exec_plans), GitHub's spec-kit
(https://github.com/github/spec-kit/blob/main/spec-driven.md), the W3C note on the byte order
mark (https://www.w3.org/International/questions/qa-byte-order-mark), MDN on `DecompressionStream`
and `EXT_color_buffer_float`.
