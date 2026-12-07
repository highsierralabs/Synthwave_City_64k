// Test page for T11, bundled by render.mjs and cost.mjs (DEV true, feature switches as asked):
// offline renders of the real synth and generator, the engine probe of M1, and the score.
import './count.js';
import { begin, build, EMITTED, out, pump, seek, select, setMask } from '../../../src/audio/synth.ts';
import { bar, bpm, count, EV, info, setStation } from '../../../src/audio/song.ts';
import { onsets, selfTest, stats, wavBase64 } from './analyse.js';

const LEAD = 0.1;

/** Renders `bars` bars of station `st` from bar `start` (city seed `seed`) at `rate` Hz, the
 *  out gain at 0.49 so the output is the signal before the volume stage. */
async function renderBuffer({ station: st = 0, seed = 1984, start = 0, bars = 16, rate = 48000, mask = -1, tail = 1.5 }) {
  setStation(st, seed);
  const spb = 60 / bpm;
  const seconds = LEAD + bars * 4 * spb + tail;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  window.__C.reset();
  setMask(mask);
  EMITTED.length = 0;
  build(ctx);
  const built = { nodes: window.__C.nodes, kinds: { ...window.__C.kinds }, calls: window.__C.calls };
  select(st, seed);
  begin(LEAD - start * 4 * spb);
  seek(LEAD);
  out.gain.value = 0.49;
  const tEnd = LEAD + bars * 4 * spb;
  const step = (t) => pump(Math.min(t + 0.2, tEnd));
  let suspend = true;
  step(0);
  try {
    for (let t = 0.1; t < tEnd + 0.2; t += 0.1) {
      const at = t;
      ctx.suspend(at).then(() => { step(ctx.currentTime); ctx.resume(); });
    }
  } catch {
    suspend = false;
    pump(tEnd);
  }
  const w = performance.now();
  const buffer = await ctx.startRendering();
  const renderMs = performance.now() - w;
  const C = window.__C;
  return {
    buffer, spb, seconds,
    info: {
      renderMs: Math.round(renderMs), suspend, built,
      nodesAfterBuild: C.nodes - built.nodes, callsAfterBuild: C.calls - built.calls,
      callsPerSecond: Math.round((C.calls - built.calls) / (bars * 4 * spb)),
      oscillators: built.kinds.Oscillator || 0, convolvers: C.convolverSeconds, constantSources: built.kinds.ConstantSource || 0,
    },
  };
}

/** Full analysis of one render; wav > 0 adds that many seconds of WAV (base64). */
async function render(o) {
  const { buffer, spb, info: i } = await renderBuffer(o);
  const r = { ...i, stats: stats(buffer, { from: LEAD, barSeconds: 4 * spb, bars: o.bars ?? 16, clicks: o.clicks !== false }) };
  if (o.onsets) r.onsets = onsets(buffer).map((t) => t - LEAD);
  r.kicksScheduled = EMITTED.filter((v, i) => i % 3 === 1 && v === 0).length;
  r.kickTimes = EMITTED.filter((v, i) => i % 3 === 0 && EMITTED[i + 1] === 0).map((t) => t - LEAD);
  if (o.wav) r.wav = wavBase64(buffer, LEAD, o.wav);
  if (o.selftest) r.selftest = selfTest(buffer.getChannelData(0), buffer.sampleRate, o.selftest);
  r.spb = spb;
  return r;
}

const NAMES = ['kick', 'snare', 'hat', 'open', 'tom', 'crash', 'riser', 'whoosh', 'bass', 'pad', 'arp', 'lead'];
const KINDS = ['intro', 'verse', 'chorus', 'break'];
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const name = (m) => NOTE[m % 12] + (Math.floor(m / 12) - 1);

