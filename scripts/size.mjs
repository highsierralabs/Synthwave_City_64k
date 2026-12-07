// npm run size [-- module ...] [--off FEAT_X ...]: the product build, then the marginal cost of
// every module against its plan's budget (architecture.md 3.1, 5.1). Owner: T00.
//
// A module's marginal cost is the packed size of the whole program minus the packed size of the
// same program with that module replaced by a stub generated from its export names (and its own
// shaders left out). That is what cutting it would save, which is less than its share of the
// minified text because deflate shares context. The comparison builds use one terser set and zlib
// level 9 through the utf16l container (tools/pack quickSize), so they rank and attribute; the
// first line is the real file from `npm run build`.
//
//   core       = every module stubbed (contracts, features, rand, gl, engine, common.glsl and the
//                main stub's wiring are left), minus the container
//   container  = the packed size of an empty program (the unpacker and the container)
//
//   node scripts/size.mjs                 every module
//   node scripts/size.mjs street camera   only these (names in scripts/lib/bundle.mjs, MODULES)
//   node scripts/size.mjs street --off FEAT_BIKES     the same with switches off
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build, CAP } from './build.mjs';
import { bundle, freshImport, minifyJs, MODULES, ROOT } from './lib/bundle.mjs';
import { isMain, parseArgs } from './lib/browser.mjs';
import { findPlan, readPlans } from './plans-check.mjs';

const fmt = (n) => (n === null || n === undefined ? '' : n.toLocaleString('en-US'));
const SET = 'A';

/** A stub with the same exports and no behaviour. */
export function stubFor(source) {
  const out = [];
  for (const [, kind, name] of source.matchAll(/^export\s+(function|let|const)\s+([A-Za-z_$][\w$]*)/gm)) {
    out.push(kind === 'function' ? `export function ${name}(..._: any[]): any {}` : `export let ${name}: any = 0;`);
  }
  return out.join('\n') + '\n';
}

async function quick(stubbed, off) {
  const stubs = new Map();
  const dirs = [];
  for (const name of stubbed) {
    const [, path] = MODULES.find(([n]) => n === name);
    stubs.set(join(ROOT, path), stubFor(readFileSync(join(ROOT, path), 'utf8')));
    if (path.endsWith('/index.ts')) dirs.push(path.slice(0, -'index.ts'.length));
  }
  const js = await bundle({ entry: join(ROOT, 'src', 'main.ts'), dev: false, glsl: { rename: true, stubbed: dirs }, stubs, flat: true, off });
  const [{ code }] = await minifyJs(js, [SET]);
  const { quickSize } = await freshImport('tools/pack/index.mjs');
  return quickSize(code);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const off = (args.off ?? []).map(String);
  const names = MODULES.map(([n]) => n);
  const wanted = args._ ?? [];
  for (const w of wanted) if (!names.includes(w)) { console.error(`unknown module "${w}"; one of: ${names.join(', ')}`); return 2; }
  const rows = wanted.length ? wanted : names;

  const record = await build({ off });
  const plans = readPlans(ROOT);
  const budgetOf = (task) => {
    const p = findPlan(plans, task);
    return p ? { id: p.id, budget: Number(p.budget) } : { id: task, budget: null };
  };

  const full = await quick([], off);
  const table = [];
  for (const m of rows) {
    const [, path, task] = MODULES.find(([n]) => n === m);
    if (!existsSync(join(ROOT, path))) continue;
    table.push({ name: m, cost: full - (await quick([m], off)), ...budgetOf(task) });
  }
  if (!wanted.length) {
    const { pack } = await freshImport('tools/pack/index.mjs');
    const empty = (await pack('', { level: 'max' })).html.length;
    const base = await quick(names, off);
    table.unshift({ name: 'container', cost: empty, id: 'T00-foundation', budget: null, note: 'the unpacker and the container of an empty program' });
    table.unshift({ name: 'core', cost: base - empty, ...budgetOf('T00'), note: 'contracts, features, rand, gl, engine, common.glsl, the main stub' });
  }

  console.log(`\nmarginal packed bytes per module (terser ${SET}, zlib 9, utf16l; whole program ${fmt(full)} bytes)${off.length ? `; off: ${off.join(', ')}` : ''}`);
  console.log(`${'module'.padEnd(11)}${'bytes'.padStart(8)}  ${'budget'.padStart(8)}  ${'plan'.padEnd(18)}`);
  let sum = 0;
  for (const r of table) {
    sum += r.cost;
    const over = r.budget && r.cost > r.budget ? '  OVER' : '';
    console.log(`${r.name.padEnd(11)}${fmt(r.cost).padStart(8)}  ${fmt(r.budget).padStart(8)}  ${String(r.id).padEnd(18)}${over}${r.note ? '  ' + r.note : ''}`);
  }
  console.log(`${'sum'.padEnd(11)}${fmt(sum).padStart(8)}  (sum of rows; shared context makes it differ from the file)`);
  console.log(`file       ${fmt(record.bytes).padStart(8)}  cap ${fmt(CAP)}, room ${fmt(record.room)}`);
  return 0;
}

if (isMain(import.meta.url)) process.exit(await main());
