// Multisampled targets (src/gl.ts target). Owner: T00. Part of `npm run gate`.
//
//   node tests/engine/target-gpu.mjs [--mode gpu|software] [--engine chromium|firefox|webkit]
//
// Review round 1, findings 1 and 5.
// 1. High asks for 4 samples of RGBA16F. A driver may offer no multisampling for a float format
//    (EXT_color_buffer_float allows it): the page stubs getInternalformatParameter(RENDERBUFFER,
//    RGBA16F, SAMPLES) to give an empty list, and makes renderbufferStorageMultisample refuse a
//    sample count the stub does not list, as such a driver would. target() must then give a
//    complete framebuffer without multisampling (or with the largest count offered: [2, 1] gives 2),
//    never an incomplete one (a black High).
// 2. A step down from High (samples 4 -> 0 on the same target) frees the multisampled framebuffer
//    and both renderbuffers, and a step back up makes new ones: isRenderbuffer / isFramebuffer on
//    the old handles, and the new renderbuffers' size and sample count.
// 3. Review round 2, finding 14. A step up from Medium (samples 0 -> 4 on the same target) frees the
//    single-sample depth renderbuffer, which High does not use (about 8 MB at 1080p, re-allocated on
//    every resize before), and a step back down makes a new one, attached, at full size.
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, pageFor, scratchDir } from '../../scripts/lib/bundle.mjs';
import { fileUrl, launchEngine, parseArgs, ROOT } from '../../scripts/lib/browser.mjs';

