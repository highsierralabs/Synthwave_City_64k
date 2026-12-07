// The wire holograms' mesh (plans/T10-holograms.md M4, HOLO-12): the original's six solids
// (src/layers/holograms/wire.ts addShape) as one table of lathes, baked once into a float texture.
// Owner: T10. Pure: imports no GL and no .glsl, so tests/holo/wire.test.ts loads it.
//
// Every part of every solid is a lathe: n sides round the y axis, `rows` rows of a profile. Shape s
// fills vertices s * WIRE_STRIDE onwards; the rest of its stride stays zero, so those vertices are
// degenerate triangles. A visible solid draws WIRE_STRIDE + 6 vertices (wire.glsl): its own shape's
// vertices, then its glow sprite. Units are the solid's radius.
//
// Three texels a vertex: (position, ink), (grid coordinates, tilt), (spin laps, precession laps).
// The ink is 0 A, 1 B, 2 white-hot, plus the face fill, which is also the part's extra gain (the
// original's inner parts were both fuller and brighter). Laps are whole turns a loop, signed
// relative to the solid's direction, so the turn closes when the loop wraps. Grid coordinates: the
// shader draws a line where one is whole: upright / every, row, and (twisted lathes only; 0.5
// elsewhere) upright - row, the diagonal. A quad's other diagonal never is, so it is never drawn
// (the original drew edges from barycentric codes, wire.ts tri and quad).

/** Vertices a shape may use; the largest shape (gyroscope) has 738. */
export const WIRE_STRIDE = 744;

/** The six solids, cycled by the wire site's place among wire sites: icosphere, torus, globe,
 *  pyramid, ring stack, gyroscope. 1024 texels a row, 14 rows. */
export function wireMesh(): Float32Array {
  const mesh = new Float32Array(1024 * 14 * 4);
  let at = 0;
  // A lathe. The profile at t = row / rows: a line from (cx, cy) by (ax, ay) when span is 0, else an
  // arc of span * PI from the top: (cx + ax sin, cy + ay cos). every: every k-th upright drawn; -1
  // every upright, each row turned half a side against the last and the diagonals drawn (the
  // icosahedra). spin and prec: laps a loop. Two triangles a quad, corners (0,0) (1,0) (1,1) and
  // (0,0) (1,1) (0,1), read from the bits of 22 and 52. A line profile starts half a side round, so
  // the pyramids' corners lie on the diagonals as the original's do.
  const lathe = (n: number, rows: number, cx: number, cy: number, ax: number, ay: number, span: number, every: number, ink: number, spin: number, tilt: number, prec: number): void => {
    for (let k = 0; k < n * rows * 6; k++) {
      const i = (k / 6 / rows | 0) + (22 >> k % 6 & 1), j = (k / 6 | 0) % rows + (52 >> k % 6 & 1), t = j / rows, a = span * Math.PI * t, r = cx + ax * (span ? Math.sin(a) : t), f = (i + (span ? 0 : 0.5) - (every < 0 ? j / 2 : 0)) / n * 2 * Math.PI;
      mesh.set([r * Math.cos(f), cy + ay * (span ? Math.cos(a) : t), r * Math.sin(f), ink, i / every, j, every < 0 ? i - j : 0.5, tilt, spin, prec], at++ * 12);
    }
  };
  // 0 icosphere: a geodesic ball (the original's subdivided icosahedron: 80 faces, 120 edges) round
  // a small icosahedron.
  lathe(10, 5, 0, 0, 0.96, 0.96, 1, -1, 0.05, 89, 0.35, -34);
  lathe(5, 3, 0, 0, 0.4, 0.4, 1, -1, 1.16, -241, 0.9, 102);
  // 1 torus (the original's 30 x 12 as 16 x 7) round an octahedron.
  at = WIRE_STRIDE;
  lathe(16, 7, 0.7, 0, 0.27, 0.27, 2, 1, 0.05, 137, 1.05, 55);
  lathe(4, 2, 0, 0, 0.2, 0.3, 1, 1, 1.2, -341, 0.6, -132);
  // 2 globe (24 x 12 as 16 x 6) with its orbiting ticked ring; the original's moon is not drawn.
  at = 2 * WIRE_STRIDE;
  lathe(16, 6, 0, 0, 0.86, 0.86, 1, 1, 0.04, 82, 0.41, 0);
  lathe(24, 1, 1.08, 0, 0.12, 0, 0, 2, 1.12, -195, 0.5, 26);
  // 3 banded pyramid (corners at the half-width times root 2) with its floating white capstone, over
  // an inverted small pyramid.
  at = 3 * WIRE_STRIDE;
  lathe(4, 4, 1.16, -0.5, -0.928, 1.056, 0, 1, 0.06, 108, 0, 0);
  lathe(4, 1, 0.232, 0.646, -0.232, 0.264, 0, 1, 2.3, 108, 0, 0);
  lathe(4, 3, 0.707, -0.6, -0.707, -0.4, 0, 1, 1.08, -158, 0, 0);
  // 4 ring stack: seven annuli on the sphere, turning against each other, round a long octahedron.
  at = 4 * WIRE_STRIDE;
  for (let k = 0; k < 7; k++) {
    const y = 0.28 * k - 0.84, r = Math.sqrt(1 - y * y);
    lathe(16, 1, 0.8 * r, y, 0.2 * r, 0, 0, 2, (k & 1) + 0.22, (k & 1 ? -1 : 1) * (171 - 15 * k), 0, 0);
  }
  lathe(4, 2, 0, 0, 0.12, 0.9, 1, 1, 2.3, 455, 0, 0);
  // 5 gyroscope: three tilted hoops precessing round an icosahedron.
  at = 5 * WIRE_STRIDE;
  lathe(36, 1, 1, -0.085, 0, 0.17, 0, 3, 0.4, 114, 1.5708, -46);
  lathe(36, 1, 0.8, -0.085, 0, 0.17, 0, 3, 1.4, -186, 1, 87);
  lathe(36, 1, 0.6, -0.085, 0, 0.17, 0, 3, 0.4, 293, 0.55, -141);
  lathe(5, 3, 0, 0, 0.26, 0.26, 1, -1, 1.2, 410, 0.7, 178);
  return mesh;
}
