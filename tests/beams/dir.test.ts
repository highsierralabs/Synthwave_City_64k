// The beam direction (src/beams/dir.glsl) against the original's beamDirection. The GLSL is
// translated into JavaScript here, so no TypeScript mirror ships. Owner: T09.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { hashInts } from '../../src/rand';
import { loadOriginal, type Original, type OriginalSet } from './original';

type V4 = { x: number; y: number; z: number; w: number };
type Dir = (tilt: V4, azim: V4, fan: V4, roll: V4, fanPos: number, loop: number) => number[];

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const SOURCE = readFileSync(resolve(ROOT, 'src/beams/dir.glsl'), 'utf8');

/** dir.glsl as a JavaScript function: type keywords to let, signatures to function, vec3( to an array. */
function translate(src: string): Dir {
  const js = src
    .replace(/\/\/.*$/gm, '')
    .replace(/\b(?:float|vec3)\s+(\w+)\s*\(([^)]*)\)\s*\{/g, (_m, name: string, params: string) => `function ${name}(${params.replace(/\b(?:float|vec4)\s+/g, '')}) {`)
    .replace(/\bfloat\s+/g, 'let ')
    .replace(/\bvec3\(/g, 'V(');
  const make = new Function('sin', 'cos', 'fract', 'TAU', 'V', js + '\nreturn beamDir;');
  return make(Math.sin, Math.cos, (x: number) => x - Math.floor(x), 2 * Math.PI, (a: number, b: number, c: number) => [a, b, c]) as Dir;
}

const v4 = (a: Float32Array, i: number): V4 => ({ x: a[i * 4]!, y: a[i * 4 + 1]!, z: a[i * 4 + 2]!, w: a[i * 4 + 3]! });
const call = (f: Dir, s: OriginalSet, i: number, loop: number): number[] =>
  f(v4(s.tilt, i), v4(s.azim, i), v4(s.fan, i), v4(s.roll, i), s.look[i * 4 + 3]!, loop);

/** Largest difference from the original over n records of each set at seeded phases. */
function worst(f: Dir, o: Original, sets: OriginalSet[]): number {
  let err = 0, k = 0;
  for (const s of sets) {
    for (let i = 0; i < Math.min(s.count, 100); i++) {
      for (let j = 0; j < 5; j++) {
        const loop = ((i * 7919 + j * 104729 + k++ * 31) % 100003) / 100003;
        const a = call(f, s, i, loop), b = o.beamDirection(s, i, loop);
        for (let c = 0; c < 3; c++) err = Math.max(err, Math.abs(a[c]! - b[c]!));
      }
    }
  }
  return err;
}

let O: Original;
let sky: OriginalSet;
let pillars: OriginalSet;
const dir = translate(SOURCE);

beforeAll(async () => {
  O = await loadOriginal();
  const plan = O.createCityPlan(1984);
  const packed = O.packBeams(plan.sites, 1, hashInts(1984, O.hashText('beams')));
  sky = packed.sky;
  pillars = packed.pillars;
}, 120000);


describe('beam direction', () => {
  it('has records to test', () => {
    expect(sky.count).toBeGreaterThan(100);
    expect(pillars.count).toBeGreaterThan(10);
  });

  it('agrees with the original within 1e-5 (200 records, 5 phases each)', () => {
    expect(worst(dir, O, [sky, pillars])).toBeLessThan(1e-5);
  });

  it('a flipped sign in dir.glsl is caught', () => {
    const broken = translate(SOURCE.replace('sa * sr * st', 'sa * sr * -st'));
    expect(worst(broken, O, [sky])).toBeGreaterThan(1e-3);
  });

  it('is a unit vector and seamless over the loop', () => {
    for (let i = 0; i < sky.count; i++) {
      const a = call(dir, sky, i, 0), b = call(dir, sky, i, 1), c = call(dir, sky, i, 0.37);
      expect(Math.hypot(c[0]!, c[1]!, c[2]!)).toBeCloseTo(1, 9);
      for (let k = 0; k < 3; k++) expect(Math.abs(a[k]! - b[k]!)).toBeLessThan(1e-9);
    }
  });

  it('keeps searchlights 20 to 60 degrees off vertical and lasers under 84', () => {
    let lo = 90, hi = 0, laser = 0;
    for (let i = 0; i < sky.count; i++) {
      for (let j = 0; j < 1000; j++) {
        const d = call(dir, sky, i, j / 1000 + 0.0003);
        const deg = Math.acos(Math.min(1, d[1]!)) * 180 / Math.PI;
        if (sky.shape[i * 4 + 3] === 0) lo = Math.min(lo, deg), hi = Math.max(hi, deg);
        else laser = Math.max(laser, deg);
      }
    }
    expect(lo).toBeGreaterThanOrEqual(20 - 1e-4);
    expect(hi).toBeLessThanOrEqual(60 + 1e-4);
    expect(laser).toBeLessThan(84);
  });
});
