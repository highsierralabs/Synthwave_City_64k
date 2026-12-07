// The probe: T00's test scene for the engine (plans/T00-foundation.md M2, M4). Not shipped. Owner: T00.
//
// A synthetic plan of about 17,000 boxes over the 40 x 40 cells (count, size and height from
// hashes; taller towards the tile's centre), drawn through the engine's instance store and visible
// lists: the near part of the list with window grids, the rest with the FAR program, the mirror
// pass with the FAR program over the whole list. Plus a flat sky at the far plane and a mirror
// floor, so fog, the mirror pass and the tiers can be seen.
//   ?probe=whole-list    draw every record from the engine's static order instead of the list
import { addLayer, addSet, cellTop, drawSet, setCount, setNear } from '../../../src/engine';
import { gl, OPAQUE, prog, SKY, state, tri, TWO_SIDED } from '../../../src/gl';
import { CELL, CELLS, O_BUILD, O_GROUND, O_SKY } from '../../../src/contracts';
import { hashInts, hashUnit } from '../../../src/rand';
import src from './probe.glsl';

/** Boxes of the probe, 8 floats each: centre x, base y, centre z, size x; size y, size z, palette, seed. */
export let probeBoxes = new Float32Array(0);
export let probeCount = 0;

export function init(): void {
  const recs: number[] = [];
  const cellOf: number[] = [];
  for (let cz = 0; cz < CELLS; cz++) {
    for (let cx = 0; cx < CELLS; cx++) {
      const cell = cz * CELLS + cx;
      const d = Math.hypot(cx - 19.5, cz - 19.5) / 20;
      const n = 6 + (hashInts(cx, cz, 1) % 10);
      let top = 0;
      for (let i = 0; i < n; i++) {
        const h = (k: number): number => hashUnit(cx, cz, i, k);
        const sx = 10 + 22 * h(1), sz = 10 + 22 * h(2);
        // Inside the block: the corridor of an avenue is 20 m, so keep 22 m clear of each line.
        const x = cx * CELL + 22 + sx / 2 + (CELL - 44 - sx) * h(3);
        const z = cz * CELL + 22 + sz / 2 + (CELL - 44 - sz) * h(4);
        const sy = 8 + (d < 0.35 ? 320 : d < 0.7 ? 120 : 45) * h(5) ** 2;
        recs.push(x, 0, z, sx, sy, sz, hashInts(cx, cz, i, 6) % 8, hashInts(cx, cz, i, 7) % 4096);
        cellOf.push(cell);
        top = Math.max(top, sy);
      }
      // Raise the cell's height, never lower it: mounted with the real layers (verify's default
      // `probe,all`), a lower synthetic height culled real towers that stand in view (seen
      // 2026-12-06: culled against whole differed by up to 229 levels in seven views).
      cellTop[cell] = Math.max(cellTop[cell]!, top);
    }
  }
  probeBoxes = new Float32Array(recs);
  probeCount = cellOf.length;
  const set = addSet(probeBoxes, 2, new Uint16Array(cellOf), 600);
  const near = prog(src);
  const far = prog(src, '#define FAR\n');
  const sky = prog(src, '#define SKYPASS\n');
  const floor = prog(src, '#define FLOOR\n');
  addLayer(O_BUILD, (pass) => {
    state(OPAQUE);
    const n = setNear(set), c = setCount(set);
    if (pass) {
      gl.useProgram(far);
      drawSet(set, 36, 0, c);
      return;
    }
    gl.useProgram(near);
    drawSet(set, 36, 0, n);
    gl.useProgram(far);
    drawSet(set, 36, n, c - n);
  }, 1);
  addLayer(O_GROUND, () => {
    gl.useProgram(floor);
    state(TWO_SIDED);
    tri();
  });
  addLayer(O_SKY, () => {
    gl.useProgram(sky);
    state(SKY);
    tri();
  }, 1);
}
