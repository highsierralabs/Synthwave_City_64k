// Run-time cost of the radio against the original's (T11, plans/T11-audio.md 6 "Cost"), offline in
// Chromium: nodes made at build and after, automation calls a second, oscillators, convolvers, and
// the wall time of an offline render of the same bars (median of 3, the two alternating).
// The original is driven by the scratch driver .tmp/T11/orig/entry.js (its sources at 9e8f90c,
// extracted into .tmp/T11/orig/src/ with git show). The live figures (renderCapacity) are live.mjs's.
//
//   node tests/audio/browser/cost.mjs [--bars 64] [--station all] [--runs 3]
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../../../scripts/lib/bundle.mjs';
import { parseArgs } from '../../../scripts/lib/browser.mjs';
import { makePage, STATION_NAMES, withPage } from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
const bars = Number(args.bars ?? 64);
const runs = Number(args.runs ?? 3);
const stations = args.station === undefined ? [0] : args.station === 'all' ? [0, 1, 2, 3, 4] : String(args.station).split(',').map(Number);
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

const ours = await makePage('tests/audio/browser/page.js', [], 'ours');
const origEntry = '.tmp/T11/orig/entry.js';
const orig = existsSync(join(ROOT, origEntry)) ? await makePage(origEntry, [], 'orig') : null;
if (!orig) console.log('no baseline driver at .tmp/T11/orig/entry.js: the original is not measured');

for (const st of stations) {
  const o = { station: st, seed: 1984, start: 0, bars, clicks: false };
  const a = [], b = [];
  let ra, rb;
  for (let i = 0; i < runs; i++) {
    ra = await withPage('chromium', ours, (p) => p.evaluate((x) => window.T11.render(x), o));
    a.push(ra.renderMs);
    if (orig) {
      rb = await withPage('chromium', orig, (p) => p.evaluate((x) => window.T11.render(x), o));
      b.push(rb.renderMs);
    }
  }
  const sec = bars * 4 * ra.spb;
  console.log(`${STATION_NAMES[st]}, ${bars} bars (${sec.toFixed(1)} s):`);
  console.log(`  this build: nodes at build ${ra.built.nodes} (${JSON.stringify(ra.built.kinds)}), after build ${ra.nodesAfterBuild} (${(ra.nodesAfterBuild / sec).toFixed(1)}/s); automation ${ra.callsPerSecond}/s; convolvers ${JSON.stringify(ra.convolvers)}; render ms ${a.join(' ')} (median ${median(a)})`);
  if (orig) console.log(`  original:   nodes at build ${rb.built.nodes}, after build ${rb.nodesAfterBuild} (${rb.nodesPerSecond}/s; ${JSON.stringify(rb.kindsAfter)}); automation ${rb.callsPerSecond}/s; convolvers ${JSON.stringify(rb.convolvers)}; render ms ${b.join(' ')} (median ${median(b)})`);
  if (orig) console.log(`  render time ratio ${(median(a) / median(b)).toFixed(2)}`);
}
