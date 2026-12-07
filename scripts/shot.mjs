// Screenshots of the unminified sources. Owner: T00. Self-contained: bundles the harness with the
// layers you name into .tmp/shot/<run>/, opens it from disk (file://) in the cached Chromium,
// prints the renderer, console errors and warnings, shader logs (window.__E), image statistics,
// draw calls, vertices and triangles per layer and pass, and the sets' list lengths, and writes
// PNGs. No server, so any number of agents can run it at once.
//
//   node scripts/shot.mjs --layers sky,ground,buildings --view street --t 12 --out shots/T06/a.png
//
//   --layers a,b      src/<name> or dev/harness/<name> (probe); `all` = every product layer + post;
//                     `none` (or nothing) = no layer: the engine alone
//   --cam x,y,z,yaw,pitch[,roll,fov]   pose (fov in degrees)    --view name  (dev/harness/views.ts)
//   --t seconds       time of the (first) frame; time is frozen (default 10)
//   --q 0|1|2         tier (default 2)          --mood n   0 sunset, 1 midnight, 2 miami
//   --seed n          city seed                  --post 0   leave post out (plain blit)
//   --whole 1         every set drawn whole (no culling)
//   --param k=v       passed to the harness URL for layers' DEV code (repeatable)
//   --off FEAT_X      bundle with a feature switch off (repeatable)
//   --size WxH        viewport in CSS pixels, device scale 1 (default 1600x900; keep <= 1920 wide)
//   --dpr n           device scale factor (default 1)
//   --frames N        a sequence of N frames: name_0.png .. name_N-1.png
//   --dt s            time step between frames (default 0)    --move dx,dy,dz  camera step per frame
//   --tour 1          include src/camera and let it drive
//   --cpu N           slow the CPU N times (CDP) for the timings printed
//   --wait ms         extra wait before the first capture (default 300)
//   --mode gpu|software|nowebgl   (default gpu)
//   --keep 1          keep the bundle in .tmp/shot/ for inspection
//   --out path.png    (default shots/shot.png)
//
// Exits 1 if the page reported an error, a shader failed, or a capture failed.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { bundle, pageFor, parseLayers, ROOT, scratchDir, writeEntry } from './lib/bundle.mjs';
import { fileUrl, isHardware, isMain, launch, parseArgs, throttleCpu, watchConsole } from './lib/browser.mjs';
import { decodePng, formatStats, imageStats } from './lib/png.mjs';

/** The harness query for a parsed argument set (shared with verify and smoke). */
export function harnessQuery(args, t) {
  return [
    args.cam ? `cam=${args.cam}` : `view=${args.view ?? 'high'}`,
    `t=${t}`,
    `q=${args.q ?? 2}`,
    `mood=${args.mood ?? 0}`,
    args.seed !== undefined ? `seed=${args.seed}` : '',
    args.post !== undefined ? `post=${args.post}` : '',
    args.whole ? `whole=1` : '',
    args.tour ? 'tour=1' : '',
    ...(args.param ?? []).map(String),
  ].filter(Boolean).join('&');
}

/** Formats the sets of info().sets ([entries, near entries, records, cell-listed, instances per
 *  entry]) with the layer each belongs to. A list the engine fills from cells holds record ids, so
 *  "N of R records"; a list its layer fills holds entries the layer encodes (lanes, slots, beams),
 *  which are not records, so its entries and the records of the set are given apart. */
export function formatSets(sets, names = []) {
  return sets.map((s, k) => {
    const who = `  set ${k}${names[k] ? ` (${names[k]})` : ''}`;
    if (s[3] ?? 1) return `${who}: ${s[0]} of ${s[2]} records listed from cells, ${s[1]} near`;
    const inst = (s[4] ?? 1) > 1 ? ` x ${s[4]} instances = ${s[0] * s[4]} instances` : '';
    return `${who}: ${s[0]} entries filled by the layer${inst}, ${s[1]} near; the set holds ${s[2]} records`;
  });
}

