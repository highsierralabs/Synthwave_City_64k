// STUB by T00, owned by T13, which replaces this file: the entry of the shipped file
// (plans/T13-app-shell.md). The stub wires every module the way the app will, so the whole program
// bundles, packs and runs from the first day: a canvas, boot, each module's init, the governor and
// the camera, then the loop.
import { appStart } from './app/index';
import { boot, run } from './engine';
import { govInit } from './gov';
import { cameraInit } from './camera/index';
import { audioStart } from './audio/index';
import { init as post } from './post/index';
import { init as sky } from './sky/index';
import { init as ground } from './ground/index';
import { init as buildings } from './buildings/index';
import { init as street } from './street/index';
import { init as air } from './air/index';
import { init as beams } from './beams/index';
import { init as holo } from './holo/index';

// The page is created by the payload: the viewport (without it a phone lays the page out 980 px wide).
document.head.innerHTML = '<meta name=viewport content="width=device-width,initial-scale=1">';
const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
document.body.style.cssText = 'margin:0;background:#000';
document.body.append(canvas);
if (boot(canvas)) {
  post();
  sky();
  ground();
  buildings();
  street();
  air();
  beams();
  holo();
  govInit();
  cameraInit(canvas, () => {});
  appStart();
  addEventListener('pointerup', audioStart);
  run();
} else document.body.append('This needs WebGL2.');
