// The lab page (plans/T14-performance.md M1; architecture.md 6.3): the whole app with a panel a thumb
// can use on a 448 px wide phone, for the phone checkpoint. Built by `npm run lab` into
// dist/lab.html (every picture switch on) and dist/lab-release.html (the switches as the release
// sets them). DEV build, never size-capped, never shipped. Owner: T14.
//
// The boot order is src/main.ts's, with each layer named (devLayer) so the panel can switch it off;
// keep the two in step. Everything the panel changes that a reload must keep (bloom, target
// formats) and everything else it sets (mirror, MSAA, ratio cap, frame cap, governor, layers) is
// written into the address, and applied again on load, so a reload keeps the whole setting.
//
// Readouts, every half second: frames drawn and page ticks a second; frame interval median and
// 95th percentile over the last 10 s; main-thread ms a frame; render scale, tier, buffer size; draw
// calls and triangles a frame (the helper's DEV counters); the GPU probes: a TIME_ELAPSED timer
// query around the engine's frame where EXT_disjoint_timer_query_webgl2 exists, and the lab's own
// fenceSync after each frame, polled every millisecond or so until it signals (an upper bound on
// the GPU's time for the frame, with the polling's granularity); the governor's own fence (how
// often it found the GPU busy at 60% of the interval); the time to the first frame; the renderer.
// BENCH: one minute of the tour at the current setting, menu closed, then a block of plain text
// on screen with a copy button. Time with the page hidden (a phone's screen timing out) is left out
// and the bench runs that much longer; the summary then opens with INTERRUPTED and the hidden time
// (review round 5, finding 15).
//
// The readouts say what really runs (review round 5, findings 13 and 14): no mirror on a tier
// without one (Low), no probe in a file built without FEAT_PROBE (lab-release.html), and bloom=0
// for what it is: the final pass adds no bloom, but the first bloom pass (half size) still runs.
import { appAction, appBoot, appFail, appPage, appReady, appStatus } from '../../src/app/index';
import { boot, cpuMs, devLayer, devOff, frameMs, frames, run, scale, sceneH, sceneW, setScale, setTier, tier } from '../../src/engine';
import { devGov, govInit } from '../../src/gov';
import { COUNT, gl } from '../../src/gl';
import { cameraInit, cameraInput, cameraMode } from '../../src/camera/index';
import { MODE_TOUR, S, S_CAP, S_SOUND, T_MIRROR, T_MSAA, T_RATIO, TIER_N, TIERS } from '../../src/contracts';
import { FEAT_PROBE } from '../../src/features';
import { init as post } from '../../src/post/index';
import { init as sky } from '../../src/sky/index';
import { init as ground } from '../../src/ground/index';
import { init as buildings } from '../../src/buildings/index';
import { init as street } from '../../src/street/index';
import { init as air } from '../../src/air/index';
import { init as beams } from '../../src/beams/index';
import { init as holo } from '../../src/holo/index';

declare global {
  interface Window {
    /** Which switch set this lab file was built with: 'all' or 'release' (scripts/build.mjs --lab). */
    LABSET?: string;
    /** For scripts: the lab's state and the last bench summary. */
    __LAB?: { read(): string; bench(seconds: number): void; summary(): string };
  }
}

const LAYERS: [string, () => void][] = [['sky', sky], ['ground', ground], ['buildings', buildings], ['street', street], ['air', air], ['beams', beams], ['holo', holo]];
const BASE = TIERS.slice();
const q = new URLSearchParams(location.search);

