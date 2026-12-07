// The wire holograms (plans/T10-holograms.md section 6): the mesh's vertex counts, that a quad's
// diagonal is never drawn except on the twisted (icosahedral) lathes, whole laps, the shader's
// stride, and the wire records. Pure: wire.glsl is read as text, never imported.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { WIRE_STRIDE, wireMesh } from '../../src/holo/wire';
import { cells, PARTNERS, pack, recs } from '../../src/holo/pack';
import * as plan from '../../src/plan/index';
import { hashInts, hashUnit } from '../../src/rand';
import { CELLS, K_HOLO_OBJECT, SI_N } from '../../src/contracts';

const mesh = wireMesh();
/** Floats of vertex v: 0..2 position, 3 ink, 4..6 grid coordinates, 7 tilt, 8 spin, 9 precession. */
const vert = (v: number): number[] => Array.from(mesh.subarray(v * 12, v * 12 + 10));
const used = (v: number): boolean => mesh[v * 12 + 3] !== 0;
const whole = (x: number): boolean => Math.abs(x - Math.round(x)) < 1e-6;

describe('the wire mesh', () => {
  it('fits each shape in its stride, used vertices first, whole triangles', () => {
    const counts: number[] = [];
    for (let s = 0; s < 6; s++) {
      let n = 0;
      while (n < WIRE_STRIDE && used(s * WIRE_STRIDE + n)) n++;
      for (let k = n; k < WIRE_STRIDE; k++) expect(used(s * WIRE_STRIDE + k), `shape ${s} vertex ${k}`).toBe(false);
      counts.push(n);
    }
    // Icosphere, torus, globe, pyramid, ring stack, gyroscope (plan section 5 M4: under 4,500 together).
    expect(counts).toEqual([390, 720, 720, 192, 720, 738]);
    expect(counts.every((n) => n % 3 === 0)).toBe(true);
    expect(counts.reduce((a, b) => a + b)).toBeLessThan(4500);
    expect(WIRE_STRIDE % 6).toBe(0);
  });

  it('never draws a quad diagonal, except the icosahedra\'s twisted bands', () => {
    let diagonals = 0, drawnDiagonals = 0;
    for (let s = 0; s < 6; s++) {
      for (let t = 0; t < WIRE_STRIDE; t += 3) {
        const v = s * WIRE_STRIDE + t;
        if (!used(v)) break;
        const tri = [vert(v), vert(v + 1), vert(v + 2)];
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
          const p = tri[a]!, q = tri[b]!;
          // A line is drawn along an edge where one grid coordinate is the same whole number at both ends.
          const drawn = [4, 5, 6].some((k) => p[k] === q[k] && whole(p[k]!));
          if (p[4] !== q[4] && p[5] !== q[5]) {
            diagonals++;
            // The diagonal of a twisted band keeps upright - row (component 6) whole; elsewhere it is 0.5.
            expect(drawn, `shape ${s} vertex ${t}`).toBe(whole(p[6]!));
            if (drawn) drawnDiagonals++;
          } else if (p[0] !== q[0] || p[2] !== q[2]) {
            // A row or an upright that moves: drawn unless it is a skipped upright.
            if (p[5] === q[5]) expect(drawn, `row of shape ${s} vertex ${t}`).toBe(true);
          }
        }
      }
    }
    expect(diagonals).toBeGreaterThan(1000);
    expect(drawnDiagonals).toBeGreaterThan(0);
    expect(drawnDiagonals).toBeLessThan(diagonals / 4);
  });

  it('gives the icosphere the original\'s 120 + 30 edges', () => {
    const edges = new Set<string>();
    // Rounded to 0.1 mm; + 0 turns -0 (the seam, where side n meets side 0) into 0.
    const key = (p: number[]): string => [0, 1, 2].map((k) => Math.round(p[k]! * 1e4) + 0).join(',');
    for (let t = 0; t < WIRE_STRIDE; t += 3) {
      if (!used(t)) break;
      const tri = [vert(t), vert(t + 1), vert(t + 2)];
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
        const p = tri[a]!, q = tri[b]!;
        if (key(p) === key(q)) continue;
        if ([4, 5, 6].some((k) => p[k] === q[k] && whole(p[k]!))) edges.add([key(p), key(q)].sort().join('|'));
      }
    }
    expect(edges.size).toBe(150);
  });

  it('turns in whole laps of the loop', () => {
    for (let v = 0; v < 6 * WIRE_STRIDE; v++) {
      if (!used(v)) continue;
      const p = vert(v);
      expect(Number.isInteger(p[8]) && Number.isInteger(p[9]), `vertex ${v}`).toBe(true);
    }
  });

  it('matches the shader: stride, texture rows, the glow sprite past the stride', () => {
    const glsl = readFileSync('src/holo/wire.glsl', 'utf8');
    expect(glsl).toContain(`int i = (int(r2.w) * ${WIRE_STRIDE} + gl_VertexID) * 3;`);
    expect(glsl).toContain(`if (gl_VertexID >= ${WIRE_STRIDE}) {`);
    expect(glsl).toContain('texelFetch(T3, ivec2(i & 1023, i >> 10), 0)');
    expect(mesh.length).toBe(1024 * 14 * 4);
    // The last shape's glow vertices still fetch inside the texture.
    expect(((5 * WIRE_STRIDE + WIRE_STRIDE + 5) * 3 + 2)).toBeLessThan(1024 * 14);
  });
});

describe('the wire records', () => {
  let objects: number[] = [];
  beforeAll(() => {
    plan.buildPlan(1984);
    pack(plan.sites, plan.siteCount, new Float32Array(CELLS * CELLS));
    for (let i = 0; i < plan.siteCount; i++) if (plan.sites[i * SI_N] == K_HOLO_OBJECT) objects.push(i);
  });

  it('packs every wire site of seed 1984 in site order, shape cycling by place, the original\'s inks and turn', () => {
    const r = recs[2]!;
    expect(objects.length).toBe(57);
    expect(r.length).toBe(objects.length * 12);
    expect(cells[2]!.length).toBe(objects.length);
    objects.forEach((site, n) => {
      const o = site * SI_N, x = r.slice(n * 12, n * 12 + 12);
      const h = hashInts(n, Math.floor(plan.sites[o + 9]! * 65536)), ink = plan.sites[o + 8]!;
      expect(x.slice(0, 5)).toEqual([plan.sites[o + 1], plan.sites[o + 2], plan.sites[o + 3], plan.sites[o + 9], plan.sites[o + 4]]);
      expect(x[7], 'keep key').toBe(hashUnit(site, 0x51a7));
      expect(x[8]).toBe(ink);
      expect(x[9], 'partner ink').toBe(+PARTNERS[ink * 3 + (h >>> 4) % 3]!);
      expect(x[10], 'direction').toBe(h & 1 ? 1 : -1);
      expect(x[11], 'shape').toBe(n % 6);
    });
  });
});
