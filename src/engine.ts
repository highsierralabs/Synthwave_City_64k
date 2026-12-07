// Engine: boot, frame loop and frame cap, the uniform block, passes, the instance store and the
// visible lists, registries (architecture.md 3.4, 3.5, 3.8, 5.2). Owner: T00.
//
// Each frame:
//   frame cap (skip the tick unless a frame is due) -> clock and the default beat into F
//   -> governor (a scale or tier step takes effect in this frame) -> canvas and target sizes
//   -> the camera's update (writes P) -> P wrapped, matrices, frustum
//   -> the other updates (lists filled against this frame's view; audio may overwrite the beat)
//   -> settings into F, mood eased
//   -> visible lists (one walk of the cells, nearest first; one upload per set)
//   -> mirror pass (tiers with a mirror; layers registered with mirror = 1) -> main pass
//   -> post(scene texture).
// Before each pass the engine binds that pass's target, sets the viewport and the winding, clears
// colour and depth, binds unit 1 (the mirror; null during the mirror pass) and unit 2 (cells), and
// uploads F once. A layer's draw binds its program, calls state(), and draws.
import blit from './engine.glsl';
import { govFrame } from './gov';
import { govSized } from './gov/rule';
import { attr, bindTarget, bindTex, buf, COUNT, drawInst, FULL, floatTex, gl, glInit, mipmaps, OPAQUE, prog, ready, resolve, state, target, tex, tri, type Target } from './gl';
import { buildPlan, cells } from './plan/index';
import {
  BEATS_PER_LOOP, BPM0, CB_HEIGHT, CB_N, CELL, CELL_HEIGHT_UNIT, CELLS, F, FMT_MIRROR, FMT_SCENE, FORMATS, FOV, LOOP,
  MAX_DT, MOOD_BASE, MOOD_N, MOODS, NEAR, P, P_FOV, P_PITCH, P_ROLL, P_X, P_Y, P_YAW, P_Z, REC_ROW, S, S_CAP, S_CRT,
  S_MOOD, S_MOTION, S_SEED, S_STATION, S_TIER, T_DENSITY, T_MIRROR, T_MSAA, T_R0, T_R1, T_RATIO, T_SCALE_MAX,
  TEX_CELLS, TEX_MIRROR, TEX_RECORDS, TIER_N, TIERS, TILE, U_BEAT, U_CAM, U_FADE, U_FWD, U_LOOK, U_MVP, U_RES,
  U_RIGHT, U_SUN, U_TIME, U_UP, U_VP,
} from './contracts';

/** Size of the scene target in pixels (the canvas's drawing buffer is the same size). Read-only;
 *  0 until the first frame. The mirror target is TIERS[T_MIRROR] of it. */
export let sceneW = 0;
export let sceneH = 0;
/** Seconds since start, double precision, never wrapped (F has it modulo LOOP). Read-only. */
export let time = 0;
/** Current tier 0 Low, 1 Medium, 2 High. Read-only; change it with setTier. */
export let tier = 2;
/** Render scale applied to the canvas size, inside the tier's range. Read-only; setScale. */
export let scale = 1;
/** The last frame's interval (ms between drawn frames) and its main-thread CPU time (ms). */
export let frameMs = 0;
export let cpuMs = 0;
/** Frames drawn to the end (post included) since boot; the loop and frame() both count, a frame
 *  that threw does not. During a frame it still holds the previous count, so it changes once
 *  between two frames (the beams' list key). */
export let frames = 0;
/** 1 on a touch-first device (coarse pointer, no fine one), set by boot. */
export let touch = 0;
/** DEV: 1 draws every set whole (walk without culling); layers that fill their own lists read it. */
export let whole = 0;
/** The tallest thing standing in each cell, metres (cell bytes' height times 4), by cell index
 *  cz * CELLS + cx. The visible lists cull a cell's box up to this plus the set's top. */
export const cellTop = new Float32Array(CELLS * CELLS);
/** laneSpan's result: the along-interval [SPAN[0], SPAN[1]] in render space. */
export const SPAN = new Float64Array(2);

let canvas: HTMLCanvasElement;
let scene: Target | undefined;
let mirror: Target | undefined;
let cellTex: WebGLTexture;
let blitProg: WebGLProgram | undefined;
let post: (scene: WebGLTexture) => void = () => {};
let moodTarget = 0;
let lastTick = -1;
let due = 0;
let lost = false;
let sizeDirty = 1;
let lostFn: () => void = () => {};
// [order, draw, mirror], kept sorted by order (stable).
const layers: [number, (pass: number) => void, number][] = [];
const layerNames: string[] = [];
let devName = '';
const updates: ((dt: number, time: number) => void)[] = [];
// The camera's update (addUpdate(fn, 1)), run before the view is computed.
let cameraFn: ((dt: number, time: number) => void) | undefined;
const resizers: ((w: number, h: number) => void)[] = [];
const tierFns: ((q: number) => void)[] = [];
// The main camera's basis: right, up, forward (xyz each) and the tangents.
const basis = new Float64Array(11);
// Frustum side planes (left, right, bottom, top) in render space: normal xyz, offset (n . eye),
// |nx| + |nz|, |ny|. The test of a box is n . centre + (|nx| + |nz|) halfXZ + |ny| halfY >= offset.
// Then, at 24 + plane, each plane's |n| (laneSpan's padding), computed once a frame here.
const planes = new Float64Array(28);

