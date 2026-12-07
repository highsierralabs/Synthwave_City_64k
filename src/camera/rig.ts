// The camera rig (plans/T12-camera.md M2 to M5; the original's rig.ts, flight.ts, viewpoints.ts and
// input.ts, CAM-03 to CAM-08): one camera that is either on the tour or in the viewer's hands, and
// moves between the two without a jump; free flight with sliding collision; the six viewpoints;
// and the input state the DOM listeners in index.ts feed with plain numbers. Owner: T12.
//
// Phases: 0 tour (the pose is the tour's), 1 join (flying back to a road, with collision), 2 blend
// (cross-fading onto a new tour that started there), 3 free (flight), 4 ease (a one-second glide
// to a viewpoint, then free). Phases 0 to 2 are "on the tour" (MODE_TOUR), 3 and 4 free flight.
// Poses are Float64Array(9) laid out as tour.ts's TOUR: x, y, z, yaw, pitch, roll, vx, vy, vz.
//
// Pure: no DOM, no clock (the caller passes dt and the time), so unit tests fly it.
import {
  ACT_FREE, ACT_MUTE, ACT_TOUR, ACT_VIEW, CB_HEIGHT, CB_N, CELL, CELL_HEIGHT_UNIT, CELLS, FOV, LM_CX, LM_CZ,
  LM_HEIGHT, LM_N, LM_X, LM_Z, P, P_FOV, P_PITCH, P_ROLL, P_X, P_Y, P_YAW, P_Z, S, S_MODE, S_MOTION, S_SEED, TILE,
} from '../contracts';
import { FEAT_GAMEPAD, FEAT_PHOTO, FEAT_STATS, FEAT_VIEWS } from '../features';
import { cells, collide, heightAt, landmarks, megaCount, plazaCount } from '../plan/index';
import { hashInts } from '../rand';
import { angle, clamp, smoothstep, tileDelta, TOUR, tourSample, tourStart } from './tour';

/** Seconds a free look on the tour holds after the last drag, and the stiffness of the spring that
 *  then returns it (the operator's tuning, 2026-11-17). */
export const LOOK_HOLD = 5;
export const LOOK_OMEGA = 1.6;
/** Radians of look per pixel: mouse, touch. */
export const MOUSE_LOOK = 0.0022;
export const TOUCH_LOOK = 0.0045;
const DEG = Math.PI / 180;

// ---- input: written by the listeners (index.ts) through the functions below -------------------
/** Held keys, bit i for KEYS[i] (i under 12). */
let keys = 0;
// Without FEAT_PHOTO the P key is left to the browser, and without FEAT_STATS the H key: '-' matches
// no key code.
const KEYS = ('KeyW KeyS ArrowUp ArrowDown KeyD KeyA KeyE KeyQ ArrowLeft ArrowRight ShiftLeft ShiftRight KeyM ' + (FEAT_STATS ? 'KeyH' : '-') + ' KeyT ' + (FEAT_PHOTO ? 'KeyP' : '-') + ' KeyR').split(' ');
/** Action keys, ACT_MUTE + index. */

/** Fingers down, oldest first (the first one steers), and where each was last seen. */
const fingerId: number[] = [];
const fingerX: number[] = [];
const fingerY: number[] = [];
let mouseDown = 0;
/** Look waiting to be applied, radians (positive yaw turns left, positive pitch looks up): free
 *  look on the tour, or the view in free flight. The update applies and zeroes it. */
let lookYawIn = 0;
let lookPitchIn = 0;
/** Lens zoom waiting to be applied, a factor on tan(fov / 2); below 1 zooms in. */
let zoomIn = 1;
// The press that may become a tap, and whether the last one was a tap a second one can complete.
let tapId = -1;
let tapValid = 0;
let tapMouse = 0;
let tapStart = 0;
let tapX = 0;
let tapY = 0;
let armed = 0;
let lastEnd = 0;
let lastMouse = 0;
let lastX = 0;
let lastY = 0;
/** Gamepad: forward, right, up, turn, tilt, boost. */
const PAD = new Float64Array(6);

