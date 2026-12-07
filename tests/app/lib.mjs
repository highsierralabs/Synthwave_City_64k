// Helpers for the app's input scenarios (tests/app/*.input.mjs; plans/T13-app-shell.md section 6).
// The scenarios drive the PACKED file, dist/synthwave-city-64k.html, as built last (build the
// candidate first: `npm run build -- --off ...`), because some faults show only there (a `true` in an
// options bag ships as 1). The dev page that scripts/input.mjs opens is used only where a check
// needs S (window.__A, DEV only).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileUrl, ROOT, watchConsole } from '../../scripts/lib/browser.mjs';
import { readFeatures } from '../../scripts/lib/features.mjs';

/** The packed file under test: SC_PACKED if set (a candidate kept out of the shared dist/, with its
 *  switch list in <file>.json as { off: [...] }), else dist/synthwave-city-64k.html. */
export const PACKED = process.env.SC_PACKED || join(ROOT, 'dist', 'synthwave-city-64k.html');
const OFF_FILE = process.env.SC_PACKED ? process.env.SC_PACKED + '.json' : join(ROOT, 'dist', 'size.json');

/** What the packed file is: its size and the switches it was built with (dist/size.json). */
export function packedInfo() {
  if (!existsSync(PACKED)) throw new Error('no packed file: run npm run build first');
  const size = existsSync(OFF_FILE) ? JSON.parse(readFileSync(OFF_FILE, 'utf8')) : {};
  return `${PACKED}: ${readFileSync(PACKED).length} bytes, off: ${(size.off ?? []).join(' ') || 'none'}`;
}

/** True when the packed file was built with switch `name` off: named on the build's command line
 *  (dist/size.json, or the candidate's own list), or off in src/features.ts as it stands (the
 *  release's defaults; a candidate named by SC_PACKED carries its whole list itself). */
export function isOff(name) {
  if (existsSync(OFF_FILE) && (JSON.parse(readFileSync(OFF_FILE, 'utf8')).off ?? []).includes(name)) return true;
  return !process.env.SC_PACKED && readFeatures(ROOT)[name] === false;
}

/** Before any page script: records every AudioContext made, with the page's audio-session type at
 *  that moment (Chromium has no navigator.audioSession, so a stand-in is put there first: the
 *  product must set it to 'playback' before it makes the context, design R9). */
export const AUDIO_SPY = `(() => {
  window.__ac = [];
  if (!navigator.audioSession) Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } });
  const AC = window.AudioContext;
  if (AC) window.AudioContext = class extends AC { constructor(...a) { window.__acSession = navigator.audioSession.type; super(...a); window.__ac.push(this); } };
})();`;

export const PHONE = { viewport: { width: 448, height: 998 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
export const DESKTOP = { viewport: { width: 1280, height: 720 } };

/** A fresh context on the packed file, waiting for the menu. Returns { context, page, log }. */
export async function openPacked(browser, options, query = '') {
  const context = await browser.newContext(options);
  await context.addInitScript(AUDIO_SPY);
  const page = await context.newPage();
  const log = watchConsole(page);
  await page.goto(fileUrl(PACKED, query));
  await ready(page);
  return { context, page, log };
}

export const ready = (page) => page.waitForFunction(() => document.body && document.body.classList.contains('Q'), null, { timeout: 90000 });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const classes = (page) => page.evaluate(() => document.body.className);
export const text = (page, sel) => page.evaluate((s) => (document.querySelector(s) || {}).textContent, sel);
/** The pressed choice of each menu row, as "row:choice" for every button with aria-pressed=true. */
export const pressed = (page) => page.evaluate(() => [...document.querySelectorAll('[aria-pressed=true]')].map((b) => b.value).join(' '));
export const audio = (page) => page.evaluate(() => [window.__ac.length, window.__ac.map((c) => c.state).join(), window.__acSession]);

/** Reports console errors of a page as failed checks (warnings other than quirks mode are printed). */
export function errors(check, name, log) {
  for (const e of log.errors) check(`${name}: no console error`, false, e.slice(0, 300));
  for (const w of log.warnings) if (!/Quirks Mode/.test(w)) console.log(`  warning (${name}): ${w.slice(0, 200)}`);
}
