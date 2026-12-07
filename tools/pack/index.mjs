// Self-extracting container. Owner: T00. Ported from the earlier single-file build (its plans/T01-packer.md). Design: architecture.md 2.3.
//
// pack(js)      JavaScript text -> the one HTML file (utf16l container by default, design D-03).
// quickSize(js) synchronous estimate of that file's size in bytes, for choosing between candidates.
// unpack(html)  the inverse, in Node, for tests and for inspecting a built file.
//
// Both containers carry a RAW deflate stream (DecompressionStream('deflate-raw')); the unpacker inflates
// it and evaluates the text as a classic script, indirectly, after the document has been parsed.
import { buildContainer, estimateContainer, extractStream, padStream, utf16lFile } from './container.mjs';
import { compress, inflate, zlibDeflate } from './deflate.mjs';

export { UTF16_HEAD, UTF16_TAIL, ASCII_HEAD, ASCII_TAIL } from './container.mjs';

/**
 * Packs JavaScript text into one self-extracting HTML file.
 *
 * @param {string} js  the program. It is evaluated as a classic script (indirect eval) after the
 *        document has been parsed; document.body exists.
 * @param {{ container?: 'utf16l' | 'utf16' | 'ascii', level?: 'fast' | 'normal' | 'max' }} [options]
 *        level: fast = zlib 9 (milliseconds); normal = zopfli, 15 iterations (a second or less at
 *        65 kB); max = several zopfli runs, keeping the one that makes the smallest file (seconds).
 * @returns {Promise<{ html: Uint8Array, container: string, deflated: number, overhead: number, compressor: string }>}
 *        html: the whole file; deflated: bytes of the deflate stream; overhead: html - deflated.
 */
export async function pack(js, options = {}) {
  const container = options.container ?? 'utf16l';
  if (container !== 'utf16' && container !== 'utf16l' && container !== 'ascii') throw new Error(`unknown container: ${container}`);
  const { streams } = await compress(js, options.level ?? 'normal');
  const want = Buffer.from(js, 'utf8');
  // Every stream is a candidate; one the container cannot carry is skipped, not fatal (review round 2,
  // finding 10). utf16l falls back to the utf16 form (one number, no blocks: quadratic to decode, but
  // it has no block whose top word can be lost) only when no stream fits utf16l, so a program that
  // packed before packs to the same bytes. pack fails only when every form and stream failed.
  const forms = container === 'utf16l' ? ['utf16l', 'utf16'] : [container];
  const tried = [];
  let best;
  for (const form of forms) {
    for (const s of streams) {
      let html;
      try {
        // utf16l: the shortest padding whose blocks the shipped unpacker reads back exactly (utf16lFile).
        html = form === 'utf16l' ? utf16lFile(s.bytes, inflate)
          : buildContainer(form === 'ascii' ? s.bytes : padStream(s.bytes, inflate), form);
        // The file must give the text back exactly: this catches any container fault at build time.
        // For utf16l, extractStream decodes with the shipped unpacker's own loop (decodeUnitsBlocks).
        if (Buffer.compare(inflate(extractStream(html).stream), want) !== 0) throw new Error('the packed file does not unpack to its input');
      } catch (e) {
        tried.push(`${form} with ${s.compressor} (${s.bytes.length} bytes): ${e.message}`);
        continue;
      }
      if (!best || html.length < best.html.length) best = { html, container: form, deflated: s.bytes.length, compressor: s.compressor };
    }
    if (best) break;
  }
  if (!best) throw new Error(`pack: no candidate gives a file that unpacks to the input; tried ${tried.length}: ${tried.join('; ')}`);
  return {
    html: new Uint8Array(best.html.buffer, best.html.byteOffset, best.html.byteLength),
    container: best.container,
    deflated: best.deflated,
    overhead: best.html.length - best.deflated,
    compressor: best.compressor,
  };
}

/**
 * Fast synchronous estimate of the packed size of `js` in bytes, for choosing between candidates:
 * zlib level 9 through the same container arithmetic as pack.
 * @param {string} js
 * @returns {number}
 */
export function quickSize(js, container = 'utf16l') {
  return estimateContainer(zlibDeflate(js), container, inflate);
}

/**
 * The inverse of pack, in Node: returns the JavaScript text inside a packed file.
 * @param {Uint8Array} html
 * @returns {Promise<string>}
 */
export async function unpack(html) {
  const { stream } = extractStream(html);
  return inflate(stream).toString('utf8');
}
