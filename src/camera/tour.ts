// The automatic tour (plans/T12-camera.md M1; the original's src/camera/tour.ts, CAM-01, CAM-02):
// a drone that follows the road grid. Owner: T12.
//
// The route is a ring of straight segments along road centre lines, each flown at a constant speed
// with a linear change of altitude. The camera's position is that route convolved, in time, with a
// triangle kernel of half-width SMOOTH seconds: one operation that rounds every corner, eases every
// change of speed and climb, and gives a path with continuous acceleration.
//
// Why it cannot hit anything: the air above every road is free at every height (architecture.md
// 3.6), and a smoothed corner cuts inside the two centre lines by speed * SMOOTH / 6 at most, so
// the speed through a corner is limited to keep that cut inside both corridors with a margin.
//
// The pose is a pure function of (plan, seed, start, time): segments are generated on demand into
// a fixed buffer, and asking for an earlier time than is kept regenerates from the start. Module
// state, no objects, no allocation after load. Pure: no DOM, no clock (unit tests fly it for hours).
import { CB_HEIGHT, CB_N, CELL, CELLS, LM_CX, LM_CZ, LM_HEIGHT, LM_N, LM_X, LM_Z, TILE } from '../contracts';
import { FEAT_LOOK, FEAT_VIEW5 } from '../features';
import { cells, landmarks, megaCount, plazaCount } from '../plan/index';
import { rnd, rndChance, rndInt, rndRange, rngGet, rngSeed, rngSet } from '../rand';

/** Half-width of the smoothing kernel, seconds. A 90 degree turn takes 2 * SMOOTH. */
const SMOOTH = 2.6;
/** The camera looks at where it will be this many seconds from now. */
const LOOK_AHEAD = 1.4;
/** Half-width of the kernel that fades looks towards landmarks in and out, seconds. */
const LOOK_SMOOTH = 3.5;
/** A corner section lasts this long, seconds. */
const SECTION = SMOOTH * 1.06;
/** Largest change of altitude per metre of leg. */
const SLOPE = 0.26;
/** Segments kept behind and generated ahead of the time asked for, seconds; how far back the
 *  kernels reach (the view taps, then the look kernel). */
const KEEP_BACK = 8;
const KEEP_AHEAD = 7;
const NEED_BACK = 5.1;

// Segment record: start time, duration, start position, velocity, look kind (0 the sun, 1 a point),
// look target x, z, height, look strength (0: no look).
const T0 = 0;
const DUR = 1;
const PX = 2;
const PY = 3;
const PZ = 4;
const VX = 5;
const VY = 6;
const VZ = 7;
const LK = 8;
const LX = 9;
const LZ = 10;
const LH = 11;
const LS = 12;
const STRIDE = 13;
const CAP = 256;

// Scenes.
const CANYON = 0;
const SKIM = 1;
const HIGH = 2;
const MEGA = 3;

/** Speed limits through corners, metres per second: street to street, mixed, avenue to avenue.
 *  The original computes them at load by bisection (cornerLimit, margins 3.5 m on a street and 6 m
 *  on an avenue) and takes 0.97 of them; these are those products rounded down, and
 *  tests/camera/tour.test.ts recomputes them. */
const LIMIT0 = 19.02;
const LIMIT1 = 24.55;
const LIMIT2 = 31.33;

/** Heading h (0 -z, towards the sun; 1 -x; 2 +z; 3 +x) to a direction. Yaw is h * PI / 2. */
export const dirX = (h: number): number => (h - 2) % 2;
export const dirZ = (h: number): number => (h - 1) % 2;
/** Every fourth grid line is an avenue (negative lines too). */
const avenue = (line: number): boolean => !(line & 3);
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** An angle (or the difference of two) into [-PI, PI). */
export const angle = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** A difference of tile coordinates, the short way round. */
export const tileDelta = (d: number): number => d - TILE * Math.round(d / TILE);
const cellDelta = (d: number): number => d - CELLS * Math.round(d / CELLS);

// ---- the result of tourSample ------------------------------------------------------------------
/** A pose: x, y, z (x and z unwrapped, within a few tiles), yaw, pitch, roll, and velocity x, y, z
 *  in metres per second of tour time. The rig keeps its poses in the same layout. */
export const TOUR = new Float64Array(9);

/** DEV counters of the work done (tests/camera reads them): poses, kernel integrals, route lookups. */
export let devPoses = 0;
export let devSmooths = 0;
export let devRaws = 0;

