// npm run compare: the original beside this build. For each view of tools/ref/views.json (or the
// ones named) renders this build's harness at the same seed, camera, time, mood and tier, puts the
// original on the left and this build on the right under a one-line caption, writes the pair and
// prints a similarity number (a guide only: tools/ref/README.md). Owner: T01.
//
//   npm run compare                                   every view, whole city
//   npm run compare -- --view street,top              some views
//   npm run compare -- --view street --layers sky,ground      only those layers on both sides
//                                                     (this build's names; post only if listed)
//   npm run compare -- --q medium --mood midnight --t 12 --size 448x998    override the view's
//   npm run compare -- --phone                        448 x 998 at Medium
//   npm run compare -- --out docs/compare             (default shots/compare)
//   npm run compare -- --live                         render the original now, not the stored picture
//   npm run compare -- --self low                     the original against itself at another tier
//                                                     (proves the tool before this build has layers)
//   npm run compare -- --mode software                both sides on SwiftShader
//
// The left side is the stored reference picture (docs/reference/<view>.png) when the request is
// exactly that view (no --layers, --q, --mood, --t, --size, --phone); otherwise the original is
// rendered live from the scratch copy (npm run ref:setup first), on a static server bound to
// 127.0.0.1 at a free port in 5231..5239 that stops when the command ends.
// Exits 1 if either page reports an error, or a renderer is not a hardware GPU in gpu mode.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { bundle, pageFor, parseLayers, scratchDir, writeEntry } from '../../scripts/lib/bundle.mjs';
import { fileUrl, isHardware, isMain, launch, parseArgs, watchConsole } from '../../scripts/lib/browser.mjs';
import { decodePng } from '../../scripts/lib/png.mjs';
import { COMMIT, REFERENCE_DIR, ROOT, buildQuery, pickViews, readViews, tierName, TIERS } from './lib.mjs';
import { openOriginal } from './original.mjs';
import { caption, captionFont, layout, similarity } from './similarity.mjs';

/** The view as this run renders it, with the command line's overrides applied. */
export function applyOverrides(view, args) {
  const v = { ...view };
  if (args.phone) { v.size = [448, 998]; v.q = 'medium'; }
  if (args.q !== undefined) v.q = tierName(args.q);
  if (args.mood !== undefined) v.mood = String(args.mood);
  if (args.t !== undefined) v.t = Number(args.t);
  if (args.size) v.size = String(args.size).split('x').map(Number);
  return v;
}

/** True when the stored reference picture can stand for the left side. */
export function useStored(args, layers) {
  return !args.live && !args.self && !layers.length && !args.phone
    && args.q === undefined && args.mood === undefined && args.t === undefined && !args.size;
}

/** Output file name of a pair. */
export function pairName(view, layers) {
  return layers.length ? `${view.name}--${layers.join('+')}.png` : `${view.name}.png`;
}

