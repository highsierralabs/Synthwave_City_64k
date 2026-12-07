// src/rand.ts against the original's src/core/random.ts (golden.json, made from the pinned commit),
// and the GLSL hash semantics the GPU check (tests/contracts/hashes-gpu.mjs) holds common.glsl to.
// Owner: T00.
import { describe, expect, it } from 'vitest';
import { hash32, hashInts, hashText, hashUnit, layerSeed, rnd, rndChance, rndInt, rndRange, rngFork, rngGet, rngSeed, rngSet } from '../../src/rand';
import golden from './golden.json';

describe('rand.ts is the original random.ts, bit for bit', () => {
  it('hash32, hashInts and hashUnit', () => {
    for (const h of golden.hashes) {
      expect(hash32(h.values[0]!)).toBe(h.hash32);
      expect(hashInts(...h.values)).toBe(h.hashInts);
      expect(hashUnit(...h.values)).toBe(h.hashUnit);
    }
  });

  it('streams: next, int, range, chance, fork, and the parent after forking', () => {
    for (const [seed, g] of Object.entries(golden.streams)) {
      rngSeed(Number(seed));
      const next = Array.from({ length: 16 }, () => rnd());
      const ints = Array.from({ length: 8 }, () => rndInt(-5, 40));
      const ranges = Array.from({ length: 4 }, () => rndRange(10, 30));
      const chances = Array.from({ length: 8 }, () => rndChance(0.3));
      const parent = new Uint32Array(2);
      rngGet(parent);
      const forks = [1, 2, 3, 77].map((label) => {
        rngSet(parent);
        rngFork(label);
        return [rnd(), rnd(), rnd()];
      });
      rngSet(parent);
      const after = [rnd(), rnd()];
      expect({ next, ints, ranges, chances, forks, after }).toEqual(g);
    }
  });

  it('hashText and layerSeed as the original engine', () => {
    expect(hashText('sky')).toBe(((Math.imul(Math.imul(115, 31) + 107, 31) + 121) | 0));
    expect(layerSeed(1984, 'sky')).toBe(hashInts(1984, hashText('sky')));
  });
});

describe('GLSL hash semantics (the original glsl.ts)', () => {
  // The same emulation as golden.mjs, run again here so a change to one is caught by the other.
  const f32 = new Float32Array(1);
  const u32 = new Uint32Array(f32.buffer);
  const bits = (v: number): number => { f32[0] = v === 0 ? 0 : v; return u32[0]!; };
  const hashu = (x: number): number => {
    x >>>= 0;
    x = (x ^ (x >>> 16)) >>> 0; x = Math.imul(x, 0x7feb352d) >>> 0;
    x = (x ^ (x >>> 15)) >>> 0; x = Math.imul(x, 0x846ca68b) >>> 0;
    return (x ^ (x >>> 16)) >>> 0;
  };
  it('the GLSL hashu is the same mix as hash32', () => {
    for (const x of [0, 1, 7, 123456789, 4294967295]) expect(hashu(x)).toBe(hash32(x));
  });
  it('hash11 and hash21 match golden.json', () => {
    for (const g of golden.glsl) {
      const [x, y] = g.in as [number, number, number];
      expect(Math.fround((hashu(bits(x)) >>> 8) / 16777216)).toBe(g.hash11);
      expect(Math.fround((hashu((bits(x) ^ hashu(bits(y))) >>> 0) >>> 8) / 16777216)).toBe(g.hash21);
    }
  });
});
