// npm run smoke: the packed file boots from file:// in three engines (R1, R5, R7). Owner: T00.
//
//   node scripts/smoke.mjs [--file dist/x.html] [--no-build] [--engines chromium,firefox,webkit]
//                          [--seconds 3] [--budget 18] [--phone] [--size WxH --q n]
//
// Product run, per engine (Chromium on the GPU, Firefox, WebKit), opened from file:// with every
// request logged: no console error, no page error, no shader log (window.__E), no request other
// than the file itself; the canvas gets its first frame (time to first frame printed: the first
// time the canvas is resized by the engine's first render, and "through the GPU": when a pixel
// read back after that frame returns, which waits for the GPU); frames keep coming; a picture with
// content once post and a layer are no longer stubs (dist/size.json lists the stubs; until then
// the picture is reported, not required). In Chromium the 95th percentile of frame intervals must
// be under --budget ms (vsync on; take it on an idle machine).
//   --phone  Chromium as a touch-first phone (448 x 998, ratio 3, touch, mobile): the product
//            starts at Medium (a 672 x 1497 drawing buffer, ratio cap 1.5) and draws at most 60
//            frames a second while the page ticks faster; then the harness (probe) with the saver
//            (cap 30) draws about 30, and uncapped draws every tick.
//   --size WxH --q n   the harness with the probe and every layer, live, at that viewport and
//            tier: the 95th percentile of frame intervals against --budget (R7: 2560x1440, q 2).
//
// Frames drawn are counted by wrapping requestAnimationFrame and WebGL2's clear() before the page
// runs: a tick that cleared anything drew a frame.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build, PRODUCT } from './build.mjs';
import { bundle, pageFor, parseLayers, ROOT, scratchDir, writeEntry } from './lib/bundle.mjs';
import { fileUrl, isHardware, isMain, launchEngine, parseArgs, watchConsole } from './lib/browser.mjs';
import { decodePng, formatStats, imageStats } from './lib/png.mjs';

// Injected before any page script: counts ticks and ticks that drew, and keeps frame intervals.
const COUNTER = `(() => {
  const S = window.__SMOKE = { ticks: 0, drawn: 0, intervals: [], first: -1, done: -1, t0: performance.now() };
  let drew = false, last = -1, ctx = null;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((ts) => {
    S.ticks++;
    drew = false;
    cb(ts);
    if (drew) {
      // The canvas was resized in this tick; the resize check below runs only after the tick, so
      // the first frame's time is taken here, before the read-back can delay it.
      if (S.first < 0) S.first = performance.now() - S.t0;
      // After the first frame, one pixel is read back, which waits until the GPU has finished it:
      // that includes work a driver defers to a program's first draw (ANGLE on D3D11 compiled a
      // vertex shader per program there, 1.7 s that the canvas resize did not show).
      if (S.done < 0) ctx.readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)), S.done = performance.now() - S.t0;
      S.drawn++;
      if (last >= 0) S.intervals.push(ts - last);
      last = ts;
    }
  });
  const clear = WebGL2RenderingContext.prototype.clear;
  WebGL2RenderingContext.prototype.clear = function (m) { drew = true; ctx = this; return clear.call(this, m); };
  const mo = new MutationObserver(() => {
    const c = document.querySelector('canvas');
    if (c && S.first < 0) {
      const check = () => { if (c.width !== 300 || c.height !== 150) { if (S.first < 0) S.first = performance.now() - S.t0; } else if (S.first < 0) setTimeout(check, 2); };
      check();
    }
  });
  mo.observe(document, { childList: true, subtree: true });
})();`;

const p95 = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] : NaN);

