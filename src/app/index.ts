// The page (plans/T13-app-shell.md; behaviour.md APP-01 to APP-18): the title and menu overlay, the
// HUD, the stored settings, the messages. Owner: T13. src/main.ts runs the boot order and calls the
// exports in turn: appPage, appStatus, appBoot, appReady (appFail on a stop), and appAction from the
// camera.
//
// Written for the packer (AGENTS.md): one markup string and one style string, module-scope state,
// unknown one-letter tags as style hooks, and page state as one-letter classes on <body>:
//   Q ready (menu shown, loading gone)   R running (overlay gone, HUD shown)   P photo mode
//   F free flight   S stats   L context lost   O full screen on   B the typed city number is bad
//   T touch-first device
// Tags: o overlay, e and f the lines round the title, g loading (status k; or a message),
// m menu, r row, j row label, d row buttons, z row caption, x keys table, y touch help, w HUD,
// c mode chip, t toast, l hint, n touch buttons, h context-lost notice.
// Every button carries its action in `value`: two digits "row, choice" for a menu choice, or a letter
// (e enter, g go, n new city, m menu, f full screen, b back to tour).
// Visible text is written in lower case where CSS shows it in capitals, so the same word is the same
// bytes everywhere (the menu, the toasts, ?mood= and ?q=).
import {
  ACT_FREE, ACT_MENU, ACT_MOOD, ACT_MUTE, ACT_PHOTO, ACT_STATION, ACT_STATS, ACT_VIEW, MODE_TOUR, P, P_Y, S,
  S_CAP, S_CRT, S_MOOD, S_MOTION, S_SEED, S_SOUND, S_STATION, S_TIER, STATION_TABLE,
} from '../contracts';
import { cpuMs, frameMs, frames, onLost, onTier, scale, setMood, setTier, tier } from '../engine';
import { FEAT_CRT, FEAT_KEYS, FEAT_LOGO, FEAT_PHOTO, FEAT_SEED, FEAT_STATS, FEAT_VIEWS } from '../features';
import { audioHidden, audioMute, audioStart, audioStation } from '../audio/index';
import { cameraInput, cameraMode, cameraSpeed } from '../camera/index';
import { govWait } from '../gov/rule';
import { K_MARK, K_TIER, ON_AIR, parse, parseSeed, record, stepDown } from './settings';

declare global {
  interface Window {
    /** DEV: the settings and the remembered tier and mark, for tests/app scenarios. */
    __A?: { S: Float64Array; keep: () => number; mark: () => number };
  }
}

/** Stations: [frequency, NAME, GENRE] in dial order. */
const STATION = STATION_TABLE.split('|').map((s) => s.split(','));
/** Menu rows: label, then the choices. Row numbers are fixed (a button's value is row, choice). */
const ROWS = (
  'mood,sunset,midnight,miami|detail,low,medium,high|frame rate,30,60,display|sound,on,off|radio,' +
  STATION.slice(0, ON_AIR).map((s) => s[0]).join() +
  (FEAT_CRT ? '|screen,clean,crt' : '|') + '|full screen,off,on'
).split('|').map((r) => r.split(','));
/** The frame-rate row's values, by choice. */
const CAPS = [30, 60, 0];
const MODES = ['tour', 'free flight'];
/** Desktop tour, desktop free flight, touch tour, touch free flight. */
const HINTS = (
  'drag to look · wheel to zoom · double-click or w a s d to fly · esc for the menu|' +
  'w a s d to fly · shift to boost · space returns to the tour|' +
  'drag to look · pinch to zoom · double tap to fly · ≡ for the menu|' +
  'hold to fly · back to tour to ride along'
).split('|');
const STATUS = 'booting the grid|surveying the city|raising the towers'.split('|');
const VIEWS = 'sunset avenue|downtown canyon|rooftop|panorama|megatower|plaza'.split('|');
const KEY = 'sc64';

let params: URLSearchParams;
/** The text of the file's one script (the packed program and its unpacker), kept before the page is
 *  written over it: New builds the next page from it where the address cannot be loaded again. */
