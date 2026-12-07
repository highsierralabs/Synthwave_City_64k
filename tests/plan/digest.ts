// Canonical byte layouts of every stage of the city plan (plans/T02-city-plan.md section 5, "What
// is hashed"). Pure: no Node and no DOM, so the golden generator (Node, the original's objects), the
// unit test (Node, this build's records) and the engine check (a browser page) all build exactly
// the same bytes. Hashing is the caller's.

/** The stages, in the order the golden lists them. */
export const STAGES = ['rng', 'districts', 'buildings', 'boxes', 'cells', 'lanes', 'sites', 'landmarks', 'heightAt', 'heightAtRound', 'collide'] as const;
export type Stage = (typeof STAGES)[number];

/** The original's kind strings, in the order of the contract's ids (K_*, LK_*, LMK_*). */
export const SITE_KINDS = ['holoPanel', 'holoObject', 'searchlight', 'pillar', 'laser', 'roofLight', 'ticker'];
export const LANE_KINDS = ['street', 'avenue', 'sky'];
export const LANDMARK_KINDS = ['megatower', 'plaza', 'downtown'];

/** The original's BuildingInfo, the fields that feed sites and landmarks. */
export interface BuildingLike {
  readonly cell: number;
  readonly district: number;
  readonly x: number;
  readonly z: number;
  readonly baseX: number;
  readonly baseZ: number;
  readonly top: number;
  readonly spireTop: number;
  readonly hasCrown: boolean;
  readonly colorA: number;
  readonly colorB: number;
  readonly segments: readonly { readonly y0: number; readonly h: number; readonly sx: number; readonly sz: number }[];
}

/** A lane, site or landmark with its kind as the contract's number. */
export interface LaneLike {
  readonly kind: number;
  readonly axis: number;
  readonly fixed: number;
  readonly y: number;
  readonly dir: number;
  readonly line: number;
  readonly slot: number;
}
export interface SiteLike {
  readonly kind: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
  readonly d: number;
  readonly yaw: number;
  readonly color: number;
  readonly seed: number;
}
export interface LandmarkLike {
  readonly kind: number;
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly cellX: number;
  readonly cellZ: number;
}

/** A random stream of the build under test: fork 0 is createRng(seed), fork n its fork(n). */
export type StreamOf = (seed: number, fork: number) => () => number;
export type HashUnit = (...values: number[]) => number;

const bytes = (a: Float64Array | Float32Array | Int32Array | Uint8Array): Uint8Array => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
const f64 = (v: number[]): Uint8Array => bytes(new Float64Array(v));
const f32 = (v: number[]): Uint8Array => bytes(new Float32Array(v));

/** float64: 64 draws of createRng(seed) and of its fork(1), fork(2), fork(3); hashUnit(seed, i, 21) for i < 1600. */
export function canonRng(seed: number, stream: StreamOf, hashUnit: HashUnit): Uint8Array {
  const v: number[] = [];
  for (let fork = 0; fork < 4; fork++) {
    const next = stream(seed, fork);
    for (let i = 0; i < 64; i++) v.push(next());
  }
  for (let i = 0; i < 1600; i++) v.push(hashUnit(seed, i, 21));
  return f64(v);
}

/** The float32 field, the cell bytes with the height byte zeroed, then int32 peakCell, the mega
 *  count and cells, the plaza count and cells. */
export function canonDistricts(field: Float32Array, cells: Uint8Array, peakCell: number, megaCells: readonly number[], plazaCells: readonly number[]): Uint8Array {
  const c = cells.slice();
  for (let i = 2; i < c.length; i += 4) c[i] = 0;
  const ints = bytes(new Int32Array([peakCell, megaCells.length, ...megaCells, plazaCells.length, ...plazaCells]));
  const out = new Uint8Array(field.byteLength + c.length + ints.length);
  out.set(bytes(field), 0);
  out.set(c, field.byteLength);
  out.set(ints, field.byteLength + c.length);
  return out;
}

/** float64 per building in id order: cell, district, x, z, baseX, baseZ, top, spireTop, hasCrown,
 *  colorA, colorB, the segment count, then each segment's y0, h, sx, sz. */
export function canonBuildings(list: readonly BuildingLike[]): Uint8Array {
  const v: number[] = [];
  for (const b of list) {
    v.push(b.cell, b.district, b.x, b.z, b.baseX, b.baseZ, b.top, b.spireTop, b.hasCrown ? 1 : 0, b.colorA, b.colorB, b.segments.length);
    for (const s of b.segments) v.push(s.y0, s.h, s.sx, s.sz);
  }
  return f64(v);
}

/** The boxes' Float32Array as stored. */
export function canonBoxes(boxes: Float32Array): Uint8Array {
  return bytes(boxes).slice();
}

/** The final cell bytes. */
export function canonCells(cells: Uint8Array): Uint8Array {
  return cells.slice();
}

/** float64 per lane: kind, axis, fixed, y, dir, line, slot. */
export function canonLanes(list: readonly LaneLike[]): Uint8Array {
  const v: number[] = [];
  for (const l of list) v.push(l.kind, l.axis, l.fixed, l.y, l.dir, l.line, l.slot);
  return f64(v);
}

