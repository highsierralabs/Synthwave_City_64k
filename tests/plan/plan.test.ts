// R2: the same seed gives the same city as the original (plans/T02-city-plan.md). Every stage of
// this build's plan is hashed and compared with tests/plan/golden.json, which
// tests/plan/make-golden.mjs made from the original's src/city at commit 9e8f90c.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as plan from '../../src/plan/index';
import { canonSites, STAGES, type Counts, type Stage } from './digest';
import { ourCounts, ourStages, siteList } from './ours';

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

// This build's extra billboards (architecture.md D-31, plans/T15-fidelity-pass.md M0): the
// operator asked for more than the original has. They come after the original's sites, which the
// golden above still proves bit for bit; these pin the extras to a digest of this build's own.
const EXTRA_DIGESTS: Record<string, string> = {
  1: '958828ded39347989887a4379d9986b1066d538aa64b2031bab944d7562f0ba9',
  7: 'ca99d02ea12f92aacd29ecb7e6bd9dea27eaae3bdabfb63de525ffedd6c219a5',
  1984: '50df135752280aff85bf954c03f4dd1e4065bff5605af7bb75f16ccbedd6ee8d',
  873145: '0f61dbc1957df830c09c23ed3d5d091acce5acc8dd9170979e577b83c97e5c59',
  2147483648: '3e33a396de7e076441727b7f5814d3c19577fcab3252c8c707c1667460ec7af8',
  4294967295: '5108c9fcb57aa659f6c63b23db7d07eb291665d7180b67c41c0fe8f3240399e0',
};

describe('extra billboards (D-31)', () => {
  for (const key of Object.keys(golden.seeds)) {
    const seed = Number(key);
    it(`seed ${seed}: follow the original's sites, are panels only, and match this build's digest`, () => {
      plan.buildPlan(seed);
      expect(plan.firstExtra).toBe(golden.seeds[key]!.counts.siteCount);
      const extras = siteList(plan.firstExtra, plan.siteCount);
      const panels = golden.seeds[key]!.counts.sitesByKind[0]!;
      // "A few more": between a sixth again and twice the original's panels in the whole tile
      // (the views the tour sees most are the canyons, where they are hung; T15 counts those).
      expect(extras.length).toBeGreaterThan(panels / 6);
      expect(extras.length).toBeLessThan(panels);
      for (const s of extras) expect(s.kind).toBe(0); // K_HOLO_PANEL
      expect(sha256(canonSites(extras))).toBe(EXTRA_DIGESTS[key]);
    });
  }

  // Nothing in the plan keeps an extra off another panel (panelClear tests buildings only): the
  // orchestrator accepted that a few extras per seed cut through a corner roof billboard, as up to
  // 7 of the original's own panels per seed meet another (plans/T02-city-plan.md, Decision log).
  // So this pins where they hang, that they never meet a mid-street panel (the original's banners
  // or each other), and that at most 3 per seed meet any panel at all (T15 measured 0 to 3).
  it.each(Object.keys(golden.seeds))('seed %s: hang mid-street a quarter block from the crossing, off every street panel', (key) => {
    plan.buildPlan(Number(key));
    expect(plan.siteCount).toBeGreaterThan(plan.firstExtra);
    const all = siteList(0, plan.siteCount);
    // On a cell line in one axis, off the cell lines in the other: a banner or an extra.
    const onStreet = (p: (typeof all)[number]): boolean => (p.x % 160 === 0) !== (p.z % 160 === 0);
    const met: string[] = [];
    for (let i = plan.firstExtra; i < plan.siteCount; i++) {
      const s = all[i]!;
      // On a cell line in one axis, 40 m past a cell line in the other.
      const onX = s.x % 160 === 0, onZ = s.z % 160 === 0;
      expect(onX !== onZ).toBe(true);
      expect((onX ? s.z : s.x) % 160).toBe(40);
      for (let j = 0; j < plan.siteCount; j++) {
        const t = all[j]!;
        if (j === i || t.kind !== 0) continue;
        let dx = Math.abs(s.x - t.x), dz = Math.abs(s.z - t.z);
        dx = Math.min(dx, 6400 - dx);
        dz = Math.min(dz, 6400 - dz);
        // Each panel as the slab panelClear tests (its width along x when it faces +-z, 2.5 m
        // thick otherwise).
        const hx = (p: typeof s): number => Math.abs(Math.sin(p.yaw)) < 0.5 ? p.w / 2 + 1 : 2.5;
        const hz = (p: typeof s): number => Math.abs(Math.sin(p.yaw)) < 0.5 ? 2.5 : p.w / 2 + 1;
        const meet = dx < hx(s) + hx(t) && dz < hz(s) + hz(t) && Math.abs(s.y - t.y) < (s.h + t.h) / 2 + 2;
        if (!meet) continue;
        met.push(`extra ${i} at ${s.x},${s.y},${s.z} meets panel ${j} (w ${t.w}) at ${t.x},${t.y},${t.z}`);
        expect(onStreet(t)).toBe(false);
      }
    }
    if (met.length) console.log(`seed ${key}: ${met.join('; ')}`);
    expect(met.length).toBeLessThanOrEqual(3);
  });
});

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
