// Street life's pure part (plans/T07-street-life.md M1): the lane and alley tables equal the
// original's (tests/street/golden.json, made by golden.mjs from the original at 9e8f90c), and the
// per-frame car lists cover every car that may be seen, the culled list being the whole list with
// entries left out, in the same order.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPlan } from '../../src/plan/index';
import { hash32, layerSeed } from '../../src/rand';
import { CELL, CELLS, TILE } from '../../src/contracts';
import {
  ALLEY, BODY1, buildAlleys, buildLanes, CAR_CAP, CARS, CHUNK, fillCars, fillPeople, LAMP1, LANE, LANE_TEXELS, MIRROR_NEAR,
  PEOPLE_CAP, type Span,
} from '../../src/street/lanes';

interface Golden { commit: string; seed: number; densities: number[]; lanes: string[]; alleys: string; cars: number[]; alleyCount: number }
const golden = JSON.parse(readFileSync(join(__dirname, 'golden.json'), 'utf8')) as Golden;
const digest = (a: Float32Array): string => createHash('sha256').update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)).digest('hex');

buildPlan(golden.seed);
const seed = layerSeed(golden.seed, 'streetlife');

describe('tables', () => {
  it('were made from the pinned commit', () => {
    expect(golden.commit.startsWith('9e8f90c')).toBe(true);
  });
  golden.densities.forEach((d, i) => {
    it(`lane table at density ${d} equals the original's`, () => {
      buildLanes(seed, d);
      let cars = 0;
      for (let t = 2; t < LANE.length; t += 4) cars += LANE[t]!;
      expect(cars).toBe(golden.cars[i]);
      expect(digest(LANE)).toBe(golden.lanes[i]);
    });
  });
  it("alley table equals the original's", () => {
    buildAlleys();
    let n = 0;
    for (let t = 3; t < ALLEY.length; t += 8) n += ALLEY[t]!;
    expect(n).toBe(golden.alleyCount);
    expect(digest(ALLEY)).toBe(golden.alleys);
  });
});

// The GLSL hash33 (src/common.glsl), for the car's jitter.
const F32 = new Float32Array(1);
const U32 = new Uint32Array(F32.buffer);
const bits = (v: number): number => (F32[0] = v === 0 ? 0 : v, U32[0]!);
const jitterHash = (x: number, y: number): number => (hash32(bits(x) ^ hash32(bits(y) ^ hash32(bits(1)))) >>> 8) / 16777216;

// A stand-in for the engine's laneSpan: the disc, and with `wedge` a 100 degree view wedge (two side
// planes through the camera, looking along yaw), both widened by pad.
const OUT = new Float64Array(2);
function makeSpan(yaw: number, wedge: boolean): Span {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const c = Math.cos(0.87), s = Math.sin(0.87);
  // Inward normals of the two side planes.
  const planes = [[fx * s + fz * c, fz * s - fx * c], [fx * s - fz * c, fz * s + fx * c]];
  return (axis, across, radius, pad) => {
    const half = radius * radius - across * across;
    if (half <= 0) return 0;
    let a = -Math.sqrt(half), b = -a;
    if (wedge) {
      for (const [nx, nz] of planes) {
        const na = axis ? nz! : nx!, nc = axis ? nx! : nz!;
        const k = nc * across + pad;
        if (Math.abs(na) < 1e-9) {
          if (k < 0) return 0;
        } else if (na > 0) a = Math.max(a, -k / na);
        else b = Math.min(b, -k / na);
      }
    }
    OUT[0] = a;
    OUT[1] = b;
    return a < b ? 1 : 0;
  };
}

function inWedge(x: number, z: number, yaw: number): boolean {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const d = Math.hypot(x, z);
  return d < 1e-6 || (x * fx + z * fz) / d >= Math.cos(Math.PI / 2 - 0.87);
}