// ---- state -------------------------------------------------------------------------------------
const seg = new Float64Array(CAP * STRIDE);
let count = 0;
let cursor = 0;
let dropped = 0;
/** The tour's own random stream, kept apart from the shared one. */
const stream = new Uint32Array(2);
// Start, kept for rewinds. A heading below 0 is the opening shot.
let startSeed = 0;
let startX = 0;
let startY = 0;
let startZ = 0;
let startH = 0;
// Generator: where the pending leg starts (and when), and the pending leg.
let gx = 0;
let gy = 0;
let gz = 0;
let gt = 0;
let pH = 0;
let pLen = 0;
let pY1 = 0;
let pV = 0;
let pCorner = 0;
let pLook = 0;
let pLookX = 0;
let pLookZ = 0;
let pLookH = 0;
let pLookS = 0;
// The leg after it, filled by decide().
let nTurn = 0;
let nLen = 0;
let nY1 = 0;
let nV = 0;
let nLook = 0;
let nLookX = 0;
let nLookZ = 0;
let nLookH = 0;
let nLookS = 0;
// The programme of scenes.
let scene = 0;
let legsLeft = 0;
let legsMax = 0;
let sceneY = 0;
let megaIndex = 0;
let megaOrbit = 0;
let megaDone = 0;
let orbitLeft = 0;
let orbitTop = 0;
/** Blocks between the megatower and the road the orbit uses: 0 hugs its own block, 1 goes round
 *  the nine. */
let ring = 0;
let targetX = 0;
let targetZ = 0;
let lastMega = -1;
let olderMega = -1;
let nearD = 0;
// Evaluator: the result of raw() and smooth(), and the origin they measure x and z from.
let ox = 0;
let oy = 0;
let oz = 0;
let ovx = 0;
let ovy = 0;
let ovz = 0;
let bx = 0;
let bz = 0;
/** The result of pose(), laid out as TOUR. */
const E = new Float64Array(9);

/** Begins a new tour from road point (x, y, z) heading h (snapped onto the line it runs along), or
 *  with h < 0 from the plan's opening shot. Nothing is generated until the next tourSample. */
export function tourStart(seed: number, x: number, y: number, z: number, h: number): void {
  startSeed = seed;
  startX = x;
  startY = y;
  startZ = z;
  startH = h;
  count = 0;
}

// ---- generator ---------------------------------------------------------------------------------

/** Megatower m: x, z, height, cell x, cell z by field offset. */
const mega = (m: number, f: number): number => landmarks[m * LM_N + f]!;

function rewind(): void {
  rngSeed(startSeed);
  count = cursor = dropped = megaDone = 0;
  lastMega = olderMega = -1;
  let h = startH, x = startX, y = startY, z = startZ;
  const opening = h < 0;
  if (opening) {
    // Two avenue crossings short of downtown, on the avenue that runs past it towards the sun.
    const d = megaCount + plazaCount;
    x = Math.round(mega(d, LM_CX) / 4) * 4 * CELL;
    z = Math.ceil((mega(d, LM_CZ) + 4) / 4) * 4 * CELL;
    y = 150;
    h = 0;
  }
  const even = !(h & 1);
  // Snap onto the line, then find the next intersection ahead.
  gx = even ? Math.round(x / CELL) * CELL : x;
  gz = even ? z : Math.round(z / CELL) * CELL;
  gy = y;
  pH = h;
  const c = even ? gz : gx;
  const toNode = Math.abs((h > 1 ? Math.ceil(c / CELL - 1e-9) : Math.floor(c / CELL + 1e-9)) * CELL - c);
  pCorner = pLookS = 0;
  legsLeft = 2;
  if (opening) {
    scene = CANYON;
    sceneY = 125;
    legsMax = 4;
    pLen = toNode + 8 * CELL;
    pY1 = 115;
    pV = 38;
  } else {
    if (y < 40) {
      scene = SKIM;
      sceneY = clamp(y, 6, 9);
      pV = 32;
    } else if (y < 330) {
      scene = CANYON;
      sceneY = clamp(y, 55, 185);
      pV = avenue(Math.round((even ? gx : gz) / CELL)) ? 36 : 29;
    } else {
      scene = HIGH;
      sceneY = clamp(y, 520, 680);
      pV = 46;
    }
    legsMax = 6;
    pLen = toNode + CELL * rndInt(1, 3);
    pY1 = y + clamp(sceneY - y, -SLOPE * pLen, SLOPE * pLen);
  }
  // A 20 s run-in before time zero along the first leg's own line, so that the kernels have
  // something to average and the smoothed path passes through the start.
  gt = -20;
  push(20 * pV, pV, -20 * pV, (pY1 - gy) / pLen);
}

