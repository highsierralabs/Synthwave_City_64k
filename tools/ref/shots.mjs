// npm run ref:shots: the reference pictures. Renders every view of tools/ref/views.json (or the ones
// named) from the original's dev harness in the scratch copy, on the GPU, and writes
// docs/reference/<view>.png (and <view>--<layers>.png for the single-layer variants a view asks for).
// Owner: T01.
//
//   npm run ref:shots                       every view
//   npm run ref:shots -- --view street,top  some views
//   npm run ref:shots -- --out shots/T01    somewhere else (default docs/reference)
//   npm run ref:shots -- --cams             print the original's named cameras at the default seed
//
// Starts a static server on 127.0.0.1 (a free port in 5231..5239) for the length of the run and
// stops it. Fails if the renderer is not a hardware GPU (NVIDIA on this machine), if the page
// reports an error, or if a picture is nearly all black.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { isMain, parseArgs } from '../../scripts/lib/browser.mjs';
import { decodePng, formatStats, imageStats } from '../../scripts/lib/png.mjs';
import { REFERENCE_DIR, ROOT, pickViews, readViews } from './lib.mjs';
import { openOriginal } from './original.mjs';
import { encodePng } from './png-out.mjs';

/** File name of a view's picture: <name>.png, or <name>--a+b.png for a layer subset. */
export function shotName(view, layers = []) {
  return layers.length ? `${view.name}--${layers.join('+')}.png` : `${view.name}.png`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const session = await openOriginal({ mode: String(args.mode ?? 'gpu') });
  let failed = false;
  try {
    if (args.cams) {
      console.log(JSON.stringify(await session.cams(Number(args.seed ?? 1984))));
      return 0;
    }
    const views = pickViews(readViews(), args.view);
    const outDir = resolve(String(args.out ?? REFERENCE_DIR));
    mkdirSync(outDir, { recursive: true });
    console.log(`original's harness on ${session.base} (stopped at the end of this run)`);
    let renderer = '';
    for (const view of views) {
      for (const layers of [[], ...view.layers]) {
        const file = join(outDir, shotName(view, layers));
        const r = await session.shoot(view, { layers });
        renderer = r.renderer;
        const img = decodePng(r.png);
        // Re-encoded losslessly: about 4% smaller than Chromium's PNG, which matters for a folder
        // that is committed.
        writeFileSync(file, encodePng(img));
        const st = imageStats(img);
        const counts = r.info ? `  ${r.info.drawCalls} draws ${r.info.triangles} triangles` : '';
        console.log(`wrote ${relative(ROOT, file).replaceAll('\\', '/')}  ${formatStats(st)}${counts}`);
        for (const e of r.errors) { console.log(`  PAGE ERROR: ${String(e).slice(0, 400)}`); failed = true; }
        for (const w of r.warnings.slice(0, 5)) console.log(`  console warning: ${String(w).slice(0, 300)}`);
        if (!r.hardware) { console.log(`  FAIL: renderer is not a hardware GPU: ${r.renderer}`); failed = true; }
        if (st.black > 0.98) { console.log('  FAIL: the picture is nearly all black'); failed = true; }
      }
    }
    console.log(`renderer: ${renderer}`);
  } finally {
    await session.close();
  }
  return failed ? 1 : 0;
}

if (isMain(import.meta.url)) {
  try {
    process.exit(await main());
  } catch (error) {
    console.error(`ref:shots failed: ${error.message}`);
    process.exit(1);
  }
}