/** Formats the per-layer counters of info().stats. */
export function formatCounts(stats) {
  const rows = [];
  let d = 0, v = 0, tr = 0;
  for (const [name, r] of Object.entries(stats)) {
    rows.push(`  ${name.padEnd(10)} main ${r[0]} draws ${Math.round(r[1])} vertices ${Math.round(r[2])} triangles   mirror ${r[3]} draws ${Math.round(r[4])} vertices ${Math.round(r[5])} triangles`);
    d += r[0] + r[3];
    v += r[1] + r[4];
    tr += r[2] + r[5];
  }
  rows.push(`  total      ${d} draws ${Math.round(v)} vertices ${Math.round(tr)} triangles`);
  return rows.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (process.argv.length <= 2) {
    console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
    return 0;
  }
  const layers = parseLayers(args.layers);
  const tour = args.tour === '1' || args.tour === true;
  const [width, height] = String(args.size ?? '1600x900').split('x').map(Number);
  const frames = Number(args.frames ?? 1);
  const dt = Number(args.dt ?? 0);
  const t0 = Number(args.t ?? 10);
  const move = args.move ? String(args.move).split(',').map(Number) : [0, 0, 0];
  const out = resolve(String(args.out ?? 'shots/shot.png'));
  mkdirSync(dirname(out), { recursive: true });
  const query = harnessQuery(args, t0);

  const dir = scratchDir('shot');
  let failed = false;
  const lines = [];
  let browser;
  try {
    const entry = writeEntry(dir, layers, { tour });
    const js = await bundle({ entry, dev: true, off: (args.off ?? []).map(String) });
    writeFileSync(join(dir, 'app.js'), js);
    writeFileSync(join(dir, 'index.html'), pageFor('app.js'));

    browser = await launch(String(args.mode ?? 'gpu'));
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(args.dpr ?? 1) });
    const log = watchConsole(page);
    await throttleCpu(page, Number(args.cpu ?? 1));
    await page.goto(fileUrl(join(dir, 'index.html'), '?' + query), { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => !!window.__READY, null, { timeout: 60000 });
    await page.waitForTimeout(Number(args.wait ?? 300));

    for (let i = 0; i < frames; i++) {
      if (i > 0) await page.evaluate(([t, x, y, z]) => window.__H.step(t, x, y, z), [t0 + i * dt, move[0], move[1], move[2]]);
      const file = frames > 1 ? out.replace(/\.png$/i, `_${i}.png`) : out;
      const png = await page.screenshot({ path: file });
      const info = await page.evaluate(() => window.__H?.info());
      const pose = info ? `  pose ${info.pose.join(',')}  cpu ${info.ms} ms` : '';
      lines.push(`wrote ${file}  ${formatStats(imageStats(decodePng(png)))}${pose}`);
      if (info && i === frames - 1) {
        lines.push(formatCounts(info.stats));
        lines.push(...formatSets(info.sets, info.setLayers));
      }
    }
    const info = await page.evaluate(() => window.__H?.info());
    if (info) {
      lines.push(`renderer: ${info.renderer}${isHardware(info.renderer) ? '' : '   WARNING: not a hardware GPU; timings mean nothing'}`);
      lines.push(`layers: ${info.layers.join(', ') || '(none)'}   scene ${info.scene}   tier ${info.tier}   boxes ${info.boxes}   megas ${info.megas}   query ?${query}`);
    } else lines.push('no harness info (no WebGL2?)');
    const errors = await page.evaluate(() => window.__E ?? []);
    for (const e of errors) { lines.push(`SHADER ERROR: ${e.trim()}`); failed = true; }
    for (const e of log.errors) { lines.push(`CONSOLE ERROR: ${e.slice(0, 800)}`); failed = true; }
    for (const w of log.warnings.slice(0, 20)) lines.push(`console warning: ${w.slice(0, 400)}`);
  } catch (error) {
    lines.push(`shot failed: ${error.message.split('\n')[0]}`);
    failed = true;
  } finally {
    if (browser) await browser.close();
    if (!args.keep) rmSync(dir, { recursive: true, force: true });
  }
  for (const line of lines) console.log(line);
  return failed ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  process.exit(await main());
}