/** How tall the city is a few blocks ahead of a node: the tour drifts towards towers. */
function interest(ix: number, iz: number, h: number): number {
  let sum = 0;
  for (let k = 0; k < 8; k++) {
    // Cells round the node 3 and 6 cells ahead: k & 3 picks one of the four, k >> 2 the distance.
    const nx = ix + dirX(h) * 3 * (1 + (k >> 2)) - (k & 1), nz = iz + dirZ(h) * 3 * (1 + (k >> 2)) - (k >> 1 & 1);
    sum += cells[((nz + 400) % CELLS * CELLS + (nx + 400) % CELLS) * CB_N + CB_HEIGHT]!;
  }
  return sum / 8;
}

/** Cells from a node to the next avenue crossing along a heading, 1 to 4. */
function toAvenue(ix: number, iz: number, h: number): number {
  const c = (h & 1 ? ix : iz) & 3;
  return h > 1 ? 4 - c : c || 4;
}

function lookAtMega(m: number, strength: number): void {
  nLook = 1;
  nLookX = mega(m, LM_X);
  nLookZ = mega(m, LM_Z);
  nLookH = mega(m, LM_HEIGHT);
  nLookS = strength;
}

/** The megatower nearest a point, or -1; its distance in nearD. */
function nearestMega(x: number, z: number): number {
  let best = -1;
  nearD = 1e9;
  for (let m = 0; m < megaCount; m++) {
    const d = Math.hypot(tileDelta(mega(m, LM_X) - x), tileDelta(mega(m, LM_Z) - z));
    if (d < nearD) {
      nearD = d;
      best = m;
    }
  }
  return best;
}

function pickScene(ix: number, iz: number, h: number, y: number): void {
  const from = megaDone ? MEGA : scene;
  megaDone = 0;
  // A scene does not follow itself; off the top of a tower: cruise for a while, or dive.
  const wCanyon = from == MEGA ? 2.5 : from == CANYON ? 0 : 3.5;
  const wSkim = from == SKIM ? 0 : 3;
  const wHigh = from == MEGA ? 2.5 : from == HIGH ? 0 : 1.5;
  const r = rnd() * (wCanyon + wSkim + wHigh + (from == MEGA || !megaCount ? 0 : 2.5));
  if (r < wCanyon) {
    scene = CANYON;
    sceneY = rndRange(60, 180);
    legsMax = legsLeft = rndInt(3, 5);
  } else if (r < wCanyon + wSkim) {
    scene = SKIM;
    sceneY = rndRange(6, 9);
    legsLeft = rndInt(2, 3);
    legsMax = legsLeft + 6;
  } else if (r < wCanyon + wSkim + wHigh) {
    scene = HIGH;
    sceneY = rndRange(520, 680);
    legsLeft = rndInt(2, 4);
    legsMax = legsLeft + 5;
  } else {
    scene = MEGA;
    megaOrbit = 0;
    sceneY = y > 350 ? y : rndRange(120, 220);
    legsLeft = legsMax = 1;
    // Mostly a wide circle that shows the whole tower; sometimes a tight climb up its face.
    ring = rndChance(0.7) ? 1 : 0;
    // A tower and the corner of its orbit to arrive at: near, ahead, not one of the last two.
    let best = 1e9;
    for (let m = 0; m < megaCount; m++) {
      if ((m == lastMega && megaCount > 1) || (m == olderMega && megaCount > 2)) continue;
      for (let c = 0; c < 4; c++) {
        const tx = mega(m, LM_CX) - ring + (c & 1) * (2 * ring + 1);
        const tz = mega(m, LM_CZ) - ring + (c >> 1) * (2 * ring + 1);
        const dx = cellDelta(tx - ix), dz = cellDelta(tz - iz);
        const ahead = dx * dirX(h) + dz * dirZ(h), across = dx * dirX(h + 1 & 3) + dz * dirZ(h + 1 & 3);
        const d = Math.abs(ahead) + Math.abs(across);
        const cost = d + rnd() * 1.5 + (ahead < 0 ? 8 : ahead ? 0 : 3) + (across ? 2 : 0) + (d < 3 ? 20 : 0);
        if (cost < best) {
          best = cost;
          megaIndex = m;
          targetX = tx;
          targetZ = tz;
        }
      }
    }
  }
}

