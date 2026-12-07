// The steady-lights check (plans/T07-street-life.md section 6): counts near-white pixels (every channel
// >= 230) in the lower half of each frame of a sequence and prints the mean frame-to-frame change.
// Owner: T07.
//
//   node tests/street/bright.mjs shots/T07/steady_0.png shots/T07/steady_1.png ...  [--max 2]
//
// Exits 1 when the mean change is above --max percent (default 2).
import { readFileSync } from 'node:fs';
import { decodePng } from '../../scripts/lib/png.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--max');
const max = at >= 0 ? Number(args[at + 1]) : 2;
const files = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1));
const counts = files.map((f) => {
  const { width, height, data } = decodePng(readFileSync(f));
  let n = 0;
  for (let y = height >> 1; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (data[o] >= 230 && data[o + 1] >= 230 && data[o + 2] >= 230) n++;
    }
  }
  return n;
});
let change = 0;
for (let i = 1; i < counts.length; i++) change += Math.abs(counts[i] - counts[i - 1]) / Math.max(counts[i - 1], 1);
const mean = (100 * change) / Math.max(counts.length - 1, 1);
console.log(`near-white pixels: ${counts.join(' ')}   mean change ${mean.toFixed(1)}%   ${mean <= max ? 'STEADY OK' : 'STEADY FAILED'}`);
process.exit(mean <= max ? 0 : 1);
