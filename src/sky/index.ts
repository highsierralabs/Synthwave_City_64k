// The sky (plans/T04-sky.md): gradient, striped sun, stars, wireframe mountains, haze. Owner: T04.
// One full-screen triangle at depth 1 after every opaque layer, in both passes: the main program,
// and the MIRROR variant of the same source for the mirror pass (sky.glsl says what it leaves out).
import { O_SKY } from '../contracts';
import { addLayer } from '../engine';
import { gl, prog, SKY, state, tri } from '../gl';
import src from './sky.glsl';

/** Compiles the programs, registers sets, layers and updates with the engine. Called once by the app
 *  after boot(), before run(). */
export function init(): void {
  const main = prog(src);
  const mirror = prog(src, '#define MIRROR\n');
  addLayer(O_SKY, (pass) => {
    gl.useProgram(pass ? mirror : main);
    state(SKY);
    tri();
  }, 1);
}
