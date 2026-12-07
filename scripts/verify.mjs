// npm run verify: the packed build draws the same pixels as the unminified sources, and the
// visible lists draw the same pixels as whole sets (R8, design 3.5, 6.1). Owner: T00.
//
// One harness entry with every product layer, post and the probe is built twice:
//   reference  esbuild only (DEV=false), shaders as written, a plain page with a script file;
//   packed     the product pipeline: shaders minified with one name map, terser (the set the last
//              product build shipped, from dist/size.json: run npm run build first, as the gate does),
//              tools/pack utf16l (level fast: the container is proven by the tests, the pipeline here).
// Both are opened from file:// on the GPU at fixed cameras, times, tiers and moods, and every pixel
// is compared: any difference fails. Then the reference is shot again with every set drawn whole
// (`whole=1`: no culling, the same order), which must also give identical pixels. A reference frame
// that is nearly black fails too: comparing two empty frames proves nothing.
//
//   node scripts/verify.mjs [--layers probe,all] [--no-rename] [--sabotage] [--keep] [--size 960x540]
//                           [--mode gpu|software] [--tries 5]
//
// --tries: pictures of each page at most when a pair differs (see compare() for why); a pass is
// always an identical pair.
// --sabotage breaks one shader rename on purpose (lib/bundle.mjs) and culls the lists against half
// the view (whole=-1), to show both comparisons can fail.
// The packed harness runs with DEV false, so the whole-set comparison uses a DEV reference build.
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildFile, releaseSets } from './build.mjs';
import { bundle, pageFor, parseLayers, scratchDir, writeEntry } from './lib/bundle.mjs';
import { fileUrl, isHardware, launch, parseArgs, watchConsole } from './lib/browser.mjs';
import { decodePng, diffImages, formatStats, imageStats } from './lib/png.mjs';

/** The fixed views: the original's named views, the tile's edge, straight up and down, loop time
 *  4095 s, every tier and mood. At least 12 (plans/T00-foundation.md M2). */
