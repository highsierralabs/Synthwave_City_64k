// WebGL2 helper (architecture.md 4.1). Owner: T00.
//
// The only module that creates GL objects. Layers call these functions, and `gl` itself for the few
// calls the helper does not wrap (useProgram, uniform*). Every export has a comment saying what it
// does, what it costs at run time and an example line; that comment is the reference.
//
// GL enums are written as numbers with their name beside them: a `gl.FOO` property ships its name
// in the packed file, a number does not.
import common from './common.glsl';

/** The one WebGL2 context. Valid after glInit returned true. */
export let gl: WebGL2RenderingContext;

/** 1 when the GPU can render to float targets (EXT_color_buffer_float), else 0, and every target
 *  falls back to RGBA8 (values above 1 clip). Read-only. */
export let floatTargets = 0;

/** DEV only: draw calls, vertices and instances x vertices / 3 (triangles) submitted through the
 *  helpers since the page started. The engine turns them into per-layer counts (window.__S). */
export const COUNT = new Float64Array(3);

/** Creates the context: no antialias, no depth, no alpha, no stencil (the scene is drawn into the
 *  engine's own targets). Sets depth func LEQUAL and blend func ONE, ONE once; nothing else changes
 *  them. Returns false without WebGL2. Called by boot(); layers never call it. */
export function glInit(canvas: HTMLCanvasElement): boolean {
  gl = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: false, stencil: false, powerPreference: 'high-performance' })!;
  if (!gl) return false;
  floatTargets = gl.getExtension('EXT_color_buffer_float') ? 1 : 0;
  gl.depthFunc(515); // LEQUAL
  gl.blendFunc(1, 1); // ONE, ONE
  return true;
}

// Prepended to every shader. highp everywhere (AGENTS.md, GLSL ES 3.00).
const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';

function stage(p: WebGLProgram, type: number, text: string): void {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, text);
  gl.compileShader(s);
  gl.attachShader(p, s);
}

// Programs linked by prog() and not yet checked by ready().
const linking: WebGLProgram[] = [];

/** Compiles and links one program from one GLSL text that serves both stages: the fragment code
 *  inside `#ifdef FS`, the vertex code in its `#else`. Each stage is
 *  `#version` + precision + `defs` + (fragment only) `#define FS` + common.glsl + `src`, so never write
 *  #version or precision yourself. `defs` adds defines such as '#define FAR\n' or '#define MIRROR\n'
 *  (the build's reserved names: FAR, MIRROR, FEAT_*, DEV), so one source gives several programs.
 *
 *  - Returns at once, without waiting for the driver: every program of start-up compiles in
 *    parallel, and ready() (called by the engine's run()) checks them all. So do not use the
 *    program before run(): no useProgram, uniform lookup or draw in init(). (A uniform lookup still
 *    works, but waits for this program's link on the spot.)
 *  - Block F needs no binding call: every uniform block starts at binding point 0, where the
 *    engine keeps F.
 *  - Samplers T1..T7 are set to texture units 1..7 by ready(); T0 is unit 0 by default.
 *  - Per-program uniforms are the reserved names X0..X3. Look one up once, at the first draw:
 *    `x0 ||= gl.getUniformLocation(p, 'X0');` then `gl.uniform4f(x0, ...)`.
 *  - On a compile or link failure ready() sends the logs to console.error and window.__E, and the
 *    program draws nothing; the rest of the city still renders.
 *  - Cost: start-up only; call it in init(), never in a frame.
 *
 *  `const near = prog(towers); const far = prog(towers, '#define FAR\n');` */
export function prog(src: string, defs = ''): WebGLProgram {
  const p = gl.createProgram()!;
  stage(p, 35633, HEAD + defs + common + '\n' + src); // VERTEX_SHADER
  stage(p, 35632, HEAD + defs + '#define FS\n' + common + '\n' + src); // FRAGMENT_SHADER
  gl.linkProgram(p);
  linking.push(p);
  return p;
}