/** Creates the context; builds the plan from S[S_SEED]; uploads the cell texture and fills
 *  cellTop; sets the device defaults (touch-first: tier Medium, cap 60; otherwise High, uncapped)
 *  into S and applies the tier. Until a post is set the canvas is left as it is.
 *  Returns false without WebGL2; then nothing else may be called. Call first, before any init().
 *  The app applies its saved settings after boot (setTier, setMood, S). */
export function boot(c: HTMLCanvasElement): boolean {
  canvas = c;
  if (!glInit(c)) return false;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    lostFn();
  });
  gl.bindBufferBase(35345, 0, gl.createBuffer()); // UNIFORM_BUFFER, binding point 0 holds F
  buildPlan(S[S_SEED]!);
  cellTex = tex(CELLS, CELLS, cells);
  for (let i = 0; i < CELLS * CELLS; i++) cellTop[i] = cells[i * CB_N + CB_HEIGHT]! * CELL_HEIGHT_UNIT;
  touch = matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches ? 1 : 0;
  S[S_CAP] = touch ? 60 : 0;
  F[U_LOOK] = 1;
  setTier(touch ? 1 : 2);
  setMood(S[S_MOOD]!, 1);
  return true;
}

/** DEV: draws texture `t` into the current target (clamped, gamma 2.2, alpha 1). For the
 *  harness's default post and test cards. */
export function devBlit(t: WebGLTexture): void {
  if (DEV) {
    if (!blitProg) blitProg = prog(blit), ready(() => {});
    gl.useProgram(blitProg);
    bindTex(0, t);
    state(FULL);
    tri();
  }
}

/** DEV: the name the next addLayer calls are counted under in window.__S (the harness sets it
 *  before each init). */
export function devLayer(name: string): void {
  if (DEV) devName = name;
}

/** DEV: layer names (devLayer) whose draws are skipped in every pass while set to 1: the lab page's
 *  layer switches (dev/lab, plans/T14-performance.md). Read only in DEV code. */
export const devOff: Record<string, number> = {};

/** DEV: 1 makes every set's list whole (no culling, same order); layers filling their own lists
 *  read `whole`. -1 culls against half the view on purpose (verify --sabotage). */
export function devWhole(on: number): void {
  if (DEV) whole = on;
}

/** Registers a draw function, called once per pass with `pass` 0 (main) or 1 (mirror). Lower
 *  `order` draws first (contracts.ts O_*; equal orders in registration order). With `mirror` 1 it
 *  is also drawn in the mirror pass, on tiers that have one. Call from init(). Inside draw: bind
 *  your program, state(...), draw. Never bind framebuffers or touch the viewport or the winding.
 *  `addLayer(O_BUILD, drawTowers, 1);` */
export function addLayer(order: number, draw: (pass: number) => void, mirror = 0): void {
  layers.push([order, draw, mirror]);
  if (DEV) layerNames.push(devName);
  // Stable insertion by order (sort is stable; names follow by the same permutation).
  if (DEV) {
    const idx = layers.map((_, i) => i).sort((a, b) => layers[a]![0] - layers[b]![0]);
    const l = idx.map((i) => layers[i]!), n = idx.map((i) => layerNames[i]!);
    layers.splice(0, layers.length, ...l);
    layerNames.splice(0, layerNames.length, ...n);
  } else layers.sort((a, b) => a[0] - b[0]);
}

/** Registers a per-frame update, called with dt (seconds, at most MAX_DT; 0 when frame() sets the
 *  time by hand) and the engine time, after the clock has written the time and the default beat
 *  into F, the scene size is set and the camera has run: P is wrapped and the view of this frame
 *  is in place, so cellSeen, discSeen and laneSpan test against this frame's frustum. Updates run
 *  in registration order. Never allocate in one. `addUpdate((dt) => { ... });`
 *  `first` 1 registers the one update that writes P (src/camera): it runs before every other
 *  update, and the view is computed from P right after it. A second one replaces the first. */
export function addUpdate(fn: (dt: number, time: number) => void, first = 0): void {
  first ? (cameraFn = fn) : updates.push(fn);
}

/** Registers a callback for a new scene size (window resize, tier, render scale), called with
 *  sceneW and sceneH before the next pass, after the engine has reallocated its own targets. It is
 *  not called at registration; the first frame always calls it. Resize targets in place there:
 *  `onResize((w, h) => { half = target(w >> 1, h >> 1, 0, half); });` */
export function onResize(fn: (w: number, h: number) => void): void {
  resizers.push(fn);
}

/** Registers a callback for a tier change, called by setTier with the new tier (after F holds
 *  it), before the resize callbacks of the next frame. `onTier((q) => setRecords(lanes, ...));` */
export function onTier(fn: (q: number) => void): void {
  tierFns.push(fn);
}

/** Registers the app's handler for a lost WebGL context. The loop stops for good; the app shows a
 *  notice and reloads on restore (design 5.5). */
export function onLost(fn: () => void): void {
  lostFn = fn;
}

/** Sets the function that turns the finished scene (linear HDR) into the picture on the canvas,
 *  called once per frame after the main pass with the scene texture (resolved from MSAA). It binds
 *  its own targets (`bindTarget(null)` for the canvas), units and state, and writes alpha 1.
 *  F still holds the main pass's values. */
