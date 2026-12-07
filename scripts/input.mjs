// npm run input: real mouse, keyboard and touch events in Chromium drive the camera and the app
// (R9). Owner: T00 (the skeleton); T12 and T13 add scenario files, not code here.
//
// Scenario files: tests/camera/*.input.mjs and tests/app/*.input.mjs, each exporting
//   export const target = 'harness' | 'app';   harness: dev harness with src/camera mounted
//                                              (tour=1) and the layers in `layers`; app: src/main.ts
//   export const layers = 'probe';              (harness only; default none)
//   export async function run(t) { ... }        t: { page, cdp, touch(type, points), pose(),
//                                              frame(seconds), check(name, pass, detail) }
// touch(type, [[id, x, y], ...]) sends Input.dispatchTouchEvent through CDP (type touchStart,
// touchMove, touchEnd), so several fingers can be down at once. pose() is the harness's
// [x, y, z, yaw, pitch, roll, fov]. frame(s) draws one frame at time s (harness).
//
// Before the scenarios a built-in one checks the instrument itself: two fingers sent through CDP
// arrive as two pointer streams. Exits 1 on any failure.
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bundle, pageFor, parseLayers, ROOT, scratchDir, writeEntry } from './lib/bundle.mjs';
import { fileUrl, launch, watchConsole } from './lib/browser.mjs';

let ok = true;
const check = (name, pass, detail = '') => {
  ok &&= !!pass;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);
};

const scenarios = [];
for (const folder of ['tests/camera', 'tests/app']) {
  const dir = join(ROOT, folder);
  if (!existsSync(dir)) continue;
  for (const name of readdirSync(dir).sort()) if (name.endsWith('.input.mjs')) scenarios.push(join(dir, name));
}

const dir = scratchDir('input');
const browser = await launch('gpu');
try {
  const open = async (url) => {
    const context = await browser.newContext({ viewport: { width: 800, height: 600 }, hasTouch: true });
    const page = await context.newPage();
    const log = watchConsole(page);
    await page.goto(url);
    const cdp = await context.newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    return { context, page, cdp, touch, log };
  };

  // The instrument: two fingers through CDP reach the page as two pointer ids.
  writeFileSync(join(dir, 'self.html'), '<!doctype html><body style="margin:0"><div id=d style="position:fixed;inset:0;touch-action:none"></div><script>window.P=new Set();d.addEventListener("pointerdown",e=>P.add(e.pointerId));</script>');
  {
    const s = await open(fileUrl(join(dir, 'self.html')));
    await s.touch('touchStart', [[1, 100, 100]]);
    await s.touch('touchStart', [[1, 100, 100], [2, 300, 300]]);
    await s.touch('touchEnd', []);
    const n = await s.page.evaluate(() => window.P.size);
    check('instrument: two CDP fingers arrive as two pointers', n === 2, `${n} pointer ids`);
    await s.context.close();
  }

  for (const file of scenarios) {
    const mod = await import(pathToFileURL(file).href);
    const name = file.slice(ROOT.length + 1).replaceAll('\\', '/');
    console.log(`-- ${name}`);
    let url;
    if (mod.target === 'app') {
      writeFileSync(join(dir, 'app.js'), await bundle({ entry: join(ROOT, 'src', 'main.ts'), dev: true }));
      writeFileSync(join(dir, 'app.html'), pageFor('app.js'));
      url = fileUrl(join(dir, 'app.html'));
    } else {
      writeFileSync(join(dir, 'h.js'), await bundle({ entry: writeEntry(dir, parseLayers(mod.layers ?? ''), { tour: true }), dev: true }));
      writeFileSync(join(dir, 'h.html'), pageFor('h.js'));
      url = fileUrl(join(dir, 'h.html'), '?tour=1&t=0');
    }
    const s = await open(url);
    if (mod.target !== 'app') await s.page.waitForFunction(() => !!window.__READY);
    await mod.run({
      page: s.page, cdp: s.cdp, touch: s.touch, check,
      pose: () => s.page.evaluate(() => window.__H.info().pose),
      frame: (t) => s.page.evaluate((t) => window.__H.go(`tour=1&t=${t}`), t),
    });
    for (const e of s.log.errors) check(`${name}: no console error`, false, e.slice(0, 300));
    await s.context.close();
  }
  if (!scenarios.length) console.log('no scenario files yet (tests/camera/*.input.mjs, tests/app/*.input.mjs)');
} finally {
  await browser.close();
}
console.log(ok ? 'INPUT OK' : 'INPUT FAILED');
process.exit(ok ? 0 : 1);
