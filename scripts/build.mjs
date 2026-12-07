// npm run build: the one file (architecture.md 2.1 to 2.3). Owner: T00.
//
//   src/main.ts --esbuild (DEV=false, one flat scope; feature switches decided; every .glsl through
//     tools/glslmin with one name map) --terser (each option set in lib/bundle.mjs) --quick size each
//     --> smallest --pack (tools/pack: utf16l, zopfli level max) --> dist/
//
// Writes dist/synthwave-city-64k.html (the product), dist/app.js (the winning minified text, for
// reading) and dist/size.json, and prints the size, the change since the previous dist/size.json
// and the room under 65,536. Exits 1 above the cap (R1).
//
//   node scripts/build.mjs [--off FEAT_X ...] [--no-rename] [--level fast|normal|max]
//   node scripts/build.mjs --lab     (npm run lab) only the lab pages, dist/lab.html and
//                                    dist/lab-release.html (T14; see buildLab below)
//
// Reproducible: the same sources give the same bytes (no timestamps, no random names).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, freshImport, isStub, minifyJs, MODULES, ROOT } from './lib/bundle.mjs';
import { isMain, parseArgs } from './lib/browser.mjs';
import { pictureSwitches } from './lib/features.mjs';

export const CAP = 65536;
export const PRODUCT = 'synthwave-city-64k.html';
const fmt = (n) => n.toLocaleString('en-US');

/** Runs the whole pipeline on `entry`. Returns the outputs; writes nothing.
 *  `sets`: terser option set names to try (all by default). `level`: pack level. `off`: switches
 *  turned off. `stubs`: modules replaced (Map path -> text; size). `stubbed`: GLSL path prefixes
 *  left out of the shader set (size). */
export async function buildFile({ entry = join(ROOT, 'src', 'main.ts'), rename = true, withDev = false, sabotage = false, sets, level = 'max', off = [], stubs, stubbed = [] } = {}) {
  const js = await bundle({ entry, dev: false, glsl: { rename, withDev, sabotage, stubbed }, flat: true, off, stubs });
  const { pack, quickSize } = await freshImport('tools/pack/index.mjs');
  const candidates = (await minifyJs(js, sets)).map((c) => ({ ...c, quick: quickSize(c.code) }));
  candidates.sort((a, b) => a.quick - b.quick || (a.name < b.name ? -1 : 1));
  const best = candidates[0];
  const main = await pack(best.code, { container: 'utf16l', level });
  return { bundled: js, best, candidates, main };
}

/** The product build into dist/. Returns the size record. */
export async function build({ rename = true, quiet = false, off = [], level = 'max' } = {}) {
  const dist = join(ROOT, 'dist');
  mkdirSync(dist, { recursive: true });
  const sizeFile = join(dist, 'size.json');
  const previous = existsSync(sizeFile) ? JSON.parse(readFileSync(sizeFile, 'utf8')) : null;
  const r = await buildFile({ rename, off, level });
  writeFileSync(join(dist, PRODUCT), r.main.html);
  writeFileSync(join(dist, 'app.js'), r.best.code);
  const record = {
    bytes: r.main.html.length,
    cap: CAP,
    room: CAP - r.main.html.length,
    container: r.main.container,
    deflated: r.main.deflated,
    overhead: r.main.overhead,
    compressor: r.main.compressor,
    minified: Buffer.byteLength(r.best.code),
    bundled: Buffer.byteLength(r.bundled),
    terser: r.best.name,
    candidates: Object.fromEntries(r.candidates.map((c) => [c.name, c.quick])),
    rename,
    off,
    stubs: MODULES.filter(([, path]) => isStub(path)).map(([name]) => name),
  };
  writeFileSync(sizeFile, JSON.stringify(record, null, 2) + '\n');
  if (!quiet) {
    const change = previous ? record.bytes - previous.bytes : null;
    console.log(`dist/${PRODUCT}  ${fmt(record.bytes)} bytes   change ${change === null ? 'n/a (first build)' : (change > 0 ? '+' : '') + fmt(change)}   ` +
      `room under ${fmt(CAP)}: ${fmt(record.room)}`);
    console.log(`  container ${record.container}: deflate ${fmt(record.deflated)} (${record.compressor}) + overhead ${fmt(record.overhead)};  ` +
      `minified ${fmt(record.minified)} (terser ${record.terser}; quick sizes ${r.candidates.map((c) => `${c.name} ${fmt(c.quick)}`).join(', ')});  ` +
      `bundled ${fmt(record.bundled)}${rename ? '' : ';  shaders not renamed'}`);
    if (off.length) console.log(`  switches off: ${off.join(', ')}`);
    if (record.stubs.length) console.log(`  still stubs: ${record.stubs.join(', ')}`);
    if (record.bytes > CAP) console.log(`OVER THE ${fmt(CAP)}-BYTE CAP by ${fmt(record.bytes - CAP)}`);
  }
  return record;
}

/** The lab pages (plans/T14-performance.md M1): dev/lab bundled with DEV on into dist/lab.html,
 *  with every picture switch on (and the governor's probe), and dist/lab-release.html, with the
 *  switches as src/features.ts sets them. Shaders minified as in the product; the script is not
 *  minified or packed, and neither file is size-capped or shipped. Each opens from file:// and over
 *  http. Returns [[file, bytes], ...]. */
export async function buildLab({ quiet = false } = {}) {
  const dist = join(ROOT, 'dist');
  mkdirSync(dist, { recursive: true });
  const out = [];
  for (const [file, on, set] of [['lab.html', [...pictureSwitches(ROOT), 'FEAT_PROBE'], 'all'], ['lab-release.html', [], 'release']]) {
    const js = await bundle({ entry: join(ROOT, 'dev', 'lab', 'index.ts'), dev: true, glsl: { rename: true }, on });
    const html = '<!doctype html><meta charset="utf-8"><title>Synthwave City 64k lab</title>' +
      `<script>var LABSET=${JSON.stringify(set)}</script><script>${js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>\n`;
    writeFileSync(join(dist, file), html);
    out.push([file, Buffer.byteLength(html)]);
    if (!quiet) console.log(`dist/${file}  ${fmt(Buffer.byteLength(html))} bytes  (${set === 'all' ? 'every picture switch on' : 'the release switch set'}; DEV, not capped, not shipped)`);
  }
  return out;
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (args.lab) {
    try {
      await buildLab();
      process.exit(0);
    } catch (error) {
      console.error(`LAB BUILD FAILED: ${error.message}`);
      if (error.errors) for (const e of error.errors) console.error(`  ${e.location?.file ?? ''}:${e.location?.line ?? ''} ${e.text}`);
      process.exit(1);
    }
  }
  try {
    const record = await build({ rename: !args['no-rename'], off: (args.off ?? []).map(String), level: String(args.level ?? 'max') });
    process.exit(record.bytes > CAP ? 1 : 0);
  } catch (error) {
    console.error(`BUILD FAILED: ${error.message}`);
    if (error.errors) for (const e of error.errors) console.error(`  ${e.location?.file ?? ''}:${e.location?.line ?? ''} ${e.text}`);
    process.exit(1);
  }
}
