// The air traffic packer against the original's (tests/air/golden.json, made by golden.mjs from the
// original at 9e8f90c), the hull meshes, the hero routes, and the slot rule the update relies on.
// Owner: T08.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPlan, heightAt } from '../../src/plan/index';
import { layerSeed } from '../../src/rand';
import { CORNER_REC, CRAFT_REC, craftCount, craftRecs, HERO_CORNER_REC, HERO_CORNERS, HERO_LIGHTS, heroAt, heroRecs, HEROES, packCraft, packHeroes, SHAPE_CORNERS, SKY_LANES } from '../../src/air/pack';
import { kRange, slotOf } from './mirror';
// @ts-expect-error a plain .mjs module
import { rowsDigest } from './golden.mjs';

interface Golden { commit: string; seeds: Record<string, { craft: { density: number; count: number; digest: string }[]; heroes: number[] }> }
const golden = JSON.parse(readFileSync(join(__dirname, 'golden.json'), 'utf8')) as Golden;

describe('golden', () => {
  it('comes from the pinned commit', () => expect(golden.commit.startsWith('9e8f90c')).toBe(true));
});

for (const key of Object.keys(golden.seeds)) {
  const seed = Number(key);
  describe(`seed ${seed}`, () => {
    it('craft equal the original at every density', () => {
      buildPlan(seed);
      for (const want of golden.seeds[key]!.craft) {
        packCraft(want.density, layerSeed(seed, 'airtraffic'));
        expect(craftCount).toBe(want.count);
        expect(rowsDigest(craftRecs.subarray(CRAFT_REC * 16))).toBe(want.digest);
      }
    });
    it('hero routes equal the original', () => {
      buildPlan(seed);
      packHeroes(layerSeed(seed, 'airtraffic'));
      const got: number[] = [];
      for (let h = 0; h < HEROES; h++) got.push(...Array.from(heroRecs.subarray(h * 16, h * 16 + 8)));
      expect(got).toEqual(golden.seeds[key]!.heroes.map((v) => Math.fround(v)));
    });
    it('big ships clear every roof by 28 m and every sky lane; patrols fly at 190 and 235 m', () => {
      buildPlan(seed);
      packHeroes(layerSeed(seed, 'airtraffic'));
      const v = new Float64Array(3);
      for (let h = 0; h < HEROES; h++) {
        const type = heroRecs[h * 16 + 7]!;
        if (type == 2) {
          expect([190, 235]).toContain(heroRecs[h * 16 + 1]);
          continue;
        }
        const below = type ? 32 : 16;
        for (let t = 0; t < 64; t++) {
          heroAt(h, t / 64, v);
          const under = v[1]! - below;
          expect(under).toBeGreaterThanOrEqual(432 - 1e-9);
          for (let s = -1; s <= 1; s += 0.25) {
            const ax = heroRecs[h * 16 + 2]! > 0.5;
            expect(under).toBeGreaterThanOrEqual(heightAt(v[0]! + (ax ? s * 27 : 0), v[2]! + (ax ? 0 : s * 27)) + 28 - 1e-9);
          }
        }
      }
    });
  });
}