export function setPost(fn: (scene: WebGLTexture) => void): void {
  post = fn;
}

/** Sets tier 0, 1 or 2 (design 5.2): S[S_TIER], F's tier, density and far fade, the pixel-ratio
 *  cap, MSAA and the mirror; targets are reallocated on the next frame (resize callbacks fire) and
 *  the render scale starts at the tier's maximum. Live, no reload. `setTier(1);` */
export function setTier(q: number): void {
  tier = S[S_TIER] = q;
  const o = q * TIER_N;
  F[U_RES + 2] = q;
  F[U_RES + 3] = TIERS[o + T_DENSITY]!;
  F[U_FADE] = TIERS[o + T_R0]!;
  F[U_FADE + 1] = TIERS[o + T_R1]!;
  // The scale starts at the tier's top: only the governor lowers it (stranger's report A, round 2:
  // clamped, Low then High stayed at Low's resolution until a reload).
  scale = TIERS[o + T_SCALE_MAX]!;
  sizeDirty = 1;
  for (const f of tierFns) f(q);
}

/** Sets the render scale (the governor's lever). Takes effect next frame. */
export function setScale(s: number): void {
  if (s != scale) scale = s, sizeDirty = 1;
}

/** Sets the mood to ease towards (3 s to settle): 0 Sunset, 1 Midnight, 2 Miami; S[S_MOOD] too.
 *  `snap` 1 jumps there at once (the harness, the first frame). `setMood(2);` */
export function setMood(m: number, snap = 0): void {
  moodTarget = S[S_MOOD] = m;
  if (snap) for (let i = 0; i < MOOD_N; i++) F[MOOD_BASE + i] = MOODS[m * MOOD_N + i]!;
}

/** Writes a beat into F as the original defines it: beats modulo 64, pulse (1 - fract(beat))^3,
 *  bar phase fract(beat / 4), floor(beat) mod 16 (beats over four bars), energy. The clock calls
 *  it every frame with the loop's beat at 105 BPM and energy 1; audio calls it again from its
 *  update while sound runs. `beat(b, energy);` */
export function beat(b: number, energy: number): void {
  b %= BEATS_PER_LOOP;
  F[U_TIME + 2] = b % 64;
  F[U_TIME + 3] = (1 - b % 1) ** 3;
  F[U_BEAT] = b / 4 % 1;
  F[U_BEAT + 1] = Math.floor(b) % 16;
  F[U_BEAT + 2] = energy;
}

/** Starts the frame loop on requestAnimationFrame once every program has linked (ready() in gl.ts;
 *  the page stays live meanwhile). Call once, after every init(); nothing may draw before. */
export function run(): void {
  // The first frame back has interval 0, and the governor waits as after a resize (the frames
  // after a hidden spell can be slow while the browser catches up; review round 5).
  addEventListener('visibilitychange', () => {
    lastTick = -1;
    govSized();
  });
  ready(() => requestAnimationFrame(loop));
}

function loop(ts: number): void {
  if (lost) return;
  requestAnimationFrame(loop);
  // Frame cap: S[S_CAP] frames a second at most (0: every tick). Frames are due every 1000 / cap
  // ms on a fixed grid; a tick within 3 ms of the next due time draws, so 144 Hz ticks give an
  // even 60 on average and a 60 Hz display is not halved by jitter.
  const cap = S[S_CAP]!;
  if (lastTick >= 0 && cap && ts < due - 3) return;
  const interval = cap ? 1000 / cap : 0;
  due = lastTick < 0 || ts - due > interval ? ts + interval : due + interval;
  const ms = lastTick < 0 ? 0 : ts - lastTick;
  lastTick = ts;
  frameMs = ms;
  const t0 = performance.now();
  // A frame that throws before four are drawn stops the loop (`lost` stays true): the app shows the
  // start-up failure, and nothing more is drawn and thrown under it (review round 4, finding 3). No
  // context loss is reported inside a frame: webglcontextlost comes as a task of its own (Chromium,
  // Firefox and WebKit here, .tmp/R4/syncloss.mjs).
  lost = frames < 4;
  render(time + Math.min(ms / 1000, MAX_DT), Math.min(ms / 1000, MAX_DT), 1);
  lost = false;
  cpuMs = performance.now() - t0;
}

/** Draws one frame at time `seconds`, outside the loop, for the harness and tests: updates run
 *  with dt 0, the mood does not ease (use setMood(m, 1)), the governor does not run. Repeatable:
 *  the same P, S and time give the same frame. `frame(12);` */
export function frame(seconds: number): void {
  render(seconds, 0, 0);
}

