// npm run input (plans/T12-camera.md section 6): real mouse, key and touch events on the harness
// with the camera mounted and time frozen (?t=0; frame(t) draws with dt 0, so the tour stands still
// and a glide lands at once). Drag directions, viewpoints 1 to 6 (with a picture of each), the
// focus rule, Escape.
export const target = 'harness';
export const layers = 'probe,post';

const ACT_MENU = 1, ACT_TOUR = 7, ACT_FREE = 8, ACT_VIEW = 10;
const near = (a, b, e) => Math.abs(a - b) <= e;

export async function run(t) {
  const { page, check, touch } = t;
  const C = (f) => page.evaluate(f);
  await t.frame(10);

  // Mouse drag on the tour: 100 px right and 50 px down turn the view right and down, and stay on
  // the tour.
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(500, 350, { steps: 10 });
  await page.mouse.up();
  await t.frame(10);
  let look = await C(() => window.__C.look());
  check('mouse drag on the tour: right looks right, down looks down, still on the tour',
    near(look[0], -0.22, 0.003) && near(look[1], -0.11, 0.003) && (await C(() => window.__C.phase())) === 0 && (await C(() => window.__C.actions.length)) === 0,
    `look ${look.map((x) => x.toFixed(4))}`);

  // One finger through CDP: 100 px right and 50 px down add 0.45 and 0.225 rad right and down.
  await touch('touchStart', [[1, 300, 300]]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [[1, 300 + 10 * i, 300 + 5 * i]]);
  await touch('touchEnd', []);
  await t.frame(10);
  look = await C(() => window.__C.look());
  check('touch drag on the tour: right looks right, down looks down, still on the tour',
    near(look[0], -0.67, 0.005) && near(look[1], -0.335, 0.005) && (await C(() => window.__C.phase())) === 0,
    `look ${look.map((x) => x.toFixed(4))}`);

  // Digits typed in a focused text field move nothing; Escape there is still reported.
  await C(() => {
    const f = document.createElement('input');
    f.id = 'seed';
    f.style.cssText = 'position:fixed;left:10px;top:10px';
    document.body.append(f);
    f.focus();
  });
  await page.keyboard.type('12 3');
  await t.frame(10);
  const typed = await C(() => document.getElementById('seed').value);
  const quiet = (await C(() => window.__C.actions.length)) === 0 && (await C(() => window.__C.phase())) === 0;
  await page.keyboard.press('Escape');
  const acts = await C(() => window.__C.actions.slice());
  check('a focused text field keeps digits and Space; Escape is still reported, once',
    typed === '12 3' && quiet && acts.length === 1 && acts[0] === ACT_MENU, `typed "${typed}", actions ${acts}`);
  await C(() => document.getElementById('seed').remove());

  // Keys 1 to 6 (and the numpad): six poses, each a picture.
  const poses = [];
  for (let n = 1; n <= 6; n++) {
    await page.keyboard.press(n === 4 ? 'Numpad4' : String(n));
    await t.frame(10);
    poses.push(await t.pose());
    await page.screenshot({ path: `shots/T12/view_${n}.png` });
  }
  const views = (await C(() => window.__C.actions.slice())).slice(1);
  const distinct = new Set(poses.map((p) => p.slice(0, 3).join())).size;
  check('keys 1 to 6 reach six viewpoints, in free flight',
    distinct === 6 && views.join() === [ACT_FREE, ACT_VIEW, ACT_VIEW + 1, ACT_VIEW + 2, ACT_VIEW + 3, ACT_VIEW + 4, ACT_VIEW + 5].join()
    && (await C(() => window.__C.phase())) === 3 && poses.every((p) => p.every(Number.isFinite)),
    poses.map((p, i) => `${i + 1}: ${p.slice(0, 5).join(' ')}`).join('; '));

  // Space from free flight starts the return; a scrub puts the tour back at once.
  await page.keyboard.press('Space');
  await t.frame(11);
  const back = await C(() => [window.__C.phase(), window.__C.actions.at(-1)]);
  check('Space returns to the tour', back[0] === 0 && back[1] === ACT_TOUR, `phase ${back[0]}, last action ${back[1]}`);
}
