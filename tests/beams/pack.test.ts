// The beam packer (src/beams/pack.ts) against the original's packBeams at 9e8f90c, record for record
// at each tier's density, and the spacing rules. Owner: T09.
import { beforeAll, describe, expect, it } from 'vitest';
import { CELL, K_LASER, K_PILLAR, K_SEARCHLIGHT, SI_N, TILE } from '../../src/contracts';
import { BR_N, beamCount, beamMasks, beamRecs, packBeams, pillarCount } from '../../src/beams/pack';
import { buildPlan, siteCount, sites } from '../../src/plan/index';
import { hashInts, hashText } from '../../src/rand';
import { loadOriginal, siteArray, type Original, type OriginalSet } from './original';

const BEAMS = 93610660;
const DENSITY = [0.35, 0.6, 1];
let O: Original;

beforeAll(async () => {
  O = await loadOriginal();
}, 120000);

/** Our records of tier q, in the original's attribute layout, split as the original splits them. */
function ours(q: number): { pillars: number[][]; sky: number[][] } {
  const pillars: number[][] = [], sky: number[][] = [];
  for (let i = 0; i < beamCount; i++) {
    if (!(beamMasks[i]! >> q & 1)) continue;
    const r = Array.from(beamRecs.subarray(i * BR_N, i * BR_N + BR_N));
    // origin 3, shape 4, look 4 (palette, seed, intensity, fan position), tilt, azim, fan, roll (w: flare share)
    const row = [...r.slice(0, 3), r[4]!, r[5]!, r[6]!, r[3]!, r[8]!, r[9]!, r[7]!, r[10]!, ...r.slice(12, 26), r[26]!, r[11]!];
    (i < pillarCount ? pillars : sky).push(row);
  }
  return { pillars, sky };
}

function theirs(s: OriginalSet): number[][] {
  const rows: number[][] = [];
  for (let i = 0; i < s.count; i++) {
    const g = (a: Float32Array, n: number): number[] => Array.from(a.subarray(i * n, i * n + n));
    rows.push([...g(s.origin, 3), ...g(s.shape, 4), ...g(s.look, 4), ...g(s.tilt, 4), ...g(s.azim, 4), ...g(s.fan, 4), ...g(s.roll, 4)]);
  }
  return rows;
}

describe('beam packer', () => {
  it('uses the original layer seed literal', () => {
    expect(hashText('beams')).toBe(BEAMS);
    expect(O.hashText('beams')).toBe(BEAMS);
  });

  for (const seed of [1984, 7, 873145]) {
    it(`equals the original record for record at every tier, seed ${seed}`, () => {
      const plan = O.createCityPlan(seed);
      const arr = siteArray(plan.sites);
      packBeams(arr, plan.sites.length, hashInts(seed, BEAMS));
      for (let q = 0; q < 3; q++) {
        const want = O.packBeams(plan.sites, DENSITY[q]!, hashInts(seed, BEAMS));
        const got = ours(q);
        expect(got.pillars.length).toBe(want.pillars.count);
        expect(got.sky.length).toBe(want.sky.count);
        expect(got.pillars).toEqual(theirs(want.pillars));
        expect(got.sky).toEqual(theirs(want.sky));
      }
    }, 60000);
  }

  it('is deterministic, lights every megatower pillar at every tier, and keeps the spacing', () => {
    const plan = O.createCityPlan(1984);
    const arr = siteArray(plan.sites);
    packBeams(arr, plan.sites.length, hashInts(1984, BEAMS));
    const first = beamRecs.slice();
    packBeams(arr, plan.sites.length, hashInts(1984, BEAMS));
    expect(beamRecs).toEqual(first);
    const megas = plan.sites.filter((s) => s.kind === 'pillar' && s.y > 5).length;
    for (let q = 0; q < 3; q++) {
      let lit = 0;
      for (let i = 0; i < pillarCount; i++) if (beamMasks[i]! >> q & 1 && beamRecs[i * BR_N + 1]! > 5) lit++;
      expect(lit).toBe(megas);
      // Emitters of one kind (rings by their cell) at least the spacing apart, wrap-aware.
      for (const [kind, base] of [[0, 640], [1, 240], [2, 650]] as const) {
        const spacing = base / Math.sqrt(DENSITY[q]!) - 1e-6;
        const pts = new Map<string, number[]>();
        for (let i = 0; i < beamCount; i++) {
          const o = i * BR_N;
          if (!(beamMasks[i]! >> q & 1) || beamRecs[o + 3] !== kind) continue;
          const y = beamRecs[o + 1]!;
          if (kind === 1 && y > 5) continue;
          let x = beamRecs[o]!, z = beamRecs[o + 2]!;
          if (kind === 0 && y < 5) x = (Math.floor(x / CELL) + 0.5) * CELL, z = (Math.floor(z / CELL) + 0.5) * CELL;
          pts.set(`${Math.round(x)},${Math.round(z)}`, [x, z]);
        }
        const list = [...pts.values()];
        expect(list.length).toBeGreaterThan(0);
        for (let a = 0; a < list.length; a++) {
          for (let b = a + 1; b < list.length; b++) {
            const w = (d: number): number => d - TILE * Math.floor(d / TILE + 0.5);
            // Float32 records: allow 1 mm.
            expect(Math.hypot(w(list[a]![0]! - list[b]![0]!), w(list[a]![1]! - list[b]![1]!))).toBeGreaterThan(spacing - 1e-3);
          }
        }
      }
    }
  });

  it('packs this build\'s plan (float32 sites) for seed 1984', () => {
    buildPlan(1984);
    packBeams(sites, siteCount, hashInts(1984, BEAMS));
    let kinds = 0;
    for (let i = 0; i < siteCount; i++) {
      const k = sites[i * SI_N]!;
      if (k === K_SEARCHLIGHT || k === K_PILLAR || k === K_LASER) kinds++;
    }
    expect(kinds).toBe(217 + 59 + 14);
    expect(beamCount).toBeGreaterThan(150);
  });
});
