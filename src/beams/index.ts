// The beams layer (plans/T09-beams.md): pillars over every megatower and many plazas, searchlights
// sweeping from roofs and plaza rings, laser fans over downtown, a flare at the foot of each.
//
// The records are packed once (./pack.ts) and every beam moves in the vertex shader (dir.glsl,
// beams.glsl). One set, one draw per pass, ribbons and flares together. The layer fills its own
// list once a frame, at its first draw (the camera and the view planes are this frame's by then):
// lit at this tier, inside the far fade, and in view with a reach of its own length, pillars
// first, so the mirror pass draws just that prefix.
import { ADD, gl, prog, state } from '../gl';
import { addLayer, addSet, commitList, discSeen, drawSet, frames, setList, tier } from '../engine';
import { F, O_BEAMS, P, P_X, P_Z, S, S_SEED, U_FADE } from '../contracts';
import { siteCount, siteData } from '../plan/index';
import { hashInts } from '../rand';
import dirSrc from './dir.glsl';
import beamSrc from './beams.glsl';
import { BR_N, beamCount, beamMasks, beamRecs, packBeams, pillarCount, wrapDelta } from './pack';

let set = 0;
let mainProg: WebGLProgram;
let mirrorProg: WebGLProgram;
let listed = 0;
let listedPillars = 0;
let listedFrame = -1;

/** Compiles the programs, registers the set and the layer. Called once by the app after boot(). */
export function init(): void {
  // The original's layer seed: hashInts(seed, hashText('beams')), hashText('beams') = 93610660.
  packBeams(siteData, siteCount, hashInts(S[S_SEED]!, 93610660));
  set = addSet(beamRecs, 7, null, 0);
  const src = dirSrc + beamSrc;
  mainProg = prog(src);
  mirrorProg = prog(src, '#define MIRROR\n');
  addLayer(O_BEAMS, draw, 1);
}

function fill(): void {
  const list = setList(set), r1 = F[U_FADE + 1]!;
  let n = 0;
  listedPillars = 0;
  for (let i = 0; i < beamCount; i++) {
    const o = i * BR_N;
    const x = wrapDelta(beamRecs[o]! - P[P_X]!), z = wrapDelta(beamRecs[o + 2]! - P[P_Z]!);
    // A pillar reaches only its glow and flare sideways; a leaning beam as far as it is long.
    // DEV: ?beamkind=n lists one kind only (fill measurements).
    if (DEV && location.search.includes('beamkind=') && !location.search.includes('beamkind=' + beamRecs[o + 3])) continue;
    if (beamMasks[i]! >> tier & 1 && x * x + z * z < r1 * r1
      && discSeen(x, z, i < pillarCount ? 150 : beamRecs[o + 4]!, beamRecs[o + 1]! + beamRecs[o + 4]!)) {
      list[n++] = i;
      if (i < pillarCount) listedPillars = n;
    }
  }
  commitList(set, n);
  listed = n;
}

function draw(pass: number): void {
  if (listedFrame != frames) listedFrame = frames, fill();
  gl.useProgram(pass ? mirrorProg : mainProg);
  state(ADD);
  drawSet(set, 102, 0, pass ? listedPillars : listed);
}
