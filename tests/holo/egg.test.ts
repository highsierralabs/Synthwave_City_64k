// The one advert that is on show once (plans/T10-holograms.md, the Easter egg), as the release is
// switched: three stations on air, so two stand-in adverts fill the sixteen wide cells, and the one
// in the last wide cell is the egg. The other hologram tests run with every switch on
// (vitest.config.mjs), where all sixteen wide cells are in the round robin (pack.test.ts).
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/features', async (original) => ({ ...(await original<typeof import('../../src/features')>()), FEAT_STATIONS5: false }));

import { ADS, WIDE_ADS } from '../../src/holo/atlas';
import { pack, recs } from '../../src/holo/pack';
import * as plan from '../../src/plan/index';
import { CELLS, K_HOLO_PANEL, SI_N, STATION_TABLE } from '../../src/contracts';

const EGG = WIDE_ADS - 1;
// 646 and 662: the two cities of seeds 1 to 1,500 whose large panels are all under 200 m. 6: its
// first large panel 150 m up is at 156 m, so a higher rule names another.
const SEEDS = [1984, 7, 42, 1234, 99999, 646, 662, 6];
const cities: number[][][] = [];
/** Per city: which panel (its place among the panels, in site order) the rule names, worked out
 *  here from the plan's sites: the first that is wider than tall, 80 m or wider, its middle 150 m
 *  up or more. */
const expected: number[] = [];

beforeAll(() => {
  // pack() appends to its module arrays: each city's panels are the records added by its call.
  let from = 0;
  for (const seed of SEEDS) {
    plan.buildPlan(seed);
    pack(plan.sites, plan.siteCount, new Float32Array(CELLS * CELLS));
    const r = recs[0]!.slice(from);
    from = recs[0]!.length;
    cities.push(Array.from({ length: r.length / 16 }, (_, i) => r.slice(i * 16, i * 16 + 16)));
    let n = 0, first = -1;
    for (let i = 0; i < plan.siteCount; i++) {
      const o = i * SI_N;
      if (plan.sites[o] != K_HOLO_PANEL) continue;
      const y = plan.sites[o + 2]!, w = plan.sites[o + 4]!, h = plan.sites[o + 5]!;
      if (first < 0 && w >= h && w >= 80 && y >= 150) first = n;
      n++;
    }
    expected.push(first);
  }
});

describe('the Easter egg', () => {
  const ads = ADS.split('^');

  it('is the advert in the last wide cell, and its name is nowhere else in the copy', () => {
    expect(ads.length).toBe(28);
    expect(ads[EGG]).toBe('L1b|WCLAUDE|sBUILT THIS CITY');
    expect(ADS.split('CLAUDE').length).toBe(2);
  });

  it('leaves the three stations on air their billboards and ships no copy for the other two', () => {
    const wide = ads.slice(0, WIDE_ADS);
    for (let d = 0; d < 5; d++) expect(wide.filter((a) => a.includes(`%${d}1`)).length, `station ${d}`).toBe(d < 3 ? 1 : 0);
    expect(ADS).not.toMatch(/%[34]/);
    expect(ADS).not.toContain('~');
    // The other stand-in, in the fourth station's cell.
    expect(ads[5]).toMatch(/^R1K\|WKIRO\|sNOODLE BAR/);
  });

  it('is capitals, digits and punctuation only, as the rest of the copy is, and no record or line is empty', () => {
    const st = STATION_TABLE.split('|').map((s) => s.split(','));
    ads.forEach((ad, i) => {
      const lines = ad.replace(/%(\d)(\d)/g, (_, d: string, f: string) => st[+d]![+f]!).split('|');
      if (i < 24) expect(lines[0], `advert ${i}`).toMatch(/^[LRBN][0-2][A-Za-z]*$/);
      expect(lines.length, `record ${i}`).toBeGreaterThanOrEqual(i < 24 ? 2 : 1);
      for (const l of i < 24 ? lines.slice(1) : lines) {
        expect(l.length, `record ${i}`).toBeGreaterThan(0);
        if (l[0] != '@') expect(l.slice(1), l).toMatch(/^[A-Z0-9 .,/%:+-]*$/);
      }
    });
  });

  it('is on exactly one panel of a city: the first wide one 80 m or wider and 150 m up, which every tier keeps and which never wipes', () => {
    cities.forEach((panels, c) => {
      const on = panels.flatMap((r, n) => (r[12] == EGG ? [n] : []));
      expect(expected[c], `seed ${SEEDS[c]} has a panel the rule names`).toBeGreaterThanOrEqual(0);
      expect(on, `seed ${SEEDS[c]}`).toEqual([expected[c]]);
      const r = panels[on[0]!]!;
      // 80 m and wider: keep key 0, under every tier's density.
      expect(r[7]).toBe(0);
      expect(r[10], 'wipe laps').toBe(0);
    });
  });

  it('keeps to the rule at its edges: 150 m is in, just under is out, and a city with no such panel has no egg', () => {
    // Hand-made sites: wide panels 80 x 40 m (the narrowest the rule takes) at (x, y, 80), then one
    // 79 m wide and one taller than wide, both high up.
    const city = (...ys: number[]): number[] => {
      const rows = [...ys.map((y, i) => [K_HOLO_PANEL, 400 + 200 * i, y, 80, 80, 40, 0, 0, 1, 0.25, 0, 0]),
        [K_HOLO_PANEL, 3000, 300, 80, 79, 40, 0, 0, 1, 0.5, 0, 0], [K_HOLO_PANEL, 3200, 300, 80, 90, 120, 0, 0, 1, 0.75, 0, 0]];
      const from = recs[0]!.length;
      pack(new Float32Array(rows.flat()), rows.length, new Float32Array(CELLS * CELLS));
      const r = recs[0]!.slice(from);
      return Array.from({ length: rows.length }, (_, i) => r[i * 16 + 12]!);
    };
    const eggs = (ads: number[]): number[] => ads.flatMap((a, n) => (a == EGG ? [n] : []));
    expect(eggs(city(149.5, 150, 400))).toEqual([1]);
    expect(eggs(city(60, 149.5))).toEqual([]);
    // With no egg the wide panels still go round the other fifteen, and the tall one is tall.
    expect(city(60, 149.5)).toEqual([0, 1, 2, 16]);
  });

  it('is no panel\'s second advert, and the other adverts are all still on show: wide 0 to 14, tall 16 to 23', () => {
    for (const panels of cities) {
      const seen = new Set<number>();
      for (const r of panels) {
        const tall = r[4]! < r[5]!, a = r[12]!, b = r[13]!;
        expect(Number.isInteger(a) && a >= (tall ? 16 : 0) && a < (tall ? 24 : 16), `ad A ${a}`).toBe(true);
        expect(Number.isInteger(b) && b >= (tall ? 16 : 0) && b < (tall ? 24 : EGG), `ad B ${b}`).toBe(true);
        expect(b).not.toBe(a);
        seen.add(a);
      }
      expect([...seen].sort((p, q) => p - q)).toEqual(Array.from({ length: 24 }, (_, i) => i));
    }
  });
});
