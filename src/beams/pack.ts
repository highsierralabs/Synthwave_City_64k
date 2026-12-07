// The beam packer (plans/T09-beams.md M2): the original's src/layers/beams/pack.ts at 9e8f90c, draw
// for draw, in the flat style. Pure: imports only contracts and rand (no .glsl), so Vitest loads
// it; tests/beams/pack.test.ts checks it record for record against the original's packer.
//
// Every lit beam is one record of BR_N floats (7 texels), pillars first:
//   0 x, y, z, kind (BK_*)        1 length, radius at the emitter, radius at the far end, intensity
//   2 palette, seed 0..1, position in its fan (-0.5..0.5), flare share
//   3 tilt (mid, amplitude, cycles per loop, phase)    4 azimuth (base, turns per loop, sway amplitude, sway cycles)
//   5 fan opening (mid, amplitude, cycles, phase)      6 roll (base, turns per loop, sway phase, 0)
// The emitters are chosen by spacing once per tier density; beamMasks[i] has bit q set when tier q
// lights record i, so a live tier change needs no repacking.
//
// The original clamps the site values into BEAM_LIMITS; none of those clamps can bind for any seed,
// because the plan draws the sites inside the limits (src/plan/index.ts, buildSites: searchlight
// length 700..1400 or 900..1500 and 1..3 beams, so the far radius stays in 16.8..62.2; pillar radius
// 7..10 or 3.5..6, height 2600 or 1600..2200; laser length 1400..2400 and 5..9 beams, all whole
// numbers), so they are left out. tests/beams/pack.test.ts checks equality record for record.
import { CELL, CELLS, K_LASER, K_PILLAR, K_SEARCHLIGHT, SI_N, T_DENSITY, TIER_N, TIERS, TILE } from '../contracts';
import { FEAT_BEAM_RINGS } from '../features';
import { hashInts, rnd, rndRange, rngSeed } from '../rand';

/** Record kinds (texel 0 w). */
export const BK_SEARCH = 0;
export const BK_PILLAR = 1;
export const BK_LASER = 2;
/** Floats per record. */
export const BR_N = 28;

/** The records, beamCount of them; the first pillarCount are pillars. */
export let beamRecs = new Float32Array(0);
export let beamMasks = new Uint8Array(0);
export let beamCount = 0;
export let pillarCount = 0;

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

// The site list being packed (SI_N floats a site), the layer seed, the output.
let siteData: ArrayLike<number>;
let layer = 0;
let out: number[] = [];
let masks: number[] = [];
// The site being packed: position, colour, beam length, tier mask.
let sx = 0;
let sy = 0;
let sz = 0;
let scolor = 0;
let slength = 0;
let smask = 0;
// The current sweep (the original's Sweep).
let tiltMid = 0;
let tiltAmp = 0;
let tiltCycles = 0;
let tiltPhase = 0;
let turns = 0;

/** Whole cycles per loop for a period in seconds, at least one. */
function cycles(period: number): number {
  return Math.max(1, Math.round(4096 / period));
}

function sign(): number {
  return rnd() < 0.5 ? 1 : -1;
}

/** Makes the current stream the original's siteRng(seed, site, salt). */
function siteRng(i: number, salt: number): void {
  rngSeed(hashInts(layer, Math.floor(siteData[i * SI_N + 9]! * 4294967296), salt));
}

/** The shortest signed difference on the tile for a difference d. */
export function wrapDelta(d: number): number {
  return d - TILE * Math.floor(d / TILE + 0.5);
}

/** The original's sweep(rng, turnChance), drawing from the current stream. */
function sweep(turnChance: number): void {
  tiltMid = rndRange(33, 47) * DEG;
  tiltAmp = rndRange(0.45, 1) * (Math.min(tiltMid - 20 * DEG, 60 * DEG - tiltMid) - 0.5 * DEG);
  tiltCycles = cycles(rndRange(16, 44));
  tiltPhase = rndRange(0, TAU);
  turns = rnd() < turnChance ? sign() * cycles(rndRange(55, 150)) : 0;
}

