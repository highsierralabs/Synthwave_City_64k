// npm run input (plans/T13-app-shell.md, review round 3): the packed file, one check per finding a
// browser can show. Each was seen failing on the page before its fix (the plan's Progress).
//   6  the closing title or menu takes no tap, drag or Tab: a tap where New was within 100 ms of ENTER
//      or Resume loads nothing, a drag right after reaches the canvas, Tab does not focus a menu control
//   2  a context lost while the title or menu is up, or before ENTER appears: the notice is on top
//      and no menu control can be hit
//   1  an uncaught error inside the first frames (the first scene-target allocation throws a TypeError) shows
//      the start-up failure message with the error's text; an error after the menu is up changes
//      nothing the user sees
//   4  a page becoming visible again writes nothing over what another tab saved
//   3  M within the first 150 ms after ENTER wins over the start-up fade-in (and the reverse, with
//      the sound stored off): the output gain after 1 s
//  11  with FEAT_STATS and FEAT_PHOTO: the stats text is not rewritten while photo mode hides it
//  10  DEV with FEAT_CRT: a restored CRT choice survives post's init without a ?crt= parameter
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, pageFor, scratchDir } from '../../scripts/lib/bundle.mjs';
import { fileUrl, ROOT, watchConsole } from '../../scripts/lib/browser.mjs';
import { AUDIO_SPY, classes, DESKTOP, errors, isOff, PACKED, PHONE, ready, sleep } from './lib.mjs';

export const target = 'app';

/** Before the page: every pointerdown's target tag (seen at the window, capturing), and the gain
 *  node that feeds the destination (the radio's `out`). */
const SPY = `(() => {
  window.__pd = [];
  addEventListener('pointerdown', (e) => window.__pd.push(e.target.tagName), true);
  if (window.AudioNode) {
    const c = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (d, ...a) { if (window.AudioDestinationNode && d instanceof AudioDestinationNode) window.__out = this; return c.call(this, d, ...a); };
  }
})();`;

/** A context on `file` with `scripts` run before the page's own, not waiting for the menu. */
async function openWith(browser, options, scripts = [], query = '', file = PACKED) {
  const context = await browser.newContext(options);
  await context.addInitScript(AUDIO_SPY);
  await context.addInitScript(SPY);
  for (const s of scripts) await context.addInitScript(s);
  const page = await context.newPage();
  const log = watchConsole(page);
  await page.goto(fileUrl(file, query));
  return { context, page, log };
}

/** Stores `value` as the settings once per tab (a reload keeps what the page wrote). */
const STORE = (v) => `if (!sessionStorage.w) { localStorage.sc64 = ${JSON.stringify(v)}; sessionStorage.w = 1; }`;

/** The centre of the first element matching `sel`, in CSS pixels. */
const centre = (page, sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
}, sel);

/** What a tap at (x, y) would hit: the tag, and whether it lies in the overlay or the notice. */
const hit = (page, [x, y]) => page.evaluate(([x, y]) => {
  const e = document.elementFromPoint(x, y);
  return e ? e.tagName + (e.closest('o') ? ' in o' : '') + (e.closest('h') ? ' in h' : '') : 'nothing';
}, [x, y]);