/** The score: one line per bar (section, key, chord root, energy, counts per voice, lead notes). */
function score({ station: st = 0, seed = 1984, start = 0, bars = 256 }) {
  setStation(st, seed);
  const lines = [];
  for (let n = start; n < start + bars; n++) {
    const e = bar(n);
    const [kind, variant, b, tonic, transpose, m] = info();
    const per = {};
    const lead = [];
    let pad = [];
    for (let i = 0; i < count; i++) {
      const v = EV[i * 8];
      per[NAMES[v]] = (per[NAMES[v]] || 0) + 1;
      if (v === 11) lead.push(EV[i * 8 + 1] + ':' + name(EV[i * 8 + 3]));
      if (v === 9) pad.push(name(EV[i * 8 + 3]));
    }
    if (!b) lines.push(`== movement ${m} section ${KINDS[kind]}${variant} key ${NOTE[tonic]}${transpose ? ' +' + transpose : ''}`);
    lines.push(`${String(n).padStart(4)} ${KINDS[kind]}${variant}.${b} e${e.toFixed(2)} ${Object.entries(per).map(([k, c]) => k + c).join(' ')}${pad.length ? ' pad[' + pad.join(' ') + ']' : ''}${lead.length ? ' lead[' + lead.join(' ') + ']' : ''}`);
  }
  return lines.join('\n');
}

/** M1 probe of the engine's automation: a hush in a tail, events inserted out of time order, a
 *  retrigger over a tail. Each renders one oscillator through one gain and reports clicks and the
 *  level where something must (or must not) sound. */
async function probe() {
  const sr = 48000;
  const run = async (fn) => {
    const ctx = new OfflineAudioContext(1, sr * 1.6, sr);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0;
    o.frequency.value = 220;
    o.connect(g).connect(ctx.destination);
    o.start();
    fn(g.gain, o.frequency);
    const b = await ctx.startRendering();
    const d = b.getChannelData(0);
    const level = (a, z) => { let p = 0; for (let i = Math.floor(a * sr); i < z * sr; i++) p = Math.max(p, Math.abs(d[i])); return Math.round(p * 1000) / 1000; };
    const { findClicks } = await import('./analyse.js');
    return { clicks: findClicks(d, sr).length, level, d };
  };
  const out = {};
  // A: a note with a long release, hushed at 0.7 s in the middle of the tail.
  let r = await run((g) => {
    g.setTargetAtTime(0.5, 0.1, 0.005);
    g.setTargetAtTime(0, 0.5, 0.4);
    g.cancelScheduledValues(0.7);
    g.setTargetAtTime(0, 0.7, 0.012);
  });
  out.hush = { clicks: r.clicks, before: r.level(0.6, 0.69), after: r.level(0.9, 1.5) };
  // B: a later note scheduled first, then an earlier one inserted before it.
  r = await run((g) => {
    g.setTargetAtTime(0.5, 1.0, 0.005);
    g.setTargetAtTime(0, 1.2, 0.05);
    g.setTargetAtTime(0.5, 0.4, 0.005);
    g.setTargetAtTime(0, 0.6, 0.05);
  });
  out.outOfOrder = { clicks: r.clicks, first: r.level(0.45, 0.55), second: r.level(1.05, 1.15), between: r.level(0.85, 0.95) };
  // C: a retrigger with a new pitch over a sounding tail (cancel at the new start).
  r = await run((g, f) => {
    g.setTargetAtTime(0.5, 0.1, 0.005);
    g.setTargetAtTime(0, 0.3, 0.3);
    g.cancelScheduledValues(0.45);
    g.setTargetAtTime(0.5, 0.45, 0.003);
    g.setTargetAtTime(0, 0.8, 0.05);
    f.setTargetAtTime(330, 0.45, 0.0005);
  });
  out.retrigger = { clicks: r.clicks, tail: r.level(0.4, 0.449), second: r.level(0.5, 0.75), end: r.level(1.2, 1.5) };
  // D: a time constant of 0.0005 s and a jump of the cutoff under sound.
  r = await run((g, f) => {
    g.setTargetAtTime(0.4, 0.1, 0.0005);
    f.setTargetAtTime(440, 0.5, 0.0005);
    g.setTargetAtTime(0, 1.0, 0.0005);
  });
  out.fastTc = { clicks: r.clicks, on: r.level(0.2, 0.9), off: r.level(1.1, 1.5) };
  return out;
}

window.T11 = { render, score, probe };
window.__READY = true;