export const VIEWS = [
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

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const layers = parseLayers(args.layers ?? 'probe,all');
  const [width, height] = String(args.size ?? '960x540').split('x').map(Number);
  const dir = scratchDir('verify');
  let failed = false;
  const fail = (m) => { console.log(`FAIL: ${m}`); failed = true; };
  let browser, soft = null;
  const gpuOnly = [];
  try {
    const entry = writeEntry(dir, layers);
    writeFileSync(join(dir, 'reference.js'), await bundle({ entry, dev: false }));
    writeFileSync(join(dir, 'reference.html'), pageFor('reference.js'));
    writeFileSync(join(dir, 'dev.js'), await bundle({ entry, dev: true }));
    writeFileSync(join(dir, 'dev.html'), pageFor('dev.js'));
    // Review round 8: the terser set the last product build shipped (dist/size.json), not the fast
    // pack's quick ranking, which can choose another.
    const packed = await buildFile({ entry, rename: !args['no-rename'], withDev: true, sabotage: !!args.sabotage, level: 'fast', sets: releaseSets() });
    writeFileSync(join(dir, 'packed.html'), packed.main.html);
    console.log(`layers: ${layers.join(', ')}`);
    console.log(`packed harness: ${packed.main.html.length} bytes (${packed.main.container}, terser ${packed.best.name}); reference script ${packed.bundled.length} chars`);

    browser = await launch(String(args.mode ?? 'gpu'));
    let renderer = '';
    const shoot = async (name, query, b = browser) => {
      const page = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      const log = watchConsole(page);
      try {
        // A page error before the first frame (an exception in some init) means __READY never comes:
        // fail at once with the error, not after a 60 s wait with no reason given.
        const crashed = new Promise((_, reject) => page.on('pageerror', (e) => reject(new Error(`${name}?${query}: page error before the first frame: ${e.message}`))));
        crashed.catch(() => {});
        await page.goto(fileUrl(join(dir, name), '?' + query), { waitUntil: 'load', timeout: 60000 });
        await Promise.race([page.waitForFunction(() => !!window.__READY, null, { timeout: 60000 }), crashed]).catch((e) => {
          throw new Error(`${e.message.split('\n')[0]}${log.errors.length ? `; console errors: ${log.errors.join(' | ').slice(0, 400)}` : ''}`);
        });
        await page.waitForTimeout(150);
        const png = await page.screenshot();
        const info = await page.evaluate(() => window.__H?.info());
        if (info && b === browser) renderer = info.renderer;
        const errors = [...(await page.evaluate(() => window.__E ?? [])), ...log.errors];
        return { img: decodePng(png), png, errors, info };
      } finally {
        await page.close();
      }
    };
    // Two pages pass only when some picture of one is identical, pixel for pixel, to some picture of
    // the other. A differing pair is shot again, both pages afresh, up to TRIES pictures each, and
    // every new picture is compared with every picture of the other page. Why (plans/T00-foundation.md,
    // section 9 and Decision log, 2026-12-06 maintenance pass): on this machine's GPU one page with
    // identical inputs (F, P, S read back equal) draws one of two pictures, switching between loads and
    // over time within one load; SwiftShader always draws one. The two pictures differ by one level in
    // 1 to 145 pixels, and by up to 12 levels in about 2% of the pixels where post's grain hash amplifies
    // it. A real fault (a renamed shader that computes something else, a list that drops what is in
    // view) gives no identical pair however often it is shot. No pixel or level threshold exists.
    // When the GPU gives no identical pair in TRIES pictures each (seen once in four whole-app runs,
    // a 1-pixel, one-level pair at `roof`), the same two pages are drawn on SwiftShader, which is
    // deterministic, and the comparison passes only if those two pictures are identical. It is
    // printed as `same*` and counted at the end, so the GPU-only difference stays visible. In
    // `--mode software` there is no second witness: the first rasteriser is already SwiftShader.
    const TRIES = Number(args.tries ?? 5);
    const compare = async (label, query, nameA, queryA, nameB, queryB, k, first) => {
      const as = [first[0]], bs = [first[1]];
      let d = diffImages(as[0].img, bs[0].img);
      let best = d;
      while (d.differing > 0 && as.length < TRIES) {
        const a = await shoot(nameA, queryA), b = await shoot(nameB, queryB);
        for (const x of [...bs, b]) {
          const e = diffImages(a.img, x.img);
          if (e.differing < best.differing) best = e;
        }
        for (const x of as) {
          const e = diffImages(x.img, b.img);
          if (e.differing < best.differing) best = e;
        }
        as.push(a);
        bs.push(b);
        d = best;
      }
      const note = as.length > 1 ? `first ${diffImages(as[0].img, bs[0].img).differing} differing; ${as.length} pictures each, closest pair: ` : '';
      let witness = '';
      if (d.differing > 0 && String(args.mode ?? 'gpu') === 'gpu') {
        soft ??= await launch('software');
        const sa = await shoot(nameA, queryA, soft), sb = await shoot(nameB, queryB, soft);
        const s = diffImages(sa.img, sb.img);
        witness = `; on SwiftShader ${s.differing ? `DIFF ${s.differing}/${s.total}, max ${s.maxDiff}` : `identical (GPU closest pair: ${d.differing} differing, max ${d.maxDiff})`}`;
        if (!s.differing) gpuOnly.push(`${label} ?${query}`);
        d = s.differing ? d : s;
      }
      const mark = d.differing ? 'DIFF ' : witness ? 'same*' : 'same ';
      console.log(`${mark} ${label.padEnd(15)} ?${query}   ${note}differing ${d.differing}/${d.total}, max ${d.maxDiff}${witness}`);
      if (d.differing > 0) {
        fail(`${label} differs at ?${query}`);
        if (args.keep) {
          writeFileSync(join(dir, `${k}-a.png`), as[0].png);
          writeFileSync(join(dir, `${k}-b.png`), bs[0].png);
        }
      }
      return as[0];
    };
    let k = 0;
    for (const query of VIEWS) {
      const ref = await shoot('reference.html', query);
      const got = await shoot('packed.html', query);
      for (const e of ref.errors) fail(`reference error: ${e.trim().slice(0, 300)}`);
      for (const e of got.errors) fail(`packed error: ${e.trim().slice(0, 300)}`);
      await compare('packed', query, 'reference.html', query, 'packed.html', query, k, [ref, got]);
      const cq = query + (args.sabotage ? '&whole=-1' : '');
      const culled = await compare('culled/whole', query, 'dev.html', cq, 'dev.html', query + '&whole=1', k + 100,
        [await shoot('dev.html', cq), await shoot('dev.html', query + '&whole=1')]);
      const s = imageStats(ref.img);
      const sets = culled.info ? culled.info.sets.map((x) => `${x[0]}/${x[2]}`).join(' ') : '';
      console.log(`      reference ${formatStats(s)}   lists culled ${sets}`);
      if (s.mean < 2 || s.colours < 16) fail(`reference frame at ?${query} is nearly empty; the comparison proves nothing`);
      k++;
    }
    console.log(`renderer: ${renderer}${isHardware(renderer) ? '' : '   (not a hardware GPU)'}`);
    if (gpuOnly.length) console.log(`same* ${gpuOnly.length}: no identical pair on the GPU, identical on SwiftShader (${gpuOnly.join('; ')})`);
  } catch (error) {
    fail(error.message.split('\n')[0]);
  } finally {
    if (browser) await browser.close();
    if (soft) await soft.close();
    if (args.keep) console.log(`kept ${dir}`);
    else rmSync(dir, { recursive: true, force: true });
  }
  console.log(failed ? 'VERIFY FAILED' : 'VERIFY OK');
  return failed ? 1 : 0;
}

process.exit(await main());
