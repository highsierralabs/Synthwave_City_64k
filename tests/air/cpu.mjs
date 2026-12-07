// CPU cost of the air update (building the craft and hero lists and uploading them), with the CPU
// slowed (plans/T08-air-traffic.md section 6). Owner: T08.
//
//   node tests/air/cpu.mjs [--cpu 6] [--views canyon,high,top] [--runs 3] [--n 400] [--q 2]
//
// Bundles the harness with the air layer, opens it on the GPU at each view, slows the CPU by CDP,
// and times window.__AIR() (the update, DEV only) n times after a warm-up; prints the mean per call
// for each run. Other agents share this machine: the spread says how busy it was.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, pageFor, scratchDir, writeEntry } from '../../scripts/lib/bundle.mjs';
import { fileUrl, launch, parseArgs, throttleCpu } from '../../scripts/lib/browser.mjs';

const args = parseArgs(process.argv.slice(2));
const cpu = Number(args.cpu ?? 6), runs = Number(args.runs ?? 3), n = Number(args.n ?? 400);
const views = String(args.views ?? 'canyon,high,top').split(',');
const dir = scratchDir('T08-cpu');
mkdirSync(dir, { recursive: true });
const entry = writeEntry(dir, ['air']);
writeFileSync(join(dir, 'app.js'), await bundle({ entry, dev: true }));
writeFileSync(join(dir, 'index.html'), pageFor('app.js'));
const browser = await launch('gpu');
try {
  for (const view of views) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await page.goto(fileUrl(join(dir, 'index.html'), `?view=${view}&t=12&q=${args.q ?? 2}`));
    await page.waitForFunction(() => !!window.__READY);
    await page.waitForTimeout(300);
    await throttleCpu(page, cpu);
    const times = [];
    for (let r = 0; r < runs; r++) {
      times.push(await page.evaluate((count) => {
        const f = window.__AIR;
        for (let i = 0; i < 50; i++) f();
        const t0 = performance.now();
        for (let i = 0; i < count; i++) f();
        return (performance.now() - t0) / count;
      }, n));
    }
    const info = await page.evaluate(() => window.__H.info());
    console.log(`${view.padEnd(8)} cpu x${cpu}  update ms per call: ${times.map((t) => t.toFixed(4)).join(' / ')}  entries ${info.sets[0]?.[0]} (near ${info.sets[0]?.[1]}), heroes ${info.sets[1]?.[0]}`);
    await page.close();
  }
} finally {
  await browser.close();
}
