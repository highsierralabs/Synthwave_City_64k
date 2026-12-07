// npm run input (plans/T13-app-shell.md M5, review round 2): the packed file, one check per finding
// that a browser can show. Each was seen failing on the page before its fix (the plan's Progress).
//   2  a touch-first device offers 30 and 60 only, and a stored Display (0) restores as 60 (R5)
//   6  hiding the page before the settings are restored (here: the no-WebGL2 page) writes nothing
//   7  the camera takes no key behind the first title
//   1  a program that will not link shows the start-up failure message, not the menu
//   9  a context lost before the fourth frame stops the page's polling
//  13  launched standalone: no full-screen row and no full-screen button, even with the API
//  15  pressing the Detail choice already chosen does not reallocate the targets
//  17  with FEAT_STATS: the stats text is not rewritten while the menu is open
import { fileUrl, launchEngine, watchConsole } from '../../scripts/lib/browser.mjs';
import { AUDIO_SPY, classes, DESKTOP, errors, isOff, openPacked, PACKED, PHONE, pressed, ready, sleep, text } from './lib.mjs';

export const target = 'app';

/** A context on the packed file with `script` run before the page's own, not waiting for the menu. */
async function openWith(browser, options, script, query = '') {
  const context = await browser.newContext(options);
  await context.addInitScript(AUDIO_SPY);
  await context.addInitScript(script);
  const page = await context.newPage();
  const log = watchConsole(page);
  await page.goto(fileUrl(PACKED, query));
  return { context, page, log };
}

/** Stores `value` as the settings once per tab (a reload keeps what the page wrote). */
const STORE = (v) => `if (!sessionStorage.w) { localStorage.sc64 = ${JSON.stringify(v)}; sessionStorage.w = 1; }`;

/** Hides and shows the page as the browser does (the event bubbles). */
const hide = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { value: h, configurable: true });
  document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
}, hidden);

