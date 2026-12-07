// One hero ship near, the original beside this build at the same camera (plans/T08-air-traffic.md
// M4). Owner: T08.
//
//   node tests/air/herocam.mjs --type 0|1|2 [--t 12] [--side 1|-1] [--dist m] [--layers air,post]
//                              [--frames n --dt s] [--q 2] [--mood 0]
//
// Type 0 freighter, 1 airship, 2 patrol craft: the first ship of that type at seed 1984. The camera
// sits `dist` metres off the ship's beam (side), 15 m above its centre, looking at it. Writes
// shots/T08/hero<type>-orig.png and -ours.png (frames: _0.._n-1), and prints the pose.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { openOriginal } from '../../tools/ref/original.mjs';
import { parseArgs, ROOT } from '../../scripts/lib/browser.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';

const args = parseArgs(process.argv.slice(2));
const type = Number(args.type ?? 0), t = Number(args.t ?? 12), side = Number(args.side ?? 1);
const frames = Number(args.frames ?? 1), dt = Number(args.dt ?? 0);
const layers = String(args.layers ?? 'air,post');
const tmp = join(ROOT, '.tmp', 'T08');
mkdirSync(tmp, { recursive: true });
writeFileSync(join(tmp, 'hero-entry.ts'), `
import { buildPlan } from '../../src/plan/index';
import { heroAt, heroRecs, packHeroes } from '../../src/air/pack';
import { layerSeed } from '../../src/rand';
export function where(type: number, t: number) {
  buildPlan(1984);
  packHeroes(layerSeed(1984, 'airtraffic'));
  for (let h = 0; h < 6; h++) {
    if (heroRecs[h * 16 + 7] !== type) continue;
    const v = new Float64Array(3);
    heroAt(h, (t % 4096) / 4096, v);
    return { x: v[0], y: v[1], z: v[2], axis: heroRecs[h * 16 + 2], dir: heroRecs[h * 16 + 3], laps: heroRecs[h * 16 + 4] };
  }
  return null;
}
`);
await esbuild.build({ entryPoints: [join(tmp, 'hero-entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(tmp, 'hero-entry.mjs'), logLevel: 'error', loader: { '.glsl': 'text' } });
const { where } = await import(pathToFileURL(join(tmp, 'hero-entry.mjs')).href);
const s = where(type, t);
const dist = Number(args.dist ?? (type == 2 ? 80 : 260));
// Off the beam: across the route by dist, 15 m higher, looking at the ship.
const cx = s.axis ? s.x + side * dist : s.x, cz = s.axis ? s.z : s.z + side * dist, cy = s.y + 15;
const yaw = Math.atan2(-(s.x - cx), -(s.z - cz));
const pitch = Math.atan2(s.y - cy, dist);
const cam = [cx, cy, cz, yaw, pitch].map((v) => +v.toFixed(4));
console.log(`hero type ${type} at ${s.x.toFixed(1)},${s.y.toFixed(1)},${s.z.toFixed(1)} axis ${s.axis} dir ${s.dir}; cam=${cam.join(',')}`);

const original = await openOriginal({ mode: String(args.mode ?? 'gpu') });
try {
  for (let f = 0; f < frames; f++) {
    const tf = +(t + f * dt).toFixed(4);
    const suffix = frames > 1 ? `_${f}` : '';
    const view = { name: 'hero', cam, t: tf, q: ['low', 'medium', 'high'][Number(args.q ?? 2)], mood: ['sunset', 'midnight', 'miami'][Number(args.mood ?? 0)], seed: 1984, size: [1280, 720] };
    const r = await original.shoot(view, { layers: layers.split(',') });
    writeFileSync(join(ROOT, 'shots', 'T08', `hero${type}-orig${suffix}.png`), r.png);
    for (const e of r.errors) console.log(`original ERROR ${String(e).slice(0, 300)}`);
  }
} finally {
  await original.close();
}
const shot = ['scripts/shot.mjs', '--layers', layers, '--cam', cam.join(','), '--t', String(t), '--size', '1280x720', '--q', String(args.q ?? 2),
  '--mood', String(args.mood ?? 0), '--out', `shots/T08/hero${type}-ours.png`];
if (!layers.includes('post')) shot.push('--post', '0');
if (frames > 1) shot.push('--frames', String(frames), '--dt', String(dt));
console.log(execFileSync('node', shot, { cwd: ROOT }).toString().split('\n').filter((l) => /wrote|air|error|ERROR/i.test(l)).join('\n'));
