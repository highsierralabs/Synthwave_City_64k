// The street-lamp layout (plans/T05-ground.md, section 4), as numbers only, so it is unit-tested
// without GL (tests/ground). Owner: T05.
import { AV_ROAD, AVENUE_EVERY, CELL, CELLS, ST_ROAD, TILE } from '../contracts';

/** Lamp spacing at Medium and Low (High draws two lamps per record, 20 m either side). */
export const LAMP_SPACING = 80;
/** Records in the lamp set: two road axes, every grid line, both sides, TILE / LAMP_SPACING each. */
export const LAMP_COUNT = 4 * CELLS * TILE / LAMP_SPACING;

/** Fills the lamp records (x, z of the pole base, unit direction to the road centre x, z) and the
 *  cell of each, by road axis (0: the road runs along x), grid line, side and position along the
 *  road. The original's layout.ts buildLamps: pairs facing across every road, the pole 0.9 m behind
 *  the curb, the first lamp half a spacing from the crossing. */
export function lampRecords(recs: Float32Array, cellOf: Uint16Array): void {
  let n = 0;
  for (let axis = 0; axis < 2; axis++) {
    for (let line = 0; line < CELLS; line++) {
      for (let side = -1; side < 2; side += 2) {
        const fixed = (line * CELL + side * ((line % AVENUE_EVERY ? ST_ROAD : AV_ROAD) + 0.9) + TILE) % TILE;
        for (let along = LAMP_SPACING / 2; along < TILE; along += LAMP_SPACING) {
          const x = axis ? fixed : along, z = axis ? along : fixed;
          recs[4 * n] = x;
          recs[4 * n + 1] = z;
          recs[4 * n + 2] = -side * axis;
          recs[4 * n + 3] = side * (axis - 1);
          cellOf[n++] = Math.floor(z / CELL) * CELLS + Math.floor(x / CELL);
        }
      }
    }
  }
}