// ---- the rig -----------------------------------------------------------------------------------
/** The phase (see the head of the file). Read by index.ts. */
export let phase = 0;
/** Metres per second of the pose last written. */
export let speed = 0;
let act: (action: number) => void;
let rate = 1;
let bank = 1;
let lastTime = -1;
let tourT = 0;
let epoch = 0;
let kick = 0;
// Free look on the tour: an offset from the tour's view, seconds since the last drag, and a lens.
let lookYaw = 0;
let lookPitch = 0;
let lookIdle = 0;
let tourFov = FOV;
let lens = FOV;
/** Spring rates: 0, 1 the free look's yaw and pitch; 2, 3 the join's turn. */
const RATE = new Float64Array(4);
/** The pose last written (x and z unwrapped). */
export const OUT = new Float64Array(9);
/** Free flight's state, as a pose (x, y, z are what collide moves). */
export const FREE = new Float64Array(9);
/** The tour as the rig sees it (bank and clock rate applied), during the blend. */
const SEEN = new Float64Array(9);
/** A viewpoint (velocity and roll 0), and the pose a glide to it started from. */
export const VIEW = new Float64Array(9);
const FROM = new Float64Array(9);
// Scratch vectors: the move of a step, a position before collision, the push of a collision.
const MOVE = new Float64Array(3);
const BEFORE = new Float64Array(3);
const PUSH = new Float64Array(3);
/** The direction fly() asks for (slide() overwrites PUSH). */
const AIM = new Float64Array(3);
const probe = new Float64Array(3);
// Returning to the tour: the climb when boxed in, where the new tour starts, how long it has taken.
let viaY = 0;
let joinT = 0;
let joinLimit = 0;
const JOIN = new Float64Array(9);
let easeT = 0;

/** DEV counters: collide calls and physics steps (tests/camera reads them). */
export let devCollides = 0;
export let devSteps = 0;

/** Starts the tour from the opening shot; `report` receives the ACT_* codes. */
export function rigInit(report: (action: number) => void): void {
  act = report;
  phase = 0;
  lastTime = -1;
  tourStart(S[S_SEED]!, 0, 0, 0, -1);
}

/** v eased towards a target at rate k per second over dt. */
const ease = (v: number, target: number, k: number, dt: number): number => v + (target - v) * (1 - Math.exp(-k * dt));
const held = (i: number): number => keys >> i & 1;
/** PUSH . a[o .. o + 2]. */
const dot = (a: Float64Array, o: number): number => a[o]! * PUSH[0]! + a[o + 1]! * PUSH[1]! + a[o + 2]! * PUSH[2]!;

/** dst = a + (b - a) t over the first n slots of two poses: x and z the short way round the tile,
 *  yaw the short way round the circle. */
function mix(dst: Float64Array, a: Float64Array, b: Float64Array, t: number, n: number): void {
  for (let i = 0; i < n; i++) dst[i] = a[i]! + (i == 3 ? angle : tileDelta)(b[i]! - a[i]!) * t;
}

/** One step of a critically damped spring of stiffness w, from `offset` (value minus target), its
 *  rate kept in v[i]; returns the change of the value. */
function spring(offset: number, v: Float64Array, i: number, w: number, dt: number): number {
  const e = Math.exp(-w * dt), b = v[i]! + w * offset, next = (offset + b * dt) * e;
  v[i] = (b - w * (offset + b * dt)) * e;
  return next - offset;
}

// ---- free flight (CAM-04) ----------------------------------------------------------------------

/** Moves FREE by MOVE in moves of at most 1.5 m (at most 96), so no wall is skipped. Where the
 *  1.8 m sphere is pushed out of a box, the rest of the move and the velocity lose their component
 *  into that wall, so it slides. */
