// The advert atlas's layout and copy (plans/T10-holograms.md section 6). Pure: no canvas is drawn.
import { describe, expect, it } from 'vitest';
import { ADS, adRect, TALL_ADS, WIDE_ADS } from '../../src/holo/atlas';
import { STATION_TABLE } from '../../src/contracts';

describe('atlas layout', () => {
  const rects = Array.from({ length: WIDE_ADS + TALL_ADS + 4 }, (_, i) => adRect(i));

  it('has the original layout: 16 wide 512 x 256, 8 tall 256 x 512, 4 strips 2048 x 128', () => {
    for (let i = 0; i < 28; i++) {
      const [, , w, h] = rects[i]!;
      expect([w, h]).toEqual(i < 16 ? [512, 256] : i < 24 ? [256, 512] : [2048, 128]);
    }
  });

  it('keeps every cell inside the 2048 canvas and no two cells overlap', () => {
    for (const [x, y, w, h] of rects) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(2048);
      expect(y + h).toBeLessThanOrEqual(2048);
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const [ax, ay, aw, ah] = rects[i]!, [bx, by, bw, bh] = rects[j]!;
        const overlap = ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah;
        expect(overlap, `cells ${i} and ${j}`).toBe(false);
      }
    }
  });

  it('covers the whole canvas (area adds up)', () => {
    expect(rects.reduce((a, [, , w, h]) => a + w * h, 0)).toBe(2048 * 2048);
  });
});

describe('atlas copy', () => {
  const ads = ADS.split('^');

  it('has one record per cell', () => {
    expect(ads.length).toBe(WIDE_ADS + TALL_ADS + 4);
  });

  it('is capitals, digits and punctuation only (AGENTS.md, Canvas 2D), with station fields filled from the contracts', () => {
    const st = STATION_TABLE.split('|').map((s) => s.split(','));
    ads.forEach((ad, i) => {
      for (const part of ad.split('~')) {
        const lines = part.replace(/%(\d)(\d)/g, (_, d: string, f: string) => st[+d]![+f]!).split('|');
        // Adverts lead with a header; '@' lines name motifs, not words.
        for (const l of i < 24 ? lines.slice(1) : lines) if (l[0] != '@') expect(l.slice(1), l).toMatch(/^[A-Z0-9 .,/%:+-]*$/);
      }
    });
  });

  it('gives each of the five stations a wide billboard, and every station advert but the first three a stand-in', () => {
    for (let d = 0; d < 5; d++) {
      const wide = ads.slice(0, WIDE_ADS).filter((a) => a.split('~')[0]!.includes(`%${d}1`));
      expect(wide.length, `station ${d}`).toBe(1);
      expect(wide[0]!.includes('~'), `station ${d} stand-in`).toBe(d >= 3);
    }
  });
});
