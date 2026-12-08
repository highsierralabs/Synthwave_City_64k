// The hologram records (plans/T10-holograms.md section 4): the original's packer
// (src/layers/holograms/pack.ts) as at density 1, in the flat style. Owner: T10. Pure: imports no GL
// and no .glsl, so tests/holo/pack.test.ts loads it.
//
// One list per set, in site order: 0 panels (holoPanel sites, 4 texels a record), 1 tickers (ticker
// sites, 3 texels), 2 wire solids (holoObject sites, 3 texels). The shaders drop a record whose
// keep key (hashUnit(site index, 0x51a7); 0 for panels 80 m and wider) is not under the tier's
// density, so tiers change live and a lower tier keeps a subset of a higher one. Record layouts are
// in panel.glsl, ticker.glsl and wire.glsl.
import { CELL, CELLS, K_HOLO_OBJECT, K_HOLO_PANEL, K_TICKER, SI_N } from '../contracts';
import { FEAT_HOLO_TICKERS, FEAT_HOLO_WIRES, FEAT_STATIONS5 } from '../features';
import { hashInts, hashUnit } from '../rand';

// FEAT_HOLO_TICKERS: HOLO-14, the ticker rings round the megatowers. FEAT_HOLO_WIRES: HOLO-12, the
// wire holograms over the plazas (wire.ts, wire.glsl), with HOLO-13's inner glow.

/** Wide adverts in the round robin. With three stations on air the sixteenth wide cell holds the
 *  Easter egg (atlas.ts), which is on show once: on the first wide panel that is 80 m or wider, so
 *  that every tier keeps it, and whose middle is 150 m up or more, clear of the plaza's wire solid.
 *  It never wipes to another advert. A city with no such panel has no egg: seeds 1 to 1,500 all have
 *  one (at 200 m two of them had none). With five stations on air there is no egg: the two more
 *  billboards take the two cells and all sixteen are in the round robin. */
const ROBIN = FEAT_STATIONS5 ? 16 : 15;

/** The original's partner inks (pack.ts PARTNERS): three per palette index. */
export const PARTNERS = '142023130041031214431102';

/** Per set: the records, the cell of each, how far its geometry reaches beyond its cell and above
 *  the cell's tallest roof. */
export const recs: number[][] = [[], [], []];
export const cells: number[][] = [[], [], []];
export const reach = [0, 0, 0];
export const top = [0, 0, 0];

/** Packs the plan's sites (SI_N floats each); `roofs` is the engine's cellTop. */
export function pack(sites: Float32Array, siteCount: number, roofs: Float32Array): void {
  const ord = [0, 0, 0];
  let wide = 0, tall = 0, egg = 0;
  for (let i = 0; i < siteCount; i++) {
    const o = i * SI_N, kind = sites[o]!, j = kind == K_HOLO_PANEL ? 0 : kind == K_TICKER && FEAT_HOLO_TICKERS ? 1 : kind == K_HOLO_OBJECT && FEAT_HOLO_WIRES ? 2 : -1;
    if (j < 0) continue;
    const x = sites[o + 1]!, y = sites[o + 2]!, z = sites[o + 3]!, w = sites[o + 4]!, h = sites[o + 5]!, d = sites[o + 6]!, ink = sites[o + 8]!, seed = sites[o + 9]!;
    const n = ord[j]!++, k = hashInts(n, Math.floor(seed * 65536)), r = recs[j]!, cell = (z / CELL | 0) * CELLS + (x / CELL | 0);
    cells[j]!.push(cell);
    // A wire solid (radius w, h 0) reaches 1.9 radii with its glow, 1.6 m more when it bobs.
    reach[j] = Math.max(reach[j]!, j > 1 ? 2 * w : j ? w + d : w / 2);
    top[j] = Math.max(top[j]!, y + (j > 1 ? 2 * w : h) - roofs[cell]!);
    // Texels 0 and 1 and the inks are common: a panel's third size is its yaw, a ticker's its depth.
    r.push(x, y, z, seed, w, h, sites[o + 7 - j]!, w < 80 || j ? hashUnit(i, 0x51a7) : 0, ink, +PARTNERS[ink * 3 + (j & 1 ? k : k >>> 4) % 3]!);
    // A wire solid: its direction of turn and its shape, cycled by its place among the wire sites.
    if (j > 1) r.push(k & 1 ? 1 : -1, n % 6);
    else if (j) {
      // A ticker: its strip repeated a whole number of times round the ring, scrolling about 11 m/s in
      // whole laps of the loop.
      const p = 4 * (w + d);
      r.push(Math.max(1, Math.round(p / (h * 16))), Math.max(1, Math.round(11 * 4096 / p)));
    } else {
      // Round robin per shape in site order, so every ad is on show; the second ad is another of the
      // same shape in the round robin. 55% of panels switch ads; an A-B-A cycle takes 20 to 40 s and divides the loop.
      const t = w < h, g = t ? 8 : ROBIN, a = t ? tall++ % 8 : ROBIN > 15 || w < 80 || y < 150 || egg++ ? wide++ % ROBIN : 15, off = t ? 16 : 0;
      r.push(a < ROBIN && (k >>> 8) % 100 < 55 ? Math.round(4096 / (20 + (k >>> 16) % 2000 / 100)) : 0, (k >>> 12) % 4, a + off, (a + 1 + k % (g - 1)) % g + off, 0, 0);
    }
  }
}
