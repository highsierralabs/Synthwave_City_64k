// npm run measure: what a page costs per frame, with the same tool for the original and this build
// (R6). Owner: T01. Read tools/ref/README.md for what the numbers mean and do not mean.
//
//   npm run measure -- --original [options]            the original's production build (scratch
//                                                       copy, served on 127.0.0.1:5231..5239)
//   npm run measure -- --file dist/synthwave-city-64k.html [options]   a page from disk (file://)
//   npm run measure -- --url "http://...?q={q}" [options]              any page
//
//   --view P|D|S|T|Q|U  P = 448 x 998 at ratio 3 with touch (the phone), D = 1920 x 1080 (default P)
//   --q low|medium|high tier (default medium); fills {q} (name) and {qn} (0, 1, 2) in the query
//   --query "..."       the query for --original and --file (default "q={q}&autostart=1")
//   --runs n            runs of each timed case (default 3)
//   --seconds n         measured window of each run (default 10)   --skip n  seconds first (default 5)
//   --cpu n             also measure the main thread with the CPU slowed n times (CDP)
//   --vsync-off         GPU timings with vsync off as well as on
//   --only a,b          parts: frame, gpu, cpu, startup, audio, overdraw
//                       (default frame,gpu,cpu,startup; audio and overdraw only when named)
//   --audio-seconds n   --stations n  --station-key KeyR  --enter "#enter"   (audio part)
//   --json out.json     write every number (default .tmp/ref/measure-<time>.json)
//
// Counts (draws, instances, triangles, passes) do not depend on timing and are exact. Timings
// depend on what else the machine is doing: every timing is the median over runs with its range,
// and a WARNING is printed when the runs of a case disagree by more than a tenth. Only quote a
// timing from an idle machine.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileUrl, isHardware, isMain, parseArgs } from '../../scripts/lib/browser.mjs';
import { COPY_DIST, REF_DIR, fmtSpread, requireCopy, startServer, tierIndex, tierName } from './lib.mjs';
import { VIEWS } from './measure/session.mjs';
import { across, audioRun, cpuRun, frameRun, gpuRun, overdrawRun, startupRun } from './measure/runners.mjs';

/** Fills {q} and {qn} in a query or URL template. */
export function fillTier(template, q) {
  return template.replaceAll('{q}', tierName(q)).replaceAll('{qn}', String(tierIndex(q)));
}

