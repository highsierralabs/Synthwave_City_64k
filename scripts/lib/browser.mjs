// Finds the browsers Playwright has already cached and launches them. Owner: T00.
//
// Chromium: the newest cached full build (1248, Chromium 156, is what Playwright 1.64.1 expects; 1234
// is older and is skipped because the newest wins). Firefox 1555 and WebKit 2370 are found by
// Playwright itself. Nothing is ever installed into the cache: never run `npx playwright install`.
import { existsSync, mkdirSync, readdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';

export const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');

const RELATIVE = [
  'chrome-win64/chrome.exe',
  'chrome-win/chrome.exe',
  'chrome-linux64/chrome',
  'chrome-linux/chrome',
  'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
];

function cacheRoots() {
  return [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ms-playwright'),
    join(homedir(), '.cache', 'ms-playwright'),
    join(homedir(), 'Library', 'Caches', 'ms-playwright'),
  ].filter((r) => r && existsSync(r));
}

/** Path of the newest cached full Chromium, or SC_CHROMIUM when set. */
export function findChromium() {
  const override = process.env.SC_CHROMIUM;
  if (override) {
    if (!existsSync(override)) throw new Error(`SC_CHROMIUM does not exist: ${override}`);
    return override;
  }
  let best;
  for (const root of cacheRoots()) {
    for (const name of readdirSync(root)) {
      if (!name.startsWith('chromium-')) continue;
      const revision = Number(name.slice('chromium-'.length));
      if (!Number.isInteger(revision) || (best && revision <= best.revision)) continue;
      for (const rel of RELATIVE) {
        const path = join(root, name, rel);
        if (existsSync(path)) { best = { revision, path }; break; }
      }
    }
  }
  return best?.path;
}

/** True when Playwright's own copy of an engine is in the cache (firefox-NNNN, webkit-NNNN). */
export function engineCached(engine) {
  return cacheRoots().some((root) => readdirSync(root).some((n) => n.startsWith(engine + '-')));
}

export const CHROMIUM_ARGS = {
  gpu: ['--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
  software: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  nowebgl: ['--disable-3d-apis'],
};

/**
 * Launches Chromium. mode: 'gpu' (default), 'software' (SwiftShader) or 'nowebgl'.
 * extraArgs are added to the command line (for example '--disable-gpu-vsync').
 */
export async function launch(mode = 'gpu', extraArgs = []) {
  const executablePath = findChromium();
  if (!executablePath) throw new Error('No cached Chromium found. Set SC_CHROMIUM to a Chrome executable.');
  const args = CHROMIUM_ARGS[mode];
  if (!args) throw new Error(`unknown browser mode: ${mode}`);
  localTemp();
  return chromium.launch({ executablePath, headless: true, args: [...args, ...extraArgs] });
}

/**
 * Playwright makes each browser's throwaway profile in os.tmpdir(). AGENTS.md wants it inside this
 * folder, so before a launch the process's temp folder is pointed at .tmp/profiles/ (git-ignored).
 * Playwright deletes the profile when the browser closes.
 */
function localTemp() {
  const dir = join(ROOT, '.tmp', 'profiles');
  mkdirSync(dir, { recursive: true });
  process.env.TEMP = dir;
  process.env.TMP = dir;
  process.env.TMPDIR = dir;
}

/** Launches 'chromium' (mode gpu|software|nowebgl), 'firefox' or 'webkit' headless. */
export async function launchEngine(engine, mode = 'gpu', extraArgs = []) {
  localTemp();
  if (engine === 'chromium') return launch(mode, extraArgs);
  if (engine === 'firefox') return firefox.launch({ headless: true });
  if (engine === 'webkit') return webkit.launch({ headless: true });
  throw new Error(`unknown engine: ${engine}`);
}

/** Parses `--name value` pairs and bare `--flag`s (value true). Repeated names collect into arrays. */
export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { (out._ ??= []).push(a); continue; }
    const key = a.slice(2);
    const next = argv[i + 1];
    let value = true;
    if (next !== undefined && !next.startsWith('--')) { value = next; i++; }
    if (key === 'off' || key === 'param') (out[key] ??= []).push(value);
    else out[key] = value;
  }
  return out;
}

/** file:// URL of a local path, with an optional #hash or ?query. */
export function fileUrl(path, suffix = '') {
  return pathToFileURL(path).href + suffix;
}

/** True when a renderer string names a hardware GPU rather than SwiftShader. */
export function isHardware(renderer) {
  return /NVIDIA|AMD|Radeon|Intel|Apple|Adreno|Mali/i.test(String(renderer)) && !/SwiftShader/i.test(String(renderer));
}

/** Collects console errors, warnings and page errors of a page into arrays. */
export function watchConsole(page) {
  const log = { errors: [], warnings: [], logs: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') log.errors.push(msg.text());
    else if (msg.type() === 'warning') log.warnings.push(msg.text());
    else log.logs.push(msg.text());
  });
  page.on('pageerror', (err) => log.errors.push('pageerror: ' + err.message));
  return log;
}

/** Slows the CPU of a Chromium page by `rate` (CDP). No-op for other engines. */
export async function throttleCpu(page, rate) {
  if (!rate || rate === 1) return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
}

/** True when the module at url (pass import.meta.url) is the script node was started with. */
export function isMain(url) {
  if (!process.argv[1]) return false;
  const real = (p) => { try { return realpathSync(p).toLowerCase(); } catch { return resolve(p).toLowerCase(); } };
  return real(process.argv[1]) === real(fileURLToPath(url));
}
