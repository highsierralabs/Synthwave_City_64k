// npm run input (plans/T13-app-shell.md, review round 4): the packed file, one check per finding a
// browser can show. Each was seen failing on the page before its fix (the plan's Progress).
//   5  a context lost behind the menu (opened with ?autostart=1 and Esc), or while the city runs:
//      Esc never enters the city again behind the notice (no R, no sound started); on a phone the
//      touch menu button then a tap where ENTER was enter nothing either
//   4  an error thrown just after the fourth frame (a microtask queued at its end) shows the start-up
//      failure message, not the menu
//   3  an error thrown in every frame before the menu: once the failure message is up, nothing more
//      is drawn
//   6  the menu reopened after the overlay finished hiding (Esc on the desktop, the touch menu
//      button on a phone): Resume has the focus at once, Enter resumes, and Tab stays in the menu
//   2  a tab hidden without having changed anything writes nothing over what another tab saved
//   G  frames slowed at the title and the menu (a busy wait in each frame while the city is not
//      shown) move neither the render scale nor the stored tier; after ENTER the scale holds
//   1  with FEAT_GAMEPAD: served with Permissions-Policy: gamepad=() the menu still comes
//   7  with FEAT_GAMEPAD: after the last pad goes, getGamepads is no longer called every frame
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileUrl, watchConsole } from '../../scripts/lib/browser.mjs';
import { AUDIO_SPY, classes, DESKTOP, errors, isOff, PACKED, PHONE, ready, sleep } from './lib.mjs';

export const target = 'app';

/** A context on the packed file (or `url`) with `scripts` run before the page's own, not waiting for the menu. */
async function openWith(browser, options, scripts = [], query = '', url = fileUrl(PACKED, query)) {
  const context = await browser.newContext(options);
  await context.addInitScript(AUDIO_SPY);
  for (const s of scripts) await context.addInitScript(s);
  const page = await context.newPage();
  const log = watchConsole(page);
  await page.goto(url);
  return { context, page, log };
}

/** The centre of the first element matching `sel`, in CSS pixels. */
const centre = (page, sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
}, sel);

/** The focused element: tag, value, and whether it is in the overlay. */
const focused = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return a.tagName + (a.value ? '[' + a.value + ']' : '') + (a.closest('o') ? ' in o' : '');
});

