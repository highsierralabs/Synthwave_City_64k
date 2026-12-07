// npm run check:task -- T06: the check's gates, reported only for the paths one plan owns, so a
// half-written file in a sibling task cannot fail yours. Owner: T00.
//   1. typecheck: the whole program is checked; only errors in owned files count
//   2. tests: the owned test folders that exist (tests/<x>/**)
//   3. import rules (design 3.3): only violations in owned files count
//   4. plans-check: problems of this plan, and overlaps that involve it
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { importViolations } from './lib/imports.mjs';
import { ROOT } from './lib/bundle.mjs';
import { checkPlans, findPlan, ownedGlobs, ownsMatcher, readPlans, readRun } from './plans-check.mjs';
import { run, typecheck } from './check.mjs';

const task = process.argv[2];
if (!task) {
  console.error('usage: npm run check:task -- T06');
  process.exit(2);
}
const plans = readPlans(ROOT);
const plan = findPlan(plans, task);
if (!plan) {
  console.error(`no plan found for ${task}`);
  process.exit(2);
}
const owned = ownsMatcher(plan);
let failed = false;

const tsc = typecheck();
const errs = tsc.text.split(/\r?\n/).filter((l) => /\(\d+,\d+\): error TS/.test(l));
const mine = errs.filter((l) => owned(l.slice(0, l.indexOf('(')).replaceAll('\\', '/')));
console.log(`typecheck: ${mine.length} error(s) in ${plan.id}, ${errs.length - mine.length} elsewhere`);
for (const l of mine) console.log('  ' + l);
if (mine.length) failed = true;

const roots = [...new Set(ownedGlobs(plan).filter((g) => g.startsWith('tests/')).map((g) => g.replace(/\/\*\*$/, '')))].filter((p) => existsSync(join(ROOT, p)));
if (roots.length) {
  const vt = run(`npx vitest run ${roots.map((r) => `"${r}"`).join(' ')}`);
  const out = (vt.stdout + vt.stderr).trim().split(/\r?\n/);
  const none = out.some((l) => /No test files found/.test(l));
  console.log(`tests: ${vt.status === 0 ? 'ok' : none ? 'none yet' : 'FAILED'} (${roots.join(', ')})`);
  console.log((vt.status === 0 || none ? out.filter((l) => /Test Files|Tests |No test files/.test(l)) : out).map((l) => '  ' + l).join('\n'));
  if (vt.status !== 0 && !none) failed = true;
} else console.log('tests: no owned test folder yet');

const imports = importViolations().filter((v) => owned(v.file));
console.log(`import rules: ${imports.length} violation(s) in ${plan.id}`);
for (const v of imports) console.log(`  ${v.file}:${v.line} imports '${v.spec}': ${v.reason}`);
if (imports.length) failed = true;

const problems = checkPlans(plans, ROOT, readRun(ROOT)).filter((p) => p.includes(plan.file) || p.includes(plan.id));
console.log(`plan: ${problems.length} problem(s)`);
for (const t of problems) console.log('  ' + t);
if (problems.length) failed = true;

console.log(failed ? `FAIL ${plan.id}` : `PASS ${plan.id}`);
process.exit(failed ? 1 : 0);
