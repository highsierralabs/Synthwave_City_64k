// A minimal reader for the tar streams `git archive --format=tar` writes (ustar with pax headers).
// Standard library only, so ref:setup needs no tar program. Owner: T01.

/** Splits a tar buffer into entries: [{ path, type: 'file' | 'dir', data: Buffer }]. */
export function readTar(buf) {
  const out = [];
  let pos = 0;
  let paxPath = null;
  const str = (b, a, n) => b.toString('utf8', a, a + n).replace(/\0.*$/s, '');
  while (pos + 512 <= buf.length) {
    const h = buf.subarray(pos, pos + 512);
    if (h.every((x) => x === 0)) break;
    const name = str(h, 0, 100);
    const size = parseInt(str(h, 124, 12).trim() || '0', 8);
    const flag = String.fromCharCode(h[156] || 48);
    const prefix = h.toString('latin1', 257, 263).startsWith('ustar') ? str(h, 345, 155) : '';
    const data = buf.subarray(pos + 512, pos + 512 + size);
    pos += 512 + Math.ceil(size / 512) * 512;
    if (flag === 'g') continue; // global pax header (git puts the commit id here)
    if (flag === 'x') {
      // pax extended header for the next entry: "len key=value\n" records
      const text = data.toString('utf8');
      for (const m of text.matchAll(/(\d+) ([^=]+)=([^\n]*)\n/g)) if (m[2] === 'path') paxPath = m[3];
      continue;
    }
    const path = paxPath ?? (prefix ? `${prefix}/${name}` : name);
    paxPath = null;
    if (flag === '5') out.push({ path: path.replace(/\/$/, ''), type: 'dir', data: Buffer.alloc(0) });
    else if (flag === '0' || flag === '\0' || flag === '7') out.push({ path, type: 'file', data: Buffer.from(data) });
    // links and other kinds are skipped: the original has none
  }
  return out;
}
