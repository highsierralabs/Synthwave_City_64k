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
// Finding 15 (amended by the stranger's report A, round 2): a tier change starts the render scale
//   at the new tier's maximum (Low then High gives High's full resolution back).
// Review round 2, finding 4: `frames` counts completed frames only. A frame whose post throws (a
//   test double) must not count, through frame() and through the loop (four failed frames, then
//   good ones), or the app's "four frames drawn" start-up check passes on failures.
// Review round 3, finding 5: switching between Medium and Low ten times leaves no framebuffer,
//   texture or renderbuffer behind (Low dropped the mirror target without deleting it).
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, pageFor, scratchDir } from '../../scripts/lib/bundle.mjs';
import { fileUrl, launch, parseArgs, ROOT } from '../../scripts/lib/browser.mjs';

const args = parseArgs(process.argv.slice(2));
const dir = scratchDir('view');
const src = (f) => join(ROOT, 'src', f).replaceAll('\\', '/');
writeFileSync(join(dir, 'entry.ts'), `
import { addUpdate, boot, cellSeen, discSeen, frame, frames, run, scale, setPost, setScale, setTier } from '${src('engine.ts')}';
import { P, P_PITCH, P_X, P_Y, P_YAW, P_Z, TIERS, TIER_N, T_SCALE_MAX } from '${src('contracts.ts')}';
const c = document.createElement('canvas');
c.style.cssText = 'width:320px;height:240px';
document.body.append(c);
const out: string[] = [];
if (!boot(c)) out.push('no WebGL2'), (window as any).__OUT = out;
else {
  // Round 1 finding 15, and the stranger's report A (round 2): a tier change starts the scale at the
  // new tier's maximum, whatever it was (Low then High gave back High's full resolution only after a
  // reload while the scale was only clamped into the range).
  setTier(0);
  if (scale !== TIERS[T_SCALE_MAX]) out.push('Low from scale 1: scale ' + scale + ', not ' + TIERS[T_SCALE_MAX]);
  setTier(2);
  if (scale !== TIERS[2 * TIER_N + T_SCALE_MAX]) out.push('High after Low: scale ' + scale + ', not ' + TIERS[2 * TIER_N + T_SCALE_MAX]);
  setScale(0.5);
  setTier(2);
  if (scale !== TIERS[2 * TIER_N + T_SCALE_MAX]) out.push('High again at 0.5: scale ' + scale + ', not ' + TIERS[2 * TIER_N + T_SCALE_MAX]);
  setScale(0.3);
  setTier(1);
  if (scale !== TIERS[TIER_N + T_SCALE_MAX]) out.push('Medium from 0.3: scale ' + scale + ', not ' + TIERS[TIER_N + T_SCALE_MAX]);
  // The canvas follows: High, Low, High gives High's size back (320 x 240 CSS pixels here).
  setTier(2);
  frame(0.5);
  const hi = c.width + 'x' + c.height;
  setTier(0);
  frame(0.5);
  const lo = c.width + 'x' + c.height;
  setTier(2);
  frame(0.5);
  if (c.width + 'x' + c.height !== hi || lo === hi) out.push('canvas High ' + hi + ', Low ' + lo + ', High again ' + c.width + 'x' + c.height);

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

  // Review round 3, finding 5: ten Medium / Low switches leave no framebuffer, texture or
  // renderbuffer behind. The objects made from here on and not deleted are counted: Medium holds as
  // many after the tenth switch as after the second (the first reuses the mirror High made before the
  // count began), and Low fewer than Medium (no mirror). Before the fix: 3/3 6/6 9/9 ... 30/30.
  const live = new Set<unknown>();
  const proto = WebGL2RenderingContext.prototype as any;
  for (const k of ['Framebuffer', 'Texture', 'Renderbuffer']) {
    const make = proto['create' + k], free = proto['delete' + k];
    proto['create' + k] = function (this: WebGL2RenderingContext) { const o = make.call(this); live.add(o); return o; };
    proto['delete' + k] = function (this: WebGL2RenderingContext, o: unknown) { live.delete(o); return free.call(this, o); };
  }
  const counts: number[][] = [];
  for (let i = 0; i < 10; i++) {
    setTier(1);
    frame(6 + i);
    const medium = live.size;
    setTier(0);
    frame(6.5 + i);
    counts.push([medium, live.size]);
  }
  if (counts[9]![0] !== counts[1]![0] || counts.some((c) => c[1]! >= c[0]!)) out.push('Medium / Low ten times: live objects (Medium/Low) ' + counts.map((c) => c.join('/')).join(' '));

  // Review round 2, finding 4: \`frames\` counts frames that completed. A post that throws (the test
  // double for any failure inside a frame) leaves it unchanged, through frame() and through the loop.
  let failing = 0, posts = 0;
  setPost(() => {
    posts++;
    if (failing > 0) {
      failing--;
      throw new Error('test double: post failed');
    }
  });
  const f0 = frames;
  failing = 1;
  try { frame(4); } catch {}
  if (frames !== f0) out.push('frame() whose post threw: frames went from ' + f0 + ' to ' + frames + ', not unchanged');
  frame(5);
  if (frames !== f0 + 1) out.push('frame() that completed: frames went from ' + f0 + ' to ' + frames + ', not ' + (f0 + 1));
  // The loop: four failed frames first (the app's start-up check waits for four), then good ones.
  addEventListener('error', (e) => e.preventDefault()); // the loop's exceptions are expected here
  const f1 = frames;
  posts = 0;
  failing = 4;
  run();
  const poll = (): void => {
    if (posts < 10) return void requestAnimationFrame(poll);
    if (frames - f1 !== posts - 4) out.push('loop: ' + posts + ' frames ran, 4 of them failed, and frames rose by ' + (frames - f1) + ', not ' + (posts - 4));
    (window as any).__OUT = out;
  };
  requestAnimationFrame(poll);
}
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
console.log(out.length ? `VIEW FAILED (${out.length})` : 'VIEW OK: updates see this frame\'s frustum; a tier change starts the scale at the new tier maximum; frames counts completed frames only; Medium / Low switches leave no GL object behind');
process.exit(out.length ? 1 : 0);
