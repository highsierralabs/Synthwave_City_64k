// Street life, the pure part (plans/T07-street-life.md M1): the lane table, the alley table, and the
// per-frame lists of what may be seen. No GL, no DOM: tests/street imports it. Owner: T07.
//
// The original's model (Synthwave_City src/layers/streetlife/pack.ts): a lane's cars are not
// stored. Lane texel (row * CELLS + line), row = axis * 6 + side * 3 + slot, holds the lane's offset
// from its road's centre line, dir * laps, its car count and its phase. Car i of a lane sits at
//   coordinate(i) = fract(dir * laps * loop + phase + (i + (jitter_i - 0.5) * J) / count) * TILE
// with |(jitter - 0.5) * J| <= 0.25, and its randomness is hash33(line + row * 64, i, 1 | 2 | 3).
//
// Here the GPU draws chunks of CHUNK consecutive cars of one lane (by absolute car index, so a
// chunk means the same cars whatever the camera does). Each frame the update clips every lane of the
// nine nearest roads per axis to the view and the lamps' radius (laneSpan), turns the clipped
// stretch into a car-index range, and writes one list entry per chunk that range touches:
// entry = lane texel + 480 * chunk. Chunks within MIRROR_NEAR come first (the mirror draws only
// those), the rest after, each in a fixed order, so the culled list is the whole list with entries
// left out and additive sums come out bit for bit the same.
import {
  AV_CORRIDOR, AV_ROAD, AVENUE_EVERY, B_N, B_SX, B_SZ, B_X, B_Y, B_Z, CB_DISTRICT, CB_N, CELL, CELLS, D_MEGA, D_PLAZA,
  LA_AXIS, LA_DIR, LA_FIXED, LA_KIND, LA_LINE, LA_N, LA_SLOT, LK_AVENUE, LK_SKY, ST_CORRIDOR, ST_ROAD, TILE,
} from '../contracts';
import { FEAT_BLOCK_PEOPLE } from '../features';
import { hashInts, hashUnit } from '../rand';
import { boxCount, boxes, cells, laneCount, lanes } from '../plan/index';

/** Cars per list entry (the instance divisor of the car sets). */
export const CHUNK = 2;
/** Lane texels: 12 rows of CELLS lines. */
export const LANE_TEXELS = 480;
/** Car bodies shrink away between BODY0 and BODY1 (3D distance); lamp sprites hand over to the far
 *  traffic's dots between LAMP0 and LAMP1 (the shaders hold the same numbers). */
export const BODY0 = 240;
export const BODY1 = 320;
export const LAMP0 = 480;
export const LAMP1 = 640;
/** Entries whose cars come within this horizontal distance come first: the mirror draws them. */
export const MIRROR_NEAR = 160;
/** People: drawn within this distance; slots per list entry. */
export const CROWD_END = 330;
export const PEOPLE_K = 16;
/** List capacities (entries). Cars: 2 axes x 9 roads x 6 lanes x at most 26 chunks. People: 2 axes
 *  x 5 roads x 2 sides x 6 blocks x 4, and 25 cells x 15. */
export const CAR_CAP = 2808;
export const PEOPLE_CAP = 855;

/** The lane table, 4 floats per texel: offset, dir * laps, count, phase. */
export const LANE = new Float32Array(LANE_TEXELS * 4);
/** The alley table, 16 floats per cell (cz * CELLS + cx): per axis (along x, along z) up to three
 *  alley centres (metres from the cell's corner, across the alley) and their count, then their
 *  half widths. */
export const ALLEY = new Float32Array(CELLS * CELLS * 16);

/** Fills LANE from the plan's lanes for a city seed's street-life seed and a tier's density
 *  (the original's buildLaneTable with trafficDensity). Read the plan after boot(). */