function slide(): void {
  const n = Math.min(96, Math.ceil(Math.hypot(MOVE[0]!, MOVE[1]!, MOVE[2]!) / 1.5) || 1);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) BEFORE[j] = FREE[j] = FREE[j]! + MOVE[j]! / n;
    if (DEV) devCollides++;
    if (collide(FREE, 1.8)) {
      for (let j = 0; j < 3; j++) PUSH[j] = FREE[j]! - BEFORE[j]!;
      const l = dot(PUSH, 0), into = Math.min(0, dot(FREE, 6)) / l, rest = Math.min(0, dot(MOVE, 0)) / l;
      if (l > 1e-12) {
        for (let j = 0; j < 3; j++) {
          FREE[6 + j] = FREE[6 + j]! - into * PUSH[j]!;
          MOVE[j] = MOVE[j]! - rest * PUSH[j]!;
        }
      }
    }
  }
  if (FREE[1]! > 1500) {
    FREE[1] = 1500;
    FREE[7] = Math.min(FREE[7]!, 0);
  }
  FREE[0] = FREE[0]! - TILE * Math.floor(FREE[0]! / TILE);
  FREE[2] = FREE[2]! - TILE * Math.floor(FREE[2]! / TILE);
}

/** One frame of flight. Axes -1..1 in the camera's frame: forward along the view (climbs when
 *  looking up), right along the horizon, up along world y at 0.7. Velocity approaches the target
 *  at 3/s, integrated exactly in steps of at most 1/120 s, so 30, 60 and 144 Hz fly one path. Top
 *  speed 45 m/s at the street, doubling every 300 m of height, times 3.5 with boost. */
export function fly(forward: number, right: number, up: number, boost: number, dt: number): void {
  const cp = Math.cos(FREE[4]!), sy = Math.sin(FREE[3]!), cy = Math.cos(FREE[3]!);
  AIM[0] = -sy * cp * forward + cy * right;
  AIM[1] = Math.sin(FREE[4]!) * forward + up * 0.7;
  AIM[2] = -cy * cp * forward - sy * right;
  const m = Math.max(1, Math.hypot(AIM[0], AIM[1], AIM[2])), n = Math.ceil(dt * 120 - 1e-9), h = dt / n, e = Math.exp(-3 * h);
  for (let i = 0; i < n; i++) {
    if (DEV) devSteps++;
    const top = 45 * (1 + clamp(FREE[1]! + FREE[7]! * h / 2, 0, 1500) / 300) * (boost ? 3.5 : 1) / m;
    for (let j = 0; j < 3; j++) {
      const target = AIM[j]! * top, r = FREE[6 + j]! - target;
      FREE[6 + j] = target + r * e;
      MOVE[j] = target * h + r * (1 - e) / 3;
    }
    slide();
  }
}

/** One step of a critically damped spring (omega 1.6) pulling FREE towards a point, with
 *  collision; the point is taken to be at most 120 m away, which caps the speed at about 96 m/s. */
function towards(x: number, y: number, z: number, dt: number): void {
  PUSH[0] = tileDelta(FREE[0]! - x);
  PUSH[1] = FREE[1]! - y;
  PUSH[2] = tileDelta(FREE[2]! - z);
  const s = Math.min(1, 120 / Math.hypot(PUSH[0], PUSH[1], PUSH[2]));
  for (let j = 0; j < 3; j++) MOVE[j] = spring(PUSH[j]! * s, FREE, 6 + j, 1.6, dt);
  slide();
}

/** The tour at tourT, with the bank and the clock rate applied, into `dst`. */
function seeTour(dst: Float64Array): void {
  tourSample(tourT);
  dst.set(TOUR);
  dst[5] = dst[5]! * bank;
  for (let j = 6; j < 9; j++) dst[j] = dst[j]! * rate;
}

/** Between the tour and free flight: no look offset, the lens heads back to FOV, a tap in
 *  progress and any input not yet applied are dropped. */
function dropLook(): void {
  lookYaw = lookPitch = lookIdle = RATE[0] = RATE[1] = lookYawIn = lookPitchIn = tapValid = armed = 0;
  tourFov = FOV;
  zoomIn = 1;
}

// ---- changes of phase (CAM-03) -------------------------------------------------------------------

/** Free flight from the pose last written: its velocity, and the view with any free look in it. */
function takeOver(): void {
  FREE.set(OUT);
  FREE[4] = clamp(FREE[4]!, -1.5, 1.5);
  phase = 3;
  dropLook();
  act(ACT_FREE);
}

