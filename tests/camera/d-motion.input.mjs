// npm run input (plans/T12-camera.md section 6): reduced motion emulated in Chromium. The camera
// (in DEV, standing in for the app) reads prefers-reduced-motion into S[S_MOTION]; the tour's
// clock eases to 0.6, so on the opening avenue (one speed) the camera's speed is 0.6 of the
// normal one at the same real time.
export const target = 'harness';
export const layers = 'probe';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function run(t) {
  const { page, check } = t;
  const C = (f) => page.evaluate(f);
  const live = page.url().replace('&t=0', '');
  const sample = async (reduce) => {
    await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' });
    await page.goto(live);
    await page.waitForFunction(() => !!window.__READY);
    await sleep(3000);
    let roll = 0;
    for (let i = 0; i < 10; i++) {
      roll = Math.max(roll, Math.abs((await t.pose())[5]));
      await sleep(50);
    }
    return [await C(() => window.__C.motion()), await C(() => window.__C.speed()), roll];
  };
  const normal = await sample(false);
  const reduced = await sample(true);
  const ratio = reduced[1] / normal[1];
  check('reduced motion: read into S_MOTION, the tour at 0.6 of its speed, no bank',
    normal[0] === 0 && reduced[0] === 1 && ratio > 0.55 && ratio < 0.66 && reduced[2] === 0,
    `S_MOTION ${normal[0]} / ${reduced[0]}, speed ${normal[1].toFixed(2)} / ${reduced[1].toFixed(2)} m/s (ratio ${ratio.toFixed(3)}), roll ${reduced[2]}`);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}
