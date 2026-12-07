// The city plan: the original's src/city at commit 9e8f90c, random draw for random draw, in the
// flat style the packer rewards (module-level typed arrays and functions, no objects). Owner: T02
// (plans/T02-city-plan.md, whose section 2 lists the traps this port keeps). Pure: imports only
// contracts and rand; no DOM, no GL, no clock.
//
// The same seed gives the same plan as the original, byte for byte: tests/plan/ hashes every stage
// against digests made from the original's source. Float32 where the original stores float32 (the
// skyline field, the boxes), float64 everywhere else, and every expression grouped as there.
import {
  AV_CORRIDOR, AV_LANE0, AVENUE_EVERY, B_FLAGS, B_N, B_SX, B_SY, B_SZ, B_X, B_Y, B_Z, BF_LANDMARK, BF_ROOF,
  BF_ROUND, BF_STREET, CB_DISTRICT, CB_HEIGHT, CB_N, CB_PALETTE, CB_SEED, CELL, CELL_HEIGHT_UNIT, CELLS,
  D_DOWNTOWN, D_LOWRISE, D_MEGA, D_MIDTOWN, D_PLAZA, K_HOLO_OBJECT, K_HOLO_PANEL, K_LASER, K_PILLAR,
  K_ROOF_LIGHT, K_SEARCHLIGHT, K_TICKER, LK_AVENUE, LK_SKY, LK_STREET, LMK_DOWNTOWN, LMK_MEGA, LMK_PLAZA,
  SKY_OFFSET, SKY_X0, SKY_X1, SKY_X2, SKY_X3, SKY_Z0, SKY_Z1, SKY_Z2, SKY_Z3, ST_CORRIDOR, ST_CROWN,
  ST_KIOSK, ST_LANE0, ST_MEGA, ST_PODIUM, ST_SPIRE, TILE,
} from '../contracts';
import { hashUnit, rnd, rndChance, rndInt, rndRange, rngFork, rngSeed } from '../rand';

// ---- what the layers and the camera read ----------------------------------------------------------
/** Cell bytes, CB_N per cell, index cz * CELLS + cx. */
export let cells = new Uint8Array(CELLS * CELLS * CB_N);
/** Boxes, B_N floats each, and their count. Boxes of one building are consecutive, base first. */
export let boxes = new Float32Array(0);
export let boxCount = 0;
export let buildingCount = 0;
/** The cell (cz * CELLS + cx) of each box, for the engine's addSet. */
export let boxCell = new Uint16Array(0);
/** Every site in creation order, SI_N floats each. */
export let sites = new Float32Array(0);
/** The same values in float64, as the original keeps them (a float32 seed loses the low 8 bits of
 *  floor(seed * 2^32), which the beams hash). */
export let siteData: number[] = [];
export let siteCount = 0;
/** The original's site count: the sites from here on are this build's extra billboards (D-31). */
export let firstExtra = 0;
/** Lanes, LA_N floats each (520 for any seed). */
export let lanes = new Float32Array(0);
export let laneCount = 0;
/** Landmarks, LM_N floats each: megatowers tallest first, then plazas, then the one downtown. */
export let landmarks = new Float32Array(0);
export let landmarkCount = 0;
export let megaCount = 0;
export let plazaCount = 0;

// ---- intermediate results, exported for the tests (they exist anyway) ------------------------------
/** The skyline field per cell, 0..1, float32 as in the original. */
export let field = new Float32Array(CELLS * CELLS);
/** Cell of the field's highest point. */
export let peakCell = 0;
/** Megatower cells and plaza cells in the order they were chosen. */
export let megaCells: number[] = [];
export let plazaCells: number[] = [];
/** The original's BuildingInfo, BI_N float64 per building in id order. */
export let buildings: number[] = [];
/** Megatower segments, four float64 each: base y, height, size x, size z. */
export let segments: number[] = [];
export const BI_CELL = 0;
export const BI_DISTRICT = 1;
export const BI_X = 2;
export const BI_Z = 3;
export const BI_BASEX = 4;
export const BI_BASEZ = 5;
export const BI_TOP = 6;
export const BI_SPIRE = 7;
export const BI_CROWN = 8;
export const BI_COLA = 9;
export const BI_COLB = 10;
/** Index into segments of the first segment, and the number of segments (megatowers only). */
export const BI_SEG = 11;
export const BI_SEGN = 12;
export const BI_N = 13;

// ---- module state used while building ----------------------------------------------------------------
/** The box index: boxes of cell i are list[start[i] .. start[i + 1]). */
let start = new Int32Array(CELLS * CELLS + 1);
let list = new Int32Array(0);
/** The block rectangle of the last block() call. */
let rx0 = 0;
let rx1 = 0;
let rz0 = 0;
let rz1 = 0;
/** Massing: the box data, the cell being built, its tallest top, the colours of the building. */
let data: number[] = [];
let cell = 0;
let cellDistrict = 0;
let cellTop = 0;
let colA = 0;
let colB = 0;
/** Lot splits: [start, size] pairs, x at 0 and z at 8. */
const lots = new Float64Array(16);
/** Sky-lane altitudes: along x, then along z. */
const SKY = [SKY_X0, SKY_X1, SKY_X2, SKY_X3, SKY_Z0, SKY_Z1, SKY_Z2, SKY_Z3];

