// Live checks of the radio (T11, plans/T11-audio.md 6 "Live"): the real engine and radio from
// file://, started by a real Playwright click (no autoplay flag). A fake navigator.audioSession
// records when its type is set, against when the AudioContext is constructed (R9, D-13).
//
//   node tests/audio/browser/live.mjs --engine chromium [--capacity 10] [--off FEAT_X]
import { parseArgs } from '../../../scripts/lib/browser.mjs';
import { launchEngine, fileUrl, watchConsole } from '../../../scripts/lib/browser.mjs';
import { makePage } from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
const engine = String(args.engine ?? 'chromium');
const off = (args.off ?? []).map(String);
const capacity = Number(args.capacity ?? 8);
const BPM = [105, 112, 84, 120, 78];
const page = await makePage('tests/audio/browser/live-page.js', off, 'live');
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === undefined ? '' : ': ' + detail}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await launchEngine(engine);
try {
  const p = await browser.newPage();
  const log = watchConsole(p);
  await p.addInitScript(() => {
    window.__order = [];
    Object.defineProperty(Navigator.prototype, 'audioSession', {
      configurable: true,
      get() { return { get type() { return 'auto'; }, set type(v) { window.__order.push('type=' + v); } }; },
    });
  });
  let cdp = null;
  const contexts = [];
  if (engine === 'chromium') {
    cdp = await p.context().newCDPSession(p);
    cdp.on('WebAudio.contextCreated', (e) => contexts.push(e.context.contextId));
    await cdp.send('WebAudio.enable');
  }
  await p.goto(fileUrl(page));
  await p.waitForFunction(() => window.__READY === true);
  const ev = (fn, a) => p.evaluate(fn, a);

  // Sampling inside the page: [ms, beats mod 64, beat mod 16, energy, ...radio clock] every 20 ms.
  const sample = (ms) => ev(async (ms) => {
    const out = [];
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      out.push([performance.now(), ...window.T.beat(), ...(window.__T11 ? window.__T11() : [])]);
      await new Promise((r) => setTimeout(r, 20));
    }
    return out;
  }, ms);
  /** Unwrapped beat from F's beats mod 64. */
  const unwrap = (rows) => { let k = 0, prev = rows[0][1]; return rows.map((r) => { if (r[1] < prev - 32) k += 64; prev = r[1]; return r[1] + k; }); };
  const slope = (rows) => { const b = unwrap(rows); return (b[b.length - 1] - b[0]) / ((rows[rows.length - 1][0] - rows[0][0]) / 60000); };

  // Never started: the loop clock at 105 bpm.
  const idle = await sample(1500);
  check('never started: the beat is the loop clock', Math.abs(slope(idle) - 105) < 1, `${slope(idle).toFixed(2)} bpm`);
  await ev(() => { window.T.station(0); window.T.mute(false); });
  check('before start, station and mute make no AudioContext', (await ev(() => window.__C.contexts)) === 0);

  // A real click.
  await p.mouse.click(200, 200);
  const ms = await ev(async () => {
    const t0 = window.__clicked;
    while (!window.__T11 || window.__T11()[4] !== 'running') {
      await new Promise((r) => setTimeout(r, 2));
      if (performance.now() - t0 > 3000) return -1;
    }
    return performance.now() - t0;
  });
  check('a real click reaches running within 400 ms', ms >= 0 && ms <= 400, `${ms.toFixed(1)} ms`);
  const order = await ev(() => window.__order);
  check('R9: audioSession.type = playback before the AudioContext is made', order.join(',') === 'type=playback,AudioContext', order.join(' then '));
  const built = await ev(() => ({ ...window.__C, kinds: { ...window.__C.kinds } }));
  console.log(`      nodes at start ${built.nodes} (${JSON.stringify(built.kinds)}), buffers ${built.buffers}, convolvers ${JSON.stringify(built.convolverSeconds)}`);

  if (ms >= 0) {
    // Ten seconds of beat against an independent clock, from the first beat on (the start time is
    // 0.15 s after the context is made; before it the beat is held at 0).
    await sleep(400);
    const rows = await sample(10000);
    const b = unwrap(rows);
    let backwards = 0;
    for (let i = 1; i < b.length; i++) if (b[i] < b[i - 1]) backwards++;
    const bpm = slope(rows);
    check('the beat rises at the station bpm', Math.abs(bpm - 105) < 0.05 * 105 / 100 + 0.05, `${bpm.toFixed(3)} bpm over 10 s (rows ${rows.length})`);
    check('the beat never runs backwards', backwards === 0, `${backwards} backward steps`);
    // F's beat against (currentTime - startTime) x bpm / 60 read in the same instant, in ms.
    const lag = rows.map((r) => { const ind = (r[6] - r[7]) * r[8] / 60; let d = (ind - r[1]) % 64; if (d < -32) d += 64; if (d > 32) d -= 64; return d * 60000 / r[8]; });
    const lat = rows[0][11] || 0;
    const bad = rows.filter((r, i) => { const ind = Math.floor((r[6] - r[7]) * r[8] / 60 - (lag[i] / 1000) * r[8] / 60 + 1e-6); return ((ind % 16) + 16) % 16 !== r[2]; }).length;
    check('F lags the audio clock by about one frame plus the output latency', Math.max(...lag) < 1000 / 60 + 50 + lat * 1000 && Math.min(...lag) > -50, `lag ${Math.min(...lag).toFixed(1)} to ${Math.max(...lag).toFixed(1)} ms, outputLatency ${(lat * 1000).toFixed(1)} ms`);
    check('.y is floor(beat) mod 16 of the same beat', bad === 0, `${bad} mismatches`);
    const en = [...new Set(rows.map((r) => r[3].toFixed(2)))];
    console.log(`      energy values seen: ${en.join(' ')}`);

    // Muted: volume 0, beat and scheduling go on.
    await ev(() => window.T.mute(true));
    await sleep(400);
    const m = await sample(1500);
    check('muted: volume 0, the beat and scheduling go on', m[m.length - 1][12] < 1e-4 && slope(m) > 100 && m[m.length - 1][13] > m[0][13], `volume ${m[m.length - 1][12].toExponential(1)}, ${slope(m).toFixed(1)} bpm, events +${m[m.length - 1][13] - m[0][13]}`);
    await ev(() => window.T.mute(false));

    // Five switches round the dial: no node, no buffer, the beat at the new bpm, the place kept.
    const before = await ev(() => [window.__C.nodes, window.__C.buffers, window.T.frames(), window.T.kicks()]);
    for (const st of [1, 2, 3, 4, 0]) {
      await ev((i) => window.T.station(i), st);
      await sleep(700);
      const r = await sample(1600);
      const ok = Math.abs(slope(r) - BPM[st]) < 1.5 && r[r.length - 1][8] === BPM[st];
      check(`switch to ${st}: the beat continues at ${BPM[st]} bpm`, ok, `${slope(r).toFixed(2)} bpm, radio bpm ${r[r.length - 1][8]}`);
    }
    const after = await ev(() => [window.__C.nodes, window.__C.buffers, window.T.frames(), window.T.kicks()]);
    check('five switches make no node but the kicks (2 each) and no buffer; frames keep coming', after[0] - before[0] === 2 * (after[3] - before[3]) && after[1] === before[1] && after[2] > before[2] + 100, `nodes +${after[0] - before[0]} for ${after[3] - before[3]} kicks, buffers +${after[1] - before[1]}, frames +${after[2] - before[2]}`);

    // Hidden: suspended within 200 ms, no automation for 3 s; shown: no burst.
    const hid = await ev(async () => {
      window.T.hidden(true);
      const t0 = performance.now();
      while (window.__T11()[4] !== 'suspended' && performance.now() - t0 < 2000) await new Promise((r) => setTimeout(r, 5));
      const ms = performance.now() - t0;
      const c0 = window.__C.calls;
      await new Promise((r) => setTimeout(r, 3000));
      return [ms, window.__C.calls - c0, window.__T11()[4]];
    });
    check('hidden: suspended within 200 ms and nothing scheduled for 3 s', hid[0] <= 200 && hid[1] === 0, `${hid[0].toFixed(0)} ms, ${hid[1]} automation calls, state ${hid[2]}`);
    const shown = await ev(async () => {
      const e0 = window.__T11()[7];
      window.T.hidden(false);
      await new Promise((r) => setTimeout(r, 100));
      const first = window.__T11()[7] - e0;
      const e1 = window.__T11()[7];
      await new Promise((r) => setTimeout(r, 3000));
      return [first, (window.__T11()[7] - e1) / 30, window.__T11()[4]];
    });
    check('shown: the first 100 ms schedule no more than twice a normal 100 ms', shown[0] <= 2 * shown[1] + 2, `${shown[0]} events, normal ${shown[1].toFixed(1)} per 100 ms, state ${shown[2]}`);

    // The audio thread's load (Chromium, CDP), per station.
    if (cdp && contexts.length) {
      for (const st of [0, 1, 2, 3, 4]) {
        await ev((i) => window.T.station(i), st);
        await sleep(1500);
        const caps = [];
        for (let i = 0; i < capacity * 5; i++) {
          try { caps.push((await cdp.send('WebAudio.getRealtimeData', { contextId: contexts[0] })).realtimeData.renderCapacity); } catch { /* not yet */ }
          await sleep(200);
        }
        caps.sort((x, y) => x - y);
        console.log(`      render capacity, station ${st}: p50 ${caps[caps.length >> 1]?.toFixed(3)}, max ${caps[caps.length - 1]?.toFixed(3)} (${caps.length} samples)`);
      }
    }
  }
  check('no console error or warning', log.errors.length === 0 && log.warnings.length === 0, [...log.errors, ...log.warnings].slice(0, 3).join(' | '));
} finally {
  await browser.close();
}
console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
process.exit(results.every(Boolean) ? 0 : 1);
