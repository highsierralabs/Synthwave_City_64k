// T01's overdraw runner (tools/ref/measure/glwrap.js): the float test of a target's colour format and
// the fragment-shader rewrite. The file is an init script for a page, so it is run here in a bare
// context with just enough of a browser for its top level; its two pure helpers are on window.__glw.
// Defects found by T10 (plans/T10-holograms.md section 9) and fixed in the 2026-12-06 maintenance pass.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('../../tools/ref/measure/glwrap.js', import.meta.url), 'utf8');
function load(cfg = { overdraw: true }) {
  const ctx = { performance, console, __GLW_CFG: cfg };
  ctx.window = ctx;
  ctx.requestAnimationFrame = () => 0;
  ctx.WebGL2RenderingContext = function () {};
  ctx.HTMLCanvasElement = function () {};
  ctx.HTMLCanvasElement.prototype.getContext = () => null;
  runInNewContext(src, ctx);
  return ctx.__glw;
}

// The shape of src/ground/lamp.glsl after the build has decided its FEAT_ blocks: three mains,
// two of them fragment code under FAR / not FAR, one vertex code.
const lamp = `#version 300 es
precision highp float;
#define FS
out vec4 O;
#ifdef FS
#ifdef FAR
void main() { O = vec4(1.0); }
#else
void main ( ) { O = vec4(2.0); }
#endif
#else
void main() { gl_Position = vec4(0.0); }
#endif
`;

describe('glwrap overdraw helpers', () => {
  const G = load();

  it('reads every float colour format as floats, R11G11B10F included', () => {
    for (const f of ['RGBA16F', 'RGBA32F', 'R16F', 'RG16F', 'R32F', 'R11G11B10F', 'RGBA/f16', 'RGBA/f32']) expect([f, G.isFloatColor(f)]).toEqual([f, true]);
    for (const f of ['RGBA8', 'RGB8', 'SRGB8_A8', 'R8', 'RGBA/u8', 'DEPTH24']) expect([f, G.isFloatColor(f)]).toEqual([f, false]);
  });

  it('renames every main of a source, so the one the preprocessor keeps is wrapped', () => {
    const out = G.odRewrite(lamp);
    expect(out.match(/\bvoid\s+main\s*\(\s*\)/g)).toHaveLength(1);
    expect(out.match(/\bvoid\s+glwOdMain\s*\(\s*\)/g)).toHaveLength(3);
    expect(out).toMatch(/void main\(\) \{ glwOdMain\(\); O = vec4\(glwOd, 0\.0, 1\.0\); \}\s*$/);
    expect(out).toMatch(/out vec4 O;\nuniform mediump vec2 glwOd;/);
  });

  it('leaves a source without a fragment output alone', () => {
    const vs = '#version 300 es\nvoid main() { gl_Position = vec4(0.0); }\n';
    expect(G.odRewrite(vs)).toBe(vs);
  });
});