async function openCounted(browser, url, opts, seconds) {
  const context = await browser.newContext(opts);
  await context.addInitScript(COUNTER);
  const page = await context.newPage();
  const log = watchConsole(page);
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  // The page stays live while its programs compile (the app boots asynchronously), so wait for the
  // first frame before counting; a page that never draws fails the checks below after 60 s.
  await page.waitForFunction(() => window.__SMOKE.done >= 0, null, { timeout: 60000, polling: 50 }).catch(() => {});
  await page.waitForTimeout(500);
  await page.evaluate(() => { const S = window.__SMOKE; S.ticks = S.drawn = 0; S.intervals = []; });
  await page.waitForTimeout(seconds * 1000);
  const s = await page.evaluate(() => {
    const S = window.__SMOKE, c = document.querySelector('canvas');
    let renderer = 'no canvas';
    if (c) {
      const g = c.getContext('webgl2');
      const d = g && g.getExtension('WEBGL_debug_renderer_info');
      renderer = g ? String(g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : 'no WebGL2';
    }
    return { ticks: S.ticks, drawn: S.drawn, intervals: S.intervals, first: S.first, done: S.done, canvas: c ? [c.width, c.height] : null, renderer, E: window.__E ?? [] };
  });
  const png = await page.screenshot();
  return { page, context, log, requests, s, png };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const seconds = Number(args.seconds ?? 3);
  const budget = Number(args.budget ?? 18);
  let failed = false;
  const fail = (m) => { console.log(`FAIL: ${m}`); failed = true; };
  let file = resolve(String(args.file ?? join(ROOT, 'dist', PRODUCT)));
  if (!args.file && !args['no-build']) await build({ quiet: true });
  if (!existsSync(file)) throw new Error(`no file at ${file}`);
  const sizeJson = join(ROOT, 'dist', 'size.json');
  const stubs = !args.file && existsSync(sizeJson) ? JSON.parse(readFileSync(sizeJson, 'utf8')).stubs ?? [] : [];
  const pictureRequired = !stubs.includes('post') && ['sky', 'ground', 'buildings'].some((l) => !stubs.includes(l));
  const url = fileUrl(file);
  console.log(`file: ${file} (${readFileSync(file).length} bytes)${pictureRequired ? '' : '   picture not required yet: post or every layer is a stub'}`);

  const engines = String(args.engines ?? 'chromium,firefox,webkit').split(',');
  if (!args.phone && !args.size) {
    for (const engine of engines) {
      const browser = await launchEngine(engine);
      try {
        const r = await openCounted(browser, url, { viewport: { width: 1280, height: 720 } }, seconds);
        const st = imageStats(decodePng(r.png));
        const others = r.requests.filter((u) => u !== url);
        const p = p95(r.s.intervals);
        console.log(`${engine} ${browser.version()}: renderer ${r.s.renderer}`);
        console.log(`  first frame ${r.s.first.toFixed(0)} ms, through the GPU ${r.s.done.toFixed(0)} ms; ${r.s.drawn} frames drawn in ${r.s.ticks} ticks over ${seconds} s; frame interval p95 ${p.toFixed(1)} ms; canvas ${r.s.canvas}; ${formatStats(st)}`);
        if (engine === 'chromium' && !isHardware(r.s.renderer)) fail('chromium is not on the hardware GPU');
        if (r.s.first < 0) fail(`${engine}: no first frame (the canvas was never resized)`);
        if (r.s.drawn < 2) fail(`${engine}: frames are not coming`);
        for (const e of [...r.s.E, ...r.log.errors]) fail(`${engine}: ${e.slice(0, 300)}`);
        for (const u of others) fail(`${engine}: request to ${u.slice(0, 120)}`);
        if (pictureRequired && (st.mean < 2 || st.colours < 16)) fail(`${engine}: the frame is empty`);
        if (engine === 'chromium' && !(p < budget)) fail(`chromium: frame interval p95 ${p.toFixed(1)} ms is not under ${budget} ms`);
        await r.context.close();
      } finally {
        await browser.close();
      }
    }
  }

  if (args.phone) {
    const browser = await launchEngine('chromium');
    try {
      const phone = { viewport: { width: 448, height: 998 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
      const r = await openCounted(browser, url, phone, seconds);
      const fps = r.s.drawn / seconds, tps = r.s.ticks / seconds;
      console.log(`phone product: canvas ${r.s.canvas}; ${fps.toFixed(1)} frames/s drawn, ${tps.toFixed(1)} ticks/s`);
      if (!r.s.canvas || r.s.canvas[0] !== 672 || r.s.canvas[1] !== 1497) fail(`phone: drawing buffer ${r.s.canvas}, expected 672,1497 (Medium, ratio 1.5)`);
      if (fps > 61.5) fail(`phone: ${fps.toFixed(1)} frames a second is over the 60 cap`);
      if (tps < 90) console.log(`  note: the page ticked ${tps.toFixed(0)} times a second, so the cap was not exercised above 60`);
      for (const e of [...r.s.E, ...r.log.errors]) fail(`phone: ${e.slice(0, 300)}`);
      await r.context.close();
      // The saver and the uncapped loop, on the harness (the product's menu sets S[S_CAP]).
      const dir = scratchDir('smoke');
      writeFileSync(join(dir, 'h.js'), await bundle({ entry: writeEntry(dir, ['probe']), dev: true }));
      writeFileSync(join(dir, 'h.html'), pageFor('h.js'));
      for (const cap of [30, 60, 0]) {
        const context = await browser.newContext(phone);
        await context.addInitScript(COUNTER);
        const page = await context.newPage();
        await page.goto(fileUrl(join(dir, 'h.html'), '?view=high'));
        await page.waitForFunction(() => !!window.__READY);
        await page.evaluate((c) => window.__H.cap(c), cap);
        await page.waitForTimeout(500);
        const f0 = await page.evaluate(() => [window.__H.info().frames, window.__SMOKE.ticks, performance.now()]);
        await page.waitForTimeout(seconds * 1000);
        const f1 = await page.evaluate(() => [window.__H.info().frames, window.__SMOKE.ticks, performance.now()]);
        const dt = (f1[2] - f0[2]) / 1000, fps = (f1[0] - f0[0]) / dt, tps = (f1[1] - f0[1]) / dt;
        console.log(`phone harness cap ${cap || 'off'}: ${fps.toFixed(1)} frames/s drawn, ${tps.toFixed(1)} ticks/s`);
        if (cap && Math.abs(fps - cap) > cap * 0.06 && tps > cap * 1.5) fail(`cap ${cap}: ${fps.toFixed(1)} frames a second`);
        if (!cap && fps < tps * 0.95) fail(`uncapped: ${fps.toFixed(1)} frames for ${tps.toFixed(1)} ticks`);
        await context.close();
      }
      rmSync(dir, { recursive: true, force: true });
      console.log('phone: a forced slow frame lowering the scale is the governor\'s (T14); src/gov.ts is still a stub, not checked');
    } finally {
      await browser.close();
    }
  }

  if (args.size) {
    const [w, h] = String(args.size).split('x').map(Number);
    const browser = await launchEngine('chromium');
    const dir = scratchDir('smoke');
    try {
      writeFileSync(join(dir, 'h.js'), await bundle({ entry: writeEntry(dir, parseLayers('probe,all')), dev: false }));
      writeFileSync(join(dir, 'h.html'), pageFor('h.js'));
      const r = await openCounted(browser, fileUrl(join(dir, 'h.html'), `?view=high&q=${args.q ?? 2}`), { viewport: { width: w, height: h } }, seconds);
      const p = p95(r.s.intervals);
      console.log(`harness ${w}x${h} tier ${args.q ?? 2}: renderer ${r.s.renderer}; ${r.s.drawn} frames in ${seconds} s; p95 ${p.toFixed(1)} ms (budget ${budget})`);
      if (!(p < budget)) fail(`p95 ${p.toFixed(1)} ms is not under ${budget} ms`);
      for (const e of [...r.s.E, ...r.log.errors]) fail(e.slice(0, 300));
      await r.context.close();
    } finally {
      await browser.close();
      rmSync(dir, { recursive: true, force: true });
    }
  }
  console.log(failed ? 'SMOKE FAILED' : 'SMOKE OK');
  return failed ? 1 : 0;
}

if (isMain(import.meta.url)) process.exit(await main());
