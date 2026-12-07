// Air traffic, the pure part (plans/T08-air-traffic.md): which craft fly in which sky lane, the six
// hero ships' routes, the hull meshes, and the records the shaders read. The original's
// src/layers/airtraffic/pack.ts and shapes.ts at 9e8f90c, in the flat style. No GL, no DOM.
//
// Craft set records (4 texels = 16 floats each), one texture:
//   0 .. 159        sky lanes, plan order: fixed, y, axis, dir | laps, lane phase, n, first craft record
//   160 .. 255      hull corners of the three craft shapes, 4 per record: x, y, z, part (CORNERS)
//   256 ..          craft, grouped by lane: the original's 16 floats (fixed + side, y + lift, axis,
//                   dir | laps, phase, weave amp, weave cycles | bob amp, bob cycles, trail, scale |
//                   seed, shape, engine colour, accent colour)
// Hero set records (4 texels each):
//   0 .. 5          ships: fixed, y, axis, dir | laps, phase, seed, type | bob amp, bob cycles
//   6 ..            hero hull corners, 4 per record (HERO_CORNERS), then hero lights, 2 per record:
//                   x, y, z, size | colour, mode, phase, 0
import { CB_HEIGHT, CB_N, CELL, CELL_HEIGHT_UNIT, CELLS, LA_AXIS, LA_DIR, LA_FIXED, LA_KIND, LA_N, LA_SLOT, LA_Y, LK_SKY, LM_KIND, LM_N, LM_X, LM_Z, LMK_DOWNTOWN, LMK_MEGA, LOOP, TILE } from '../contracts';
import { hashUnit } from '../rand';
import { cells, laneCount, landmarkCount, landmarks, lanes } from '../plan/index';

/** Sky lanes, and the first record of each part of the craft set. */
export const SKY_LANES = 160;
export const CORNER_REC = 160;
export const CRAFT_REC = 282;
/** Hull corners per craft shape (car, hauler, drone) and where each starts; a test holds them to
 *  the builder. air.glsl has the same numbers. */
export const SHAPE_CORNERS = 162;

/** The craft set's records for a density (the tier's), and the number of craft in them. */
export let craftRecs = new Float32Array(0);
export let craftCount = 0;
/** The hero set's records, and how many heroes there are (6). */
export let heroRecs = new Float32Array(0);
export const HEROES = 6;
/** Per hero type: whole laps per loop, bob amplitude, bob cycles, half-length (pack.ts HERO_LIMITS). */
export const HERO_LAPS = [6, 4, 10];
export const HERO_BOB = [1.5, 3, 0.8];
export const HERO_BOBC = [128, 96, 256];
export const HERO_HALF = [102, 94, 32];
/** Records of the hero set before the corners, and the corners' first record. */
export const HERO_CORNER_REC = 6;

let out: number[] = [];

// ---- the hull builder (shapes.ts): closed rings at increasing z joined and capped ----------------
// A ring is a flat list x0, y0, x1, y1, ... counter-clockwise seen from +z. Local frame: x right,
// y up, z back (the nose is at -z). Each triangle is written as three corners x, y, z, part.

function tri(p: number[], a: number, b: number, c: number, part: number): void {
  const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!;
  const vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (nx * nx + ny * ny + nz * nz < 1e-12) return;
  for (const i of [a, b, c]) out.push(p[i]!, p[i + 1]!, p[i + 2]!, part);
}

/** sections: z, ring, z, ring, ... Caps: bit 1 the first ring, bit 2 the last. */
function loft(part: number, sections: (number | number[])[], caps = 3): void {
  const p: number[] = [];
  const n = (sections[1] as number[]).length / 2;
  for (let s = 0; s < sections.length; s += 2) {
    const ring = sections[s + 1] as number[];
    for (let j = 0; j < n; j++) p.push(ring[2 * j]!, ring[2 * j + 1]!, sections[s] as number);
  }
  const rings = sections.length / 2;
  for (let s = 0; s + 1 < rings; s++) {
    for (let j = 0; j < n; j++) {
      const a0 = (s * n + j) * 3, b0 = (s * n + (j + 1) % n) * 3;
      tri(p, a0, b0, a0 + n * 3, part);
      tri(p, b0, b0 + n * 3, a0 + n * 3, part);
    }
  }
  const last = (rings - 1) * n * 3;
  for (let j = 1; j + 1 < n; j++) {
    if (caps & 1) tri(p, 0, (j + 1) * 3, j * 3, part);
    if (caps & 2) tri(p, last, last + j * 3, last + (j + 1) * 3, part);
  }
}

