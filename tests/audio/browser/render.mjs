// Offline renders of the radio (T11, plans/T11-audio.md 6 "Sound"), in a real browser.
//
//   node tests/audio/browser/render.mjs --station all --start 0 --bars 64      levels, clicks, NaN
//   node tests/audio/browser/render.mjs --stems --station 0 --start 24 --bars 8 each part soloed
//   node tests/audio/browser/render.mjs --timing --station all                  kick grid and tempo
//   node tests/audio/browser/render.mjs --selftest                              the click detector can fail
//   node tests/audio/browser/render.mjs --probe --engine firefox                M1 engine probe
//   node tests/audio/browser/render.mjs --score --station all                   shots/T11/score-<station>.txt
//   node tests/audio/browser/render.mjs --wav 60 --station all                  shots/T11/<station>.wav
//   options: --engine chromium|firefox|webkit, --seed n, --rate hz, --off FEAT_X (repeatable)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../../../scripts/lib/bundle.mjs';
import { parseArgs } from '../../../scripts/lib/browser.mjs';
import { makePage, STATION_NAMES, withPage } from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
const off = (args.off ?? []).map(String);
const engine = String(args.engine ?? 'chromium');
const seed = Number(args.seed ?? 1984);
const start = Number(args.start ?? 0);
const bars = Number(args.bars ?? 16);
const rate = Number(args.rate ?? 48000);
const n = off.includes('FEAT_STATIONS5') ? 3 : 5;
const stations = args.station === undefined || args.station === 'all' ? [...Array(n).keys()] : String(args.station).split(',').map(Number);
const shots = join(ROOT, 'shots', 'T11');
mkdirSync(shots, { recursive: true });

const page = await makePage('tests/audio/browser/page.js', off);
let failed = false;
await withPage(engine, page, async (p, log) => {
  const run = (fn, o) => p.evaluate(([f, x]) => window.T11[f](x), [fn, o]);
  console.log(`engine ${engine}${off.length ? ', off ' + off.join(' ') : ''}, seed ${seed}`);
  if (args.probe) {
    const r = await run('probe', {});
    for (const [k, v] of Object.entries(r)) console.log(`probe ${k.padEnd(11)} ${JSON.stringify(v)}`);
  } else if (args.score) {
    for (const st of stations) {
      const text = await run('score', { station: st, seed, start, bars: args.bars ? bars : 256 });
      writeFileSync(join(shots, `score-${STATION_NAMES[st]}.txt`), text + '\n');
      console.log(`score ${STATION_NAMES[st]}: ${text.split('\n').length} lines -> shots/T11/score-${STATION_NAMES[st]}.txt`);
    }
  } else if (args.selftest) {
    for (const [part, mask] of [['pad', 1 << 9], ['bass', 1 << 8], ['lead', 1 << 11], ['arp', 1 << 10]]) {
      const r = await run('render', { station: 0, seed, start: 24, bars: 4, rate, mask, selftest: 2.0, clicks: false });
      console.log(`self-test ${part.padEnd(5)} ${JSON.stringify(r.selftest)}`);
      if (Object.values(r.selftest).some((v) => v === 'MISSED')) console.log('  (a MISSED cut shows where the detector stops seeing)');
    }
  } else if (args.timing) {
    for (const st of stations) {
      const r = await run('render', { station: st, seed, start, bars, rate, mask: 1, onsets: true, clicks: false });
      // Each onset found in the audio against the time its kick was scheduled (swing included);
      // the tempo from a least-squares line of onset against scheduled time.
      const k = r.onsets.map((t) => r.kickTimes.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), Infinity));
      const res = r.onsets.map((t, i) => (t - k[i]) * 1000);
      const mean = res.reduce((a, b) => a + b, 0) / res.length;
      const spread = Math.max(...res.map((x) => Math.abs(x - mean)));
      const mk = k.reduce((a, b) => a + b, 0) / k.length, mt = r.onsets.reduce((a, b) => a + b, 0) / k.length;
      let num = 0, den = 0;
      for (let i = 0; i < k.length; i++) { num += (k[i] - mk) * (r.onsets[i] - mt); den += (k[i] - mk) ** 2; }
      const bpm = 60 / r.spb / (num / den);
      const table = 60 / r.spb;
      console.log(`timing ${STATION_NAMES[st].padEnd(9)} kicks found ${r.onsets.length} of ${r.kicksScheduled}, offset ${mean.toFixed(3)} ms, spread +-${spread.toFixed(3)} ms, tempo ${bpm.toFixed(4)} bpm (table ${table.toFixed(0)})`);
      if (spread > 0.5 || r.onsets.length !== r.kicksScheduled || Math.abs(bpm - table) > 0.01) failed = true;
    }
  } else if (args.stems) {
    const parts = [['kick', 1], ['snare', 2], ['hats', 12], ['toms+crash+riser', 16 + 32 + 64], ['bass', 256], ['pad', 512], ['arp', 1024], ['lead', 2048], ['whoosh', 128], ['bed', 4096]];
    for (const st of stations) {
      console.log(`stems ${STATION_NAMES[st]}, bars ${start}..${start + bars - 1} (peak dB, rms dB, clicks, share above 150 Hz)`);
      for (const [part, mask] of parts) {
        const r = await run('render', { station: st, seed, start, bars, rate, mask });
        const s = r.stats;
        console.log(`  ${part.padEnd(17)} ${String(s.peakDb).padStart(7)} ${String(s.rmsDb).padStart(7)} ${String(s.clicks).padStart(3)} ${s.above150}${s.clicks ? '  ' + JSON.stringify(s.worst.slice(0, 2)) : ''}`);
      }
    }
  } else {
    for (const st of stations) {
      const r = await run('render', { station: st, seed, start, bars, rate, wav: Number(args.wav ?? 0) });
      const s = r.stats;
      console.log(`${STATION_NAMES[st].padEnd(9)} bars ${start}-${start + bars - 1}: peak ${s.peakDb} dBFS, rms ${s.rmsDb} dBFS, clicks ${s.clicks}, maxJump ${s.maxJump}, NaN ${s.nan}, >150 Hz ${s.above150}, render ${r.renderMs} ms (suspend ${r.suspend})`);
      console.log(`          nodes built ${r.built.nodes} (osc ${r.oscillators}), after build ${r.nodesAfterBuild} (${(r.nodesAfterBuild / (bars * 4 * r.spb)).toFixed(2)}/s; kicks ${r.kicksScheduled}, 2 nodes each); automation ${r.callsPerSecond}/s; convolvers ${JSON.stringify(r.convolvers)}`);
      console.log(`          rms per bar ${s.barRms.join(' ')}`);
      if (s.clicks) console.log(`          clicks ${JSON.stringify(s.worst)}`);
      if (r.wav) {
        writeFileSync(join(shots, `${STATION_NAMES[st]}.wav`), Buffer.from(r.wav, 'base64'));
        console.log(`          wrote shots/T11/${STATION_NAMES[st]}.wav`);
      }
      if (s.peakDb > -6 || s.nan || s.clicks || r.nodesAfterBuild !== 2 * r.kicksScheduled) failed = true;
    }
  }
  if (log.errors.length) { console.log('page errors:', log.errors.slice(0, 5)); failed = true; }
});
process.exit(failed ? 1 : 0);