/** Decides the leg that follows the pending one, into n*. */
function decide(): void {
  const h = pH;
  const ex = gx + dirX(h) * pLen, ez = gz + dirZ(h) * pLen, ey = pY1;
  const ix = Math.round(ex / CELL), iz = Math.round(ez / CELL);
  nLookS = 0;
  if (scene != MEGA && (legsLeft <= 0 || legsMax <= 0)) pickScene(ix, iz, h, ey);
  if (scene == MEGA) {
    decideMega(ix, iz, h, ex, ey, ez);
    return;
  }
  const runAvenue = avenue(h & 1 ? iz : ix);
  const crossAvenue = avenue(h & 1 ? ix : iz);

  // Turn or carry straight on. Low and high runs want an avenue; the canyon wanders.
  const pTurn = scene == CANYON
    ? (crossAvenue ? (runAvenue ? 0.65 : 0.8) : runAvenue ? 0.2 : 0.1)
    : !runAvenue ? (crossAvenue ? 0.85 : 0.04) : crossAvenue ? (scene == SKIM ? 0.3 : 0.45) : 0.03;
  const wStraight = (1 - pTurn) * (30 + interest(ix, iz, h));
  const wLeft = 0.5 * pTurn * (30 + interest(ix, iz, h + 1 & 3));
  const r = rnd() * (wStraight + wLeft + 0.5 * pTurn * (30 + interest(ix, iz, h + 3 & 3)));
  const turn = r < wStraight ? 0 : r < wStraight + wLeft ? 1 : -1;
  const h2 = h + turn + 4 & 3;

  const k = toAvenue(ix, iz, h2);
  const len = CELL * (scene == CANYON
    ? (rndChance(0.7) ? (k > 1 ? k : k + 4) : rndInt(2, 4))
    : (turn ? crossAvenue : runAvenue) ? k + (k < 4 || rndChance(0.5) ? 4 : 0) : k);

  const aim = scene == CANYON ? clamp(sceneY + rndRange(-25, 25), 45, 200) : sceneY;
  const y1 = ey + clamp(aim - ey, -SLOPE * len, SLOPE * len);
  if (scene == CANYON || Math.abs(ey - sceneY) < 25) legsLeft--;
  legsMax--;

  const mid = (ey + y1) / 2;
  nV = scene == CANYON
    ? ((turn ? crossAvenue : runAvenue) ? rndRange(34, 40) : rndRange(27, 31))
    : scene == SKIM && mid < 40 ? rndRange(30, 36) : scene == HIGH && mid > 250 ? rndRange(50, 60) : rndRange(40, 46);

  if (FEAT_LOOK) {
    // Now and then, look at something: the nearest megatower, or from high up the sun.
    const m = nearestMega(ex + dirX(h2) * len * 0.5, ez + dirZ(h2) * len * 0.5);
    if (m >= 0 && nearD < 1100 && rndChance(scene == CANYON ? 0.45 : scene == HIGH ? 0.55 : 0.3)) lookAtMega(m, rndRange(0.45, 0.7));
    else if (mid > 300 && h2 & 1 && rndChance(0.6)) {
      nLook = 0;
      nLookS = 0.6;
    }
  }
  nTurn = turn;
  nLen = len;
  nY1 = y1;
}

