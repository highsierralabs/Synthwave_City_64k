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

  // Review round 3, finding 9: a pad that connected before cameraInit installed its listener (its
  // gamepadconnected event went unheard) is still polled: getGamepads already lists it.
  it('a pad connected before cameraInit flies the camera without a connection event', async () => {
    vi.resetModules();
    const updates: ((dt: number, time: number) => void)[] = [];
    vi.doMock('../../src/engine', () => ({ addUpdate: (fn: (dt: number, time: number) => void) => updates.push(fn) }));
    const button = { value: 0, pressed: false };
    const stick = { axes: [0, -1, 0, 0], buttons: Array.from({ length: 8 }, () => button) };
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('addEventListener', () => {});
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { addEventListener: () => {}, pointerLockElement: null });
    // Chromium lists four slots, empty ones null.
    vi.stubGlobal('navigator', { getGamepads: () => [null, stick, null, null] });
    try {
      const c = await import('../../src/contracts');
      const plan = await import('../../src/plan/index');
      c.S[c.S_SEED] = 1984;
      plan.buildPlan(1984);
      const rig = await import('../../src/camera/rig');
      const cam = await import('../../src/camera/index');
      const el = { style: {}, addEventListener: () => {} } as unknown as HTMLElement;
      cam.cameraInit(el, () => {});
      cam.cameraInput(true);
      for (let i = 1; i <= 30; i++) updates[0]!(1 / 60, i / 60);
      expect(rig.phase).toBe(3);
    } finally {
      vi.unstubAllGlobals();
      vi.doUnmock('../../src/engine');
    }
  });

  // Review round 2, finding 11: with two pads connected, one usable and one with fewer than four
  // axes, disconnecting the usable one must not leave its last stick values applied (the count of
  // connected pads stays above zero, so the disconnect handler alone did not clear them).
  it('a usable pad that disconnects while an unusable one stays leaves no stick held', async () => {
    vi.resetModules();
    const updates: ((dt: number, time: number) => void)[] = [];
    vi.doMock('../../src/engine', () => ({ addUpdate: (fn: (dt: number, time: number) => void) => updates.push(fn) }));
    const listeners: Record<string, () => void> = {};
    const on = (type: string, fn: () => void): void => {
      listeners[type] = fn;
    };
    const button = { value: 0, pressed: false };
    // Right stick fully right (turns), left stick fully forward: a standard-mapping pad.
    const usable = { axes: [0, -1, 1, 0], buttons: Array.from({ length: 8 }, () => button) };
    const small = { axes: [0.9, 0.9], buttons: Array.from({ length: 4 }, () => button) };
    let connected: unknown[] = [usable, small];
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('addEventListener', on);
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { addEventListener: on, pointerLockElement: null });
    vi.stubGlobal('navigator', { getGamepads: () => connected });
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
      listeners.gamepadconnected!();
      let t = 0;
      const step = (n: number): void => {
        for (let i = 0; i < n; i++) updates[0]!(1 / 60, (t += 1 / 60));
      };
      step(30);
      expect(rig.phase).toBe(3); // the stick took the camera into free flight
      // The usable pad goes; the small one stays (getGamepads keeps a null in its slot).
      connected = [null, small];
      listeners.gamepaddisconnected?.(); // the browser fires it; the camera need not listen (round 3)
      step(300); // let the flight's speed settle (it eases)
      const x = c.P[c.P_X]!, z = c.P[c.P_Z]!, yaw = c.P[c.P_YAW]!;
      step(60);
      const wrap = (d: number): number => d - c.TILE * Math.round(d / c.TILE);
      expect(Math.hypot(wrap(c.P[c.P_X]! - x), wrap(c.P[c.P_Z]! - z)), 'metres flown in the second after').toBeLessThan(0.01);
      expect(Math.abs(c.P[c.P_YAW]! - yaw), 'radians turned in the second after').toBeLessThan(1e-6);
    } finally {
      vi.unstubAllGlobals();
      vi.doUnmock('../../src/engine');
    }
  });
  // Review round 4, finding 1: where a permissions policy forbids gamepads (a cross-origin frame),
  // getGamepads throws SecurityError; cameraInit must still finish, and nothing polls.
  it('a getGamepads that throws does not stop cameraInit, and is not polled', async () => {
    vi.resetModules();
    const updates: ((dt: number, time: number) => void)[] = [];
    vi.doMock('../../src/engine', () => ({ addUpdate: (fn: (dt: number, time: number) => void) => updates.push(fn) }));
    let calls = 0;
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('addEventListener', () => {});
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { addEventListener: () => {}, pointerLockElement: null });
    vi.stubGlobal('navigator', {
      getGamepads: () => {
        calls++;
        throw Object.assign(new Error('Access to the feature "gamepad" is disallowed by permissions policy.'), { name: 'SecurityError' });
      },
    });
    try {
      const c = await import('../../src/contracts');
      const plan = await import('../../src/plan/index');
      c.S[c.S_SEED] = 1984;
      plan.buildPlan(1984);
      const cam = await import('../../src/camera/index');
      const el = { style: {}, addEventListener: () => {} } as unknown as HTMLElement;
      expect(() => cam.cameraInit(el, () => {})).not.toThrow();
      cam.cameraInput(true);
      const before = calls;
      for (let i = 1; i <= 30; i++) updates[0]!(1 / 60, i / 60);
      expect(calls - before).toBe(0);
    } finally {
      vi.unstubAllGlobals();
      vi.doUnmock('../../src/engine');
    }
  });

  // Review round 4, finding 7: after the last pad goes, getGamepads is not called every frame for
  // the rest of the session; a pad connecting again starts the poll again.
  it('stops polling once no pad is left, and polls again after a new connection', async () => {
    vi.resetModules();
    const updates: ((dt: number, time: number) => void)[] = [];
    vi.doMock('../../src/engine', () => ({ addUpdate: (fn: (dt: number, time: number) => void) => updates.push(fn) }));
    const listeners: Record<string, () => void> = {};
    const on = (type: string, fn: () => void): void => {
      listeners[type] = fn;
    };
    const button = { value: 0, pressed: false };
    const pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 8 }, () => button) };
    let connected: unknown[] = [pad, null, null, null];
    let calls = 0;
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('addEventListener', on);
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { addEventListener: on, pointerLockElement: null });
    vi.stubGlobal('navigator', {
      getGamepads: () => {
        calls++;
        return connected;
      },
    });
    try {
      const c = await import('../../src/contracts');
      const plan = await import('../../src/plan/index');
      c.S[c.S_SEED] = 1984;
      plan.buildPlan(1984);
      const cam = await import('../../src/camera/index');
      const el = { style: {}, addEventListener: () => {} } as unknown as HTMLElement;
      cam.cameraInit(el, () => {});
      cam.cameraInput(true);
      let t = 0;
      const step = (n: number): number => {
        const before = calls;
        for (let i = 0; i < n; i++) updates[0]!(1 / 60, (t += 1 / 60));
        return calls - before;
      };
      expect(step(60)).toBe(60);
      connected = [null, null, null, null];
      listeners.gamepaddisconnected?.();
      expect(step(60), 'calls in the second after the last pad went').toBeLessThanOrEqual(1);
      connected = [null, pad, null, null];
      listeners.gamepadconnected!();
      expect(step(60)).toBe(60);
    } finally {
      vi.unstubAllGlobals();
      vi.doUnmock('../../src/engine');
    }
  });
});
