// npm run input (plans/T12-camera.md section 6): mouse and keys on the harness with the live loop
// (the page reloaded without ?t, so dt is real). Free look holds 5 s and drifts back; the wheel
// zooms and the zoom stays; a double click takes over; W flies, Shift boosts; a blur releases a
// held key; Escape or a lost lock reports the menu once; Space returns to the tour.
export const target = 'harness';
export const layers = 'probe';

const ACT_FREE = 8;
const near = (a, b, e) => Math.abs(a - b) <= e;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dist = (a, b) => {
  const w = (d) => d - 6400 * Math.round(d / 6400);
  return Math.hypot(w(a[0] - b[0]), a[1] - b[1], w(a[2] - b[2]));
};

export async function run(t) {
  const { page, check } = t;
  const C = (f) => page.evaluate(f);
  await page.goto(page.url().replace('&t=0', ''));
  await page.waitForFunction(() => !!window.__READY);
  await sleep(500);

  // Drag 100 px right: held 5 s, then back on omega 1.6 (4.8% left 3 s into the return).
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(500, 300, { steps: 10 });
  await page.mouse.up();
  const t0 = Date.now();
  await sleep(100);
  const a = await C(() => window.__C.look()[0]);
  await sleep(4000);
  const b = await C(() => window.__C.look()[0]);
  await sleep(8300 - (Date.now() - t0));
  const c = await C(() => window.__C.look()[0]);
  check('free look on the tour: held at 4 s, back to under 5% about 3 s after the 5 s hold',
    near(a, -0.22, 0.003) && near(b, a, 1e-6) && Math.abs(c / a) < 0.06 && Math.abs(c / a) > 0.02 && (await C(() => window.__C.phase())) === 0,
    `offset ${a.toFixed(4)} at once, ${b.toFixed(4)} at 4 s, ${c.toFixed(5)} (${(100 * c / a).toFixed(1)}%) at ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  // The wheel zooms the lens on the tour, and the zoom stays.
  await page.mouse.wheel(0, -200);
  await sleep(1000);
  const f1 = (await t.pose())[6];
  await sleep(4000);
  const f2 = (await t.pose())[6];
  check('wheel on the tour zooms the lens (62 to 47.95), and the zoom stays',
    near(f1, 47.95, 0.06) && f2 === f1 && (await C(() => window.__C.phase())) === 0, `fov ${f1} then ${f2}`);

  // A double click takes over, and asks for pointer lock; off the tour the lens eases back to 62.
  await page.mouse.dblclick(400, 300);
  await sleep(300);
  const took = await C(() => [window.__C.phase(), window.__C.actions.slice(), document.pointerLockElement ? 1 : 0]);
  await sleep(3000);
  const f3 = (await t.pose())[6];
  check('a double click takes over (and asks for pointer lock); the lens eases back to 62',
    took[0] === 3 && took[1].join() === String(ACT_FREE) && near(f3, 62, 0.06), `phase ${took[0]}, actions ${took[1]}, locked ${took[2]}, fov ${f3}`);

  // In free flight: W held 1 s from rest moves more than 30 m; Shift and W at least twice as far.
  await sleep(2000);
  let p0 = await t.pose();
  await page.keyboard.down('w');
  await sleep(1000);
  let p1 = await t.pose();
  await page.keyboard.up('w');
  const dw = dist(p0, p1);
  await sleep(3000);
  p0 = await t.pose();
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await sleep(1000);
  p1 = await t.pose();
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  const ds = dist(p0, p1);
  check('W held 1 s flies more than 30 m; with Shift more than twice as far', dw > 30 && ds > 2 * dw, `${dw.toFixed(1)} m, boosted ${ds.toFixed(1)} m`);

  // A window blur releases a held W: the camera coasts to a stop.
  await sleep(3000);
  await page.keyboard.down('w');
  await sleep(700);
  const v0 = await C(() => window.__C.speed());
  await C(() => dispatchEvent(new Event('blur')));
  await sleep(1500);
  const v1 = await C(() => window.__C.speed());
  await page.keyboard.up('w');
  check('a window blur releases a held W', v0 > 20 && v1 < 0.05 * v0, `${v0.toFixed(1)} m/s, 1.5 s after the blur ${v1.toFixed(2)} m/s`);

  // Without pointer lock, a drag with the button held looks (the fallback); with it, any move does.
  const locked = await C(() => (document.pointerLockElement ? 1 : 0));
  const y0 = (await t.pose())[3];
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(500, 300, { steps: 10 });
  await page.mouse.up();
  await sleep(200);
  const y1 = (await t.pose())[3];
  check('free flight: a mouse drag 100 px right turns the view 0.22 rad right', near(y1 - y0, -0.22, 0.004), `locked ${locked}, yaw ${y0} to ${y1}`);

  // A lock lost unasked reports the menu once (headless Chromium grants the lock, and an Escape sent
  // through CDP while locked reaches neither the page nor the lock, so the loss is made by the page
  // itself); then, unlocked, Escape reports it once.
  const menus = () => C(() => window.__C.actions.filter((x) => x === 1).length);
  const n0 = await menus();
  let lost = 'lock never granted';
  if (await C(() => !!document.pointerLockElement)) {
    await C(() => document.exitPointerLock());
    await sleep(500);
    lost = String((await menus()) - n0);
  }
  const n1 = await menus();
  await page.keyboard.press('Escape');
  await sleep(500);
  const n2 = await menus();
  check('a lock lost unasked reports the menu once; Escape reports it once', lost === '1' && n2 - n1 === 1, `lock lost: ${lost}; Escape: ${n2 - n1}`);
  await page.mouse.click(400, 300);
  await sleep(300);

  // Space returns to the tour within 12 s.
  const s0 = Date.now();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__C.phase() === 0, null, { timeout: 15000 }).catch(() => {});
  const took2 = (Date.now() - s0) / 1000;
  const last = await C(() => [window.__C.phase(), window.__C.actions.filter((x) => x === 7).length, document.pointerLockElement ? 1 : 0]);
  check('Space returns to the tour within 12 s (and gives back pointer lock)', last[0] === 0 && last[1] === 1 && took2 < 12 && !last[2],
    `${took2.toFixed(1)} s, ACT_TOUR x${last[1]}, locked ${last[2]}`);
}