/** One searchlight beam of the current site and sweep (the original's push). */
function push(azim: number, swayAmp: number, swayCycles: number, swayPhase: number, tiltLag: number, gain: number): void {
  const r0 = rndRange(1.4, 2.2);
  const r1 = r0 + slength * rndRange(0.022, 0.04);
  const seed = rnd();
  out.push(sx, sy, sz, BK_SEARCH, slength, r0, r1, gain * rndRange(0.85, 1.15), scolor, seed, 0, 1,
    tiltMid, tiltAmp, tiltCycles, tiltPhase + tiltLag, azim, turns, swayAmp, swayCycles, 0, 0, 0, 0, 0, 0, swayPhase, 0);
  masks.push(smask);
}

/**
 * Packs the beams of `count` sites (SI_N floats each, the plan's layout; float64 or float32) with
 * the layer seed `seed` (the original's hashInts(planSeed, hashText('beams'))) into beamRecs.
 */
export function packBeams(data: ArrayLike<number>, count: number, seed: number): void {
  siteData = data;
  layer = seed;
  out = [];
  masks = [];
  const siteMask = new Uint8Array(count);
  // The emitters, chosen once per tier (the original's chooseEmitters at that density).
  for (let q = 0; q < 3; q++) {
    // Per kind (0 searchlight, 1 plaza pillar, 2 laser), emitters as [rank, x, z, site ids ...].
    const emitters: number[][][] = [[], [], []];
    const rings: number[][] = [];
    for (let i = 0; i < count; i++) {
      const o = i * SI_N, kind = data[o]!, x = data[o + 1]!, y = data[o + 2]!, z = data[o + 3]!;
      if (kind == K_PILLAR) {
        if (y > 5) siteMask[i] = 7;
        else siteRng(i, 0), emitters[1]!.push([rnd(), x, z, i]);
      } else if (kind == K_LASER) {
        siteRng(i, 0);
        emitters[2]!.push([rnd(), x, z, i]);
      } else if (kind == K_SEARCHLIGHT) {
        if (y >= 5) {
          siteRng(i, 0);
          emitters[0]!.push([0.5 + 0.5 * rnd(), x, z, i]);
        } else {
          // A plaza ring counts as one emitter at the centre of its cell.
          const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), key = cz * CELLS + cx;
          if (!rings[key]) {
            rngSeed(hashInts(layer, cx, cz, 78));
            emitters[0]!.push(rings[key] = [0.5 * rnd(), (cx + 0.5) * CELL, (cz + 0.5) * CELL]);
          }
          rings[key]!.push(i);
        }
      }
    }
    for (let k = 0; k < 3; k++) {
      const spacing = (k ? k > 1 ? 650 : 240 : 640) / Math.sqrt(TIERS[q * TIER_N + T_DENSITY]!);
      const kept: number[][] = [];
      for (const e of emitters[k]!.sort((a, b) => a[0]! - b[0]!)) {
        if (kept.every((f) => Math.hypot(wrapDelta(e[1]! - f[1]!), wrapDelta(e[2]! - f[2]!)) >= spacing)) {
          kept.push(e);
          for (let m = 3; m < e.length; m++) siteMask[e[m]!]! |= 1 << q;
        }
      }
    }
  }
  // Pillars first (the mirror pass draws that prefix), then searchlights and lasers in site order.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < count; i++) {
      const o = i * SI_N, kind = data[o]!;
      smask = siteMask[i]!;
      if (!smask || (kind == K_PILLAR) == !!pass) continue;
      sx = data[o + 1]!;
      sy = data[o + 2]!;
      sz = data[o + 3]!;
      const w = data[o + 4]!, h = data[o + 5]!, yaw = data[o + 7]!;
      scolor = data[o + 8]!;
      if (kind == K_PILLAR) {
        siteRng(i, 2);
        out.push(sx, sy, sz, BK_PILLAR, h, w, w, sy > 5 ? 1.3 : 0.65, scolor, rnd(), 0, 1,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
        masks.push(smask);
      } else if (kind == K_LASER) {
        siteRng(i, 3);
        const n = h, length = w;
        const lTiltMid = rndRange(24, 35) * DEG;
        const lTiltAmp = rndRange(4, 10) * DEG;
        const lTiltCycles = cycles(rndRange(28, 70));
        const lTiltPhase = rndRange(0, TAU);
        const lTurns = sign() * cycles(rndRange(80, 200));
        const openMid = rndRange(0.5, 0.75);
        const openAmp = Math.min(rndRange(0.25, 0.45), openMid - 0.12);
        const openCycles = cycles(rndRange(9, 22));
        const openPhase = rndRange(0, TAU);
        const rollBase = rndRange(0, TAU);
        const rollTurns = rnd() < 0.7 ? sign() * cycles(rndRange(90, 240)) : 0;
        const radius = rndRange(0.15, 0.24);
        const gain = rndRange(0.85, 1.1);
        for (let k = 0; k < n; k++) {
          out.push(sx, sy, sz, BK_LASER, length, radius, radius, gain, scolor, rnd(), k / (n - 1) - 0.5, 1 / n,
            lTiltMid, lTiltAmp, lTiltCycles, lTiltPhase, yaw, lTurns, 0, 0, openMid, openAmp, openCycles, openPhase,
            rollBase, rollTurns, 0, 0);
          masks.push(smask);
        }
      } else if (kind == K_SEARCHLIGHT) {
        slength = w;
        // Without FEAT_BEAM_RINGS a plaza light sweeps on its own, as a single roof light does.
        if (FEAT_BEAM_RINGS && sy < 5) {
          // A plaza ring moves in loose formation: one sweep per cell, each light lagging a little.
          const cx = Math.floor(sx / CELL), cz = Math.floor(sz / CELL);
          const radial = Math.atan2(sz - (cz + 0.5) * CELL, sx - (cx + 0.5) * CELL);
          rngSeed(hashInts(layer, cx, cz, 77));
          sweep(1);
          const swayCycles = cycles(rndRange(20, 40));
          siteRng(i, 1);
          push(radial, 0.22, swayCycles, radial, radial * 0.35, 1);
          continue;
        }
        siteRng(i, 1);
        if (h == 1) {
          sweep(0.5);
          // Without a steady turn it sways through a wide arc instead.
          const swayAmp = turns ? rndRange(0.1, 0.3) : rndRange(0.6, 1.3);
          const swayCycles = cycles(rndRange(26, 60));
          push(yaw, swayAmp, swayCycles, rndRange(0, TAU), 0, 1);
        } else if (h == 2) {
          sweep(0.35);
          const swayCycles = cycles(rndRange(22, 48));
          const swayPhase = rndRange(0, TAU);
          if (rnd() < 0.6) {
            // A crossing pair: opposite sway, so the beams scissor through each other.
            const amp = rndRange(0.55, 1.1);
            push(yaw, amp, swayCycles, swayPhase, 0, 0.85);
            push(yaw, -amp, swayCycles, swayPhase, 0.4, 0.85);
          } else {
            // A V: opposite sides, opening and closing together while the pair turns.
            if (!turns) turns = sign() * cycles(rndRange(60, 130));
            push(yaw, 0.12, swayCycles, swayPhase, 0, 0.85);
            push(yaw + Math.PI, 0.12, swayCycles, swayPhase, 0, 0.85);
          }
        } else {
          // A tripod, turning, its legs breathing in a wave.
          sweep(1);
          const swayCycles = cycles(rndRange(24, 50));
          const swayPhase = rndRange(0, TAU);
          for (let k = 0; k < 3; k++) push(yaw + (k * TAU) / 3, 0.1, swayCycles, swayPhase, k * 0.7, 0.75);
        }
      }
    }
    if (!pass) pillarCount = masks.length;
  }
  beamRecs = new Float32Array(out);
  beamMasks = new Uint8Array(masks);
  beamCount = masks.length;
}
