// Programs link in parallel and ready() checks them (src/gl.ts). Owner: T00. Part of `npm run gate`.
//
//   node tests/engine/ready-gpu.mjs [--mode gpu|software]
//
// prog() returns before the driver has linked; ready(fn) waits for every queued program, then sets
// each good program's samplers T1..T7 to units 1..7, reports a failed one (console.error and
// window.__E, which DEV fills with the shader's log and the offending line) and calls fn once. The
// page queues three programs, one of them broken, and checks all of that, with
// KHR_parallel_shader_compile and with the extension hidden (the path Firefox takes here). It also
// checks that the broken program draws nothing (review round 1, finding 13): with a program that
// paints the canvas red bound, useProgram(broken) and a full-screen draw must leave the canvas as it
// was (before the fix the red program stayed bound and painted it).
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, pageFor, scratchDir } from '../../scripts/lib/bundle.mjs';
import { fileUrl, launch, parseArgs, ROOT } from '../../scripts/lib/browser.mjs';

const args = parseArgs(process.argv.slice(2));
const dir = scratchDir('ready');
const gl = join(ROOT, 'src', 'gl.ts').replaceAll('\\', '/');
writeFileSync(join(dir, 'entry.ts'), `
import { gl, glInit, prog, ready } from '${gl}';
const c = document.createElement('canvas');
document.body.append(c);
const out: string[] = [];
const errors: string[] = [];
const ce = console.error;
console.error = (...a: unknown[]) => { errors.push(a.join(' ')); ce(...a); };
if (location.search.includes('noext')) {
  const ge = WebGL2RenderingContext.prototype.getExtension;
  WebGL2RenderingContext.prototype.getExtension = function (n: string) { return n === 'KHR_parallel_shader_compile' ? null : ge.call(this, n); } as typeof ge;
}
// One source for both stages, as the layers write them (common.glsl declares the output O). T3 and
// T6 are sampled so they stay active.
const good = '#ifdef FS\\nvoid main() { O = texture(T3, vec2(0.5)) + texture(T6, vec2(0.5)); }\\n#else\\nvoid main() { gl_Position = vec4(0.0); }\\n#endif\\n';
// Paints the whole canvas red (a full-screen triangle from gl_VertexID).
const redSrc = '#ifdef FS\\nvoid main() { O = vec4(1.0, 0.0, 0.0, 1.0); }\\n#else\\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }\\n#endif\\n';
const bad = good.replace('O = texture', 'O = nonsense(1) + texture');
if (!glInit(c)) out.push('no WebGL2');
else {
  const t0 = performance.now();
  const a = prog(good), b = prog(bad), d = prog(good, '#define FAR\\n'), red = prog(redSrc);
  const queued = performance.now() - t0;
  let calls = 0;
  ready(() => {
    calls++;
    const want = (p: WebGLProgram, name: string): void => {
      if (!gl.getProgramParameter(p, 35714)) return void out.push(name + ' did not link');
      for (const [s, u] of [['T3', 3], ['T6', 6]] as const) {
        const v = gl.getUniform(p, gl.getUniformLocation(p, s)!);
        if (v !== u) out.push(name + ': ' + s + ' is ' + v + ', not ' + u);
      }
    };
    want(a, 'first program');
    want(d, 'third program');
    if ((window.__E ?? []).length !== 1) out.push('window.__E has ' + (window.__E ?? []).length + ' entries, not 1');
    if (!errors.some((e) => /nonsense/.test(e))) out.push('no console.error names the bad line');
    // A failed program draws nothing (design 5.5; review round 1, finding 13): a layer's
    // useProgram(failed) must not leave the previous program current to draw the failed layer's
    // geometry. A program that paints the whole canvas red is bound first, then the broken one.
    gl.bindBufferBase(35345, 0, gl.createBuffer()); // UNIFORM_BUFFER: block F must have a buffer
    gl.bufferData(35345, 4096, 35048);
    gl.viewport(0, 0, c.width, c.height);
    gl.clearColor(0, 0, 1, 1);
    gl.clear(16384); // COLOR_BUFFER_BIT
    gl.useProgram(red);
    gl.useProgram(b);
    if (gl.getParameter(35725) === red) out.push('useProgram(broken) left the previous program current'); // CURRENT_PROGRAM
    gl.drawArrays(4, 0, 3); // TRIANGLES: refused (no program bound), so nothing is drawn
    gl.getError();
    const px = new Uint8Array(4);
    gl.readPixels(c.width >> 1, c.height >> 1, 1, 1, 6408, 5121, px); // RGBA, UNSIGNED_BYTE
    if (px[0] || px[2] !== 255) out.push('a draw with the broken program bound changed the canvas: ' + px.join(','));
    // Every other program still binds.
    gl.useProgram(a);
    if (gl.getParameter(35725) !== a) out.push('useProgram(good) after the broken one did not bind it');
    const e = gl.getError();
    if (e) out.push('GL error ' + e + ' after the broken program');
    // A second call with nothing queued runs at once.
    let now = 0;
    ready(() => { now = 1; });
    if (!now) out.push('ready() with nothing queued did not call at once');
    setTimeout(() => {
      if (calls !== 1) out.push('fn called ' + calls + ' times');
      (window as any).__OUT = { out, queued };
    }, 100);
  });
}
`);
writeFileSync(join(dir, 'page.js'), await bundle({ entry: join(dir, 'entry.ts'), dev: true }));
writeFileSync(join(dir, 'index.html'), pageFor('page.js'));
const browser = await launch(String(args.mode ?? 'gpu'));
const out = [];
try {
  for (const q of ['', '?noext']) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log('page error: ' + e.message));
    page.on('console', (m) => { if (process.env.READY_DEBUG) console.log('console: ' + m.text().slice(0, 300)); });
    await page.goto(fileUrl(join(dir, 'index.html'), q));
    const r = await page.waitForFunction(() => window.__OUT, null, { timeout: 30000 }).then((h) => h.jsonValue());
    for (const l of r.out) out.push(`${q ? 'without the extension' : 'with the extension'}: ${l}`);
    console.log(`${q ? 'without' : 'with'} KHR_parallel_shader_compile: three programs queued in ${r.queued.toFixed(1)} ms`);
    await page.close();
  }
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
for (const line of out) console.log(`DIFF  ${line}`);
console.log(out.length ? `READY FAILED (${out.length})` : 'READY OK: samplers set, the broken program reported, the rest linked, fn called once');
process.exit(out.length ? 1 : 0);