// ---- counting, from a wrapped requestAnimationFrame ---------------------------------------------
const RING = 4096;
const ringT = new Float64Array(RING); // time of each drawn frame
const ringMs = new Float64Array(RING); // its interval (the engine's frameMs)
const ringCpu = new Float64Array(RING);
let ringN = 0;
let ticks = 0;
let firstFrame = -1;
let drawsLast = 0;
let trisLast = 0;
const COUNT0 = new Float64Array(3);
// The timer query, where the extension exists.
let timerExt: object | null | undefined;
const pendingQ: [WebGLQuery, number][] = [];
const timerMs: number[] = [];
// The lab's fence: one at a time, polled.
let fence: WebGLSync | null = null;
let fenceT0 = 0;
const fenceMs: number[] = [];
// The bench's own record, while it runs.
let bench: { hid: number; hidAt: number; hides: number; end: number; ms: number[]; cpu: number[]; scales: number[]; tiers: number[]; ticks0: number; frames0: number; t0: number; gov0: number[]; timer: number[]; fence: number[]; draws: number[]; tris: number[] } | null = null;
let lastSummary = '';

function pollFence(): void {
  if (!fence) return;
  const st = gl.getSyncParameter(fence, 37140); // SYNC_STATUS
  const dt = performance.now() - fenceT0;
  if (st == 37145 || dt > 500) { // SIGNALED
    if (st == 37145) push(fenceMs, dt), bench?.fence.push(dt);
    gl.deleteSync(fence);
    fence = null;
  } else setTimeout(pollFence, 1);
}

function push(a: number[], v: number): void {
  a.push(v);
  if (a.length > 2000) a.splice(0, a.length - 2000);
}

const raf = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = (cb: FrameRequestCallback): number => raf((ts) => {
  ticks++;
  const f0 = frames;
  let query: WebGLQuery | null = null;
  if (gl && timerExt === undefined) timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (gl && timerExt && pendingQ.length < 8 && f0 > 0) {
    query = gl.createQuery();
    gl.beginQuery(35007, query!); // TIME_ELAPSED_EXT
  }
  cb(ts);
  if (query) {
    gl.endQuery(35007);
    pendingQ.push([query, frames != f0 ? 1 : 0]);
  }
  if (frames != f0) onFrame();
});

function onFrame(): void {
  const now = performance.now();
  if (firstFrame < 0) firstFrame = now;
  const i = ringN++ % RING;
  ringT[i] = now;
  ringMs[i] = frameMs;
  ringCpu[i] = cpuMs;
  drawsLast = COUNT[0]! - COUNT0[0]!;
  trisLast = COUNT[2]! - COUNT0[2]!;
  COUNT0.set(COUNT);
  // Timer query results (a few frames late).
  while (pendingQ.length) {
    const [qq, drew] = pendingQ[0]!;
    if (!gl.getQueryParameter(qq, 34919)) break; // QUERY_RESULT_AVAILABLE
    const disjoint = gl.getParameter(36795); // GPU_DISJOINT_EXT
    const v = gl.getQueryParameter(qq, 34918) / 1e6; // QUERY_RESULT, ns
    if (drew && !disjoint) push(timerMs, v), bench?.timer.push(v);
    gl.deleteQuery(qq);
    pendingQ.shift();
  }
  if (!fence) {
    fence = gl.fenceSync(37143, 0); // SYNC_GPU_COMMANDS_COMPLETE, after the whole frame
    fenceT0 = now;
    setTimeout(pollFence, 1);
  }
  if (bench) {
    // The first frame after a hidden spell has interval 0 (the engine restarts its clock): not a
    // frame interval.
    if (frameMs > 0) bench.ms.push(frameMs);
    bench.cpu.push(cpuMs);
    bench.draws.push(drawsLast);
    bench.tris.push(trisLast);
    if (scale != bench.scales[bench.scales.length - 1]) bench.scales.push(scale);
    if (tier != bench.tiers[bench.tiers.length - 1]) bench.tiers.push(tier);
    if (now >= bench.end) finishBench();
  }
}