function render(seconds: number, dt: number, live: number): void {
  time = seconds;

  // Clock and the default beat (design 3.6). Double precision, then stored.
  const t = time % LOOP;
  F[U_TIME] = t;
  F[U_TIME + 1] = t / LOOP;
  beat(t / LOOP * BEATS_PER_LOOP, 1);

  // The governor first: a tier step (setTier, whose callbacks replace the street's and the air's
  // records) lands before any update has filled a list for the old tier, and a scale step is drawn
  // in this frame (review round 5, finding 8: it ran after the updates, so one frame mixed tiers).
  if (live) govFrame();

  // Canvas and scene size: CSS size x min(devicePixelRatio, the tier's cap) x render scale. The
  // canvas's drawing buffer is the scene size; the browser's compositor scales it to the page.
  // Before the updates, so the view can be computed between the camera and the rest.
  const o = tier * TIER_N;
  const ratio = Math.min(devicePixelRatio, TIERS[o + T_RATIO]!) * scale;
  const w = Math.max(1, canvas.clientWidth * ratio | 0);
  const h = Math.max(1, canvas.clientHeight * ratio | 0);
  if (sizeDirty || w != sceneW || h != sceneH) {
    sizeDirty = 0;
    sceneW = canvas.width = w;
    sceneH = canvas.height = h;
    scene = target(w, h, 1, scene, FORMATS[tier * 3 + FMT_SCENE], TIERS[o + T_MSAA]!);
    const m = TIERS[o + T_MIRROR]!;
    // A tier without a mirror (Low) frees the last one's framebuffer, texture and depth buffer at once,
    // not at garbage collection; the next tier with one makes a new set (review round 3, finding 5).
    mirror = m ? target(Math.max(1, w * m | 0), Math.max(1, h * m | 0), 1, mirror, FORMATS[tier * 3 + FMT_MIRROR], 0, 1) : void (mirror && (gl.deleteFramebuffer(mirror[0]), gl.deleteTexture(mirror[1]), gl.deleteRenderbuffer(mirror[2])));
    for (const f of resizers) f(w, h);
    // The frames after a reallocation are slow and are not load: the governor waits (a window being
    // dragged resizes every few frames; review round 5, finding 5). Its own steps come here too.
    govSized();
  }

  // The camera writes P, the view is computed from it, then every other update runs against this
  // frame's frustum (review round 1, finding 2: lists filled in an update were a frame behind).
  cameraFn?.(dt, time);
  camera(w, h);
  for (const u of updates) u(dt, time);

  // Settings into F; the mood eases (the original's k = 1 - exp(-1.2 dt)), the sun renormalised.
  F[U_BEAT + 3] = S[S_STATION]!;
  F[U_LOOK + 1] = S[S_CRT]!;
  F[U_LOOK + 2] = S[S_MOTION] ? 0.25 : 1;
  const k = 1 - Math.exp(-1.2 * dt);
  for (let i = 0; i < MOOD_N; i++) F[MOOD_BASE + i] = F[MOOD_BASE + i]! + (MOODS[moodTarget * MOOD_N + i]! - F[MOOD_BASE + i]!) * k;
  const sl = Math.hypot(F[U_SUN]!, F[U_SUN + 1]!, F[U_SUN + 2]!);
  for (let i = 0; i < 3; i++) F[U_SUN + i] = F[U_SUN + i]! / sl;

  walk();

  bindTex(TEX_CELLS, cellTex);
  if (mirror) {
    pass(1, mirror);
    mipmaps(mirror);
  }
  pass(0, scene!);
  resolve(scene!);
  post(scene![1]);
  // Counted last, so a frame that threw is not counted (review round 2, finding 4: the app's start-up
  // check waits for four drawn frames).
  frames++;
  if (DEV) devCount(-2, 0);
}

// ---- camera ----------------------------------------------------------------------------------------

function camera(w: number, h: number): void {
  // Wrap P into the tile in place (keeps float32 precision); render space has the camera at (0, y, 0).
  P[P_X] = P[P_X]! - TILE * Math.floor(P[P_X]! / TILE);
  P[P_Z] = P[P_Z]! - TILE * Math.floor(P[P_Z]! / TILE);
  F[U_CAM] = P[P_X]!;
  F[U_CAM + 2] = P[P_Z]!;
  const cy = Math.cos(P[P_YAW]!), sy = Math.sin(P[P_YAW]!);
  const cp = Math.cos(P[P_PITCH]!), sp = Math.sin(P[P_PITCH]!);
  const cr = Math.cos(P[P_ROLL]!), sr = Math.sin(P[P_ROLL]!);
  const ty = Math.tan((P[P_FOV]! || FOV) * Math.PI / 360);
  const tx = ty * w / h;
  // Yaw, then pitch, then roll (three's YXZ): right, up, forward.
  basis[0] = cy * cr + sy * sp * sr;
  basis[1] = cp * sr;
  basis[2] = -sy * cr + cy * sp * sr;
  basis[3] = sy * sp * cr - cy * sr;
  basis[4] = cp * cr;
  basis[5] = cy * sp * cr + sy * sr;
  basis[6] = -sy * cp;
  basis[7] = sp;
  basis[8] = -cy * cp;
  basis[9] = tx;
  basis[10] = ty;
  F[U_FADE + 2] = 2 * ty / h;
  // Frustum side planes through the eye (0, y, 0), inward normals: right + tx fwd, -right + tx fwd,
  // up + ty fwd, -up + ty fwd.
  const y = P[P_Y]!;
  for (let p = 0; p < 4; p++) {
    const s = p & 1 ? -1 : 1, a = p < 2 ? 0 : 3;
    // DEV: whole = -1 culls with half the view (verify --sabotage shows the comparison can fail).
    const tn = (p < 2 ? tx : ty) * (DEV && whole < 0 ? 0.5 : 1);
    const nx = s * basis[a]! + tn * basis[6]!, ny = s * basis[a + 1]! + tn * basis[7]!, nz = s * basis[a + 2]! + tn * basis[8]!;
    planes[p * 6] = nx;
    planes[p * 6 + 1] = ny;
    planes[p * 6 + 2] = nz;
    planes[p * 6 + 3] = ny * y;
    planes[p * 6 + 4] = Math.abs(nx) + Math.abs(nz);
    planes[p * 6 + 5] = Math.abs(ny);
    planes[24 + p] = Math.hypot(nx, ny, nz);
  }
}

