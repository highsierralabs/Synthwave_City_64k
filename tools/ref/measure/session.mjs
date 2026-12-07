// One measuring session: a fresh Chromium on the GPU (a throwaway profile, so caches start cold),
// one page at a view, the wrappers injected before any page code runs, a CDP session. Generic:
// nothing here knows about three.js or either build. Owner: T01 (from the design phase's
// .tmp/perf-baseline/lib.mjs).
import { readFileSync } from 'node:fs';
import { launch } from '../../../scripts/lib/browser.mjs';
import { sleep } from '../lib.mjs';

const GLWRAP = readFileSync(new URL('./glwrap.js', import.meta.url), 'utf8');
const AUDIOWRAP = readFileSync(new URL('./audiowrap.js', import.meta.url), 'utf8');

/** P = the phone (Pixel 9 Pro XL CSS size, ratio 3, touch), D = a desktop; the rest for size sweeps. */
export const VIEWS = {
  P: { viewport: { width: 448, height: 998 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  D: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  Q: { viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  U: { viewport: { width: 3840, height: 2160 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  S: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  T: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};

/**
 * opts: view (a VIEWS key), vsyncOff, gl (inject the GL wrapper, default true), glcfg (its
 * configuration), audio (inject the audio wrapper), mode ('gpu').
 * Returns { browser, context, page, cdp, errors, close() }.
 */
export async function open(opts = {}) {
  const view = VIEWS[opts.view ?? 'P'];
  if (!view) throw new Error(`unknown view ${opts.view} (${Object.keys(VIEWS).join(', ')})`);
  const args = ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info',
    ...(opts.vsyncOff ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])];
  const browser = await launch(opts.mode ?? 'gpu', args);
  try {
    const context = await browser.newContext({ ...view });
    if (opts.gl !== false) await context.addInitScript(`window.__GLW_CFG = ${JSON.stringify(opts.glcfg ?? {})};\n${GLWRAP}`);
    if (opts.audio) await context.addInitScript(AUDIOWRAP);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const cdp = await context.newCDPSession(page);
    const close = async () => { await browser.close().catch(() => {}); };
    return { browser, context, page, cdp, errors, close };
  } catch (e) {
    await browser.close().catch(() => {});
    throw e;
  }
}

/**
 * Waits until the page is drawing: its own ready flag (the original's __SC_READY, this build's
 * harness __READY) if it sets one, else, with the GL wrapper, 30 frames that drew something, else
 * 8 seconds.
 */
export async function waitReady(page, timeout = 120000) {
  await page.waitForFunction(() => window.__SC_READY === true || window.__READY === true
    || (window.__glw && (window.__glw.drawFrames > 30 || performance.now() > 15000))
    || (!window.__glw && performance.now() > 8000), null, { timeout, polling: 200 });
}

/** Clicks a selector if it is visible (the original's #enter), else the middle of the page. */
export async function enter(page, selector) {
  const el = selector ? await page.$(selector) : null;
  if (el && (await el.isVisible())) await el.click();
  else {
    const vp = page.viewportSize();
    await page.mouse.click(vp.width / 2, vp.height / 2);
  }
}

export async function metrics(cdp) {
  const { metrics: m } = await cdp.send('Performance.getMetrics');
  const o = {};
  for (const x of m) o[x.name] = x.value;
  return o;
}

/** The renderer string, timer-query support and extensions, from a fresh context (GL wrapper's). */
export async function rendererInfo(page) {
  return page.evaluate(() => {
    if (window.__glw) return window.__glw.info();
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return { renderer: 'no webgl2' };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return { renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), timerQuery: !!gl.getExtension('EXT_disjoint_timer_query_webgl2') };
  });
}

export { sleep };