// ---- statistics -----------------------------------------------------------------------------------
function pct(a: ArrayLike<number>, p: number): number {
  if (!a.length) return NaN;
  const s = Array.from(a).sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))]!;
}
const f1 = (x: number): string => (Number.isFinite(x) ? x.toFixed(1) : 'n/a');
const f2 = (x: number): string => (Number.isFinite(x) ? x.toFixed(2) : 'n/a');
const k0 = (x: number): string => (x >= 10000 ? Math.round(x / 1000) + 'k' : String(Math.round(x)));

/** The last `sec` seconds of drawn frames: intervals and CPU ms. */
function recent(sec: number): [number[], number[]] {
  const now = performance.now(), ms: number[] = [], cpu: number[] = [];
  for (let k = 0; k < Math.min(ringN, RING); k++) {
    const i = (ringN - 1 - k) % RING;
    if (now - ringT[i]! > sec * 1000) break;
    ms.push(ringMs[i]!);
    cpu.push(ringCpu[i]!);
  }
  return [ms, cpu];
}

/** Percent of fence readings past 60% of the target interval (the governor probe's test). */
function share(a: number[]): string {
  return a.length ? f1(100 * a.filter((x) => x > 600 / (S[S_CAP] || 60)).length / a.length) : 'n/a';
}

function renderer(): string {
  const d = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(d ? 37446 : 7937)); // UNMASKED_RENDERER_WEBGL : RENDERER
}

// ---- the switches -------------------------------------------------------------------------------
// Live, kept in the address: m mirror 0/1, a MSAA 0/1 (4x), r ratio cap (0 = the tier's), c frame cap
// (30, 60, 0; absent = the device's), g governor 0 held, s scale while held, x layers off (comma
// list). Reload: bloom=0 (bloom left out: levels=1 and no bloom in the final pass), fmt=abc (post's
// DEV switch: the scene, mirror and bloom formats on every tier; a RGBA16F, b R11F_G11F_B10F,
// c RGBA8).
/** The probe's state as it really is: not in a file built without FEAT_PROBE. */
function probeState(): string {
  return FEAT_PROBE ? (q.get('p') == '1' ? 'on' : 'off') : 'not in this build';
}

function setting(): string {
  const off = LAYERS.map((l) => l[0]).filter((n) => devOff[n]);
  const mirror = TIERS[tier * TIER_N + T_MIRROR] ? 'on' : q.get('m') == '0' ? 'off' : `none at ${'LMH'[tier]}`;
  return `tier ${'LMH'[tier]} scale ${f2(scale)}${q.get('g') == '0' ? ' (held)' : ''}${FEAT_PROBE && q.get('p') == '1' ? ' probe on' : ''} cap ${S[S_CAP] || 'off'} mirror ${mirror} ` +
    `msaa ${q.get('a') == '1' ? '4x' : q.get('a') == '0' ? 'off' : 'tier'} ratio ${q.get('r') || 'tier'} bloom ${q.get('bloom') == '0' ? 'gain 0 (first bloom pass still runs)' : 'on'} ` +
    `fmt ${q.get('fmt') || 'default'} layers ${off.length ? 'off: ' + off.join(',') : 'all'} sound ${S[S_SOUND] ? 'on' : 'off'}`;
}

function store(): void {
  history.replaceState(null, '', '?' + q.toString());
}

function applyTiers(): void {
  const m = q.get('m'), a = q.get('a'), r = Number(q.get('r'));
  for (let t = 0; t < 3; t++) {
    const o = t * TIER_N;
    TIERS[o + T_MIRROR] = m == '0' ? 0 : BASE[o + T_MIRROR]!;
    TIERS[o + T_MSAA] = a == '1' ? 4 : a == '0' ? 0 : BASE[o + T_MSAA]!;
    TIERS[o + T_RATIO] = r > 0 ? r : BASE[o + T_RATIO]!;
  }
}

