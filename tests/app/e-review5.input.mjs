// npm run input (plans/T13-app-shell.md and plans/T14-performance.md, review round 5): the packed file,
// one check per finding a browser can show. Each was seen failing on the page before its fix (the
// plans' Progress).
//   4  a context lost during flight: the keys (R for the station, T for the mood, M for mute) change
//      and store nothing behind the notice, and the HUD (the touch buttons on a phone) is hidden
//   6  Low stored, opened with ?q=high: a governor step down to Medium leaves the stored tier at Low
//   8  in the frame of a governor tier step, the street's and the air's records are replaced before
//      any visible list of that frame is uploaded (no frame mixes two tiers)
//   5  a window dragged for 3 s, each resize followed by four 35 ms frames (the reallocation's cost,
//      simulated), on a fast desktop: neither the render scale nor the stored tier moves
import { fileUrl, watchConsole } from '../../scripts/lib/browser.mjs';
import { AUDIO_SPY, classes, DESKTOP, errors, PACKED, PHONE, ready, sleep } from './lib.mjs';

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

const lose = (page) => page.evaluate(() => document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
const stored = (page) => page.evaluate(() => String(localStorage.sc64));

/** Each frame made `window.__busy` ms long (a busy wait in a callback of its own) while the city is
 *  flown (class R). */
const BUSY = `(() => {
  const spin = () => {
    if (window.__busy && document.body && document.body.classList.contains('R')) { const t = performance.now(); while (performance.now() - t < window.__busy); }
    requestAnimationFrame(spin);
  };
  requestAnimationFrame(spin);
})();`;

/** Per animation-frame callback: whether a list upload (bufferSubData on ARRAY_BUFFER, the engine's
 *  commitList) came before a record upload (texImage2D of FLOAT data, the engine's setRecords) in
 *  the same callback, once the city is flown. window.__mixed collects one 0/1 per record upload. */
const ORDER = `(() => {
  window.__mixed = [];
  let sub = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((ts) => { sub = 0; cb(ts); });
  const P = WebGL2RenderingContext.prototype, bsd = P.bufferSubData, ti = P.texImage2D;
  P.bufferSubData = function (t, ...a) { if (t === 34962) sub = 1; return bsd.call(this, t, ...a); };
  P.texImage2D = function (...a) {
    if (a.length >= 9 && a[7] === 5126 && document.body && document.body.classList.contains('R')) window.__mixed.push(sub);
    return ti.apply(this, a);
  };
})();`;

/** Low stored as the user's tier (and as the tier of that moment), no mark; kept across reloads. */
const LOW = `if (!localStorage.sc64) localStorage.sc64 = '0,0,0,1,0,0,1984,0,0,0,-1';`;

/** High and the 60 cap stored (field 2 is the cap; a stored cap applies off touch). */
const CAP60 = `if (!localStorage.sc64) localStorage.sc64 = '0,2,60,1,0,0,1984,0,0,2,-1';`;

export async function run(t) {
  const { check } = t;
  const browser = t.page.context().browser();

  // 4: desktop: ENTER, the context lost, then R, T, M; phone: ENTER, lost, the HUD's visibility.
  for (const [view, options] of [['desktop', DESKTOP], ['phone', PHONE]]) {
    const { context, page, log } = await openWith(browser, options);
    try {
      await ready(page);
      await page.click('m>button');
      await sleep(1000);
      const before = await stored(page);
      await lose(page);
      await page.waitForFunction(() => document.body.classList.contains('L'), null, { timeout: 20000 }).catch(() => {});
      await sleep(800);
      for (const k of ['KeyR', 'KeyT', 'KeyM', 'KeyR']) {
        await page.keyboard.press(k);
        await sleep(100);
      }
      await sleep(300);
      const after = await stored(page);
      const c = await classes(page);
      const hud = await page.evaluate(() => getComputedStyle(document.querySelector('w')).visibility + '/' + (document.querySelector('n [value=m]') ? getComputedStyle(document.querySelector('n [value=m]')).visibility : '-'));
      check(`4 (${view}): after a context loss in flight the keys change and store nothing, and the HUD is hidden`,
        after === before && /\bL\b/.test(c) && !/\bR\b/.test(c) && /^hidden/.test(hud),
        `stored "${before}" -> "${after}"; classes "${c}"; HUD ${hud}`);
      for (const e of log.errors) if (!/context|CONTEXT/.test(e)) check(`4 ${view}: no console error`, false, e.slice(0, 300));
    } finally {
      await context.close();
    }
  }

  // 6 and 8: Low stored, ?q=high, flown with every frame made 45 ms long until the governor steps
  // the tier (the stored tier of the moment, field 1, goes from 2 to 1).
  {
    const { context, page, log } = await openWith(browser, DESKTOP, [LOW, BUSY, ORDER], '?q=high&autostart=1');
    try {
      await ready(page);
      await sleep(500);
      const s0 = await stored(page);
      await page.evaluate(() => (window.__busy = 45));
      await page.waitForFunction(() => String(localStorage.sc64).split(',')[1] !== '2', null, { timeout: 90000, polling: 200 }).catch(() => {});
      await page.evaluate(() => (window.__busy = 0));
      await sleep(300);
      const s1 = await stored(page);
      const mixed = await page.evaluate(() => window.__mixed);
      const f0 = s0.split(','), f1 = s1.split(',');
      check('6: Low stored, ?q=high, a governor step to Medium leaves the stored tier at Low', f0[1] === '2' && f0[9] === '0' && f1[1] === '1' && f1[9] === '0',
        `stored at ENTER "${s0}", after the step "${s1}" (field 1 the tier of the moment, field 9 the tier kept)`);
      check('8: in the frame of a governor tier step the records are replaced before any list of that frame is uploaded', mixed.length > 0 && mixed.every((x) => x === 0),
        `record uploads after ENTER: ${mixed.length}, of which after a list upload in the same frame: ${mixed.filter((x) => x).length}`);
      errors(check, '6 8', log);
    } finally {
      await context.close();
    }
  }

  // 5: a fast desktop at the 60 cap (stored; uncapped aims at 30 a second since review round 6, and
  // 35 ms would not be slow there); after the start's wait, the window is dragged for 3 s.
  {
    const SLOW_AFTER_RESIZE = `(() => {
      let w = -1, left = 0;
      const spin = () => {
        const c = document.querySelector('canvas');
        if (c && c.width !== w) { if (w > 0 && document.body.classList.contains('R')) left = 4; w = c.width; }
        else if (left > 0) { left--; const t = performance.now(); while (performance.now() - t < 35); }
        requestAnimationFrame(spin);
      };
      requestAnimationFrame(spin);
    })();`;
    const { context, page, log } = await openWith(browser, DESKTOP, [CAP60, SLOW_AFTER_RESIZE], '?autostart=1');
    try {
      await ready(page);
      await sleep(4000);
      const s0 = await page.evaluate(() => [document.querySelector('canvas').width, innerWidth, String(localStorage.sc64).split(',')[9]]);
      const t0 = Date.now();
      for (let i = 0; Date.now() - t0 < 3000; i++) {
        await page.setViewportSize({ width: 1280 - (i % 20) * 12, height: 720 - (i % 20) * 6 });
        await sleep(50);
      }
      await page.setViewportSize({ width: 1200, height: 680 });
      await sleep(2000);
      const s1 = await page.evaluate(() => [document.querySelector('canvas').width, innerWidth, String(localStorage.sc64).split(',')[9]]);
      check('5: a window dragged for 3 s (each resize followed by four 35 ms frames) moves neither the scale nor the stored tier', s0[0] === s0[1] && s1[0] === s1[1] && s1[2] === s0[2],
        `canvas width / window width / stored tier before ${s0}, 2 s after the drag ${s1}`);
      errors(check, '5', log);
    } finally {
      await context.close();
    }
  }
}