// Fills F's per-pass slots: the view-projection and the basis of the main camera, or of the mirror
// camera (the scene reflected in y = 0: the main camera's matrix with its y column negated, so the
// mirror image lines up with the main view; the eye at -y and the basis with y negated).
function passCamera(p: number): void {
  const s = p ? -1 : 1, y = P[P_Y]!;
  F[U_CAM + 1] = s * y;
  F[U_CAM + 3] = p;
  for (let i = 0; i < 3; i++) {
    const m = i == 1 ? s : 1;
    F[U_RIGHT + i] = basis[i]! * m;
    F[U_UP + i] = basis[3 + i]! * m;
    F[U_FWD + i] = basis[6 + i]! * m;
  }
  F[U_RIGHT + 3] = basis[9]!;
  F[U_UP + 3] = basis[10]!;
  // Column-major view-projection, infinite far plane: rows are right / tx, up / ty, then forward
  // twice (z = d - 2 NEAR, w = d, d the distance along forward), applied to (p - eye).
  for (let pass = 1; pass >= 0; pass--) {
    const vp = pass ? U_MVP : U_VP, ys = pass ? -1 : 1;
    for (let i = 0; i < 3; i++) {
      const c = vp + i * 4, m = i == 1 ? ys : 1;
      F[c] = basis[i]! / basis[9]! * m;
      F[c + 1] = basis[3 + i]! / basis[10]! * m;
      F[c + 2] = F[c + 3] = basis[6 + i]! * m;
    }
    F[vp + 12] = -y * basis[1]! / basis[9]!;
    F[vp + 13] = -y * basis[4]! / basis[10]!;
    F[vp + 14] = -y * basis[7]! - 2 * NEAR;
    F[vp + 15] = -y * basis[7]!;
  }
  if (p) for (let i = 0; i < 16; i++) F[U_VP + i] = F[U_MVP + i]!;
}

function pass(p: number, t: Target): void {
  passCamera(p);
  bindTex(TEX_MIRROR, p ? null : mirror ? mirror[1] : null);
  bindTarget(t);
  F[U_RES] = t[3];
  F[U_RES + 1] = t[4];
  gl.bufferData(35345, F, 35048); // UNIFORM_BUFFER, DYNAMIC_DRAW
  gl.frontFace(p ? 2304 : 2305); // CW : CCW
  state(OPAQUE); // so the clear reaches depth
  gl.clearColor(0, 0, 0, 1);
  gl.clear(16640); // COLOR_BUFFER_BIT | DEPTH_BUFFER_BIT
  if (DEV) devCount(-1, p);
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i]!;
    if (p && !l[2]) continue;
    // DEV: the lab page's layer switches (dev/lab; plans/T14-performance.md M1).
    if (DEV && devOff[layerNames[i]!]) continue;
    l[1](p);
    if (DEV) devCount(i, p);
  }
}

// DEV: per-layer draws, vertices and triangles, by pass, into window.__S (name -> [main draws,
// vertices, triangles, mirror draws, vertices, triangles]). i -1 starts a pass; i -2 counts what the
// post function drew since the main pass's last layer, under the name 'post' (main columns).
const devLast = new Float64Array(3);
function devCount(i: number, p: number): void {
  if (DEV) {
    const S2 = (window.__S ||= {});
    if (i != -1) {
      const name = i < 0 ? 'post' : layerNames[i] || 'layer' + i;
      const row = (S2[name] ||= [0, 0, 0, 0, 0, 0]);
      if (row[6] !== frameNo) row.fill(0), row[6] = frameNo;
      for (let k = 0; k < 3; k++) row[p * 3 + k] = row[p * 3 + k]! + COUNT[k]! - devLast[k]!;
    }
    devLast.set(COUNT);
  }
}
let frameNo = 0;

// ---- the instance store and the visible lists (design 3.5) ----------------------------------------
// Sets are parallel arrays indexed by set id (no objects: they do not minify).
const setTexs: WebGLTexture[] = [];
const setVaos: WebGLVertexArrayObject[] = [];
const setBufs: WebGLBuffer[] = [];
const setLists: Uint16Array[] = [];
const setFars: Uint16Array[] = [];
const setStarts: (Int32Array | null)[] = [];
const setIds: (Uint16Array | null)[] = [];
// DEV: the layer name each set was registered under.
const setNames: string[] = [];
// Per set: records, texels per record, near radius, reach, top, divisor, indexed, list count,
// near count, attribute offset of the vertex array (entries), far count during the walk.
const setNum: number[][] = [];
// commitList's upload: a list as floats (ids are exact below 2^24).
const LIST_UP = new Float32Array(65536);
const N_RECORDS = 0, N_TPR = 1, N_NEAR_R = 2, N_REACH = 3, N_TOP = 4, N_DIV = 5, N_INDEXED = 6, N_COUNT = 7, N_NEAR = 8, N_OFFSET = 9;

