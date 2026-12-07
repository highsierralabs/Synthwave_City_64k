// Rendering the original's dev harness (the static build in the scratch copy) in the cached Chromium
// on the GPU. Shared by ref:shots and compare. Owner: T01.
import { launch, isHardware, watchConsole } from '../../scripts/lib/browser.mjs';
import { COPY_HARNESS, originalQuery, requireCopy, startServer } from './lib.mjs';

/**
 * Opens a session: the harness served on a free port in 5231..5239 and one browser.
 * Returns { shoot(view, opts), cams(), close() }. Always call close(), which stops both.
 */
export async function openOriginal({ mode = 'gpu' } = {}) {
  requireCopy();
  const server = await startServer(COPY_HARNESS, { gzip: false });
  let browser;
  try {
    browser = await launch(mode);
  } catch (e) {
    await server.close();
    throw e;
  }
  const url = (query) => `${server.base}/dev/index.html?${query}`;

  /**
   * Renders one view (views.json entry) and writes a PNG. opts: { layers, q, mood, size, out, wait }.
   * Returns { png (Buffer), renderer, hardware, info, errors, warnings, query }.
   */
  async function shoot(view, { layers = [], q, mood, size, out, wait = 400 } = {}) {
    const [width, height] = size ?? view.size;
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const log = watchConsole(page);
    const query = originalQuery(view, { layers, q, mood });
    try {
      await page.goto(url(query), { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => window.__SC_READY === true, null, { timeout: 90000 });
      await page.waitForTimeout(wait);
      // The grade's grain is seeded by the frame counter (src/post/index.ts: frame % 251), so a
      // picture depends on how many frames were drawn before the capture. Stop the loop and draw
      // with the frozen clock until the last frame drawn is frame 0 mod 251: the same grain on
      // every run.
      await page.evaluate(() => {
        const e = window.__sc?.engine;
        if (!e) return;
        e.stop();
        do e.renderNow(); while ((e.stats.frames - 1) % 251 !== 0);
      });
      await page.waitForTimeout(80);
      const png = await page.screenshot(out ? { path: out } : {});
      const info = await page.evaluate(() => window.__sc?.info() ?? null);
      const pageErrors = await page.evaluate(() => window.__SC_ERRORS ?? []);
      const renderer = info?.renderer ?? '(no harness info)';
      return { png, renderer, hardware: isHardware(renderer), info, errors: [...pageErrors, ...log.errors], warnings: log.warnings, query };
    } finally {
      await page.close();
    }
  }

  /** The original's named views at a seed, as { name: [x, y, z, yaw, pitch] }. */
  async function cams(seed = 1984) {
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
    try {
      await page.goto(url(`seed=${seed}&hud=0&layers=&post=0`), { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => window.__SC_READY === true, null, { timeout: 90000 });
      return await page.evaluate(() => Object.fromEntries(Object.entries(window.__sc.views).map(([k, v]) => [k, [v.x, v.y, v.z, v.yaw, v.pitch]])));
    } finally {
      await page.close();
    }
  }

  async function close() {
    await browser.close().catch(() => {});
    await server.close();
  }
  return { shoot, cams, close, base: server.base, port: server.port };
}
