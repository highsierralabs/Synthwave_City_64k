// The generator's rules (plans/T11-audio.md 6, unit tests; AUD-02 to AUD-09). Node environment.
import { describe, expect, it } from 'vitest';
import {
  bar, count, energyAt, EV, E_LEN, E_MIDI, E_N, E_STEP, E_VEL, info, K_BREAK, K_CHORUS, K_INTRO, K_VERSE, setStation, TABLE,
  V_ARP, V_BASS, V_HAT, V_KICK, V_LEAD, V_OPEN, V_PAD, V_SNARE,
} from '../../src/audio/song';

const SEED = 1984;
const ENERGY = (kind: number, variant: number, b: number): number =>
  [b < 4 ? 0.3 : 0.5, variant ? 0.72 : 0.65, variant ? 1 : 0.92, b < 6 ? 0.35 : b < 7 ? 0.45 : 0.6][kind]!;

/** Events of bar n as rows [voice, step, length, midi, velocity, tone, pan, glide]. */
function rows(n: number): number[][] {
  bar(n);
  const out: number[][] = [];
  for (let i = 0; i < count; i++) out.push(Array.from(EV.subarray(i * E_N, i * E_N + E_N)));
  return out;
}

/** Scale of station st (semitones), from the table. */
function scaleOf(st: number): number[] {
  const f = TABLE.split('|')[st]!.split(' ')[1]!;
  return [...f].map((c) => c.charCodeAt(0) - 48);
}

const FORMS = ['01123122', '312122', '0112322', '3112313', '0123122'];

