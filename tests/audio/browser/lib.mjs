// Shared by T11's browser scripts: bundle the test page with the build's options, open it from disk
// in an engine, close everything after.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, pageFor, ROOT, scratchDir } from '../../../scripts/lib/bundle.mjs';
import { fileUrl, launchEngine, watchConsole } from '../../../scripts/lib/browser.mjs';

/** Bundles `entry` (DEV true, switches `off`) into .tmp/T11/<run>/ and returns the page path. */
export async function makePage(entry, off = [], name = 'page') {
  const dir = scratchDir('T11');
  const js = await bundle({ entry: join(ROOT, entry), dev: true, off });
  writeFileSync(join(dir, name + '.js'), js);
  writeFileSync(join(dir, name + '.html'), pageFor(name + '.js'));
  return join(dir, name + '.html');
}

/** Opens `page` in `engine` and runs fn(page, log); always closes the browser. */
export async function withPage(engine, page, fn, extraArgs = []) {
  const browser = await launchEngine(engine, 'gpu', extraArgs);
  try {
    const p = await browser.newPage();
    const log = watchConsole(p);
    await p.goto(fileUrl(page));
    try {
      await p.waitForFunction(() => window.__READY === true, null, { timeout: 30000 });
    } catch (e) {
      console.log('page never ready; console:', log.errors, log.warnings);
      throw e;
    }
    return await fn(p, log);
  } finally {
    await browser.close();
  }
}

export const STATION_NAMES = ['sunset', 'obsidian', 'velvet', 'starport', 'plaza'];
