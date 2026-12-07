// The towers and everything on their faces (plans/T06-buildings.md). Owner: T06.
//
// Three instance sets: square boxes, round boxes, aviation lights. The facade specification is
// computed once per box in spec.ts and read by the vertex stage. Each frame the engine's visible lists
// give the boxes in view, nearest cell first, with a near count: the near part is drawn with the full
// facade program, the rest with FAR (the same pixels: what it drops has faded to its average beyond
// the near radius), the mirror pass with MIRROR. Nothing per box on the CPU per frame.
import { FOV, O_BUILD, O_SPRITES, P, P_FOV, S, S_SEED } from '../contracts';
import { addLayer, addSet, addUpdate, drawSet, onResize, sceneH, sceneW, setCount, setNear, setNearRadius } from '../engine';
import { ADD, gl, OPAQUE, prog, state } from '../gl';
import { boxCell, boxCount, boxes, buildingCount, siteCount, sites } from '../plan/index';
import lightSrc from './lights.glsl';
import { buildRecords, lightCells, lightRecs, roundCells, roundRecs, squareCells, squareRecs, TPR_LIGHT, TPR_ROUND, TPR_SQUARE } from './spec';
import towerSrc from './tower.glsl';

let squareSet = 0;
let roundSet = 0;

// The near radius: beyond it every detail whose fade size is at most 1.6 m (shop interiors and
// shapes, sign glyphs and bulbs, plant lamps, helipad bars) has faded to its average at every pixel,
// screen corners included, so FAR draws the same picture. detail() is 0 once the footprint is 0.7 of
// the size; a pixel at the corner of the view spans 2 ty / h / (1 + tx^2 + ty^2) radians.
function nearRadius(w: number, h: number): void {
  const ty = Math.tan((P[P_FOV] || FOV) * Math.PI / 360), tx = ty * w / h;
  const r = 0.56 * h * (1 + tx * tx + ty * ty) / ty;
  setNearRadius(squareSet, r);
  setNearRadius(roundSet, r);
}

/** Compiles the programs, registers sets, layers and updates with the engine. Called once by the app
 *  after boot(), before run(). */
export function init(): void {
  buildRecords(S[S_SEED]!, boxes, boxCount, boxCell, buildingCount, sites, siteCount);
  // Boxes stay inside their cell's block; a spire may top the cell's rounded, capped height byte by
  // up to 60 m. A light's sprite reaches a few metres round its site, and a megatower's beacon sits
  // on that spire (seeds 7, 42, 2026: up to 35 m above the capped height + 12), so 60 + 12.
  squareSet = addSet(squareRecs, TPR_SQUARE, squareCells, 0, 0, 60);
  roundSet = addSet(roundRecs, TPR_ROUND, roundCells, 0, 0, 60);
  const lightSet = addSet(lightRecs, TPR_LIGHT, lightCells, 0, 12, 72);
  const full = prog(towerSrc);
  const far = prog(towerSrc, '#define FAR\n');
  const mirror = prog(towerSrc, '#define FAR\n#define MIRROR\n');
  const light = prog(lightSrc);
  addUpdate(() => nearRadius(sceneW, sceneH));
  onResize(nearRadius);
  // DEV: bfull=1 draws every face and wall segment with the full program, for the proof that the
  // face choice and FAR change no pixel.
  const bfull = DEV && new URLSearchParams(location.search).get('bfull') == '1';
  addLayer(O_BUILD, (pass) => {
    state(OPAQUE);
    for (let k = 0; k < 2; k++) {
      const s = k ? roundSet : squareSet, verts = (k ? 180 : 18) + (bfull ? (k ? 72 : 12) : 0);
      const near = bfull ? setCount(s) : setNear(s), count = setCount(s);
      gl.useProgram(pass ? mirror : full);
      drawSet(s, verts, 0, pass ? count : near);
      if (!pass) {
        gl.useProgram(far);
        drawSet(s, verts, near, count - near);
      }
    }
  }, 1);
  addLayer(O_SPRITES, () => {
    gl.useProgram(light);
    state(ADD);
    drawSet(lightSet, 6, 0, setCount(lightSet));
  }, 1);
}
