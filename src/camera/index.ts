// The camera: the tour, free look, free flight, collision and input (plans/T12-camera.md). Owner:
// T12. This file is the only one of src/camera that touches the DOM or the engine: it registers
// the update and forwards browser events, as plain numbers, to the pure rig (rig.ts), which writes
// P and S[S_MODE]. Pointer lock and the focus rule live here.
import { ACT_MENU, ACT_TOUR, S, S_MOTION } from '../contracts';
import { addUpdate } from '../engine';
import { FEAT_GAMEPAD } from '../features';
import { camStep, goView, keyDown, keyUp, OUT, pad, phase, pointer, resetInput, rigInit, setMode, speed, wheel } from './rig';
import { angle, TOUR } from './tour';

declare global {
  interface Window {
    /** DEV: the camera's actions so far and its phase, for tests/camera scenarios. */
    __C?: { actions: number[]; phase: () => number; look: () => number[]; speed: () => number; motion: () => number };
  }
}

/** Live: the camera's speed in metres per second, for the stats overlay. */
export let cameraSpeed = 0;

let element: HTMLElement;
let report: (action: number) => void;
let inputOn = 1;
let lastMenu = -1e9;
let locked = 0;
let releasing = 0;
/** 1 while a gamepad is there (seen at start, or connected since); the update polls getGamepads. */
let pads = 0;

/** The menu, once per Escape: the browser may report one press twice (the key, and the pointer
 *  lock it ends), so two reports within 350 ms are one. */
function menu(): void {
  if (performance.now() - lastMenu > 350) report(ACT_MENU);
  lastMenu = performance.now();
}

/** Gives back pointer lock without reporting it as a request for the menu. */
function release(): void {
  if (document.pointerLockElement == element) {
    releasing = 1;
    document.exitPointerLock();
  }
}

/** Asks for pointer lock (free flight with a mouse), unless it is held already. A refusal is
 *  ignored (String is a do-nothing handler): the held-button look stays. */
function lock(): void {
  if (document.pointerLockElement != element) element.requestPointerLock()?.catch(String);
}

/** The four pointer events, told apart by the eighth letter of their type: pointer(d)own,
 *  pointer(m)ove, pointer(u)p, pointer(c)ancel. Only the left mouse button counts. */
function onPointer(e: PointerEvent): void {
  // 0 down, 1 move, 2 up, 3 cancel. A move or a press needs input on; a release always counts.
  const mouse = e.pointerType == 'mouse' ? 1 : 0, kind = 'dmuc'.indexOf(e.type[7]!);
  if (kind == 1 ? inputOn : !(mouse && e.button) && (kind || inputOn)) {
    if (!(kind || mouse)) e.preventDefault();
    // A double click leaves the tour for free flight, which a mouse flies with pointer lock: the
    // press that just ended is the gesture the browser asks for.
    if (pointer(kind, e.pointerId, mouse, e.clientX, e.clientY, kind == 1 ? e.movementX : e.timeStamp, e.movementY, locked) && mouse) lock();
    if (!kind) {
      // Capture throws while the pointer is locked (InvalidStateError) [O: T12, npm run input], so
      // it comes first. On the tour a click is a drag to look around, or half a double click: no
      // lock yet.
      document.pointerLockElement || element.setPointerCapture(e.pointerId);
      if (mouse && phase > 2) lock();
    }
  }
}

/** Starts the tour, registers the update that writes P, and listens for input on `el` and the
 *  window. Reports what happened to the app through onAction(action) with the ACT_* codes of
 *  contracts.ts. */