let source: string;
let stored: Float64Array;
/** The tier to remember (the user's or the governor's; not a ?q= of this load) and the step-down mark. */
let keep = NaN;
let mark = -1;
let touchFirst = 0;
/** 1 in free flight (the F class), for the hint. */
let free = 0;
let running = 0;
let entered = 0;
/** True once the start-up cannot reach the menu: the context was lost, or appFail ran. */
let stopped = false;
let body: HTMLElement;
let canvas: HTMLCanvasElement;
let buttons: NodeListOf<HTMLButtonElement>;
let enterButton: HTMLElement;
let seedField: HTMLInputElement;

const el = (tag: string): HTMLElement => document.querySelector<HTMLElement>(tag)!;
const flag = (c: string, on?: boolean): boolean => body.classList.toggle(c, on);

function save(): void {
  try {
    localStorage[KEY] = record(S, keep, mark);
  } catch {}
}

/** Gives up the focus (the body's blur when nothing has it does nothing). */
function unfocus(): void {
  (document.activeElement as HTMLElement).blur();
}

/** Shows a HUD line for `ms`: the opacity runs from k down to 0, so it holds (clamped at 1) for all
 *  but the last 1/k of the time and then fades. */
function show(tag: string, text: string, k: number, ms: number): void {
  const e = el(tag);
  e.textContent = text;
  e.animate({ opacity: [k, 0] }, ms);
}

/** The toast (1.8 s). */
function toast(text: string): void {
  show('t', text, 5, 1800);
}

/** The hint for the device and mode (7 s, then a 1 s fade). */
function hint(): void {
  show('l', HINTS[2 * touchFirst + free]!, 8, 8000);
}

/** The pressed state of every choice and the radio caption, from S. */
function sync(): void {
  const now = [S[S_MOOD], S[S_TIER], CAPS.indexOf(S[S_CAP]!), 1 - S[S_SOUND]!, S[S_STATION], S[S_CRT] ? 1 : 0, document.fullscreenElement ? 1 : 0];
  for (const b of buttons) {
    const v = +b.value;
    if (v >= 0) b.ariaPressed = String(now[v / 10 | 0] == v % 10);
  }
  const s = STATION[S[S_STATION]!]!;
  el('r z').textContent = s[1] + ' ' + s[0] + ' · ' + s[2];
}