/** The same loft and its mirror image in x (reversed, so it stays counter-clockwise). */
function loftPair(part: number, sections: (number | number[])[]): void {
  loft(part, sections);
  loft(part, sections.map((v) => typeof v == 'number' ? v : v.map((c, i) => i & 1 ? v[v.length - i]! : -v[v.length - 2 - i]!)));
}

function hex(hw: number, yb: number, ym: number, yt: number, kb = 0.6, kt = 0.55): number[] {
  return [hw * kb, yb, hw, ym, hw * kt, yt, -hw * kt, yt, -hw, ym, -hw * kb, yb];
}
function rect(x0: number, x1: number, y0: number, y1: number): number[] {
  return [x1, y0, x1, y1, x0, y1, x0, y0];
}
function trap(w0: number, w1: number, y0: number, y1: number): number[] {
  return [w0, y0, w1, y1, -w1, y1, -w0, y0];
}
function diamond(cx: number, w: number, h: number): number[] {
  return [cx + w, 0, cx, h, cx - w, 0, cx, -h];
}
function dot(x: number, y: number, n: number): number[] {
  const r: number[] = [];
  for (let i = 0; i < n; i++) r.push(x, y);
  return r;
}
function box(part: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
  loft(part, [z0, rect(x0, x1, y0, y1), z1, rect(x0, x1, y0, y1)]);
}
/** Pads the corners written since `from` to `count` with copies of the last corner (degenerate). */
function pad(from: number, count: number): void {
  while (out.length < from + count * 4) out.push(...out.slice(-4));
}

// Part ids: 0 body, 1 glass, 2 engine, 3 cargo, 4 fin, 5 light bar, 6 lamp.

/** The three craft hulls: car (44 triangles), hauler (54), drone (30), each padded to 162 corners. */
function craftHulls(): number[] {
  out = [];
  loft(0, [-4, hex(0.55, -0.16, -0.16, -0.16), 1.2, hex(1.7, -0.52, -0.06, 0.42), 3.3, hex(1.5, -0.36, 0, 0.34)]);
  loft(1, [-1.9, trap(0.5, 0.5, 0.05, 0.05), 1.1, trap(0.9, 0.6, 0.36, 0.92)]);
  loftPair(4, [1.5, dot(1.22, 0.36, 3), 3.6, [1.08, 0.3, 1.36, 0.3, 1.3, 1.26]]);
  pad(0, SHAPE_CORNERS);
  loft(0, [-9, trap(1.5, 1.25, -1.35, 0.1), -6.6, trap(2.05, 1.9, -1.65, 1.55), -4.7, trap(2.05, 1.9, -1.65, 1.55)], 1);
  box(3, -2.35, 2.35, -1.75, 2.15, -4.7, 8.4);
  loftPair(2, [5, rect(2.35, 3.55, -0.75, 0.75), 9.2, rect(2.35, 3.55, -0.75, 0.75)]);
  pad(SHAPE_CORNERS * 4, SHAPE_CORNERS);
  loft(0, [-1.6, dot(0, -0.05, 4), -0.35, diamond(0, 0.62, 0.42), 0.95, diamond(0, 0.4, 0.3)]);
  loftPair(2, [-0.75, dot(1.1, 0, 4), 0.05, diamond(1.1, 0.6, 0.16), 0.85, dot(1.1, 0, 4)]);
  // Two more, so the corners fill whole records (488 corners, 122 records).
  pad(SHAPE_CORNERS * 8, SHAPE_CORNERS + 2);
  return out;
}

/** Corners per hero type (freighter, airship, patrol), each padded to 996 (the airship's). */
export const HERO_CORNERS = 996;

function ellipse(r: number): number[] {
  const v: number[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i + 0.5) / 14 * Math.PI * 2 - Math.PI / 2;
    v.push(Math.cos(a) * r, Math.sin(a) * r * 0.9);
  }
  return v;
}

