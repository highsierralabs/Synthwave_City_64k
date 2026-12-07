// The engine's frame order and tier clamp (src/engine.ts). Owner: T00. Part of `npm run gate`.
//
//   node tests/engine/view-gpu.mjs [--mode gpu|software]
//
// Review round 1.
// Finding 2: an update that fills its own list (cellSeen, discSeen, laneSpan) must test against the
//   frustum of the frame being drawn. The camera's update (addUpdate(fn, 1)) turns the view half
//   round between two frames; another update, registered before it, tests a cell straight ahead in
//   the new view and one straight ahead in the old. Before the fix the updates ran before the view
//   was computed, so they saw the previous frame's frustum: the new cell unseen, the old one seen.
//   The same holds without a camera update (the harness sets P between frames).
// Finding 15: a tier change clamps the render scale into the new tier's range at both ends:
//   setTier(0), setScale(0.5), setTier(2) must leave High's minimum, not 0.5.
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, pageFor, scratchDir } from '../../scripts/lib/bundle.mjs';
import { fileUrl, launch, parseArgs, ROOT } from '../../scripts/lib/browser.mjs';

const args = parseArgs(process.argv.slice(2));
const dir = scratchDir('view');
const src = (f) => join(ROOT, 'src', f).replaceAll('\\', '/');
writeFileSync(join(dir, 'entry.ts'), `
import { addUpdate, boot, cellSeen, discSeen, frame, scale, setScale, setTier } from '${src('engine.ts')}';
import { P, P_PITCH, P_X, P_Y, P_YAW, P_Z, TIERS, TIER_N, T_SCALE_MAX, T_SCALE_MIN } from '${src('contracts.ts')}';
const c = document.createElement('canvas');
c.style.cssText = 'width:320px;height:240px';
document.body.append(c);
const out: string[] = [];
if (!boot(c)) out.push('no WebGL2');
else {
  // Finding 15.
  setTier(0);
  if (scale !== TIERS[T_SCALE_MAX]) out.push('Low from scale 1: scale ' + scale + ', not ' + TIERS[T_SCALE_MAX]);
  setScale(0.5);
  setTier(2);
  if (scale !== TIERS[2 * TIER_N + T_SCALE_MIN]) out.push('High after Low at 0.5: scale ' + scale + ', not ' + TIERS[2 * TIER_N + T_SCALE_MIN]);
  setScale(0.3);
  setTier(1);
  if (scale !== TIERS[TIER_N + T_SCALE_MIN]) out.push('Medium from 0.3: scale ' + scale + ', not ' + TIERS[TIER_N + T_SCALE_MIN]);

  // Finding 2. The camera stands in the middle of cell (20, 20), 2 m up, level; yaw 0 looks along
  // -z, yaw pi along +z. Cells 4 to the north (z 16) and south (z 24).
  let yaw = 0, ahead = '', usingCamera = 1;
  const seen: number[] = [];
  addUpdate(() => {
    const north = cellSeen(20, 16), south = cellSeen(20, 24);
    const dn = discSeen(0, -640, 10), ds = discSeen(0, 640, 10);
    seen.push(north, south, dn, ds);
    ahead = (north ? 'N' : '') + (south ? 'S' : '') + '/' + (dn ? 'N' : '') + (ds ? 'S' : '');
  });
  addUpdate(() => {
    if (!usingCamera) return;
    P[P_X] = 3280; P[P_Y] = 2; P[P_Z] = 3280; P[P_YAW] = yaw; P[P_PITCH] = 0;
  }, 1);
  frame(1);
  if (ahead !== 'N/N') out.push('camera update, yaw 0: the update saw ' + ahead + ', not N/N');
  yaw = Math.PI;
  frame(2);
  if (ahead !== 'S/S') out.push('camera update, turned half round: the update saw ' + ahead + ' (cells/discs ahead), not S/S');
  // Without a camera update: P set between frames, as the harness does.
  usingCamera = 0;
  P[P_YAW] = 0;
  frame(3);
  if (ahead !== 'N/N') out.push('P set between frames, yaw 0: the update saw ' + ahead + ', not N/N');
}
(window as any).__OUT = out;
`);
writeFileSync(join(dir, 'page.js'), await bundle({ entry: join(dir, 'entry.ts'), dev: true }));
writeFileSync(join(dir, 'index.html'), pageFor('page.js'));
const browser = await launch(String(args.mode ?? 'gpu'));
let out;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error: ' + e.message));
  await page.goto(fileUrl(join(dir, 'index.html')));
  out = await page.waitForFunction(() => window.__OUT, null, { timeout: 60000 }).then((h) => h.jsonValue());
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
for (const line of out) console.log(`DIFF  ${line}`);
console.log(out.length ? `VIEW FAILED (${out.length})` : 'VIEW OK: updates see this frame\'s frustum; a tier change clamps the scale at both ends');
process.exit(out.length ? 1 : 0);
