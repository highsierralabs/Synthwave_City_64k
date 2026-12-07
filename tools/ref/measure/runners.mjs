// The measurements, one function each, all generic (any page that draws with WebGL2): frame
// composition, GPU time per pass, main-thread CPU and pacing and heap, start-up, audio, overdraw.
// Each opens a fresh browser per run and returns plain data. Owner: T01 (ported from the design
// phase's .tmp/perf-baseline/{frame,gpu,cpu,startup,audio,overdraw}.mjs; three.js-specific
// read-outs dropped).
import { stats, spreadOf } from '../lib.mjs';
import { enter, metrics, open, rendererInfo, sleep, waitReady } from './session.mjs';

/** Init script: counts display ticks in which the page made at least one WebGL2 draw call. */
const DRAWN_COUNTER = `(() => {
  const D = (window.__drawn = { frames: 0, hit: false });
  const P = WebGL2RenderingContext.prototype;
  for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
    const o = P[k];
    P[k] = function () { D.hit = true; return o.apply(this, arguments); };
  }
  const raf = window.requestAnimationFrame.bind(window);
  const tick = () => { if (D.hit) { D.frames++; D.hit = false; } raf(tick); };
  raf(tick);
})();`;

/** Counters the GL wrapper keeps per frame. */
export const FRAME_KEYS = ['draws', 'inst', 'tris', 'prims', 'fbBinds', 'segments', 'useProgram', 'programs', 'uniform', 'bufSub', 'bufSubBytes', 'bufData', 'bufDataBytes', 'texSub', 'texSubBytes', 'texImg', 'texImgBytes', 'bindTex', 'mips', 'clears', 'blits'];

/** 1. What a frame is made of: per-frame counters over `seconds`, and the passes of one frame. */
export async function frameRun({ url, view, skip, seconds, mode }) {
  const s = await open({ view, mode });
  try {
    await s.page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await waitReady(s.page);
    await sleep(skip * 1000);
    const t0 = await s.page.evaluate(() => performance.now());
    await s.page.evaluate(() => window.__glw.capturePasses());
    await sleep(seconds * 1000);
    const r = await s.page.evaluate(([t0, KEYS]) => {
      const fr = window.__glw.since(t0).filter((f) => f.draws > 0);
      const cols = {};
      for (const k of KEYS) cols[k] = fr.map((f) => f[k]);
      const last = fr[fr.length - 1] ?? {};
      return { n: fr.length, cols, dbw: last.dbw ?? 0, dbh: last.dbh ?? 0, dpr: devicePixelRatio, passes: window.__glw.passList(), live: window.__glw.live, programsLinked: window.__glw.programsCreated };
    }, [t0, FRAME_KEYS]);
    const per = {};
    for (const k of FRAME_KEYS) per[k] = stats(r.cols[k]);
    // Every counter identical in every frame is what the baseline saw; say when it is not.
    const steady = FRAME_KEYS.every((k) => per[k].min === per[k].max);
    return { frames: r.n, per, steady, dbw: r.dbw, dbh: r.dbh, dpr: r.dpr, passes: r.passes, live: r.live, programsLinked: r.programsLinked, renderer: await rendererInfo(s.page), errors: s.errors };
  } finally {
    await s.close();
  }
}

/** 4. GPU time per pass (a TIME_ELAPSED query from each draw-framebuffer bind to the next) and the
 *  frame interval. */
export async function gpuRun({ url, view, skip, seconds, vsyncOff, mode }) {
  const s = await open({ view, glcfg: { gpuTimer: true }, vsyncOff, mode });
  try {
    await s.page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await waitReady(s.page);
    await sleep(skip * 1000);
    const f0 = await s.page.evaluate(() => (window.__glw.gpuFrames.at(-1) || { frame: 0 }).frame);
    const ts0 = await s.page.evaluate(() => performance.now());
    await sleep(seconds * 1000);
    const r = await s.page.evaluate(([f0, ts0]) => {
      const g = window.__glw;
      const frames = g.gpuFrames.filter((f) => f.frame > f0);
      const win = g.since(ts0).filter((f) => f.draws > 0);
      const iv = [];
      for (let i = 1; i < win.length; i++) iv.push(win[i].ts - win[i - 1].ts);
      return { available: g.gpuAvailable, frames, iv };
    }, [f0, ts0]);
    // Keep complete frames only (the most common number of passes).
    const counts = {};
    for (const f of r.frames) counts[f.segs.length] = (counts[f.segs.length] || 0) + 1;
    const modeN = Number(Object.entries(counts).sort((p, q) => q[1] - p[1])[0]?.[0] ?? 0);
    const full = r.frames.filter((f) => f.segs.length === modeN);
    const totals = full.map((f) => f.segs.reduce((t, x) => t + x.ms, 0));
    const segs = [];
    for (let i = 0; i < modeN; i++) {
      const s0 = full[0].segs[i];
      segs.push({ i, label: s0.label, w: s0.w, h: s0.h, color: s0.color, draws: s0.draws, tris: Math.round(s0.tris), clears: s0.clears, blits: s0.blits, mips: s0.mips, ms: stats(full.map((f) => f.segs[i].ms)) });
    }
    return { timer: r.available, frames: full.length, dropped: r.frames.length - full.length, total: stats(totals), segs, interval: stats(r.iv), errors: s.errors };
  } finally {
    await s.close();
  }
}

