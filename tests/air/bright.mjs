// Steady far streams (plans/T08-air-traffic.md section 6): bright pixels (any channel >= 230) in the
// upper half of each frame of a sequence, and the mean frame-to-frame change. Owner: T08.
//
//   node tests/air/bright.mjs shots/T08/steady 6      reads steady_0.png .. steady_5.png
import { readFileSync } from 'node:fs';
import { decodePng } from '../../scripts/lib/png.mjs';

const [base, n = '6'] = process.argv.slice(2);
const counts = [];
for (let f = 0; f < Number(n); f++) {
  const im = decodePng(readFileSync(`${base}_${f}.png`));
  let c = 0;
  for (let y = 0; y < im.height >> 1; y++) {
    for (let x = 0; x < im.width; x++) {
      const i = (y * im.width + x) * 4;
      if (Math.max(im.data[i], im.data[i + 1], im.data[i + 2]) >= 230) c++;
    }
  }
  counts.push(c);
}
let change = 0;
for (let f = 1; f < counts.length; f++) change += Math.abs(counts[f] - counts[f - 1]) / Math.max(counts[f - 1], 1);
const mean = change / (counts.length - 1);
console.log(`bright pixels per frame: ${counts.join(' ')}; mean frame-to-frame change ${(mean * 100).toFixed(2)}% ${mean <= 0.02 ? 'STEADY' : 'UNSTEADY'}`);