export async function run(t) {
  const { check } = t;
  const browser = t.page.context().browser();

  // 6: ENTER, then Resume, each followed at once by a tap where New was, a drag and a Tab. Mouse on
  //    the desktop, touch (CDP) on the phone.
  for (const [view, options] of [['desktop', DESKTOP], ['phone', PHONE]]) {
    const { context, page, log } = await openWith(browser, options);
    try {
      await ready(page);
      const cdp = await context.newCDPSession(page);
      const tap = async ([x, y]) => {
        if (view === 'desktop') return page.mouse.click(x, y);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      const drag = async ([x, y]) => {
        if (view === 'desktop') {
          await page.mouse.move(x, y);
          await page.mouse.down();
          for (let i = 1; i <= 5; i++) await page.mouse.move(x + 30 * i, y);
          return page.mouse.up();
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 2 }] });
        for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 20 * i, y, id: 2 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      for (const step of ['ENTER', 'Resume']) {
        if (step === 'Resume') {
          // The menu back (the touch ≡ or Esc), fully shown before Resume.
          if (view === 'desktop') await page.keyboard.press('Escape');
          else await tap(await centre(page, 'n [value=m]'));
          await sleep(1000);
        }
        const url = page.url();
        const newAt = await centre(page, '[value=n]');
        const enterAt = await centre(page, 'm>button');
        await page.evaluate(() => (window.__pd.length = 0));
        const t0 = Date.now();
        await tap(enterAt);
        await tap(newAt);
        const ms = Date.now() - t0;
        await drag([newAt[0] - 60, newAt[1]]);
        await page.keyboard.press('Tab');
        const focus = await page.evaluate(() => (document.activeElement.closest('o') ? 'in o: ' + document.activeElement.outerHTML.slice(0, 30) : document.activeElement.tagName));
        await sleep(1200);
        const pd = await page.evaluate(() => window.__pd.slice());
        const c = await classes(page);
        check(`6 (${view}, ${step}): a tap where New was ${ms} ms later loads nothing, the drag after reaches the canvas, Tab stays out of the menu`,
          ms < 100 && page.url() === url && /\bR\b/.test(c) && pd.length >= 3 && pd.slice(1).every((x) => x === 'CANVAS') && !/^in o/.test(focus),
          `url ${page.url() === url ? 'same' : 'changed to ' + page.url().split('?')[1]}; pointerdown targets ${pd.join(',')}; focus after Tab ${focus}; classes "${c}"`);
        await page.evaluate(() => document.activeElement.blur());
      }
      errors(check, `6 ${view}`, log);
    } finally {
      await context.close();
    }
  }

  // 2: the context lost (a) with the first title's menu up, (b) with the menu open after ENTER and Esc,
  //    (c) at the first draw, before ENTER appears.
  const LOSE_AT_FIRST_DRAW = `(() => {
    const P = WebGL2RenderingContext.prototype;
    let done = 0;
    for (const k of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
      const d = P[k];
      P[k] = function (...a) { if (!done++) this.getExtension('WEBGL_lose_context').loseContext(); return d.apply(this, a); };
    }
  })();`;
  for (const when of ['title', 'menu', 'loading']) {
    const { context, page } = await openWith(browser, DESKTOP, when === 'loading' ? [LOSE_AT_FIRST_DRAW] : []);
    try {
      let enterAt = [640, 360];
      if (when !== 'loading') {
        await ready(page);
        enterAt = await centre(page, 'm>button');
        if (when === 'menu') {
          await page.click('m>button');
          await sleep(800);
          await page.keyboard.press('Escape');
          await sleep(800);
        }
        await page.evaluate(() => document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
      }
      await page.waitForFunction(() => document.body && document.body.classList.contains('L'), null, { timeout: 60000 }).catch(() => {});
      await sleep(800);
      const at = await centre(page, 'h');
      // The keys too: ENTER had the focus (the first title); Enter and Tab, Enter must not enter.
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await sleep(300);
      const r = [await hit(page, at), await hit(page, enterAt), await classes(page)];
      check(`2 (${when}): the context-loss notice is on top and no menu control can be hit or pressed`, / in h/.test(r[0]) && !/ in o/.test(r[1]) && /\bL\b/.test(r[2]) && !/\bR\b/.test(r[2]),
        `at the notice: ${r[0]}; at ENTER: ${r[1]}; classes "${r[2]}"`);
      if (when === 'title') await page.screenshot({ path: join(ROOT, 'shots', 'R3', '2-lost-title.png') }).catch(() => {});
    } finally {
      await context.close();
    }
  }

  // 1: the first scene-target allocation throws (once); then an error after the menu is up. The
  //    driver's answer to target()'s sample-count query is null once, so the page's own code throws a
  //    TypeError there (an error thrown by the init script itself reaches the page muted, as
  //    "Script error.").
  {
    const THROW_ONCE = `(() => {
      const P = WebGL2RenderingContext.prototype, f = P.getInternalformatParameter;
      let n = 0;
      P.getInternalformatParameter = function (...a) { return n++ ? f.apply(this, a) : null; };
    })();`;
    const { context, page } = await openWith(browser, DESKTOP, [THROW_ONCE]);
    try {
      await page.waitForFunction(() => /could not be started/.test(document.querySelector('g')?.textContent ?? '') || document.body.classList.contains('Q'), null, { timeout: 20000 }).catch(() => {});
      await sleep(300);
      const r = await page.evaluate(() => [document.body.className, document.querySelector('g')?.textContent ?? '']);
      // The text is what window.onerror is given: Chromium mutes an error from code the container
      // evaluates with `.then(eval)` to "Script error." (tools/pack; .tmp/R3/muted.mjs), Firefox does
      // not; so either the TypeError or the muted text, never the loading status.
      check('1: an error in the first frames shows the start-up failure message with the text the page is given', /could not be started on this device\.(.*TypeError|Script error)/.test(r[1]) && !/\bQ\b/.test(r[0]), JSON.stringify(r).slice(0, 200));
      await page.screenshot({ path: join(ROOT, 'shots', 'R3', '1-first-frame-error.png') }).catch(() => {});
    } finally {
      await context.close();
    }
  }
  {
    const { context, page } = await openWith(browser, DESKTOP);
    try {
      await ready(page);
      await page.evaluate(() => setTimeout(() => { throw new Error('R3 test double: later'); }));
      await sleep(500);
      const r = await page.evaluate(() => [document.body.className, getComputedStyle(document.querySelector('m')).display, document.querySelector('g').textContent]);
      check('1: an error after the menu is up leaves the menu as it was', /\bQ\b/.test(r[0]) && r[1] !== 'none', JSON.stringify(r).slice(0, 200));
    } finally {
      await context.close();
    }
  }

  // 4: two tabs of one origin. B chooses a station and 30 fps; A becomes visible again.
  {
    const context = await browser.newContext(DESKTOP);
    try {
      const a = await context.newPage();
      await a.goto(fileUrl(PACKED));
      await ready(a);
      const b = await context.newPage();
      await b.goto(fileUrl(PACKED));
      await ready(b);
      await b.click('[value="41"]');
      await b.click('[value="20"]');
      const saved = await b.evaluate(() => localStorage.sc64);
      await a.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: false, configurable: true });
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
      });
      await sleep(200);
      const got = await a.evaluate(() => localStorage.sc64);
      check('4: a tab becoming visible writes nothing over what another tab saved', got === saved && /^\d,\d,30,\d,1,/.test(saved), `stored "${got}" (the other tab saved "${saved}")`);
    } finally {
      await context.close();
    }
  }

  // 3: M at once after ENTER (sound on), and with the sound stored off; the gain after 1 s.
  for (const [what, store, want] of [['mute', null, 'silent'], ['unmute', '0,2,0,0,0,0,1984,0,0,2,-1', 'sounding']]) {
    const { context, page } = await openWith(browser, DESKTOP, store ? [STORE(store)] : []);
    try {
      await ready(page);
      await page.click('m>button');
      await page.keyboard.press('m');
      const at = await page.evaluate(() => window.__ac[0] && [window.__ac[0].currentTime, window.__ac[0].state]);
      await sleep(1000);
      const g = await page.evaluate(() => [window.__out ? window.__out.gain.value : -1, document.querySelector('t').textContent, window.__ac[0] && window.__ac[0].state]);
      const pass = want === 'silent' ? g[0] >= 0 && g[0] < 0.01 : g[0] > 0.2;
      check(`3 (${what}): M right after ENTER (audio time ${at && at[0].toFixed(3)} s) is what plays after 1 s: ${want}`, pass && g[1] === (want === 'silent' ? 'sound off' : 'sound on'), `gain ${g[0].toFixed(4)}, toast "${g[1]}", context ${g[2]}`);
    } finally {
      await context.close();
    }
  }

  // 11: stats under photo mode (FEAT_STATS and FEAT_PHOTO on only).
  if (!isOff('FEAT_STATS') && !isOff('FEAT_PHOTO')) {
    const { context, page, log } = await openWith(browser, DESKTOP);
    try {
      await ready(page);
      await page.click('m>button');
      await sleep(500);
      await page.keyboard.press('h');
      await sleep(900);
      await page.keyboard.press('p');
      await sleep(500);
      const a = await page.evaluate(() => document.querySelector('pre').textContent);
      await sleep(1300);
      const b = await page.evaluate(() => [document.querySelector('pre').textContent, document.body.className]);
      check('11: the stats text is not rewritten while photo mode hides it', a === b[0] && /fps/.test(a) && /\bP\b/.test(b[1]), `"${a.slice(0, 40)}" / "${b[0].slice(0, 40)}", classes "${b[1]}"`);
      errors(check, '11', log);
    } finally {
      await context.close();
    }
  } else check('11: FEAT_STATS or FEAT_PHOTO is off: nothing to check', true);

  // 10: the DEV app with FEAT_CRT on (a stub of src/features.ts), CRT stored, no ?crt=.
  {
    const dir = scratchDir('input');
    const features = (await import('node:fs')).readFileSync(join(ROOT, 'src', 'features.ts'), 'utf8').replace(/FEAT_CRT = false/, 'FEAT_CRT = true');
    writeFileSync(join(dir, 'crt.js'), await bundle({ entry: join(ROOT, 'src', 'main.ts'), dev: true, stubs: new Map([[join(ROOT, 'src', 'features.ts'), features]]) }));
    writeFileSync(join(dir, 'crt.html'), pageFor('crt.js'));
    const { context, page } = await openWith(browser, DESKTOP, [STORE('0,2,0,1,0,0.7,1984,0,0,2,-1')], '', join(dir, 'crt.html'));
    try {
      await ready(page);
      await sleep(300);
      const r = await page.evaluate(() => [window.__A.S[5], localStorage.sc64]);
      check('10: DEV, FEAT_CRT: a stored CRT choice survives without ?crt=', r[0] > 0.69 && r[0] < 0.71 && /^\d,\d,\d+,1,0,0\.7,/.test(r[1]), `S_CRT ${r[0]}, stored "${r[1]}"`);
    } finally {
      await context.close();
    }
  }
}
