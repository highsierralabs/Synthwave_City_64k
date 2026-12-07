// Generates tests/street/golden.json from the original's street-life tables at its pinned commit
// (plans/T07-street-life.md M1; plans/README.md, "Reading the original at the pinned commit").
// Owner: T07.
//
//   node tests/street/golden.mjs
//
// Reads the original's plan and streetlife/pack.ts with `git show` (read-only) into
// .tmp/T07/original/, bundles an entry that builds the plan for seed 1984, the lane table at the
// three tiers' traffic densities with the layer's seed (hashInts(seed, hashText('streetlife'))),
// and the alley table, and stores a sha256 of each table's float32 bytes. Rewritten only when the
// content changed.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const ORIGINAL = 'C:/highsierralabs/Synthwave_City';
const COMMIT = '9e8f90c';
export const SEED = 1984;
export const DENSITIES = [1, 0.6, 0.35];
const FILES = [
  'src/core/random.ts', 'src/core/math.ts', 'src/contracts/city.ts', 'src/contracts/constants.ts', 'src/city/index.ts',
  'src/city/districts.ts', 'src/city/massing.ts', 'src/city/lanes.ts', 'src/city/sites.ts', 'src/city/queries.ts',
  'src/layers/streetlife/pack.ts',
];
const TMP = join(ROOT, '.tmp', 'T07');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** sha256 of a Float32Array's bytes. */
export function digest(a) {
  return sha256(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
}

async function main() {
  for (const f of FILES) {
    const dest = join(TMP, 'original', f);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, execFileSync('git', ['-C', ORIGINAL, 'show', `${COMMIT}:${f}`]));
  }
  const entry = join(TMP, 'golden-entry.ts');
  writeFileSync(entry, `import { createCityPlan } from './original/src/city/index';
import { hashInts } from './original/src/core/random';
import { buildAlleyTable, buildLaneTable, trafficDensity } from './original/src/layers/streetlife/pack';
export function tables(seed: number, densities: number[]) {
  const plan = createCityPlan(seed);
  let h = 0;
  for (const c of 'streetlife') h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  const layer = hashInts(seed, h);
  return { lanes: densities.map((d) => buildLaneTable(plan.lanes, trafficDensity(d), layer).data), alleys: buildAlleyTable(plan).data };
}
`);
  const out = join(TMP, 'golden-entry.mjs');
  await esbuild.build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
  const { tables } = await import(pathToFileURL(out).href + '?' + Date.now());
  const t = tables(SEED, DENSITIES);
  const golden = {
    commit: execFileSync('git', ['-C', ORIGINAL, 'rev-parse', COMMIT]).toString().trim(),
    seed: SEED,
    densities: DENSITIES,
    lanes: t.lanes.map(digest),
    alleys: digest(t.alleys),
    // Clear numbers, so a failure says where: cars in the tile per density, alleys in the tile.
    cars: t.lanes.map((d) => { let n = 0; for (let i = 2; i < d.length; i += 4) n += d[i]; return n; }),
    alleyCount: (() => { let n = 0; for (let i = 3; i < t.alleys.length; i += 8) n += t.alleys[i]; return n; })(),
  };
  const file = join(ROOT, 'tests', 'street', 'golden.json');
  const text = JSON.stringify(golden, null, 2) + '\n';
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
  console.log(text);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
