// Texture units survive the helper (src/gl.ts). Owner: T00. Part of `npm run gate`.
//
//   node tests/engine/units-gpu.mjs [--mode gpu|software]
//
// A layer binds a texture to its unit once (bindTex) and expects it to stay there. Creating or
// resizing a texture (tex, canvasTex, floatTex, target, also a resize in place) and rebuilding a mip
// chain (mipmaps) must therefore never change what units 0 to 6 hold. This page binds a different
// texture to each of units 0..6, calls every helper, and reads the bindings back. Before the fix
// (2026-12-06, maintenance pass) texParams bound the new texture to whichever unit was active, so
// the last unit bindTex touched lost its texture (plans/T10-holograms.md section 9).
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, pageFor, scratchDir } from '../../scripts/lib/bundle.mjs';
import { fileUrl, launch, parseArgs, ROOT } from '../../scripts/lib/browser.mjs';

const args = parseArgs(process.argv.slice(2));
const dir = scratchDir('units');
const gl = join(ROOT, 'src', 'gl.ts').replaceAll('\\', '/');
writeFileSync(join(dir, 'entry.ts'), `
import { bindTex, canvasTex, floatTex, gl, glInit, mipmaps, target, tex } from '${gl}';
const c = document.createElement('canvas');
document.body.append(c);
const out: string[] = [];
if (!glInit(c)) out.push('no WebGL2');
else {
  const own: WebGLTexture[] = [];
  for (let u = 0; u < 7; u++) own.push(tex(1, 1, new Uint8Array(4)));
  const check = (what: string): void => {
    for (let u = 0; u < 7; u++) {
      gl.activeTexture(33984 + u);
      if (gl.getParameter(32873) !== own[u]) out.push(what + ' changed unit ' + u); // TEXTURE_BINDING_2D
    }
  };
  const bindAll = (last: number): void => {
    // Bind every unit, the unit 'last' last, so it is the active one when the helper runs.
    for (let u = 0; u < 7; u++) if (u !== last) bindTex(u, own[u]!);
    bindTex(last, own[last]!);
  };
  const cv = document.createElement('canvas');
  cv.width = cv.height = 4;
  const calls: [string, () => void][] = [
    ['tex', () => { tex(2, 2, new Uint8Array(16)); }],
    ['canvasTex', () => { canvasTex(cv); }],
    ['floatTex', () => { floatTex(1, 1, new Float32Array(4)); }],
    ['floatTex in place', () => { const t = floatTex(1, 1, new Float32Array(4)); bindAll(4); floatTex(2, 1, new Float32Array(8), t); }],
    ['target', () => { target(8, 8, 1); }],
    ['target resized', () => { const t = target(8, 8, 1, undefined, 34842, 4); bindAll(3); target(16, 8, 1, t, 34842, 4); }],
    ['mipmapped target and mipmaps', () => { const t = target(8, 8, 1, undefined, 34842, 0, 1); bindAll(1); mipmaps(t); }],
  ];
  for (const [name, call] of calls) {
    for (const last of [0, 1, 3, 4, 5, 6]) {
      bindAll(last);
      call();
      check(name + ' (active unit ' + last + ')');
    }
  }
  const e = gl.getError();
  if (e) out.push('GL error ' + e);
}
(window as any).__OUT = out;
`);
writeFileSync(join(dir, 'page.js'), await bundle({ entry: join(dir, 'entry.ts'), dev: true }));
writeFileSync(join(dir, 'index.html'), pageFor('page.js'));
const browser = await launch(String(args.mode ?? 'gpu'));
let out;
try {
  const page = await browser.newPage();
  await page.goto(fileUrl(join(dir, 'index.html')));
  out = await page.waitForFunction(() => window.__OUT, null, { timeout: 30000 }).then((h) => h.jsonValue());
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
for (const line of [...new Set(out.map((l) => l.replace(/ \(active unit \d\)/, '')))]) console.log(`DIFF  ${line}`);
console.log(out.length ? `UNITS FAILED (${out.length} bindings changed)` : 'UNITS OK: no helper changes what units 0 to 6 hold');
process.exit(out.length ? 1 : 0);
