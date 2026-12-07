// The contracts against the original and against src/common.glsl (plans/T00-foundation.md M3).
// Owner: T00. Golden values: tests/contracts/golden.json, made by tests/contracts/golden.mjs from
// the original at its pinned commit.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as C from '../../src/contracts';
import golden from './golden.json';

const glsl = readFileSync(new URL('../../src/common.glsl', import.meta.url), 'utf8');
const f = Math.fround;

describe('world constants', () => {
  it('are the original values', () => {
    const g = golden.constants;
    expect([C.TILE, C.CELL, C.CELLS, C.AVENUE_EVERY]).toEqual([g.TILE, g.CELL, g.CELLS, g.AVENUE_EVERY]);
    expect([C.ST_CORRIDOR, C.ST_ROAD, C.ST_LANE0, C.ST_LANE1, C.ST_SIDEWALK]).toEqual([g.STREET.corridorHalf, g.STREET.roadHalf, ...g.STREET.lanes, g.STREET.sidewalk]);
    expect([C.AV_CORRIDOR, C.AV_ROAD, C.AV_LANE0, C.AV_LANE1, C.AV_LANE2, C.AV_MEDIAN, C.AV_SIDEWALK]).toEqual([g.AVENUE.corridorHalf, g.AVENUE.roadHalf, ...g.AVENUE.lanes, g.AVENUE.median, g.AVENUE.sidewalk]);
    expect([C.SKY_X0, C.SKY_X1, C.SKY_X2, C.SKY_X3]).toEqual(g.SKY_LANE_Y_X);
    expect([C.SKY_Z0, C.SKY_Z1, C.SKY_Z2, C.SKY_Z3]).toEqual(g.SKY_LANE_Y_Z);
    expect([C.SKY_OFFSET, C.SKY_WEAVE]).toEqual([g.SKY_LANE_OFFSET, g.SKY_LANE_MAX_WEAVE]);
    expect([C.LOOP, C.BPM0, C.BEATS_PER_LOOP]).toEqual([g.LOOP_SECONDS, g.BPM, g.BEATS_PER_LOOP]);
    expect([C.NEAR, C.FAR, C.FOV]).toEqual([g.CAMERA_NEAR, g.CAMERA_FAR, g.CAMERA_FOV]);
  });

  it('are mirrored exactly in common.glsl', () => {
    const consts: Record<string, number> = {};
    for (const m of glsl.matchAll(/^const float (\w+) = ([-\d.e]+);/gm)) consts[m[1]!] = Number(m[2]);
    const pairs: [string, number][] = [
      ['TILE', C.TILE], ['CELL', C.CELL], ['CELLS', C.CELLS], ['AVENUE_EVERY', C.AVENUE_EVERY],
      ['ST_CORRIDOR', C.ST_CORRIDOR], ['ST_ROAD', C.ST_ROAD], ['AV_CORRIDOR', C.AV_CORRIDOR],
      ['AV_ROAD', C.AV_ROAD], ['AV_MEDIAN', C.AV_MEDIAN], ['LOOP', C.LOOP],
    ];
    for (const [name, value] of pairs) expect([name, consts[name]]).toEqual([name, value]);
    expect(consts.PI).toBeCloseTo(Math.PI, 12);
    expect(consts.TAU).toBeCloseTo(2 * Math.PI, 12);
  });
});