/** The three hero hulls (shapes.ts freighter, airship, patrol). */
function heroHulls(): number[] {
  out = [];
  // Freighter: hull, six container stacks, superstructure and bridge, mast, keel fin, nacelles.
  loft(0, [-98, hex(3, -5, -2, 1.5, 0.6, 0.9), -72, hex(17, -13, -3, 5, 0.6, 0.9), 62, hex(20, -14, -3, 5, 0.6, 0.9), 96, hex(15, -9, -2, 5, 0.6, 0.9)]);
  for (let i = 0; i < 6; i++) box(3, -15, 15, 5, [15, 19.5, 13, 19.5, 16, 12][i]!, -64 + i * 17.5, -48 + i * 17.5);
  box(1, -13, 13, 5, 22, 46, 72);
  box(1, -17, 17, 22, 27.5, 47, 60);
  box(4, -0.8, 0.8, 22, 41, 62, 64);
  box(4, -1.5, 1.5, -16, -13, -40, 50);
  loftPair(2, [56, rect(19, 27, -9, -1), 102, rect(19, 27, -9, -1)]);
  pad(0, HERO_CORNERS);
  // Airship: a 14-sided envelope through nine stations, gondola, four fins, engine pods.
  const st = [-92, 1.5, -84, 10, -66, 18.5, -38, 24.5, 0, 26, 36, 24, 62, 18, 80, 10.5, 92, 3];
  loft(0, st.map((v, i) => i & 1 ? ellipse(v) : v));
  box(1, -5, 5, -31, -22.5, -28, 14);
  loft(4, [56, rect(-0.7, 0.7, 15, 17), 90, rect(-0.7, 0.7, 3, 40)]);
  loft(4, [56, rect(-0.7, 0.7, -17, -15), 90, rect(-0.7, 0.7, -30, -3)]);
  loftPair(4, [56, rect(17, 19, -0.7, 0.7), 90, rect(3.5, 40, -0.7, 0.7)]);
  loftPair(2, [10, rect(25, 31.5, -12, -6), 26, rect(25, 31.5, -12, -6)]);
  pad(HERO_CORNERS * 4, HERO_CORNERS);
  // Patrol craft: hull, canopy, swept wings, twin fins, light bar, search lamp, engines.
  loft(0, [-31, hex(1.2, -0.9, -0.2, 0.5), -13, hex(5.5, -2.4, -0.3, 2), 12, hex(7.5, -2.8, 0, 2.8), 29, hex(6, -2, 0, 2.2)]);
  loft(1, [-23, trap(1.8, 1.4, 0.9, 1.3), -14, trap(3, 2.2, 1.6, 3.6), -4, trap(2.6, 1.8, 2, 3.4)]);
  loftPair(4, [-6, rect(5.3, 5.9, -0.5, 0.1), 18, rect(6.5, 12.5, -0.5, 0.1), 27, rect(6, 11.5, -0.4, 0)]);
  loftPair(4, [14, rect(4.6, 5.2, 2.4, 2.9), 28, rect(4.6, 5.2, 2, 8)]);
  box(5, -4.2, 4.2, 2.3, 3.5, 0, 2.4);
  box(6, -1.3, 1.3, -4.2, -2.5, -9, -6);
  loftPair(2, [26, rect(2, 5, -1.4, 1.4), 31.5, rect(2, 5, -1.4, 1.4)]);
  pad(HERO_CORNERS * 8, HERO_CORNERS);
  return out;
}

// ---- hero lights (shapes.ts heroLights) ---------------------------------------------------------
// Modes: 0 steady, 1 strobe, 2 pulse, 3 police A, 4 police B, 5 engine, 6 search lamp, 7 head,
// 10 cone, 11 pool, 12 plume. Colour: palette index; a fraction blends two neighbours.
/** Lights per hero type, and the most of any type (the light draw's quads per ship). */
export const HERO_LIGHTS = 40;

function light(x: number, y: number, z: number, size: number, color: number, mode: number, phase = 0): void {
  out.push(x, y, z, size, color, mode, phase, 0);
}