/** Registers an instance set (design 3.5) and returns its id.
 *  - `records`: texelsPerRecord * 4 floats per record, at most SET_MAX records. Uploaded once into an
 *    RGBA32F texture that the vertex shader reads with rec(n) / recAt(id, n) (unit 4).
 *  - `cellOf`: for things that stand still, the cell index (cz * CELLS + cx) of each record's
 *    anchor; the engine then fills the set's list every frame, nearest cell first, with the ids in
 *    cells that the view can see within the tier's far fade. null for a set whose layer fills its
 *    own list (setList, commitList) in an update.
 *  - `nearRadius`: ids whose cell's nearest point is within it come first in the list and are
 *    counted by setNear (a detailed program for those, a FAR one for the rest). setNearRadius
 *    changes it.
 *  - `reach`: how far (m, horizontally) the set's geometry extends beyond its anchor's cell.
 *  - `top`: how far above the cell's tallest roof (cellTop) its geometry may reach, m.
 *  - `divisor`: instances drawn per list entry (gl_InstanceID % divisor picks the one).
 *  - `capacity`: list entries the set may hold (default: one per record).
 *  `const towers = addSet(boxes, 3, boxCell, 400, 0, 10);` */
export function addSet(records: Float32Array, texelsPerRecord: number, cellOf: Uint16Array | null, nearRadius: number, reach = 0, top = 0, divisor = 1, capacity = 0): number {
  const s = setTexs.length;
  if (DEV) setNames.push(devName);
  const n = records.length / (texelsPerRecord * 4) | 0;
  setNum.push([n, texelsPerRecord, nearRadius, reach, top, divisor, 0, 0, 0, 0, 0]);
  setTexs.push(gl.createTexture()!);
  setRecords(s, records);
  const cap = Math.max(capacity, n, 1);
  setLists.push(new Uint16Array(cap));
  setFars.push(new Uint16Array(cap));
  const vao = gl.createVertexArray()!;
  setVaos.push(vao);
  gl.bindVertexArray(vao);
  // The list goes up as floats (commitList): ANGLE on D3D11 has no float view of 16-bit integers and
  // compiled a second vertex shader for every program at its first draw (1.7 s on the RTX).
  setBufs.push(buf(new Float32Array(cap), 34962, 35048)); // ARRAY_BUFFER, DYNAMIC_DRAW
  attr(0, 1, 5126, 0, 0, divisor); // the list entry, FLOAT
  gl.bindVertexArray(null);
  if (cellOf) {
    maxReach = Math.max(maxReach, reach);
    maxTop = Math.max(maxTop, top + Math.max(...cellTop));
    // Bucket the ids by cell (counting sort, stable by id).
    const start = new Int32Array(CELLS * CELLS + 1);
    for (let i = 0; i < n; i++) start[cellOf[i]! + 1] = start[cellOf[i]! + 1]! + 1;
    for (let c = 0; c < CELLS * CELLS; c++) start[c + 1] = start[c + 1]! + start[c]!;
    const fill = start.slice(0, CELLS * CELLS);
    const ids = new Uint16Array(n);
    for (let i = 0; i < n; i++) ids[fill[cellOf[i]!]!++] = i;
    setStarts.push(start);
    setIds.push(ids);
  } else {
    setStarts.push(null);
    setIds.push(null);
  }
  return s;
}

/** Replaces a set's records (same layout; the count may change, up to the list's capacity for a
 *  cell-listed set it must not). Cost: one upload. For onTier callbacks and the like. */
export function setRecords(s: number, records: Float32Array): void {
  const tpr = setNum[s]![N_TPR]!;
  const n = setNum[s]![N_RECORDS] = records.length / (tpr * 4) | 0;
  const w = REC_ROW * tpr, h = Math.max(1, Math.ceil(n / REC_ROW));
  const data = new Float32Array(w * h * 4);
  data.set(records.subarray(0, n * tpr * 4));
  floatTex(w, h, data, setTexs[s]);
}

/** Adds per-vertex data to a set's draws: `verts` interleaved floats, `sizes[k]` floats at
 *  `layout(location = k + 1)` (divisor 0), and/or a static 16-bit index array, after which
 *  drawSet's `verticesPerInstance` counts indices. Cost: init only.
 *  `setMesh(cars, corners, [3, 1], indices);` */
export function setMesh(s: number, verts: Float32Array | null, sizes: number[], indices: Uint16Array | null): void {
  gl.bindVertexArray(setVaos[s]!);
  if (verts) {
    buf(verts);
    let stride = 0, offset = 0;
    for (const k of sizes) stride += k * 4;
    sizes.forEach((k, i) => {
      attr(i + 1, k, 5126, stride, offset, 0); // FLOAT
      offset += k * 4;
    });
  }
  if (indices) {
    buf(indices, 34963); // ELEMENT_ARRAY_BUFFER, recorded in the vertex array
    setNum[s]![N_INDEXED] = 1;
  }
  gl.bindVertexArray(null);
}

/** Draws list entries [first, first + count) of set `s`, each as `divisor` instances of
 *  `verticesPerInstance` vertices (or indices, after setMesh with indices), with the program you
 *  bound and the set's records on unit 4. Cost: one draw call (two GL calls more when `first`
 *  differs from the last draw of this set). `drawSet(towers, 36, 0, setNear(towers));` */