describe('car lists', () => {
  buildLanes(seed, 1);
  const lamps = new Uint16Array(CAR_CAP), bodies = new Uint16Array(CAR_CAP), all = new Uint16Array(CAR_CAP);
  // Deterministic cameras: across the tile, its edges, low and high, every heading.
  const cams: number[][] = [];
  for (let k = 0; k < 60; k++) {
    const u = (n: number): number => hash32(k * 7 + n) / 4294967296;
    cams.push([u(1) * TILE, [1.8, 12, 30, 90, 200, 500][k % 6]!, u(2) * TILE, u(3) * Math.PI * 2, u(4)]);
  }
  cams.push([1, 2, 6399, 0.3, 0.9999], [6399.5, 30, 0.5, 2.5, 0]);

  it('cover every car within the lamps and bodies radii in view, and the culled list is a subsequence of the whole one', () => {
    let lampCars = 0, bodyCars = 0, entries = 0;
    for (const [cx, cy, cz, yaw, loop] of cams as [number, number, number, number, number][]) {
      fillCars(all, bodies, makeSpan(yaw, false), OUT, cx, cy, cz, loop);
      const whole = Array.from(all.subarray(0, CARS[0]!));
      fillCars(lamps, bodies, makeSpan(yaw, true), OUT, cx, cy, cz, loop);
      const culled = Array.from(lamps.subarray(0, CARS[0]!)), near = CARS[1]!, body = new Set(bodies.subarray(0, CARS[2]!));
      entries = Math.max(entries, whole.length);
      const set = new Set(culled);
      expect(set.size).toBe(culled.length);
      // Subsequence of the whole list, in order.
      let w = 0;
      for (const e of culled) {
        while (w < whole.length && whole[w] !== e) w++;
        expect(w).toBeLessThan(whole.length);
      }
      // Every car in view within the radii is in an entry.
      for (let axis = 0; axis < 2; axis++) {
        const camAlong = axis ? cz : cx, camAcross = axis ? cx : cz;
        for (let lane = axis * 240; lane < axis * 240 + 240; lane++) {
          const t = lane * 4, count = LANE[t + 2]!;
          if (!count) continue;
          let across = (lane % CELLS) * CELL + LANE[t]! - camAcross;
          across -= TILE * Math.floor(across / TILE + 0.5);
          const base = LANE[t + 1]! * loop + LANE[t + 3]!, J = Math.min(Math.max(1 - 16 * count / TILE, 0), 0.5);
          for (let i = 0; i < count; i++) {
            const row = Math.floor(lane / CELLS);
            const jit = (jitterHash((lane % CELLS) + row * 64, i) - 0.5) * J;
            let along = (base + (i + jit) / count) * TILE - camAlong;
            along -= TILE * Math.floor(along / TILE + 0.5);
            const x = axis ? across : along, z = axis ? along : across;
            const d = Math.hypot(along, across, cy);
            if (!inWedge(x, z, yaw) || d > LAMP1) continue;
            const e = lane + LANE_TEXELS * Math.floor(i / CHUNK);
            expect(set.has(e), `car ${i} of lane ${lane} at ${along.toFixed(1)}, ${across.toFixed(1)} from camera ${cx},${cy},${cz}`).toBe(true);
            lampCars++;
            if (Math.hypot(along, across) < MIRROR_NEAR) expect(culled.indexOf(e)).toBeLessThan(near);
            if (d < BODY1) expect(body.has(e)).toBe(true), bodyCars++;
          }
        }
      }
    }
    expect(lampCars).toBeGreaterThan(2000);
    expect(bodyCars).toBeGreaterThan(300);
    expect(entries).toBeLessThanOrEqual(CAR_CAP);
  });

  it('every cell entry stays below the sidewalk range at full density (review round 1, finding 11)', () => {
    buildAlleys();
    const list = new Uint16Array(PEOPLE_CAP);
    let cells = 0;
    // A camera in the middle of each cell, sidewalks off: every entry is a cell's (people.glsl reads
    // 24000 and up as a block face of sidewalk). Seed 1984's plaza cell 1503 is among them.
    for (let cell = 0; cell < CELLS * CELLS; cell += 1) {
      const cx = cell % CELLS, cz = Math.floor(cell / CELLS);
      const n = fillPeople(list, () => 0, OUT, () => 1, (cx + 0.5) * CELL, 2, (cz + 0.5) * CELL, 1);
      for (let i = 0; i < n; i++) expect(list[i]!, `camera in cell ${cell}`).toBeLessThan(24000);
      cells += n ? 1 : 0;
    }
    expect(cells).toBeGreaterThan(1000);
  });

  it('people lists stay within their capacity', () => {
    buildAlleys();
    const list = new Uint16Array(PEOPLE_CAP);
    let most = 0;
    for (const [cx, cy, cz, yaw] of cams as [number, number, number, number][]) {
      most = Math.max(most, fillPeople(list, makeSpan(yaw, false), OUT, () => 1, cx, cy, cz, 1));
    }
    expect(most).toBeGreaterThan(100);
    expect(most).toBeLessThanOrEqual(PEOPLE_CAP);
  });
});