const lose = (page) => page.evaluate(() => document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
const lostShown = (page) => page.waitForFunction(() => document.body.classList.contains('L'), null, { timeout: 20000 }).catch(() => {});
const failed = (page) => page.waitForFunction(() => /could not be started/.test(document.querySelector('g')?.textContent ?? '') || document.body.classList.contains('Q'), null, { timeout: 90000 }).catch(() => {});

/** Counts draw calls (window.__draws) and marks when a draw went to the canvas (window.__drew). */
const DRAWS = `(() => {
  window.__draws = 0;
  const P = WebGL2RenderingContext.prototype, bind = P.bindFramebuffer;
  P.bindFramebuffer = function (t, f) { if (t !== 36008) window.__canvas = f === null; return bind.call(this, t, f); };
  for (const k of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
    const d = P[k];
    P[k] = function (...a) {
      window.__draws++;
      if (window.__canvas) { window.__drew = 1; if (window.__throwOnCanvas) throw new Error('R4 test double: post'); }
      return d.apply(this, a);
    };
  }
})();`;

export async function run(t) {
  const { check } = t;
  const browser = t.page.context().browser();

  // 5: (a) ?autostart=1, Esc, the context lost behind the menu, Esc twice; (b) ENTER, lost while
  //    running, Esc twice; (c) a phone: ENTER, lost while running, the touch menu button, a tap where
  //    ENTER was.
  for (const how of ['autostart', 'running', 'phone']) {
    const { context, page } = await openWith(browser, how === 'phone' ? PHONE : DESKTOP, [], how === 'autostart' ? '?autostart=1' : '');
    try {
      await ready(page);
      const enterAt = await centre(page, 'm>button');
      if (how === 'autostart') {
        await sleep(800);
        await page.keyboard.press('Escape');
        await sleep(800);
      } else {
        if (how === 'phone') await page.touchscreen.tap(...enterAt);
        else await page.click('m>button');
        await sleep(800);
      }
      const before = await page.evaluate(() => window.__ac.length);
      await lose(page);
      await lostShown(page);
      await sleep(500);
      if (how === 'phone') {
        await page.touchscreen.tap(...(await centre(page, 'n [value=m]')));
        await sleep(500);
        await page.touchscreen.tap(...enterAt);
      } else {
        await page.keyboard.press('Escape');
        await sleep(500);
        await page.keyboard.press('Escape');
      }
      await sleep(500);
      const c = await classes(page);
      const ac = await page.evaluate(() => window.__ac.length);
      check(`5 (${how}): after a context loss nothing enters the city behind the notice`, /\bL\b/.test(c) && !/\bR\b/.test(c) && ac === before,
        `classes "${c}"; audio contexts ${before} before the loss, ${ac} after`);
    } finally {
      await context.close();
    }
  }

  // 4: a microtask queued at the end of the fourth drawn frame throws.
  {
    const FOURTH = `(() => {
      const raf = window.requestAnimationFrame.bind(window);
      let n = 0;
      window.requestAnimationFrame = (cb) => raf((ts) => {
        window.__drew = 0;
        cb(ts);
        if (window.__drew && ++n === 4) queueMicrotask(() => { throw new Error('R4 test double: after the fourth frame'); });
      });
    })();`;
    const { context, page } = await openWith(browser, DESKTOP, [DRAWS, FOURTH]);
    try {
      await failed(page);
      await sleep(500);
      const r = await page.evaluate(() => [document.body.className, document.querySelector('g')?.textContent ?? '']);
      check('4: an error just after the fourth frame shows the start-up failure message, not the menu', /could not be started/.test(r[1]) && !/\bQ\b/.test(r[0]), JSON.stringify(r).slice(0, 160));
    } finally {
      await context.close();
    }
  }

  // 3: the final pass throws in every frame; draws counted for 1 s once the message is up.
  {
    const { context, page } = await openWith(browser, DESKTOP, [DRAWS, 'window.__throwOnCanvas = 1;']);
    try {
      await failed(page);
      await sleep(200);
      const a = await page.evaluate(() => window.__draws);
      await sleep(1000);
      const r = await page.evaluate(() => [window.__draws, document.body.className, document.querySelector('g')?.textContent ?? '']);
      check('3: after a frame error before the menu, nothing more is drawn under the failure message', r[0] === a && /could not be started/.test(r[2]) && !/\bQ\b/.test(r[1]),
        `${r[0] - a} draw calls in the second after the message; ${JSON.stringify(r.slice(1)).slice(0, 120)}`);
    } finally {
      await context.close();
    }
  }

  // 6: the menu back after the overlay finished hiding.
  for (const [view, options] of [['desktop', DESKTOP], ['phone', PHONE]]) {
    const { context, page, log } = await openWith(browser, options);
    try {
      await ready(page);
      await sleep(500);
      const tap = async (sel) => {
        const at = await centre(page, sel);
        return view === 'phone' ? page.touchscreen.tap(...at) : page.mouse.click(...at);
      };
      await tap('m>button');
      await sleep(1500);
      const back = () => (view === 'phone' ? tap('n [value=m]') : page.keyboard.press('Escape'));
      await back();
      const f = await focused(page);
      await page.keyboard.press('Enter');
      await sleep(500);
      const c1 = await classes(page);
      await sleep(1000);
      await back();
      await page.keyboard.press('Tab');
      const tab = await focused(page);
      check(`6 (${view}): the menu reopened gives Resume the focus, Enter resumes, Tab stays in the menu`, /^BUTTON\[e\] in o$/.test(f) && /\bR\b/.test(c1) && / in o$/.test(tab),
        `focus at once: ${f}; after Enter: "${c1}"; after the menu again and Tab: ${tab}`);
      errors(check, `6 ${view}`, log);
    } finally {
      await context.close();
    }
  }

  // 2: two tabs; B chooses a station and 30 fps; A, unchanged, is hidden.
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
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
      });
      await sleep(200);
      const got = await a.evaluate(() => localStorage.sc64);
      check('2: a tab hidden without a change writes nothing over what another tab saved', got === saved && /^\d,\d,30,\d,1,/.test(saved), `stored "${got}" (the other tab saved "${saved}")`);
    } finally {
      await context.close();
    }
  }

  // G: every frame made 45 ms long while the city is not shown (title, then menu), for 14 s.
  {
    const BUSY = `(() => {
      const spin = () => {
        if (window.__busy && document.body && !document.body.classList.contains('R')) { const t = performance.now(); while (performance.now() - t < window.__busy); }
        requestAnimationFrame(spin);
      };
      requestAnimationFrame(spin);
    })();`;
    const { context, page, log } = await openWith(browser, DESKTOP, [BUSY]);
    try {
      await ready(page);
      const state = () => page.evaluate(() => [document.querySelector('canvas').width, String(localStorage.sc64).split(',')[9]]);
      const s0 = await state();
      await page.evaluate(() => (window.__busy = 45));
      await sleep(7000);
      // ENTER and back to the menu, so both the first title and a reopened menu are covered.
      await page.click('m>button');
      await sleep(800);
      await page.keyboard.press('Escape');
      await sleep(7000);
      const s1 = await state();
      await page.evaluate(() => (window.__busy = 0));
      await page.click('m>button');
      await sleep(2500);
      const s2 = await state();
      check('G: slow frames at the title and the menu move neither the scale nor the stored tier', s1[0] === s0[0] && s1[1] === s0[1] && s2[0] === s0[0],
        `canvas width and stored tier at the menu ${s0} -> after 14 s of 45 ms frames ${s1} -> 2.5 s after ENTER ${s2}`);
      errors(check, 'G', log);
    } finally {
      await context.close();
    }
  }

  if (isOff('FEAT_GAMEPAD')) {
    check('1, 7: FEAT_GAMEPAD is off: nothing to check', true);
    return;
  }

  // 1: served over HTTP on 127.0.0.1 with Permissions-Policy: gamepad=().
  {
    const html = readFileSync(PACKED);
    const server = createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'text/html', 'permissions-policy': 'gamepad=()' });
      res.end(html);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const { context, page } = await openWith(browser, DESKTOP, [], '', `http://127.0.0.1:${server.address().port}/`);
    try {
      const threw = await page.evaluate(() => { try { navigator.getGamepads(); return 'no'; } catch (e) { return e.name; } });
      await failed(page);
      const r = await page.evaluate(() => [document.body.className, document.querySelector('g')?.textContent ?? '']);
      check('1: with gamepads forbidden by permissions policy the menu still comes', /\bQ\b/.test(r[0]), `getGamepads throws: ${threw}; ${JSON.stringify(r).slice(0, 160)}`);
    } finally {
      await context.close();
      await new Promise((r) => server.close(r));
    }
  }

  // 7: one standard pad present from the start, then unplugged; getGamepads calls counted.
  {
    const PAD = `(() => {
      const b = { value: 0, pressed: false };
      let list = [{ axes: [0, 0, 0, 0], buttons: Array(17).fill(b) }, null, null, null];
      window.__gpCalls = 0;
      Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: function () { window.__gpCalls++; return list; } });
      window.__unplug = () => { list = [null, null, null, null]; dispatchEvent(new Event('gamepaddisconnected')); };
    })();`;
    const { context, page, log } = await openWith(browser, DESKTOP, [PAD]);
    try {
      await ready(page);
      await page.click('m>button');
      await sleep(800);
      const a = await page.evaluate(() => window.__gpCalls);
      await sleep(500);
      const b = await page.evaluate(() => window.__gpCalls);
      await page.evaluate(() => window.__unplug());
      await sleep(300);
      const c = await page.evaluate(() => window.__gpCalls);
      await sleep(1000);
      const d = await page.evaluate(() => window.__gpCalls);
      check('7: getGamepads is polled while a pad is there and not after the last one goes', b - a > 5 && d - c <= 1,
        `${b - a} calls in 0.5 s with the pad; ${d - c} in the 1 s after it went`);
      errors(check, '7', log);
    } finally {
      await context.close();
    }
  }
}
