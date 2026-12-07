// Culled against whole in one page (plans/T08-air-traffic.md section 6), without reloading between
// the two pictures: verify's comparison across page loads shows a one-level flicker of a few pixels
// that also appears with every air draw switched off (plan section 9), so this runs both on the
// same page through window.__H.go. Owner: T08.
//
//   node tests/air/whole.mjs [--layers probe,air,post] [--mode gpu|software]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, pageFor, parseLayers, scratchDir, writeEntry } from '../../scripts/lib/bundle.mjs';
import { fileUrl, launch, parseArgs } from '../../scripts/lib/browser.mjs';
import { decodePng, diffImages } from '../../scripts/lib/png.mjs';

// verify.mjs VIEWS (importing verify.mjs runs it)
const VIEWS = [
  'view=high&t=5&q=2&mood=0',
  'view=away&t=40&q=2&mood=1',
  'view=sun&t=12.25&q=1&mood=0',
  'view=canyon&t=100&q=2&mood=2',
  'view=street&t=12.25&q=2&mood=1',
  'view=side&t=300&q=1&mood=0',
  'view=roof&t=60&q=2&mood=0',
  'view=mega&t=9&q=2&mood=2',
  'view=top&t=60&q=0&mood=0',
  'view=low&t=4095&q=1&mood=1',
  'view=edge&t=20&q=2&mood=0',
  'view=up&t=30&q=2&mood=0',
  'view=down&t=30&q=1&mood=2',
  'view=far&t=2000&q=2&mood=0',
  'cam=6390,80,10,0.8,-0.1&t=4095.9&q=2&mood=0',
  'cam=1900,90,700,2.2,-0.05&t=301.5&q=0&mood=2',
];

const args = parseArgs(process.argv.slice(2));
const dir = scratchDir('T08-whole');
const entry = writeEntry(dir, parseLayers(String(args.layers ?? 'probe,air,post')));
writeFileSync(join(dir, 'app.js'), await bundle({ entry, dev: true }));
writeFileSync(join(dir, 'index.html'), pageFor('app.js'));
const browser = await launch(String(args.mode ?? 'gpu'));
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  await page.goto(fileUrl(join(dir, 'index.html'), '?' + VIEWS[0]));
  await page.waitForFunction(() => !!window.__READY);
  const shoot = async (q) => {
    // Two draws, so the update sees this view's planes, then the picture.
    await page.evaluate((query) => { window.__H.go(query); window.__H.go(query); }, q);
    await page.waitForTimeout(200);
    return decodePng(await page.screenshot());
  };
  for (const v of VIEWS) {
    // --sabotage culls against half the view (engine whole = -1): the check must then fail.
    const culled = await shoot(v + (args.sabotage ? '&whole=-1' : ''));
    const whole = await shoot(v + '&whole=1');
    const again = await shoot(v + (args.sabotage ? '&whole=-1' : ''));
    const d = diffImages(culled, whole), s = diffImages(culled, again);
    const info = await page.evaluate(() => window.__H.info().sets.map((x) => x[0]).join('/'));
    if (d.differing || s.differing) failed++;
    console.log(`${d.differing || s.differing ? 'DIFF' : 'same'}  ${v.padEnd(48)} culled/whole ${d.differing} (max ${d.maxDiff}), culled/culled ${s.differing}; lists ${info}`);
  }
} finally {
  await browser.close();
}
console.log(failed ? `WHOLE FAILED (${failed})` : 'WHOLE OK');
process.exit(failed ? 1 : 0);