export function drawSet(s: number, verticesPerInstance: number, first: number, count: number): void {
  const v = setNum[s]!;
  bindTex(TEX_RECORDS, setTexs[s]!);
  if (v[N_OFFSET] != first) {
    v[N_OFFSET] = first;
    gl.bindVertexArray(setVaos[s]!);
    gl.bindBuffer(34962, setBufs[s]!);
    gl.vertexAttribPointer(0, 1, 5126, false, 0, first * 4); // FLOAT
  }
  drawInst(setVaos[s]!, verticesPerInstance, count * v[N_DIV]!, v[N_INDEXED]);
}

/** Entries in set s's list this frame. */
export function setCount(s: number): number {
  return setNum[s]![N_COUNT]!;
}

/** How many of those come first and lie within the set's near radius. */
export function setNear(s: number): number {
  return setNum[s]![N_NEAR]!;
}

/** Changes a set's near radius (from the next walk). */
export function setNearRadius(s: number, r: number): void {
  setNum[s]![N_NEAR_R] = r;
}

/** The list of a set whose layer fills it itself (cellOf null): write entries, then commitList. */
export function setList(s: number): Uint16Array {
  return setLists[s]!;
}

/** Uploads the first `count` entries of a layer-filled list; `near` of them (default all) are its
 *  near prefix. Call from an update. Cost: one bufferSubData. */
export function commitList(s: number, count: number, near = count): void {
  const v = setNum[s]!;
  v[N_COUNT] = count;
  v[N_NEAR] = near;
  if (!count) return;
  gl.bindBuffer(34962, setBufs[s]!);
  const list = setLists[s]!;
  for (let i = 0; i < count; i++) LIST_UP[i] = list[i]!;
  gl.bufferSubData(34962, 0, LIST_UP, 0, count);
}

// The spiral: cell offsets (dx, dz) in -20..20, nearest first (centre distance, then a fixed order).
const SPIRAL = new Int8Array(2 * 41 * 41);
// Per spiral entry: its 4 x 4 block of offsets (11 x 11 blocks), and a lower bound of the distance
// from the camera to any point of the cell (centre distance less two half-diagonals).
const SPIRAL_BLOCK = new Uint8Array(41 * 41);
const SPIRAL_NEAR = new Float32Array(41 * 41);
const blockSeen = new Uint8Array(121);
// The largest reach and top of any cell-listed set, and the tallest cell (for the block test).
let maxReach = 0;
let maxTop = 0;
{
  const o: number[] = [];
  for (let i = 0; i < 41 * 41; i++) o.push(i);
  const d = (i: number): number => ((i % 41) - 20) ** 2 + ((i / 41 | 0) - 20) ** 2;
  o.sort((a, b) => d(a) - d(b) || a - b);
  o.forEach((i, k) => {
    SPIRAL[2 * k] = (i % 41) - 20;
    SPIRAL[2 * k + 1] = (i / 41 | 0) - 20;
    SPIRAL_BLOCK[k] = ((i / 41 | 0) >> 2) * 11 + ((i % 41) >> 2);
    SPIRAL_NEAR[k] = Math.sqrt(d(i)) * CELL - 1.42 * CELL;
  });
}

// One box against the frustum side planes. Centre (cx, 0, cz) in render space, half-sizes hxz and
// hy (y spans -hy..hy: the box and its reflection, so one list serves both passes).
function boxSeen(cx: number, cz: number, hxz: number, hy: number): number {
  for (let p = 0; p < 24; p += 6) {
    if (planes[p]! * cx + planes[p + 2]! * cz + planes[p + 4]! * hxz + planes[p + 5]! * hy < planes[p + 3]!) return 0;
  }
  return 1;
}

/** 1 when cell (cx, cz) (any integers; wrapped) may be seen this frame, with geometry reaching
 *  `reach` metres beyond the cell and `top` metres above its tallest roof, in either pass; within
 *  the far fade. For layers that fill their own lists, from an update or a draw: both see this
 *  frame's view (the camera's update and the frustum come before the other updates). */
export function cellSeen(cx: number, cz: number, reach = 0, top = 0): number {
  const r = F[U_FADE + 1]!;
  let x = cx * CELL + CELL / 2 - P[P_X]!, z = cz * CELL + CELL / 2 - P[P_Z]!;
  x -= TILE * Math.floor(x / TILE + 0.5);
  z -= TILE * Math.floor(z / TILE + 0.5);
  const ex = Math.max(Math.abs(x) - CELL / 2, 0), ez = Math.max(Math.abs(z) - CELL / 2, 0);
  if (ex * ex + ez * ez > r * r) return 0;
  return whole > 0 ? 1 : boxSeen(x, z, CELL / 2 + reach, cellTop[((cz % CELLS + CELLS) % CELLS) * CELLS + (cx % CELLS + CELLS) % CELLS]! + top);
}

/** 1 when a disc of radius r around render-space (x, z), up to `top` metres high, may be seen. */
export function discSeen(x: number, z: number, r: number, top = 0): number {
  return whole > 0 ? 1 : boxSeen(x, z, r, top);
}

/** The part of an axis-aligned line that may be seen: the line runs along x (axis 0) or z (axis 1)
 *  at render-space `across` (the other coordinate, relative to the camera), from the ground up to
 *  `top` metres. Clipped to the disc of `radius` around the camera and to the view, widened by
 *  `pad` metres. Writes [from, to] (render space, along the axis) into SPAN and returns 1, or
 *  returns 0 when nothing of it can be seen. A steep downward view is bounded by the frustum's side
 *  planes, which close round the ground under the camera. */
