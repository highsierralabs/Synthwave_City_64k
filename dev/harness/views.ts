// Named camera views for the harness: the original's dev/views.ts (at 9e8f90c), derived from the
// plan's landmarks so they are the same for every task, plus four of this build's: edge (across
// the tile's edge), up and down (straight up and down) and far (high over the whole city).
// Owner: T00. Pose: x, y, z, yaw, pitch (contracts.ts P convention).
import { AVENUE_EVERY, CELL, LM_HEIGHT, LM_KIND, LM_N, LM_X, LM_Z, LMK_DOWNTOWN, LMK_MEGA, LMK_PLAZA, TILE } from '../../src/contracts';
import { landmarkCount, landmarks } from '../../src/plan/index';

/** x (or z) of the avenue centre line nearest a coordinate. */
function avenueNear(coord: number): number {
  const pitch = CELL * AVENUE_EVERY;
  return Math.round(coord / pitch) * pitch;
}

/** Yaw that looks from (x, z) towards (tx, tz). */
export function yawTowards(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - x), -(tz - z));
}

/** [x, z, height] of the first landmark of a kind, or the original's fallback (the tile's centre,
 *  300 m) when the plan has none. */
function landmark(kind: number, fallback: number[]): number[] {
  for (let i = 0; i < landmarkCount; i++) {
    const o = i * LM_N;
    if (landmarks[o + LM_KIND] === kind) return [landmarks[o + LM_X]!, landmarks[o + LM_Z]!, landmarks[o + LM_HEIGHT]!];
  }
  return fallback;
}

/** Every named view: name -> [x, y, z, yaw, pitch]. */
export function computeViews(): Record<string, number[]> {
  const downtown = landmark(LMK_DOWNTOWN, [TILE / 2, TILE / 2, 300]);
  const mega = landmark(LMK_MEGA, downtown);
  const plaza = landmark(LMK_PLAZA, downtown);
  const [dx, dz, dh] = downtown as [number, number, number];
  const [mx, mz] = mega as [number, number];
  const [px, pz] = plaza as [number, number];
  const ax = avenueNear(dx);
  const megaAx = avenueNear(mx + CELL);
  return {
    high: [ax, 650, dz + 1500, 0, -0.22],
    away: [ax, 650, dz - 1500, Math.PI, -0.22],
    sun: [ax, 300, dz + 900, 0, 0.03],
    canyon: [ax + 3, 110, dz + 520, 0, 0.02],
    street: [ax + 9, 1.8, dz + 310, 0.04, 0.07],
    side: [dx + 300, 2.2, avenueNear(dz) + CELL + 3, Math.PI / 2, 0.05],
    roof: [ax, Math.max(140, dh * 0.55), dz + 260, 0.55, -0.12],
    plaza: [px + CELL / 2, 26, pz + CELL / 2, yawTowards(px + CELL / 2, pz + CELL / 2, px, pz), 0.2],
    mega: [megaAx, 160, mz + 620, yawTowards(megaAx, mz + 620, mx, mz), 0.28],
    top: [dx, 2400, dz, 0, -Math.PI / 2 + 0.001],
    low: [ax - 6, 28, dz + 700, 0, -0.06],
    // This build's: across the tile's edge at x = 0 (looking along -x from x = 60), straight up,
    // straight down from roof height, and high over the city looking out to the far fade.
    edge: [60, 120, dz, Math.PI / 2, -0.05],
    up: [ax, 40, dz + 300, 0, Math.PI / 2 - 0.001],
    down: [dx, 400, dz, 0, -Math.PI / 2 + 0.001],
    far: [ax, 1500, dz + 2500, 0, -0.35],
  };
}