/** The megatower scene: fly to a corner of its orbit, then climb round it looking at the tower. */
function decideMega(ix: number, iz: number, h: number, ex: number, ey: number, ez: number): void {
  const m = megaIndex;
  if (!megaOrbit) {
    const dx = cellDelta(targetX - ix), dz = cellDelta(targetZ - iz);
    const ahead = dx * dirX(h) + dz * dirZ(h), side = dx * dirX(h + 1 & 3) + dz * dirZ(h + 1 & 3);
    if (ahead || side) {
      // Straight on while the corner is ahead, then turn towards it.
      const turn = ahead > 0 ? 0 : side ? Math.sign(side) : rndChance(0.5) ? 1 : -1;
      const h2 = h + turn + 4 & 3;
      nTurn = turn;
      nLen = CELL * (ahead > 0 ? ahead : Math.abs(side) || 1);
      nY1 = ey + clamp(sceneY - ey, -SLOPE * nLen, SLOPE * nLen);
      nV = avenue(h2 & 1 ? iz : ix) ? rndRange(36, 42) : rndRange(28, 32);
      const d = Math.hypot(tileDelta(mega(m, LM_X) - ex - dirX(h2) * nLen * 0.5), tileDelta(mega(m, LM_Z) - ez - dirZ(h2) * nLen * 0.5));
      if (FEAT_LOOK && d < 1300) lookAtMega(m, d < 500 ? 0.75 : 0.55);
      return;
    }
    megaOrbit = 1;
    orbitLeft = ring ? rndInt(2, 4) : rndInt(3, 4);
    orbitTop = mega(m, LM_HEIGHT) * rndRange(0.42, 0.58);
    if (ey > orbitTop - 100) orbitTop = Math.min(mega(m, LM_HEIGHT) * 0.85, ey + 120);
  }
  if (orbitLeft <= 0) {
    // Leave along the line it is on, and let the next scene take over.
    const k = toAvenue(ix, iz, h);
    nTurn = 0;
    nLen = (k < 2 ? k + 4 : k) * CELL;
    nY1 = ey + Math.min(30, 0.1 * nLen);
    nV = rndRange(38, 44);
    olderMega = lastMega;
    lastMega = m;
    scene = CANYON;
    megaDone = 1;
    legsLeft = 0;
    return;
  }
  // The two sides of the orbit's square that leave this corner.
  const span = (2 * ring + 1) * CELL;
  const sideX = cellDelta(ix - mega(m, LM_CX) + ring) ? 1 : 3;
  const sideZ = cellDelta(iz - mega(m, LM_CZ) + ring) ? 0 : 2;
  const h2 = h == sideX || h == sideZ ? h : (h + 2 & 3) == sideX ? sideZ : sideX;
  const d = h2 - h + 4 & 3;
  nTurn = d == 3 ? -1 : d;
  const steep = (ring ? 0.3 : 0.45) * span;
  nLen = span;
  nY1 = ey + clamp((orbitTop - ey) / orbitLeft, -steep, steep);
  nV = ring ? rndRange(36, 42) : 32;
  if (FEAT_LOOK) lookAtMega(m, 0.9);
  orbitLeft--;
}

/** Writes one segment of the pending leg: `len` metres at `v` from `at` metres along it. */
function push(len: number, v: number, at: number, slope: number): void {
  const o = count++ * STRIDE;
  seg[o + T0] = gt;
  seg[o + DUR] = len / v;
  seg[o + PX] = gx + dirX(pH) * at;
  seg[o + PY] = gy + slope * at;
  seg[o + PZ] = gz + dirZ(pH) * at;
  seg[o + VX] = dirX(pH) * v;
  seg[o + VY] = slope * v;
  seg[o + VZ] = dirZ(pH) * v;
  seg[o + LK] = pLook;
  seg[o + LX] = pLookX;
  seg[o + LZ] = pLookZ;
  seg[o + LH] = pLookH;
  seg[o + LS] = pLookS;
  gt += len / v;
}

/** Decides the next leg, writes the pending one as one to three segments, makes the next pending. */
function step(): void {
  decide();
  const h = pH;
  let corner = 0;
  if (nTurn) {
    const ix = Math.round((gx + dirX(h) * pLen) / CELL), iz = Math.round((gz + dirZ(h) * pLen) / CELL);
    const kinds = (avenue(ix) ? 1 : 0) + (avenue(iz) ? 1 : 0);
    corner = Math.min(kinds > 1 ? LIMIT2 : kinds ? LIMIT1 : LIMIT0, 0.5 * (pV + nV));
  }
  const len = pLen;
  const slope = (pY1 - gy) / len;
  const a = pCorner * SECTION, b = corner * SECTION;
  if (a + b > len - 12) {
    // Too short for two corner sections and a cruise: one speed that keeps both corners' limits
    // (the original split a leg with room for both sections but not for 12 m of cruise in two).
    push(len, Math.min(len / (2 * SECTION), pCorner || 1e9, corner || 1e9), 0, slope);
  } else {
    if (a) push(a, pCorner, 0, slope);
    push(len - a - b, pV, a, slope);
    if (b) push(b, corner, len - b, slope);
  }
  gx += dirX(h) * len;
  gz += dirZ(h) * len;
  gy = pY1;
  pH = h + nTurn + 4 & 3;
  pLen = nLen;
  pY1 = nY1;
  pV = nV;
  pCorner = corner;
  pLook = nLook;
  pLookX = nLookX;
  pLookZ = nLookZ;
  pLookH = nLookH;
  pLookS = nLookS;
  // Keep stored coordinates small: move everything by whole tiles, which changes no difference.
  if (Math.abs(gx) > 2 * TILE) gx -= rebase(PX, gx);
  if (Math.abs(gz) > 2 * TILE) gz -= rebase(PZ, gz);
}