/** True if a 1 m sphere can travel straight from FREE to (x, y, z) without touching a box. */
function clearTo(x: number, y: number, z: number): boolean {
  const dx = x - FREE[0]!, dy = y - FREE[1]!, dz = z - FREE[2]!;
  const n = Math.ceil(Math.hypot(dx, dy, dz) / 1.5) || 1;
  for (let i = 1; i <= n; i++) {
    probe[0] = FREE[0]! + dx * i / n;
    probe[1] = FREE[1]! + dy * i / n;
    probe[2] = FREE[2]! + dz * i / n;
    if (collide(probe, 1)) return false;
  }
  return true;
}

/** Starts returning to the tour: the nearest road line round the camera's cell that it can reach
 *  in a straight line (or, boxed in, the nearest after climbing over the cell's roofs), and a new
 *  tour from there, heading the way the camera moves or looks. */
function startJoin(): void {
  if (phase > 3) FREE.set(OUT);
  const px = FREE[0] = FREE[0]! - TILE * Math.floor(FREE[0]! / TILE), pz = FREE[2] = FREE[2]! - TILE * Math.floor(FREE[2]! / TILE);
  const cx = Math.floor(px / CELL), cz = Math.floor(pz / CELL), lx = px - cx * CELL, lz = pz - cz * CELL;
  let y = Math.max(FREE[1]!, 3), best = -1, bestD = 1e9, near = 0, nearD = 1e9;
  // The four road lines round this cell: 0 and 1 run along z (x = cx, cx + 1), 2 and 3 along x.
  for (let c = 0; c < 4; c++) {
    const d = c == 0 ? lx : c == 1 ? CELL - lx : c == 2 ? lz : CELL - lz;
    if (d < nearD) {
      nearD = d;
      near = c;
    }
    if (d < bestD && clearTo(c < 2 ? (cx + c) * CELL : px, y, c < 2 ? pz : (cz + c - 2) * CELL)) {
      best = c;
      bestD = d;
    }
  }
  viaY = 0;
  joinLimit = 9;
  if (best < 0) {
    // Boxed in: rise above this cell's roofs first, then cross to the nearest road.
    best = near;
    viaY = y = Math.min(1480, Math.max(y, cells[(cz * CELLS + cx) * CB_N + CB_HEIGHT]! * CELL_HEIGHT_UNIT + 25));
    joinLimit = 9 + (y - FREE[1]!) / 50;
  }
  // Fly on in the direction the camera is already going, or failing that, looking.
  const moving = Math.hypot(FREE[6]!, FREE[8]!) > 3;
  tourStart(hashInts(S[S_SEED]!, ++epoch), best < 2 ? (cx + best) * CELL : px, y, best < 2 ? pz : (cz + best - 2) * CELL,
    best < 2
      ? ((moving ? FREE[8]! : -Math.cos(FREE[3]!)) > 0 ? 2 : 0)
      : (moving ? FREE[6]! : -Math.sin(FREE[3]!)) > 0 ? 3 : 1);
  joinT = tourT = RATE[2] = RATE[3] = 0;
  seeTour(JOIN);
  phase = 1;
  dropLook();
  act(ACT_TOUR);
}

/** 0 the tour (Back to tour, Space in free flight), 1 free flight. */
export function setMode(mode: number): void {
  if (mode && phase < 3) takeOver();
  if (!mode && phase > 2) startJoin();
}

/** Viewpoint n (CAM-05) into VIEW, from the downtown landmark D, the tallest megatower M and the
 *  plaza nearest D; pushed out of any box. */