export function buildLanes(seed: number, density: number): void {
  LANE.fill(0);
  const d = Math.sqrt(density);
  for (let i = 0; i < laneCount; i++) {
    const o = i * LA_N;
    if (lanes[o + LA_KIND] == LK_SKY) continue;
    const line = lanes[o + LA_LINE]!, slot = lanes[o + LA_SLOT]!, avenue = lanes[o + LA_KIND] == LK_AVENUE;
    let offset = lanes[o + LA_FIXED]! - line * CELL;
    offset -= TILE * Math.floor(offset / TILE + 0.5);
    const row = lanes[o + LA_AXIS]! * 6 + (offset > 0 ? 3 : 0) + slot;
    const t = (row * CELLS + line) * 4;
    const h = hashUnit(seed, line, row, 1);
    LANE[t] = offset;
    LANE[t + 1] = lanes[o + LA_DIR]! * (avenue ? 18 - 4 * slot + hashInts(seed, line, row, 2) % 4 : 9 - 3 * slot + hashInts(seed, line, row, 2) % 3);
    LANE[t + 2] = Math.min(Math.max(Math.round(TILE * d / (avenue ? 30 + 10 * h : 33 + 13 * h)), 1), 228);
    LANE[t + 3] = hashUnit(seed, line, row, 3);
  }
}

/** Fills ALLEY from the plan's boxes (the original's buildAlleyTable): per cell and axis, the
 *  street-level boxes' extents across the axis are merged, and every gap of 3 m or more between
 *  them is an alley; the widest three are kept, in order. None in plazas and megatower blocks. */
export function buildAlleys(): void {
  ALLEY.fill(0);
  const spans: number[][][] = [];
  for (let i = 0; i < CELLS * CELLS * 2; i++) spans.push([]);
  for (let b = 0; b < boxCount; b++) {
    const o = b * B_N;
    if (boxes[o + B_Y]! >= 3) continue;
    const x = boxes[o + B_X]!, z = boxes[o + B_Z]!, hx = boxes[o + B_SX]! / 2, hz = boxes[o + B_SZ]! / 2;
    const fx = Math.floor(x / CELL), fz = Math.floor(z / CELL);
    const c = 2 * ((fz % CELLS + CELLS) % CELLS * CELLS + (fx % CELLS + CELLS) % CELLS);
    spans[c]!.push([z - fz * CELL - hz, z - fz * CELL + hz]);
    spans[c + 1]!.push([x - fx * CELL - hx, x - fx * CELL + hx]);
  }
  for (let c = 0; c < CELLS * CELLS * 2; c++) {
    const district = cells[(c >> 1) * CB_N + CB_DISTRICT];
    if (district == D_PLAZA || district == D_MEGA) continue;
    const list = spans[c]!.sort((a, b) => a[0]! - b[0]!);
    const gaps: number[][] = [];
    let end = -1e9;
    for (const [a, b] of list) {
      if (a! - end >= 3 && end > -1e9) gaps.push([(a! + end) / 2, (a! - end) / 2]);
      end = Math.max(end, b!);
    }
    const kept = gaps.sort((a, b) => b[1]! - a[1]!).slice(0, 3).sort((a, b) => a[0]! - b[0]!);
    const at = c * 8;
    kept.forEach(([centre, half], k) => {
      ALLEY[at + k] = centre!;
      ALLEY[at + 4 + k] = half!;
    });
    ALLEY[at + 3] = kept.length;
  }
}

/** laneSpan of the engine (passed in, so this file needs no GL): the visible along-interval of an
 *  axis-aligned line, written into the span array. */
export type Span = (axis: number, across: number, radius: number, pad: number, top: number) => number;

// Far entries, and which entries carry a body, while the near ones are written.
const farCars = new Uint16Array(CAR_CAP);
const nearBody = new Uint8Array(CAR_CAP);
const farBody = new Uint8Array(CAR_CAP);
/** fillCars' counts: lamp entries, of which near (the mirror's), body entries. */
export const CARS = new Int32Array(3);

