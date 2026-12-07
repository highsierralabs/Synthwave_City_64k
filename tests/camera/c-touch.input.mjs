// npm run input (plans/T12-camera.md section 6): fingers through CDP Input.dispatchTouchEvent on
// the harness with the live loop. On the tour a held finger does not fly, two fingers pinch-zoom,
// a double tap takes over; in free flight a held finger flies while its drag steers and a second
// finger boosts (the defects the operator found on a phone, T15 of the earlier build).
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
  const { page, check, touch } = t;
  const C = (f) => page.evaluate(f);
  await page.goto(page.url().replace('&t=0', ''));
  await page.waitForFunction(() => !!window.__READY);
  await sleep(500);

  // A finger held 1.5 s on the tour: no take-over.
  await touch('touchStart', [[1, 400, 300]]);
  await sleep(1500);
  await touch('touchEnd', []);
  check('a finger held on the tour does not fly or take over',
    (await C(() => window.__C.phase())) === 0 && (await C(() => window.__C.actions.length)) === 0, `phase ${await C(() => window.__C.phase())}`);

  // Two fingers 100 px apart spread to 200: tan(fov / 2) halves (62 to about 33.4 degrees).
  await touch('touchStart', [[1, 300, 300]]);
  await touch('touchStart', [[1, 300, 300], [2, 400, 300]]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [[1, 300, 300], [2, 400 + 10 * i, 300]]);
  await touch('touchEnd', []);
  await sleep(1000);
  const fov = (await t.pose())[6];
  const look = await C(() => window.__C.look());
  check('two fingers pinch-zoom the lens on the tour, without turning it', near(fov, 33.4, 0.1) && near(look[0], 0, 1e-9) && (await C(() => window.__C.phase())) === 0,
    `fov ${fov}, look ${look.map((x) => x.toFixed(4))}`);

  // A double tap takes over.
  await touch('touchStart', [[1, 400, 300]]);
  await touch('touchEnd', []);
  await sleep(120);
  await touch('touchStart', [[1, 404, 302]]);
  await touch('touchEnd', []);
  await sleep(200);
  const took = await C(() => [window.__C.phase(), window.__C.actions.slice()]);
  check('a double tap takes over', took[0] === 3 && took[1].join() === String(ACT_FREE), `phase ${took[0]}, actions ${took[1]}`);

  // From rest: one finger held 1 s flies more than 30 m; its drag right turns the view right.
  await sleep(3000);
  let p0 = await t.pose();
  await touch('touchStart', [[1, 400, 300]]);
  await sleep(1000);
  let p1 = await t.pose();
  for (let i = 1; i <= 10; i++) await touch('touchMove', [[1, 400 + 10 * i, 300]]);
  await sleep(100);
  const yaw = (await t.pose())[3];
  await touch('touchEnd', []);
  const d1 = dist(p0, p1);
  check('free flight: a held finger flies forward while its drag steers (right looks right)', d1 > 30 && near(yaw - p1[3], -0.45, 0.01),
    `${d1.toFixed(1)} m in 1 s, yaw ${p1[3]} to ${yaw}`);

  // From rest: two fingers fly at least twice as far (the second boosts).
  await sleep(3000);
  p0 = await t.pose();
  await touch('touchStart', [[1, 400, 300]]);
  await touch('touchStart', [[1, 400, 300], [2, 600, 300]]);
  await sleep(1000);
  p1 = await t.pose();
  await touch('touchEnd', []);
  const d2 = dist(p0, p1);
  check('free flight: a second finger boosts', d2 > 2 * d1, `${d2.toFixed(1)} m in 1 s against ${d1.toFixed(1)} m`);
}
