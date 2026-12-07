// npm run input (plans/T13-app-shell.md, review round 7): the packed file, one check per page
// finding a browser can show. Each was seen failing on the page before its fix (the plan's Progress).
//   1  High stored, no crash mark; opened with ?q=low, the menu reached; then opened again without
//      the query: the city starts at High and High is still the tier kept (a ?q= of one visit is not
//      stored; only a crash mark's own step-down lowers the tier kept)
//   4  sound on, ENTER, then an error unrelated to the context thrown in a handler (window.onerror
//      runs); hiding and showing the page starts the sound again, and so does Resume after the menu
//      (the sound is kept off after a context loss only: e-review6 scenario 7)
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

/** High stored as the user's tier (field 9) and as the tier of that moment (field 1), no mark. */
const HIGH = `if (!localStorage.sc64) localStorage.sc64 = '0,2,0,1,0,0,1984,0,0,2,-1';`;

const visible = (page, shown) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { value: h, configurable: true });
  document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
}, !shown);

const states = (page) => page.evaluate(() => window.__ac.map((c) => c.state).join());

export async function run(t) {
  const { check } = t;
  const browser = t.page.context().browser();

  // 1: High stored; a visit with ?q=low to the menu; then a visit without the query.
  {
    const { context, page, log } = await openWith(browser, DESKTOP, [HIGH], '?q=low');
    try {
      await ready(page);
      await sleep(500);
      const low = await stored(page);
      await page.goto(fileUrl(PACKED));
      await ready(page);
      await sleep(500);
      const after = await stored(page);
      const f0 = low.split(','), f1 = after.split(',');
      check('1: High stored, a ?q=low visit, then a visit without it: the city starts at High and High is kept',
        f0[1] === '0' && f0[9] === '2' && f1[1] === '2' && f1[9] === '2',
        `stored in the ?q=low visit "${low}", in the next visit "${after}" (field 1 the tier used, field 9 the tier kept)`);
      errors(check, '1', log);
    } finally {
      await context.close();
    }
  }

  // 4: sound on (the default), ENTER, an unrelated error; then hidden and shown, then menu and Resume.
  {
    const { context, page, log } = await openWith(browser, DESKTOP);
    try {
      await ready(page);
      await page.click('m>button');
      await sleep(1500);
      const before = await states(page);
      await page.evaluate(() => void setTimeout(() => {
        throw new Error('review7 unrelated error');
      }));
      await sleep(300);
      await visible(page, false);
      await sleep(500);
      const hidden = await states(page);
      await visible(page, true);
      await sleep(1000);
      const back = await states(page);
      check('4: after an unrelated error, hiding and showing the page starts the sound again',
        before === 'running' && hidden !== 'running' && back === 'running',
        `audio context: flying "${before}", hidden "${hidden}", shown again "${back}"`);
      await page.keyboard.press('Escape');
      await sleep(800);
      await visible(page, false);
      await sleep(300);
      await visible(page, true);
      await sleep(300);
      await page.click('m>button');
      await sleep(1000);
      const resumed = await states(page);
      const cls = await page.evaluate(() => document.body.className);
      check('4: and Resume after the menu plays it (the page is not stopped as after a context loss)',
        resumed === 'running' && !/\bL\b/.test(cls),
        `audio context after Resume "${resumed}", body classes "${cls}"`);
      const unrelated = log.errors.filter((e) => /review7 unrelated error/.test(e));
      check('4: the injected error reached the page', unrelated.length > 0, `${unrelated.length} console line(s)`);
      errors(check, '4', { errors: log.errors.filter((e) => !/review7 unrelated error/.test(e)), warnings: log.warnings });
    } finally {
      await context.close();
    }
  }
}
