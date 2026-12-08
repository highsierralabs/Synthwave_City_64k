// npm run input (plans/T13-app-shell.md, the fix after the release): New where the page's address
// cannot be loaded again. A copy downloaded on Android opens from content://, and Chrome there gives
// ERR_FILE_NOT_FOUND for that address with ?seed= added and for location.reload() alike (the
// operator's phone, 2026-12-07). No desktop browser opens content://, so the stand-in is a top-level
// blob: address, which like content: sorts before 'f' and takes no query: there New must build the
// next page from the file's own script, never load the address again.
//   1  storage works: New three times, each showing the menu with another city number; then ENTER
//   2  storage refused (as an opaque origin refuses it): the same, the number carried by the tab's name
// Seen failing on the released file (v1.0.0: New throws and the city number stays) before the fix.
import { readFileSync } from 'node:fs';
import { watchConsole } from '../../scripts/lib/browser.mjs';
import { DESKTOP, errors, PACKED, ready, sleep } from './lib.mjs';

export const target = 'app';

/** A page that exists only in this test: a route answers it, nothing is asked of the network. */
const HOST = 'http://sc64.test/host';
const REFUSE = `Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } });`;

const state = (page) => page.evaluate(() => {
  const n = document.querySelector('[value=n]');
  return [n ? n.parentElement.querySelector('b,input')[n.parentElement.querySelector('input') ? 'value' : 'textContent'] : 'no menu', location.protocol, window.name];
}).catch((e) => ['unreadable: ' + String(e).slice(0, 80), '', '']);

export async function run(t) {
  const { check } = t;
  const browser = t.page.context().browser();
  const data = readFileSync(PACKED).toString('base64');

  for (const [id, refuse] of [['1', false], ['2', true]]) {
    const context = await browser.newContext(DESKTOP);
    if (refuse) await context.addInitScript(REFUSE);
    await context.route(HOST, (route) => route.fulfill({ contentType: 'text/html', body: '<title>host</title>' }));
    const page = await context.newPage();
    const log = watchConsole(page);
    const name = `${id}: New at a blob: address, storage ${refuse ? 'refused' : 'working'}`;
    try {
      await page.goto(HOST);
      await page.evaluate((b64) => {
        const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        location.href = URL.createObjectURL(new Blob([raw], { type: 'text/html' }));
      }, data).catch(() => {});
      await page.waitForURL(/^blob:/);
      await ready(page);
      const seen = [(await state(page))[0]];
      let ok = true;
      const trail = [];
      for (let i = 0; i < 3; i++) {
        await page.click('[value=n]', { noWaitAfter: true });
        await sleep(2000);
        await ready(page).catch(() => {});
        const s = await state(page);
        trail.push(s.join(' '));
        ok = ok && /^\d+$/.test(s[0]) && s[0] !== seen[i] && s[1] === 'blob:';
        seen.push(s[0]);
      }
      check(`${name}: three times, each shows the menu with another city`, ok, `${seen.join(' -> ')} (${trail.join(' | ')})`);
      await page.keyboard.press('Enter');
      await sleep(1500);
      check(`${name}: ENTER then starts the city`, await page.evaluate(() => document.body.classList.contains('R')).catch(() => false));
      errors(check, id, log);
    } finally {
      await context.close();
    }
  }
}