/** Applies the address's live switches (at boot, and after each change). */
function apply(retier: number): void {
  applyTiers();
  if (retier) setTier(tier);
  if (q.has('c')) S[S_CAP] = Number(q.get('c'));
  devGov(q.get('g') == '0' ? 1 : 0, q.get('p') == '1' ? 1 : 0);
  if (q.get('g') == '0' && q.has('s')) setScale(Number(q.get('s')));
  for (const [n] of LAYERS) devOff[n] = 0;
  for (const n of (q.get('x') || '').split(',')) if (n) devOff[n] = 1;
}

/** [label, the address key, choices as value:caption, reload] */
const SWITCHES: [string, string, string[], number][] = [
  ['tier', 'tier', ['0:low', '1:medium', '2:high'], 0],
  ['cap', 'c', ['30:30', '60:60', '0:off'], 0],
  ['governor', 'g', ['1:on', '0:held'], 0],
  ['gov probe', 'p', FEAT_PROBE ? ['0:off', '1:fence 60%'] : ['0:not in this build'], 0],
  ['scale (held)', 's', ['0.5:.5', '0.6:.6', '0.75:.75', '0.85:.85', '1:1'], 0],
  ['mirror', 'm', ['1:on', '0:off'], 0],
  ['msaa', 'a', [':tier', '0:off', '1:4x'], 0],
  ['ratio cap', 'r', [':tier', '1:1', '1.5:1.5', '2:2', '3:3'], 0],
  ['bloom', 'bloom', ['1:on', '0:gain 0'], 1],
  ['targets', 'fmt', [':default', 'aaa:16F', 'bbb:11F', 'ccc:8bit'], 1],
  ['sound', 'snd', ['1:on', '0:off'], 0],
];

function choose(key: string, value: string, reload: number): void {
  if (key == 'tier') return setTier(Number(value)), refresh();
  if (key == 'snd') {
    // The app's own Sound row (row 3: choice 0 on, 1 off), so the menu stays in step.
    document.querySelector<HTMLButtonElement>(`button[value="3${value == '1' ? 0 : 1}"]`)?.click();
    return refresh();
  }
  if (key == 'bloom') {
    if (value == '0') q.set('bloom', '0'), q.set('levels', '1');
    else q.delete('bloom'), q.delete('levels');
  } else if (value === '') q.delete(key);
  else q.set(key, value);
  if (key == 's') q.set('g', '0');
  store();
  if (reload) return location.reload();
  apply(key == 'm' || key == 'a' || key == 'r' ? 1 : 0);
  refresh();
}

function current(key: string): string {
  if (key == 'tier') return String(tier);
  if (key == 'snd') return S[S_SOUND] ? '1' : '0';
  if (key == 'bloom') return q.get('bloom') == '0' ? '0' : '1';
  if (key == 'g') return q.get('g') == '0' ? '0' : '1';
  if (key == 'p') return q.get('p') == '1' ? '1' : '0';
  if (key == 'm') return q.get('m') == '0' ? '0' : '1';
  if (key == 'c') return String(S[S_CAP]);
  if (key == 's') return q.get('g') == '0' ? String(scale) : '';
  return q.get(key) ?? '';
}

// ---- the panel ----------------------------------------------------------------------------------
let panel: HTMLElement;
let readout: HTMLElement;
let toggle: HTMLButtonElement;
let sheet: HTMLElement;

