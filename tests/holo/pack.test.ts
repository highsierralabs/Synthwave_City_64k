// The hologram records (plans/T10-holograms.md section 6): partner inks, ad assignment, keep keys,
// wipe laps, ticker strips, and the shaders' atlas formulas against the atlas layout. Pure: the
// .glsl files are read as text, never imported.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { adRect } from '../../src/holo/atlas';
import { cells, PARTNERS, pack, recs } from '../../src/holo/pack';
import * as plan from '../../src/plan/index';
import { hashUnit } from '../../src/rand';
import { CELLS, K_HOLO_PANEL, K_TICKER, SI_N } from '../../src/contracts';

// The original's table, src/layers/holograms/pack.ts lines 8-17, typed in here as data.
const ORIGINAL_PARTNERS = [[1, 4, 2], [0, 2, 3], [1, 3, 0], [0, 4, 1], [0, 3, 1], [2, 1, 4], [4, 3, 1], [1, 0, 2]];

let panels: number[][] = [];
let tickers: number[][] = [];
let panelSites: number[] = [];

beforeAll(() => {
  plan.buildPlan(1984);
  // pack() appends to its module arrays: called once here.
  pack(plan.sites, plan.siteCount, new Float32Array(CELLS * CELLS));
  const split = (r: number[], n: number): number[][] => Array.from({ length: r.length / n }, (_, i) => r.slice(i * n, i * n + n));
  panels = split(recs[0]!, 16);
  tickers = split(recs[1]!, 12);
  for (let i = 0; i < plan.siteCount; i++) if (plan.sites[i * SI_N] == K_HOLO_PANEL) panelSites.push(i);
});

describe('hologram records', () => {
  it('has the original partner inks', () => {
    for (let c = 0; c < 8; c++) for (let p = 0; p < 3; p++) expect(+PARTNERS[c * 3 + p]!, `colour ${c} pick ${p}`).toBe(ORIGINAL_PARTNERS[c]![p]);
  });

  it('packs every panel and ticker of seed 1984, in site order, with their cells', () => {
    let nt = 0;
    for (let i = 0; i < plan.siteCount; i++) if (plan.sites[i * SI_N] == K_TICKER) nt++;
    expect(panels.length).toBe(panelSites.length);
    // The original's 1,000 panels and this build's 594 extra billboards (architecture.md D-31).
    expect(panels.length).toBe(1594);
    expect(tickers.length).toBe(nt);
    expect(cells[0]!.length).toBe(panels.length);
    panels.forEach((r, n) => {
      const o = panelSites[n]! * SI_N;
      expect(r.slice(0, 3)).toEqual([plan.sites[o + 1], plan.sites[o + 2], plan.sites[o + 3]]);
      expect(cells[0]![n]).toBeLessThan(CELLS * CELLS);
      expect(cells[0]![n]).toBeGreaterThanOrEqual(0);
    });
  });

  it('shows every ad: round robin per shape, the second ad another of the same shape', () => {
    const seen = new Set<number>();
    for (const r of panels) {
      const tall = r[4]! < r[5]!, a = r[12]!, b = r[13]!;
      expect(a, 'shape of ad A').toBeGreaterThanOrEqual(tall ? 16 : 0);
      expect(a).toBeLessThan(tall ? 24 : 16);
      expect(b >= 16, 'ad B has ad A\'s shape').toBe(tall);
      expect(b).not.toBe(a);
      seen.add(a);
    }
    expect(seen.size).toBe(24);
  });

  it('keeps big panels at every tier and gives the rest a key in [0, 1)', () => {
    panels.forEach((r, n) => expect(r[7], 'panel ' + n).toBe(r[4]! >= 80 ? 0 : hashUnit(panelSites[n]!, 0x51a7)));
  });

  it('switches about 55% of panels, each in a whole number of laps for a 20 to 40 s cycle', () => {
    let switching = 0;
    for (const r of panels) {
      const laps = r[10]!;
      expect(Number.isInteger(laps)).toBe(true);
      if (laps) {
        switching++;
        expect(4096 / laps).toBeGreaterThanOrEqual(19.9);
        expect(4096 / laps).toBeLessThanOrEqual(40.1);
      }
      expect([0, 1, 2, 3]).toContain(r[11]);
    }
    expect(switching / panels.length).toBeGreaterThan(0.45);
    expect(switching / panels.length).toBeLessThan(0.65);
  });

  it('scrolls tickers in whole laps with whole strip repeats', () => {
    for (const r of tickers) {
      expect(Number.isInteger(r[10]) && r[10]! >= 1).toBe(true);
      expect(Number.isInteger(r[11]) && r[11]! >= 1).toBe(true);
    }
  });
});

describe('the shaders\' atlas formulas', () => {
  const panel = readFileSync('src/holo/panel.glsl', 'utf8');
  const ticker = readFileSync('src/holo/ticker.glsl', 'utf8');

  it('panel.glsl adRect is the atlas layout pulled in one unit (v = 0 at the canvas top)', () => {
    // The shader's text, and the same formula in JavaScript.
    expect(panel).toContain('return ((a < 16.0 ? vec4(mod(a, 4.0) * 2.0, floor(a / 4.0), 2.0, 1.0) * 256.0 : vec4(a * 256.0 - 4096.0, 1024.0, 256.0, 512.0)) + vec4(1.0, 1.0, -2.0, -2.0)) / 2048.0;');
    for (let a = 0; a < 24; a++) {
      const r = a < 16 ? [a % 4 * 2, Math.floor(a / 4), 2, 1].map((v) => v * 256) : [a * 256 - 4096, 1024, 256, 512];
      const [x, y, w, h] = adRect(a);
      expect(r, `ad ${a}`).toEqual([x, y, w, h]);
    }
  });

  it('ticker.glsl picks strip id mod 4, 2 units inside its top', () => {
    expect(ticker).toContain('vV = float(1538 + (int(ID) & 3) * 128) / 2048.0;');
    for (let id = 0; id < 8; id++) expect(1538 + (id & 3) * 128).toBe(adRect(24 + id % 4)[1] + 2);
  });
});
