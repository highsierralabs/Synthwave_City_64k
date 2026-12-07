// npm run input (plans/T13-app-shell.md section 6; design 5.5, R10): the packed file's messages and
// page events. No WebGL2: the message, no menu. A lost context: the notice, then a reload when it is
// restored. A hidden page suspends the sound and the shown page resumes it. Reduced motion: S says
// so (dev page) and CSS transitions stop. Stored garbage gives the defaults; a boot that finds its
// own step-down mark starts one tier lower.
import { launchEngine, fileUrl, watchConsole } from '../../scripts/lib/browser.mjs';
import { audio, DESKTOP, errors, openPacked, PACKED, pressed, ready, sleep } from './lib.mjs';

export const target = 'app';

// The page saves its settings when it is hidden, which a reload does, so a record written before a
// reload would be overwritten: it is written by an init script in the next page, once.
const store = (context, value) => context.addInitScript((v) => {
  if (!sessionStorage['w' + v]) {
    localStorage.sc64 = v;
    sessionStorage['w' + v] = 1;
  }
}, value);

export async function run(t) {
  const { check } = t;

  // No WebGL2 (Chromium with the 3D APIs off).
  {
    const nb = await launchEngine('chromium', 'nowebgl');
    try {
      const page = await nb.newPage({ viewport: DESKTOP.viewport });
      const log = watchConsole(page);
      await page.goto(fileUrl(PACKED));
      await page.waitForFunction(() => /WebGL2/.test(document.querySelector('g')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {});
      const m = await page.evaluate(() => [document.querySelector('g')?.textContent, getComputedStyle(document.querySelector('m')).display, document.body.className]);
      await page.screenshot({ path: 'shots/T13/nowebgl.png' });
      check('no WebGL2: the message shows and the menu does not', /needs WebGL2, and this browser/.test(m[0] ?? '') && m[1] === 'none', JSON.stringify(m).slice(0, 160));
      // The bold word stays inside its sentence: same line box as the words before it (M5: in the
      // grid it was an item of its own, on its own line, and the comma began the next line).
      const inline = await page.evaluate(() => {
        const b = document.querySelector('g b');
        const r = new Range();
        r.selectNodeContents(b.parentNode.firstChild);
        return b && Math.abs(b.getBoundingClientRect().top - r.getBoundingClientRect().top) < 4;
      });
      check('no WebGL2: "WebGL2" sits inline in its sentence', inline);
      errors(check, 'no WebGL2', log);
    } finally {
      await nb.close();
    }
  }

  const browser = t.page.context().browser();
  const { context, page, log } = await openPacked(browser, DESKTOP);
  try {
    // Hidden and shown (the page cannot be hidden headless; the event is sent with document.hidden set).
    await page.click('m>button');
    await sleep(600);
    const vis = async (hidden) => {
      await page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { value: h, configurable: true });
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); // as the browser fires it
      }, hidden);
      await sleep(400);
      return (await audio(page))[1];
    };
    const h1 = await vis(true);
    const h2 = await vis(false);
    check('a hidden page suspends the sound; shown again it resumes', h1 === 'suspended' && h2 === 'running', `${h1} then ${h2}`);

    // Reduced motion: CSS transitions stop.
    const before = await page.evaluate(() => getComputedStyle(document.querySelector('o')).transitionDuration);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const after = await page.evaluate(() => getComputedStyle(document.querySelector('o')).transitionDuration);
    check('reduced motion stops the CSS transitions', before !== '0s' && after === '0s', `${before} -> ${after}`);

    // A lost context: the notice, and a reload on restore.
    await page.evaluate(() => (window.__marker = 1));
    await page.evaluate(() => (window.__lose = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context')).loseContext());
    await sleep(500);
    const lost = await page.evaluate(() => [document.body.classList.contains('L'), getComputedStyle(document.querySelector('h')).display, document.querySelector('h').textContent]);
    await page.screenshot({ path: 'shots/T13/lost.png' });
    await Promise.all([page.waitForEvent('load', { timeout: 20000 }).catch(() => null), page.evaluate(() => window.__lose.restoreContext())]);
    await ready(page);
    const reloaded = await page.evaluate(() => window.__marker === undefined);
    check('a lost context shows the notice; restored, the page reloads', lost[0] && lost[1] === 'block' && reloaded, `${JSON.stringify(lost)} reloaded ${reloaded}`);

    // Stored garbage gives the defaults; a mark on the tier about to be used steps it down.
    await store(context, 'x,y,7,,99,3,-4,a,b,c,d');
    await page.reload();
    await ready(page);
    const g = await pressed(page);
    const want = await page.evaluate(() => ['00', '12', '22', '30', '40', '50', '60'].filter((v) => document.querySelector('[value="' + v + '"]')).join(' '));
    check('garbage stored: the defaults (Sunset, High, display, sound on, 88.8, clean, full screen off)', g.split(' ').sort().join(' ') === want, `${g} (want ${want})`);
    await store(context, '0,2,0,1,0,0,1984,0,0,2,2');
    await page.reload();
    await ready(page);
    const s = await page.evaluate(() => localStorage.sc64);
    const p = await pressed(page);
    check('a boot that finds its own mark (High) starts at Medium, keeps it, and clears the mark', p.includes('11') && /,1,-1$/.test(s), `pressed ${p}; stored ${s}`);
    errors(check, 'packed messages', log);
  } finally {
    await context.close();
  }

  // The dev page: S[S_MOTION] follows the media query live.
  await t.page.waitForFunction(() => window.__A && document.body.classList.contains('Q'), null, { timeout: 90000 });
  const m0 = await t.page.evaluate(() => window.__A.S[8]);
  await t.page.emulateMedia({ reducedMotion: 'reduce' });
  await sleep(200);
  const m1 = await t.page.evaluate(() => window.__A.S[8]);
  check('dev page: reduced motion is written to S live (0 then 1)', m0 === 0 && m1 === 1, `${m0} -> ${m1}`);
}
