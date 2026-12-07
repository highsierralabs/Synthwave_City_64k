// T16's token rewrites in tools/glslmin (squeeze.mjs) and the macros of language words (index.mjs).
// The GPU proof that they draw the same pixels is tools/glslmin/browser-test.mjs.
import { describe, it, expect } from 'vitest';
import { minifyShaders } from '../../tools/glslmin/index.mjs';

const min = (a, o = {}) => minifyShaders({ a }, { prune: false, ...o }).out.a;

describe('merged declarations', () => {
  it('merges neighbouring declarations of one type, keeping their order', () => {
    expect(min('float one = 1.0; float two = one * 2.0; vec3 v = vec3(two);', { rename: true })).toMatch(/^float (\w+)=1\.,(\w+)=\1\*2\.;vec3 \w+=vec3\(\2\);$/);
  });
  it('merges uniform-block members and qualified globals of the same qualifiers', () => {
    expect(min('uniform B { vec4 a; vec4 b; }; flat in vec3 p; flat in vec3 q;')).toMatch(/\{vec4 \w+,\w+;\};flat in vec3 \w+,\w+;$/);
  });
  it('does not merge different qualifiers, a for header, a function or across a directive', () => {
    const out = min('flat in vec3 p; in vec3 q;\nvoid f() { for (int i = 0; i < 2; i++) {} int j = 0;\n#ifdef X\nint k = 1;\n#endif\nint m = 2; }');
    expect(out).toMatch(/^flat in vec3 \w+;in vec3 \w+;/);
    expect(out).toContain('for(int ');
    expect(out).toMatch(/\{\}int \w+=0;\n#ifdef X\nint \w+=1;\n#endif\nint \w+=2;\}$/);
  });
  it('can be switched off', () => {
    expect(min('float a = 1.0; float b = 2.0;', { squeeze: false })).toMatch(/^float \w+=1\.;float \w+=2\.;$/);
  });
});

describe('constructor ints', () => {
  it('writes whole-number arguments of a vector or matrix constructor as ints', () => {
    expect(min('vec3 f(float x) { return vec3(1.0, -2.0, x) + vec3(0.0) + vec3(1.5, 3.0, 0.); }')).toContain('vec3(1,-2,');
    expect(min('vec3 g() { return vec3(0.0); }')).toContain('vec3(0)');
    expect(min('vec3 h() { return vec3(1.5, 3.0, 0.); }')).toContain('vec3(1.5,3,0)');
  });
  it('leaves array constructors, functions and expressions alone', () => {
    const out = min('float a[2] = float[2](1.0, 2.0); float f(float x) { return max(x, 1.0) + x * vec2(2.0 * x, 1.0 + x).x; }');
    expect(out).toContain('float[2](1.,2.)');
    expect(out).toContain(',1.)');
    expect(out).toContain('vec2(2.*');
    expect(out).toContain(',1.+');
  });
});

describe('macros of language words', () => {
  const body = 'float f(vec3 p) { return smoothstep(0.1, 0.2, p.x) + smoothstep(0.2, 0.3, p.y) + smoothstep(0.3, 0.4, p.z) + smoothstep(0.1, 0.4, p.x * p.y) + smoothstep(0.2, 0.5, p.z * p.x); }';
  it('defines the word once at the top of the named file and uses the short name everywhere else', () => {
    const { out } = minifyShaders({ c: 'vec3 g(vec3 q) { return q; }', a: body }, { prune: false, macros: { into: 'c' } });
    const m = /^#define (\w+) smoothstep\n/.exec(out.c);
    expect(m).not.toBeNull();
    expect(out.a).not.toContain('smoothstep');
    expect(out.a.split(m[1] + '(').length - 1).toBe(5);
  });
  it('never names a macro after a swizzle or field, and no local takes a macro name', () => {
    const { out } = minifyShaders({ c: '', a: body }, { prune: false, macros: { into: 'c', min: -100 } });
    const defined = [...out.c.matchAll(/#define (\w+) /g)].map((m) => m[1]);
    expect(defined.length).toBeGreaterThan(1);
    for (const n of defined) expect(['x', 'y', 'z']).not.toContain(n);
    const params = /\(vec3 (\w+)\)|\(\w+ (\w+)\)/.exec(out.a);
    for (const n of defined) expect(params?.slice(1)).not.toContain(n);
  });
  it('without the option nothing is defined', () => {
    expect(minifyShaders({ c: '', a: body }, { prune: false }).out.c).toBe('');
  });
});

describe('source macros and swizzles', () => {
  it('never gives a #define name a swizzle letter (the macro would expand after a dot)', () => {
    // 25 globals used more often than the macro take a..y; the macro would have been z.
    const globals = Array.from({ length: 25 }, (_, i) => `g${i}`);
    const src = 'float ' + globals.map((g) => `${g} = 1.0`).join(', ') + ';\n' +
      'float h() { return ' + globals.map((g) => `${g} + ${g}`).join(' + ') + '; }\n' +
      '#define SEVEN 7.0\nvec3 f(vec3 p) { return vec3(p.z, SEVEN, 0.0); }';
    const out = min(src);
    const name = /#define (\w+) 7\./.exec(out)[1];
    expect(['x', 'y', 'z', 'w', 'r', 'g', 'b', 'a', 's', 't', 'p', 'q']).not.toContain(name);
  });
});