const CSS =
  '#lab{position:fixed;left:0;right:0;bottom:0;max-height:72vh;overflow:auto;z-index:30;background:#06021cf0;color:#f3e9ff;' +
  'font:13px/1.35 ui-monospace,monospace;padding:.5rem .5rem 1rem;text-align:left;border-top:2px solid #19f0ff;display:none;-webkit-user-select:text;user-select:text}' +
  '.labon #lab{display:block}' +
  '#labt{position:fixed;left:.6rem;bottom:.6rem;z-index:31;font:700 14px system-ui,sans-serif;letter-spacing:.1em;padding:.7rem .9rem;color:#06021c;background:#ffe14d;border-radius:.4rem;min-width:3.4rem}' +
  '.labon #labt{bottom:auto;top:.6rem}' +
  '#lab pre{white-space:pre-wrap;margin:0 0 .5rem;font:inherit}' +
  '#lab .row{display:flex;flex-wrap:wrap;align-items:center;gap:.3rem;margin:.25rem 0}' +
  '#lab .row b{min-width:6.5rem;color:#19f0ff;font-weight:400}' +
  '#lab button{font:600 13px system-ui,sans-serif;letter-spacing:0;text-transform:none;padding:.55rem .7rem;min-width:2.8rem;min-height:2.6rem;' +
  'color:#f3e9ff;background:#1b0a52;border:1px solid #9b4dff;border-radius:.3rem}' +
  '#lab button.on{color:#06021c;background:#19f0ff}' +
  '#lab .go{background:#ffe14d;color:#06021c;font-size:15px;padding:.7rem 1.2rem}' +
  '#labs{position:fixed;inset:0;z-index:40;background:#000e;color:#fff;overflow:auto;padding:1rem;display:none;-webkit-user-select:text;user-select:text}' +
  '#labs pre{white-space:pre-wrap;font:15px/1.4 ui-monospace,monospace;margin:0 0 1rem;text-align:left}' +
  '#labs button{font:700 16px system-ui,sans-serif;padding:.8rem 1.2rem;margin:0 .5rem .5rem 0;color:#06021c;background:#ffe14d;border:0;border-radius:.4rem}' +
  '#labs textarea{position:absolute;left:-9999px}';

function build(): void {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  panel = document.createElement('div');
  panel.id = 'lab';
  toggle = document.createElement('button');
  toggle.id = 'labt';
  toggle.textContent = 'LAB';
  toggle.onclick = () => {
    document.body.classList.toggle('labon');
    refresh();
  };
  sheet = document.createElement('div');
  sheet.id = 'labs';
  document.body.append(panel, toggle, sheet);
  draw();
}

function button(text: string, on: boolean, fn: () => void, cls = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = text;
  b.className = (on ? 'on ' : '') + cls;
  b.onclick = (e) => {
    e.stopPropagation();
    fn();
  };
  return b;
}

function row(label: string, items: HTMLElement[]): HTMLElement {
  const r = document.createElement('div');
  r.className = 'row';
  const b = document.createElement('b');
  b.textContent = label;
  r.append(b, ...items);
  return r;
}

/** Rebuilds the panel's buttons (cheap; only on a change or when opened). */
function draw(): void {
  panel.textContent = '';
  readout = document.createElement('pre');
  panel.append(readout);
  panel.append(row('bench', [button(bench ? 'running…' : 'BENCH 60 s', false, () => startBench(60), 'go'), button('last result', false, () => showSummary())]));
  for (const [label, key, choices, reload] of SWITCHES) {
    const cur = current(key);
    panel.append(row(label + (reload ? ' ↻' : ''), choices.map((c) => {
      const [v, cap] = c.split(':') as [string, string];
      return button(cap, v === cur || (key == 's' && cur !== '' && Math.abs(Number(v) - Number(cur)) < 1e-6), () => choose(key, v, reload));
    })));
  }
  panel.append(row('layers', LAYERS.map(([n]) => button(n, !devOff[n], () => {
    const off = new Set((q.get('x') || '').split(',').filter(Boolean));
    off.has(n) ? off.delete(n) : off.add(n);
    off.size ? q.set('x', [...off].join(',')) : q.delete('x');
    store();
    apply(0);
    draw();
  }))));
  const note = document.createElement('pre');
  note.textContent = `↻ reloads the page. This file: ${window.LABSET == 'release' ? 'the release switch set' : 'every picture switch on'}.`;
  panel.append(note);
  update();
}

function refresh(): void {
  if (document.body.classList.contains('labon')) draw();
}

