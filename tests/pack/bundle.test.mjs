// The two rewrites the build makes to the minified program before it is packed (scripts/lib/bundle.mjs):
// hoistShaders (the shader strings declared once at the top) and aliasGlobals (Math read through a
// short alias). Review round 8, findings 2 and 5. Owner: T00.
import { describe, it, expect } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as build from '../../scripts/build.mjs';
import { aliasGlobals, hoistShaders, ROOT } from '../../scripts/lib/bundle.mjs';

const S = 'float a(vec3 b){return dot(b,b)+smoothstep(0.,1.,b.x)*fract(b.y*3.)-b.z;}// seventy and more';
const T = 'vec3 c(vec2 d){return vec3(d,1.)*fract(d.x*7.)+vec3(d.y,d.x,0.)*.5;}// another shader text';
/** Runs a program text and returns what its `run` function gives. */
const run = (code) => new Function(code + '\nreturn run();')();

describe('hoistShaders', () => {
  it('replaces each shader literal by a name declared at the top, the same program', async () => {
    const code = `function run(){return["${S}","${T}"]}`;
    const out = await hoistShaders(code, { 'src/a.glsl': S, 'src/b.glsl': T });
    expect(out).toMatch(/^let \$0="/);
    expect(out.split(S).length - 1).toBe(1); // written once, at the top
    expect(out.split(T).length - 1).toBe(1);
    expect(run(out)).toEqual([S, T]);
  });
  // Finding 2: terser prints `return"..."`; the name put in the literal's place must not join the
  // keyword before it (`return$0`) or a word after it (`$0in o`).
  it('keeps a token boundary on either side of the name it puts in place of a literal', async () => {
    const before = await hoistShaders(`function run(){return"${S}"}`, { 'src/a.glsl': S });
    expect(run(before)).toBe(S);
    const after = await hoistShaders(`var o={};o["${S}"]=1;function run(){return"${S}"in o}`, { 'src/a.glsl': S });
    expect(run(after)).toBe(true);
  });
});

describe('aliasGlobals', () => {
  it('reads Math through one alias and leaves property names alone', async () => {
    const out = await aliasGlobals('var o={floor:1,Math:2};function run(){return[Math.floor(2.5),Math.max(1,o.Math),o.floor]}', ['Math']);
    expect(out).toMatch(/^let \$A=Math;/);
    expect(out.split('Math').length - 1).toBe(3); // the alias line, the key, and o.Math
    expect(run(out)).toEqual([2, 2, 1]);
  });
  // Finding 5: a shorthand property would change its key, and a binding of the same name would be
  // bypassed; neither occurs in the product, so the build refuses them instead of rewriting them.
  it('refuses a shorthand property, a binding or an assignment of the aliased name', async () => {
    await expect(aliasGlobals('globalThis.inspect={Math};', ['Math'])).rejects.toThrow(/Math/);
    await expect(aliasGlobals('function run(Math){return Math.floor(2.5)}', ['Math'])).rejects.toThrow(/Math/);
    await expect(aliasGlobals('let x=1;{let Math={floor:()=>7};x=Math.floor(1)}', ['Math'])).rejects.toThrow(/Math/);
    await expect(aliasGlobals('Math=Math||{};', ['Math'])).rejects.toThrow(/Math/);
  });
});

// Finding 8: verify's packed harness is minified with the terser set the last product build shipped
// (dist/size.json), not the quick ranking's choice, which can be another set (A against D was seen).
describe('releaseSets (verify)', () => {
  it('names the set the last product build chose, and refuses when there is none', () => {
    mkdirSync(join(ROOT, '.tmp'), { recursive: true });
    const dir = mkdtempSync(join(ROOT, '.tmp', 'release-sets-'));
    try {
      expect(() => build.releaseSets(dir)).toThrow(/npm run build/);
      writeFileSync(join(dir, 'size.json'), JSON.stringify({ bytes: 1, terser: 'D' }));
      expect(build.releaseSets(dir)).toEqual(['D']);
      writeFileSync(join(dir, 'size.json'), JSON.stringify({ bytes: 1, terser: 'Z' }));
      expect(() => build.releaseSets(dir)).toThrow(/Z/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
