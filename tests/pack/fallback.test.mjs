// Review round 2, finding 10: one candidate the default container cannot carry must not fail the
// build while another candidate, or the other container form, gives a valid file.
//
// A very repetitive program deflates to a stream with whole runs of zero bytes, so every utf16l
// block has a zero top word and the shipped linear unpacker (UTF16L_TAIL) would read it back short:
// utf16lFile throws for every padding of every stream (zlib at 'fast', zopfli too). pack() then
// falls back to the utf16 container (one number, no blocks), which carries it; and it fails only
// when nothing is left, naming what it tried.
import { describe, expect, it } from 'vitest';
import { pack, unpack } from '../../tools/pack/index.mjs';
import { compress, inflate } from '../../tools/pack/deflate.mjs';
import { utf16lFile } from '../../tools/pack/container.mjs';

const repetitive = 'void ' + JSON.stringify('a'.repeat(500000));

describe('pack falls back instead of failing on a stream the default container cannot carry', () => {
  it('the case: utf16lFile cannot carry any stream of this program', async () => {
    const { streams } = await compress(repetitive, 'fast');
    for (const s of streams) expect(() => utf16lFile(s.bytes, inflate)).toThrow(/no padding/);
  });

  it('packs it (the reviewer\'s call, fast) into a file that unpacks to the program', async () => {
    const r = await pack(repetitive, { level: 'fast' });
    expect(r.container).toBe('utf16');
    expect(r.html.length).toBeLessThan(2000);
    expect([r.html[0], r.html[1]]).toEqual([0xff, 0xfe]);
    expect(await unpack(r.html)).toBe(repetitive);
  });

  it('and at normal, where zopfli\'s streams are unencodable too', async () => {
    const r = await pack(repetitive, { level: 'normal' });
    expect(r.container).toBe('utf16');
    expect(await unpack(r.html)).toBe(repetitive);
  }, 60000);

  it('keeps utf16l whenever any stream fits it (ordinary programs are unchanged)', async () => {
    let js = '';
    for (let i = 0; i < 400; i++) js += `function f${i}(a){return a*${i}+${(i * 7919) % 1013}}\n`;
    const r = await pack(js, { level: 'fast' });
    expect(r.container).toBe('utf16l');
    expect(await unpack(r.html)).toBe(js);
  });
});
