// The stored settings, the seed and the step-down rule (plans/T13-app-shell.md section 6).
import { describe, expect, it } from 'vitest';
import { S, S_CAP, S_CRT, S_MODE, S_MOOD, S_MOTION, S_SEED, S_SOUND, S_STATION, S_TIER } from '../../src/contracts';
import { K_MARK, K_N, K_TIER, ON_AIR, parse, parseSeed, record, stepDown } from '../../src/app/settings';

const isNaNAll = (v: Float64Array, slots: number[]) => slots.every((i) => Number.isNaN(v[i]!));

describe('seed', () => {
  it('takes digits only, 1 to 4294967295, spaces trimmed', () => {
    expect(parseSeed('1984')).toBe(1984);
    expect(parseSeed('  42 ')).toBe(42);
    expect(parseSeed('1')).toBe(1);
    expect(parseSeed('4294967295')).toBe(4294967295);
    expect(parseSeed('0004294967295')).toBe(0); // more than 10 characters
    for (const bad of ['0', '4294967296', '9999999999', '-5', '1.5', '1e3', '12a', '', ' ', 'x', null, undefined, '0x10', '+7']) {
      expect(parseSeed(bad as string)).toBe(0);
    }
  });

  it('keeps 4294967295 exactly in S (Float64Array)', () => {
    const s = new Float64Array(S.length);
    s[S_SEED] = parseSeed('4294967295');
    expect(s[S_SEED]).toBe(4294967295);
    expect(parse(record(s, 2, -1))[S_SEED]).toBe(4294967295);
  });
});

describe('stored record', () => {
  it('round-trips every restored field', () => {
    const s = new Float64Array(S.length);
    s[S_MOOD] = 2;
    s[S_TIER] = 1;
    s[S_CAP] = 30;
    s[S_SOUND] = 0;
    s[S_STATION] = ON_AIR - 1;
    s[S_CRT] = 0.7;
    s[S_SEED] = 123456789;
    s[S_MODE] = 1;
    s[S_MOTION] = 1;
    const v = parse(record(s, 0, 2));
    expect([v[S_MOOD], v[S_CAP], v[S_SOUND], v[S_STATION], v[S_CRT], v[S_SEED], v[K_TIER], v[K_MARK]]).toEqual([2, 30, 0, ON_AIR - 1, 0.7, 123456789, 0, 2]);
    // The tier of the moment (maybe forced by ?q=), the camera mode and reduced motion are never read back.
    expect(isNaNAll(v, [S_TIER, S_MODE, S_MOTION])).toBe(true);
  });

  it('round-trips the defaults: Sunset, sound on, first station, clean, 1984, display cap', () => {
    const s = new Float64Array(S.length);
    s[S_SOUND] = 1;
    s[S_SEED] = 1984;
    const v = parse(record(s, 2, -1));
    expect([v[S_MOOD], v[S_CAP], v[S_SOUND], v[S_STATION], v[S_CRT], v[S_SEED], v[K_TIER]]).toEqual([0, 0, 1, 0, 0, 1984, 2]);
    expect(Number.isNaN(v[K_MARK]!)).toBe(true); // -1: no mark
  });

  it('nothing stored: every field NaN, so the device defaults (tier, cap) and the app defaults stand', () => {
    for (const t of [null, undefined, '', 'null', '{"tier":"high"}', ',,,,,,,,,,']) {
      const v = parse(t);
      expect(v.length).toBe(K_N);
      expect(isNaNAll(v, [...Array(K_N).keys()])).toBe(true);
    }
  });

  it('validates each field alone: garbage in one keeps the others', () => {
    const v = parse('7,1,45,1,9,0.5,0,1,0,3,-1');
    expect(isNaNAll(v, [S_MOOD, S_CAP, S_STATION, S_CRT, S_SEED, K_TIER, K_MARK])).toBe(true);
    expect(v[S_SOUND]).toBe(1);
    const w = parse('1,2,60,0,2,0,77,0,0,1,1');
    expect([w[S_MOOD], w[S_CAP], w[S_SOUND], w[S_STATION], w[S_CRT], w[S_SEED], w[K_TIER], w[K_MARK]]).toEqual([1, 60, 0, 2, 0, 77, 1, 1]);
  });

  it('rejects near-misses of an allowed spelling', () => {
    const v = parse('1.0,0, 30,true,02,.7,1984,0,0,2.5,2 ');
    expect(isNaNAll(v, [S_MOOD, S_CAP, S_SOUND, S_STATION, S_CRT, K_TIER, K_MARK])).toBe(true);
    expect(v[S_SEED]).toBe(1984);
  });

  it('a station off the air (FEAT_STATIONS5 off) is not restored', () => {
    const v = parse('0,0,0,1,4,0,1984,0,0,2,-1');
    expect(v[S_STATION]).toBe(ON_AIR == 5 ? 4 : NaN);
  });
});

describe('first run', () => {
  it('a coarse or a fine pointer: nothing stored leaves tier and cap to boot (Medium and 60 on touch, High and display otherwise)', () => {
    // The device defaults are the engine's (boot); the app only must not overwrite them on a first run.
    const v = parse(null);
    expect(Number.isNaN(v[K_TIER]!) && Number.isNaN(v[S_CAP]!)).toBe(true);
  });
});

describe('step-down', () => {
  it('a boot that finds its own mark drops one tier, not below Low', () => {
    expect(stepDown(2, 2)).toBe(1);
    expect(stepDown(1, 1)).toBe(0);
    expect(stepDown(0, 0)).toBe(0);
  });
  it('no mark, or a mark above the tier about to be used, changes nothing', () => {
    expect(stepDown(NaN, 2)).toBe(2);
    expect(stepDown(-1, 1)).toBe(1);
    expect(stepDown(-1, 0)).toBe(0);
    expect(stepDown(2, 1)).toBe(1);
  });
  it('a mark below the tier about to be used (a forced ?q=) still caps it one under the mark', () => {
    expect(stepDown(0, 2)).toBe(0);
    expect(stepDown(1, 2)).toBe(0);
  });
  it('converges under a forced ?q=high on a device that fails before four frames at every tier (review round 2, finding 8)', () => {
    // Each boot: the tier comes from ?q= (High), the step-down rule caps it, the boot writes its tier
    // as the mark and never clears it. The tiers tried must end at Low, not alternate.
    let mark = -1;
    const tried: number[] = [];
    for (let i = 0; i < 5; i++) tried.push((mark = stepDown(mark, 2)));
    expect(tried).toEqual([2, 1, 0, 0, 0]);
  });
});