describe('song', () => {
  it('is a pure function of (station, seed, bar)', () => {
    setStation(0, SEED);
    const a = rows(37);
    rows(500);
    rows(3);
    expect(rows(37)).toEqual(a);
    setStation(1, SEED);
    expect(rows(37)).not.toEqual(a);
    setStation(0, 7);
    expect(rows(37)).not.toEqual(a);
    setStation(0, SEED);
    expect(rows(37)).toEqual(a);
    // Whatever another station walked before: bars asked for right after a switch, at any point.
    setStation(1, SEED);
    const fresh: number[][][] = [];
    for (let k = 0; k < 500; k++) fresh.push(rows(k));
    for (let k = 300; k < 500; k += 3) {
      setStation(0, SEED);
      rows(500);
      setStation(1, SEED);
      expect(rows(k)).toEqual(fresh[k]);
    }
  });

  it('bars are 16 steps, sections 8 bars, forms from the table, the first form fixed', () => {
    for (let st = 0; st < 5; st++) {
      setStation(st, SEED);
      let form = '';
      let movement = 0;
      for (let n = 0; n < 600; n++) {
        const r = rows(n);
        for (const e of r) expect(e[E_STEP]).toBeGreaterThanOrEqual(0), expect(e[E_STEP]).toBeLessThan(16);
        const [kind, , b, , , m] = info();
        expect(b).toBe(n % 8 === 0 && m !== movement ? 0 : b);
        if (m !== movement) {
          expect(FORMS).toContain(form);
          if (movement === 0) expect(form).toBe(FORMS[0]);
          form = '';
          movement = m!;
        }
        if (b === 0) form += kind;
      }
    }
  });

  it('energy follows the table per bar and eases over the first beat', () => {
    setStation(0, SEED);
    for (let n = 0; n < 120; n++) {
      const e = bar(n);
      const [kind, variant, b] = info();
      expect(e).toBeCloseTo(ENERGY(kind!, variant!, b!), 9);
      expect(energyAt(n * 4 + 1.5)).toBeCloseTo(e, 9);
    }
    // Bar 4 is the intro's bar 4: 0.3 before, 0.5 after; half a beat in, half way.
    expect(energyAt(16.5)).toBeCloseTo(0.4, 9);
    expect(energyAt(16)).toBeCloseTo(0.3, 9);
  });

  it('the third chorus of a movement sounds 2 semitones up', () => {
    setStation(0, SEED);
    // The first form is intro verse verse chorus break verse chorus chorus: section 7 is the third chorus.
    rows(6 * 8 + 3);
    expect(info()[4]).toBe(0);
    const third = rows(7 * 8 + 3);
    const [kind, variant, , tonic, transpose] = info();
    expect([kind, variant, transpose]).toEqual([K_CHORUS, 2, 2]);
    const scale = scaleOf(0);
    for (const e of third) if (e[0]! >= V_BASS) expect(scale).toContain(((e[E_MIDI]! - tonic! - 2) % 12 + 12) % 12);
  });

  it('every melodic note is in the section scale, in its range, velocities in 0..1', () => {
    for (let st = 0; st < 5; st++) {
      setStation(st, SEED);
      const scale = scaleOf(st);
      for (let n = 0; n < 400; n++) {
        const r = rows(n);
        const [, , , tonic, transpose] = info();
        const pads: number[] = [];
        for (const e of r) {
          const v = e[0]!, m = e[E_MIDI]!;
          expect(e[E_VEL]).toBeGreaterThan(0);
          expect(e[E_VEL]).toBeLessThanOrEqual(1);
          if (v < V_BASS) continue;
          expect(scale).toContain(((m - tonic! - transpose!) % 12 + 12) % 12);
          if (v === V_BASS) expect(m).toBeGreaterThanOrEqual(33 + transpose!);
          if (v === V_ARP) expect(m).toBeGreaterThanOrEqual(55);
          // The lead's tonic is placed at or above 65; its line reaches below it by a few degrees.
          if (v === V_LEAD) expect(m).toBeGreaterThanOrEqual(65 + (((tonic! - 65) % 12) + 12) % 12 + transpose! - 12);
          if (v === V_PAD) pads.push(m);
        }
        if (pads.length) {
          expect(pads.length).toBe(4);
          expect(Math.min(...pads)).toBeGreaterThanOrEqual(57);
          expect(Math.max(...pads)).toBeGreaterThanOrEqual(65);
        }
      }
    }
  });

  it('kicks, snares and hats follow the groove', () => {
    // Sunset four, Obsidian drive, Velvet half, Starport disco, Plaza lazy.
    const kicks = [[0, 4, 8, 12], [0, 4, 8, 12], [0, 10], [0, 4, 8, 12], [0, 6, 10]];
    const snares = [[4, 12], [4, 12], [8], [4, 12], [4, 12]];
    for (let st = 0; st < 5; st++) {
      setStation(st, SEED);
      for (let n = 0; n < 300; n++) {
        const r = rows(n);
        const [kind, variant, b] = info();
        const at = (v: number): number[] => r.filter((e) => e[0] === v).map((e) => Math.round(e[E_STEP]!));
        if (kind === K_BREAK) expect(at(V_KICK)).toEqual([]);
        if (kind === K_CHORUS && b! < 7 && b !== 1 && b !== 5 && (st !== 1 || !(b! & 1))) expect(at(V_KICK)).toEqual(kicks[st]);
        if ((kind === K_CHORUS || kind === K_VERSE) && b! < 7) {
          expect(at(V_SNARE)).toEqual(snares[st]);
          const hats = r.filter((e) => e[0] === V_HAT || e[0] === V_OPEN).length;
          if (st === 2 || st === 4) expect(hats).toBeLessThanOrEqual(8);
          else if (kind === K_CHORUS) expect(hats).toBe(16);
          if (st === 0 && kind === K_VERSE && variant === 0) expect(hats).toBe(8);
        }
      }
    }
  });

  it('the lead plays only in choruses and later verses bars 4 to 7; the arp waits in the first verse', () => {
    for (let st = 0; st < 5; st++) {
      setStation(st, SEED);
      for (let n = 0; n < 300; n++) {
        const r = rows(n);
        const [kind, variant, b] = info();
        const lead = r.some((e) => e[0] === V_LEAD);
        const arp = r.some((e) => e[0] === V_ARP);
        if (lead) expect(kind === K_CHORUS || (kind === K_VERSE && variant! > 0 && b! > 3)).toBe(true);
        if (kind === K_CHORUS) expect(lead).toBe(true);
        if (kind === K_VERSE && variant === 0 && b! < 4) expect(arp).toBe(false);
        if (kind === K_INTRO && b! < 4) expect(r.some((e) => e[0] === V_KICK)).toBe(false);
      }
    }
  });

  it('swing moves only Plaza off-beat eighths, by a third of a step', () => {
    for (let st = 0; st < 5; st++) {
      setStation(st, SEED);
      for (let n = 0; n < 64; n++) {
        for (const e of rows(n)) {
          const s = e[E_STEP]!;
          if (st === 4 && Math.floor(s) % 4 === 2) expect(s - Math.floor(s)).toBeCloseTo(0.33, 9);
          else expect(s).toBe(Math.floor(s));
        }
      }
    }
  });

  it('a pad chord of two bars is one long chord on the even bar', () => {
    setStation(0, SEED);
    let longs = 0;
    for (let n = 0; n < 200; n++) {
      const pads = rows(n).filter((e) => e[0] === V_PAD);
      if (pads.length && pads[0]![E_LEN]! > 16) longs++, expect(n % 2).toBe(0);
    }
    expect(longs).toBeGreaterThan(0);
  });
});
