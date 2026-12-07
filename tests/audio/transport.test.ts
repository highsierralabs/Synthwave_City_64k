// The transport (plans/T11-audio.md 6, unit tests; AUD-01, AUD-13, AUD-14): step times per station,
// the bar in progress at a switch, late steps dropped except a pad with a beat left, the clock
// smoother. Runs pump() against a stand-in context with nothing played (DEV mask 0).
import { beforeEach, describe, expect, it } from 'vitest';
import { BEATS_PER_LOOP, BPM0, LOOP } from '../../src/contracts';
import { bpm, setStation, V_PAD } from '../../src/audio/song';
import { begin, clock, EMITTED, pump, select, setContext, setMask, station } from '../../src/audio/synth';

const ctx = { currentTime: 0 };
// A stand-in for the context: pump() reads only currentTime when nothing is played (mask 0).
setContext(ctx as unknown as BaseAudioContext);
setMask(0);

/** Runs the 25 ms timer from `from` to `to` seconds of context time, 0.2 s ahead. */
function run(from: number, to: number): void {
  for (let t = from; t < to; t += 0.025) {
    ctx.currentTime = t;
    pump(t + 0.2);
  }
}

beforeEach(() => {
  EMITTED.length = 0;
  ctx.currentTime = 0;
});

describe('transport', () => {
  it('every event sits on its station step grid', () => {
    for (let st = 0; st < 5; st++) {
      select(st, 1984);
      begin(0.15);
      EMITTED.length = 0;
      run(0, 30);
      const sps = 60 / bpm / 4;
      expect(EMITTED.length).toBeGreaterThan(100);
      for (let i = 0; i < EMITTED.length; i += 3) {
        const steps = (EMITTED[i]! - 0.15) / sps;
        // Plaza swings off-beat eighths by a third of a step.
        const frac = steps - Math.floor(steps + 1e-6);
        expect(frac < 1e-6 || Math.abs(frac - 0.33) < 1e-6).toBe(true);
      }
    }
  });

  it('a switch starts the new station at the start of its bar in progress at the quiet time', () => {
    select(0, 1984);
    begin(0.15);
    run(0, 10);
    EMITTED.length = 0;
    station(2, 1984, 10);
    run(10, 20);
    const spb = 60 / bpm;
    expect(bpm).toBe(84);
    const quiet = 10.45;
    const barStart = 0.15 + Math.floor((quiet - 0.15) / spb / 4) * 4 * spb;
    // Nothing before the quiet time; the first events are the pad chord brought in at once.
    expect(Math.min(...EMITTED.filter((_, i) => i % 3 === 0))).toBeCloseTo(quiet, 9);
    for (let i = 0; i < EMITTED.length; i += 3) {
      expect(EMITTED[i]!).toBeGreaterThanOrEqual(quiet - 1e-9);
      if (EMITTED[i]! < barStart + 4 * spb && EMITTED[i]! === quiet && EMITTED[i + 1] !== V_PAD) {
        // Only a step exactly at the quiet time may be something else.
        expect(((quiet - barStart) / (spb / 4)) % 1).toBeCloseTo(0, 6);
      }
    }
  });

  it('steps already past are dropped, except a pad with a beat left, which starts now, shortened', () => {
    setStation(0, 1984);
    select(0, 1984);
    begin(0.15);
    // A stall: the timer does not run until just past a quarter of bar 2 (an even bar always starts a chord), off the step grid.
    const spb = 60 / bpm;
    const late = 0.15 + 2.27 * 4 * spb;
    ctx.currentTime = late;
    pump(late + 0.2);
    for (let i = 0; i < EMITTED.length; i += 3) {
      expect(EMITTED[i]!).toBeGreaterThanOrEqual(late);
      if (EMITTED[i] === late) expect(EMITTED[i + 1]).toBe(V_PAD), expect(EMITTED[i + 2]!).toBeGreaterThanOrEqual(spb);
    }
    expect(EMITTED.filter((v, i) => i % 3 === 1 && v === V_PAD).length).toBe(4);
  });

  it('a switch brings in every pad chord still ringing with a beat left, a two-bar chord included', () => {
    // Review round 1, finding 6: the quiet time in the second bar of a two-bar chord.
    select(0, 1984);
    begin(0.15);
    run(0, 140);
    const spb = 60 / bpm;
    const heard = EMITTED.slice();
    let checked = 0, twoBar = 0;
    for (let q = 0; q < 64; q++) {
      // Quiet times a quarter of a bar into bars 24 to 39 (and the other quarters).
      const quiet = 0.15 + (24 + q / 4 + 0.03) * 4 * spb, t = quiet - 0.45;
      let due = 0;
      for (let i = 0; i < heard.length; i += 3) {
        if (heard[i + 1] === V_PAD && heard[i]! < quiet && heard[i]! + heard[i + 2]! >= quiet + spb) {
          due++;
          if (heard[i + 2]! > 4 * spb) twoBar++;
        }
      }
      select(0, 1984);
      begin(0.15);
      run(0, t);
      EMITTED.length = 0;
      station(0, 1984, t);
      run(t, t + 1);
      const came = EMITTED.filter((v, i) => i % 3 === 1 && v === V_PAD && Math.abs(EMITTED[i - 1]! - quiet) < 1e-9).length;
      expect(came, `quiet ${quiet.toFixed(3)} s`).toBe(due);
      checked += due;
    }
    expect(checked).toBeGreaterThan(0);
    expect(twoBar).toBeGreaterThan(0);
  });

  it('the clock smoother carries at most 50 ms and never runs backwards', () => {
    let last = -1;
    const samples: number[][] = [[1, 10], [1, 10.02], [1, 10.09], [1.06, 10.1], [1.05, 10.11], [1.05, 10.3], [1.2, 10.31]];
    for (const [ct, time] of samples) {
      const c = clock(ct!, time!);
      expect(c).toBeGreaterThanOrEqual(last);
      expect(c - ct!).toBeLessThanOrEqual(0.05 + 1e-12);
      last = c;
    }
    expect(clock(1.2, 10.32)).toBeCloseTo(1.21, 9);
  });

  it('the loop clock gives 7168 beats per 4096 s at 105 bpm', () => {
    expect(LOOP * BPM0 / 60).toBe(BEATS_PER_LOOP);
    expect(BEATS_PER_LOOP).toBe(7168);
  });
});