function viewpoint(n: number): void {
  const d = (megaCount + plazaCount) * LM_N, dcx = landmarks[d + LM_CX]!, dcz = landmarks[d + LM_CZ]!;
  const dx = landmarks[d + LM_X]!, dz = landmarks[d + LM_Z]!;
  // 1 Sunset Avenue: on the avenue that runs towards the sun beside the downtown cell, at the street.
  let x = Math.round(dcx / 4) * 4 * CELL, y = 2.4, z = (dcz + 1.5) * CELL, yaw = 0, pitch = 0.07;
  if (n == 1) {
    // 2 Downtown Canyon.
    y = 120;
    z += 2 * CELL;
    pitch = 0.02;
  } else if (n == 2) {
    // 3 Rooftop: the tallest roof of the downtown cell that is flat 5 m each way, 3 m back from its
    // edge on the sun's side; or above the avenue at the cell's middle.
    let top = 0;
    y = Math.max(60, landmarks[d + LM_HEIGHT]! + 4);
    z -= CELL;
    yaw = 0.5;
    pitch = -0.14;
    for (let gz = 6; gz < CELL; gz += 6) {
      for (let gx = 6; gx < CELL; gx += 6) {
        const rx = dcx * CELL + gx, rz = dcz * CELL + gz, h = heightAt(rx, rz);
        if (h > top && heightAt(rx - 5, rz) == h && heightAt(rx + 5, rz) == h && heightAt(rx, rz - 5) == h && heightAt(rx, rz + 5) == h) {
          top = h;
          x = rx;
          z = rz;
        }
      }
    }
    if (top) {
      // Walk towards the sun (-z) to the edge of that roof.
      let edge = z;
      while (edge > dcz * CELL && heightAt(x, edge - 1) == top) edge--;
      y = top + 2.4;
      z = Math.min(z, edge + 3);
      yaw = 0.25;
      pitch = -0.1;
    }
  } else if (n == 3) {
    // 4 Panorama.
    y = 900;
    z = dz + 1500;
    pitch = -0.3;
  } else if (n == 4) {
    // 5 Megatower: on the road along the east side of its block, a block and a half back.
    const m = megaCount ? 0 : d;
    x = (landmarks[m + LM_CX]! + 1) * CELL;
    y = Math.max(120, landmarks[m + LM_HEIGHT]! / 2);
    z = landmarks[m + LM_Z]! + 1.5 * CELL;
    yaw = 0.35 * Math.atan2(-tileDelta(landmarks[m + LM_X]! - x), -tileDelta(landmarks[m + LM_Z]! - z));
    pitch = 0.12;
  } else if (n == 5) {
    // 6 Plaza: the one nearest downtown, from above the intersection at its far corner.
    let p = d, nearest = 1e9;
    for (let i = megaCount; i < megaCount + plazaCount; i++) {
      const o = i * LM_N, dist = Math.hypot(tileDelta(landmarks[o + LM_X]! - dx), tileDelta(landmarks[o + LM_Z]! - dz));
      if (dist < nearest) {
        nearest = dist;
        p = o;
      }
    }
    x = (landmarks[p + LM_CX]! + 1) * CELL;
    y = 70;
    z = (landmarks[p + LM_CZ]! + 1) * CELL;
    yaw = Math.atan2(-tileDelta(landmarks[p + LM_X]! - x), -tileDelta(landmarks[p + LM_Z]! - z));
    pitch = -0.5;
  }
  VIEW[0] = x;
  VIEW[1] = y;
  VIEW[2] = z;
  VIEW[3] = yaw;
  VIEW[4] = pitch;
  for (let i = 0; i < 4 && collide(VIEW, 2); i++);
}

/** Glides to viewpoint n (0 to 5) in 1 s (a cut under reduced motion), then free flight. */
export function goView(n: number): void {
  if (FEAT_VIEWS) {
    viewpoint(n);
    FROM.set(OUT);
    easeT = OUT[6] = OUT[7] = OUT[8] = 0;
    if (phase < 3) act(ACT_FREE);
    phase = 4;
    dropLook();
    if (S[S_MOTION]) arrive();
    act(ACT_VIEW + n);
  }
}

/** Lands on the viewpoint and hands over to free flight. */
function arrive(): void {
  OUT.set(VIEW);
  FREE.set(VIEW);
  phase = 3;
}

// ---- per frame -------------------------------------------------------------------------------------

/** The update (index.ts registers it): advances the phase and writes P and S[S_MODE]. `dt` 0 with a
 *  new time is a scrub (the time set by hand): the tour's time is then the engine's. */
