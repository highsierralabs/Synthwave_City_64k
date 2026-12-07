// The lab page's review round 5 checks (plans/T14-performance.md, Progress). Not part of a gate: run
// by hand after `npm run lab`, on Chromium (GPU) in phone emulation, opened from file://.
//
//   node tests/gov/lab-review5.mjs [--dist <folder with lab.html and lab-release.html>]
//
//   15  a bench during which the page was hidden for 5 s: the summary says INTERRUPTED with the
//       hidden time, and the frame rate counts only the time the page was shown
//   14  at Low the lab does not claim a mirror
//   13  "bloom off" is labelled for what it is (the first bloom pass still runs)
//   (11 and 14's probe half went with the governor's probe, retired in M5: the lab has no probe
//   row any more, which is checked instead: no "probe" in the readout.)
// Exits 1 on any failure.
import { join } from 'node:path';
import { fileUrl, launch, parseArgs, ROOT, watchConsole } from '../../scripts/lib/browser.mjs';

const args = parseArgs(process.argv.slice(2));
const DIST = args.dist ? join(process.cwd(), String(args.dist)) : join(ROOT, 'dist');
const PHONE = { viewport: { width: 448, height: 998 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = true;
const check = (name, pass, detail = '') => {
  ok &&= !!pass;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);
};

/** A page hidden as a browser hides it: document.hidden true, visibilitychange fired, and no
 *  animation frame until it is shown again. */
const HIDE = `(() => {
  const raf = window.requestAnimationFrame.bind(window);
  const held = [];
  window.__hide = (on) => {
    Object.defineProperty(document, 'hidden', { value: on, configurable: true });
    Object.defineProperty(document, 'visibilityState', { value: on ? 'hidden' : 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    if (!on) for (const cb of held.splice(0)) raf(cb);
  };
  window.requestAnimationFrame = (cb) => (document.hidden ? (held.push(cb), 0) : raf(cb));
})();`;

async function open(browser, file, query = '', scripts = []) {
  const context = await browser.newContext(PHONE);
  for (const s of scripts) await context.addInitScript(s);
  const page = await context.newPage();
  const log = watchConsole(page);
  await page.goto(fileUrl(join(DIST, file), query));
  await page.waitForFunction(() => !!window.__LAB && document.body.classList.contains('Q'), null, { timeout: 90000 });
  return { context, page, log };
}

const browser = await launch('gpu');
try {
  // 15
  {
    const { context, page } = await open(browser, 'lab.html', '', [HIDE]);
    try {
      await sleep(1000);
      await page.evaluate(() => window.__LAB.bench(6));
      await sleep(1000);
      await page.evaluate(() => window.__hide(true));
      await sleep(5000);
      await page.evaluate(() => window.__hide(false));
      await page.waitForFunction(() => window.__LAB.summary() !== '', null, { timeout: 30000, polling: 200 }).catch(() => {});
      const s = await page.evaluate(() => window.__LAB.summary());
      const rate = Number((/frames = ([\d.]+)\/s/.exec(s) ?? [])[1]);
      check('15: a bench with the page hidden for 5 s says INTERRUPTED and counts only the time shown', /INTERRUPTED: page was hidden for [45]\.\d s/.test(s) && rate > 50,
        `${rate} frames/s; ${s.split('\n').slice(0, 3).join(' | ')}`);
    } finally {
      await context.close();
    }
  }

  // 14: Low in lab.html (the menu's Detail row, Low); lab-release.html with the probe switch on.
  {
    const { context, page } = await open(browser, 'lab.html');
    try {
      await page.click('[value="10"]');
      await sleep(500);
      const r = await page.evaluate(() => window.__LAB.read());
      const line = r.split('\n').find((l) => l.startsWith('tier ')) ?? '';
      check('14: at Low the lab does not say the mirror is on', /^tier L/.test(line) && !/mirror on/.test(line), line);
    } finally {
      await context.close();
    }
  }
  for (const file of ['lab.html', 'lab-release.html']) {
    const { context, page } = await open(browser, file, '?p=1');
    try {
      const r = await page.evaluate(() => window.__LAB.read());
      check(`M5: ${file} has no governor probe row any more (the probe is retired)`, !/probe/.test(r),
        r.split('\n').filter((l) => /probe/.test(l)).join(' | ') || 'no line mentions a probe');
    } finally {
      await context.close();
    }
  }

  // 13
  {
    const { context, page } = await open(browser, 'lab.html', '?bloom=0&levels=1');
    try {
      const r = await page.evaluate(() => window.__LAB.read());
      const line = r.split('\n').find((l) => l.startsWith('tier ')) ?? '';
      check('13: bloom=0 is labelled as what runs (the first bloom pass still runs)', !/bloom off/.test(line) && /first bloom pass still runs/.test(line), line);
    } finally {
      await context.close();
    }
  }

} finally {
  await browser.close();
}
console.log(ok ? 'LAB OK' : 'LAB FAILED');
process.exit(ok ? 0 : 1);