async function composite(browser, L, left, right, text) {
  const page = await browser.newPage({ viewport: { width: L.width, height: L.height }, deviceScaleFactor: 1 });
  try {
    const img = (buf, r) => `<img src="data:image/png;base64,${buf.toString('base64')}" style="position:absolute;left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px">`;
    const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const px = captionFont(L.caption.width, text.length);
    await page.setContent(`<!doctype html><body style="margin:0;background:#000;width:${L.width}px;height:${L.height}px;overflow:hidden">`
      + `<div style="position:absolute;left:0;top:0;width:${L.caption.width}px;height:${L.caption.height}px;background:#15121f;color:#e8e4f4;font:${px}px/${L.caption.height}px Consolas,ui-monospace,monospace;padding-left:8px;box-sizing:border-box;white-space:pre;overflow:hidden">${esc}</div>`
      + img(left.png, L.left) + img(right.png, L.right) + '</body>');
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    return await page.screenshot();
  } finally {
    await page.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const mode = String(args.mode ?? 'gpu');
  const layers = args.layers ? parseLayers(args.layers) : [];
  const views = pickViews(readViews(), args.view).map((v) => applyOverrides(v, args));
  const outDir = resolve(String(args.out ?? 'shots/compare'));
  mkdirSync(outDir, { recursive: true });
  const stored = useStored(args, layers) && mode === 'gpu';
  const selfTier = args.self ? (args.self === true ? null : tierName(args.self)) : undefined;

  let failed = false;
  let original = null;
  let browser = null;
  let dir = null;
  const renderers = new Set();
  try {
    browser = await launch(mode);
    let pageFile = null;
    if (selfTier === undefined) {
      // This build's harness with the layers asked for (all of them by default), bundled once.
      dir = scratchDir('compare');
      const entry = writeEntry(dir, layers.length ? layers : parseLayers('all'));
      writeFileSync(join(dir, 'app.js'), await bundle({ entry, dev: true }));
      writeFileSync(join(dir, 'index.html'), pageFor('app.js'));
      pageFile = join(dir, 'index.html');
    }
    const needOriginal = !stored || selfTier !== undefined || views.some((v) => !existsSync(join(REFERENCE_DIR, `${v.name}.png`)));
    if (needOriginal) {
      original = await openOriginal({ mode });
      console.log(`original's harness on ${original.base} (stopped at the end of this run)`);
    }

    for (const view of views) {
      // Left: the original.
      let left;
      const refFile = join(REFERENCE_DIR, `${view.name}.png`);
      if (stored && existsSync(refFile)) {
        left = { png: readFileSync(refFile), label: `original ${COMMIT.slice(0, 7)} (stored)` };
      } else {
        const r = await original.shoot(view, { layers });
        renderers.add(r.renderer);
        for (const e of r.errors) { console.log(`  original PAGE ERROR: ${String(e).slice(0, 400)}`); failed = true; }
        if (mode === 'gpu' && !r.hardware) { console.log(`  FAIL: original's renderer is not a hardware GPU: ${r.renderer}`); failed = true; }
        left = { png: r.png, label: `original ${COMMIT.slice(0, 7)}` };
      }

      // Right: this build, or the original at another tier.
      let right;
      if (selfTier !== undefined) {
        const tier = selfTier ?? TIERS[(TIERS.indexOf(view.q) + 2) % 3];
        const r = await original.shoot({ ...view, q: tier }, { layers });
        for (const e of r.errors) { console.log(`  original PAGE ERROR: ${String(e).slice(0, 400)}`); failed = true; }
        right = { png: r.png, label: `original at ${tier}` };
      } else {
        const [width, height] = view.size;
        const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
        const log = watchConsole(page);
        try {
          await page.goto(fileUrl(pageFile, '?' + buildQuery(view, { layers })), { waitUntil: 'load', timeout: 60000 });
          await page.waitForFunction(() => !!window.__READY, null, { timeout: 60000 });
          await page.waitForTimeout(Number(args.wait ?? 300));
          const png = await page.screenshot();
          const info = await page.evaluate(() => window.__H?.info() ?? null);
          const errs = await page.evaluate(() => window.__E ?? []);
          if (info) renderers.add(info.renderer);
          for (const e of [...errs, ...log.errors]) { console.log(`  this build ERROR: ${String(e).trim().slice(0, 400)}`); failed = true; }
          if (mode === 'gpu' && info && !isHardware(info.renderer)) { console.log(`  FAIL: this build's renderer is not a hardware GPU: ${info.renderer}`); failed = true; }
          const shown = info && !info.layers.length ? " (no layers)" : "";
          right = { png, label: `this build${shown}` };
        } finally {
          await page.close();
        }
      }

      const a = decodePng(left.png), b = decodePng(right.png);
      const score = similarity(a, b);
      const L = layout(a.width, a.height);
      const text = caption({ view: view.name, mood: view.mood, q: view.q, t: view.t, size: view.size, layers, left: left.label, right: right.label, score, where: L.where });
      const out = join(outDir, pairName(view, layers));
      writeFileSync(out, await composite(browser, L, { png: left.png }, { png: right.png }, text));
      console.log(`${view.name.padEnd(16)} similarity ${score.toFixed(1).padStart(5)} (guide only)  wrote ${relative(ROOT, out).replaceAll('\\', '/')}`);
    }
    for (const r of renderers) console.log(`renderer: ${r}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (original) await original.close();
    if (dir && !args.keep) rmSync(dir, { recursive: true, force: true });
  }
  return failed ? 1 : 0;
}

if (isMain(import.meta.url)) {
  try {
    process.exit(await main());
  } catch (error) {
    console.error(`compare failed: ${error.message}`);
    process.exit(1);
  }
}