/** The readout text: what the panel shows and what a script reads. */
function read(): string {
  const [ms, cpu] = recent(10);
  const [ms1] = recent(1);
  const gov = devGov(q.get('g') == '0' ? 1 : 0, q.get('p') == '1' ? 1 : 0);
  return [
    `${f1(ms1.length)} frames/s drawn   ${f1(tickRate)} ticks/s`,
    `interval 10 s: median ${f1(pct(ms, 0.5))} p95 ${f1(pct(ms, 0.95))} ms   cpu ${f2(pct(cpu, 0.5))} ms`,
    `scale ${f2(scale)} tier ${'LMH'[tier]} buffer ${sceneW}x${sceneH} (css ${innerWidth}x${innerHeight} @${devicePixelRatio})`,
    `draws ${drawsLast} triangles ${k0(trisLast)} a frame`,
    `timer query: ${timerExt ? `median ${f2(pct(timerMs.slice(-300), 0.5))} p95 ${f2(pct(timerMs.slice(-300), 0.95))} ms` : timerExt === null ? 'not offered' : '…'}`,
    `fence: median ${f1(pct(fenceMs.slice(-300), 0.5))} p95 ${f1(pct(fenceMs.slice(-300), 0.95))} ms, past 60% of the interval ${share(fenceMs.slice(-300))}% (n ${fenceMs.length})`,
    `governor probe ${probeState()}: ${gov[0]} probes, ${gov[0] ? f1(100 * gov[1]! / gov[0]) : '0'}% busy at 60%`,
    `first frame ${f1(firstFrame / 1000)} s`,
    setting(),
    renderer(),
  ].join('\n');
}

let tickRate = 0;
let ticks0 = 0;
let tickT0 = 0;
function update(): void {
  const now = performance.now();
  if (now - tickT0 >= 1000) tickRate = (ticks - ticks0) * 1000 / (now - tickT0), ticks0 = ticks, tickT0 = now;
  if (bench) toggle.textContent = String(Math.max(0, Math.ceil((bench.end - now) / 1000)));
  if (readout && document.body.classList.contains('labon')) readout.textContent = read();
}

// ---- the bench ----------------------------------------------------------------------------------
function startBench(seconds: number): void {
  if (bench || frames < 4) return;
  // Into the tour with the menu closed: ENTER is the app's own button (a tap here is a gesture, so
  // the sound starts as the user left it).
  const enter = document.querySelector<HTMLButtonElement>('m>button');
  if (!document.body.classList.contains('R') && enter) enter.click();
  cameraMode(MODE_TOUR);
  document.body.classList.remove('labon');
  const now = performance.now();
  bench = { hid: 0, hidAt: -1, hides: 0, end: now + seconds * 1000, ms: [], cpu: [], scales: [scale], tiers: [tier], ticks0: ticks, frames0: frames, t0: now, gov0: devGov(q.get('g') == '0' ? 1 : 0, q.get('p') == '1' ? 1 : 0), timer: [], fence: [], draws: [], tris: [] };
  draw();
}

/** A hidden spell during a bench: left out of its time, and the bench runs that much longer. */
document.addEventListener('visibilitychange', () => {
  if (!bench) return;
  const now = performance.now();
  if (document.hidden) bench.hidAt = now, bench.hides++;
  else if (bench.hidAt >= 0) bench.hid += now - bench.hidAt, bench.end += now - bench.hidAt, bench.hidAt = -1;
});

