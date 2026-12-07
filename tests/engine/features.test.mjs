// The build's feature switches (scripts/lib/features.mjs). Owner: T00.
import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { featuresSource, onSet, readFeatures, resolveGlsl } from '../../scripts/lib/features.mjs';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');

describe('feature switches', () => {
  it('reads every switch of src/features.ts, all on', () => {
    const all = readFeatures(ROOT);
    expect(Object.keys(all).length).toBeGreaterThan(60);
    expect(Object.values(all).every((v) => v === true)).toBe(true);
  });

  it('turns a switch off in the TypeScript and in the on-set', () => {
    expect(featuresSource(ROOT, ['FEAT_GRAIN'])).toMatch(/export const FEAT_GRAIN = false;/);
    expect(featuresSource(ROOT, ['FEAT_GRAIN'])).toMatch(/export const FEAT_CA = true;/);
    expect(onSet(ROOT, ['FEAT_GRAIN']).has('FEAT_GRAIN')).toBe(false);
    expect(onSet(ROOT, ['FEAT_GRAIN']).has('FEAT_CA')).toBe(true);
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
