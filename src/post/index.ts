// Post (plans/T03-post.md; architecture.md 3.7, 3.8): the original's bloom from half size, its grade,
// the CRT look. Owner: T03.
//
// Each frame, one program (post.glsl; X0.x picks the pass):
//   L downs   scene -> level 1 (half size; the luminance key is applied per tap) -> ... -> level L
//   L-1 ups   level i+1 tented and added onto level i in place, i = L-1 .. 1
//   1 final   to the canvas: aberration, bloom, grade, sRGB
// The original's up pass is mix(down_i, tent(up_i+1), 0.78). Added in place with gain 0.78 / 0.22 on
// the first up and 0.78 on the rest, level 1 ends as the original's top level divided by 0.22, so the
// final pass reads it times 0.22 x 1.15 (the original's intensity).
// Units: 5 holds the scene for every pass, 0 the level being read (nothing while level 1 is drawn).
// The canvas's drawing buffer is the scene's size, so the browser's compositor does the upscale.
import { onResize, setPost, tier } from '../engine';
import { bindTarget, bindTex, FULL, FULL_ADD, gl, prog, state, target, tri, type Target } from '../gl';
import { FMT_BLOOM, FMT_MIRROR, FORMATS, S, S_CRT } from '../contracts';
import { card } from './card';
import src from './post.glsl';

/** Bloom levels: level i + 1 is the scene size halved i + 1 times (rounded, as the original); seven
 *  on every tier (plans/T03-post.md, Decision log: six already moves the halo by 4.5 levels). */
const levels: Target[] = [];
let count = 0;
/** The CRT's line pitch in buffer pixels: 3 CSS pixels, never under 3. */
let pitch = 3;

/** Compiles the post program, sizes the bloom levels on every resize and sets the post function. */
export function init(): void {
  const p = prog(src);
  // Looked up at the first frame, not here: a lookup waits for this program's link, which would
  // hold up every later layer's programs from being queued (plans/T00-foundation.md, section 11).
  let x0: WebGLUniformLocation | null = null;
  let gain = 0.253; // 0.22 x 1.15
  // Target formats (plans/T03-post.md M2): the mirror is R11F_G11F_B10F on the tiers that have one;
  // the scene and the bloom stay RGBA16F (B bands the sky's blue, and both GPUs here truncate on
  // writing it, which darkens the bloom's sum of in-place passes).
  FORMATS[3 + FMT_MIRROR] = FORMATS[6 + FMT_MIRROR] = 35898;
  if (DEV) {
    const q = new URLSearchParams(location.search);
    // fmt=abb: the formats of the scene, mirror and bloom targets on every tier (a RGBA16F,
    // b R11F_G11F_B10F, c RGBA8); levels=n; bloom=0 leaves the bloom out of the final pass.
    const f = q.get('fmt');
    if (f) for (let i = 0; i < 9; i++) FORMATS[i] = [34842, 35898, 32856]['abc'.indexOf(f[i % 3]!)]!;
    if (q.get('bloom') === '0') gain = 0;
    // crt=0.7: the screen look on (the app's menu sets S[S_CRT] in the product). Only when given: a
    // CRT choice the app restored stays (review round 3, finding 10).
    if (q.has('crt')) S[S_CRT] = Number(q.get('crt'));
    card(q.get('card') === '1');
    // raw=1: the card (or the scene) through the harness's plain blit, post left out.
    if (q.get('raw') === '1') return;
  }
  onResize((w, h) => {
    // The canvas fills the window, so buffer pixels per CSS pixel are h / innerHeight.
    pitch = Math.max(3, 3 * h / innerHeight);
    count = 7;
    if (DEV) count = Number(new URLSearchParams(location.search).get('levels')) || count;
    for (let i = 0; i < count; i++) levels[i] = target(w = Math.round(w / 2) || 1, h = Math.round(h / 2) || 1, 0, levels[i], FORMATS[tier * 3 + FMT_BLOOM]);
  });
  setPost((scene) => {
    gl.useProgram(p);
    x0 ||= gl.getUniformLocation(p, 'X0');
    bindTex(5, scene);
    state(FULL);
    for (let i = 0; i < count; i++) {
      bindTarget(levels[i]!);
      bindTex(0, i ? levels[i - 1]![1] : null);
      gl.uniform4f(x0, i && 1, 0, 0, 0);
      tri();
    }
    state(FULL_ADD);
    for (let i = count - 1; i--;) {
      bindTarget(levels[i]!);
      bindTex(0, levels[i + 1]![1]);
      gl.uniform4f(x0, 2, i < count - 2 ? 0.78 : 0.78 / 0.22, 0, 0);
      tri();
    }
    bindTarget(null);
    bindTex(0, levels[0]![1]);
    state(FULL);
    gl.uniform4f(x0, 3, gain, pitch, 0);
    tri();
  });
}
