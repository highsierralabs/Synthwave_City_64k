// Signal checks for rendered audio, run inside the test page (T11). The click detector is the
// original's (Synthwave_City plans/T10-audio.md A5, shots/T10/harness.js): a sample-to-sample jump
// or a kink (second difference) that is large and stands out from everything within 30 ms.

const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
export const db = (v) => (v > 0 ? round(20 * Math.log10(v), 2) : -999);

function findOutliers(data, sr, order, absolute, ratio) {
  const found = [];
  const span = Math.floor(0.03 * sr), guard = 12;
  const diff = order === 1 ? (n) => Math.abs(data[n] - data[n - 1]) : (n) => Math.abs(data[n] - 2 * data[n - 1] + data[n - 2]);
  let last = -1e9;
  for (let n = span + 2; n < data.length - span; n++) {
    const a = diff(n);
    if (a < absolute) continue;
    let around = 0;
    const limit = a / ratio;
    for (let k = guard; k <= span && around < limit; k++) {
      const p = diff(n - k), q = diff(n + k);
      if (p > around) around = p;
      if (q > around) around = q;
    }
    if (around < limit) {
      if (n - last > 0.005 * sr) found.push({ t: round(n / sr, 4), jump: round(a, 4), around: round(around, 5), order });
      last = n;
    }
  }
  return found;
}

export function findClicks(data, sr) {
  const jumps = findOutliers(data, sr, 1, 0.012, 2.5);
  const kinks = findOutliers(data, sr, 2, 0.01, 2.5).filter((k) => !jumps.some((j) => Math.abs(j.t - k.t) < 0.005));
  return [...jumps, ...kinks].sort((x, y) => y.jump - x.jump);
}

/** Share of energy above `hz` (second-order Butterworth high-pass), 0..1. */
export function shareAbove(data, sr, hz) {
  const w = Math.tan(Math.PI * hz / sr), k = 1 / (1 + Math.SQRT2 * w + w * w);
  const b0 = k, b1 = -2 * k, b2 = k, a1 = 2 * (w * w - 1) * k, a2 = (1 - Math.SQRT2 * w + w * w) * k;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, hi = 0, all = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    hi += y * y; all += x * x;
  }
  return all > 0 ? round(hi / all, 3) : 0;
}

/** Levels, clicks, NaN and per-bar RMS of a rendered stereo buffer. `from` skips the lead-in. */
export function stats(buffer, { from = 0, barSeconds = 0, bars = 0, clicks = true } = {}) {
  const sr = buffer.sampleRate;
  const L = buffer.getChannelData(0), R = buffer.getChannelData(1);
  let peak = 0, sq = 0, nan = 0, maxJump = 0, n = 0;
  const a = Math.floor(from * sr);
  for (let i = a; i < L.length; i++) {
    const l = L[i], r = R[i];
    if (Number.isNaN(l) || Number.isNaN(r)) { nan++; continue; }
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    sq += l * l + r * r; n += 2;
    if (i > a) maxJump = Math.max(maxJump, Math.abs(l - L[i - 1]), Math.abs(r - R[i - 1]));
  }
  const out = { peakDb: db(peak), rmsDb: db(Math.sqrt(sq / Math.max(1, n))), nan, maxJump: round(maxJump, 4) };
  if (clicks) {
    const c = [...findClicks(L, sr), ...findClicks(R, sr)].sort((x, y) => y.jump - x.jump);
    out.clicks = c.length;
    out.worst = c.slice(0, 4);
  }
  const mono = new Float32Array(L.length - a);
  for (let i = 0; i < mono.length; i++) mono[i] = 0.5 * (L[a + i] + R[a + i]);
  out.above150 = shareAbove(mono, sr, 150);
  if (barSeconds) {
    out.barRms = [];
    for (let b = 0; b < bars; b++) {
      const s = Math.floor((from + b * barSeconds) * sr), e = Math.min(L.length, Math.floor((from + (b + 1) * barSeconds) * sr));
      let q = 0;
      for (let i = s; i < e; i++) q += L[i] * L[i] + R[i] * R[i];
      out.barRms.push(Math.round(db(Math.sqrt(q / Math.max(1, 2 * (e - s))))));
    }
  }
  return out;
}

/** Self-test: cut channel 0 dead at `fraction` of its local peak near `at` s; is the cut seen? */
export function selfTest(data, sr, at) {
  const row = { clean: findClicks(data, sr).length };
  const i0 = Math.floor(at * sr);
  let peak = 0;
  for (let i = i0; i < i0 + 2000; i++) peak = Math.max(peak, Math.abs(data[i]));
  for (const fraction of [0.8, 0.4, 0.2, 0.1]) {
    const d = data.slice();
    let cut = i0;
    while (Math.abs(d[cut]) < fraction * peak && cut < d.length - 1) cut++;
    for (let i = cut + 1; i < d.length; i++) d[i] = 0;
    row['cut' + fraction] = findClicks(d, sr).length > 0 ? 'seen' : 'MISSED';
  }
  return row;
}

/** Kick onsets of a kick-only render: times where the signal rises past 10 % of its peak after
 *  80 ms under 2 %. Returns onset times in seconds. */
export function onsets(buffer) {
  const sr = buffer.sampleRate, L = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]));
  const out = [];
  let quiet = 0;
  for (let i = 0; i < L.length; i++) {
    const v = Math.abs(L[i]);
    if (v < 0.02 * peak) quiet++;
    else {
      if (v > 0.1 * peak && quiet > 0.08 * sr) {
        // Refine against this kick's own peak: the first sample past 20 % of it (from where the
        // signal left the 2 % floor), so the onset does not move with the velocity.
        let local = 0;
        for (let k = i; k < i + 0.03 * sr && k < L.length; k++) local = Math.max(local, Math.abs(L[k]));
        let s = i;
        while (s > 0 && Math.abs(L[s - 1]) >= 0.02 * peak) s--;
        while (Math.abs(L[s]) < 0.2 * local) s++;
        out.push(s / sr);
      }
      if (v > 0.1 * peak) quiet = 0;
    }
  }
  return out;
}

/** 16-bit stereo WAV of the buffer from `from` for `seconds`, base64. */
export function wavBase64(buffer, from, seconds) {
  const sr = buffer.sampleRate, L = buffer.getChannelData(0), R = buffer.getChannelData(1);
  const a = Math.floor(from * sr), n = Math.min(L.length - a, Math.floor(seconds * sr));
  const bytes = new Uint8Array(44 + n * 4), v = new DataView(bytes.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true);
  v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[a + i])) * 32767, true);
    v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[a + i])) * 32767, true);
  }
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