const args = parseArgs(process.argv.slice(2));
const dir = scratchDir('target');
const gl = join(ROOT, 'src', 'gl.ts').replaceAll('\\', '/');
writeFileSync(join(dir, 'entry.ts'), `
import { bindTarget, gl, glInit, resolve, target } from '${gl}';
const c = document.createElement('canvas');
document.body.append(c);
const out: string[] = [];
const info: string[] = [];
if (!glInit(c)) out.push('no WebGL2');
else {
  const proto = WebGL2RenderingContext.prototype;
  const query = proto.getInternalformatParameter, store = proto.renderbufferStorageMultisample;
  let offer: number[] | null = null; // null: the driver's own answer
  proto.getInternalformatParameter = function (this: WebGL2RenderingContext, t: number, f: number, p: number) {
    return offer && t === 36161 && f === 34842 && p === 32937 ? new Int32Array(offer) : query.call(this, t, f, p);
  } as typeof query;
  proto.renderbufferStorageMultisample = function (this: WebGL2RenderingContext, t: number, s: number, f: number, w: number, h: number) {
    if (offer && f === 34842 && s > (offer[0] ?? 0)) return; // refused: the storage stays empty
    store.call(this, t, s, f, w, h);
  } as typeof store;
  const rb = (r: WebGLRenderbuffer | null, p: number): number => (gl.bindRenderbuffer(36161, r), gl.getRenderbufferParameter(36161, p));
  const complete = (t: ReturnType<typeof target>, what: string): void => {
    bindTarget(t);
    const s = gl.checkFramebufferStatus(36160);
    if (s !== 36053) out.push(what + ': framebuffer status ' + s + ', not COMPLETE');
    // Draw something (a clear) through it and read it back from the texture side.
    gl.clearColor(0.25, 0.5, 1, 1);
    gl.clear(16384);
    resolve(t);
    gl.bindFramebuffer(36160, t[0]);
    const px = new Float32Array(4);
    gl.readPixels(0, 0, 1, 1, 6408, 5126, px); // RGBA, FLOAT
    if (Math.abs(px[0]! - 0.25) > 0.01 || Math.abs(px[2]! - 1) > 0.01) out.push(what + ': resolved pixel ' + Array.from(px).join(','));
  };
  info.push('driver offers ' + Array.from(query.call(gl, 36161, 34842, 32937) as Int32Array).join(',') + ' samples of RGBA16F');

  // 1. No multisampling offered for RGBA16F.
  offer = [];
  const a = target(64, 32, 1, undefined, 34842, 4);
  if (a[5]) out.push('no samples offered, but the target is multisampled');
  complete(a, 'none offered');
  // The largest count offered, below the one asked for.
  offer = [2, 1];
  const b = target(64, 32, 1, undefined, 34842, 4);
  if (!b[5]) out.push('2 samples offered, but the target is not multisampled');
  // RENDERBUFFER_SAMPLES: at least the count asked for (SwiftShader gives 4 for 2), so 0 is the failure.
  else if (rb(b[6], 36011) < 2) out.push('2 samples offered, the colour renderbuffer has ' + rb(b[6], 36011));
  complete(b, 'two offered');
  offer = null;

  // 2. Down from High and back.
  const t = target(1920, 1080, 1, undefined, 34842, 4);
  const [f5, r6, r7] = [t[5], t[6], t[7]];
  info.push('High: colour ' + rb(r6, 36162) + ' x ' + rb(r6, 36163) + ' x ' + rb(r6, 36011) + ' samples, depth ' + rb(r7, 36162) + ' x ' + rb(r7, 36163) + ' x ' + rb(r7, 36011));
  complete(t, 'High');
  target(1920, 1080, 1, t, 34842, 0);
  if (t[5] || t[6] || t[7]) out.push('after the step down the target still holds multisample handles');
  if (gl.isFramebuffer(f5) || gl.isRenderbuffer(r6) || gl.isRenderbuffer(r7)) out.push('after the step down the multisample objects still exist: framebuffer ' + gl.isFramebuffer(f5) + ', colour ' + gl.isRenderbuffer(r6) + ', depth ' + gl.isRenderbuffer(r7));
  complete(t, 'Medium');
  target(1920, 1080, 1, t, 34842, 4);
  if (!t[5] || t[6] === r6) out.push('the step back up did not make new multisample objects');
  else if (rb(t[6], 36162) !== 1920 || rb(t[6], 36011) < 4) out.push('after the step back up the colour renderbuffer is ' + rb(t[6], 36162) + ' wide with ' + rb(t[6], 36011) + ' samples');
  complete(t, 'High again');

  // 3. Up from Medium and back (review round 2, finding 14): Medium's single-sample depth buffer is
  //    freed when the target is multisampled (its depth is the multisample one), and made again,
  //    attached and full size, on the way back down.
  const depthOf = (fb: WebGLFramebuffer | null): unknown => (gl.bindFramebuffer(36160, fb), gl.getFramebufferAttachmentParameter(36160, 36096, 36049)); // DEPTH_ATTACHMENT, OBJECT_NAME
  const m = target(1920, 1080, 1, undefined, 34842, 0);
  const d2 = m[2];
  if (!d2 || depthOf(m[0]) !== d2) out.push('Medium: no single-sample depth buffer attached');
  target(1920, 1080, 1, m, 34842, 4);
  if (m[2] || gl.isRenderbuffer(d2)) out.push('after the step up from Medium the single-sample depth buffer is kept: handle ' + !!m[2] + ', exists ' + gl.isRenderbuffer(d2) + (gl.isRenderbuffer(d2) ? ', ' + rb(d2, 36162) + ' x ' + rb(d2, 36163) : ''));
  if (depthOf(m[5]) !== m[7]) out.push('High from Medium: the multisample depth buffer is not attached');
  complete(m, 'High from Medium');
  target(1920, 1080, 1, m, 34842, 0);
  if (!m[2] || depthOf(m[0]) !== m[2]) out.push('back to Medium: no depth buffer attached');
  else if (rb(m[2], 36162) !== 1920 || rb(m[2], 36163) !== 1080) out.push('back to Medium: depth buffer ' + rb(m[2], 36162) + ' x ' + rb(m[2], 36163));
  complete(m, 'Medium again');
  const e = gl.getError();
  if (e) out.push('GL error ' + e);
}
(window as any).__OUT = { out, info };
`);
writeFileSync(join(dir, 'page.js'), await bundle({ entry: join(dir, 'entry.ts'), dev: true }));
writeFileSync(join(dir, 'index.html'), pageFor('page.js'));
const browser = await launchEngine(String(args.engine ?? 'chromium'), String(args.mode ?? 'gpu'));
let r;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error: ' + e.message));
  await page.goto(fileUrl(join(dir, 'index.html')));
  r = await page.waitForFunction(() => window.__OUT, null, { timeout: 30000 }).then((h) => h.jsonValue());
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
for (const line of r.info) console.log(line);
for (const line of r.out) console.log(`DIFF  ${line}`);
console.log(r.out.length ? `TARGET FAILED (${r.out.length})` : 'TARGET OK: no incomplete framebuffer when samples are not offered; a step down frees the multisample storage');
process.exit(r.out.length ? 1 : 0);