export function camStep(dt: number, time: number): void {
  const scrub = !dt && time != lastTime, reduced = S[S_MOTION] ? 1 : 0, fingers = phase < 3 ? 0 : fingerId.length;
  lastTime = time;
  // Reduced motion: the tour's clock at 0.6 and no bank, eased at 2/s.
  rate = ease(rate, reduced ? 0.6 : 1, 2, dt);
  bank = ease(bank, 1 - reduced, 2, dt);
  // What the controls ask for. On the tour a finger looks and zooms; in free flight it flies, and
  // a second one boosts.
  const forward = clamp(held(0) - held(1) + held(2) - held(3) + (fingers ? 1 : 0) + PAD[0]!, -1, 1);
  const right = clamp(held(4) - held(5) + PAD[1]!, -1, 1), up = clamp(held(6) - held(7) + PAD[2]!, -1, 1);
  const turn = clamp(held(8) - held(9) + PAD[3]!, -1, 1), tilt = PAD[4]!;
  // Keys and the gamepad take over at once.
  if (phase < 3 && (forward || right || up || turn || tilt)) takeOver();
  if (scrub && phase && phase < 3) phase = 0;
  if (!phase) {
    tourT = scrub ? time : tourT + dt * rate;
    seeTour(OUT);
  } else if (phase == 4) {
    // With the clock stopped the glide would never end, so it lands at once.
    if ((easeT = dt ? easeT + dt : 1) >= 1) arrive();
    else mix(OUT, FROM, VIEW, smoother(easeT), 6);
  } else {
    // Phases 1 to 3 move only when time moves; the free pose is written out every frame, so the
    // free look below is added to a fresh pose.
    if (dt && phase == 3) {
      FREE[3] = angle(FREE[3]! + lookYawIn + turn * 1.3 * dt);
      FREE[4] = clamp(FREE[4]! + lookPitchIn + tilt * 1.3 * dt, -1.5, 1.5);
      fly(forward, right, up, keys >> 10 || fingers > 1 || PAD[5] ? 1 : 0, dt);
      // Lean a little into a sideways slide.
      FREE[5] = ease(FREE[5]!, -0.07 * bank * clamp((FREE[6]! * Math.cos(FREE[3]!) - FREE[8]! * Math.sin(FREE[3]!)) / 70, -1, 1), 4, dt);
    } else if (dt && phase < 3) {
      // Join and blend: fly to where the new tour starts (boxed in: straight up first, then
      // across at that height), turning towards the tour with a critically damped spring.
      if (phase == 1) {
        joinT += dt;
        towards(viaY ? FREE[0]! : JOIN[0]!, viaY || JOIN[1]!, viaY ? FREE[2]! : JOIN[2]!, dt);
        if (Math.abs(FREE[1]! - viaY) < 6) viaY = 0;
        SEEN.set(JOIN);
      } else {
        tourT += dt * rate;
        seeTour(SEEN);
        towards(JOIN[0]!, JOIN[1]!, JOIN[2]!, dt);
      }
      const w = reduced ? 0.77 : 1.1;
      FREE[3] = angle(FREE[3]! + spring(angle(FREE[3]! - SEEN[3]!), RATE, 2, w, dt));
      FREE[4] = FREE[4]! + spring(FREE[4]! - SEEN[4]!, RATE, 3, w, dt);
      FREE[5] = ease(FREE[5]!, 0, 4, dt);
    }
    OUT.set(FREE);
    if (phase == 1) {
      // Settled: near, slow, facing the tour's way, after 0.8 s; or out of time.
      if (!viaY && Math.hypot(tileDelta(JOIN[0]! - FREE[0]!), JOIN[1]! - FREE[1]!, tileDelta(JOIN[2]! - FREE[2]!)) < 2.5
        && Math.hypot(FREE[6]!, FREE[7]!, FREE[8]!) < 6 && Math.abs(angle(JOIN[3]! - FREE[3]!)) < 0.6 && joinT >= 0.8 || joinT > joinLimit) {
        phase = 2;
        joinT = tourT = 0;
      }
    } else if (phase == 2) {
      // Blend 2.5 s onto the moving tour. Both ends are on one straight road, so the collision does
      // nothing unless the join timed out far away.
      mix(OUT, FREE, SEEN, smoother((joinT += dt) / 2.5), 9);
      collide(OUT, 1.8);
      if (joinT >= 2.5) phase = 0;
    }
  }

  if (phase < 3) {
    // Free look on the tour (CAM-07): a drag turns the view from the tour's, held 5 s after the
    // last drag, then a spring brings it back from rest, the short way round.
    if (lookYawIn || lookPitchIn) {
      lookYaw = angle(lookYaw + lookYawIn);
      lookPitch += lookPitchIn;
      lookIdle = RATE[0] = RATE[1] = 0;
    } else if ((lookIdle += dt) > LOOK_HOLD) {
      lookYaw += spring(lookYaw, RATE, 0, LOOK_OMEGA, dt);
      lookPitch += spring(lookPitch, RATE, 1, LOOK_OMEGA, dt);
    }
    // The sum stays inside free flight's pitch limit, so dragging back answers at once.
    lookPitch = clamp(lookPitch, -1.5 - OUT[4]!, 1.5 - OUT[4]!);
    OUT[3] = OUT[3]! + lookYaw;
    OUT[4] = OUT[4]! + lookPitch;
    // A pinch or the wheel zooms the lens; the zoom stays for the rest of the tour.
    tourFov = clamp(2 * Math.atan(Math.tan(tourFov * DEG / 2) * zoomIn) / DEG, 25, 85);
  }
  lookYawIn = lookPitchIn = 0;
  zoomIn = 1;

  speed = Math.hypot(OUT[6]!, OUT[7]!, OUT[8]!);
  // Speed zoom in free flight (not under reduced motion), and the lens: followed at 14/s on the
  // tour, back to FOV at 3/s off it.
  kick = ease(kick, phase == 3 && !reduced ? 7 * smoothstep(90, 420, speed) : 0, 3, dt);
  const target = phase < 3 ? tourFov : FOV;
  lens = ease(lens, target, phase < 3 ? 14 : 3, dt);
  if (Math.abs(target - lens) < 0.01) lens = target;
  P[P_X] = OUT[0]! - TILE * Math.floor(OUT[0]! / TILE);
  P[P_Y] = OUT[1]!;
  P[P_Z] = OUT[2]! - TILE * Math.floor(OUT[2]! / TILE);
  P[P_YAW] = angle(OUT[3]!);
  P[P_PITCH] = OUT[4]!;
  P[P_ROLL] = OUT[5]!;
  P[P_FOV] = Math.round((lens + kick) * 20) / 20;
  S[S_MODE] = phase > 2 ? 1 : 0;
}

