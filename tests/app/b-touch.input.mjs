// npm run input (plans/T13-app-shell.md section 6): the packed file as a touch-first phone (448 x 998,
// ratio 3). ENTER by tap; the menu button opens the menu without stopping the music; the
// full-screen button; a double tap takes the controls, the chip gives way to Back to tour, which
// returns to the tour; the touch help replaces the keys table; the defaults are Medium and 60.
import { audio, classes, errors, isOff, openPacked, PHONE, pressed, sleep, text } from './lib.mjs';

export const target = 'app';

export async function run(t) {
  const { check } = t;
  const browser = t.page.context().browser();
  const { context, page, log } = await openPacked(browser, PHONE);
  try {
    const c0 = await classes(page);
    const p0 = await pressed(page);
    const menu = await page.evaluate(() => [!!document.querySelector('y'), !!document.querySelector('x')]);
    check('phone: touch-first (T), Medium and 60 pressed by default, touch help (FEAT_KEYS) instead of the keys table',
      /\bT\b/.test(c0) && p0.includes('11') && p0.includes('21') && menu[0] === !isOff('FEAT_KEYS') && !menu[1], `classes "${c0}", pressed ${p0}, help/keys ${menu}`);

    await page.tap('m>button');
    await sleep(800);
    const a1 = await audio(page);
    check('a tap on ENTER starts the sound and the HUD shows the menu button', a1[1] === 'running' && /\bR\b/.test(await classes(page)) && (await page.isVisible('[value=m]')), `audio ${a1}`);

    await page.tap('[value=m]');
    await sleep(600);
    const a2 = await audio(page);
    check('the menu button opens the menu; the music keeps playing', !/\bR\b/.test(await classes(page)) && a2[1] === 'running', `${await classes(page)} ${a2[1]}`);
    await page.tap('m>button');
    await sleep(600);

    if (await page.$('[value=f]')) {
      await page.tap('[value=f]');
      await sleep(800);
      const on = await page.evaluate(() => [!!document.fullscreenElement, document.body.classList.contains('O'), document.activeElement === document.body]);
      await page.tap('[value=f]');
      await sleep(800);
      const off = await page.evaluate(() => !!document.fullscreenElement);
      check('the full-screen button enters and leaves full screen, and gives up the focus', on[0] && on[1] && on[2] && !off, `${on} / ${off}`);
    } else check('no full-screen API here: no full-screen button', true);

    // A double tap takes the controls: free flight, the chip hides, Back to tour shows.
    const tap = async () => {
      await t.touch('touchStart', [[1, 224, 500]]);
      await t.touch('touchEnd', []);
    };
    const cdp = await context.newCDPSession(page);
    t = { ...t, touch: (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) }) };
    await tap();
    await sleep(120);
    await tap();
    await sleep(800);
    const f = await page.evaluate(() => [document.body.className, getComputedStyle(document.querySelector('c')).display, getComputedStyle(document.querySelector('[value=b]')).display]);
    const toast = await text(page, 't');
    check('a double tap takes the controls: free flight toast, the chip gives way to Back to tour', /\bF\b/.test(f[0]) && f[1] === 'none' && f[2] === 'block' && toast === 'free flight', `${JSON.stringify(f)} toast "${toast}"`);
    await page.tap('[value=b]');
    await page.waitForFunction(() => !document.body.classList.contains('F'), null, { timeout: 15000 }).catch(() => {});
    const g = await page.evaluate(() => [document.body.className, document.querySelector('c').textContent, document.activeElement === document.body]);
    check('Back to tour returns to the tour (chip "tour") and gives up the focus', !/\bF\b/.test(g[0]) && g[1] === 'tour' && g[2], JSON.stringify(g));
    errors(check, 'packed phone', log);
  } finally {
    await context.close();
  }
}