function heroLights(): number[] {
  out = [];
  for (let i = 0; i < 10; i++) {
    const z = -84 + i * 18.5;
    const hw = z < -72 ? 3 + (z + 98) / 26 * 14 : 17 + (z + 72) / 134 * 3;
    light(-(hw + 0.8), -3, z, 3.2, 4, 0);
    light(hw + 0.8, -3, z, 3.2, 4, 0);
  }
  for (let i = 0; i < 8; i++) light(0, -17.2, -38 + i * 12.4, 3.6, 1, 2, i / 8);
  light(-21.5, -3, -10, 5, 6, 0);
  light(21.5, -3, -10, 5, 5, 0);
  light(0, 2.5, -99.5, 7, 7, 1);
  light(0, 42, 63, 6, 6, 2, 0.3);
  light(0, 7, 97.5, 6, 7, 1, 0.5);
  light(-17.8, 25, 46.5, 4, 7, 0);
  light(17.8, 25, 46.5, 4, 7, 0);
  light(-23, -5, 103.5, 19, 3, 5);
  light(23, -5, 103.5, 19, 3, 5);
  light(-23, -5, 102.5, 90, 3, 12);
  light(23, -5, 102.5, 90, 3, 12);
  while (out.length < HERO_LIGHTS * 8) out.push(0);
  light(0, 0, -94, 6, 7, 1, 0.2);
  light(0, 0.5, 93.5, 6, 6, 2);
  light(0, 41.5, 90, 5, 6, 2, 0.5);
  light(0, -31.5, 90, 5, 6, 2, 0.5);
  light(-41.5, 0, 90, 5, 7, 1, 0.35);
  light(41.5, 0, 90, 5, 7, 1, 0.85);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    light(Math.sin(a) * 12.5, -23.6, -7 + Math.cos(a) * 40, 3.4, 0, 2, i / 12);
  }
  light(0, -32.2, -7, 7, 4, 0);
  light(-28.2, -9, 27, 9, 2, 5);
  light(28.2, -9, 27, 9, 2, 5);
  light(-28.2, -9, 26.5, 40, 2, 12);
  light(28.2, -9, 26.5, 40, 2, 12);
  while (out.length < HERO_LIGHTS * 16) out.push(0);
  light(-3.3, 3.9, 1.2, 5, 6, 3);
  light(-1.3, 3.9, 1.2, 5, 6, 3);
  light(1.3, 3.9, 1.2, 5, 1.62, 4);
  light(3.3, 3.9, 1.2, 5, 1.62, 4);
  light(-1, -0.3, -31.4, 3, 7, 7);
  light(1, -0.3, -31.4, 3, 7, 7);
  light(-12.9, -0.2, 21, 2.6, 6, 0);
  light(12.9, -0.2, 21, 2.6, 5, 0);
  light(-3.5, 0, 32, 7, 1, 5);
  light(3.5, 0, 32, 7, 1, 5);
  light(0, -3.1, 10, 3, 7, 1, 0.6);
  light(0, -4.4, -7.5, 8, 7, 6);
  light(0, -4.4, -7.5, 1, 7, 10);
  light(0, -4.4, -7.5, 1, 7, 11);
  while (out.length < HERO_LIGHTS * 24) out.push(0);
  return out;
}

// ---- craft (pack.ts packCraft) --------------------------------------------------------------------
const LAP = TILE / LOOP;

/** Whole laps per loop of a lane: 25 to 70 m/s, higher lanes faster. */
export function lapsForLane(slot: number, h: number): number {
  return Math.min(Math.floor(70 / LAP), Math.max(Math.ceil(25 / LAP), Math.round((27 + 13 * slot + 5 * h) / LAP)));
}

/** Craft in a lane at a density: spacing about 86 m low down to 158 m high up. */
export function craftInLane(slot: number, h: number, density: number): number {
  return Math.max(3, Math.round(TILE / (86 + 14 * slot + 30 * h) * density));
}