/** Writes the car entries for a camera at tile (camX, camY, camZ) at loop phase `loop`: into
 *  `lamps` every chunk that may hold a lamp sprite (within LAMP1), the mirror's first; into
 *  `bodies` those of them that may hold a body (within BODY1), in the same order. Counts in CARS. */
export function fillCars(lamps: Uint16Array, bodies: Uint16Array, span: Span, SPAN: Float64Array, camX: number, camY: number, camZ: number, loop: number): void {
  let near = 0, far = 0, n = 0;
  // Horizontal reach of the radii at this height, plus a margin for the car's length.
  const radius = Math.sqrt(Math.max((LAMP1 + 10) ** 2 - camY * camY, 0));
  const body = Math.max((BODY1 + 10) ** 2 - camY * camY, 0);
  for (let axis = 0; axis < 2; axis++) {
    const camAlong = axis ? camZ : camX, camAcross = axis ? camX : camZ;
    const line0 = Math.floor(camAcross / CELL + 0.5);
    for (let j = -4; j < 5; j++) {
      const lineF = line0 + j, line = (lineF % CELLS + CELLS) % CELLS;
      for (let r = 0; r < 6; r++) {
        const lane = (axis * 6 + r) * CELLS + line, t = lane * 4, count = LANE[t + 2]!;
        const across = lineF * CELL + LANE[t]! - camAcross;
        // The pad covers a car's half-length (5.75 m at most) and its lamps' halos, which have a
        // least size in pixels and so grow in metres with distance and at low resolution (6 was
        // tried and can cut a halo at the view's edge; review round 3). 14, not 12: the lowest render
        // height a phone reaches is about 195 pixels (Low at scale 0.5, landscape, address bar
        // showing; T14), and 12 m covers a halo's least size only down to about 215 (review round 4).
        if (!count || !span(axis, across, radius, 14, 4)) continue;
        // Car indices that may stand in the stretch (the jitter moves a car by up to 0.25 of a slot).
        const base = LANE[t + 1]! * loop + LANE[t + 3]!, base1 = base - Math.floor(base);
        const i1 = ((camAlong + SPAN[1]!) / TILE - base1) * count + 0.25;
        for (let i = Math.floor(((camAlong + SPAN[0]!) / TILE - base1) * count - 0.25), m = 0; i <= i1; i += Math.min(CHUNK - m % CHUNK, count - m)) {
          // Car index i wrapped into the lane; the step goes to the next chunk, or to car 0.
          m = (i % count + count) % count;
          const chunk = Math.floor(m / CHUNK);
          // Nearest the chunk's cars come to the camera, from its own index range (not the view).
          let lo = (base1 + (chunk * CHUNK - 0.25) / count) * TILE - camAlong;
          lo -= TILE * Math.floor(lo / TILE + 0.5);
          const hi = lo + (CHUNK - 0.5) * TILE / count;
          const gap = lo > 0 ? lo : hi < 0 ? -hi : 0, d2 = gap * gap + across * across, e = lane + LANE_TEXELS * chunk;
          if (d2 < MIRROR_NEAR * MIRROR_NEAR) nearBody[near] = d2 < body ? 1 : 0, lamps[near++] = e;
          else farBody[far] = d2 < body ? 1 : 0, farCars[far++] = e;
        }
      }
    }
  }
  for (let i = 0; i < near; i++) if (nearBody[i]) bodies[n++] = lamps[i]!;
  for (let i = 0; i < far; i++) {
    lamps[near + i] = farCars[i]!;
    if (farBody[i]) bodies[n++] = farCars[i]!;
  }
  CARS[0] = near + far;
  CARS[1] = near;
  CARS[2] = n;
}


/** Share of the full crowd by district (lowrise, midtown, downtown, plaza, mega). */
const CROWD = [1, 0.7, 0.55, 1, 0.4];

