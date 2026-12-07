// Compares two frame sequences pixel for pixel (culled lists against whole sets, plans/T07 M1, M7).
// Owner: T07.
//   node tests/street/same.mjs shots/T07/a.png shots/T07/b.png 6     compares a_0 .. a_5 with b_0 .. b_5
// Exits 1 if any frame differs.
import { readFileSync } from 'node:fs';
import { decodePng, diffImages } from '../../scripts/lib/png.mjs';

const [a, b, n] = process.argv.slice(2);
let bad = 0;
const out = [];
for (let i = 0; i < Number(n ?? 1); i++) {
  const name = (p) => (Number(n ?? 1) > 1 ? p.replace(/\.png$/, `_${i}.png`) : p);
  const d = diffImages(decodePng(readFileSync(name(a))), decodePng(readFileSync(name(b))));
  out.push(`${i}:${d.differing}${d.differing ? `(max ${d.maxDiff})` : ""}`);
  if (d.differing > 0) bad++;
}
console.log(`differing pixels per frame: ${out.join(' ')}   ${bad ? 'DIFFERENT' : 'SAME'}`);
process.exit(bad ? 1 : 0);