// ---- maths, as the original's src/core/math.ts ----------------------------------------------------
/** v wrapped into [0, period), with the original's fold of a tiny negative remainder. */
function wrap(v: number, period: number): number {
  const r = v % period;
  if (r >= 0) return r;
  const s = r + period;
  return s >= period ? 0 : s;
}

/** Shortest signed difference a - b on a circle. */
function wrapDelta(a: number, b: number, period: number): number {
  const d = a - b;
  return d - period * Math.floor(d / period + 0.5);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

const cellIndex = (cx: number, cz: number): number => ((cz + CELLS) % CELLS) * CELLS + ((cx + CELLS) % CELLS);

/** Neighbour k of a cell: +x, -x, +z, -z. */
const neighbour = (i: number, k: number): number =>
  cellIndex((i % CELLS) + (k < 2 ? 1 - 2 * k : 0), (i / CELLS | 0) + (k < 2 ? 0 : 5 - 2 * k));

/** Centre line to building line of grid line `line` (0 .. CELLS). */
const corridor = (line: number): number => (line % AVENUE_EVERY ? ST_CORRIDOR : AV_CORRIDOR);

/** The buildable rectangle of a cell into rx0, rx1, rz0, rz1. */
function block(cx: number, cz: number): void {
  rx0 = cx * CELL + corridor(cx);
  rx1 = (cx + 1) * CELL - corridor(cx + 1);
  rz0 = cz * CELL + corridor(cz);
  rz1 = (cz + 1) * CELL - corridor(cz + 1);
}

/** Periodic value noise on a coarse lattice that divides CELLS, at a cell centre (x, z > 0, so the
 *  floors are |0 and the lattice index needs no negative fold). The original's smoothstep(0, 1, t)
 *  clamps t, which here is always in [0, 1): the clamp is left out. */
function noise(seed: number, x: number, z: number, lattice: number): number {
  const n = CELLS / lattice;
  const fx = x / lattice, fz = z / lattice;
  const ix = fx | 0, iz = fz | 0;
  const tx = fx - ix, tz = fz - iz;
  const ux = tx * tx * (3 - 2 * tx), uz = tz * tz * (3 - 2 * tz);
  const a = hashUnit(seed, ix % n, iz % n), b = hashUnit(seed, (ix + 1) % n, iz % n), c = hashUnit(seed, ix % n, (iz + 1) % n), d = hashUnit(seed, (ix + 1) % n, (iz + 1) % n);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

// ---- districts (the original's districts.ts) -----------------------------------------------------
function tryPlaza(i: number): number {
  if (cells[i * CB_N] === D_PLAZA || cells[i * CB_N] === D_MEGA || i === peakCell) return 0;
  for (let k = 0; k < 4; k++) if (cells[neighbour(i, k) * CB_N] === D_PLAZA) return 0;
  cells[i * CB_N] = D_PLAZA;
  plazaCells.push(i);
  return 1;
}

function buildDistricts(seed: number): void {
  rngSeed(seed);
  rngFork(1);
  // Downtown peaks, kept apart: x, z, sigma, gain.
  const peaks: number[] = [];
  for (let tries = 0; peaks.length < 12 && tries < 200; tries++) {
    const x = rndRange(0, CELLS), z = rndRange(0, CELLS);
    let far = 1;
    for (let p = 0; p < peaks.length; p += 4) {
      if (!(Math.hypot(wrapDelta(x, peaks[p]!, CELLS), wrapDelta(z, peaks[p + 1]!, CELLS)) > 13)) far = 0;
    }
    if (far) peaks.push(x, z, rndRange(3.2, 4.6), peaks.length ? rndRange(0.78, 0.95) : 1);
  }

  field = new Float32Array(CELLS * CELLS);
  peakCell = 0;
  for (let cz = 0; cz < CELLS; cz++) {
    for (let cx = 0; cx < CELLS; cx++) {
      let f = 0;
      for (let p = 0; p < peaks.length; p += 4) {
        const dx = wrapDelta(cx + 0.5, peaks[p]!, CELLS), dz = wrapDelta(cz + 0.5, peaks[p + 1]!, CELLS);
        f = Math.max(f, peaks[p + 3]! * Math.exp(-(dx * dx + dz * dz) / (2 * peaks[p + 2]! * peaks[p + 2]!)));
      }
      f = f * 0.82 + 0.3 * noise(seed ^ 0x51, cx + 0.5, cz + 0.5, 5) * (0.35 + f) + 0.06 * hashUnit(seed, cx, cz, 11);
      const i = cz * CELLS + cx;
      field[i] = Math.min(1, f);
      if (field[i]! > field[peakCell]!) peakCell = i;
    }
  }

  cells = new Uint8Array(CELLS * CELLS * CB_N);
  for (let i = 0; i < CELLS * CELLS; i++) {
    const f = field[i]!;
    cells[i * CB_N] = f > 0.6 ? D_DOWNTOWN : f > 0.3 ? D_MIDTOWN : D_LOWRISE;
  }

  // Megatowers: on the shoulders of the skyline, far apart, never the very peak. The order is a
  // stable sort by a hash; the index breaks ties as a stable sort does.
  const key = new Float64Array(CELLS * CELLS);
  const order: number[] = [];
  for (let i = 0; i < CELLS * CELLS; i++) {
    key[i] = hashUnit(seed, i, 21);
    order.push(i);
  }
  order.sort((a, b) => key[a]! - key[b]! || a - b);
  megaCells = [];
  for (const i of order) {
    if (megaCells.length >= 12) break;
    const f = field[i]!;
    if (f < 0.18 || f > 0.85 || i === peakCell) continue;
    let apart = 1;
    for (const m of megaCells) {
      // Wrapped Chebyshev distance between the two cells.
      const dx = Math.abs(wrapDelta(i % CELLS, m % CELLS, CELLS));
      const dz = Math.abs(wrapDelta((i / CELLS | 0), (m / CELLS | 0), CELLS));
      if (!(Math.max(dx, dz) >= 7)) apart = 0;
    }
    if (apart) megaCells.push(i);
  }
  for (const i of megaCells) cells[i * CB_N] = D_MEGA;

  // Plazas: one beside every megatower, plus a scatter; never two side by side.
  plazaCells = [];
  for (const m of megaCells) {
    const first = hashUnit(seed, m, 31) * 4 | 0;
    for (let k = 0; k < 4; k++) if (tryPlaza(neighbour(m, (first + k) % 4))) break;
  }
  for (const i of order) {
    if (plazaCells.length >= 80) break;
    if (hashUnit(seed, i, 41) < 0.06) tryPlaza(i);
  }

  for (let cz = 0; cz < CELLS; cz++) {
    for (let cx = 0; cx < CELLS; cx++) {
      const o = (cz * CELLS + cx) * CB_N;
      // Colour neighbourhoods: a slow noise picks the cell's main palette entry, by the weights
      // .28 .28 .18 .12 .08 .04 .02 summed in order as the original sums them.
      const u = (noise(seed ^ 0x77, cx + 0.5, cz + 0.5, 4) * 0.75 + hashUnit(seed, cx, cz, 51) * 0.25) % 1;
      let acc = 0;
      let pal = 0;
      for (let k = 0; k < 7; k++) {
        acc += [0.28, 0.28, 0.18, 0.12, 0.08, 0.04, 0.02][k]!;
        if (u < acc) {
          pal = k;
          break;
        }
      }
      cells[o + CB_PALETTE] = pal;
      cells[o + CB_SEED] = hashUnit(seed, cx, cz, 61) * 256 | 0;
    }
  }
}

// ---- massing (the original's massing.ts) -----------------------------------------------------------
/** One box of the current building; its seed is drawn after every argument, as in the original. */
function push(x: number, y0: number, z: number, sx: number, sy: number, sz: number, style: number, flags: number): void {
  data.push(x, y0, z, sx, sy, sz, style, colA, colB, rnd(), flags, buildingCount);
  cellTop = Math.max(cellTop, y0 + sy);
}

/** The building whose boxes were just pushed. */
function building(x: number, z: number, baseX: number, baseZ: number, top: number, spireTop: number, crown: number, segN: number): void {
  buildings.push(cell, cellDistrict, x, z, baseX, baseZ, top, spireTop, crown, colA, colB, segments.length - 4 * segN, segN);
  buildingCount++;
}

function colours(pal: number): void {
  colA = rndChance(0.65) ? pal : rndInt(0, 4);
  colB = rndInt(0, 5);
  if (colB === colA) colB = (colB + 1) % 5;
}

/** Cuts a length into n uneven pieces with a gap between them: [start, size] pairs at lots[o]. */
function split(length: number, n: number, gap: number, o: number): void {
  let total = 0;
  for (let i = 0; i < n; i++) total += lots[o + 2 * i + 1] = rndRange(0.8, 1.25);
  const usable = length - gap * (n - 1);
  let at = 0;
  for (let i = 0; i < n; i++) {
    const size = (usable * lots[o + 2 * i + 1]!) / total;
    lots[o + 2 * i] = at;
    lots[o + 2 * i + 1] = size;
    at += size + gap;
  }
}

/** The original's LOW_STYLES pick: podium, slab, shaft, podium. */
const lowStyle = (): number => [ST_PODIUM, 3, 1, ST_PODIUM][rndInt(0, 3)]!;

function buildMassing(seed: number): void {
  rngSeed(seed);
  rngFork(2);
  data = [];
  buildings = [];
  segments = [];
  buildingCount = 0;
  for (let cz = 0; cz < CELLS; cz++) {
    for (let cx = 0; cx < CELLS; cx++) {
      cell = cz * CELLS + cx;
      cellDistrict = cells[cell * CB_N + CB_DISTRICT]!;
      const f = field[cell]!;
      const pal = cells[cell * CB_N + CB_PALETTE]!;
      block(cx, cz);
      const bw = rx1 - rx0, bd = rz1 - rz0;
      cellTop = 0;

      if (cellDistrict === D_PLAZA) {
        // An open square, sometimes with kiosks in the corners. The centre always stays clear.
        if (rndChance(0.6)) {
          colours(pal);
          for (let sxn = -1; sxn < 2; sxn += 2) {
            for (let szn = -1; szn < 2; szn += 2) {
              if (rndChance(0.3)) continue;
              const size = rndRange(8, 14);
              const x = (rx0 + rx1) / 2 + sxn * (bw / 2 - size / 2 - rndRange(3, 9));
              const z = (rz0 + rz1) / 2 + szn * (bd / 2 - size / 2 - rndRange(3, 9));
              const h = rndRange(4, 8);
              push(x, 0, z, size, h, size, ST_KIOSK, BF_ROOF | BF_STREET);
              building(x, z, size, size, h, 0, 0, 0);
            }
          }
        }
      } else if (cellDistrict === D_MEGA) {
        // One megatower filling the block, stepping in as it rises; heights fall off geometrically.
        colours(pal);
        const x = (rx0 + rx1) / 2, z = (rz0 + rz1) / 2;
        const total = rndRange(600, 900);
        const n = rndInt(5, 7);
        let sx = bw - 8, sz = bd - 8;
        const baseX = sx, baseZ = sz;
        let y = 0;
        const first = (total * (1 - 0.8)) / (1 - Math.pow(0.8, n));
        for (let s = 0; s < n; s++) {
          const h = first * Math.pow(0.8, s);
          push(x, y, z, sx, h, sz, ST_MEGA, BF_LANDMARK | (s === 0 ? BF_STREET : 0));
          segments.push(y, h, sx, sz);
          y += h;
          sx *= rndRange(0.78, 0.88);
          sz *= rndRange(0.78, 0.88);
        }
        const crownH = rndRange(10, 18);
        push(x, y, z, sx, crownH, sz, ST_CROWN, BF_LANDMARK | BF_ROOF);
        const top = y + crownH;
        const spireH = rndRange(90, 160);
        push(x, top, z, 6, spireH, 6, ST_SPIRE, BF_LANDMARK);
        building(x, z, baseX, baseZ, top, top + spireH, 1, n);
      } else {
        // Lots.
        let nx: number, nz: number, gap: number;
        if (cellDistrict === D_LOWRISE) {
          nx = rndInt(2, 4);
          nz = rndInt(2, 4);
          gap = rndRange(4, 8);
        } else if (cellDistrict === D_MIDTOWN) {
          nx = rndInt(1, 3);
          nz = rndInt(1, 3);
          gap = rndRange(5, 10);
          if (nx === 1 && nz === 1) nx = 2;
        } else {
          const u = rnd();
          nx = u < 0.2 ? 1 : 2;
          nz = u < 0.2 ? 1 : u < 0.6 ? 1 : 2;
          if (u >= 0.2 && u < 0.6 && rndChance(0.5)) {
            nx = 1;
            nz = 2;
          }
          gap = rndRange(8, 14);
        }
        split(bw, nx, gap, 0);
        split(bd, nz, gap, 8);
        for (let ix = 0; ix < nx; ix++) {
          for (let iz = 0; iz < nz; iz++) {
            const lx = lots[2 * ix]!, lw = lots[2 * ix + 1]!, lz = lots[8 + 2 * iz]!, ld = lots[9 + 2 * iz]!;
            if (cellDistrict === D_LOWRISE && rndChance(0.04)) continue; // a gap in the street wall
            const margin = rndRange(0.5, 3);
            let w = lw - margin * 2, d = ld - margin * 2;
            if (w < 10 || d < 10) continue;
            const x = rx0 + lx + lw / 2, z = rz0 + lz + ld / 2;
            colours(pal);
            const baseX = w, baseZ = d;
            let y = 0;
            let crowned = 0;
            let spireTop = 0;

            if (cellDistrict === D_LOWRISE) {
              const h = 12 + Math.pow(rnd(), 1.6) * 50;
              if (rndChance(0.7)) {
                push(x, 0, z, w, h, d, lowStyle(), BF_ROOF | BF_STREET);
              } else {
                const baseH = h * rndRange(0.35, 0.55);
                push(x, 0, z, w, baseH, d, ST_PODIUM, BF_STREET);
                w *= rndRange(0.6, 0.85);
                d *= rndRange(0.6, 0.85);
                push(x, baseH, z, w, h - baseH, d, lowStyle(), BF_ROOF);
              }
              y = h;
            } else {
              const downtown = cellDistrict === D_DOWNTOWN;
              const fn = downtown ? clamp01((f - 0.6) / 0.4) : clamp01((f - 0.3) / 0.3);
              const h = downtown
                ? 170 + (0.5 * fn + 0.5 * Math.pow(rnd(), 1.2)) * 320
                : 55 + (0.35 * fn + 0.65 * Math.pow(rnd(), 1.3)) * 150;
              const style = rndInt(1, 4); // shaft, glass, slab or strip
              const round = rndChance(downtown ? 0.12 : 0.06);
              let street = BF_STREET;
              if (rndChance(downtown ? 0.7 : 0.6)) {
                const podH = downtown ? rndRange(12, 24) : rndRange(8, 18);
                push(x, 0, z, w, podH, d, ST_PODIUM, BF_STREET);
                y = podH;
                street = 0;
                const inset = downtown ? rndRange(4, 10) : rndRange(3, 8);
                w = Math.max(10, w - inset * 2);
                d = Math.max(10, d - inset * 2);
              }
              if (round) d = w = Math.min(w, d);
              const roundFlag = round ? BF_ROUND : 0;
              const crown = rndChance(downtown ? 0.7 : 0.35);
              const crownH = crown ? rndRange(4, 8) : 0;
              const setbacks = downtown ? rndInt(0, 3) : rndChance(0.3) ? 1 : 0;
              let remaining = h - y - crownH;
              for (let s = 0; s <= setbacks; s++) {
                const last = s === setbacks;
                const part = last ? remaining : remaining * rndRange(0.45, 0.65);
                push(x, y, z, w, part, d, style, roundFlag | (s === 0 ? street : 0) | (last && !crown ? BF_ROOF : 0));
                y += part;
                remaining -= part;
                if (!last) {
                  const k = rndRange(0.74, 0.88);
                  w = Math.max(8, w * k);
                  d = Math.max(8, d * k);
                }
              }
              if (crown) {
                const cw = Math.max(6, w - 3), cd = Math.max(6, d - 3);
                push(x, y, z, cw, crownH, cd, ST_CROWN, roundFlag | BF_ROOF);
                y += crownH;
                crowned = 1;
              }
              if (rndChance(downtown ? 0.3 : 0.1)) {
                const sw = rndRange(2.5, 4), sh = rndRange(30, 90);
                push(x, y, z, sw, sh, sw, ST_SPIRE, 0);
                spireTop = y + sh;
              }
            }
            building(x, z, baseX, baseZ, y, spireTop, crowned, 0);
          }
        }
      }
      cells[cell * CB_N + CB_HEIGHT] = Math.min(255, Math.round(cellTop / CELL_HEIGHT_UNIT));
    }
  }
  boxes = new Float32Array(data);
  boxCount = boxes.length / B_N;
}

// ---- box index and queries (the original's queries.ts) ---------------------------------------------
function buildIndex(): void {
  boxCell = new Uint16Array(boxCount);
  start = new Int32Array(CELLS * CELLS + 1);
  for (let b = 0; b < boxCount; b++) {
    const o = b * B_N;
    boxCell[b] = (wrap(boxes[o + B_Z]!, TILE) / CELL | 0) * CELLS + (wrap(boxes[o + B_X]!, TILE) / CELL | 0);
    start[boxCell[b]! + 1]!++;
  }
  for (let i = 0; i < CELLS * CELLS; i++) start[i + 1]! += start[i]!;
  const fill = start.slice(0, CELLS * CELLS);
  list = new Int32Array(boxCount);
  for (let b = 0; b < boxCount; b++) list[fill[boxCell[b]!]!++] = b;
}

/** Height of the city's roofs at a tile position (wrap-aware), metres; 0 on roads. */
export function heightAt(x: number, z: number): number {
  const px = wrap(x, TILE), pz = wrap(z, TILE);
  const c = (pz / CELL | 0) * CELLS + (px / CELL | 0);
  let top = 0;
  for (let k = start[c]!; k < start[c + 1]!; k++) {
    const o = list[k]! * B_N;
    const dx = px - boxes[o + B_X]!, dz = pz - boxes[o + B_Z]!;
    const hx = boxes[o + B_SX]! / 2, hz = boxes[o + B_SZ]! / 2;
    const inside = boxes[o + B_FLAGS]! & BF_ROUND
      ? dx * dx + dz * dz <= Math.min(hx, hz) * Math.min(hx, hz)
      : Math.abs(dx) <= hx && Math.abs(dz) <= hz;
    if (inside) top = Math.max(top, boxes[o + B_Y]! + boxes[o + B_SY]!);
  }
  return top;
}

/** True if the axis-aligned volume touches any box; it may reach into the neighbouring cells. */
function volumeBlocked(x: number, y: number, z: number, hx: number, hy: number, hz: number): boolean {
  const px = wrap(x, TILE), pz = wrap(z, TILE);
  const c0x = Math.floor((px - hx) / CELL), c1x = Math.floor((px + hx) / CELL);
  const c0z = Math.floor((pz - hz) / CELL), c1z = Math.floor((pz + hz) / CELL);
  for (let cz = c0z; cz <= c1z; cz++) {
    for (let cx = c0x; cx <= c1x; cx++) {
      const c = cellIndex(cx, cz);
      // The query shifted into that cell's copy of the tile.
      const qx = px - Math.floor(cx / CELLS) * TILE, qz = pz - Math.floor(cz / CELLS) * TILE;
      for (let k = start[c]!; k < start[c + 1]!; k++) {
        const o = list[k]! * B_N;
        if (Math.abs(qx - boxes[o + B_X]!) > hx + boxes[o + B_SX]! / 2) continue;
        if (Math.abs(qz - boxes[o + B_Z]!) > hz + boxes[o + B_SZ]! / 2) continue;
        if (Math.abs(y - (boxes[o + B_Y]! + boxes[o + B_SY]! / 2)) > hy + boxes[o + B_SY]! / 2) continue;
        return true;
      }
    }
  }
  return false;
}

/** Pushes a sphere of radius r at v[0..2] (x, y, z, float64, the caller's unwrapped frame) out of
 *  the boxes of its cell and above the road, mutating v as the original mutates its position.
 *  The radius is capped at 11 m (a street's corridor less one). True when it moved. */
export function collide(v: Float64Array, radius: number): boolean {
  const r = Math.min(radius, ST_CORRIDOR - 1);
  let moved = false;
  if (v[1]! < r) {
    v[1] = r;
    moved = true;
  }
  const px = wrap(v[0]!, TILE), pz = wrap(v[2]!, TILE);
  const c = (pz / CELL | 0) * CELLS + (px / CELL | 0);
  let x = px, y = v[1]!, z = pz;
  for (let k = start[c]!; k < start[c + 1]!; k++) {
    const o = list[k]! * B_N;
    const bx = boxes[o + B_X]!, bz = boxes[o + B_Z]!;
    const hx = boxes[o + B_SX]! / 2, hz = boxes[o + B_SZ]! / 2;
    const y0 = boxes[o + B_Y]!, y1 = y0 + boxes[o + B_SY]!;
    if (y - r >= y1 || y + r <= y0) continue;
    if (boxes[o + B_FLAGS]! & BF_ROUND) {
      // A vertical cylinder inscribed in the box.
      const rad = Math.min(hx, hz);
      const dx = x - bx, dz = z - bz;
      const d = Math.hypot(dx, dz);
      if (d >= rad + r) continue;
      if (y >= y1) {
        // Over the top face: only the cap can touch.
        if (d <= rad) {
          y = y1 + r;
          moved = true;
        }
        continue;
      }
      if (y > y0 && y1 - y + r < rad + r - d) {
        y = y1 + r;
      } else if (d > 1e-6) {
        x = bx + (dx / d) * (rad + r);
        z = bz + (dz / d) * (rad + r);
      } else {
        x = bx + rad + r;
      }
      moved = true;
      continue;
    }
    // The closest point of the box to the sphere's centre.
    const dx = x - Math.max(bx - hx, Math.min(x, bx + hx));
    const dy = y - Math.max(y0, Math.min(y, y1));
    const dz = z - Math.max(bz - hz, Math.min(z, bz + hz));
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-10) {
      const d = Math.sqrt(d2);
      const s = (r - d) / d;
      x += dx * s;
      y += dy * s;
      z += dz * s;
    } else {
      // The centre is inside: leave through the nearest face, never downwards.
      const toXn = x - (bx - hx), toXp = bx + hx - x, toZn = z - (bz - hz), toZp = bz + hz - z, toTop = y1 - y;
      const m = Math.min(toXn, toXp, toZn, toZp, toTop);
      if (m === toTop) y = y1 + r;
      else if (m === toXn) x = bx - hx - r;
      else if (m === toXp) x = bx + hx + r;
      else if (m === toZn) z = bz - hz - r;
      else z = bz + hz + r;
    }
    moved = true;
  }
  if (moved) {
    v[0] = v[0]! + (x - px);
    v[1] = y;
    v[2] = v[2]! + (z - pz);
  }
  return moved;
}

// ---- sites (the original's sites.ts) ----------------------------------------------------------------
/** One site; its seed is drawn after every argument, as in the original. */
function add(kind: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, color: number): void {
  data.push(kind, wrap(x, TILE), y, wrap(z, TILE), w, h, d, yaw, color, rnd(), 0, 0);
}

/** A panel is a thin slab: wide along x when it faces +-z (yaw 0 or pi), along z otherwise. */
function panelClear(x: number, y: number, z: number, w: number, h: number, yaw: number): boolean {
  const alongX = Math.abs(Math.sin(yaw)) < 0.5;
  return !volumeBlocked(x, y, z, alongX ? w / 2 + 1 : 2.5, h / 2 + 1, alongX ? 2.5 : w / 2 + 1);
}

function buildSites(seed: number): void {
  rngSeed(seed);
  rngFork(3);
  data = [];
  // ---- buildings
  for (let o = 0; o < buildings.length; o += BI_N) {
    const dis = buildings[o + BI_DISTRICT]!;
    if (dis === D_PLAZA) continue;
    const x = buildings[o + BI_X]!, z = buildings[o + BI_Z]!, top = buildings[o + BI_TOP]!, spireTop = buildings[o + BI_SPIRE]!;
    const a = buildings[o + BI_COLA]!, b = buildings[o + BI_COLB]!;
    const mega = dis === D_MEGA;
    if (spireTop > 0) add(K_ROOF_LIGHT, x, spireTop + 0.8, z, mega ? 3 : 1.6, 0, 0, 0, 6);
    else if (top >= 140) add(K_ROOF_LIGHT, x, top + 1.5, z, 1.2, 0, 0, 0, 6);
    if (mega) {
      add(K_PILLAR, x, spireTop, z, rndRange(7, 10), 2600, 0, 0, a);
      for (let s = 1; s < buildings[o + BI_SEGN]!; s += 2) {
        const g = buildings[o + BI_SEG]! + 4 * s;
        add(K_TICKER, x, segments[g]! + segments[g + 1]! * 0.6, z, segments[g + 2]! / 2 + 2, rndRange(9, 14), segments[g + 3]! / 2 + 2, 0, s % 4 === 1 ? a : b);
      }
      continue;
    }
    if (dis !== D_LOWRISE && spireTop === 0 && top >= 60 && rndChance(0.07)) {
      add(K_SEARCHLIGHT, x, top + 0.5, z, rndRange(700, 1400), rndInt(1, 3), 0, rndRange(0, Math.PI * 2), rndChance(0.5) ? 7 : a);
    }
    if (dis === D_DOWNTOWN && buildings[o + BI_CROWN] && spireTop === 0 && rndChance(0.1)) {
      add(K_LASER, x, top + 1, z, rndRange(1400, 2400), rndInt(5, 9), 0, rndRange(0, Math.PI * 2), rndChance(0.5) ? a : 5);
    }
    // A billboard floating over a roof: common over low roofs, and over the tall towers too. A
    // spire in the way fails the clearance check.
    const foot = Math.min(buildings[o + BI_BASEX]!, buildings[o + BI_BASEZ]!);
    if (foot >= 24 && rndChance(top <= 130 ? 0.08 : 0.2)) {
      const w = Math.min(70, Math.max(24, foot * rndRange(0.9, 1.5)));
      const h = w * rndRange(0.4, 0.6);
      const y = top + 8 + h / 2 + rndRange(0, 20);
      const yaw = rndInt(0, 3) * (Math.PI / 2);
      if (panelClear(x, y, z, w, h, yaw)) add(K_HOLO_PANEL, x, y, z, w, h, 0, yaw, rndChance(0.6) ? a : b);
    }
  }

  // ---- plazas: at the centre of the block, not of the cell (they differ by 4 m beside an avenue)
  for (const i of plazaCells) {
    block(i % CELLS, (i / CELLS | 0));
    const x = (rx0 + rx1) / 2, z = (rz0 + rz1) / 2;
    const color = cells[i * CB_N + CB_PALETTE]!;
    if (rndChance(0.75)) add(K_HOLO_OBJECT, x, rndRange(55, 110), z, rndRange(20, 38), 0, 0, 0, color);
    if (rndChance(0.55)) add(K_PILLAR, x, 0, z, rndRange(3.5, 6), rndRange(1600, 2200), 0, 0, color);
    if (rndChance(0.5)) {
      const n = rndInt(2, 4);
      const phase = rndRange(0, Math.PI * 2);
      for (let k = 0; k < n; k++) {
        const a = phase + (k / n) * Math.PI * 2;
        add(K_SEARCHLIGHT, x + Math.cos(a) * 18, 0.5, z + Math.sin(a) * 18, rndRange(900, 1500), 1, 0, a, 7);
      }
    }
  }

  // ---- banners across streets and billboards over avenues, mid-block
  banners(0.5);

  // ---- big panels beside megatowers: two sides, +x -x +z -z from a random first
  for (let o = 0; o < buildings.length; o += BI_N) {
    if (buildings[o + BI_DISTRICT] !== D_MEGA) continue;
    const first = rndInt(0, 3);
    for (let k = 0; k < 2; k++) {
      const j = (first + k * 2 + (k === 1 ? 1 : 0)) % 4;
      const n = neighbour(buildings[o + BI_CELL]!, j);
      const w = rndRange(90, 120), h = rndRange(40, 52);
      // The neighbour's centre. The original does not wrap it here, but every use wraps it first
      // (volumeBlocked and add), and a wrapped -80 or 6480 is exactly this.
      const x = ((n % CELLS) + 0.5) * CELL, z = ((n / CELLS | 0) + 0.5) * CELL;
      const y = cells[n * CB_N + CB_HEIGHT]! * CELL_HEIGHT_UNIT + 45 + h / 2;
      const yaw = j < 2 ? Math.PI / 2 : 0;
      if (panelClear(x, y, z, w, h, yaw)) add(K_HOLO_PANEL, x, y, z, w, h, 0, yaw, k === 0 ? buildings[o + BI_COLA]! : buildings[o + BI_COLB]!);
    }
  }
  // ---- this build's extra billboards (architecture.md D-31: the operator asked for more): the same
  // banners again, twice as likely, after every one of the original's sites (so its draws are all
  // made and its sites stay bit for bit), a quarter block from the crossing so they never meet the
  // original's mid-block ones. Nothing keeps them off other panels: a few per seed cut through a
  // corner roof billboard, as some of the original's own panels do (plans/T02-city-plan.md).
  firstExtra = data.length / 12;
  banners(0.25);
  sites = new Float32Array(siteData = data);
  siteCount = data.length / 12;
}

/** The original's mid-block banners and avenue billboards, hung at `(c + at) * CELL` along each
 *  road, with the original's chance divided by `2 * at`: banners(0.5) is the original's,
 *  banners(0.25) twice as likely. */
function banners(at: number): void {
  for (let axis = 0; axis < 2; axis++) {
    for (let line = 0; line < CELLS; line++) {
      const avenue = !(line % AVENUE_EVERY);
      // Panel heights over an avenue that stay 38 m clear of that avenue's own sky lanes: the
      // original's panelAltitudes(axis) of 55, the eight sky-lane heights and 470.
      const alts = axis ? [55, 90, 170, 260, 360, 470] : [130, 215, 310, 410, 470];
      for (let c = 0; c < CELLS; c++) {
        // Denser where the skyline is taller, so downtown canyons are hung with them.
        const here = axis === 0 ? cellIndex(c, line) : cellIndex(line, c);
        if (!rndChance((avenue ? 0.09 : 0.04) * (1 + 2.5 * field[here]!) / (at + at))) continue;
        const along = (c + at) * CELL, fixed = line * CELL;
        const x = axis === 0 ? along : fixed, z = axis === 0 ? fixed : along;
        // The panel faces along the road, so it spans the corridor.
        const yaw = (axis === 0 ? Math.PI / 2 : 0) + (rndChance(0.5) ? Math.PI : 0);
        const w = avenue ? 34 : 18;
        const h = avenue ? 15 : rndRange(28, 46);
        const y = avenue ? alts[rndInt(0, alts.length - 1)]! : rndRange(30 + h / 2, 260);
        if (panelClear(x, y, z, w, h, yaw)) add(K_HOLO_PANEL, x, y, z, w, h, 0, yaw, rndChance(0.5) ? cells[here * CB_N + CB_PALETTE]! : rndInt(0, 4));
      }
    }
  }
}

// ---- lanes (the original's lanes.ts) ---------------------------------------------------------------
/** Traffic keeps right: the right of +x travel is +z, the right of +z travel is -x. */
function lane(kind: number, axis: number, line: number, dir: number, offset: number, y: number, slot: number): void {
  data.push(kind, axis, wrap(line * CELL + (axis === 0 ? dir : -dir) * offset, TILE), y, dir, line, slot, 0);
}

function buildLanes(): void {
  data = [];
  for (let axis = 0; axis < 2; axis++) {
    for (let line = 0; line < CELLS; line++) {
      const avenue = !(line % AVENUE_EVERY);
      for (let slot = 0; slot < (avenue ? 3 : 2); slot++) {
        for (let dir = 1; dir > -2; dir -= 2) lane(avenue ? LK_AVENUE : LK_STREET, axis, line, dir, (avenue ? AV_LANE0 : ST_LANE0) + 4 * slot, 0, slot);
      }
      if (avenue) {
        for (let slot = 0; slot < 4; slot++) {
          for (let dir = 1; dir > -2; dir -= 2) lane(LK_SKY, axis, line, dir, SKY_OFFSET, SKY[axis * 4 + slot]!, slot);
        }
      }
    }
  }
  lanes = new Float32Array(data);
  laneCount = data.length / 8;
}

// ---- landmarks (the original's index.ts) -------------------------------------------------------------
function buildLandmarks(): void {
  data = [];
  // Megatowers by spire tip, tallest first; equal heights keep creation order.
  const megas: number[] = [];
  for (let o = 0; o < buildings.length; o += BI_N) if (buildings[o + BI_DISTRICT] === D_MEGA) megas.push(o);
  megas.sort((a, b) => buildings[b + BI_SPIRE]! - buildings[a + BI_SPIRE]! || a - b);
  for (const o of megas) {
    const c = buildings[o + BI_CELL]!;
    data.push(LMK_MEGA, buildings[o + BI_X]!, buildings[o + BI_Z]!, buildings[o + BI_SPIRE]!, c % CELLS, (c / CELLS | 0), 0, 0);
  }
  for (const i of plazaCells) {
    block(i % CELLS, (i / CELLS | 0));
    data.push(LMK_PLAZA, (rx0 + rx1) / 2, (rz0 + rz1) / 2, 0, i % CELLS, (i / CELLS | 0), 0, 0);
  }
  const px = peakCell % CELLS, pz = (peakCell / CELLS | 0);
  data.push(LMK_DOWNTOWN, (px + 0.5) * CELL, (pz + 0.5) * CELL, cells[peakCell * CB_N + CB_HEIGHT]! * CELL_HEIGHT_UNIT, px, pz, 0, 0);
  landmarks = new Float32Array(data);
  landmarkCount = data.length / 8;
  megaCount = megas.length;
  plazaCount = plazaCells.length;
}

/** Builds the plan for a seed (an integer 1 to 4294967295) into the bindings above. Called by the
 *  engine's boot() with S[S_SEED]. Leaves the shared random stream on the sites' fork. */
export function buildPlan(seed: number): void {
  buildDistricts(seed);
  buildMassing(seed);
  buildIndex();
  buildSites(seed);
  buildLanes();
  buildLandmarks();
}