export async function run(t) {
  const { check } = t;
  const browser = t.page.context().browser();

  // 2: a phone with Display stored.
  {
    const { context, page, log } = await openWith(browser, PHONE, STORE('0,1,0,1,0,0,1984,0,0,1,-1'));
    try {
      await ready(page);
      const p = await pressed(page);
      const display = await page.evaluate(() => !!document.querySelector('[value="22"]'));
      check('2: touch-first: no Display choice, and a stored Display restores as 60', !display && p.includes('21'), `Display offered ${display}; pressed ${p}`);
      errors(check, '2', log);
    } finally {
      await context.close();
    }
  }

  // 6: the no-WebGL2 page, hidden: the stored settings stay as they were.
  {
    const nb = await launchEngine('chromium', 'nowebgl');
    try {
      const context = await nb.newContext({ viewport: DESKTOP.viewport });
      const want = '2,0,30,0,1,0,77,0,0,0,-1';
      await context.addInitScript(STORE(want));
      const page = await context.newPage();
      await page.goto(fileUrl(PACKED));
      await page.waitForFunction(() => /WebGL2/.test(document.querySelector('g')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {});
      await hide(page, true);
      await sleep(200);
      const got = await page.evaluate(() => localStorage.sc64);
      check('6: hiding the page before the settings are restored writes nothing over them', got === want, `stored "${got}" (want "${want}")`);
    } finally {
      await nb.close();
    }
  }

  // 7: keys behind the first title.
  {
    const { context, page, log } = await openPacked(browser, DESKTOP);
    try {
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.down('w');
      await sleep(400);
      await page.keyboard.up('w');
      await page.keyboard.press('1');
      await sleep(600);
      const c = await classes(page);
      const toast = await text(page, 't');
      check('7: W and 1 behind the first title do nothing (no free flight, no viewpoint toast)', !/\bF\b/.test(c) && !toast, `classes "${c}", toast "${toast}"`);
      errors(check, '7', log);
    } finally {
      await context.close();
    }
  }

  // 1: the first program to be checked (post's) will not link.
  {
    const fail = `(() => {
      const P = WebGL2RenderingContext.prototype, get = P.getProgramParameter;
      let n = 0;
      P.getProgramParameter = function (p, k) { return k == 35714 && !n++ ? false : get.call(this, p, k); };
    })();`;
    const { context, page } = await openWith(browser, DESKTOP, fail);
    try {
      await page.waitForFunction(() => (document.body && document.body.classList.contains('Q')) || /could not be started/.test(document.querySelector('g')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => {});
      await sleep(500);
      const r = await page.evaluate(() => [document.body.className, document.querySelector('g')?.textContent ?? '', (window.__E || []).length]);
      check('1: a program that will not link shows the start-up failure message instead of the menu', /could not be started/.test(r[1]) && !/\bQ\b/.test(r[0]) && r[2] > 0, JSON.stringify(r).slice(0, 200));
    } finally {
      await context.close();
    }
  }

  // 9: the context lost at the first draw: the page stops asking for frames.
  {
    const lose = `(() => {
      window.__raf = 0;
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = function (f) { window.__raf++; return raf.call(this, f); };
      const P = WebGL2RenderingContext.prototype;
      let done = 0;
      for (const k of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
        const d = P[k];
        P[k] = function (...a) { if (!done++) this.getExtension('WEBGL_lose_context').loseContext(); return d.apply(this, a); };
      }
    })();`;
    const { context, page } = await openWith(browser, DESKTOP, lose);
    try {
      await page.waitForFunction(() => document.body && document.body.classList.contains('L'), null, { timeout: 60000 }).catch(() => {});
      await sleep(300);
      const a = await page.evaluate(() => window.__raf);
      await sleep(1000);
      const b = await page.evaluate(() => [window.__raf, document.body.className]);
      check('9: after a context loss before the fourth frame, no animation frame is asked for', /\bL\b/.test(b[1]) && b[0] - a < 3, `${b[0] - a} requests in 1 s; classes "${b[1]}"`);
    } finally {
      await context.close();
    }
  }

  // 13: standalone (display-mode) on a device with the Fullscreen API.
  {
    const standalone = `(() => {
      const m = window.matchMedia;
      window.matchMedia = function (q) { return /display-mode/.test(q) ? { matches: true, media: q, onchange: null, addEventListener() {}, addListener() {} } : m.call(this, q); };
    })();`;
    const { context, page, log } = await openWith(browser, PHONE, standalone);
    try {
      await ready(page);
      const r = await page.evaluate(() => [!!document.fullscreenEnabled, !!document.querySelector('[value="60"]'), !!document.querySelector('[value=f]'), /full screen|home screen/i.test(document.querySelector('m').textContent)]);
      check('13: launched standalone with the API present: no full-screen row, button or hint', r[0] && !r[1] && !r[2] && !r[3], `api ${r[0]}, row ${r[1]}, button ${r[2]}, text ${r[3]}`);
      errors(check, '13', log);
    } finally {
      await context.close();
    }
  }

  // 15: Detail pressed again on the chosen tier.
  {
    const count = `(() => {
      window.__alloc = 0;
      const P = WebGL2RenderingContext.prototype;
      for (const k of ['texImage2D', 'texStorage2D', 'renderbufferStorage', 'renderbufferStorageMultisample']) {
        const f = P[k];
        P[k] = function (...a) { window.__alloc++; return f.apply(this, a); };
      }
    })();`;
    const { context, page, log } = await openWith(browser, DESKTOP, count);
    try {
      await ready(page);
      await sleep(500);
      const p = await pressed(page);
      const chosen = p.split(' ').find((v) => v[0] === '1');
      const a = await page.evaluate(() => window.__alloc);
      await page.click(`[value="${chosen}"]`);
      await sleep(600);
      const b = await page.evaluate(() => window.__alloc);
      check('15: pressing the Detail choice already chosen reallocates nothing', b === a, `${b - a} allocations after pressing ${chosen}`);
      errors(check, '15', log);
    } finally {
      await context.close();
    }
  }

  // 17: the stats text while the menu is open (only with FEAT_STATS on).
  if (!isOff('FEAT_STATS')) {
    const { context, page, log } = await openPacked(browser, DESKTOP);
    try {
      await page.click('m>button');
      await sleep(500);
      await page.keyboard.press('h');
      await sleep(900);
      await page.keyboard.press('Escape');
      await sleep(500);
      const a = await text(page, 'pre');
      await sleep(1300);
      const b = await text(page, 'pre');
      check('17: the stats text is not rewritten while the menu is open', a === b && /fps/.test(a), `"${a.slice(0, 40)}" / "${b.slice(0, 40)}"`);
      errors(check, '17', log);
    } finally {
      await context.close();
    }
  } else check('17: FEAT_STATS is off: no stats timer to check', true);
}