/** Calls `fn` once every program made by prog() so far has linked, checking each (logs as prog()
 *  says; the shipped file logs the program's info log, DEV adds each shader's log and the lines)
 *  and setting its samplers. With KHR_parallel_shader_compile it polls COMPLETION_STATUS_KHR once an
 *  animation frame, so the page paints while the driver compiles; without it, it waits. (Firefox
 *  here has no extension, and WebKit's poll waits: in both the first wait lasts until every queued
 *  program has linked, one after another.) `fn` runs at once when nothing is linking. The engine's
 *  run() calls it; the harness too. `ready(() => requestAnimationFrame(loop));` */
export function ready(fn: () => void): void {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  for (let p; (p = linking[0]); linking.shift()) {
    if (parallel && !gl.getProgramParameter(p, 37297)) return void requestAnimationFrame(() => ready(fn)); // COMPLETION_STATUS_KHR
    if (gl.getProgramParameter(p, 35714)) { // LINK_STATUS
      gl.useProgram(p);
      for (let i = 1; i < 8; i++) gl.uniform1i(gl.getUniformLocation(p, 'T' + i), i);
    } else {
      const log = gl.getProgramInfoLog(p) + (DEV ? gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join('') : '');
      (window.__E ||= []).push(log);
      console.error(log);
      if (DEV) {
        // Show the offending lines. Line numbers count from the start of the composed source.
        for (const s of gl.getAttachedShaders(p)!) {
          const lines = gl.getShaderSource(s)!.split('\n');
          for (const m of (gl.getShaderInfoLog(s) ?? '').matchAll(/ERROR: \d+:(\d+):/g)) {
            const n = Number(m[1]);
            if (n <= lines.length) console.error(`${gl.getShaderParameter(s, 35663) == 35633 ? 'vertex' : 'fragment'} line ${n}: ${lines[n - 1]}`); // SHADER_TYPE
          }
        }
      }
      // A failed program draws nothing. useProgram on it would fail and leave the previous program
      // bound, which would then draw this layer's geometry; so from now on useProgram(p) binds no
      // program, and the layer's draws are refused (INVALID_OPERATION, nothing drawn). 32 packed
      // bytes; relinking p from a pair that draws nothing cost 114 (review round 1, finding 13).
      const use = gl.useProgram;
      gl.useProgram = (q) => use.call(gl, q == p ? null : q);
    }
  }
  fn();
}

/** A buffer holding `data` on `kind` (34962 ARRAY_BUFFER, the default, or 34963
 *  ELEMENT_ARRAY_BUFFER), left bound. `usage` 35044 STATIC_DRAW by default; 35048 DYNAMIC_DRAW for
 *  one rewritten every frame with bufferSubData. Cost: one upload. `const b = buf(corners);` */
export function buf(data: AllowSharedBufferSource, kind = 34962, usage = 35044): WebGLBuffer {
  const b = gl.createBuffer()!;
  gl.bindBuffer(kind, b);
  gl.bufferData(kind, data, usage);
  return b;
}

/** Points float attribute `loc` of the bound vertex array at the bound ARRAY_BUFFER: `size`
 *  components of `type` (5126 FLOAT, 5123 UNSIGNED_SHORT, ...), `stride` and `offset` in bytes,
 *  `divisor` 0 per vertex or n per n instances. Integer types arrive as floats (exact below 2^24).
 *  Cost: init only (or once per draw when the offset moves). `attr(1, 3, 5126, 16, 0, 0);` */
export function attr(loc: number, size: number, type: number, stride: number, offset: number, divisor: number): void {
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, size, type, false, stride, offset);
  gl.vertexAttribDivisor(loc, divisor);
}

