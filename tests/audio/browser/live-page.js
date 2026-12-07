// Live test page for T11 (bundled by live.mjs, DEV true): the real engine on a canvas (no layers),
// the real radio, a full-page target for a real click. count.js counts nodes and automation calls.
import './count.js';
import { boot, frames, run } from '../../../src/engine.ts';
import { F, S, S_SOUND, S_STATION, U_BEAT, U_TIME } from '../../../src/contracts.ts';
import { audioHidden, audioMute, audioStart, audioStation } from '../../../src/audio/index.ts';
import { EMITTED } from '../../../src/audio/synth.ts';

const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
document.body.style.margin = '0';
document.body.append(canvas);
boot(canvas);
S[S_STATION] = 0;
S[S_SOUND] = 1;
addEventListener('pointerup', () => { window.__clicked = performance.now(); audioStart(); });
run();
window.T = {
  beat: () => [F[U_TIME + 2], F[U_BEAT + 1], F[U_BEAT + 2], F[U_BEAT], F[U_TIME + 3]],
  frames: () => frames,
  kicks: () => EMITTED.filter((v, i) => i % 3 === 1 && v === 0).length,
  mute: audioMute, station: audioStation, hidden: audioHidden,
};
window.__READY = true;
