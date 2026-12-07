// The linear container (utf16l) and its blocks: review round 1, finding 7.
//
// The shipped unpacker (UTF16L_TAIL) reads each block of BLOCK digits as one number and cuts it into
// 64-bit words `for(;n;n>>=64n)`, stopping when the number is zero. So a block whose top 64-bit
// word (or words) is zero gives fewer than WORDS words, and every byte after it lands 8 bytes early.
// The container cannot carry such a stream; the fix is on the packing side: utf16lFile() picks a
// padding whose blocks the shipped loop reads back exactly, and pack()'s final check decodes with
// the shipped loop's own text.
import { describe, expect, it } from 'vitest';
import { runInNewContext } from 'node:vm';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import {
  UTF16_HEAD,
  UTF16L_TAIL,
  WORDS,
  buildContainer,
  extractStream,
  padStream,
  utf16lFile,
} from '../../tools/pack/container.mjs';
import { inflate } from '../../tools/pack/deflate.mjs';

const deflate = (n) => {
  let s = '';
  for (let i = 0; i < n; i++) s += `f${i}(${(i * 7919) % 1013});`;
  return deflateRawSync(Buffer.from(s), { level: 9 });
};

/** The shipped decode loop, run unchanged on the text a browser would give it. */
function shipped(file) {
  const text = new TextDecoder('utf-16le').decode(file.subarray(2));
  expect(text.startsWith(UTF16_HEAD)).toBe(true);
  expect(text.endsWith(UTF16L_TAIL)).toBe(true);
  const lit = text.slice(UTF16_HEAD.length, text.length - UTF16L_TAIL.length);
  const sandbox = { s: lit };
  runInNewContext(UTF16L_TAIL.slice(2, UTF16L_TAIL.indexOf('new Response')), sandbox);
  return Buffer.from(new BigUint64Array(sandbox.b).buffer);
}

/** A valid raw deflate stream of 512 bytes: one final stored block of 507 bytes, with stream bytes
 *  [zeroFrom, zeroTo) zero and the rest nonzero (the reviewer's case: 496 to 504). */
function storedWithZeros(zeroFrom, zeroTo) {
  const len = 507;
  const z = Buffer.alloc(5 + len);
  z[0] = 1; // BFINAL 1, BTYPE 00
  z.writeUInt16LE(len, 1);
  z.writeUInt16LE(~len & 0xffff, 3);
  const r = randomBytes(len);
  for (let i = 0; i < len; i++) z[5 + i] = r[i] | 1;
  z.fill(0, zeroFrom, zeroTo);
  return z;
}

describe('utf16l blocks whose top word is zero', () => {
  it('the shipped loop drops a zero top word of an interior block (the container cannot carry it)', () => {
    const z = storedWithZeros(8 * WORDS - 8, 8 * WORDS);
    expect(z.length).toBe(512);
    expect(inflate(z).length).toBe(507);
    const back = shipped(buildContainer(z, 'utf16l'));
    expect(back.length).toBe(504); // 8 bytes lost
    expect(() => inflateRawSync(back)).toThrow();
    // extractStream (and so pack's own check) reads the file exactly as the shipped loop does.
    expect(Buffer.compare(extractStream(buildContainer(z, 'utf16l')).stream, back)).toBe(0);
  });

  it('two zero top words lose 16 bytes', () => {
    const z = storedWithZeros(8 * WORDS - 16, 8 * WORDS);
    expect(shipped(buildContainer(z, 'utf16l')).length).toBe(496);
  });

  it('utf16lFile pads such a stream so the shipped loop gives back a stream that inflates to the same bytes', () => {
    for (const [a, b] of [[8 * WORDS - 8, 8 * WORDS], [8 * WORDS - 16, 8 * WORDS], [8 * WORDS - 24, 8 * WORDS - 8]]) {
      const z = storedWithZeros(a, b);
      const file = utf16lFile(z, inflate);
      const back = shipped(file);
      expect(back.length % 8).toBe(0);
      expect(Buffer.compare(inflate(back), inflate(z))).toBe(0);
      expect(Buffer.compare(extractStream(file).stream, back)).toBe(0);
    }
  });

  it('utf16lFile changes nothing for a stream the blocks carry (the shipped file is the same as before)', () => {
    for (const n of [1, 50, 400, 3000]) {
      const z = padStream(deflate(n), inflate);
      expect(Buffer.compare(utf16lFile(z, inflate), buildContainer(z, 'utf16l'))).toBe(0);
    }
  });
});
