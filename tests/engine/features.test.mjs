// The build's feature switches (scripts/lib/features.mjs). Owner: T00.
import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { featuresSource, onSet, readFeatures, resolveGlsl } from '../../scripts/lib/features.mjs';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');

describe('feature switches', () => {
  it('reads every switch of src/features.ts as a boolean', () => {
    const all = readFeatures(ROOT);
    expect(Object.keys(all).length).toBeGreaterThan(60);
    expect(Object.values(all).every((v) => v === true || v === false)).toBe(true);
  });

  it('turns a switch off in the TypeScript and in the on-set', () => {
    // Two switches that are on in the file as it stands (the release turns some off).
    const [a, b] = Object.entries(readFeatures(ROOT)).filter(([, v]) => v).map(([k]) => k);
    expect(featuresSource(ROOT, [a])).toMatch(new RegExp('export const ' + a + ' = false;'));
    expect(featuresSource(ROOT, [a])).toMatch(new RegExp('export const ' + b + ' = true;'));
    expect(onSet(ROOT, [a]).has(a)).toBe(false);
    expect(onSet(ROOT, [a]).has(b)).toBe(true);
    // A switch that is off in the file stays off and is not in the on-set.
    const off = Object.entries(readFeatures(ROOT)).filter(([, v]) => !v).map(([k]) => k)[0];
    if (off) expect(onSet(ROOT, []).has(off)).toBe(false);
  });

  it('decides #ifdef / #ifndef FEAT_ blocks and leaves other directives alone', () => {
    const src = ['a', '#ifdef FEAT_A', 'b', '#else', 'c', '#endif', '#ifndef FEAT_B', 'd', '#endif',
      '#ifdef FAR', '#ifdef FEAT_B', 'x', '#endif', 'e', '#endif', '#if defined(MIRROR)', '#ifdef FEAT_A', 'f', '#endif', '#endif'].join('\n');
    expect(resolveGlsl(src, new Set(['FEAT_A'])).split('\n')).toEqual(
      ['a', 'b', 'd', '#ifdef FAR', 'e', '#endif', '#if defined(MIRROR)', 'f', '#endif']);
    expect(resolveGlsl(src, new Set(['FEAT_B'])).split('\n')).toEqual(
      ['a', 'c', '#ifdef FAR', 'x', 'e', '#endif', '#if defined(MIRROR)', '#endif']);
  });

  it('refuses an unterminated block', () => {
    expect(() => resolveGlsl('#ifdef FEAT_A\nx', new Set())).toThrow();
  });
});