function rebase(field: number, v: number): number {
  const shift = Math.round(v / TILE) * TILE;
  for (let i = 0; i < count; i++) seg[i * STRIDE + field] = seg[i * STRIDE + field]! - shift;
  return shift;
}

/** Makes sure segments cover the kernels' reach around time t. */
function ensure(t: number): void {
  rngSet(stream);
  if (!count || dropped && t - NEED_BACK < seg[T0]!) rewind();
  while (gt < t + KEEP_AHEAD) {
    if (count > CAP - 4) {
      let k = 0;
      while (k < count - 1 && seg[k * STRIDE + T0]! + seg[k * STRIDE + DUR]! < t - KEEP_BACK) k++;
      if (!k) break;
      seg.copyWithin(0, k * STRIDE, count * STRIDE);
      count -= k;
      cursor = Math.max(0, cursor - k);
      dropped = 1;
    }
    step();
  }
  rngGet(stream);
}

// ---- evaluator ---------------------------------------------------------------------------------

function find(t: number): number {
  let i = Math.min(cursor, count - 1);
  while (i > 0 && seg[i * STRIDE + T0]! > t) i--;
  while (i < count - 1 && seg[i * STRIDE + T0]! + seg[i * STRIDE + DUR]! <= t) i++;
  return cursor = i;
}

/** The unsmoothed route at time t into ox, oy, oz; x and z relative to the origin (bx, bz). */
function raw(t: number): void {
  if (DEV) devRaws++;
  const o = find(t) * STRIDE, u = t - seg[o + T0]!;
  ox = seg[o + PX]! - bx + seg[o + VX]! * u;
  oy = seg[o + PY]! + seg[o + VY]! * u;
  oz = seg[o + PZ]! - bz + seg[o + VZ]! * u;
}

/** The smoothed position and velocity at time t into o*, ov*: the route convolved with a triangle
 *  kernel. Each piece of the integrand is a quadratic, so Simpson's rule is exact. */
function smooth(t: number): void {
  if (DEV) devSmooths++;
  const end = t + SMOOTH;
  let a = t - SMOOTH, i = find(a);
  ox = oy = oz = ovx = ovy = ovz = 0;
  while (a < end) {
    const o = i * STRIDE, t0 = seg[o + T0]!;
    const segEnd = i < count - 1 ? t0 + seg[o + DUR]! : 1e9;
    let b = Math.min(end, segEnd);
    if (a < t && b > t) b = t;
    const ka = (1 - Math.abs(a - t) / SMOOTH) / SMOOTH, kb = (1 - Math.abs(b - t) / SMOOTH) / SMOOTH;
    const km = (ka + kb) / 2, ua = a - t0, ub = b - t0, um = (ua + ub) / 2, f = (b - a) / 6, w = (b - a) * km;
    const sx = seg[o + VX]!, sy = seg[o + VY]!, sz = seg[o + VZ]!;
    const px = seg[o + PX]! - bx, py = seg[o + PY]!, pz = seg[o + PZ]! - bz;
    ox += f * (ka * (px + sx * ua) + 4 * km * (px + sx * um) + kb * (px + sx * ub));
    oy += f * (ka * (py + sy * ua) + 4 * km * (py + sy * um) + kb * (py + sy * ub));
    oz += f * (ka * (pz + sz * ua) + 4 * km * (pz + sz * um) + kb * (pz + sz * ub));
    ovx += w * sx;
    ovy += w * sy;
    ovz += w * sz;
    a = b;
    if (a >= segEnd) i++;
  }
}

/** Acceleration to the left of travel at time t: the second difference of the route. */
function leftAccel(t: number, rightX: number, rightZ: number): number {
  raw(t - SMOOTH);
  let ax = ox, az = oz;
  raw(t);
  ax -= 2 * ox;
  az -= 2 * oz;
  raw(t + SMOOTH);
  return -((ax + ox) * rightX + (az + oz) * rightZ) / (SMOOTH * SMOOTH);
}