/** Fills craftRecs for a density with the layer's seed. Read the plan's lanes after boot(). */
export function packCraft(density: number, seed: number): void {
  const rows: number[] = [];
  const craft: number[] = [];
  let li = 0;
  for (let l = 0; l < laneCount; l++) {
    const o = l * LA_N;
    if (lanes[o + LA_KIND] != LK_SKY) continue;
    const slot = lanes[o + LA_SLOT]!;
    const laps = lapsForLane(slot, hashUnit(seed, li, 1));
    const n = craftInLane(slot, hashUnit(seed, li, 2), density);
    const lanePhase = hashUnit(seed, li, 3);
    rows.push(lanes[o + LA_FIXED]!, lanes[o + LA_Y]!, lanes[o + LA_AXIS]!, lanes[o + LA_DIR]!, laps, lanePhase, n, CRAFT_REC + craft.length / 16, 0, 0, 0, 0, 0, 0, 0, 0);
    for (let i = 0; i < n; i++) {
      const h = (k: number): number => hashUnit(seed, li, i, k);
      const pick = h(1);
      const haulers = 0.2 - 0.04 * slot;
      const shape = pick < haulers ? 1 : pick < haulers + 0.2 ? 2 : 0;
      // Shape limits: scale range, sideways and vertical room (pack.ts SHAPE_LIMITS).
      const minScale = shape == 2 ? 0.8 : 0.9;
      const scale = minScale + ((shape == 0 ? 1.15 : shape == 1 ? 1.1 : 1.2) - minScale) * h(2);
      const lateral = shape == 1 ? 4.5 : 6;
      const vertical = shape == 1 ? 5 : 6.5;
      const weaveAmp = lateral * (0.25 + 0.3 * h(3));
      const side = (lateral - weaveAmp) * (2 * h(4) - 1) * 0.95;
      const bobAmp = shape == 1 ? 0.4 + 0.5 * h(5) : 0.6 + 1.1 * h(5);
      const lift = (vertical - bobAmp) * (2 * h(6) - 1) * 0.95;
      const phase = (lanePhase + (i + 0.5 + 0.3 * (2 * h(7) - 1)) / n) % 1;
      const weaveCycles = Math.round(LOOP / (9 + 7 * h(8)));
      const bobCycles = Math.round(LOOP / (5 + 4 * h(9)));
      const trail = Math.min(120, Math.max(30, laps * LAP * (1.0 + 0.9 * h(10)) * (shape == 2 ? 0.7 : 1)));
      // Engine colour: 68% the level's (orange, magenta, cyan, violet upwards), else any of six neons.
      const engine = h(11) < 0.68 ? (slot + 3) % 4 : Math.floor(h(12) * 6);
      const accent = '01245710'.charCodeAt(Math.floor(h(13) * 8)) - 48;
      craft.push(
        lanes[o + LA_FIXED]! + side, lanes[o + LA_Y]! + lift, lanes[o + LA_AXIS]!, lanes[o + LA_DIR]!,
        laps, phase, weaveAmp, weaveCycles, bobAmp, bobCycles, trail, scale,
        Math.floor(h(14) * 4096) / 4096, shape, engine, accent,
      );
    }
    li++;
  }
  craftCount = craft.length / 16;
  craftRecs = new Float32Array([...rows, ...craftHulls(), ...craft]);
}

/** kSpan's result: the slots [KS[0], KS[1]] of lane l that can hold a craft whose along offset from
 *  the camera lies in [a, b]. Slot k is the craft (floor(fract(camAlong / TILE - u) n) + k) mod n,
 *  u the lane's moving phase, which sits within 0.8 spacing of k spacing (half a slot from the
 *  floor, 0.3 of phase jitter), so the CPU needs no loop phase. */
export const KS = new Float64Array(2);
export function kSpan(l: number, a: number, b: number): void {
  const n = craftRecs[l * 16 + 6]!;
  KS[0] = Math.ceil(a * n / TILE - 0.8);
  KS[1] = Math.floor(b * n / TILE + 0.8);
}

// ---- hero ships (pack.ts planHeroes) ------------------------------------------------------------

function cellHeight(cx: number, cz: number): number {
  return cells[((cz + CELLS) % CELLS * CELLS + (cx + CELLS) % CELLS) * CB_N + CB_HEIGHT]! * CELL_HEIGHT_UNIT;
}

