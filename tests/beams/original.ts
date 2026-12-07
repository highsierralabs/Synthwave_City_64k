// The original's plan and beam packer at commit 9e8f90c, for tests/beams. Read with `git show` from
// C:/highsierralabs/Synthwave_City (read-only) into .tmp/T09/original, bundled with esbuild into
// .tmp/T09/original.mjs, imported. Owner: T09.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const ORIGINAL = 'C:/highsierralabs/Synthwave_City';
const COMMIT = '9e8f90c';
const FILES = [
  'src/core/random.ts', 'src/core/math.ts', 'src/contracts/city.ts', 'src/contracts/constants.ts', 'src/city/index.ts',
  'src/city/districts.ts', 'src/city/massing.ts', 'src/city/lanes.ts', 'src/city/sites.ts', 'src/city/queries.ts',
  'src/layers/beams/pack.ts',
];
// One folder per worker process: vitest runs the test files in parallel, and two workers writing
// one folder raced (a failure seen once in check:task).
const TMP = join(ROOT, '.tmp', 'T09', 'original-' + process.pid);

export interface OriginalSite {
  kind: string; x: number; y: number; z: number; w: number; h: number; d: number; yaw: number; color: number; seed: number;
}
export interface OriginalSet {
  count: number; origin: Float32Array; shape: Float32Array; look: Float32Array; tilt: Float32Array;
  azim: Float32Array; fan: Float32Array; roll: Float32Array;
}
export interface Original {
  createCityPlan(seed: number): { sites: OriginalSite[] };
  packBeams(sites: OriginalSite[], density: number, seed: number): { sky: OriginalSet; pillars: OriginalSet };
  beamDirection(set: OriginalSet, i: number, loop: number): [number, number, number];
  hashText(text: string): number;
}

let cached: Original | undefined;

export async function loadOriginal(): Promise<Original> {
  if (cached) return cached;
  rmSync(TMP, { recursive: true, force: true });
  for (const f of FILES) {
    const dest = join(TMP, 'original', f);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, execFileSync('git', ['-C', ORIGINAL, 'show', `${COMMIT}:${f}`]));
  }
  const entry = join(TMP, 'entry.ts');
  writeFileSync(entry, [
    "export { createCityPlan } from './original/src/city/index';",
    "export { packBeams, beamDirection } from './original/src/layers/beams/pack';",
    // The original engine's hashText (src/engine/engine.ts:93-97 at 9e8f90c), for the layer seed.
    'export function hashText(text: string): number {',
    '  let h = 0;',
    '  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;',
    '  return h;',
    '}',
    '',
  ].join('\n'));
  const outfile = join(TMP, 'original.mjs');
  await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
  cached = (await import(pathToFileURL(outfile).href + '?v=' + Date.now())) as Original;
  return cached;
}

/** The original's sites in this build's layout (SI_N = 12 floats each), float64, kinds as K_*. */
export function siteArray(sites: OriginalSite[]): Float64Array {
  const kinds = ['holoPanel', 'holoObject', 'searchlight', 'pillar', 'laser', 'roofLight', 'ticker'];
  const a = new Float64Array(sites.length * 12);
  sites.forEach((s, i) => {
    a.set([kinds.indexOf(s.kind), s.x, s.y, s.z, s.w, s.h, s.d, s.yaw, s.color, s.seed, 0, 0], i * 12);
  });
  return a;
}
