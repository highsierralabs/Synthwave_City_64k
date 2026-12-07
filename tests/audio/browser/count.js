// Counts every audio node made through a context's create* methods and every AudioParam automation
// call, from the moment this module runs (import it first). After .tmp/perf-baseline/audiowrap.js.
const C = { nodes: 0, kinds: {}, calls: 0, buffers: 0, contexts: 0, convolverSeconds: [], log: null };
window.__C = C;
C.reset = () => { C.nodes = 0; C.kinds = {}; C.calls = 0; C.buffers = 0; C.convolverSeconds = []; };
const BAC = BaseAudioContext.prototype;
for (const k of Object.getOwnPropertyNames(BAC)) {
  if (!/^create/.test(k) || k === 'createPeriodicWave') continue;
  const d = Object.getOwnPropertyDescriptor(BAC, k);
  if (!d || typeof d.value !== 'function') continue;
  const o = d.value;
  const kind = k.slice(6);
  Object.defineProperty(BAC, k, {
    configurable: true, writable: true,
    value: function (...a) {
      const n = o.apply(this, a);
      if (kind === 'Buffer') C.buffers++;
      else {
        C.nodes++;
        C.kinds[kind] = (C.kinds[kind] || 0) + 1;
        if (C.log) C.log.push([performance.now(), kind]);
      }
      return n;
    },
  });
}
const conv = Object.getOwnPropertyDescriptor(ConvolverNode.prototype, 'buffer');
Object.defineProperty(ConvolverNode.prototype, 'buffer', {
  configurable: true, get: conv.get,
  set(b) { if (b) C.convolverSeconds.push([b.numberOfChannels, b.duration]); conv.set.call(this, b); },
});
for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime']) {
  const o = AudioParam.prototype[m];
  if (!o) continue;
  AudioParam.prototype[m] = function (...a) { C.calls++; return o.apply(this, a); };
}
if (window.AudioContext) {
  const AC = window.AudioContext;
  window.AudioContext = function (...a) { C.contexts++; if (window.__order) window.__order.push('AudioContext'); return new AC(...a); };
  window.AudioContext.prototype = AC.prototype;
}
