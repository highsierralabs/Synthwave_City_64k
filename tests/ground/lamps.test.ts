// The street-lamp layout (plans/T05-ground.md section 4) against the original's rule
// (src/layers/ground/layout.ts:143-168 at 9e8f90c: pairs facing across every road, the pole
// roadHalf + 0.9 m from the centre line, `spacing` apart from half a spacing past each crossing),
// and the invariants the shaders rely on.
import { describe, expect, it } from 'vitest';
import { AV_CORRIDOR, AV_ROAD, CELL, CELLS, ST_ROAD, TILE } from '../../src/contracts';
import { LAMP_COUNT, LAMP_SPACING, lampRecords } from '../../src/ground/lamps';

const recs = new Float32Array(4 * LAMP_COUNT);
const cellOf = new Uint16Array(LAMP_COUNT);
lampRecords(recs, cellOf);
const key = (x: number, z: number, dx: number, dz: number): string =>
  [x, z, dx, dz].map((v) => (Math.abs(v) < 1e-9 ? 0 : Math.round(v * 100) / 100)).join(',');

describe('lamp records', () => {
  it('are the original layout at Medium spacing (80 m), as a set', () => {
    // The original's buildLamps(80, TILE), transcribed: axis 0 is a road along x (fixed z).
    const want = new Set<string>();
    for (const axis of [0, 1]) {
      for (let line = 0; line < CELLS; line++) {
        const roadHalf = line % 4 === 0 ? AV_ROAD : ST_ROAD;
        for (const side of [-1, 1]) {
          const fixed = line * CELL + side * (roadHalf + 0.9);
          for (let k = 0; k < TILE / 80; k++) {
            const along = (k + 0.5) * 80;
            const x = axis === 0 ? along : fixed, z = axis === 0 ? fixed : along;
            // The tile wraps: the pole of line 0, side -1 is at -roadHalf - 0.9 == TILE - ...
            want.add(key((x + TILE) % TILE, (z + TILE) % TILE, axis === 0 ? 0 : -side, axis === 0 ? -side : 0));
          }
        }
      }
    }
    const got = new Set<string>();
    for (let i = 0; i < LAMP_COUNT; i++) got.add(key(recs[4 * i]!, recs[4 * i + 1]!, recs[4 * i + 2]!, recs[4 * i + 3]!));
    expect(LAMP_COUNT).toBe(12800);
    expect(got.size).toBe(12800);
    expect([...want].filter((k) => !got.has(k))).toEqual([]);
  });

  it('lie in the tile, in the cell they are listed under, facing their road across the curb', () => {
    for (let i = 0; i < LAMP_COUNT; i++) {
      const x = recs[4 * i]!, z = recs[4 * i + 1]!, dx = recs[4 * i + 2]!, dz = recs[4 * i + 3]!;
      expect(x >= 0 && x < TILE && z >= 0 && z < TILE).toBe(true);
      expect(cellOf[i]).toBe(Math.floor(z / CELL) * CELLS + Math.floor(x / CELL));
      expect(Math.hypot(dx, dz)).toBe(1);
      // The coordinate across the road, as the shader derives it: the line and the offset.
      const fixed = x * Math.abs(dx) + z * Math.abs(dz);
      const line = Math.floor(fixed / CELL + 0.5);
      const off = fixed - line * CELL;
      const roadHalf = line % 4 === 0 ? AV_ROAD : ST_ROAD;
      expect(Math.abs(Math.abs(off) - roadHalf - 0.9)).toBeLessThan(1e-3);
      // The direction points from the pole towards the centre line; the head (2.6 m) stays over
      // the carriageway, 1.7 m inside the curb.
      expect(Math.sign(off) * (dx + dz)).toBe(-1);
      expect(Math.abs(off + 2.6 * (dx + dz))).toBeCloseTo(roadHalf - 1.7, 3);
      // On High each record draws lamps 20 m either side along the road: none nearer a crossing line
      // than an avenue's building line (the original's layout puts some exactly on it).
      const along = x * Math.abs(dz) + z * Math.abs(dx);
      for (const s of [-20, 0, 20]) {
        const a = along + s, d = Math.abs(a - Math.round(a / CELL) * CELL);
        expect(d).toBeGreaterThanOrEqual(AV_CORRIDOR);
        // ... and in the same cell as the record (the visible list culls by that cell).
        expect(Math.floor(a / CELL)).toBe(Math.floor(along / CELL));
      }
    }
  });

  it('use spacings that divide the cell, so the lamp rows and the pools wrap with the tile', () => {
    for (const p of [LAMP_SPACING, LAMP_SPACING / 2, 10, 2, 8]) expect(CELL % p === 0 || TILE % p === 0).toBe(true);
    expect(CELL % LAMP_SPACING).toBe(0);
  });
});