/** The pose before the view is averaged, into e*. */
function pose(t: number): void {
  if (DEV) devPoses++;
  const o0 = find(t) * STRIDE;
  bx = seg[o0 + PX]!;
  bz = seg[o0 + PZ]!;
  smooth(t + LOOK_AHEAD);
  const ax = ox, ay = oy, az = oz;
  smooth(t);
  const x = ox, y = oy, z = oz, vx = ovx, vz = ovz;
  E[7] = ovy;
  const cx = ax - x, cz = az - z;
  const yawPath = Math.atan2(-cx, -cz);
  // Look down a little when high, up a little at street level.
  const pitchBase = 0.55 * Math.atan2(ay - y, Math.hypot(cx, cz)) - 0.17 * smoothstep(150, 600, y) + 0.05 * (1 - smoothstep(6, 50, y));

  // Bank with the turn, averaged over the look-ahead so it starts and ends with the yaw.
  const speed = Math.hypot(vx, vz) || 1;
  const rx = -vz / speed, rz = vx / speed;
  E[5] = 0.24 * Math.tanh((leftAccel(t, rx, rz) + 2 * leftAccel(t + LOOK_AHEAD / 2, rx, rz) + leftAccel(t + LOOK_AHEAD, rx, rz)) / 44);

  // Looks: each segment's share of a wide kernel pulls the view towards that segment's target.
  let yawOff = 0, pitchOff = 0;
  if (FEAT_LOOK) {
    const end = t + LOOK_SMOOTH;
    let a = t - LOOK_SMOOTH, i = find(a);
    while (a < end) {
      const o = i * STRIDE;
      const segEnd = i < count - 1 ? seg[o + T0]! + seg[o + DUR]! : 1e9;
      let b = Math.min(end, segEnd);
      if (a < t && b > t) b = t;
      if (seg[o + LS]) {
        const share = (b - a) * (2 - (Math.abs(a - t) + Math.abs(b - t)) / LOOK_SMOOTH) / (2 * LOOK_SMOOTH) * seg[o + LS]!;
        let yawTo = 0, pitchTo = 0.05;
        if (seg[o + LK]) {
          // A tower: aim at 85% of its height.
          const dx = tileDelta(seg[o + LX]! - bx - x), dz = tileDelta(seg[o + LZ]! - bz - z), dist = Math.hypot(dx, dz);
          yawTo = Math.atan2(-dx, -dz);
          pitchTo = Math.atan2(clamp(0.35 * (0.85 * seg[o + LH]! - y), -0.3 * dist, 0.42 * dist), Math.max(dist, 1));
        }
        const delta = angle(yawTo - yawPath), k = share * (1 - smoothstep(0.9, Math.PI, Math.abs(delta)));
        yawOff += k * delta;
        pitchOff += k * (pitchTo - pitchBase);
      }
      a = b;
      if (a >= segEnd) i++;
    }
  }
  E[0] = bx + x;
  E[1] = y;
  E[2] = bz + z;
  E[3] = yawPath + yawOff;
  E[4] = clamp(pitchBase + pitchOff, -1.2, 1.2);
  E[6] = vx;
  E[8] = vz;
}

/** The tour pose at time t (seconds since this tour began, t >= 0) into TOUR. The view (yaw,
 *  pitch, roll) is averaged over five poses 0.75 s apart, weights 1 2 3 2 1 (three poses 1.2 s
 *  apart, weights 1 2 1, without FEAT_VIEW5); position and velocity are not. */
export function tourSample(t: number): void {
  ensure(t);
  pose(t);
  TOUR.set(E);
  const yaw = E[3]!, n = FEAT_VIEW5 ? 2 : 1;
  let dYaw = 0, pitch = E[4]! / (FEAT_VIEW5 ? 3 : 2), roll = E[5]! / (FEAT_VIEW5 ? 3 : 2);
  for (let k = -n; k <= n; k++) {
    if (!k) continue;
    pose(t + k * (FEAT_VIEW5 ? 0.75 : 1.2));
    const w = FEAT_VIEW5 ? (3 - Math.abs(k)) / 9 : 0.25;
    dYaw += w * angle(E[3]! - yaw);
    pitch += w * E[4]!;
    roll += w * E[5]!;
  }
  TOUR[3] = angle(yaw + dYaw);
  TOUR[4] = pitch;
  TOUR[5] = roll;
}
