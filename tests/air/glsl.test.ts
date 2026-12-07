// air.glsl as text: what the build's switch resolver leaves of it, and which branch each hero light
// mode takes (review round 1, findings 3 and 14). Owner: T08.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain .mjs module
import { onSet, resolveGlsl } from '../../scripts/lib/features.mjs';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'air', 'air.glsl'), 'utf8');

describe('feature switches', () => {
  it('no FEAT_ name survives resolution (an `#if defined(FEAT_X)` would ship and be false)', () => {
    const out = resolveGlsl(src, onSet(root)) as string;
    expect(out.split('\n').filter((l) => l.replace(/\/\/.*/, '').includes('FEAT_'))).toEqual([]);
  });
});

describe('hero light modes', () => {
  // The if / else-if chain that sets a light's level, between `if (mode < 9.5) {` and its glow() call.
  const body = src.slice(src.indexOf('if (mode < 9.5) {') + 17, src.indexOf('glow(centre, centre'));
  const heads = [...body.matchAll(/(?:^|\n)\s*(?:\} else )?if \(([^{]*mode[^{]*)\) \{/g)];
  const conds = heads.map((m) => m[1]!);
  // Each branch's text, from its head to the next head (or the end of the chain).
  const texts = heads.map((m, i) => body.slice(m.index + m[0].length, heads[i + 1]?.index ?? body.length));
  const branch = (mode: number): number => conds.findIndex((c) => new Function('mode', `return ${c};`)(mode) as boolean);

  it('reads the chain', () => expect(conds.length).toBeGreaterThanOrEqual(6));
  it('mode 0 (steady) changes no level: 2.6, as the original', () => {
    const b = branch(0);
    expect(b < 0 || !/level\s*=/.test(texts[b]!)).toBe(true);
  });
  it('modes 1 to 7 each take their own branch', () => {
    const seen = [1, 2, 3, 5, 6, 7].map(branch);
    expect(seen.every((b) => b >= 0)).toBe(true);
    expect(new Set(seen).size).toBe(6);
    expect(branch(4)).toBe(branch(3));
  });
});
