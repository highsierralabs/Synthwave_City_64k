// Owner: T01 (ported unchanged from the design phase's .tmp/perf-baseline/audiowrap.js). Test-only.
// Generic Web Audio instrumentation: counts every node made through a context's create* methods or
// a node constructor, and records the heavy ones (convolvers with buffer length, delays, compressors,
// wave shapers). Source nodes are tracked from start() to ended so a "playing" count is known.
(() => {
  if (window.__aw) return;
  const A = { contexts: [], created: [], counts: {}, heavy: [], playing: 0, maxPlaying: 0, started: 0, ended: 0, t0: performance.now() };
  const BAC = window.BaseAudioContext && BaseAudioContext.prototype;
  if (!BAC) { window.__aw = A; return; }
  const note = (kind, node) => {
    A.counts[kind] = (A.counts[kind] || 0) + 1;
    A.created.push([performance.now(), kind]);
    if (A.created.length > 200000) A.created.splice(0, 100000);
    if (kind === 'Delay') A.heavy.push({ kind, maxDelay: node.delayTime && node.delayTime.maxValue });
    if (kind === 'DynamicsCompressor') A.heavy.push({ kind });
    if (kind === 'WaveShaper') A.heavy.push({ kind, ref: node });
    if (kind === 'Convolver') A.heavy.push({ kind, ref: node });
    if (kind === 'IIRFilter' || kind === 'Analyser' || kind === 'ScriptProcessor' || kind === 'Panner') A.heavy.push({ kind });
    if (/BufferSource|Oscillator|ConstantSource/.test(kind)) {
      const st = node.start;
      node.start = function () {
        A.started++; A.playing++; A.maxPlaying = Math.max(A.maxPlaying, A.playing);
        node.addEventListener('ended', () => { A.ended++; A.playing--; }, { once: true });
        return st.apply(node, arguments);
      };
    }
  };
  for (const k of Object.getOwnPropertyNames(BAC)) {
    if (!/^create/.test(k) || k === 'createBuffer' || k === 'createPeriodicWave') continue;
    const d = Object.getOwnPropertyDescriptor(BAC, k);
    if (!d || typeof d.value !== 'function') continue;
    const o = d.value;
    const kind = k.slice(6);
    Object.defineProperty(BAC, k, { value: function () { const n = o.apply(this, arguments); note(kind, n); return n; }, configurable: true, writable: true });
  }
  // Constructor form (new GainNode(ctx)) as well.
  for (const name of Object.getOwnPropertyNames(window)) {
    if (!/Node$/.test(name) || name === 'AudioNode' || name === 'Node') continue;
    const C = window[name];
    if (typeof C !== 'function' || !C.prototype || !(C.prototype instanceof AudioNode)) continue;
    const kind = name.replace(/Node$/, '');
    const W = function (...args) { const n = new C(...args); note(kind, n); return n; };
    W.prototype = C.prototype;
    try { window[name] = W; } catch { /* read-only */ }
  }
  const AC = window.AudioContext;
  if (AC) {
    window.AudioContext = function (...args) { const c = new AC(...args); A.contexts.push(c); return c; };
    window.AudioContext.prototype = AC.prototype;
  }
  A.report = () => {
    const heavy = A.heavy.map((h) => {
      if (h.kind === 'Convolver') {
        const b = h.ref.buffer;
        return { kind: 'Convolver', channels: b ? b.numberOfChannels : null, length: b ? b.length : null, seconds: b ? b.duration : null, normalize: h.ref.normalize };
      }
      if (h.kind === 'WaveShaper') return { kind: 'WaveShaper', curve: h.ref.curve ? h.ref.curve.length : null, oversample: h.ref.oversample };
      return h;
    });
    const ctx = A.contexts.map((c) => ({
      state: c.state, sampleRate: c.sampleRate, baseLatency: c.baseLatency, outputLatency: c.outputLatency,
      renderCapacity: 'renderCapacity' in c ? 'present' : 'absent',
    }));
    return { counts: A.counts, heavy, contexts: ctx, playing: A.playing, maxPlaying: A.maxPlaying, started: A.started, ended: A.ended };
  };
  /** Nodes created per kind in the window [t0, t1] of performance.now(). */
  A.createdBetween = (t0, t1) => {
    const out = {};
    let n = 0;
    for (const [t, k] of A.created) if (t >= t0 && t <= t1) { out[k] = (out[k] || 0) + 1; n++; }
    return { total: n, perKind: out };
  };
  window.__aw = A;
})();