function finishBench(): void {
  const b = bench!;
  bench = null;
  const now = performance.now(), sec = (now - b.t0 - b.hid) / 1000;
  const gov = devGov(q.get('g') == '0' ? 1 : 0, q.get('p') == '1' ? 1 : 0);
  const probes = gov[0]! - b.gov0[0]!, busy = gov[1]! - b.gov0[1]!;
  const tm = b.timer, fm = b.fence;
  const long = b.ms.filter((x) => x > 1400 / (S[S_CAP] || 60)).length;
  lastSummary = [
    `SC64K LAB BENCH (${window.LABSET == 'release' ? 'release switches' : 'all picture switches'}) ${new Date().toISOString().slice(0, 16)}Z`,
    ...(b.hid > 0 ? [`INTERRUPTED: page was hidden for ${f1(b.hid / 1000)} s (hidden ${b.hides}x); that time is left out and the bench ran that much longer`] : []),
    `${f1(sec)} s: ${b.ms.length} frames = ${f1(b.ms.length / sec)}/s, ${f1((ticks - b.ticks0) / sec)} ticks/s`,
    `interval ms: median ${f1(pct(b.ms, 0.5))} p95 ${f1(pct(b.ms, 0.95))} p99 ${f1(pct(b.ms, 0.99))} max ${f1(pct(b.ms, 1))}; long (over 1.4x the target) ${f1(100 * long / Math.max(1, b.ms.length))}%`,
    `cpu ms/frame: median ${f2(pct(b.cpu, 0.5))} p95 ${f2(pct(b.cpu, 0.95))}`,
    `draws ${Math.round(pct(b.draws, 0.5))} triangles ${k0(pct(b.tris, 0.5))} (median a frame)`,
    `timer query: ${timerExt ? `median ${f2(pct(tm, 0.5))} p95 ${f2(pct(tm, 0.95))} ms (n ${tm.length})` : 'not offered'}`,
    `fence: median ${f1(pct(fm, 0.5))} p95 ${f1(pct(fm, 0.95))} ms, past 60% of the interval ${share(fm)}% (n ${fm.length})`,
    `governor probe ${probeState()}: ${probes} probes, ${probes ? f1(100 * busy / probes) : '0'}% busy`,
    `scale ${b.scales.map(f2).join(' > ')} (${b.scales.length - 1} changes)  tier ${b.tiers.map((t) => 'LMH'[t]).join(' > ')}`,
    `buffer ${sceneW}x${sceneH}  css ${innerWidth}x${innerHeight} @${devicePixelRatio}`,
    `first frame ${f1(firstFrame / 1000)} s`,
    setting(),
    renderer(),
    navigator.userAgent,
  ].join('\n');
  draw();
  showSummary();
  toggle.textContent = 'LAB';
}

function showSummary(): void {
  sheet.textContent = '';
  const pre = document.createElement('pre');
  pre.textContent = lastSummary || 'No bench yet: press BENCH 60 s.';
  const area = document.createElement('textarea');
  area.value = lastSummary;
  const msg = document.createElement('span');
  const copy = button('COPY', false, () => {
    const fallback = (): void => {
      area.select();
      msg.textContent = document.execCommand('copy') ? ' copied' : ' select the text and copy it by hand';
    };
    if (navigator.clipboard && isSecureContext) navigator.clipboard.writeText(lastSummary).then(() => (msg.textContent = ' copied'), fallback);
    else fallback();
  });
  const close = button('CLOSE', false, () => (sheet.style.display = 'none'));
  sheet.append(pre, copy, close, msg, area);
  sheet.style.display = 'block';
}

// ---- boot: src/main.ts's order, layers named ----------------------------------------------------
const paint = (): Promise<unknown> => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));

async function start(): Promise<void> {
  // Every lab load starts from the device's defaults (Medium and the 60 cap on a phone), not from
  // what an earlier visit to this origin stored: the lab and the candidate share it on the phone.
  try {
    localStorage.removeItem('sc64');
  } catch {}
  const canvas = appPage();
  build();
  await paint();
  appStatus(1);
  await paint();
  if (!boot(canvas)) return appFail(0);
  appBoot();
  apply(1);
  appStatus(2);
  post();
  for (const [name, init] of LAYERS) {
    devLayer(name);
    init();
  }
  devLayer('');
  govInit();
  cameraInit(canvas, appAction);
  cameraInput(false);
  run();
  appReady();
  setInterval(update, 500);
  draw();
  window.__LAB = { read, bench: startBench, summary: () => lastSummary };
}

onerror = appFail;
start().catch(appFail);