describe('the uniform block', () => {
  // Every member of block F in order, with its float offset by std140 (vec4 = 4, mat4 = 16).
  const body = /uniform F \{([\s\S]*?)\};/.exec(glsl)![1]!;
  const members: [string, number][] = [];
  let at = 0;
  for (const m of body.matchAll(/^\s*(mat4|vec4) (\w+)(?:\[(\d+)\])?;/gm)) {
    members.push([m[2]!, at]);
    at += (m[1] === 'mat4' ? 16 : 4) * Number(m[3] ?? 1);
  }
  const offset = Object.fromEntries(members);

  it('has the slots contracts.ts names, in order, and F_SIZE floats', () => {
    const slots: [string, number][] = [
      ['uVP', C.U_VP], ['uMirrorVP', C.U_MVP], ['uCam', C.U_CAM], ['uTime', C.U_TIME], ['uBeat', C.U_BEAT],
      ['uRes', C.U_RES], ['uFade', C.U_FADE], ['uRight', C.U_RIGHT], ['uUp', C.U_UP], ['uFwd', C.U_FWD],
      ['uLook', C.U_LOOK], ['uFog', C.U_FOG], ['uSun', C.U_SUN], ['uLevel', C.U_LEVEL], ['uSkyTop', C.U_SKYTOP],
      ['uSkyMid', C.U_SKYMID], ['uSkyHorizon', C.U_SKYHOR], ['uSunTop', C.U_SUNTOP], ['uSunBottom', C.U_SUNBOT],
      ['uFogWarm', C.U_FOGWARM], ['uFogCool', C.U_FOGCOOL], ['uAmbient', C.U_AMBIENT], ['uPal', C.U_PAL],
    ];
    expect(members.length).toBe(slots.length);
    for (const [name, slot] of slots) expect([name, offset[name]]).toEqual([name, slot]);
    expect(at).toBe(C.F_SIZE);
    expect(C.F.length).toBe(C.F_SIZE);
  });

  it('keeps the mood block contiguous: fog first, the palette last', () => {
    expect(C.MOOD_BASE).toBe(C.U_FOG);
    expect(C.MOOD_BASE + C.MOOD_N).toBe(C.U_PAL + 32);
    expect(C.MOOD_BASE + C.MOOD_N).toBe(C.F_SIZE);
  });
});

describe('palette, moods and tiers', () => {
  it('palette is the original, linear', () => {
    expect(Array.from(C.PALETTE)).toEqual(golden.palette.flat().map(f));
  });

  it('every mood row holds the original values in the order of F', () => {
    golden.moods.forEach((m, k) => {
      const row = (slot: number, n: number): number[] => Array.from(C.MOODS.subarray(k * C.MOOD_N + slot - C.MOOD_BASE, k * C.MOOD_N + slot - C.MOOD_BASE + n));
      expect(row(C.U_FOG, 4)).toEqual(m.fog.map(f));
      expect(row(C.U_SUN, 3)).toEqual(m.sunDir.map(f));
      expect(row(C.U_LEVEL, 3)).toEqual([m.stars, m.exposure, m.glow].map(f));
      const colours: [number, number[]][] = [
        [C.U_SKYTOP, m.skyTop], [C.U_SKYMID, m.skyMid], [C.U_SKYHOR, m.skyHorizon], [C.U_SUNTOP, m.sunTop],
        [C.U_SUNBOT, m.sunBottom], [C.U_FOGWARM, m.fogWarm], [C.U_FOGCOOL, m.fogCool], [C.U_AMBIENT, m.ambient],
      ];
      for (const [slot, rgb] of colours) expect(row(slot, 3)).toEqual(rgb.map(f));
      for (let i = 0; i < 8; i++) {
        expect(row(C.U_PAL + 4 * i, 3)).toEqual(golden.palette[i]!.map((c, j) => f(f(c) * m.tint[j]!)));
      }
    });
  });

  it('the tier table is the original QUALITY', () => {
    golden.tiers.forEach((t, q) => {
      const o = q * C.TIER_N;
      expect(Array.from(C.TIERS.subarray(o, o + C.TIER_N))).toEqual(
        [t.maxPixelRatio, t.minRenderScale, t.maxRenderScale, t.msaa, t.reflectionScale, t.density, t.fadeStart, t.fadeEnd].map(f));
    });
  });

  it('R1 stays below 3,120 m in every tier (the walk visits each cell once on that assumption)', () => {
    for (let q = 0; q < 3; q++) expect(C.TIERS[q * C.TIER_N + C.T_R1]).toBeLessThan(3120);
  });
});

describe('the station table', () => {
  it('has STATIONS entries of frequency, name and genre', () => {
    const rows = C.STATION_TABLE.split('|').map((r) => r.split(','));
    expect(rows.length).toBe(C.STATIONS);
    for (const r of rows) expect(r.length).toBe(3);
    expect(rows.map((r) => r[0])).toEqual(['88.8', '93.3', '97.1', '101.5', '104.3']);
  });
});