/** 2, 3, 7. Frame pacing, main-thread time per frame (CDP Performance.getMetrics deltas), heap
 *  growth. No GL wrapper (it would add CPU time of its own). */
export async function cpuRun({ url, view, skip, seconds, rate, sound, enterSelector, mode }) {
  const s = await open({ view, gl: false, audio: sound, mode });
  try {
    // A light counter of frames drawn (display ticks in which any draw call ran), so a page that
    // caps its rate (60 on this 144 Hz display) is divided by the frames it drew, not by ticks.
    await s.context.addInitScript(DRAWN_COUNTER);
    await s.cdp.send('Performance.enable', { timeDomain: 'timeTicks' });
    await s.page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await waitReady(s.page);
    if (sound) await enter(s.page, enterSelector);
    if (rate !== 1) await s.cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await sleep(skip * 1000);
    await s.page.evaluate(() => {
      const rec = (window.__rec = { d: [], last: 0, n: 0 });
      const tick = (ts) => { if (rec.last) rec.d.push(ts - rec.last); rec.last = ts; rec.n++; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    const d0 = await s.page.evaluate(() => window.__drawn.frames);
    const m0 = await metrics(s.cdp);
    const heap = [];
    const tStart = Date.now();
    while (Date.now() - tStart < seconds * 1000) {
      const m = await metrics(s.cdp);
      heap.push([m.Timestamp, m.JSHeapUsedSize]);
      await sleep(100);
    }
    const m1 = await metrics(s.cdp);
    const r = await s.page.evaluate((d0) => ({ d: window.__rec.d, ticks: window.__rec.n, drawn: window.__drawn.frames - d0 }), d0);
    // Per frame means per frame drawn. The original draws on every display tick, so for it the two
    // counts agree (the design phase divided by ticks).
    const frames = r.drawn || r.ticks;
    const dt = m1.Timestamp - m0.Timestamp;
    const per1 = (k) => ((m1[k] - m0[k]) * 1000) / frames;
    let rise = 0;
    for (let i = 1; i < heap.length; i++) { const d = heap[i][1] - heap[i - 1][1]; if (d > 0) rise += d; }
    const span = heap.length > 1 ? heap.at(-1)[0] - heap[0][0] : 1;
    return {
      rate, frames, ticks: r.ticks, seconds: dt, fps: frames / dt, raf: stats(r.d),
      taskMs: per1('TaskDuration'), scriptMs: per1('ScriptDuration'), layoutMs: per1('LayoutDuration'), styleMs: per1('RecalcStyleDuration'),
      taskMsPerSecond: ((m1.TaskDuration - m0.TaskDuration) * 1000) / dt,
      heap: { startMB: heap[0][1] / 1e6, endMB: heap.at(-1)[1] / 1e6, riseMBps: rise / 1e6 / span, netMBps: (heap.at(-1)[1] - heap[0][1]) / 1e6 / span },
      errors: s.errors,
    };
  } finally {
    await s.close();
  }
}

/** 8. Start-up: from navigation to the first draw, the first draw to the canvas and the page's
 *  ready flag; bytes transferred (none from file://). Cold caches (a fresh browser per run). */
export async function startupRun({ url, view, rate, mode }) {
  const s = await open({ view, mode });
  try {
    await s.context.addInitScript("(() => { for (const k of ['__SC_READY', '__READY']) { let v; Object.defineProperty(window, k, { configurable: true, get() { return v; }, set(x) { if (x && window.__readyAt === undefined) window.__readyAt = performance.now(); v = x; } }); } })();");
    let bytes = 0, files = 0;
    s.cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; files++; });
    await s.cdp.send('Network.enable');
    await s.cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    if (rate !== 1) await s.cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await s.page.goto(url, { waitUntil: 'load', timeout: 120000 });
    await waitReady(s.page, 300000);
    await sleep(1000);
    const r = await s.page.evaluate(() => {
      const g = window.__glw;
      return { firstDrawMs: g.firstDrawMs, firstCanvasDrawMs: g.firstDrawCanvasMs, readyMs: window.__readyAt ?? null, programsLinked: g.programsCreated, shadersCompiled: g.shadersCompiled };
    });
    return { rate, ...r, transferKB: bytes / 1024, files, errors: s.errors };
  } finally {
    await s.close();
  }
}

/** 6. Audio: start the sound with a real click, then per station nodes created per second (the
 *  wrapped create* methods), nodes alive (CDP WebAudio events), the audio thread's render capacity,
 *  and the heavy nodes made. `stationKey` is pressed between stations. */
export async function audioRun({ url, view, warm, seconds, stations, stationKey, enterSelector, mode }) {
  const s = await open({ view, gl: false, audio: true, mode });
  const out = { stations: [] };
  try {
    const live = new Map();
    let contextId = null;
    let created = 0;
    s.cdp.on('WebAudio.contextCreated', (e) => { contextId ??= e.context.contextId; });
    s.cdp.on('WebAudio.audioNodeCreated', (e) => { created++; live.set(e.node.nodeId, e.node.nodeType); });
    s.cdp.on('WebAudio.audioNodeWillBeDestroyed', (e) => { live.delete(e.nodeId); });
    await s.cdp.send('WebAudio.enable');
    await s.page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await waitReady(s.page);
    await enter(s.page, enterSelector);
    await sleep(1500);
    out.afterStart = await s.page.evaluate(() => window.__aw.report());
    for (let st = 0; st < stations; st++) {
      if (st > 0) await s.page.keyboard.press(stationKey);
      await sleep(warm * 1000);
      const t0 = await s.page.evaluate(() => performance.now());
      const c0 = created;
      const rt = [], liveSamples = [];
      const tEnd = Date.now() + seconds * 1000;
      while (Date.now() < tEnd) {
        if (contextId) { try { rt.push((await s.cdp.send('WebAudio.getRealtimeData', { contextId })).realtimeData); } catch { /* context gone */ } }
        liveSamples.push(live.size);
        await sleep(500);
      }
      const t1 = await s.page.evaluate(() => performance.now());
      const span = (t1 - t0) / 1000;
      const made = await s.page.evaluate(([a, b]) => window.__aw.createdBetween(a, b), [t0, t1]);
      out.stations.push({
        station: st, nodesPerSecond: made.total / span, perKind: Object.fromEntries(Object.entries(made.perKind).map(([k, v]) => [k, +(v / span).toFixed(1)])),
        cdpCreatedPerSecond: (created - c0) / span, liveNodes: stats(liveSamples), renderCapacity: stats(rt.map((x) => x.renderCapacity)),
      });
    }
    const rep = await s.page.evaluate(() => window.__aw.report());
    out.heavy = rep.heavy;
    out.contexts = rep.contexts;
    out.errors = s.errors;
    return out;
  } finally {
    await s.close();
  }
}

/** 5. Overdraw: every fragment shader rewritten to add 1 per fragment (opaque draws to red,
 *  blended to green) with additive blending forced; each pass of one frame read back. */
export async function overdrawRun({ url, view, skip, noDepth, mode }) {
  const s = await open({ view, glcfg: { overdraw: true, noDepth }, mode });
  try {
    await s.page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await waitReady(s.page);
    await sleep(skip * 1000);
    await s.page.evaluate(() => window.__glw.captureOverdraw());
    await s.page.waitForFunction(() => window.__glw.overdrawResult !== null, null, { timeout: 20000 });
    const segs = await s.page.evaluate(() => window.__glw.overdrawResult.map(({ png, ...rest }) => rest));
    return { segs, errors: s.errors };
  } finally {
    await s.close();
  }
}

/** Median and spread of a numeric field over runs; `warn` when the spread passes `limit` (0.1). */
export function across(runs, pick, limit = 0.1) {
  const s = spreadOf(runs.map(pick));
  return { ...s, warn: s.n > 1 && s.spreadRatio > limit };
}
