// Flying traffic (plans/T08-air-traffic.md): craft in 160 sky lanes with engine glow, headlamps,
// strobes, belly beacons and light trails coloured by lane level, and six hero ships. Owner: T08.
//
// Each frame the update lists, lane by lane, the slots the view can see (laneSpan), one entry per
// 4 slots, those within 600 m first; air.glsl finds the craft in each slot from the loop phase. Hulls
// are drawn for that near prefix only, lights and trails for every entry, and the mirror pass draws
// the engines and trails of the near prefix. The hero ships are placed on the CPU only to list the
// ones in view; they move in the shader. The craft and lanes are the original's for the same seed
// and density (src/air/pack.ts).
import { F, O_AIR, O_SPRITES, P, P_X, P_Y, P_Z, S, S_SEED, T_DENSITY, TIER_N, TIERS, TILE, U_FADE, U_TIME } from '../contracts';
import { addLayer, addSet, addUpdate, commitList, discSeen, drawSet, laneSpan, onTier, setCount, setList, setNear, setRecords, SPAN, tier } from '../engine';
import { FEAT_SWAY } from '../features';
import { ADD, gl, OPAQUE, prog, state } from '../gl';
import { layerSeed } from '../rand';
import src from './air.glsl';
import { craftRecs, HERO_CORNERS, HERO_HALF, HERO_LIGHTS, heroAt, heroRecs, HEROES, KS, kSpan, packCraft, packHeroes, SHAPE_CORNERS, SKY_LANES } from './pack';

/** Most list entries of the craft set (160 lanes of at most 21 entries). */
const ENTRIES = 3520;
const far = new Uint16Array(ENTRIES);
const hero = new Float64Array(3);
let craftSet = 0;
let heroSet = 0;

/** Compiles the programs, registers sets, layers and updates with the engine. Called once by the app
 *  after boot(), before run(). */
export function init(): void {
  const seed = layerSeed(S[S_SEED]!, 'airtraffic');
  packCraft(TIERS[tier * TIER_N + T_DENSITY]!, seed);
  craftSet = addSet(craftRecs, 4, null, 0, 0, 0, 4, ENTRIES);
  onTier((q) => {
    packCraft(TIERS[q * TIER_N + T_DENSITY]!, seed);
    setRecords(craftSet, craftRecs);
  });
  packHeroes(seed);
  heroSet = addSet(heroRecs, 4, null, 0, 0, 0, 1, HEROES);
  const hulls = prog(src, '#define HULL\n');
  const lights = prog(src);
  // The far program draws only with FEAT_SWAY; without it the lights program draws every entry, and
  // a far program would be compiled and linked at start-up for nothing (review round 8).
  const lightsFar = FEAT_SWAY ? prog(src, '#define FAR\n') : lights;
  const mirror = prog(src, '#define MIRROR\n');
  const heroHulls = prog(src, '#define HERO\n#define HULL\n');
  const heroLights = prog(src, '#define HERO\n');
  addUpdate(update);
  // DEV: the update alone, for tests/air/cpu.mjs.
  if (DEV) Object.assign(window, { __AIR: update });
  addLayer(O_AIR, () => {
    state(OPAQUE);
    gl.useProgram(hulls);
    drawSet(craftSet, SHAPE_CORNERS, 0, setNear(craftSet));
    gl.useProgram(heroHulls);
    drawSet(heroSet, HERO_CORNERS, 0, setCount(heroSet));
  });
  addLayer(O_SPRITES, (pass) => {
    state(ADD);
    // Vertices a craft: the engine pair, the trail (3 segments near, 1 far or without FEAT_SWAY),
    // the headlamp, the strobe with the beacon. The mirror draws the engines and trails near.
    const near = setNear(craftSet), trail = FEAT_SWAY ? 18 : 6;
    if (pass) {
      gl.useProgram(mirror);
      drawSet(craftSet, 6 + trail, 0, near);
      return;
    }
    gl.useProgram(lights);
    drawSet(craftSet, 18 + trail, 0, FEAT_SWAY ? near : setCount(craftSet));
    if (FEAT_SWAY) {
      gl.useProgram(lightsFar);
      drawSet(craftSet, 24, near, setCount(craftSet) - near);
    }
    gl.useProgram(heroLights);
    drawSet(heroSet, HERO_LIGHTS * 6, 0, setCount(heroSet));
  }, 1);
}

// The lists: craft entries (lane + 256 (slot / 4 + 64)) within 600 m first; heroes in view.
function update(): void {
  const list = setList(craftSet), r1 = F[U_FADE + 1]!;
  let near = 0, n = 0;
  for (let l = 0; l < SKY_LANES; l++) {
    const o = l * 16, axis = craftRecs[o + 2]!, y = craftRecs[o + 1]!, s = TILE / craftRecs[o + 6]!;
    let across = craftRecs[o]! - P[axis ? P_X : P_Z]!;
    across -= TILE * Math.round(across / TILE);
    // A craft is alive within R1 of the camera and at most 11 m off its lane, 10 m above or below;
    // its trail reaches 120 m behind its rear engine, which on a hauler is itself metres behind the
    // anchor: 130 m of padding (120 was tried and cut a visible trail tip; review round 3).
    if (!laneSpan(axis, across, r1 + 11, 130, y + 20)) continue;
    kSpan(l, SPAN[0]!, SPAN[1]!);
    const off = Math.max(Math.abs(across) - 11, 0) ** 2 + Math.max(Math.abs(y - P[P_Y]!) - 10, 0) ** 2;
    for (let j = Math.floor(KS[0]! / 4); j <= Math.floor(KS[1]! / 4); j++) {
      const along = Math.max((4 * j - 0.8) * s, 0, -(4 * j + 3.8) * s);
      const e = l + 256 * (j + 64);
      if (along * along + off < 360000) list[near++] = e;
      else far[n++] = e;
    }
  }
  for (let i = 0; i < n; i++) list[near + i] = far[i]!;
  commitList(craftSet, near + n, near);
  // Heroes: in view within R1 (plus the ship and its plume or searchlight pool), in index order.
  const hl = setList(heroSet);
  n = 0;
  for (let h = 0; h < HEROES; h++) {
    heroAt(h, F[U_TIME + 1]!, hero);
    let x = hero[0]! - P[P_X]!, z = hero[2]! - P[P_Z]!;
    x -= TILE * Math.round(x / TILE);
    z -= TILE * Math.round(z / TILE);
    const r = HERO_HALF[heroRecs[h * 16 + 7]!]! + 140;
    if (Math.hypot(x, z) < r1 + r && discSeen(x, z, r, hero[1]! + 45)) hl[n++] = h;
  }
  commitList(heroSet, n);
}
