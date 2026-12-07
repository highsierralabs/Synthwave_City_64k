// Dev harness: the entry used by scripts/shot.mjs, scripts/dev.mjs, scripts/verify.mjs and smoke's
// engine check. A generated entry imports this and only the layers it was asked for, then calls
// harness(). Not shipped. Owner: T00.
//
// Parameters, the original harness's (design 4.4), from the query and then the hash (the hash wins):
//   cam    x,y,z,yaw,pitch[,roll,fov]   the pose (contracts.ts P; fov in degrees); overrides view
//   view   a named view (views.ts): high away sun canyon street side roof plaza mega top low edge up down far
//   t      seconds; draws that one frame with time frozen. Without t the loop runs live.
//   q      tier 0, 1, 2 (default 2)        mood  0, 1, 2 (default 0)     seed  the city's seed
//   post   0 skips post's init (the engine's plain blit shows the scene)
//   whole  1 draws every set whole (no culling; DEV)
//   tour   1 lets the camera module drive (when the entry included it)
//   reduced  1 sets reduced motion (S[S_MOTION] = 1, so uLook.z is 0.25), as the app's setting would
//   Any other key=value is left in the URL for layers to read in DEV code (shot.mjs --param k=v).
// The page carries a viewport meta (width=device-width), so phone emulation lays it out at the
// phone's own width, as the product does, not 980 px wide.
//
// window.__H (for scripts): go(query) re-applies parameters and draws; step(t, dx, dy, dz) moves
// the camera and draws at time t; info() describes the run; bench(n) times n walks of the visible
// lists. window.__READY is set after the first requested frame.
import { boot, cpuMs, frames, devLayer, devWalk, devWhole, frame, frameMs, run, sceneH, sceneW, setLayers, setMood, setPost, setTier, sets, tier } from '../../src/engine';
import { bindTarget, bindTex, FULL, gl, prog, ready, state, tri } from '../../src/gl';
import blit from './blit.glsl';
import { P, P_FOV, P_PITCH, P_ROLL, P_X, P_Y, P_YAW, P_Z, S, S_CAP, S_MOTION, S_SEED } from '../../src/contracts';
import { boxCount, megaCount } from '../../src/plan/index';
import { computeViews } from './views';

type Init = () => void;
type Info = {
  renderer: string; layers: string[]; scene: string; tier: number; boxes: number; megas: number;
  errors: string[]; pose: number[]; ms: number; frameMs: number; cpuMs: number; frames: number;
  stats: Record<string, number[]>; sets: number[][]; setLayers: string[];
};
declare global {
  interface Window {
    __READY?: boolean;
    __H?: {
      go(query: string): void;
      step(t: number, dx: number, dy: number, dz: number): void;
      info(): Info;
      bench(n: number): number;
      cap(n: number): void;
    };
  }
}

function params(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of [location.search, location.hash]) {
    for (const kv of part.replace(/^[?#]/, '').split('&')) {
      const i = kv.indexOf('=');
      if (i > 0) out[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
    }
  }
  return out;
}

function pose(p: Record<string, string>): void {
  const views = computeViews();
  const v = p.cam ? p.cam.split(',').map(Number) : views[p.view ?? 'high'] ?? views.high!;
  P[P_X] = v[0] ?? 3200;
  P[P_Y] = v[1] ?? 300;
  P[P_Z] = v[2] ?? 3200;
  P[P_YAW] = v[3] ?? 0;
  P[P_PITCH] = v[4] ?? 0;
  P[P_ROLL] = v[5] ?? 0;
  P[P_FOV] = v[6] ?? 0;
}

export function harness(layers: [string, Init][], camera?: (el: HTMLElement, onAction: (a: number) => void) => void): void {
  document.title = 'harness';
  const meta = document.createElement('meta');
  meta.name = 'viewport';
  meta.content = 'width=device-width,initial-scale=1';
  document.head.append(meta);
  document.body.style.cssText = 'margin:0;background:#000;overflow:hidden';
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
  document.body.append(canvas);
  let p = params();
  const started = performance.now();
  if (p.seed) S[S_SEED] = Number(p.seed);
  const motion = (): void => {
    S[S_MOTION] = p.reduced === '1' ? 1 : 0;
  };
  motion();
  if (!boot(canvas)) {
    document.body.textContent = 'no WebGL2';
    window.__READY = true;
    return;
  }
  setTier(Number(p.q ?? 2));
  devWhole(Number(p.whole ?? 0));
  // The default post (replaced by post's init when it is included and is not a stub).
  const copy = prog(blit);
  setPost((s) => {
    bindTarget(null);
    gl.useProgram(copy);
    bindTex(0, s);
    state(FULL);
    tri();
  });
  const names: string[] = [];
  for (const [name, init] of layers) {
    if (name === 'post' && p.post === '0') continue;
    devLayer(name);
    init();
    names.push(name);
  }
  devLayer('');
  const tour = p.tour === '1' && camera;
  if (tour) camera(canvas, () => {});
  else pose(p);
  setMood(Number(p.mood ?? 0), 1);
  let ms = 0;

  // With time frozen the same frame is drawn again on the next ticks: WebKit shows black for a
  // frame drawn once outside requestAnimationFrame (preserveDrawingBuffer is off) [O: T00 M2].
  // frame() is repeatable, so each redraw is the same picture. Redrawing on every tick instead made
  // a few pixels differ by one level between page loads in Chromium [O: T00 M5], so it stops.
  let frozen = -1;
  let redraws = 0;
  const again = (): void => {
    if (frozen >= 0) frame(frozen);
    if (++redraws < 3) requestAnimationFrame(again);
  };
  const draw = (t: number): void => {
    frozen = t;
    const t0 = performance.now();
    frame(t);
    ms = performance.now() - t0;
  };
  window.__H = {
    go(query: string) {
      history.replaceState(null, '', '?' + query.replace(/^[?#]/, ''));
      p = params();
      motion();
      setTier(Number(p.q ?? 2));
      devWhole(Number(p.whole ?? 0));
      setMood(Number(p.mood ?? 0), 1);
      if (!tour) pose(p);
      draw(Number(p.t ?? 10));
    },
    step(t: number, dx: number, dy: number, dz: number) {
      P[P_X] = P[P_X]! + dx;
      P[P_Y] = P[P_Y]! + dy;
      P[P_Z] = P[P_Z]! + dz;
      draw(t);
    },
    info(): Info {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
        layers: names, scene: `${sceneW}x${sceneH}`, tier, boxes: boxCount, megas: megaCount,
        errors: window.__E ?? [], pose: Array.from(P.slice(0, 7), (x) => +x.toFixed(3)), ms: +ms.toFixed(2),
        frameMs, cpuMs, frames, stats: window.__S ?? {}, sets: sets(), setLayers: setLayers(),
      };
    },
    cap(n: number) {
      S[S_CAP] = n;
    },
    bench(n: number): number {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) devWalk();
      return (performance.now() - t0) / n;
    },
  };
  // Programs link in parallel; nothing draws until they have (gl.ts ready()).
  ready(() => {
    if (p.t === undefined) run();
    else {
      draw(Number(p.t));
      requestAnimationFrame(again);
    }
    console.log(`harness: ${names.join(', ') || 'no layers'} in ${(performance.now() - started).toFixed(0)} ms`);
    window.__READY = true;
  });
}
