// R2 in the browsers and in the minified program (plans/T02-city-plan.md M7). Owner: T02.
//
//   node tests/plan/engines.mjs [--engines chromium,firefox,webkit] [--seeds 1984,7]
//
// Bundles src/plan with tests/plan/ours.ts (the canonical stage bytes) into a page, once plain and
// once per terser option set of the build (scripts/lib/bundle.mjs, TERSER_SETS, DEV false), and the
// original's src/city at 9e8f90c (tests/plan/make-golden.mjs, prepareOriginal) into another page.
// Opens them from file:// in Chromium, Firefox and WebKit and compares, per engine and seed, every
// stage's bytes:
//   - this build against the original in the same engine (R2: the same seed gives the same city);
//   - both against the golden made in Node, with the size of any difference in units in the last
//     place, because the language lets engines differ in the last bit of Math.exp, pow, hypot, sin
//     and cos.
// Then times buildPlan(1984) in Chromium with the CPU slowed 4x (printed, not asserted).
// Exits 1 if this build differs from the original in any engine and form.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { ESBUILD_BASE, minifyJs, ROOT, TERSER_SETS } from '../../scripts/lib/bundle.mjs';
import { fileUrl, launchEngine, parseArgs, throttleCpu } from '../../scripts/lib/browser.mjs';
import { prepareOriginal } from './make-golden.mjs';

const args = parseArgs(process.argv.slice(2));
const engines = String(args.engines ?? 'chromium,firefox,webkit').split(',');
const golden = JSON.parse(readFileSync(join(ROOT, 'tests', 'plan', 'golden.json'), 'utf8'));
const seeds = args.seeds ? String(args.seeds).split(',') : Object.keys(golden.seeds);
const dir = join(ROOT, '.tmp', 'T02', 'engines');
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const posix = (p) => p.replaceAll('\\', '/');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

// ---- the pages ------------------------------------------------------------------------------------
const B64 = `const b64 = (u: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + 0x8000)));
  return btoa(s);
};
const enc = (st: Record<string, Uint8Array>): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const k of Object.keys(st)) out[k] = b64(st[k]!);
  return out;
};
`;
const oursEntry = join(dir, 'ours.ts');
writeFileSync(oursEntry, `import { ourCounts, ourStages } from '${posix(join(ROOT, 'tests', 'plan', 'ours.ts'))}';
import { buildPlan } from '${posix(join(ROOT, 'src', 'plan', 'index.ts'))}';
${B64}
(window as any).__plan = (seed: number) => {
  const st = ourStages(seed) as Record<string, Uint8Array>;
  return { counts: ourCounts(), stages: enc(st) };
};
(window as any).__time = (seed: number, n: number) => {
  const t: number[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    buildPlan(seed);
    t.push(performance.now() - t0);
  }
  return t.sort((a, b) => a - b);
};
`);
const { entry: originalStages } = prepareOriginal();
const origEntry = join(dir, 'original.ts');
writeFileSync(origEntry, `import { stages } from '${posix(originalStages)}';
${B64}
(window as any).__plan = (seed: number) => {
  const r = stages(seed);
  return { counts: r.counts, stages: enc(r.stages as Record<string, Uint8Array>) };
};
`);
const base = { ...ESBUILD_BASE, define: { DEV: 'false' }, write: false };
const build = async (entry, format) => (await esbuild.build({ ...base, entryPoints: [entry], format })).outputFiles[0].text;
const forms = [['plain', await build(oursEntry, 'iife')]];
for (const { name, code } of await minifyJs(await build(oursEntry, 'esm'), Object.keys(TERSER_SETS))) forms.push([`min ${name}`, code]);
forms.push(['original', await build(origEntry, 'iife')]);
const fileOf = (name) => name.replace(' ', '-');
for (const [name, code] of forms) {
  writeFileSync(join(dir, `${fileOf(name)}.js`), code);
  writeFileSync(join(dir, `${fileOf(name)}.html`), `<!doctype html><meta charset="utf-8"><body><script src="${fileOf(name)}.js"></script>`);
}

// ---- the golden's bytes in Node, for the size of a difference ----------------------------------------
await esbuild.build({ ...ESBUILD_BASE, entryPoints: [join(ROOT, 'tests', 'plan', 'ours.ts')], platform: 'node', format: 'esm', define: { DEV: 'true' }, outfile: join(dir, 'ours-node.mjs'), write: true });
const NodeOurs = await import(pathToFileURL(join(dir, 'ours-node.mjs')).href);
const nodeBytes = {};
for (const seed of seeds) nodeBytes[seed] = NodeOurs.ourStages(Number(seed));
for (const seed of seeds) {
  for (const [stage, digest] of Object.entries(golden.seeds[seed].digests)) {
    if (sha256(nodeBytes[seed][stage]) !== digest) throw new Error(`Node: this build differs from the golden in ${seed}:${stage}; run the unit test first`);
  }
}