/** Fills heroRecs: the original's routes for the same seed, then the hull corners and lights. */
export function packHeroes(seed: number): void {
  // Every avenue line of both axes: [axis, line, tallest roof beside it, sum of those heights].
  const lines: number[][] = [];
  for (let axis = 0; axis < 2; axis++) {
    for (let line = 0; line < CELLS; line += 4) {
      let tallest = 0, score = 0;
      for (let i = 0; i < CELLS; i++) {
        const m = Math.max(axis ? cellHeight(line - 1, i) : cellHeight(i, line - 1), axis ? cellHeight(line, i) : cellHeight(i, line));
        tallest = Math.max(tallest, m);
        score += m;
      }
      lines.push([axis, line, tallest, score]);
    }
  }
  const rows: number[] = [];
  const push = (type: number, info: number[], y: number, dir: number, k: number): void => {
    rows.push(info[1]! * CELL, y, info[0]!, dir, HERO_LAPS[type]!, hashUnit(seed, 78, k), Math.floor(hashUnit(seed, 77, k) * 4096) / 4096, type,
      HERO_BOB[type]!, HERO_BOBC[type]!, 0, 0, 0, 0, 0, 0);
  };
  // Wide ships: the axis whose four best lines carry more city, lines beside a tall megatower last.
  const high = (l: number[]): number => l[2]! > 560 ? 1 : 0;
  const ranked = (axis: number): number[][] => lines.filter((l) => l[0] == axis).sort((a, b) => high(a) - high(b) || b[3]! - a[3]! || a[1]! - b[1]!);
  const value = (list: number[][]): number => list.slice(0, 4).reduce((s, l) => s + (high(l) ? -1e6 : l[3]!), 0);
  const rx = ranked(0), rz = ranked(1);
  const wide = value(rz) >= value(rx) ? rz : rx;
  for (let k = 0; k < 4; k++) {
    const type = k & 1;
    const info = wide[k]!;
    // Underside 28 m over the tallest roof beside the avenue and over every sky lane (410 + 22).
    push(type, info, Math.ceil(Math.max(432, info[2]! + 28) + (type ? 32 : 16) + HERO_BOB[type]!), k & 1 ? -1 : 1, k);
  }
  // Patrol craft in the canyon: one past the downtown landmark, one past the tallest megatower.
  let down = -1, mega = -1;
  for (let i = landmarkCount - 1; i >= 0; i--) {
    const kind = landmarks[i * LM_N + LM_KIND];
    if (kind == LMK_DOWNTOWN) down = i;
    if (kind == LMK_MEGA) mega = i;
  }
  const wideAxis = wide[0]![0]!;
  const nearest = (axis: number, coord: number): number[] => {
    let best = lines[0]!, bestD = Infinity;
    for (const l of lines) {
      const d = Math.abs((l[1]! * CELL - coord) - TILE * Math.round((l[1]! * CELL - coord) / TILE));
      if (l[0] == axis && d < bestD) bestD = d, best = l;
    }
    return best;
  };
  const coordOn = (i: number, axis: number): number => i < 0 ? TILE / 2 : landmarks[i * LM_N + (axis ? LM_X : LM_Z)]!;
  push(2, nearest(1 - wideAxis, coordOn(down, 1 - wideAxis)), 190, 1, 10);
  push(2, nearest(wideAxis, coordOn(mega, wideAxis) + CELL), 235, -1, 11);
  heroRecs = new Float32Array([...rows, ...heroHulls(), ...heroLights()]);
}

/** Tile position (x, y, z) of hero h at loop phase `loop`, double precision, into v; the same
 *  closed form as air.glsl. */
export function heroAt(h: number, loop: number, v: Float64Array): void {
  const o = h * 16;
  const along = (heroRecs[o + 3]! * heroRecs[o + 4]! * loop + heroRecs[o + 5]!) % 1;
  const s = (along + 1) % 1 * TILE;
  const z = heroRecs[o + 2]! > 0.5;
  v[0] = z ? heroRecs[o]! : s;
  v[2] = z ? s : heroRecs[o]!;
  v[1] = heroRecs[o + 1]! + heroRecs[o + 8]! * Math.sin(2 * Math.PI * (heroRecs[o + 9]! * loop + heroRecs[o + 6]!));
}
