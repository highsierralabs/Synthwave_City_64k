// The camera's keys with a switch off (review round 2, finding 18). Unit tests load src/features.ts
// with every switch on (vitest.config.mjs); here one switch is turned off by mocking the module for a
// fresh import of the rig. With FEAT_VIEWS off, 1 to 6 do nothing, so they must be left to the
// browser (keyDown false, so index.ts does not prevent their default action), the way P follows
// FEAT_PHOTO and H follows FEAT_STATS.
import { afterEach, describe, expect, it, vi } from 'vitest';

async function rigWith(off: string[]): Promise<typeof import('../../src/camera/rig')> {
  vi.resetModules();
  vi.doMock('../../src/features', async (original) => {
    const all = { ...(await original<Record<string, boolean>>()) };
    for (const name of off) all[name] = false;
    return all;
  });
  return import('../../src/camera/rig');
}

const DIGITS = ['Digit1', 'Digit6', 'Numpad1', 'Numpad6'];

describe('viewpoint keys follow FEAT_VIEWS', () => {
  afterEach(() => {
    vi.doUnmock('../../src/features');
  });

  it('with FEAT_VIEWS off, 1 to 6 (both rows) are not taken, pressed or repeated', async () => {
    const rig = await rigWith(['FEAT_VIEWS']);
    for (const code of DIGITS) {
      expect(rig.keyDown(code, false), code).toBe(false);
      expect(rig.keyDown(code, true), code + ' repeat').toBe(false);
    }
    // Other keys are unchanged: W is held, Space is taken.
    expect(rig.keyDown('KeyW', false)).toBe(true);
    expect(rig.keyDown('Space', true)).toBe(true);
  });

  it('with FEAT_VIEWS on, they are taken (a repeat does not glide, so no plan is needed)', async () => {
    const rig = await rigWith([]);
    for (const code of DIGITS) expect(rig.keyDown(code, true), code).toBe(true);
    expect(rig.keyDown('Digit7', true)).toBe(false);
  });
});
