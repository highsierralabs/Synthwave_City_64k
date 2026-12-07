// The hashes of src/common.glsl, run on the GPU, against the original's GLSL semantics
// (tests/contracts/golden.json, "glsl"). Owner: T00. Part of `npm run gate`.
//
//   node tests/contracts/hashes-gpu.mjs [--mode gpu|software]
//
// One fragment shader per input row writes hash11, hash21, hash31, hash22 and hash33 of fixed
// inputs into an RGBA32F target; every value must equal the golden one exactly (the hashes are
// integer based and identical on every GPU).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, parseArgs, ROOT } from '../../scripts/lib/browser.mjs';

const args = parseArgs(process.argv.slice(2));
const golden = JSON.parse(readFileSync(join(ROOT, 'tests', 'contracts', 'golden.json'), 'utf8'));
const common = readFileSync(join(ROOT, 'src', 'common.glsl'), 'utf8');
const head = /const HEAD = '([^']*)'/.exec(readFileSync(join(ROOT, 'src', 'gl.ts'), 'utf8'))[1].replace(/\\n/g, '\n');
const lit = (v) => (Object.is(v, -0) ? '-0.0' : Number.isInteger(v) ? v.toFixed(1) : String(v));
const rows = golden.glsl.map((g) => `vec3(${g.in.map(lit).join(', ')})`);
const fs = head + '#define FS\n' + common + `
void main() {
  vec3 inputs[${rows.length}] = vec3[${rows.length}](${rows.join(', ')});
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec3 p = inputs[c.y];
  vec2 h22 = hash22(p.xy);
  vec3 h33 = hash33(p);
  O = c.x == 0 ? vec4(hash11(p.x), hash21(p.xy), hash31(p), h22.x) : vec4(h22.y, h33);
}`;
const vs = head + common + '\nvoid main() { gl_Position = screen(); }';

const browser = await launch(String(args.mode ?? 'gpu'));
let failed = 0;
try {
  const page = await browser.newPage();
  await page.goto('about:blank');
  const r = await page.evaluate(([vs, fs, h]) => {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    gl.getExtension('EXT_color_buffer_float');
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return { error: gl.getShaderInfoLog(s) };
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return { error: gl.getProgramInfoLog(p) };
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 2, h);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, 2, h);
    // A std140 block is active even when unused, so F needs a buffer at binding 0.
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, gl.createBuffer());
    gl.bufferData(gl.UNIFORM_BUFFER, 1024, gl.STATIC_DRAW);
    gl.useProgram(p);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Float32Array(2 * h * 4);
    gl.readPixels(0, 0, 2, h, gl.RGBA, gl.FLOAT, px);
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return { status: gl.checkFramebufferStatus(gl.FRAMEBUFFER), err: gl.getError(), px: Array.from(px), renderer: gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) };
  }, [vs, fs, rows.length]);
  if (r.error) throw new Error(r.error);
  console.log(`renderer: ${r.renderer}  framebuffer ${r.status}  error ${r.err}`);
  golden.glsl.forEach((g, y) => {
    const a = r.px.slice(y * 8, y * 8 + 4), b = r.px.slice(y * 8 + 4, y * 8 + 8);
    const got = [a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]];
    const want = [g.hash11, g.hash21, g.hash31, g.hash22[0], g.hash22[1], ...g.hash33];
    const bad = got.filter((v, i) => v !== want[i]).length;
    if (bad) failed++;
    console.log(`${bad ? 'DIFF' : 'same'}  in (${g.in.join(', ')})  ${bad ? `got ${got.join(' ')} want ${want.join(' ')}` : got.map((v) => v.toFixed(6)).join(' ')}`);
  });
} finally {
  await browser.close();
}
console.log(failed ? `HASHES FAILED (${failed} rows)` : 'HASHES OK: common.glsl matches the original GLSL semantics');
process.exit(failed ? 1 : 0);
