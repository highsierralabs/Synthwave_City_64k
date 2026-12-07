// Street life (plans/T07-street-life.md): cars, motorcycles, their lamps, the light they throw on the
// road, far traffic, people. Owner: T07.
//
// Nothing is stored per car or per person: lanes.ts holds the original's lane and alley tables, and
// an update writes, each frame, which chunks of which lanes (and which block faces and cells) may
// be seen; the shaders work out the rest from the clock. Four draws in the main pass, one in the
// mirror:
//   bodies   opaque, the near cars' list, indexed mesh (O_STREET)
//   people   opaque, the people list (O_STREET; not at Low)
//   lamps    additive, the near cars' list; in the mirror its near part only (O_SPRITES)
//   far      additive, one quad per road, 80 instances (O_SPRITES)
import { addLayer, addSet, addUpdate, cellSeen, commitList, drawSet, laneSpan, onTier, setCount, setList, setMesh, setNear, setRecords, SPAN } from '../engine';
import { ADD, gl, prog, state, TWO_SIDED } from '../gl';
import { F, O_SPRITES, O_STREET, P, P_X, P_Y, P_Z, S, S_SEED, U_RES, U_TIME } from '../contracts';
import { layerSeed } from '../rand';
import { ALLEY, buildAlleys, buildLanes, CAR_CAP, CARS, CHUNK, fillCars, fillPeople, LANE, PEOPLE_CAP, PEOPLE_K } from './lanes';
import carSrc from './car.glsl';
import bodySrc from './body.glsl';
import lampSrc from './lamp.glsl';
import farSrc from './far.glsl';
import peopleSrc from './people.glsl';
import { FEAT_BLOCK_PEOPLE } from '../features';

// The vehicle mesh: 17 profile points (body 5, cabin 4, two axles 4 each), each 9 characters: the
// car's x, y, half width, the van's, the motorcycle's. x is (code - 80) / 16, y and the half width
// (code - 35) / 40, metres. Each part is its profile extruded to +-half width (34 vertices).
const MESH = ',+I%/L?9*,EI%SL?H*^AIhSLTK*t7I{MLaL*t+I{/L_5*4?E%RKFG+_?EvRKQG+RU=iwHRd)@U=&wHLd)a#Jf#MV#&l#Jr#Ma#&l>Jr@Ma=&a>Jf@MV=&4#J.#M@#&?#J:#MJ#&?>J:@MJ=&4>J.@M@=&';

/** Compiles the programs, registers the sets, the layers and the update. Called once after boot(). */
export function init(): void {
  const seed = layerSeed(S[S_SEED]!, 'streetlife');
  buildLanes(seed, F[U_RES + 3]!);
  if (FEAT_BLOCK_PEOPLE) buildAlleys();
  // Two sets with the same lane table and the same list: the bodies' carries the indexed mesh.
  const bodies = addSet(LANE, 1, null, 0, 0, 0, CHUNK, CAR_CAP);
  const lamps = addSet(LANE, 1, null, 0, 0, 0, CHUNK, CAR_CAP);
  const people = addSet(ALLEY, 4, null, 0, 0, 0, PEOPLE_K, PEOPLE_CAP);
  onTier(() => {
    buildLanes(seed, F[U_RES + 3]!);
    setRecords(bodies, LANE);
    setRecords(lamps, LANE);
  });

  // The mesh: per vertex the car (xyz, part), the van and the motorcycle; per part its two caps
  // (fans) and the quads round its profile, less the faces nobody sees: the cabin's floor, the
  // axles' tops and bottoms (34 vertices, 126 indices, as the original's).
  const verts = new Float32Array(340);
  const index: number[] = [];
  let v = 0, point = 0;
  [5, 4, 4, 4].forEach((n, part) => {
    for (let s = -1; s < 2; s += 2) {
      for (let i = 0; i < n; i++, v++) {
        for (let k = 0; k < 9; k++) {
          const c = MESH.charCodeAt((point + i) * 9 + k);
          verts[v * 10 + k + (k > 2 ? 1 : 0)] = k % 3 ? (c - 35) / 40 * (k % 3 > 1 ? s : 1) : (c - 80) / 16;
        }
        verts[v * 10 + 3] = Math.min(part, 2);
      }
    }
    const b = v - 2 * n;
    for (let i = 0; i < n; i++) {
      if (i > 1) index.push(b, b + i - 1, b + i, b + n, b + n + i - 1, b + n + i);
      const k = (i + 1) % n;
      if (part < 1 || (part < 2 ? i : i & 1)) index.push(b + i, b + k, b + n + k, b + i, b + n + k, b + n + i);
    }
    point += n;
  });
  setMesh(bodies, verts, [4, 3, 3], new Uint16Array(index));

  const body = prog(carSrc + bodySrc);
  const lamp = prog(carSrc + lampSrc);
  const far = prog(carSrc + farSrc);
  const walker = prog(peopleSrc);

  const update = (): void => {
    fillCars(setList(lamps), setList(bodies), laneSpan, SPAN, P[P_X]!, P[P_Y]!, P[P_Z]!, F[U_TIME + 1]!);
    commitList(lamps, CARS[0]!, CARS[1]!);
    commitList(bodies, CARS[2]!);
    commitList(people, F[U_RES + 2]! ? fillPeople(setList(people), laneSpan, SPAN, cellSeen,
      P[P_X]!, P[P_Y]!, P[P_Z]!, F[U_RES + 3]!) : 0);
  };
  addUpdate(update);
  if (DEV && location.search.includes('t07bench')) {
    // DEV: the cost of building the lists (and their uploads), the mean of 1000 runs, each frame.
    addUpdate(() => {
      const t0 = performance.now();
      for (let i = 0; i < 1000; i++) update();
      console.warn(`T07 update: ${((performance.now() - t0) / 1000).toFixed(4)} ms`);
    });
  }

  addLayer(O_STREET, () => {
    state(TWO_SIDED);
    gl.useProgram(body);
    drawSet(bodies, index.length, 0, setCount(bodies));
    gl.useProgram(walker);
    drawSet(people, 6, 0, setCount(people));
  });
  addLayer(O_SPRITES, (pass) => {
    state(ADD);
    gl.useProgram(lamp);
    drawSet(lamps, 18, 0, pass ? setNear(lamps) : setCount(lamps));
    if (pass) return;
    // The far quads: 80 instances, 40 entries of 2 (the entries are not read; the set binds the
    // lane table to unit 4).
    gl.useProgram(far);
    drawSet(lamps, 6, 0, 80 / CHUNK);
  }, 1);
}