export function cameraInit(el: HTMLElement, onAction: (action: number) => void): void {
  element = el;
  report = onAction;
  if (DEV) {
    // The harness has no app to keep S[S_MOTION] live; read the emulated preference here.
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) S[S_MOTION] = 1;
    const actions: number[] = [];
    window.__C = {
      actions,
      phase: () => phase,
      look: () => [angle(OUT[3]! - TOUR[3]!), OUT[4]! - TOUR[4]!],
      speed: () => speed,
      motion: () => S[S_MOTION]!,
    };
    report = (a) => {
      actions.push(a);
      onAction(a);
    };
  }
  // A mouse still locked on the way back to the tour would take over again at its next twitch.
  rigInit((a) => {
    if (a == ACT_TOUR) release();
    report(a);
  });
  addUpdate((dt, time) => {
    if (FEAT_GAMEPAD && pads && inputOn) {
      // The first pad in the standard mapping (four axes, eight buttons or more). Not while the
      // menu has input off (the original detaches its input, poll included): PAD stays zeroed.
      // Zeroed first, so no usable pad left (one went, an unusable one stays) holds no stick (review
      // round 2, finding 11).
      // The poll stops once no pad at all is left (review round 4, finding 7); the next
      // gamepadconnected starts it again.
      const list = navigator.getGamepads();
      pad(0, 0, 0, 0, 0, 0, 0);
      pads = 0;
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        if (g) pads = 1;
        if (g && g.axes.length > 3 && g.buttons.length > 7) {
          const b = g.buttons;
          pad(g.axes[0]!, g.axes[1]!, g.axes[2]!, g.axes[3]!, b[6]!.value, b[7]!.value, b[0]!.pressed || b[5]!.pressed ? 1 : 0);
          break;
        }
      }
    }
    camStep(dt, time);
    cameraSpeed = speed;
  }, 1); // the camera's update: first, and the view is computed right after it (engine addUpdate)
  el.style.touchAction = 'none';
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Escape is reported wherever the focus is, and never cancelled: the browser may need it too.
    if (e.code == 'Escape') {
      if (!e.repeat) menu();
    } else if (inputOn && !document.activeElement!.matches('input,textarea,select,button,a,[contenteditable]') && keyDown(e.code, e.repeat)) {
      // A focused button or field keeps its own keys: Space presses the button, digits type.
      e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => keyUp(e.code));
  addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', () => document.hidden && resetInput());
  document.addEventListener('pointerlockchange', () => {
    // Escape leaves pointer lock and the browser keeps that key press to itself, so losing the
    // lock without having asked to is reported as the menu.
    if (locked && !releasing) menu();
    locked = document.pointerLockElement == el ? 1 : 0;
    releasing = 0;
  });
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const) el.addEventListener(type, onPointer);
  // Only on the tour; otherwise the browser keeps the wheel (and ctrl + wheel page zoom).
  el.addEventListener('wheel', (e) => {
    if (inputOn && wheel(e.deltaY * (e.deltaMode == 1 ? 16 : e.deltaMode == 2 ? 400 : 1), e.ctrlKey)) e.preventDefault();
  }, { passive: false });
  if (FEAT_GAMEPAD) {
    // Polled once a pad has been seen: one the page saw before this listener (its event went
    // unheard; review round 3, finding 9) or one that connects later. A disconnect needs nothing:
    // each poll zeroes the pad first, and stops polling when none is left. getGamepads may be
    // missing (an insecure context in Firefox, where no connection event comes either), or throw
    // SecurityError where a permissions policy forbids gamepads (a cross-origin frame; review round
    // 4, finding 1), and then no connection event comes either: the pads stay unpolled.
    addEventListener('gamepadconnected', () => (pads = 1));
    try {
      pads = navigator.getGamepads().some((g) => g) ? 1 : 0;
    } catch {}
  }
}

/** 0 the tour (Back to tour), 1 free flight (contracts.ts MODE_*). */
export function cameraMode(mode: number): void {
  setMode(mode);
}

/** Glides to viewpoint n, 0 to 5. */
export function cameraView(n: number): void {
  goView(n);
}

/** Turns input on or off (off while the app's menu is open; Escape is still reported). Off drops
 *  everything held and gives back pointer lock. */
export function cameraInput(on: boolean): void {
  inputOn = on ? 1 : 0;
  if (!on) {
    resetInput();
    release();
  }
}