/** Writes the people entries for a camera at tile (camX, camY, camZ) and a tier's density into
 *  `list` and returns their count. An entry is PEOPLE_K slots, slots sub * PEOPLE_K onwards, of
 *  - a cell: entry sub * 1600 + cell, for the 5 x 5 cells round the camera that hold alleys or a
 *    plaza and may be seen (`seen` is the engine's cellSeen), as many as its 240 * density people
 *    at its district's share need;
 *  - a block face of sidewalk (between two cross streets) within CROWD_END and in view: entry
 *    24000 + sub * 6400 + ((axis * 2 + side) * CELLS + line) * CELLS + block, as many as its
 *    64 * density people at the share of the block it fronts need. */
export function fillPeople(list: Uint16Array, span: Span, SPAN: Float64Array, seen: (cx: number, cz: number, reach: number, top: number) => number,
  camX: number, camY: number, camZ: number, density: number): number {
  let n = 0;
  const radius = Math.sqrt(Math.max(CROWD_END * CROWD_END - camY * camY, 0)), perFace = Math.round(64 * density);
  const fx = Math.floor(camX / CELL), fz = Math.floor(camZ / CELL);
  if (FEAT_BLOCK_PEOPLE) {
    for (let dz = -2; dz < 3; dz++) {
      for (let dx = -2; dx < 3; dx++) {
        const cx = ((fx + dx) % CELLS + CELLS) % CELLS, cz = ((fz + dz) % CELLS + CELLS) % CELLS, cell = cz * CELLS + cx;
        const district = cells[cell * CB_N + CB_DISTRICT]!;
        // Nearest point of the cell, horizontally.
        const ex = Math.max((fx + dx) * CELL - camX, camX - (fx + dx + 1) * CELL, 0);
        const ez = Math.max((fz + dz) * CELL - camZ, camZ - (fz + dz + 1) * CELL, 0);
        if (ex * ex + ez * ez >= radius * radius || !(ALLEY[cell * 16 + 3]! + ALLEY[cell * 16 + 11]! || district == D_PLAZA)
          || !seen(fx + dx, fz + dz, 0, 3)) continue;
        // An alley's slot belongs to alley place slot mod 6, so a few more slots than people; never
        // past 240 (15 entries), where no slot is shown and an entry would read as a sidewalk's.
        for (let sub = 0; sub * PEOPLE_K < Math.min(Math.round(240 * density) * CROWD[district]! + 6, 240); sub++) list[n++] = sub * 1600 + cell;
      }
    }
  }
  for (let axis = 0; axis < 2; axis++) {
    const camAlong = axis ? camZ : camX, camAcross = axis ? camX : camZ;
    const line0 = Math.floor(camAcross / CELL + 0.5);
    for (let j = -2; j < 3; j++) {
      const lineF = line0 + j, line = (lineF % CELLS + CELLS) % CELLS;
      for (let side = 0; side < 2; side++) {
        // The sidewalk's middle line (between curb and building line), widened to cover the whole sidewalk.
        if (!span(axis, lineF * CELL + (side * 2 - 1) * (line % AVENUE_EVERY ? (ST_ROAD + ST_CORRIDOR) / 2 : (AV_ROAD + AV_CORRIDOR) / 2) - camAcross, radius, 6, 3)) continue;
        const b1 = Math.floor((camAlong + SPAN[1]!) / CELL), other = (line + side + CELLS - 1) % CELLS;
        for (let b = Math.floor((camAlong + SPAN[0]!) / CELL); b <= b1; b++) {
          const block = (b % CELLS + CELLS) % CELLS;
          const share = CROWD[cells[(axis ? block * CELLS + other : other * CELLS + block) * CB_N + CB_DISTRICT]!]!;
          for (let sub = 0; sub * PEOPLE_K + 0.5 < perFace * share; sub++) {
            list[n++] = 24000 + sub * 6400 + ((axis * 2 + side) * CELLS + line) * CELLS + block;
          }
        }
      }
    }
  }
  return n;
}
