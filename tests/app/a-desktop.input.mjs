// npm run input (plans/T13-app-shell.md section 6): the packed file on a desktop, mouse and keys.
// ENTER starts the sound (and declares it playback first); a station chosen before ENTER starts
// nothing; Esc opens the menu and the music keeps playing; Resume; the keys' toasts; every row
// changes the page and survives a reload; Detail changes without a navigation; the City row;
// Full screen. The dev page opened by the runner checks S directly.
import { audio, classes, DESKTOP, errors, isOff, openPacked, packedInfo, pressed, ready, sleep, text } from './lib.mjs';

export const target = 'app';

export async function run(t) {
  const { check } = t;
  console.log(`  packed file: ${packedInfo()}`);
  const browser = t.page.context().browser();
  const { context, page, log } = await openPacked(browser, DESKTOP);
  try {
    const t0 = await page.evaluate(() => [document.activeElement.value, document.body.className, document.title]);
    check('title: the menu shows with ENTER focused, desktop (no T), the page title set',
      t0[0] === 'e' && !/\bT\b/.test(t0[1]) && t0[2] === 'Synthwave City', JSON.stringify(t0));

    // A station chosen before ENTER is remembered and starts nothing.
    await page.click('[value="41"]');
    await sleep(300);
    const a0 = await audio(page);
    const cap0 = await text(page, 'r z');
    check('a station chosen before ENTER starts no AudioContext; the caption follows',
      a0[0] === 0 && cap0 === 'OBSIDIAN 93.3 · DARKSYNTH' && (await pressed(page)).includes('41'), `contexts ${a0[0]}, caption "${cap0}"`);

    // ENTER: the first gesture makes the one context, after declaring the session as playback.
    await page.click('m>button');
    await sleep(800);
    const a1 = await audio(page);
    const c1 = await classes(page);
    check('ENTER starts the AudioContext (running), audio session set to playback before it, running state',
      a1[0] === 1 && a1[1] === 'running' && a1[2] === 'playback' && /\bR\b/.test(c1), `contexts ${a1[0]} ${a1[1]}, session at creation ${a1[2]}, classes "${c1}"`);
    const focus = await page.evaluate(() => document.activeElement === document.body);
    check('after ENTER no button keeps the focus (keys reach the camera)', focus);

    // Keys and their toasts.
    const key = async (k) => { await page.keyboard.press(k); await sleep(250); return text(page, 't'); };
    const tm = await key('m');
    const tt = await key('t');
    const tr = await key('r');
    check('M, T and R show their toasts (sound off, midnight, 97.1 VELVET)', tm === 'sound off' && tt === 'midnight' && tr === '97.1 VELVET', `"${tm}", "${tt}", "${tr}"`);
    const hasStats = !isOff('FEAT_STATS');
    await page.keyboard.press('h');
    await sleep(500);
    const st = await page.evaluate(() => { const p = document.querySelector('pre'); return p ? [getComputedStyle(p).display, p.textContent] : null; });
    check('H toggles the stats overlay (none with FEAT_STATS off)', hasStats ? !!st && st[0] === 'block' && /fps/.test(st[1]) : st === null, JSON.stringify(st));
    await page.keyboard.press('h');
    const hasPhoto = !isOff('FEAT_PHOTO');
const keysTable = await page.evaluate(() => !!document.querySelector('x'));
check('the keys table is there unless FEAT_KEYS is off', keysTable === !isOff('FEAT_KEYS'));
    await page.keyboard.press('p');
    await sleep(200);
    const ph = await classes(page);
    check('P toggles photo mode (HUD hidden) when FEAT_PHOTO is on', hasPhoto ? /\bP\b/.test(ph) : !/\bP\b/.test(ph), `classes "${ph}", FEAT_PHOTO ${hasPhoto ? 'on' : 'off'}`);

    // Esc: the menu; the music keeps playing; Resume.
    await page.keyboard.press('Escape');
    await sleep(600);
    const a2 = await audio(page);
    const c2 = await classes(page);
    const label = await text(page, 'm>button');
    check('Esc opens the menu (photo mode off), the music keeps running, ENTER reads Resume',
      !/\bR\b/.test(c2) && !/\bP\b/.test(c2) && a2[1] === 'running' && label === 'resume', `classes "${c2}", audio ${a2[1]}, "${label}"`);
    await page.keyboard.press('Escape');
    await sleep(500);
    check('Esc in the menu after a first entry resumes', /\bR\b/.test(await classes(page)));
    await page.keyboard.press('Escape');
    await sleep(500);

    // Every row: choose, and the page shows it.
    await page.evaluate(() => (window.__marker = 1));
    for (const v of ['02', '11', '20', '31', '30', '40', '51', '00']) {
      const b = await page.$(`[value="${v}"]`);
      if (b) await b.click();
      await sleep(150);
    }
    const p1 = await pressed(page);
    const kept = await page.evaluate(() => window.__marker === 1);
    const size = await page.evaluate(() => [document.querySelector('canvas').width, innerWidth]);
    check('rows: Mood Sunset, Detail Medium, 30 fps, Sound on, Radio 88.8, CRT (unless FEAT_CRT is off); Detail without a navigation',
      kept && ['00', '11', '20', '30', '40', ...(isOff('FEAT_CRT') ? [] : ['51'])].every((v) => p1.includes(v)), `pressed ${p1}; same page ${kept}; canvas ${size[0]} for ${size[1]} CSS px`);
    const a3 = await audio(page);
    check('choosing Sound on and a station in the menu keeps the context running', a3[1] === 'running', a3[1]);

    // Reload: everything comes back.
    const stored = await page.evaluate(() => localStorage.sc64);
    await page.reload();
    await ready(page);
    const p2 = await pressed(page);
    check('every row survives a reload', p1.split(' ').sort().join() === p2.split(' ').sort().join(), `before ${p1}; after ${p2}; stored "${stored}"`);

    // City: an invalid number marks the field and stays; a valid new one loads ?seed=.
    if (await page.$('input')) {
      await page.fill('input', '12x');
      await page.click('[value=g]');
      await sleep(300);
      const bad = await page.evaluate(() => [document.body.classList.contains('B'), document.activeElement.tagName, location.search, getComputedStyle(document.querySelector('form+z')).display]);
      check('City Go with an invalid number marks the field, shows the note, focuses it, no reload',
        bad[0] && bad[1] === 'INPUT' && bad[2] === '' && bad[3] === 'block', JSON.stringify(bad));
      await page.type('input', '3');
      check('typing clears the mark', !(await page.evaluate(() => document.body.classList.contains('B'))));
      await page.fill('input', '4294967295');
      await Promise.all([page.waitForURL(/seed=4294967295/).catch(() => {}), page.keyboard.press('Enter')]);
      await ready(page);
      const v = await page.evaluate(() => [location.search, document.querySelector('input').value]);
      check('City Go (the Enter key) with 4294967295 loads ?seed=4294967295 and shows it', v[0] === '?seed=4294967295' && v[1] === '4294967295', JSON.stringify(v));
    } else check('City row without the typed field (FEAT_SEED off)', !!(await page.$('[value=n]')));
    const before = await page.evaluate(() => location.search);
    await Promise.all([page.waitForURL((u) => /seed=\d+/.test(String(u)) && !String(u).endsWith(before)).catch(() => {}), page.click('[value=n]')]);
    await ready(page);
    const after = await page.evaluate(() => location.search);
    check('New loads another city', /^\?seed=\d+$/.test(after) && after !== before, `${before} -> ${after}`);

    // Full screen from the menu row.
    if (await page.$('[value="61"]')) {
      await page.click('[value="61"]');
      await sleep(800);
      const on = await page.evaluate(() => [!!document.fullscreenElement, document.body.classList.contains('O'), document.querySelector('[value="61"]').ariaPressed]);
      await page.click('[value="60"]');
      await sleep(800);
      const off = await page.evaluate(() => [!!document.fullscreenElement, document.querySelector('[value="60"]').ariaPressed]);
      check('Full screen On and Off toggle document.fullscreenElement and the row', on[0] && on[1] && on[2] === 'true' && !off[0] && off[1] === 'true', `${on} / ${off}`);
    } else check('Full screen row: this browser offers no API', true);

    errors(check, 'packed desktop', log);
  } finally {
    await context.close();
  }

  // The dev page: S itself (window.__A).
  const s = await t.page.waitForFunction(() => window.__A && document.body.classList.contains('Q'), null, { timeout: 90000 }).then(() => t.page.evaluate(() => [...window.__A.S]));
  check('dev page: S has the defaults after boot (seed 1984, sound on)', s[6] === 1984 && s[3] === 1, s.join());
}
