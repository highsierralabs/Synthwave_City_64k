// The entry of the shipped file: the boot order (plans/T13-app-shell.md M1 and its Decision log;
// behaviour.md APP-01; design 5.6). Owner: T13. The page and everything the user sees is src/app.
//
// The title and "Booting the grid" are painted first, then "Surveying the city" before boot (the
// plan and the context). Then "Raising the towers", and every init back to back: prog() only
// queues each program, and run() waits for the links (gl.ts ready(), polled once a frame), so the
// page keeps painting that status through the compile, and a paint between inits would only delay
// queueing (orchestrator's measurement: 1,919 to 1,754 ms to the first frame without them).
// Nothing draws before run's loop starts.
import { appAction, appBoot, appFail, appPage, appReady, appStatus } from './app/index';
import { boot, run } from './engine';
import { govInit } from './gov';
import { cameraInit, cameraInput } from './camera/index';
import { init as post } from './post/index';
import { init as sky } from './sky/index';
import { init as ground } from './ground/index';
import { init as buildings } from './buildings/index';
import { init as street } from './street/index';
import { init as air } from './air/index';
import { init as beams } from './beams/index';
import { init as holo } from './holo/index';

/** Resolves after the next paint. */
const paint = (): Promise<unknown> => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));

async function start(): Promise<void> {
  const canvas = appPage();
  await paint();
  appStatus(1);
  await paint();
  if (!boot(canvas)) return appFail(0);
  appBoot();
  appStatus(2);
  post();
  sky();
  ground();
  buildings();
  street();
  air();
  beams();
  holo();
  govInit();
  cameraInit(canvas, appAction);
  // No camera input behind the first title, as whenever the menu is open (review round 2, finding
  // 7); ENTER turns it on. After cameraInit, not before: cameraInput(false) gives back pointer lock,
  // and before init it compared an undefined element with WebKit's undefined pointerLockElement and
  // called the exitPointerLock that WebKit on a phone does not have (M5).
  cameraInput(false);
  run();
  appReady();
}

// An error thrown outside start(), in a frame before the menu (the engine's loop, appReady's polls),
// shows the start-up failure message too (review round 3, finding 1). onerror's first argument is
// the message; after the menu appFail writes only into the hidden loading line.
onerror = appFail;
start().catch(appFail);
