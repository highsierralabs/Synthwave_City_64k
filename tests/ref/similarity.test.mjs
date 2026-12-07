// T01: the comparison's similarity number, caption and layout (tools/ref/similarity.mjs).
import { describe, expect, it } from 'vitest';
import { caption, captionFont, layout, oklab, reduce, similarity } from '../../tools/ref/similarity.mjs';

function image(width, height, colour) {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([...colour(i % width, (i / width) | 0), 255], i * 4);
  return { width, height, data };
}

const W = 160, H = 96;
const noise = (x, y) => {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  const v = h - Math.floor(h);
  return [Math.floor(v * 255), Math.floor((1 - v) * 200), (x * 7 + y * 3) % 256];
};

describe('similarity', () => {
  it('is 100 for identical pictures', () => {
    const a = image(W, H, noise);
    const b = image(W, H, noise);
    expect(similarity(a, b)).toBe(100);
  });

  it('is about half for a white picture against the same with one half black', () => {
    const white = image(W, H, () => [255, 255, 255]);
    const half = image(W, H, (x) => (x < W / 2 ? [0, 0, 0] : [255, 255, 255]));
    expect(similarity(white, half)).toBeCloseTo(50, 1);
  });

  it('is lower when part of a picture changes, and symmetric', () => {
    const a = image(W, H, noise);
    const b = image(W, H, (x, y) => (y < H / 4 ? [20, 0, 40] : noise(x, y)));
    const s = similarity(a, b);
    expect(s).toBeLessThan(95);
    expect(s).toBeGreaterThan(50);
    expect(similarity(b, a)).toBeCloseTo(s, 10);
  });

  it('refuses pictures of different sizes', () => {
    expect(() => similarity(image(8, 8, noise), image(16, 8, noise))).toThrow(/differ in size/);
  });

  it('reduces by 8 with a box filter, keeping partial edge blocks', () => {
    const r = reduce(image(20, 9, () => [255, 255, 255]));
    expect([r.width, r.height]).toEqual([3, 2]);
    for (const v of r.rgb) expect(v).toBeCloseTo(1, 10);
  });

  it('puts white at L = 1 and black at 0 in OKLab', () => {
    const [L, a, b] = oklab(1, 1, 1);
    expect(L).toBeCloseTo(1, 3);
    expect(Math.abs(a) + Math.abs(b)).toBeLessThan(1e-3);
    expect(oklab(0, 0, 0)).toEqual([0, 0, 0]);
  });
});

describe('caption and layout', () => {
  it('caption is one stable line', () => {
    const text = caption({ view: 'street', mood: 'sunset', q: 'high', t: 10, size: [1280, 720], layers: [], left: 'original 9e8f90c', right: 'this build', score: 87.26 });
    expect(text).toBe('street  sunset high t=10 1280x720  whole city  |  left: original 9e8f90c  right: this build  |  similarity 87.3 (guide only)');
    expect(text).not.toMatch(/\n/);
    expect(caption({ view: 'v', mood: 'miami', q: 'low', t: 3, size: [448, 998], layers: ['sky', 'post'], left: 'a', right: 'b', score: 100 })).toContain('layers sky,post');
  });

  it('layout puts the original left and this build right under the caption when that fits 1920', () => {
    expect(layout(448, 998)).toEqual({
      where: 'left', width: 904, height: 1026,
      caption: { x: 0, y: 0, width: 904, height: 28 },
      left: { x: 0, y: 28, width: 448, height: 998 },
      right: { x: 456, y: 28, width: 448, height: 998 },
    });
  });

  it('layout stacks the original above this build when side by side would pass 1920', () => {
    expect(layout(1280, 720)).toEqual({
      where: 'top', width: 1280, height: 1476,
      caption: { x: 0, y: 0, width: 1280, height: 28 },
      left: { x: 0, y: 28, width: 1280, height: 720 },
      right: { x: 0, y: 756, width: 1280, height: 720 },
    });
    expect(caption({ view: 'v', mood: 'sunset', q: 'high', t: 1, size: [1280, 720], layers: [], left: 'a', right: 'b', score: 50, where: 'top' })).toContain('top: a  bottom: b');
  });

  it('caption font fits the line, between 9 and 15 px', () => {
    expect(captionFont(1280, 140)).toBe(15);
    expect(captionFont(904, 140)).toBe(11);
    expect(captionFont(100, 400)).toBe(9);
    expect(captionFont(5000, 10)).toBe(15);
  });
});
