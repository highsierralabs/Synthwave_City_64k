// T01: the translation between the two harnesses, the view list, and the tar reader.
import { describe, expect, it } from 'vitest';
import { buildQuery, moodName, originalQuery, pickViews, readViews, tierIndex, tierName } from '../../tools/ref/lib.mjs';
import { applyOverrides, pairName, useStored } from '../../tools/ref/compare.mjs';
import { fillTier } from '../../tools/ref/measure.mjs';
import { readTar } from '../../tools/ref/untar.mjs';

const street = { name: 'street', cam: [4489, 1.8, 5990, 0.04, 0.07], t: 10, q: 'high', mood: 'sunset', seed: 1984, size: [1280, 720], layers: [] };

describe('harness queries', () => {
  it('drives the original by names and this build by indices, with the same camera', () => {
    expect(originalQuery(street)).toBe('cam=4489,1.8,5990,0.04,0.07&t=10&q=high&mood=sunset&seed=1984&hud=0');
    expect(buildQuery(street)).toBe('cam=4489,1.8,5990,0.04,0.07&t=10&q=2&mood=0&seed=1984');
  });

  it('maps layer names to the original and leaves post out unless asked', () => {
    expect(originalQuery(street, { layers: ['street', 'air', 'holo'] })).toBe('cam=4489,1.8,5990,0.04,0.07&t=10&q=high&mood=sunset&seed=1984&hud=0&layers=streetlife,airtraffic,holograms&post=0');
    expect(originalQuery(street, { layers: ['sky', 'post'] })).toMatch(/&layers=sky$/);
    expect(buildQuery(street, { layers: ['sky'] })).toMatch(/&post=0$/);
    expect(() => originalQuery(street, { layers: ['streetlife'] })).toThrow(/unknown layer/);
  });

  it('takes tiers and moods as names or indices', () => {
    expect([tierName(0), tierName('medium'), tierIndex('high')]).toEqual(['low', 'medium', 2]);
    expect(moodName(2)).toBe('miami');
    expect(() => tierName('ultra')).toThrow(/unknown tier/);
    expect(fillTier('q={q}&n={qn}&autostart=1', 1)).toBe('q=medium&n=1&autostart=1');
  });
});

describe('the view list', () => {
  const views = readViews();
  it('has at least 12 Sunset, 3 Midnight and 3 Miami views, each with explicit numbers', () => {
    const by = (m) => views.filter((v) => v.mood === m).length;
    expect(by('sunset')).toBeGreaterThanOrEqual(12);
    expect(by('midnight')).toBeGreaterThanOrEqual(3);
    expect(by('miami')).toBeGreaterThanOrEqual(3);
    for (const v of views) {
      expect(v.cam).toHaveLength(5);
      for (const x of v.cam) expect(Number.isFinite(x)).toBe(true);
      expect(['low', 'medium', 'high']).toContain(v.q);
    }
    expect(new Set(views.map((v) => v.name)).size).toBe(views.length);
  });

  it('gives phone views 448 x 998 at Medium and picks by name', () => {
    const [p] = pickViews(views, 'street-phone');
    expect([p.size, p.q]).toEqual([[448, 998], 'medium']);
    expect(() => pickViews(views, 'nowhere')).toThrow(/unknown view/);
  });
});

describe('compare options', () => {
  it('uses the stored picture only for the view exactly as listed', () => {
    expect(useStored({}, [])).toBe(true);
    expect(useStored({ q: 'low' }, [])).toBe(false);
    expect(useStored({}, ['sky'])).toBe(false);
    expect(useStored({ phone: true }, [])).toBe(false);
    expect(useStored({ live: true }, [])).toBe(false);
  });

  it('applies overrides and names layer pairs apart', () => {
    expect(applyOverrides(street, { phone: true })).toMatchObject({ size: [448, 998], q: 'medium' });
    expect(applyOverrides(street, { q: 0, size: '960x540' })).toMatchObject({ size: [960, 540], q: 'low' });
    expect(pairName(street, ['sky', 'post'])).toBe('street--sky+post.png');
    expect(pairName(street, [])).toBe('street.png');
  });
});

describe('readTar', () => {
  // A tar of the shape git archive writes: a global pax header, a directory, a file, and a pax
  // header giving a long path to the next file.
  function header(name, size, flag) {
    const h = Buffer.alloc(512);
    h.write(name, 0, 'utf8');
    h.write(size.toString(8).padStart(11, '0') + '\0', 124, 'latin1');
    h.write(flag, 156, 'latin1');
    h.write('ustar\0' + '00', 257, 'latin1');
    return h;
  }
  const pad = (b) => Buffer.concat([b, Buffer.alloc((512 - (b.length % 512)) % 512)]);
  const pax = (k, v) => { const body = ` ${k}=${v}\n`; let n = body.length + 2; n = String(n + String(n).length - 2).length + body.length; return Buffer.from(`${n}${body}`); };

  it('reads files, directories and pax long paths, and skips the global header', () => {
    const long = 'a/' + 'x'.repeat(120) + '.txt';
    const g = pax('comment', 'abc');
    const x = pax('path', long);
    const tar = Buffer.concat([
      header('pax_global_header', g.length, 'g'), pad(g),
      header('a/', 0, '5'),
      header('a/b.txt', 5, '0'), pad(Buffer.from('hello')),
      header('ignored', x.length, 'x'), pad(x),
      header('a/short', 2, '0'), pad(Buffer.from('hi')),
      Buffer.alloc(1024),
    ]);
    const out = readTar(tar);
    expect(out.map((e) => [e.path, e.type, e.data.toString()])).toEqual([
      ['a', 'dir', ''],
      ['a/b.txt', 'file', 'hello'],
      [long, 'file', 'hi'],
    ]);
  });
});
