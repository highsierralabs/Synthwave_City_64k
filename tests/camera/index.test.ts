// The camera's DOM side (src/camera/index.ts) with the engine and the browser stubbed: while the
// menu has input off, a connected gamepad must not move the camera (review round 1, finding 8; the
// original detaches its whole input binding, gamepad poll included, when the menu opens).
import { describe, expect, it, vi } from 'vitest';

describe('gamepad and the menu', () => {
  it('a deflected stick does not leave the tour while input is off, and does once it is on', async () => {
    vi.resetModules();
    const updates: ((dt: number, time: number) => void)[] = [];
    vi.doMock('../../src/engine', () => ({ addUpdate: (fn: (dt: number, time: number) => void) => updates.push(fn) }));
    const listeners: Record<string, () => void> = {};
    const on = (type: string, fn: () => void): void => {
      listeners[type] = fn;
    };
    // Left stick fully forward, nothing else: a standard-mapping pad (four axes, eight buttons).
    const button = { value: 0, pressed: false };
    const stick = { axes: [0, -1, 0, 0], buttons: Array.from({ length: 8 }, () => button) };
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('addEventListener', on);
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { addEventListener: on, pointerLockElement: null });
    vi.stubGlobal('navigator', { getGamepads: () => [stick] });
    try {
      const c = await import('../../src/contracts');
      const plan = await import('../../src/plan/index');
      c.S[c.S_SEED] = 1984;
      plan.buildPlan(1984);
      const rig = await import('../../src/camera/rig');
      const cam = await import('../../src/camera/index');
      const el = { style: {}, addEventListener: () => {} } as unknown as HTMLElement;
      cam.cameraInit(el, () => {});
      listeners.gamepadconnected!();
      expect(updates.length).toBe(1);
      cam.cameraInput(false);
      for (let i = 1; i <= 30; i++) updates[0]!(1 / 60, i / 60);
      expect(rig.phase).toBe(0);
      cam.cameraInput(true);
      updates[0]!(1 / 60, 31 / 60);
      expect(rig.phase).toBe(3);
    } finally {
      vi.unstubAllGlobals();
      vi.doUnmock('../../src/engine');
    }
  });
});
