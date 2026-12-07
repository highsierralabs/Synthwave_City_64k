// npm run gate: the gate before every push (design 6.4). Owner: T00.
//   check (typecheck, unit tests, import rules, plans-check)
//   the build (fails over 65,536 bytes; prints the size)
//   the hashes of common.glsl on the GPU against the original (tests/contracts/hashes-gpu.mjs)
//   verify (the packed build and the unminified sources draw the same pixels; culled = whole)
//   plans-check --unowned (every tracked or addable file has exactly one owner)
// Stops at the first failing step.
import { spawnSync } from 'node:child_process';
import { ROOT } from './lib/bundle.mjs';

const steps = [
  ['check', 'node scripts/check.mjs'],
  ['build', 'node scripts/build.mjs'],
  ['hashes', 'node tests/contracts/hashes-gpu.mjs'],
  ['verify', 'node scripts/verify.mjs'],
  ['plans-check --unowned', 'node scripts/plans-check.mjs --unowned'],
];
for (const [name, cmd] of steps) {
  const r = spawnSync(cmd, { shell: true, cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const lines = (r.stdout + r.stderr).trim().split(/\r?\n/);
  const show = r.status === 0 ? lines.filter((l) => /^(ok|FAIL|dist\/|CHECK|VERIFY|HASHES|OK|renderer)/.test(l)) : lines;
  console.log(`${r.status === 0 ? 'ok  ' : 'FAIL'}  ${name}\n${show.map((l) => '      ' + l).join('\n')}`);
  if (r.status !== 0) {
    console.log('GATE FAILED');
    process.exit(1);
  }
}
console.log('GATE OK');