/** Quintic smootherstep of u in [0, 1]. */
function smoother(u: number): number {
  const t = clamp(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

// ---- input (CAM-06, CAM-07) ----------------------------------------------------------------------

/** A key went down (index.ts has already left out Escape, modifiers and focused controls). True if
 *  the camera uses it: held keys, Space, 1 to 6, M H T P R. */
export function keyDown(code: string, repeat: boolean): boolean {
  // KEYS[12 + a] is the action key ACT_MUTE + a.
  // Without FEAT_VIEWS, 1 to 6 are left to the browser, as P and H are without their switches.
  const bit = KEYS.indexOf(code), digit = FEAT_VIEWS && /^(Digit|Numpad)[1-6]$/.test(code);
  if (bit >= 0 && bit < 12) keys |= 1 << bit;
  else if (repeat) return code == 'Space' || digit || bit > 0;
  else if (code == 'Space') setMode(phase < 3 ? 1 : 0);
  else if (digit) goView(+code.slice(-1) - 1);
  else if (bit < 0) return false;
  else act(ACT_MUTE - 12 + bit);
  return true;
}

export function keyUp(code: string): void {
  keys &= ~(1 << KEYS.indexOf(code));
}

/** Forgets everything held: the window lost focus, the page was hidden, or input was turned off. */
export function resetInput(): void {
  keys = mouseDown = tapValid = armed = lookYawIn = lookPitchIn = 0;
  tapId = -1;
  zoomIn = 1;
  fingerId.length = fingerX.length = fingerY.length = 0;
  PAD.fill(0);
}

/** The recogniser for a pointer: the left mouse button (`mouse` 1) or a finger, `id`, at (x, y) in
 *  CSS pixels. `kind` 0 a press and 2 a release or 3 a cancel, at `a` milliseconds; 1 a move, (a, b)
 *  the mouse's movement and `locked` 1 while the page holds pointer lock. Drag right looks right,
 *  drag down looks down (the operator's tuning). True when a release completed a double tap or
 *  double click on the tour, which has handed control over (index.ts then locks a mouse). */
export function pointer(kind: number, id: number, mouse: number, x: number, y: number, a: number, b: number, locked: number): boolean {
  const i = fingerId.indexOf(id), look = phase < 3;
  if (kind == 1) {
    if (id == tapId && Math.hypot(x - tapX, y - tapY) > 12) tapValid = 0;
    if (mouse) {
      // On the tour a drag looks around; in free flight a locked mouse, or one with the button held.
      if (mouseDown || locked && !look) {
        lookYawIn -= a * MOUSE_LOOK;
        lookPitchIn -= b * MOUSE_LOOK;
      }
    } else if (i >= 0) {
      const px = fingerX[i]!, py = fingerY[i]!;
      fingerX[i] = x;
      fingerY[i] = y;
      // The first finger steers; when it lifts the next one steers from where it is. On the tour
      // two fingers pinch instead (the ratio of their distances, not under 8 px).
      if (!i && (!look || fingerId.length < 2)) {
        lookYawIn -= (x - px) * TOUCH_LOOK;
        lookPitchIn -= (y - py) * TOUCH_LOOK;
      } else if (look && i < 2) {
        const ox = fingerX[1 - i]!, oy = fingerY[1 - i]!, before = Math.hypot(px - ox, py - oy), after = Math.hypot(x - ox, y - oy);
        if (before > 8 && after > 8) zoomIn *= before / after;
      }
    }
    return false;
  }
  if (!kind) {
    if (!mouse) {
      if (i >= 0) return false;
      fingerId.push(id);
      fingerX.push(x);
      fingerY.push(y);
      // A second finger makes this a pinch, not a tap.
      if (fingerId.length > 1) return tapValid = 0, false;
    } else mouseDown = 1;
    // A press that may become (half of) a double tap: only on the tour. A second press that
    // starts too late (350 ms), too far (40 px) or with another kind of pointer starts afresh.
    tapId = id;
    tapMouse = mouse;
    tapValid = look ? 1 : 0;
    tapStart = a;
    tapX = x;
    tapY = y;
    if (!look || mouse != lastMouse || a - lastEnd > 350 || Math.hypot(x - lastX, y - lastY) > 40) armed = 0;
    return false;
  }
  if (mouse) mouseDown = 0;
  else {
    if (i < 0) return false;
    fingerId.splice(i, 1);
    fingerX.splice(i, 1);
    fingerY.splice(i, 1);
  }
  if (id != tapId) return false;
  // A tap: at most 300 ms and 12 px, not cancelled, still on the tour.
  const tap = tapValid && kind < 3 && look && a - tapStart <= 300 && Math.hypot(x - tapX, y - tapY) <= 12;
  tapValid = 0;
  tapId = -1;
  if (tap && armed) {
    armed = 0;
    setMode(1);
    return true;
  }
  armed = tap ? 1 : 0;
  lastEnd = a;
  lastMouse = tapMouse;
  lastX = tapX;
  lastY = tapY;
  return false;
}

/** The wheel, in pixels (ctrl: a trackpad pinch). Zooms the lens on the tour, a factor e every 667
 *  px (100 px with ctrl), at most e per event. True if it was used. */
export function wheel(pixels: number, ctrl: boolean): boolean {
  if (phase < 3) zoomIn *= Math.exp(clamp(pixels * (ctrl ? 0.01 : 0.0015), -1, 1));
  return phase < 3;
}

/** A gamepad in the standard mapping: left stick moves, right stick turns at 1.3 rad/s, the
 *  triggers go down and up, A or the right bumper boosts. Dead zone 0.16, rescaled. */
export function pad(lx: number, ly: number, rx: number, ry: number, down: number, up: number, boost: number): void {
  if (FEAT_GAMEPAD) {
    PAD[0] = -dead(ly);
    PAD[1] = dead(lx);
    PAD[2] = up - down;
    PAD[3] = -dead(rx);
    PAD[4] = -dead(ry);
    PAD[5] = boost;
  }
}

function dead(v: number): number {
  return Math.abs(v) > 0.16 ? Math.sign(v) * (Math.abs(v) - 0.16) / 0.84 : 0;
}
