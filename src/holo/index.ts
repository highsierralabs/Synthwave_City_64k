// Holograms (plans/T10-holograms.md): floating advert panels with their projectors, wire solids
// over the plazas, ticker rings round the megatowers. Owner: T10.
//
// DEV review aid: ?holoAtlas=1 lays the advert atlas over the page with the inks re-coloured
// (A magenta, B cyan, white-hot white), as the original's previewAtlas did.
import { ADD, bindTex, canvasTex, floatTex, gl, prog, state } from '../gl';
import { addLayer, addSet, cellTop, drawSet, setCount, setNear, touch } from '../engine';
import { O_HOLO, S, S_SEED, TEX_ATLAS } from '../contracts';
import { FEAT_HOLO_STAGE, FEAT_HOLO_TICKERS, FEAT_HOLO_WIRES } from '../features';
import { siteCount, sites } from '../plan/index';
import { layerSeed, rngSeed } from '../rand';
import { drawAtlas } from './atlas';
import { cells, pack, reach, recs, top } from './pack';
import { WIRE_STRIDE, wireMesh } from './wire';
import panelSrc from './panel.glsl';
import tickerSrc from './ticker.glsl';
import wireSrc from './wire.glsl';

let panels = 0;
let tickers = 0;
let wires = 0;
let tickerProg: WebGLProgram;
let wireProg: WebGLProgram;
let wireTex: WebGLTexture;
let atlas: WebGLTexture;
let near: WebGLProgram;
let far: WebGLProgram;

/** Compiles the programs, registers sets, layers and updates with the engine. Called once by the app
 *  after boot(), before run(). */
export function init(): void {
  rngSeed(layerSeed(S[S_SEED]!, 'holograms'));
  const t0 = DEV ? performance.now() : 0;
  const canvas = drawAtlas(touch || (DEV && location.search.includes('holoSize=1024')) ? 1024 : 2048);
  if (DEV) {
    const ms = performance.now() - t0;
    console.warn(`holo: atlas ${canvas.width} drawn in ${ms.toFixed(0)} ms`);
    if (location.search.includes('holoAtlas=1')) {
      const v = document.createElement('canvas');
      v.width = v.height = canvas.width;
      const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.width);
      const p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i]!, g = p[i + 1]!, b = p[i + 2]!;
        p[i] = Math.min(255, r + g * 0.1 + b);
        p[i + 1] = Math.min(255, r * 0.17 + g * 0.94 + b);
        p[i + 2] = Math.min(255, r * 0.84 + g + b);
      }
      v.getContext('2d')!.putImageData(d, 0, 0);
      v.style.cssText = 'position:fixed;left:0;top:0;width:100vmin;height:100vmin;z-index:9';
      document.body.append(v);
    }
  }
  atlas = canvasTex(canvas);

  // ---- the records (pack.ts): 0 panels, 1 tickers
  pack(sites, siteCount, cellTop);
  const set = (j: number, nearRadius: number): number => addSet(new Float32Array(recs[j]!), j ? 3 : 4, new Uint16Array(cells[j]!), nearRadius, reach[j], top[j]);
  panels = set(0, 300);
  near = prog(panelSrc);
  far = prog(panelSrc, '#define FAR\n');
  if (FEAT_HOLO_TICKERS) {
    tickers = set(1, 0);
    tickerProg = prog(tickerSrc);
  }
  if (FEAT_HOLO_WIRES) {
    wires = set(2, 0);
    wireProg = prog(wireSrc);
    // 1024 texels a row (wire.glsl mesh()).
    wireTex = floatTex(1024, 14, wireMesh());
  }
  addLayer(O_HOLO, draw, 1);
}

function draw(pass: number): void {
  state(ADD);
  // Bound at every draw because the wire draw below takes unit 3 for its mesh. (gl.ts creates and
  // resizes textures on its scratch unit 7 since 2026-12-06, so that is no longer the reason.)
  bindTex(TEX_ATLAS, atlas);
  const n = setNear(panels);
  gl.useProgram(far);
  // The mirror pass shows the near panels only, through the FAR program.
  if (pass) return drawSet(panels, 12, 0, n);
  drawSet(panels, 12, n, setCount(panels) - n);
  gl.useProgram(near);
  drawSet(panels, 18, 0, n);
  if (FEAT_HOLO_TICKERS) {
    gl.useProgram(tickerProg);
    drawSet(tickers, 24, 0, setCount(tickers));
  }
  if (FEAT_HOLO_WIRES) {
    // The wire mesh takes the atlas's unit for this draw; the next draw binds the atlas again.
    gl.useProgram(wireProg);
    bindTex(TEX_ATLAS, wireTex);
    drawSet(wires, WIRE_STRIDE + (FEAT_HOLO_STAGE ? 6 : 0), 0, setCount(wires));
  }
}