/** The instanced draw: `count` instances of `verts` vertices as triangles from vertex array `vao`
 *  (null for a draw with no attributes: positions from gl_VertexID and gl_InstanceID). A
 *  fractional count is truncated. With `indexed` set, the vertex array's ELEMENT_ARRAY_BUFFER holds
 *  `verts` 16-bit indices. Uses the program you bound. Cost: one draw call.
 *  `drawInst(null, 3, 1);` is the full-screen triangle. */
export function drawInst(vao: WebGLVertexArrayObject | null, verts: number, count: number, indexed = 0): void {
  count |= 0;
  if (count < 1) return;
  gl.bindVertexArray(vao);
  if (indexed) gl.drawElementsInstanced(4, verts, 5123, 0, count); // TRIANGLES, UNSIGNED_SHORT
  else gl.drawArraysInstanced(4, 0, verts, count); // TRIANGLES
  if (DEV) {
    COUNT[0] = COUNT[0]! + 1;
    COUNT[1] = COUNT[1]! + verts * count;
    COUNT[2] = COUNT[2]! + verts * count / 3;
  }
}

/** Draws the full-screen triangle (screen() in common.glsl) with the program you bound.
 *  Cost: one draw call. `gl.useProgram(sky); state(SKY); tri();` */
export function tri(): void {
  drawInst(null, 3, 1);
}

// Textures are created, resized and mipmapped on unit 7, the helper's scratch unit, which no shader
// samples: a texture a layer bound to its own unit stays there (tests/engine/units-gpu.mjs). Unit 7
// is left active afterwards.
function texParams(t: WebGLTexture, min: number, wrapS: number): void {
  bindTex(7, t);
  gl.texParameteri(3553, 10241, min); // MIN_FILTER
  gl.texParameteri(3553, 10240, min === 9728 ? 9728 : 9729); // MAG_FILTER NEAREST or LINEAR
  gl.texParameteri(3553, 10242, wrapS); // WRAP_S
  gl.texParameteri(3553, 10243, 33071); // WRAP_T CLAMP_TO_EDGE
}

/** A w x h RGBA8 texture from bytes (w * h * 4, rows bottom to top), nearest filtering, clamped,
 *  left bound to unit 7 (bind it to yours with bindTex). For exact texels (the cell bytes). Cost: one upload.
 *  `cellTex = tex(CELLS, CELLS, cells);` */
export function tex(w: number, h: number, data: ArrayBufferView): WebGLTexture {
  const t = gl.createTexture()!;
  texParams(t, 9728, 33071); // NEAREST, CLAMP_TO_EDGE
  gl.texImage2D(3553, 0, 32856, w, h, 0, 6408, 5121, data); // RGBA8, RGBA, UNSIGNED_BYTE
  return t;
}

/** A texture straight from a canvas (billboard art): RGBA8, mipmapped, trilinear, repeating in u
 *  and clamped in v. Rows go top to bottom as drawn (UNPACK_FLIP_Y is off: v = 0 is the canvas's
 *  top row). Cost: one upload and a mipmap build; init only. `atlas = canvasTex(c);` */
export function canvasTex(c: HTMLCanvasElement): WebGLTexture {
  const t = gl.createTexture()!;
  texParams(t, 9987, 10497); // LINEAR_MIPMAP_LINEAR, REPEAT
  gl.texImage2D(3553, 0, 32856, 6408, 5121, c); // RGBA8, RGBA, UNSIGNED_BYTE
  gl.generateMipmap(3553);
  return t;
}

/** A w x h RGBA32F texture holding `data` (w * h * 4 floats), nearest, for texelFetch: the
 *  instance store's record textures. Pass the old texture as `t` to replace its contents.
 *  Cost: one upload. */
export function floatTex(w: number, h: number, data: Float32Array, t: WebGLTexture = gl.createTexture()!): WebGLTexture {
  texParams(t, 9728, 33071); // NEAREST, CLAMP_TO_EDGE
  gl.texImage2D(3553, 0, 34836, w, h, 0, 6408, 5126, data); // RGBA32F, RGBA, FLOAT
  return t;
}

