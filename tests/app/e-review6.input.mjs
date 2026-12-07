// npm run input (plans/T13-app-shell.md and plans/T14-performance.md, review round 6): the packed
// file, one check per page finding a browser can show. Each was seen failing on the page before its
// fix (the plans' Progress).
//   3  Low stored, opened with ?q=high, the context lost before four frames are drawn; then the page
//      loaded again with ?q=high: the stored tier to keep is still Low (the crash mark's step-down
//      from the forced High must not raise what the user kept)
//   7  sound on, ENTER, then the context lost: the sound stops, and hiding and showing the page
//      before a restore does not start it again
import { fileUrl, watchConsole } from '../../scripts/lib/browser.mjs';
import { AUDIO_SPY, DESKTOP, errors, PACKED, ready, sleep } from './lib.mjs';

export const target = 'app';

async function openWith(browser, options, scripts = [], query = '') {
  const context = await browser.newContext(options);
  await context.addInitScript(AUDIO_SPY);
  for (const s of scripts) await context.addInitScript(s);
  const page = await context.newPage();
  const log = watchConsole(page);
  await page.goto(fileUrl(PACKED, query));
  return { context, page, log };
}

const stored = (page) => page.evaluate(() => String(localStorage.sc64));

/** Low stored as the user's tier (field 9) and as the tier of that moment, no mark. */
const LOW = `if (!localStorage.sc64) localStorage.sc64 = '0,0,0,1,0,0,1984,0,0,0,-1';`;

/** The context lost at the first draw call of the first load only (a session flag), so the next
 *  load of the same tab boots normally. */
const LOSE_ONCE = `(() => {
  if (sessionStorage.lostOnce) return;
  sessionStorage.lostOnce = 1;
  const P = WebGL2RenderingContext.prototype;
  let done = 0;
  for (const k of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
    const d = P[k];
    P[k] = function (...a) { if (!done++) this.getExtension('WEBGL_lose_context').loseContext(); return d.apply(this, a); };
  }
})();`;

const visible = (page, shown) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { value: h, configurable: true });
  document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
}, !shown);

export async function run(t) {
  const { check } = t;
  const browser = t.page.context().browser();

  // 3: Low stored; ?q=high lost before four frames; loaded again with ?q=high.
  {
    const { context, page, log } = await openWith(browser, DESKTOP, [LOW, LOSE_ONCE], '?q=high');
    try {
      await page.waitForFunction(() => document.body && document.body.classList.contains('L'), null, { timeout: 90000 }).catch(() => {});
      const lost = await stored(page);
      await page.reload();
      await ready(page);
      await sleep(500);
      const after = await stored(page);
      const f0 = lost.split(','), f1 = after.split(',');
      check('3: Low stored, ?q=high lost before four frames, then ?q=high again: the tier kept is still Low',
        f0[9] === '0' && f1[9] === '0',
        `stored after the loss "${lost}", after the second load "${after}" (field 9 the tier kept, field 10 the mark)`);
      errors(check, '3', { errors: log.errors.filter((e) => !/context|CONTEXT/.test(e)), warnings: log.warnings });
    } finally {
      await context.close();
    }
  }

  // 7: sound on (the default), ENTER, the context lost; then hidden and shown.
  {
    const { context, page, log } = await openWith(browser, DESKTOP);
    try {
      await ready(page);
      await page.click('m>button');
      await sleep(1500);
      const before = await page.evaluate(() => window.__ac.map((c) => c.state).join());
      await page.evaluate(() => document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
      await page.waitForFunction(() => document.body.classList.contains('L'), null, { timeout: 20000 }).catch(() => {});
      await sleep(1000);
      const lost = await page.evaluate(() => window.__ac.map((c) => c.state).join());
      await visible(page, false);
      await sleep(500);
      await visible(page, true);
      await sleep(1000);
      const back = await page.evaluate(() => window.__ac.map((c) => c.state).join());
      check('7: after a context loss the sound stops, and hiding and showing the page does not start it again',
        before === 'running' && lost !== 'running' && back !== 'running',
        `audio context: flying "${before}", 1 s after the loss "${lost}", after hiding and showing "${back}"`);
      errors(check, '7', { errors: log.errors.filter((e) => !/context|CONTEXT/.test(e)), warnings: log.warnings });
    } finally {
      await context.close();
    }
  }
}