/** float32 per site in creation order: kind, x, y, z, w, h, d, yaw, color, seed. */
export function canonSites(list: readonly SiteLike[]): Uint8Array {
  const v: number[] = [];
  for (const s of list) v.push(s.kind, s.x, s.y, s.z, s.w, s.h, s.d, s.yaw, s.color, s.seed);
  return f32(v);
}

/** float32 per landmark: kind, x, z, height, cellX, cellZ. */
export function canonLandmarks(list: readonly LandmarkLike[]): Uint8Array {
  const v: number[] = [];
  for (const l of list) v.push(l.kind, l.x, l.z, l.height, l.cellX, l.cellZ);
  return f32(v);
}

/** Query point k for a seed: inside the tile, a quarter of them shifted a tile away to test the wrap. */
export function queryPoint(seed: number, k: number, hashUnit: HashUnit): [number, number] {
  let x = hashUnit(seed, k, 1) * 6400, z = hashUnit(seed, k, 2) * 6400;
  if (k % 4 === 1) x -= 6400;
  if (k % 4 === 3) z += 6400;
  return [x, z];
}

/** float64 heightAt at 4,096 query points. */
export function canonHeightAt(seed: number, heightAt: (x: number, z: number) => number, hashUnit: HashUnit): Uint8Array {
  const v: number[] = [];
  for (let k = 0; k < 4096; k++) {
    const [x, z] = queryPoint(seed, k, hashUnit);
    v.push(heightAt(x, z));
  }
  return f64(v);
}

/** Radii of the collide spheres, cycling: the camera's sizes and one above the 11 m cap. */
export const RADII = [1, 1.8, 2, 11, 15];

/** float64 heightAt at points aimed at every round box (the cylinder test): two per box, at radius
 *  fractions 0.9 to 1.1 of its inscribed circle, so about half fall just outside it. `boxes` is
 *  the plan's box array (the same bytes on both sides once stage `boxes` matches). */
export function canonHeightAtRound(seed: number, heightAt: (x: number, z: number) => number, boxes: Float32Array, hashUnit: HashUnit): Uint8Array {
  const v: number[] = [];
  for (let b = 0; b * 12 < boxes.length; b++) {
    const o = b * 12;
    if (!(boxes[o + 10]! & 4)) continue;
    const rad = Math.min(boxes[o + 3]!, boxes[o + 5]!) / 2;
    for (let j = 0; j < 2; j++) {
      const a = hashUnit(seed, b, j, 4) * Math.PI * 2, f = 0.9 + 0.2 * hashUnit(seed, b, j, 5);
      v.push(heightAt(boxes[o]! + Math.cos(a) * rad * f, boxes[o + 2]! + Math.sin(a) * rad * f));
    }
  }
  return f64(v);
}

/** float64 [moved, x, y, z] after one collide of each of 2,048 spheres: x, z as heightAt's, y from
 *  0 to 600 weighted towards the ground (600 u^3), radius cycling RADII. Then three spheres aimed
 *  at every round box: beside its wall, over its cap, and at the rim just under its top. `collide`
 *  returns those four numbers for a sphere at (x, y, z) of radius r. */
export function canonCollide(seed: number, collide: (x: number, y: number, z: number, r: number) => number[], boxes: Float32Array, hashUnit: HashUnit): Uint8Array {
  const v: number[] = [];
  for (let k = 0; k < 2048; k++) {
    const [x, z] = queryPoint(seed, k, hashUnit);
    const u = hashUnit(seed, k, 3);
    v.push(...collide(x, 600 * u * u * u, z, RADII[k % RADII.length]!));
  }
  for (let b = 0; b * 12 < boxes.length; b++) {
    const o = b * 12;
    if (!(boxes[o + 10]! & 4)) continue;
    const bx = boxes[o]!, bz = boxes[o + 2]!, y0 = boxes[o + 1]!, y1 = y0 + boxes[o + 4]!;
    const rad = Math.min(boxes[o + 3]!, boxes[o + 5]!) / 2;
    const r = RADII[b % 4]!;
    const a = hashUnit(seed, b, 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    // Beside the wall, from inside the cylinder to just outside the sphere's reach.
    const d0 = (rad + r) * (0.5 + 0.55 * hashUnit(seed, b, 7));
    v.push(...collide(bx + c * d0, y0 + (y1 - y0) * hashUnit(seed, b, 8), bz + s * d0, r));
    // Over the cap: within the disc or just beyond it.
    const d1 = rad * (1.1 * hashUnit(seed, b, 9));
    v.push(...collide(bx + c * d1, y1 + r * hashUnit(seed, b, 10), bz + s * d1, r));
    // At the rim, a little under the top: pushed up or out depending on depth.
    const d2 = rad - r * hashUnit(seed, b, 11);
    v.push(...collide(bx + c * d2, y1 - r * hashUnit(seed, b, 12), bz + s * d2, r));
  }
  return f64(v);
}

/** Counts shown in clear in the golden. */
export interface Counts {
  boxCount: number;
  buildingCount: number;
  laneCount: number;
  siteCount: number;
  /** Sites per kind, in SITE_KINDS order. */
  sitesByKind: number[];
  megaCount: number;
  plazaCount: number;
  peakCell: number;
  /** Boxes flagged round. */
  roundBoxes: number;
  landmarkCount: number;
}