/** A render target: [framebuffer, colour texture, depth renderbuffer or null, width, height,
 *  multisampled framebuffer or null, its colour renderbuffer, its depth renderbuffer, mipmapped]. */
export type Target = [
  WebGLFramebuffer, WebGLTexture, WebGLRenderbuffer | null, number, number,
  WebGLFramebuffer | null, WebGLRenderbuffer | null, WebGLRenderbuffer | null, number,
];

function storage(rb: WebGLRenderbuffer, samples: number, format: number, w: number, h: number): void {
  gl.bindRenderbuffer(36161, rb); // RENDERBUFFER
  gl.renderbufferStorageMultisample(36161, samples, format, w, h);
}

/** A w x h render target. Colour is a texture of internal `format` (34842 RGBA16F by default;
 *  35898 R11F_G11F_B10F; 32856 RGBA8; a float format falls back to RGBA8 without floatTargets).
 *  `depth` 1 adds a 24-bit depth buffer. `samples` > 0 draws into a multisampled framebuffer that
 *  resolve() copies into the texture. `mips` 1 gives the texture trilinear filtering; call
 *  mipmaps(t) after drawing into it. Pass the old target as `old` to resize it in place (same
 *  handles, new storage), so a resize never leaks. Leaves the framebuffer bound. Only the engine
 *  and post bind framebuffers; layers never do.
 *  Cost: allocation; call it in init and in onResize callbacks only.
 *  `half = target(w >> 1, h >> 1, 0, half);` */
export function target(w: number, h: number, depth = 0, old?: Target, format = 34842, samples = 0, mips = 0): Target {
  if (!floatTargets) format = 32856;
  // At most the largest sample count the driver offers for this format (the list is in decreasing
  // order): an unsupported count would leave the framebuffer incomplete and the scene black. An
  // empty list, which EXT_color_buffer_float allows for a float format, gives NaN, which every use
  // below reads as 0 (no multisampling; it never reaches a GL call). `| 0` would cost 8 bytes.
  samples = Math.min(samples, gl.getInternalformatParameter(36161, format, 32937)[0]); // RENDERBUFFER, SAMPLES
  const t: Target = old ?? [gl.createFramebuffer()!, gl.createTexture()!, null, 0, 0, null, null, null, 0];
  t[3] = w;
  t[4] = h;
  t[8] = mips;
  // A texture's format cannot change in place, so the colour texture is re-created each time.
  gl.deleteTexture(t[1]);
  t[1] = gl.createTexture()!;
  texParams(t[1], mips ? 9987 : 9729, 33071); // LINEAR_MIPMAP_LINEAR or LINEAR, CLAMP_TO_EDGE
  gl.texStorage2D(3553, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, format, w, h);
  // Multisampled, depth is the multisample framebuffer's: free the single-sample one (8 MB at 1080p,
  // review round 2, finding 14; the attach of null below lets it go); without, make it if missing.
  if (samples) gl.deleteRenderbuffer(t[2]), t[2] = null;
  else if (depth) t[2] ??= gl.createRenderbuffer()!;
  if (t[2]) storage(t[2], 0, 33190, w, h); // DEPTH_COMPONENT24
  gl.bindFramebuffer(36160, t[0]); // FRAMEBUFFER
  gl.framebufferTexture2D(36160, 36064, 3553, t[1], 0); // COLOR_ATTACHMENT0
  gl.framebufferRenderbuffer(36160, 36096, 36161, t[2]); // DEPTH_ATTACHMENT
  if (samples) {
    t[5] ??= gl.createFramebuffer()!;
    t[6] ??= gl.createRenderbuffer()!;
    t[7] ??= gl.createRenderbuffer()!;
    storage(t[6], samples, format, w, h);
    storage(t[7], samples, 33190, w, h);
    gl.bindFramebuffer(36160, t[5]);
    gl.framebufferRenderbuffer(36160, 36064, 36161, t[6]);
    gl.framebufferRenderbuffer(36160, 36096, 36161, t[7]);
  } else {
    // No multisampling (any longer): free its framebuffer and both renderbuffers (63 MiB of colour
    // at 1920 x 1080 for High's), so a step down from High gives the memory back. Deleting null is a
    // no-op; a step back up creates them anew.
    gl.deleteFramebuffer(t[5]);
    gl.deleteRenderbuffer(t[6]);
    gl.deleteRenderbuffer(t[7]);
    t[5] = t[6] = t[7] = null;
  }
  return t;
}