/** Float64 stages: how many values differ from Node's, the largest distance in units in the last
 *  place, and whether a collide 'moved' flag differs. */
const F64 = new Set(['rng', 'buildings', 'lanes', 'heightAt', 'heightAtRound', 'collide']);
function size(stage, a, b) {
  if (!F64.has(stage) || a.length !== b.length) return `${a.length} vs ${b.length} bytes`;
  const x = new BigInt64Array(a.buffer.slice(a.byteOffset, a.byteOffset + a.length));
  const y = new BigInt64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const fx = new Float64Array(x.buffer), fy = new Float64Array(y.buffer);
  let n = 0, ulp = 0n, flags = 0, far = 0;
  for (let i = 0; i < x.length; i++) {
    if (x[i] === y[i]) continue;
    n++;
    if (stage === 'collide' && i % 4 === 0) flags++;
    if ((x[i] < 0n) !== (y[i] < 0n)) { far++; continue; }
    const d = x[i] > y[i] ? x[i] - y[i] : y[i] - x[i];
    if (d > ulp) ulp = d;
    if (d > 1024n) far++;
    void fx; void fy;
  }
  return `${n} of ${x.length} values, max ${ulp} ulp${flags ? `, ${flags} moved flags` : ''}${far ? `, ${far} beyond 1024 ulp` : ''}`;
}

// ---- run -------------------------------------------------------------------------------------------
let bad = 0;
for (const engine of engines) {
  const browser = await launchEngine(engine);
  try {
    const version = browser.version();
    const results = {};
    for (const [name] of forms) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(fileUrl(join(dir, `${fileOf(name)}.html`)));
      results[name] = { errors, seeds: {} };
      for (const seed of seeds) {
        const r = await page.evaluate((s) => window.__plan(s), Number(seed));
        const stages = {};
        for (const [k, v] of Object.entries(r.stages)) stages[k] = new Uint8Array(Buffer.from(v, 'base64'));
        results[name].seeds[seed] = { counts: r.counts, stages };
      }
      await page.close();
    }
    const orig = results.original;
    for (const [name] of forms) {
      const r = results[name];
      const vsOrig = [], vsGolden = [];
      for (const seed of seeds) {
        const mine = r.seeds[seed], theirs = orig.seeds[seed];
        for (const [stage, digest] of Object.entries(golden.seeds[seed].digests)) {
          const h = sha256(mine.stages[stage]);
          if (name !== 'original' && h !== sha256(theirs.stages[stage])) vsOrig.push(`${seed}:${stage}`);
          if (h !== digest) vsGolden.push(`${seed}:${stage} (${size(stage, mine.stages[stage], nodeBytes[seed][stage])})`);
        }
        if (JSON.stringify(mine.counts) !== JSON.stringify(golden.seeds[seed].counts)) vsGolden.push(`${seed}:counts`);
        if (name !== 'original' && JSON.stringify(mine.counts) !== JSON.stringify(theirs.counts)) vsOrig.push(`${seed}:counts`);
      }
      if (r.errors.length) vsOrig.push(...r.errors.map((e) => 'error: ' + e));
      const head = name === 'original' ? `${engine} original` : `${engine} ${name} ${vsOrig.length ? 'DIFFERS from the original: ' + vsOrig.join(' ') : 'OK'}`;
      console.log(`${head}  [${version}, ${seeds.length} seeds; vs the Node golden: ${vsGolden.length ? vsGolden.join('; ') : 'equal'}]`);
      if (vsOrig.length) bad++;
    }
    if (engine === 'chromium') {
      const page = await browser.newPage();
      await page.goto(fileUrl(join(dir, 'min-A.html')));
      const fast = await page.evaluate(() => window.__time(1984, 5));
      await throttleCpu(page, 4);
      const slow = await page.evaluate(() => window.__time(1984, 5));
      console.log(`chromium buildPlan(1984) median of 5: ${fast[2].toFixed(1)} ms; with the CPU slowed 4x: ${slow[2].toFixed(1)} ms (not asserted)`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
process.exit(bad ? 1 : 0);