export function laneSpan(axis: number, across: number, radius: number, pad: number, top = 0): number {
  const half = radius * radius - across * across;
  if (half <= 0) return 0;
  let a = -Math.sqrt(half), b = -a;
  if (!(whole > 0)) {
    for (let p = 0; p < 24; p += 6) {
      // Plane value along the line: f(s) = nAlong s + nAcross across + |ny| top + pad |n| - offset.
      const na = planes[p + axis * 2]!, nc = planes[p + 2 - axis * 2]!;
      const c = nc * across + planes[p + 5]! * top + pad * planes[24 + p / 6]! - planes[p + 3]!;
      if (Math.abs(na) < 1e-9) {
        if (c < 0) return 0;
      } else if (na > 0) a = Math.max(a, -c / na);
      else b = Math.min(b, -c / na);
    }
  }
  SPAN[0] = a;
  SPAN[1] = b;
  return a < b ? 1 : 0;
}

/** DEV: runs the walk (and its uploads) once more with the current camera, for timing. */
export function devWalk(): void {
  if (DEV) walk();
}

/** DEV: per set [entries this frame, near entries, records, 1 when the engine fills the list from
 *  cells (0: the layer fills it), instances per entry]. */
export function sets(): number[][] {
  return DEV ? setNum.map((v, s) => [v[N_COUNT]!, v[N_NEAR]!, v[N_RECORDS]!, setStarts[s] ? 1 : 0, v[N_DIV]!]) : [];
}

/** DEV: the layer each set was registered under (devLayer), by set id. */
export function setLayers(): string[] {
  return DEV ? setNames : [];
}

// The walk: once a frame, every cell-listed set's list, nearest cell first.
function walk(): void {
  if (DEV) frameNo++;
  const camX = P[P_X]!, camZ = P[P_Z]!, r1 = F[U_FADE + 1]!;
  const ci = Math.floor(camX / CELL), cj = Math.floor(camZ / CELL);
  // Of the 41 offsets per axis, keep the 40 whose cell centres lie within half a tile of the
  // camera, so every cell is visited once, at the copy where its anchors are drawn. (An anchor
  // whose own nearest copy differs is more than 3,120 m away: beyond every tier's far fade.)
  const skipX = camX - ci * CELL > CELL / 2 ? -20 : 20, skipZ = camZ - cj * CELL > CELL / 2 ? -20 : 20;
  const ns = setTexs.length, all = whole > 0;
  for (let s = 0; s < ns; s++) if (setStarts[s]) setNum[s]![N_COUNT] = setNum[s]![N_NEAR] = 0, setNum[s]![N_OFFSET + 1] = 0;
  // Blocks of 4 x 4 offsets first (121 tests with the largest reach and top), so the cells of a
  // block out of view cost one lookup each.
  for (let b = 0; b < 121; b++) {
    const bx = (ci + (b % 11) * 4 - 20) * CELL - camX + 2 * CELL, bz = (cj + (b / 11 | 0) * 4 - 20) * CELL - camZ + 2 * CELL;
    blockSeen[b] = all ? 1 : boxSeen(bx, bz, 2 * CELL + maxReach, maxTop);
  }
  for (let k = 0; k < 41 * 41; k++) {
    if (!all && SPIRAL_NEAR[k]! > r1) break;
    if (!blockSeen[SPIRAL_BLOCK[k]!]) continue;
    const dx = SPIRAL[2 * k]!, dz = SPIRAL[2 * k + 1]!;
    if (dx == skipX || dz == skipZ) continue;
    const x0 = (ci + dx) * CELL - camX, z0 = (cj + dz) * CELL - camZ;
    const ex = Math.max(x0, -x0 - CELL, 0), ez = Math.max(z0, -z0 - CELL, 0);
    const dn = Math.sqrt(ex * ex + ez * ez);
    if (dn > r1 && !all) continue;
    const cell = ((cj + dz + CELLS) % CELLS) * CELLS + (ci + dx + CELLS) % CELLS;
    const top = cellTop[cell]!;
    for (let s = 0; s < ns; s++) {
      const start = setStarts[s];
      if (!start) continue;
      const i0 = start[cell]!, i1 = start[cell + 1]!;
      if (i0 == i1) continue;
      const v = setNum[s]!;
      if (!all && !boxSeen(x0 + CELL / 2, z0 + CELL / 2, CELL / 2 + v[N_REACH]!, top + v[N_TOP]!)) continue;
      const ids = setIds[s]!;
      if (dn < v[N_NEAR_R]!) {
        const list = setLists[s]!;
        let c = v[N_NEAR]!;
        for (let i = i0; i < i1; i++) list[c++] = ids[i]!;
        v[N_NEAR] = c;
      } else {
        const far = setFars[s]!;
        let c = v[N_OFFSET + 1]!;
        for (let i = i0; i < i1; i++) far[c++] = ids[i]!;
        v[N_OFFSET + 1] = c;
      }
    }
  }
  for (let s = 0; s < ns; s++) {
    if (!setStarts[s]) continue;
    const v = setNum[s]!, list = setLists[s]!, far = setFars[s]!;
    const near = v[N_NEAR]!, nf = v[N_OFFSET + 1]!;
    for (let i = 0; i < nf; i++) list[near + i] = far[i]!;
    commitList(s, near + nf, near);
  }
}
