// The hologram records (plans/T10-holograms.md section 4): the original's packer
// (src/layers/holograms/pack.ts) as at density 1, in the flat style. Owner: T10. Pure: imports no GL
// and no .glsl, so tests/holo/pack.test.ts loads it.
//
// One list per set, in site order: 0 panels (holoPanel sites, 4 texels a record), 1 tickers (ticker
// sites, 3 texels). The shaders drop a record whose keep key (hashUnit(site index, 0x51a7); 0 for
// panels 80 m and wider) is not under the tier's density, so tiers change live and a lower tier
// keeps a subset of a higher one. Record layouts are in panel.glsl and ticker.glsl.
import { CELL, CELLS, K_HOLO_PANEL, K_TICKER, SI_N } from '../contracts';
import { hashInts, hashUnit } from '../rand';

/** HOLO-14, the ticker rings round the megatowers. A local switch, named as it should be in
 *  src/features.ts (plan section 11). */
export const FEAT_HOLO_TICKERS = true;

/** The original's partner inks (pack.ts PARTNERS): three per palette index. */
export const PARTNERS = '142023130041031214431102';

/** Per set: the records, the cell of each, how far its geometry reaches beyond its cell and above
 *  the cell's tallest roof. */
export const recs: number[][] = [[], []];
export const cells: number[][] = [[], []];
export const reach = [0, 0];
export const top = [0, 0];

/** Packs the plan's sites (SI_N floats each); `roofs` is the engine's cellTop. */
export function pack(sites: Float32Array, siteCount: number, roofs: Float32Array): void {
  const ord = [0, 0];
  let wide = 0, tall = 0;
  for (let i = 0; i < siteCount; i++) {
    const o = i * SI_N, kind = sites[o]!, j = kind == K_HOLO_PANEL ? 0 : kind == K_TICKER && FEAT_HOLO_TICKERS ? 1 : -1;
    if (j < 0) continue;
    const x = sites[o + 1]!, y = sites[o + 2]!, z = sites[o + 3]!, w = sites[o + 4]!, h = sites[o + 5]!, d = sites[o + 6]!, ink = sites[o + 8]!, seed = sites[o + 9]!;
    const k = hashInts(ord[j]!++, Math.floor(seed * 65536)), r = recs[j]!, cell = (z / CELL | 0) * CELLS + (x / CELL | 0);
    cells[j]!.push(cell);
    reach[j] = Math.max(reach[j]!, j ? w + d : w / 2);
    top[j] = Math.max(top[j]!, y + h - roofs[cell]!);
    // Texels 0 and 1 and the inks are common: a panel's third size is its yaw, a ticker's its depth.
    r.push(x, y, z, seed, w, h, sites[o + 7 - j]!, w < 80 || j ? hashUnit(i, 0x51a7) : 0, ink, +PARTNERS[ink * 3 + (j ? k : k >>> 4) % 3]!);
    if (j) {
      // A ticker: its strip repeated a whole number of times round the ring, scrolling about 11 m/s in
      // whole laps of the loop.
      const p = 4 * (w + d);
      r.push(Math.max(1, Math.round(p / (h * 16))), Math.max(1, Math.round(11 * 4096 / p)));
    } else {
      // Round robin per shape in site order, so every ad is on show; the second ad is another of the
      // same shape. 55% of panels switch ads; an A-B-A cycle takes 20 to 40 s and divides the loop.
      const t = w < h, g = t ? 8 : 16, a = t ? tall++ % 8 : wide++ % 16, off = t ? 16 : 0;
      r.push((k >>> 8) % 100 < 55 ? Math.round(4096 / (20 + (k >>> 16) % 2000 / 100)) : 0, (k >>> 12) % 4, a + off, (a + 1 + k % (g - 1)) % g + off, 0, 0);
    }
  }
}
