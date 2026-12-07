// STUB by T00, owned by T12, which replaces this file: the tour, free look, free flight, collision
// and input (plans/T12-camera.md). The camera writes P (contracts.ts) from an update registered
// with the engine's addUpdate, and S[S_MODE].

/** Live: the camera's speed in metres per second, for the stats overlay. */
export let cameraSpeed = 0;

/** Starts the tour, registers the update that writes P, and listens for input on `element` and
 *  the window. Reports what happened to the app through onAction(action) with the ACT_* codes of
 *  contracts.ts. */
export function cameraInit(element: HTMLElement, onAction: (action: number) => void): void {
  void element;
  void onAction;
  cameraSpeed = 0;
}

/** 0 the tour (Back to tour), 1 free flight (contracts.ts MODE_*). */
export function cameraMode(mode: number): void {
  void mode;
}

/** Glides to viewpoint n, 0 to 5. */
export function cameraView(n: number): void {
  void n;
}

/** Turns input on or off (off while the app's menu is open; Escape is still reported). */
export function cameraInput(on: boolean): void {
  void on;
}
