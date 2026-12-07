// Streets, plazas, the wet reflection and the street lamps (plans/T05-ground.md). Owner: T05.
//
// Five draws a frame with a mirror pass, three without: the lamp posts (both passes) and then the
// ground disc (main pass) in the ground's order band, after every opaque layer so early depth
// rejection hides the ground under them, and before the sky; and the lamp glows with the additive
// sprites, in both passes. The lamps are an instance set, one record per Medium lamp (12,800,
// ./lamps.ts), drawn from the engine's visible list: the posts for its near part only.
import { addLayer, addSet, drawSet, setCount, setNear, tier } from '../engine';
import { ADD, drawInst, gl, OPAQUE, prog, state, TWO_SIDED } from '../gl';
import { O_GROUND, O_SPRITES } from '../contracts';
import { FEAT_GND_POSTS } from '../features';
import { LAMP_COUNT, lampRecords } from './lamps';
import disc from './ground.glsl';
import lamp from './lamp.glsl';

/** Compiles the programs, registers the lamp set and the three layers. Called once after boot(). */
export function init(): void {
  const recs = new Float32Array(4 * LAMP_COUNT);
  const cellOf = new Uint16Array(LAMP_COUNT);
  lampRecords(recs, cellOf);
  // Near radius 760 m (where the posts have faded out); the head reaches 2.6 m and a glow a few
  // metres beyond the pole's cell, 9 m up.
  const set = addSet(recs, 1, cellOf, 760, 8, 12);
  const refl = prog(disc);
  const fake = prog(disc, '#define FAR\n');
  const glows = prog(lamp, '#define FAR\n');
  if (FEAT_GND_POSTS) {
    // Registered before the disc: equal orders draw in registration order.
    const posts = prog(lamp);
    addLayer(O_GROUND, () => {
      gl.useProgram(posts);
      state(OPAQUE);
      drawSet(set, tier > 1 ? 216 : 108, 0, setNear(set));
    }, 1);
  }
  addLayer(O_GROUND, () => {
    gl.useProgram(tier ? refl : fake);
    state(TWO_SIDED);
    drawInst(null, 4320, 1);
  });
  addLayer(O_SPRITES, () => {
    gl.useProgram(glows);
    state(ADD);
    drawSet(set, tier > 1 ? 12 : 6, 0, setCount(set));
  }, 1);
}
