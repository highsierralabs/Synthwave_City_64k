// npm run check: typecheck + unit tests + the import rules of design 3.3 + plans-check, over the
// whole tree. Owner: T00. While siblings are running use `npm run check:task -- T##`, which reports
// only your paths.
import { spawnSync } from 'node:child_process';
import { importViolations } from './lib/imports.mjs';
import { isMain } from './lib/browser.mjs';
import { ROOT } from './lib/bundle.mjs';
import { checkPlans, readPlans, readRun } from './plans-check.mjs';

export const run = (cmd) => spawnSync(cmd, { shell: true, cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/** Both TypeScript projects: the product (DOM types only) and the tests (adds Node types). */
export function typecheck() {
  const runs = ['tsconfig.json', 'tsconfig.tests.json'].map((p) => run(`npx tsc --noEmit --pretty false -p ${p}`));
  return { ok: runs.every((r) => r.status === 0), text: runs.map((r) => r.stdout + r.stderr).join('\n').trim() };
}

export function check() {
  let failed = false;
  const step = (name, ok, detail = '') => {
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? '\n' + detail : ''}`);
    if (!ok) failed = true;
  };
  const tsc = typecheck();
  step('typecheck', tsc.ok, tsc.ok ? '' : tsc.text.split(/\r?\n/).map((l) => '      ' + l).join('\n'));
  const vt = run('npx vitest run');
  const out = (vt.stdout + vt.stderr).trim().split(/\r?\n/);
  step('tests', vt.status === 0, (vt.status === 0 ? out.filter((l) => /Test Files|Tests /.test(l)) : out).map((l) => '      ' + l).join('\n'));
  const imports = importViolations();
  step('import rules', imports.length === 0, imports.map((v) => `      ${v.file}:${v.line} imports '${v.spec}': ${v.reason}`).join('\n'));
  const plans = readPlans(ROOT);
  const problems = checkPlans(plans, ROOT, readRun(ROOT));
  step('plans-check', problems.length === 0, problems.map((t) => '      ' + t).join('\n'));
  return !failed;
}

if (isMain(import.meta.url)) {
  const ok = check();
  console.log(ok ? 'CHECK OK' : 'CHECK FAILED');
  process.exit(ok ? 0 : 1);
}