/** Draws into target `t` from now on (its multisampled framebuffer when it has one), with the
 *  viewport set to its size; null is the canvas. For the engine and post only.
 *  Cost: two GL calls. `bindTarget(half); ... bindTarget(null);` */
export function bindTarget(t: Target | null): void {
  gl.bindFramebuffer(36160, t && (t[5] ?? t[0]));
  gl.viewport(0, 0, t ? t[3] : gl.drawingBufferWidth, t ? t[4] : gl.drawingBufferHeight);
}

/** Copies a multisampled target into its texture (no-op without samples). Cost: one blit. */
export function resolve(t: Target): void {
  if (!t[5]) return;
  gl.bindFramebuffer(36008, t[5]); // READ_FRAMEBUFFER
  gl.bindFramebuffer(36009, t[0]); // DRAW_FRAMEBUFFER
  gl.blitFramebuffer(0, 0, t[3], t[4], 0, 0, t[3], t[4], 16384, 9728); // COLOR_BUFFER_BIT, NEAREST
}

/** Rebuilds the mip chain of a mipmapped target after drawing into it. Cost: one mip build. */
export function mipmaps(t: Target): void {
  bindTex(7, t[1]);
  gl.generateMipmap(3553);
}

/** Binds texture `t` (or null) to texture unit `unit`, where sampler T<unit> reads it. Units:
 *  contracts.ts TEX_*. Cost: two GL calls. `bindTex(TEX_ATLAS, atlas);` */
export function bindTex(unit: number, t: WebGLTexture | null): void {
  gl.activeTexture(33984 + unit); // TEXTURE0
  gl.bindTexture(3553, t);
}

// ---- draw state ------------------------------------------------------------------------------------
// state(mode) takes one of these. Bits: 1 depth test, 2 depth write, 4 additive blend, 8 cull back
// faces. Depth func is always LEQUAL and blending always ONE, ONE (design 3.7: every translucent
// effect is additive).

/** Depth test and write, back faces culled: walls, hulls. */
export const OPAQUE = 11;
/** Depth test and write, both faces drawn: thin panels, meshes seen from both sides, the ground. */
export const TWO_SIDED = 3;
/** Added to what is there (ONE, ONE), depth tested, no depth write, both faces: glows, beams,
 *  ribbons, sprites, billboards. Also post's add into a target without depth. */
export const ADD = 5;
/** Additive and depth tested like ADD, but back faces culled: closed additive shells. */
export const ADD_CULLED = 13;
/** Depth tested, nothing written to depth, both faces: the sky at the far plane after the opaques. */
export const SKY = 1;
/** No test, no blend: full-screen passes in post. */
export const FULL = 0;
/** No test, added to what is there: post's full-screen additive passes. */
export const FULL_ADD = 4;

function cap(c: number, on: number): void {
  on ? gl.enable(c) : gl.disable(c);
}

/** Sets depth test, depth write, blending and culling for one of the modes above. Call it at the
 *  top of every draw; never assume what the previous layer left. Front-face winding belongs to the
 *  engine (it flips it for the mirror pass). Cost: four GL calls. `state(OPAQUE);` */
export function state(mode: number): void {
  cap(2929, mode & 1); // DEPTH_TEST
  gl.depthMask(!!(mode & 2));
  cap(3042, mode & 4); // BLEND
  cap(2884, mode & 8); // CULL_FACE
}
