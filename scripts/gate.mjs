// npm run gate: the gate before every push (design 6.4). Owner: T00.
//   check (typecheck, unit tests, import rules, plans-check)
//   the build (fails over 65,536 bytes; prints the size)
//   the hashes of common.glsl on the GPU against the original (tests/contracts/hashes-gpu.mjs)
//   the texture units survive the helper (tests/engine/units-gpu.mjs)
//   programs link in parallel and ready() checks them (tests/engine/ready-gpu.mjs)
//   multisampled targets fall back and free their storage (tests/engine/target-gpu.mjs)
//   updates see this frame's view; a tier change clamps the scale (tests/engine/view-gpu.mjs)
//   verify (the packed build and the unminified sources draw the same pixels; culled = whole)
//   plans-check --unowned (every tracked or addable file has exactly one owner)
// Stops at the first failing step. `npm run gate -- --keep-going` runs every step even after a
// failure (for instance the build over the cap, so verify still runs) and still fails at the end,
// naming each failed step.
// A step that passes prints only its summary lines, and any line that qualifies the pass: verify's
// `same*` lines (a pair that was identical only on the software rasteriser) are kept, so a GATE OK
// that leaned on that fallback says so.
import { spawnSync } from 'node:child_process';
import { ROOT } from './lib/bundle.mjs';

const keepGoing = process.argv.includes('--keep-going');
const steps = [
  ['check', 'node scripts/check.mjs'],
  ['build', 'node scripts/build.mjs'],
  ['hashes', 'node tests/contracts/hashes-gpu.mjs'],
  ['units', 'node tests/engine/units-gpu.mjs'],
  ['ready', 'node tests/engine/ready-gpu.mjs'],
  ['target', 'node tests/engine/target-gpu.mjs'],
  ['view', 'node tests/engine/view-gpu.mjs'],
  ['verify', 'node scripts/verify.mjs'],
  ['plans-check --unowned', 'node scripts/plans-check.mjs --unowned'],
];
const failed = [];
for (const [name, cmd] of steps) {
  const r = spawnSync(cmd, { shell: true, cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const lines = (r.stdout + r.stderr).trim().split(/\r?\n/);
  const show = r.status === 0 ? lines.filter((l) => /^(ok|FAIL|dist\/|CHECK|VERIFY|HASHES|UNITS|READY|TARGET|VIEW|OK|renderer|same\*)/.test(l)) : lines;
  console.log(`${r.status === 0 ? 'ok  ' : 'FAIL'}  ${name}\n${show.map((l) => '      ' + l).join('\n')}`);
  if (r.status !== 0) {
    failed.push(name);
    if (!keepGoing) break;
  }
}
console.log(failed.length ? `GATE FAILED (${failed.join(', ')})` : 'GATE OK');
process.exit(failed.length ? 1 : 0);
