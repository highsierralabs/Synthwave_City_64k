// Generates tests/contracts/golden.json from the original at its pinned commit (plans/README.md,
// "Reading the original at the pinned commit"). Owner: T00. Run once, by hand, when the golden set
// must change:
//
//   node tests/contracts/golden.mjs
//
// Reads src/core/random.ts and src/contracts/{constants,palette,moods,quality}.ts with `git show`
// (read-only), bundles them into .tmp/T00/golden/, runs them, and writes the numbers the contract
// tests compare against: random streams, hashes, the palette, the moods, the tiers, the constants.
// The GLSL hash values are computed from the original's GLSL semantics (src/contracts/glsl.ts,
// sc_bits / sc_hashu / sc_unit / sc_hash*) in JavaScript below, written from that text.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const ORIGINAL = 'C:/highsierralabs/Synthwave_City';
const COMMIT = '9e8f90c';
const out = join(ROOT, '.tmp', 'T00', 'golden');
mkdirSync(join(out, 'src', 'core'), { recursive: true });
mkdirSync(join(out, 'src', 'contracts'), { recursive: true });
for (const f of ['src/core/random.ts', 'src/contracts/constants.ts', 'src/contracts/palette.ts', 'src/contracts/moods.ts', 'src/contracts/quality.ts']) {
  writeFileSync(join(out, f), execFileSync('git', ['-C', ORIGINAL, 'show', `${COMMIT}:${f}`]));
}
writeFileSync(join(out, 'entry.ts'), [
  "export * from './src/core/random';",
  "export * as C from './src/contracts/constants';",
  "export { PALETTE } from './src/contracts/palette';",
  "export { MOODS, MOOD_ORDER } from './src/contracts/moods';",
  "export { QUALITY, QUALITY_ORDER } from './src/contracts/quality';",
].join('\n'));
await esbuild.build({ entryPoints: [join(out, 'entry.ts')], bundle: true, format: 'esm', outfile: join(out, 'entry.mjs'), logLevel: 'silent' });
const O = await import(pathToFileURL(join(out, 'entry.mjs')).href);

// ---- random streams and hashes (the original's random.ts) ------------------------------------------
const seeds = [1, 1984, 42, 4294967295, 2147483648];
const streams = {};
for (const seed of seeds) {
  const r = O.createRng(seed);
  const next = [];
  for (let i = 0; i < 16; i++) next.push(r.next());
  const ints = [];
  for (let i = 0; i < 8; i++) ints.push(r.int(-5, 40));
  const ranges = [];
  for (let i = 0; i < 4; i++) ranges.push(r.range(10, 30));
  const chances = [];
  for (let i = 0; i < 8; i++) chances.push(r.chance(0.3));
  const forks = [];
  for (const label of [1, 2, 3, 77]) {
    const f = r.fork(label);
    forks.push([f.next(), f.next(), f.next()]);
  }
  // The parent goes on after forking: forks do not advance it.
  streams[seed] = { next, ints, ranges, chances, forks, after: [r.next(), r.next()] };
}
const hashes = [];
for (const v of [[0], [1], [-1], [1984, 7], [3, 4, 5], [123456789, -987654321, 5, 0x5b], [4294967295]]) {
  hashes.push({ values: v, hashInts: O.hashInts(...v), hashUnit: O.hashUnit(...v), hash32: O.hash32(v[0]) });
}

// ---- GLSL hash semantics (src/contracts/glsl.ts at 9e8f90c) ------------------------------------------
const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
const bits = (v) => { f32[0] = v === 0 ? 0 : v; return u32[0]; };
const hashu = (x) => {
  x >>>= 0;
  x = (x ^ (x >>> 16)) >>> 0; x = Math.imul(x, 0x7feb352d) >>> 0;
  x = (x ^ (x >>> 15)) >>> 0; x = Math.imul(x, 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
};
const unit = (h) => Math.fround((h >>> 8) * (1 / 16777216));
const hash11 = (p) => unit(hashu(bits(p)));
const hash21 = (x, y) => unit(hashu((bits(x) ^ hashu(bits(y))) >>> 0));
const hash31 = (x, y, z) => unit(hashu((bits(x) ^ hashu((bits(y) ^ hashu(bits(z))) >>> 0)) >>> 0));
const hash22 = (x, y) => { const h = hashu((bits(x) ^ hashu(bits(y))) >>> 0); return [unit(h), unit(hashu(h))]; };
const hash33 = (x, y, z) => {
  const h = hashu((bits(x) ^ hashu((bits(y) ^ hashu(bits(z))) >>> 0)) >>> 0);
  const h2 = hashu(h);
  return [unit(h), unit(h2), unit(hashu(h2))];
};
const inputs = [[0, 0, 0], [1, 2, 3], [-0, 5, -7], [12.5, 1984, 4095], [-3.25, 0.125, 1e6], [39, 39, 255]];
const glsl = inputs.map(([x, y, z]) => ({
  in: [x, y, z],
  hash11: hash11(x), hash21: hash21(x, y), hash31: hash31(x, y, z), hash22: hash22(x, y), hash33: hash33(x, y, z),
}));

// ---- palette, moods, tiers, constants ---------------------------------------------------------------
const moods = O.MOOD_ORDER.map((id) => O.MOODS[id]);
const tiers = O.QUALITY_ORDER.map((id) => O.QUALITY[id]);
const C = O.C;
const golden = {
  source: `${ORIGINAL} at ${COMMIT}`,
  streams, hashes, glsl,
  palette: O.PALETTE,
  moods,
  tiers,
  constants: {
    TILE: C.TILE, CELL: C.CELL, CELLS: C.CELLS, AVENUE_EVERY: C.AVENUE_EVERY, STREET: C.STREET, AVENUE: C.AVENUE,
    SKY_LANE_Y_X: C.SKY_LANE_Y_X, SKY_LANE_Y_Z: C.SKY_LANE_Y_Z, SKY_LANE_OFFSET: C.SKY_LANE_OFFSET,
    SKY_LANE_MAX_WEAVE: C.SKY_LANE_MAX_WEAVE, LOOP_SECONDS: C.LOOP_SECONDS, BPM: C.BPM, BEATS_PER_LOOP: C.BEATS_PER_LOOP,
    CAMERA_NEAR: C.CAMERA_NEAR, CAMERA_FAR: C.CAMERA_FAR, CAMERA_FOV: C.CAMERA_FOV,
  },
};
writeFileSync(join(ROOT, 'tests', 'contracts', 'golden.json'), JSON.stringify(golden, null, 1) + '\n');
console.log(`wrote tests/contracts/golden.json from ${ORIGINAL} at ${COMMIT}`);
