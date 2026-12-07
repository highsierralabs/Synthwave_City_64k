// R2: the same seed gives the same city as the original (plans/T02-city-plan.md). Every stage of
// this build's plan is hashed and compared with tests/plan/golden.json, which
// tests/plan/make-golden.mjs made from the original's src/city at commit 9e8f90c.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as plan from '../../src/plan/index';
import { STAGES, type Counts, type Stage } from './digest';
import { ourCounts, ourStages } from './ours';

interface Golden {
  commit: string;
  files: Record<string, string>;
  seeds: Record<string, { counts: Counts; digests: Record<Stage, string> }>;
}
const golden = JSON.parse(readFileSync(join(__dirname, 'golden.json'), 'utf8')) as Golden;
const sha256 = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

describe('golden', () => {
  it('was made from the pinned commit, for six seeds', () => {
    expect(golden.commit.startsWith('9e8f90c')).toBe(true);
    expect(Object.keys(golden.files).length).toBe(10);
    expect(Object.keys(golden.seeds).length).toBe(6);
  });
});

for (const key of Object.keys(golden.seeds)) {
  const seed = Number(key);
  const want = golden.seeds[key]!;
  describe(`seed ${seed}`, () => {
    let got: Record<Stage, string> | null = null;
    let counts: Counts | null = null;
    const stages = (): Record<Stage, string> => {
      if (!got) {
        const bytes = ourStages(seed);
        counts = ourCounts();
        got = Object.fromEntries(STAGES.map((s) => [s, sha256(bytes[s])])) as Record<Stage, string>;
      }
      return got;
    };
    for (const stage of STAGES) {
      it(`${stage}`, () => {
        expect(stages()[stage]).toBe(want.digests[stage]);
      });
    }
    it('counts', () => {
      stages();
      expect(counts).toEqual(want.counts);
    });
  });
}

describe('plan', () => {
  it('is deterministic: the same seed twice gives the same bytes', () => {
    plan.buildPlan(1984);
    const a = plan.boxes.slice(), s = plan.sites.slice(), c = plan.cells.slice();
    plan.buildPlan(7);
    plan.buildPlan(1984);
    expect(Buffer.from(plan.boxes.buffer).equals(Buffer.from(a.buffer))).toBe(true);
    expect(Buffer.from(plan.sites.buffer).equals(Buffer.from(s.buffer))).toBe(true);
    expect(Buffer.from(plan.cells.buffer).equals(Buffer.from(c.buffer))).toBe(true);
  });

  it('siteData holds the sites in float64 and rounds to sites (T09 section 11)', () => {
    plan.buildPlan(1984);
    expect(plan.siteCount).toBeGreaterThan(0);
    expect(plan.siteData.length).toBe(plan.siteCount * 12);
    expect(Buffer.from(new Float32Array(plan.siteData).buffer).equals(Buffer.from(plan.sites.buffer))).toBe(true);
    // The seeds keep the bits a float32 loses: at least one value is not a float32.
    expect(plan.siteData.some((v) => Math.fround(v) !== v)).toBe(true);
  });

  it('boxCell is the cell of every box centre', () => {
    plan.buildPlan(1984);
    expect(plan.boxCell.length).toBe(plan.boxCount);
    for (let b = 0; b < plan.boxCount; b++) {
      const cx = Math.floor(plan.boxes[b * 12]! / 160), cz = Math.floor(plan.boxes[b * 12 + 2]! / 160);
      expect(plan.boxCell[b]).toBe(cz * 40 + cx);
    }
  });

  it('src/plan reads no clock and no Math.random', () => {
    const dir = join(__dirname, '..', '..', 'src', 'plan');
    for (const f of readdirSync(dir)) {
      const text = readFileSync(join(dir, f), 'utf8');
      expect(/Math\.random|Date|performance/.test(text)).toBe(false);
    }
  });

  it('prints the build time and the query cost (not asserted)', () => {
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      plan.buildPlan(1984);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const v = new Float64Array(3);
    let t0 = performance.now();
    let sink = 0;
    for (let k = 0; k < 20480; k++) sink += plan.heightAt((k * 977) % 6400, (k * 1531) % 6400);
    const hq = ((performance.now() - t0) / 20480) * 1e3;
    t0 = performance.now();
    for (let k = 0; k < 20480; k++) {
      v[0] = (k * 977) % 6400;
      v[1] = (k * 7) % 300;
      v[2] = (k * 1531) % 6400;
      if (plan.collide(v, 2)) sink++;
    }
    const cq = ((performance.now() - t0) / 20480) * 1e3;
    console.log(`buildPlan(1984) median of 5: ${times[2]!.toFixed(1)} ms (min ${times[0]!.toFixed(1)}); heightAt ${hq.toFixed(2)} us; collide ${cq.toFixed(2)} us (${sink > 0})`);
    expect(times.length).toBe(5);
  });
});