const n0 = (x) => (Number.isFinite(x) ? Math.round(x).toLocaleString('en-US') : 'n/a');

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const view = String(args.view ?? 'P');
  if (!VIEWS[view]) throw new Error(`unknown view ${view}`);
  const q = tierName(args.q ?? 'medium');
  const runs = Number(args.runs ?? 3), seconds = Number(args.seconds ?? 10), skip = Number(args.skip ?? 5);
  const parts = String(args.only ?? 'frame,gpu,cpu,startup').split(',');
  const query = fillTier(String(args.query ?? 'q={q}&autostart=1'), q);
  const mode = 'gpu';

  let server = null;
  let url;
  if (args.original) {
    requireCopy();
    server = await startServer(COPY_DIST);
    url = `${server.base}/index.html?${query}`;
  } else if (args.file) {
    url = fileUrl(resolve(String(args.file)), '?' + query);
  } else if (args.url) {
    url = fillTier(String(args.url), q);
  } else {
    throw new Error('give --original, --file path or --url url');
  }

  const out = { url: url.replace(/^file:\/\/\/.*\/([^/]+)$/, 'file:///.../$1'), view, q, runs, seconds, skip, parts, date: new Date().toISOString() };
  const lines = [];
  const say = (s) => { console.log(s); lines.push(s); };
  const warnIf = (a, what) => (a.warn ? `   WARNING: runs disagree by ${(a.spreadRatio * 100).toFixed(0)}% (${what}); not a figure to quote` : '');
  const vp = VIEWS[view];
  say(`page: ${out.url}`);
  say(`view ${view}: ${vp.viewport.width} x ${vp.viewport.height} at ratio ${vp.deviceScaleFactor}${vp.hasTouch ? ', touch' : ''}   tier ${q}   runs ${runs} x ${seconds} s after ${skip} s`);

  try {
    if (parts.includes('frame')) {
      const per = [];
      for (let r = 0; r < runs; r++) per.push(await frameRun({ url, view, skip, seconds: Math.min(seconds, 10), mode }));
      out.frame = per;
      const f = per[0];
      say(`renderer: ${f.renderer.renderer}${isHardware(f.renderer.renderer) ? '' : '   WARNING: not a hardware GPU'}   timer query: ${f.renderer.timerQuery ? 'yes' : 'no'}`);
      say(`buffer ${f.dbw} x ${f.dbh}   frames measured ${per.map((p) => p.frames).join(', ')}${per.every((p) => p.steady) ? '   every counter identical in every frame' : '   counters vary between frames (medians shown)'}`);
      const med = (k) => across(per, (p) => p.per[k].p50);
      const same = (k) => (med(k).min === med(k).max ? '' : ` [${n0(med(k).min)}..${n0(med(k).max)}]`);
      say(`per frame: draws ${n0(med('draws').med)}${same('draws')}  instances ${n0(med('inst').med)}${same('inst')}  triangles ${n0(med('tris').med)}${same('tris')}`);
      say(`           programs ${n0(med('programs').med)}  program switches ${n0(med('useProgram').med)}  uniform calls ${n0(med('uniform').med)}  framebuffer binds ${n0(med('fbBinds').med)}  clears ${n0(med('clears').med)}  blits ${n0(med('blits').med)}  mipmaps ${n0(med('mips').med)}`);
      say(`           uploads: bufferSubData ${n0(med('bufSubBytes').med)} B  bufferData ${n0(med('bufDataBytes').med)} B  texSubImage ${n0(med('texSubBytes').med)} B  texImage ${n0(med('texImgBytes').med)} B   programs linked ${f.programsLinked}`);
      say('passes of one frame:');
      for (const p of f.passes) {
        if (!p.draws && !p.clears && !p.blits && !p.mips) continue;
        say(`   ${String(p.label).padEnd(7)} ${String(p.w + 'x' + p.h).padEnd(10)} ${String(p.color + (p.samples ? ` x${p.samples}` : '')).padEnd(20)} depth ${String(p.depth).padEnd(16)} draws ${String(p.draws).padStart(3)}  instances ${n0(p.inst).padStart(8)}  triangles ${n0(p.tris).padStart(10)}  clears ${p.clears} blits ${p.blits} mips ${p.mips}`);
      }
      for (const p of per) for (const e of p.errors) say(`   PAGE ERROR: ${String(e).slice(0, 300)}`);
    }

    if (parts.includes('gpu')) {
      for (const vsyncOff of args['vsync-off'] ? [false, true] : [false]) {
        const per = [];
        for (let r = 0; r < runs; r++) per.push(await gpuRun({ url, view, skip, seconds, vsyncOff, mode }));
        out[vsyncOff ? 'gpuVsyncOff' : 'gpu'] = per;
        if (!per[0].timer) { say('GPU: no timer query extension in this browser; no GPU times'); continue; }
        const tot = across(per, (p) => p.total.p50);
        say(`GPU ms per frame (vsync ${vsyncOff ? 'off' : 'on'}): ${fmtSpread(tot, 3)}${warnIf(tot, 'GPU total')}`);
        const iv = across(per, (p) => p.interval.p50);
        say(`   frame interval median ${fmtSpread(iv, 2)} ms   p95 ${fmtSpread(across(per, (p) => p.interval.p95), 2)} ms`);
        per[0].segs.forEach((s, i) => {
          if (!s.draws && !s.clears && !s.blits && !s.mips) return;
          const a = across(per, (p) => p.segs[i]?.ms.p50 ?? NaN);
          say(`   ${String(i).padStart(2)} ${String(s.label).padEnd(7)} ${String(s.w + 'x' + s.h).padEnd(10)} draws ${String(s.draws).padStart(3)}  triangles ${n0(s.tris).padStart(10)}  ms ${fmtSpread(a, 3)}`);
        });
      }
    }

    if (parts.includes('cpu')) {
      out.cpu = {};
      for (const rate of [1, ...(args.cpu ? [Number(args.cpu)] : [])]) {
        const per = [];
        for (let r = 0; r < runs; r++) per.push(await cpuRun({ url, view, skip, seconds, rate, sound: false, mode }));
        out.cpu['x' + rate] = per;
        const task = across(per, (p) => p.taskMs);
        say(`main thread at ${rate}x CPU: task ${fmtSpread(task, 3)} ms per frame   script ${fmtSpread(across(per, (p) => p.scriptMs), 3)}   frames per second ${fmtSpread(across(per, (p) => p.fps), 1)}   heap rise ${fmtSpread(across(per, (p) => p.heap.riseMBps), 3)} MB/s${warnIf(task, 'CPU task time')}`);
      }
    }

    if (parts.includes('startup')) {
      out.startup = {};
      for (const rate of [1, ...(args.cpu ? [Number(args.cpu)] : [])]) {
        const per = [];
        for (let r = 0; r < runs; r++) per.push(await startupRun({ url, view, rate, mode }));
        out.startup['x' + rate] = per;
        const fc = across(per, (p) => p.firstCanvasDrawMs ?? NaN);
        say(`start-up at ${rate}x CPU: first canvas draw ${fmtSpread(fc, 0)} ms   ready flag ${fmtSpread(across(per, (p) => p.readyMs ?? NaN), 0)} ms   programs linked ${per[0].programsLinked}   transferred ${fmtSpread(across(per, (p) => p.transferKB), 1)} KB${warnIf(fc, 'first draw')}`);
      }
    }

    if (parts.includes('audio')) {
      const a = await audioRun({ url: url.replace(/[?&]autostart=1/, ''), view, warm: 5, seconds: Number(args['audio-seconds'] ?? 20), stations: Number(args.stations ?? 1), stationKey: String(args['station-key'] ?? 'KeyR'), enterSelector: String(args.enter ?? '#enter'), mode });
      out.audio = a;
      for (const st of a.stations) say(`audio station ${st.station}: ${st.nodesPerSecond.toFixed(1)} nodes created per second  (live nodes median ${st.liveNodes.p50}, render capacity median ${Number.isFinite(st.renderCapacity.p50) ? st.renderCapacity.p50.toFixed(3) : 'n/a'})   ${JSON.stringify(st.perKind)}`);
      const heavy = {};
      for (const h of a.heavy) heavy[h.kind] = (heavy[h.kind] ?? 0) + 1;
      say(`audio heavy nodes made: ${JSON.stringify(heavy)}   convolvers: ${JSON.stringify(a.heavy.filter((h) => h.kind === 'Convolver').map((h) => `${h.channels}ch ${h.seconds?.toFixed(2)} s`))}`);
    }

    if (parts.includes('overdraw')) {
      const o = await overdrawRun({ url, view, skip, noDepth: !!args['no-depth'], mode });
      out.overdraw = o;
      for (const g of o.segs) {
        if (g.draws < 2) continue; // the one-triangle post passes
        say(`overdraw ${String(g.label).padEnd(7)} ${String(g.w + 'x' + g.h).padEnd(10)} draws ${String(g.draws).padStart(3)}  opaque fragments per pixel mean ${g.opaque.mean.toFixed(2)} p90 ${g.opaque.p90.toFixed(0)} max ${g.opaque.max.toFixed(0)}  blended mean ${g.blended.mean.toFixed(2)} covering ${(100 * g.blended.covered).toFixed(0)}%`);
      }
    }
  } finally {
    if (server) await server.close();
  }

  const json = resolve(String(args.json ?? `${REF_DIR}/measure-${Date.now().toString(36)}.json`));
  mkdirSync(dirname(json), { recursive: true });
  writeFileSync(json, JSON.stringify({ ...out, summary: lines }, null, 1));
  console.log(`wrote ${json.replaceAll('\\', '/').replace(/^.*\/(\.tmp\/|docs\/|shots\/)/, '$1')}`);
  return 0;
}

if (isMain(import.meta.url)) {
  try {
    process.exit(await main());
  } catch (error) {
    console.error(`measure failed: ${error.message}`);
    process.exit(1);
  }
}