describe('records', () => {
  buildPlan(1984);
  packCraft(1, layerSeed(1984, 'airtraffic'));
  it('lanes: 160, laps whole in 16..44, n consecutive craft records', () => {
    let next = CRAFT_REC;
    for (let l = 0; l < SKY_LANES; l++) {
      const laps = craftRecs[l * 16 + 4]!, n = craftRecs[l * 16 + 6]!;
      expect(Number.isInteger(laps) && laps >= 16 && laps <= 44).toBe(true);
      expect(craftRecs[l * 16 + 7]).toBe(next);
      for (let i = 0; i < n; i++) {
        const o = (next + i) * 16;
        expect(craftRecs[o + 4]).toBe(laps);
        // The tube: within 11 m sideways (offset plus weave) and 10 m up and down.
        expect(Math.abs(craftRecs[o]! - craftRecs[l * 16]!) + craftRecs[o + 6]!).toBeLessThanOrEqual(11);
        expect(Math.abs(craftRecs[o + 1]! - craftRecs[l * 16 + 1]!) + craftRecs[o + 8]!).toBeLessThanOrEqual(10);
        expect(Number.isInteger(craftRecs[o + 7]) && Number.isInteger(craftRecs[o + 9])).toBe(true);
      }
      next += n;
    }
    expect(next - CRAFT_REC).toBe(craftCount);
  });
  it('hull corners: car 44, hauler 54, drone 30 triangles, padded with degenerate ones', () => {
    const tris = [44, 54, 30];
    for (let s = 0; s < 3; s++) {
      let real = 0;
      for (let t = 0; t < SHAPE_CORNERS / 3; t++) {
        const c = (CORNER_REC * 4 + s * SHAPE_CORNERS + t * 3) * 4;
        const p = Array.from(craftRecs.subarray(c, c + 12));
        if (p[0] != p[4] || p[1] != p[5] || p[2] != p[6] || p[0] != p[8] || p[1] != p[9] || p[2] != p[10]) real++;
      }
      expect(real).toBe(tris[s]);
    }
    expect(CRAFT_REC - CORNER_REC).toBe(122);
  });
  it('hero corners: freighter 188, airship 332, patrol 176 triangles; lights 39, 23, 14', () => {
    packHeroes(layerSeed(1984, 'airtraffic'));
    const tris = [188, 332, 176], lights = [39, 23, 14];
    for (let s = 0; s < 3; s++) {
      let real = 0;
      for (let t = 0; t < HERO_CORNERS / 3; t++) {
        const c = (HERO_CORNER_REC * 4 + s * HERO_CORNERS + t * 3) * 4;
        const p = Array.from(heroRecs.subarray(c, c + 12));
        if (p[0] != p[4] || p[1] != p[5] || p[2] != p[6] || p[0] != p[8] || p[1] != p[9] || p[2] != p[10]) real++;
      }
      expect(real).toBe(tris[s]);
      let n = 0;
      const base = (HERO_CORNER_REC * 4 + 3 * HERO_CORNERS) * 4;
      for (let i = 0; i < HERO_LIGHTS; i++) if (heroRecs[base + (s * HERO_LIGHTS + i) * 8 + 3]! > 0) n++;
      expect(n).toBe(lights[s]);
    }
    expect(heroRecs.length).toBe((HERO_CORNER_REC * 4 + 3 * HERO_CORNERS + 3 * HERO_LIGHTS * 2) * 4);
  });
});

describe('slots', () => {
  // Every craft whose along offset lies in a span [a, b] has its slot in the range the update
  // writes, at many cameras and loop phases (the -0.8 / +0.8 margins).
  it('the slot range covers every craft in the span', () => {
    buildPlan(1984);
    packCraft(1, layerSeed(1984, 'airtraffic'));
    let checked = 0;
    for (let c = 0; c < 4000; c++) {
      const lane = (c * 37) % SKY_LANES;
      const camAlong = (c * 523.17) % 6400, loop = (c * 0.6180339) % 1;
      const n = craftRecs[lane * 16 + 6]!;
      // Spans that start and end exactly on a craft, the cases the margins exist for.
      const a = slotOf(craftRecs, lane, c % n, camAlong, loop)[1]!;
      const b = Math.max(a, slotOf(craftRecs, lane, (c * 7) % n, camAlong, loop)[1]!);
      const [kLo, kHi] = kRange(craftRecs, lane, a, b);
      for (let i = 0; i < n; i++) {
        const [k, x] = slotOf(craftRecs, lane, i, camAlong, loop);
        if (x >= a && x <= b) {
          expect(k).toBeGreaterThanOrEqual(kLo);
          expect(k).toBeLessThanOrEqual(kHi);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });
});