function fullScreen(): void {
  (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(String);
}

/** A menu choice (or the key that stands for one): applied, shown, stored. */
function choose(row: number, c: number): void {
  if (row == 0) setMood(c);
  // A Detail press is remembered; setTier (which rebuilds every target) only for a new tier (review
  // round 2, finding 15).
  if (row == 1 && (keep = c) != S[S_TIER]) setTier(c);
  if (row == 2) S[S_CAP] = CAPS[c]!;
  if (row == 3) audioMute(!(S[S_SOUND] = 1 - c));
  // A station chosen before ENTER is only remembered: audioStation never starts the sound.
  if (row == 4) audioStation(S[S_STATION] = c);
  if (FEAT_CRT && row == 5) S[S_CRT] = c * 0.7;
  if (row == 6 && c != (document.fullscreenElement ? 1 : 0)) fullScreen();
  sync();
  save();
}

/** Go (or New) with a city number: a valid new one is stored and loaded; an invalid one marks the field. */
function city(n: number): void {
  if (!n) {
    flag('B', true);
    seedField.focus();
  } else if (n != S[S_SEED]) {
    S[S_SEED] = n;
    save();
    // Only an http, https or file address can carry ?seed=. A downloaded copy on Android opens from
    // content://, which Chrome there will not load again from the page, with a query or without (the
    // operator's phone, 2026-12-07: ?seed= and location.reload() both gave ERR_FILE_NOT_FOUND). content:,
    // blob: and data: all sort before 'f': there the next page is this file's own script again as a
    // blob: page, with the number left in the tab's name by a statement added to its end (the last
    // one wins), in case storage is refused too.
    location.replace(location.protocol < 'f'
      ? URL.createObjectURL(new Blob(['\ufeff<body><script>' + source + ';name=' + n + '</script>'], { type: 'text/html' }))
      : '?seed=' + n);
  }
}

function go(): void {
  entered = running = 1;
  enterButton.textContent = 'resume';
  // Inert from the moment it starts to fade (0.6 s): no tap, drag or Tab reaches the closing menu
  // (review round 3, finding 6).
  el('o').inert = flag('R', true);
  cameraInput(true);
  // The governor counts frames only while the city is flown, and not in the first 120 after each
  // ENTER or Resume (review round 4: the menu alone slowed WebKit's frames and stepped the tier down).
  govWait(-90);
  unfocus();
  hint();
}

/** ENTER and Resume: a gesture, so the sound may start (the first time) or resume. */
function enter(): void {
  // Playwright's WebKit has no Web Audio at all; the page must still enter there.
  try {
    audioStart();
  } catch {}
  go();
}

function openMenu(): void {
  running = 0;
  el('o').inert = flag('R', false);
  if (FEAT_PHOTO) flag('P', false);
  cameraInput(false);
  govWait(-1 / 0);
  enterButton.focus();
}

function press(v: string): void {
  if (v == 'e') enter();
  else if (v == 'm') openMenu();
  else if (v == 'b') cameraMode(MODE_TOUR);
  else if (v == 'f') fullScreen();
  else if (FEAT_SEED && v == 'g') city(parseSeed(seedField.value));
  else if (v == 'n') {
    let n = S[S_SEED]!;
    for (let i = 0; i < 8 && n == S[S_SEED]; i++) n = 1 + Math.floor(Math.random() * 999999);
    city(n);
  } else choose(+v / 10 | 0, +v % 10);
  if (running) unfocus();
}

/** Builds the page and reads the settings and the address into S (all but tier and frame cap, which
 *  boot sets for the device and appBoot then applies). Shows "Booting the grid". Returns the canvas. */
export function appPage(): HTMLCanvasElement {
  params = new URLSearchParams(location.search);
  source = document.scripts[0]!.text;
  let text = '';
  try {
    text = localStorage[KEY];
  } catch {}
  stored = parse(text);
  S[S_SOUND] = 1;
  for (const i of FEAT_CRT ? [S_MOOD, S_SOUND, S_STATION, S_CRT] : [S_MOOD, S_SOUND, S_STATION]) if (stored[i] == stored[i]) S[i] = stored[i]!;
  const m = ROWS[0]!.indexOf(params.get('mood')!) - 1;
  if (m >= 0) S[S_MOOD] = m;
  S[S_SEED] = parseSeed(params.get('seed')) || stored[S_SEED] || parseSeed(window.name) || 1984;
  const motion = matchMedia('(prefers-reduced-motion:reduce)');
  (motion.onchange = () => (S[S_MOTION] = +motion.matches))();
  // The same test as the engine's: touch-first is a coarse pointer and no fine one.
  touchFirst = matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches ? 1 : 0;
  // Full screen: nothing when launched from the home screen (tested first: such a launch may still
  // have the API; review round 2, finding 13); else the standard API (a menu row, and a HUD button
  // on touch); else the Add to Home Screen hint.
  const offer = matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches ? 0 : document.fullscreenEnabled ? 1 : 2;

  let rows = '';
  for (let i = 0; i < 7; i++) {
    const r = ROWS[i]!;
    if (i == 6)
      rows += '<r><j>city</j><form>' +
        (FEAT_SEED ? '<input inputmode=numeric maxlength=10 enterkeyhint=go autocomplete=off aria-label=city value=' + S[S_SEED] + '><button value=g>go</button>' : '<b style="flex:1;align-self:center">' + S[S_SEED] + '</b>') +
        '<button value=n>new</button></form>' + (FEAT_SEED ? '<z>a whole number from 1 to 4294967295</z>' : '') + '</r>';
    if ((i == 5 && !FEAT_CRT) || (i == 6 && !offer)) continue;
    rows += '<r><j>' + r[0] + '</j>' + (i == 6 && offer > 1
      ? '<z>use share → add to home screen, then open it from there</z>'
      // R5: a touch-first device never runs uncapped, so its Frame rate row has 30 and 60 only.
      : '<d>' + r.slice(1, i == 2 && touchFirst ? 3 : 9).map((t, c) => '<button value=' + i + c + '>' + t + '</button>').join('') + '</d>' + (i == 4 ? '<z></z>' : '')) + '</r>';
  }
  const keys = 'drag / wheel,look / zoom on the tour,double-click,fly yourself,mouse,look,w a s d,fly,q / e,down / up,shift,boost,space,tour on / off' +
    (FEAT_VIEWS ? ',1 – 6,viewpoints' : '') + ',t,next mood,r,next station,m,mute' + (FEAT_PHOTO ? ',p,photo mode' : '') + (FEAT_STATS ? ',h,stats' : '') + ',esc,menu';

  document.documentElement.innerHTML =
    '<title>Synthwave City</title>' +
    '<meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<meta name=theme-color content=#06021c><meta name=apple-mobile-web-app-capable content=yes>' +
    "<link rel=icon href=\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><circle cx='8' cy='8' r='8' fill='%23ff7a1a'/></svg>\">" +
    '<style>' +
    '*{box-sizing:border-box;margin:0}html{font:clamp(13px,.55vw + .75vh,22px) system-ui,sans-serif}' +
    // Only the prefixed user-select and background-clip: all three engines take them (CSS.supports,
    // 2026-12-07); the canvas's touch-action is the camera's (cameraInit sets it).
    'body{overflow:hidden;background:#06021c;color:#f3e9ff;text-align:center;-webkit-user-select:none}' +
    'canvas,o,w,h' + (FEAT_LOGO ? ',o:before' : '') + '{position:fixed;inset:0}canvas{width:100%;height:100%}' +
    'o{display:grid;align-content:safe center;justify-items:center;gap:1.4rem;padding:4vh 5vw;overflow:auto;' +
    'background:linear-gradient(#06021cd0,#06021c40 40%,#06021ce8);transition:opacity .6s}' +
    // The title's ornament (FEAT_LOGO): scanlines over the overlay, stripes and two glows on the title.
    (FEAT_LOGO ? 'o:before{content:"";z-index:1;pointer-events:none;background:repeating-linear-gradient(#0000 0 2px,#0003 0 3px)}' : '') +
    // Hiding fades for 0.6 s with visibility kept to the end (the hidden state's transition); showing
    // makes it visible at once (the overlay's own transition is the opacity only), so the focus that
    // openMenu gives Resume is not refused by an overlay still hidden at the start of its fade
    // (review round 4, finding 6). The HUD hides in 0.6 s too.
    '.R o,:not(.R)>w' + (FEAT_PHOTO ? ',.P w' : '') + '{opacity:0;visibility:hidden;transition:.6s}' +
    'e,f,k,j,z,c,t,l,h,button' + (FEAT_KEYS ? ',x,y' : '') + '{font-size:.8rem;letter-spacing:.2em;text-transform:uppercase}' +
    'e{letter-spacing:.6em;color:#19f0ff}f{color:#ffc9f3}' +
    'h1{background:' + (FEAT_LOGO ? 'repeating-linear-gradient(#0000 0 .085em,#06021c90 0 .105em) 0 62%/100% 46% no-repeat,' : '') +
    'linear-gradient(#fff7c2,#ffe14d 22%,#ff7a1a 48%,#ff2bd6 78%,#7a1cff);font:italic 900 clamp(2.6rem,min(9vw,14vh),8rem)/.92 Arial Black,Impact,sans-serif;' +
    'text-transform:uppercase;padding:0 .2em;transform:skewX(-6deg);color:#0000;-webkit-background-clip:text' +
    (FEAT_LOGO ? ';filter:drop-shadow(0 0 .18em #ff2bd6c0) drop-shadow(0 .04em #19f0ff)' : '') + '}' +
    // Everything hidden by a state, in one rule: the menu before Q, the loading line after it, the
    // full-screen icon not in use, Back to tour outside free flight, the chip in free flight on touch,
    // the lost notice until L, the title and menu once L (review round 3, finding 2: they covered the
    // notice, and their controls stayed live).
    'g,.Q m{display:grid;gap:.8rem;width:min(34rem,100%)}m,.Q g,:not(.F)>w [value=b],.T.F c,:not(.L)>h,.L o{display:none}' +
    'button{font:inherit;color:inherit;background:0;border:0;padding:.6em .2em;cursor:pointer}' +
    'm>button{justify-self:center;padding:.8em 2.4em;font:italic 800 1.35rem system-ui,sans-serif;color:#06021c;transform:skewX(-8deg);background:linear-gradient(#ffe14d,#ff7a1a 55%,#ff2bd6);box-shadow:.3rem .3rem #19f0ff}' +
    'r,' + (FEAT_KEYS ? 'x,' : '') + 'c,l,h,n button{background:#06021ca0;box-shadow:0 0 0 1px #9b4dff;border-radius:.3rem}' +
    // Label column 8rem: in WebKit "FRAME RATE" and "FULL SCREEN" need 87 and 94 px at 13 px, more
    // than 7rem less the padding (86 px), and wrapped; Chromium and Firefox need 79 and 84 (M5).
    'r{display:grid;grid-template-columns:8rem 1fr;align-items:center;gap:.3rem;padding:.3rem;text-align:left}' +
    'j{color:#19f0ff;padding-left:.4rem}d,form{display:flex;gap:.3rem}r button{flex:1}' +
    '[aria-pressed=true]{color:#06021c;background:#19f0ff;box-shadow:0 0 1rem #19f0ff}' +
    'z{grid-column:2;color:#ffe14d}' +
    (FEAT_SEED
      ? 'form+z{display:none}.B form+z{display:block}' +
        'input{flex:1;width:6em;border:0;font:700 16px system-ui,sans-serif;text-align:center;color:inherit;background:#06021c;-webkit-user-select:text}.B input{outline:2px solid #ff2bd6}'
      : '') +
    (FEAT_KEYS ? 'x{display:grid;grid-template-columns:repeat(2,auto 1fr);gap:.4rem .8rem;padding:.8rem;text-align:left}kbd{font:inherit;color:#06021c;background:#f3e9ff;padding:0 .4em;justify-self:end}@media(max-height:40rem){x{display:none}}' : '') +
    'small{font-size:.7rem;opacity:.7}a{color:#19f0ff}' +
    // The HUD keeps inside the safe area (the page asks for viewport-fit=cover, so the city runs
    // under a notch or rounded corners while the chip, hint, toast and touch buttons, positioned in
    // w, do not; review round 2, finding 12). env() is 0 where there is nothing to avoid.
    'w{pointer-events:none;transition:.5s;inset:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}c,t,l' + (FEAT_STATS ? ',w pre' : '') + '{position:absolute;padding:.4rem .8rem}c{left:1rem;top:1rem;color:#19f0ff}' +
    'l,t{left:1rem;right:1rem;width:fit-content;margin:auto;opacity:0}l{bottom:5%}' +
    't{top:12%;font:italic 800 1rem system-ui,sans-serif;color:#ffe14d;text-shadow:0 0 .8em #ff7a1a}' +
    (FEAT_STATS ? 'w pre{right:1rem;bottom:1rem;font:12px monospace;text-align:left;display:none}.S pre{display:block}' : '') +
    // No padding on the touch buttons: the button padding left the ≡ 3 to 4 px under centre (M5).
    'n button{position:absolute;top:.8rem;right:.8rem;padding:0;min-width:2.6rem;height:2.6rem;pointer-events:auto}[value=m]{font-size:1.3rem}[value=f]{right:4rem}' +
    'svg{width:1.4rem;fill:none;stroke:#fff;stroke-width:2.4}' +
    '[value=b]{left:.8rem;right:auto;padding:0 1rem;color:#06021c;background:#19f0ff}' +
    'h{inset:40% 10% auto;padding:1rem}' +
    '@media(prefers-reduced-motion:reduce){*{transition:none!important}}' +
    '</style><canvas></canvas>' +
    '<w><c>tour</c><t></t><l></l>' + (FEAT_STATS ? '<pre></pre>' : '') +
    (touchFirst
      ? '<n><button value=m aria-label=menu>≡</button>' +
        (offer == 1 ? '<button value=f aria-label="full screen"><svg viewBox="0 0 20 20"><path d="M2 7V2h5m6 0h5v5m0 6v5h-5m-6 0H2v-5"/></svg></button>' : '') +
        '<button value=b>back to tour</button></n>'
      : '') +
    '</w><h>graphics context lost. waiting to recover…</h>' +
    '<o><e>welcome to</e><h1>synthwave city</h1><f>the sun never sets on the neon</f><g><k></k></g>' +
    '<m><button value=e>enter</button>' + rows +
    // The controls help (FEAT_KEYS): the touch help on a touch-first device, else the keys table.
    (FEAT_KEYS
      ? touchFirst
        ? '<y>' + HINTS[2] + '<br>' + HINTS[3] + ' · second finger to boost</y>'
        : '<x>' + keys.split(',').map((s, i) => (i & 1 ? s : '<kbd>' + s + '</kbd>')).join('') + '</x>'
      : '') +
    '</m><small>Everything you see and hear is generated by code. Inspired by <a href=https://github.com/J-o-h-n-M/afterglow-city target=_blank>Afterglow City</a>.</small></o>';

  body = document.body;
  flag('T', touchFirst > 0);
  canvas = document.querySelector('canvas')!;
  buttons = document.querySelectorAll('button');
  enterButton = el('m>button');
  for (const b of buttons)
    b.onclick = (e) => {
      // A button's click never submits the city form: Go (and the keyboard's Go) is handled here.
      e.preventDefault();
      press(b.value);
    };
  if (FEAT_SEED) (seedField = document.querySelector('input')!).oninput = () => flag('B', false);
  document.addEventListener('fullscreenchange', () => {
    flag('O', !!document.fullscreenElement);
    sync();
  });
  if (FEAT_STATS)
    setInterval(() => {
      // Only while it can be seen: not under the menu, not in a hidden tab (review round 2, finding 17),
      // not under photo mode (round 3, finding 11).
      if (running && !document.hidden && body.classList.contains('S') && !(FEAT_PHOTO && body.classList.contains('P')))
        el('pre').textContent =
          `${Math.round(1000 / frameMs)} fps  ${frameMs.toFixed(1)} ms  cpu ${cpuMs.toFixed(1)} ms\n` +
          `scale ${scale.toFixed(2)}  tier ${tier}  city ${S[S_SEED]}\n` +
          `radio ${STATION[S[S_STATION]!]![0]}  speed ${cameraSpeed | 0} m/s  alt ${P[P_Y]! | 0} m`;
    }, 400);
  if (DEV) window.__A = { S, keep: () => keep, mark: () => mark };
  appStatus(0);
  return canvas;
}

/** The loading status: 0 booting, 1 surveying, 2 raising (shown through the compile). No bar:
 *  nothing can follow the compile, so the status line is the progress. No "ready": the menu
 *  replaces the status in the same task, so it was never painted (M5, -16 bytes). */
export function appStatus(text: number): void {
  el('k').textContent = STATUS[text]!;
}

/** After a successful boot: the tier (stored, ?q=, step-down) and frame cap over the device
 *  defaults, the step-down mark saved before the programs compile, the engine's hooks. */
export function appBoot(): void {
  keep = stored[K_TIER] == stored[K_TIER] ? stored[K_TIER]! : S[S_TIER]!;
  const q = ROWS[1]!.indexOf(params.get('q')!) - 1;
  const asked = q >= 0 ? q : keep;
  const t = stepDown(stored[K_MARK]!, asked);
  // Only the crash mark's own step-down is kept, and only downwards, as a governor step is: a ?q=
  // of this visit is not (review round 7, finding 1), and a mark left by a forced ?q= tier above
  // the one kept never raises it (review round 6, finding 3).
  t < asked && t < keep && (keep = t);
  setTier(t);
  // A stored cap (NaN fails the test): Display (0) only where it is offered, off touch (R5); a
  // touch-first device keeps boot's 60 instead.
  if (stored[S_CAP]! >= touchFirst) S[S_CAP] = stored[S_CAP]!;
  mark = t;
  save();
  // No save on hiding: every change of a stored field saves at once (choose, city, onTier, appBoot,
  // appReady), and a save on hiding wrote a stale tab's settings over a newer tab's (review round 2,
  // finding 6; round 3, finding 4; round 4, finding 2).
  // A lost context keeps the sound off when the page is shown again (review round 6, 7): onLost
  // clears `entered`, and nothing sets it again in that visit. Before the first ENTER there is no
  // sound to start (audioHidden does nothing). Any other stop, an unrelated error after ENTER, leaves
  // `entered` and the sound comes back (review round 7, finding 4).
  addEventListener('visibilitychange', () => audioHidden(document.hidden || !entered));
  // A governor step is kept only downwards: a step from a ?q= tier above the one stored never raises
  // it (review round 5, finding 6). A menu choice sets keep before its setTier, so it stores as picked.
  onTier((x) => {
    x < keep && (keep = x);
    sync();
    save();
  });
  // As the menu opening (camera input off, the HUD hidden, the governor held), and not entered any
  // more: Esc (appAction) must not enter the city behind the notice (review round 4, finding 5), and
  // no key or HUD button changes or stores anything after a loss (review round 5, finding 4).
  onLost(() => {
    openMenu();
    entered = 0;
    // The sound stops with the picture: the mute key is inert behind the notice (review round 6, 7).
    audioHidden(flag('L', (stopped = true)));
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
}

/** Called after run(), then once a frame until four frames are drawn: clears the mark, shows the
 *  menu with ENTER focused, and enters at once with ?autostart=1 (no gesture, so no sound). */
export function appReady(): void {
  // Nothing once stopped: after a context loss the loop has stopped and the fourth frame never comes
  // (review round 2, finding 9); after a failure shown the menu must not replace it (round 3, 1),
  // even when the failure came after the fourth frame was drawn (round 4, finding 4).
  if (stopped) return;
  if (frames < 4) return void requestAnimationFrame(appReady);
  mark = -1;
  save();
  // A program that would not link (gl.ts ready() keeps its log in window.__E): the start-up failure
  // message with the log, over whatever still draws, instead of a menu over a picture that may be
  // blank (design 5.5; review round 2, finding 1).
  if (window.__E) return appFail(window.__E);
  sync();
  flag('Q', true);
  enterButton.focus();
  if (params.get('autostart') == '1') go();
}

/** A start-up that cannot go on: 0 for no WebGL2, else the error that stopped it. Also the window's
 *  onerror (src/main.ts), so an error thrown in a frame before the menu shows here too (review round
 *  3, finding 1); after the menu it writes only into the hidden loading line. The first error stays
 *  (a frame that threw throws again each frame after it, with a later symptom). */
export function appFail(e: unknown): void {
  if (stopped) return;
  stopped = true;
  const g = el('g');
  // g is a grid: the no-WebGL2 sentence goes in one <p>, or its bold word became a grid item on a
  // line of its own (the tester's t8 picture, M5).
  g.innerHTML = e
    ? 'The city could not be started on this device.<p>'
    : '<p>Synthwave City needs <b>WebGL2</b>, and this browser or device is not offering it. Try a current browser, with hardware acceleration switched on.';
  if (e) g.lastChild!.textContent = String(e);
}

/** The camera's actions (contracts.ts ACT_*): the menu, the keys' toasts, the mode. */
export function appAction(a: number): void {
  if (a == ACT_MENU) running ? openMenu() : entered && enter();
  else if (a == ACT_MUTE) {
    choose(3, S[S_SOUND]!);
    toast(S[S_SOUND] ? 'sound on' : 'sound off');
  } else if (a == ACT_STATS) FEAT_STATS && flag('S');
  else if (a == ACT_MOOD) {
    choose(0, (S[S_MOOD]! + 1) % 3);
    toast(ROWS[0]![S[S_MOOD]! + 1]!);
  } else if (a == ACT_PHOTO) FEAT_PHOTO && flag('P');
  else if (a == ACT_STATION) {
    choose(4, (S[S_STATION]! + 1) % ON_AIR);
    toast(STATION[S[S_STATION]!]![0] + ' ' + STATION[S[S_STATION]!]![1]);
  } else if (a < ACT_VIEW) {
    flag('F', (free = a == ACT_FREE ? 1 : 0) > 0);
    el('c').textContent = MODES[free]!;
    toast(MODES[free]!);
    hint();
  } else if (FEAT_VIEWS) toast(VIEWS[a - ACT_VIEW]!);
}
