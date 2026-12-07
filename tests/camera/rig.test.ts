// The rig, free flight, the hand-overs, the input recognisers and the viewpoints
// (plans/T12-camera.md section 6). Each test takes fresh modules, so the rig's module state (the
// look, the lens, held keys, fingers) never leaks from one test into the next.
import { describe, expect, it, vi } from 'vitest';

type Contracts = typeof import('../../src/contracts');
type Plan = typeof import('../../src/plan/index');
/** The rig, with the three pointer calls the tests were written with, as thin wrappers round its
 *  one recogniser pointer(kind, ...). */
type Rig = typeof import('../../src/camera/rig') & {
  pointerDown(id: number, mouse: number, x: number, y: number, time: number): void;
  pointerMove(id: number, mouse: number, x: number, y: number, mx: number, my: number, locked: number): void;
  pointerUp(id: number, mouse: number, x: number, y: number, time: number, cancelled: number): boolean;
};
type Tour = typeof import('../../src/camera/tour');

interface World {
  c: Contracts;
  plan: Plan;
  rig: Rig;
  tour: Tour;
  acts: number[];
  /** One frame of dt seconds (default 1/60) on the rig's own clock. */
  step(dt?: number): void;
  /** Frames of dt for `seconds`; `each` runs after every frame. */
  run(seconds: number, dt?: number, each?: () => void): void;
}

async function fresh(seed = 1984): Promise<World> {
  vi.resetModules();
  const c = await import('../../src/contracts');
  const plan = await import('../../src/plan/index');
  const tour = await import('../../src/camera/tour');
  const mod = await import('../../src/camera/rig');
  // The namespace as prototype keeps its live bindings (phase, speed, the DEV counters).
  const rig: Rig = Object.assign(Object.create(mod) as typeof mod, {
    pointerDown: (id: number, mouse: number, x: number, y: number, time: number): void => {
      mod.pointer(0, id, mouse, x, y, time, 0, 0);
    },
    pointerMove: (id: number, mouse: number, x: number, y: number, mx: number, my: number, locked: number): void => {
      mod.pointer(1, id, mouse, x, y, mx, my, locked);
    },
    pointerUp: (id: number, mouse: number, x: number, y: number, time: number, cancelled: number): boolean =>
      mod.pointer(cancelled ? 3 : 2, id, mouse, x, y, time, 0, 0),
  });
  c.S[c.S_SEED] = seed;
  plan.buildPlan(seed);
  const acts: number[] = [];
  rig.rigInit((a) => acts.push(a));
  let time = 0;
  const step = (dt = 1 / 60): void => {
    time += dt;
    rig.camStep(dt, time);
  };
  const run = (seconds: number, dt = 1 / 60, each?: () => void): void => {
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) {
      step(dt);
      if (each) each();
    }
  };
  return { c, plan, rig, tour, acts, step, run };
}

const TILE = 6400;
const DEG = Math.PI / 180;
const wrapD = (d: number): number => d - TILE * Math.round(d / TILE);

/** True if the sphere at the pose's position (radius r) touches a box: collide moved a copy. */
function inBox(w: World, pose: Float64Array, r = 1.79): boolean {
  const v = new Float64Array([pose[0]!, pose[1]!, pose[2]!]);
  return w.plan.collide(v, r);
}

/** Free flight placed at a pose, at rest. */
function place(w: World, x: number, y: number, z: number, yaw: number, pitch = 0): void {
  if (w.rig.phase < 3) w.rig.setMode(1);
  w.rig.FREE.set([x, y, z, yaw, pitch, 0, 0, 0, 0]);
}

/** The highest roof of the city. */
function maxTop(w: World): number {
  let top = 0;
  const b = w.plan.boxes;
  for (let i = 0; i < w.plan.boxCount; i++) top = Math.max(top, b[i * 12 + 1]! + b[i * 12 + 4]!);
  return top;
}

/** The free-look offset on the tour: the pose written minus the tour's own (TOUR still holds the
 *  sample the rig took this frame). */
const offYaw = (w: World): number => w.tour.angle(w.rig.OUT[3]! - w.tour.TOUR[3]!);
const offPitch = (w: World): number => w.rig.OUT[4]! - w.tour.TOUR[4]!;

describe('rig: the tour', () => {
  it('follows the tour, and a frame with dt 0 and a new time is a scrub to that time', async () => {
    const w = await fresh();
    w.run(3);
    expect(w.rig.phase).toBe(0);
    expect(w.c.S[w.c.S_MODE]).toBe(0);
    for (const t of [37, 12, 37]) {
      w.rig.camStep(0, t);
      const out = Array.from(w.rig.OUT);
      w.tour.tourSample(t);
      expect(out).toEqual(Array.from(w.tour.TOUR));
    }
    // The same time again (a paused app): nothing moves.
    const before = Array.from(w.c.P);
    w.rig.camStep(0, 37);
    expect(Array.from(w.c.P)).toEqual(before);
  });

  it('reduced motion, read every frame: the clock at 0.6 and no bank, eased; and back', async () => {
    const w = await fresh();
    w.run(30);
    w.c.S[w.c.S_MOTION] = 1;
    let maxRoll = 0, tourRoll = 0;
    w.run(60, 1 / 60, () => {
      maxRoll = Math.max(maxRoll, Math.abs(w.rig.OUT[5]!));
      tourRoll = Math.max(tourRoll, Math.abs(w.tour.TOUR[5]!));
    });
    const T = w.tour.TOUR;
    expect(w.rig.speed / Math.hypot(T[6]!, T[7]!, T[8]!)).toBeCloseTo(0.6, 6);
    expect(Math.abs(w.rig.OUT[5]!)).toBeLessThan(1e-6);
    expect(tourRoll).toBeGreaterThan(0.05);
    w.c.S[w.c.S_MOTION] = 0;
    w.run(10);
    expect(w.rig.speed / Math.hypot(T[6]!, T[7]!, T[8]!)).toBeCloseTo(1, 6);
    expect(w.rig.OUT[5]!).toBeCloseTo(T[5]!, 6);
    expect(maxRoll).toBeLessThan(tourRoll);
  });
});

describe('rig: free look on the tour (the operator tuning of 2026-11-17)', () => {
  it('a drag follows the pointer, holds 5 s, then returns from rest on omega 1.6, never overshooting', async () => {
    const w = await fresh();
    w.run(2);
    // A mouse drag 100 px right and 50 px down.
    w.rig.pointerDown(1, 1, 400, 300, 0);
    w.rig.pointerMove(1, 1, 500, 350, 100, 50, 0);
    w.step();
    w.rig.pointerUp(1, 1, 500, 350, 500, 0);
    expect(w.rig.phase).toBe(0);
    // Drag right looks right (yaw is positive to the left), drag down looks down.
    expect(offYaw(w)).toBeCloseTo(-0.22, 9);
    expect(offPitch(w)).toBeCloseTo(-0.11, 9);
    // Held: unchanged after 4.9 s.
    w.run(4.9);
    expect(offYaw(w)).toBeCloseTo(-0.22, 9);
    expect(offPitch(w)).toBeCloseTo(-0.11, 9);
    // Then back, monotonic, the same sign throughout; 3 s into the return under 5% (4.8% for a
    // critically damped spring of omega 1.6 from rest), and more than 4% (not a stiffer one).
    let last = 0.22;
    w.run(0.1 + 3, 1 / 60, () => {
      const o = -offYaw(w);
      expect(o).toBeGreaterThanOrEqual(0);
      expect(o).toBeLessThanOrEqual(last + 1e-12);
      last = o;
    });
    expect(-offYaw(w) / 0.22).toBeLessThan(0.05);
    expect(-offYaw(w) / 0.22).toBeGreaterThan(0.04);
    expect(-offPitch(w) / 0.11).toBeLessThan(0.05);
  });

  it('returns the short way round', async () => {
    const w = await fresh();
    w.run(2);
    // 3.5 rad to the left is 2.78 rad to the right.
    w.rig.pointerDown(1, 1, 400, 300, 0);
    w.rig.pointerMove(1, 1, 400, 300, -3.5 / 0.0022, 0, 0);
    w.step();
    w.rig.pointerUp(1, 1, 400, 300, 500, 0);
    expect(offYaw(w)).toBeCloseTo(3.5 - 2 * Math.PI, 6);
    let last = offYaw(w);
    w.run(12, 1 / 60, () => {
      const o = offYaw(w);
      expect(o).toBeGreaterThanOrEqual(last - 1e-12);
      expect(o).toBeLessThanOrEqual(1e-12);
      last = o;
    });
    expect(Math.abs(last)).toBeLessThan(0.01);
  });

  it('a touch drag follows the finger too, and a held finger on the tour neither flies nor takes over', async () => {
    const w = await fresh();
    w.run(2);
    w.rig.pointerDown(9, 0, 200, 200, 0);
    w.rig.pointerMove(9, 0, 300, 250, 0, 0, 0);
    w.step();
    expect(offYaw(w)).toBeCloseTo(-0.45, 9);
    expect(offPitch(w)).toBeCloseTo(-0.225, 9);
    w.run(2);
    expect(w.rig.phase).toBe(0);
    expect(w.acts).toEqual([]);
  });

  it('total pitch stays within +-1.5, and dragging back answers at once', async () => {
    const w = await fresh();
    w.run(2);
    w.rig.pointerDown(1, 1, 400, 300, 0);
    w.rig.pointerMove(1, 1, 400, 300, 0, 2000, 0);
    w.step();
    expect(w.rig.OUT[4]!).toBeCloseTo(-1.5, 9);
    w.rig.pointerMove(1, 1, 400, 300, 0, -10, 0);
    w.step();
    expect(w.rig.OUT[4]!).toBeCloseTo(-1.5 + 0.022, 2);
  });

  it('the wheel and a pinch zoom the lens; the zoom stays for the tour and eases back to 62 off it', async () => {
    const w = await fresh();
    const { P, P_FOV } = w.c;
    const lens = (k: number): number => Math.round(2 * Math.atan(Math.tan(31 * DEG) * k) / DEG * 20) / 20;
    w.run(1);
    expect(P[P_FOV]!).toBe(62);
    // Wheel up 200 px: a factor e^-0.3 on tan(fov / 2).
    expect(w.rig.wheel(-200, false)).toBe(true);
    w.run(1);
    expect(P[P_FOV]!).toBeCloseTo(lens(Math.exp(-0.3)), 4);
    // A trackpad pinch (ctrl) counts e per 100 px; one event is clamped to a factor e.
    w.rig.wheel(-20, true);
    w.run(1);
    expect(P[P_FOV]!).toBeCloseTo(lens(Math.exp(-0.5)), 4);
    // One event is at most a factor e, and the lens stops at 85 degrees.
    w.rig.wheel(5000, false);
    w.run(1);
    expect(P[P_FOV]!).toBe(85);
    // A pinch: two fingers 100 px apart spread to 200 halve tan(fov / 2); under 8 px is ignored.
    const pinched = Math.round(2 * Math.atan(Math.tan(42.5 * DEG) / 2) / DEG * 20) / 20;
    w.rig.pointerDown(5, 0, 300, 300, 0);
    w.rig.pointerDown(6, 0, 400, 300, 0);
    w.rig.pointerMove(6, 0, 500, 300, 0, 0, 0);
    w.step();
    w.rig.pointerMove(6, 0, 305, 300, 0, 0, 0);
    w.step();
    w.rig.pointerMove(6, 0, 500, 300, 0, 0, 0);
    w.run(1);
    expect(P[P_FOV]!).toBeCloseTo(pinched, 4);
    expect(offYaw(w)).toBe(0);
    w.rig.pointerUp(5, 0, 300, 300, 100, 0);
    w.rig.pointerUp(6, 0, 500, 300, 100, 0);
    // It stays for the rest of the tour, and is clamped to 25..85.
    w.run(30);
    expect(P[P_FOV]!).toBeCloseTo(pinched, 4);
    for (let i = 0; i < 5; i++) w.rig.wheel(-1000, false);
    w.run(1);
    expect(P[P_FOV]!).toBe(25);
    // Left: back to 62 at 3/s; the wheel is not taken in free flight.
    w.rig.setMode(1);
    w.run(3);
    expect(P[P_FOV]!).toBe(62);
    expect(w.rig.wheel(-200, false)).toBe(false);
    w.run(1);
    expect(P[P_FOV]!).toBe(62);
  });
});

describe('rig: handing over', () => {
  it('a key takes over at once, keeping the position, the velocity and the panned view', async () => {
    const w = await fresh();
    w.run(4);
    w.rig.pointerDown(1, 1, 400, 300, 0);
    w.rig.pointerMove(1, 1, 450, 300, 50, 0, 0);
    w.step();
    w.rig.pointerUp(1, 1, 450, 300, 500, 0);
    const before = Array.from(w.rig.OUT);
    w.rig.keyDown('KeyW', false);
    w.step();
    expect(w.rig.phase).toBe(3);
    expect(w.c.S[w.c.S_MODE]).toBe(1);
    expect(w.acts).toEqual([w.c.ACT_FREE]);
    const o = w.rig.OUT, dt = 1 / 60;
    const v0 = Math.hypot(before[6]!, before[7]!, before[8]!);
    expect(Math.hypot(o[0]! - before[0]!, o[1]! - before[1]!, o[2]! - before[2]!)).toBeLessThan(v0 * dt * 1.2 + 0.01);
    expect(Math.abs(w.tour.angle(o[3]! - before[3]!))).toBeLessThan(1e-9);
    expect(o[4]!).toBeCloseTo(before[4]!, 9);
    expect(Math.hypot(o[6]! - before[6]!, o[7]! - before[7]!, o[8]! - before[8]!)).toBeLessThan(0.05 * (v0 + 200));
  });

  it('a double click takes over from the panned view, and the view then stays', async () => {
    const w = await fresh();
    w.run(3);
    w.rig.pointerDown(1, 1, 400, 300, 0);
    w.rig.pointerMove(1, 1, 500, 300, 100, 0, 0);
    w.step();
    w.rig.pointerUp(1, 1, 500, 300, 400, 0);
    const yaw = w.c.P[w.c.P_YAW]!;
    w.rig.pointerDown(1, 1, 500, 300, 1000);
    expect(w.rig.pointerUp(1, 1, 500, 300, 1080, 0)).toBe(false);
    w.rig.pointerDown(1, 1, 503, 302, 1250);
    expect(w.rig.pointerUp(1, 1, 503, 302, 1320, 0)).toBe(true);
    expect(w.rig.phase).toBe(3);
    w.step();
    expect(Math.abs(w.tour.angle(w.c.P[w.c.P_YAW]! - yaw))).toBeLessThan(0.002);
    w.run(10);
    expect(Math.abs(w.tour.angle(w.c.P[w.c.P_YAW]! - yaw))).toBeLessThan(0.002);
  });

  it('returns to the tour without a jump or a box, the blend lasts 2.5 s and ends on the tour', async () => {
    for (const seed of [1984, 7]) {
      const w = await fresh(seed);
      w.run(6);
      w.rig.keyDown('KeyW', false);
      w.rig.keyDown('ArrowLeft', false);
      w.run(2.5);
      w.rig.keyUp('ArrowLeft');
      w.run(1);
      w.rig.keyUp('KeyW');
      w.rig.keyDown('Space', false);
      expect(w.rig.phase).toBe(1);
      expect(w.acts).toEqual([w.c.ACT_FREE, w.c.ACT_TOUR]);
      let prev = Array.from(w.rig.OUT), blend = 0, t = 0, maxJump = 0, maxTurn = 0;
      while (w.rig.phase && t < 20) {
        w.step();
        t += 1 / 60;
        const o = w.rig.OUT;
        expect(inBox(w, o)).toBe(false);
        maxJump = Math.max(maxJump, Math.hypot(wrapD(o[0]! - prev[0]!), o[1]! - prev[1]!, wrapD(o[2]! - prev[2]!)));
        maxTurn = Math.max(maxTurn, Math.abs(w.tour.angle(o[3]! - prev[3]!)));
        if (w.rig.phase == 2) blend++;
        prev = Array.from(o);
      }
      expect(w.rig.phase).toBe(0);
      expect(t).toBeLessThan(12);
      // 2.5 s of blend frames: the last one is written at blend time 2.5 exactly onto the tour.
      expect(Math.abs(blend / 60 - 2.5)).toBeLessThan(1.5 / 60);
      // Continuity, the tour frame after the blend included: at most 120 m/s and 3 rad/s.
      expect(maxJump).toBeLessThan(2);
      expect(maxTurn).toBeLessThan(0.05);
      w.step();
      expect(Math.hypot(wrapD(w.rig.OUT[0]! - prev[0]!), w.rig.OUT[2]! - prev[2]!)).toBeLessThan(2);
    }
  });

  it('boxed in, it climbs over the roofs before it crosses to a road', async () => {
    const w = await fresh();
    const { plan } = w;
    // A cell with at least four boxes: make four of them walls round a yard, and the rest vanish.
    let cell = -1;
    const count = new Map<number, number>();
    for (let b = 0; b < plan.boxCount; b++) count.set(plan.boxCell[b]!, (count.get(plan.boxCell[b]!) ?? 0) + 1);
    for (const [c, n] of count) if (n >= 4 && cell < 0) cell = c;
    const cx = cell % 40, cz = Math.floor(cell / 40), x0 = cx * 160 + 80, z0 = cz * 160 + 80;
    const walls = [[x0 - 17, z0, 4, 38], [x0 + 17, z0, 4, 38], [x0, z0 - 17, 38, 4], [x0, z0 + 17, 38, 4]];
    let k = 0;
    for (let b = 0; b < plan.boxCount; b++) {
      if (plan.boxCell[b] != cell) continue;
      const o = b * 12, wall = walls[k++];
      plan.boxes[o + 10] = 0;
      if (wall) plan.boxes.set([wall[0]!, 0, wall[1]!, wall[2]!, 60, wall[3]!], o);
      else plan.boxes.set([x0, -100, z0, 1, 1, 1], o);
    }
    plan.cells[cell * 4 + 2] = 15;
    place(w, x0, 10, z0, 0);
    w.rig.setMode(0);
    expect(w.rig.phase).toBe(1);
    let left = false, t = 0;
    while (w.rig.phase && t < 30) {
      w.step();
      t += 1 / 60;
      const o = w.rig.FREE;
      expect(inBox(w, o)).toBe(false);
      const out = Math.abs(wrapD(o[0]! - x0)) > 15 || Math.abs(wrapD(o[2]! - z0)) > 15;
      // Straight up first: no sideways drift (no scraping along a wall) below the roofs.
      if (o[1]! < 60) expect(Math.hypot(wrapD(o[0]! - x0), wrapD(o[2]! - z0))).toBeLessThan(0.01);
      if (out && !left) {
        left = true;
        expect(o[1]!).toBeGreaterThan(60);
      }
    }
    expect(left).toBe(true);
    expect(w.rig.phase).toBe(0);
  });

  it('input during the return hands control straight back; Space toggles', async () => {
    const w = await fresh();
    w.run(2);
    w.rig.keyDown('Space', false);
    expect(w.rig.phase).toBe(3);
    w.run(1);
    w.rig.keyDown('Space', false);
    expect(w.rig.phase).toBe(1);
    w.run(0.5);
    w.rig.keyDown('KeyD', false);
    w.step();
    expect(w.rig.phase).toBe(3);
    expect(w.acts).toEqual([w.c.ACT_FREE, w.c.ACT_TOUR, w.c.ACT_FREE]);
  });
});

describe('free flight', () => {
  /** Flies forward for `seconds` at `hz` from a road line (any height is free above a road). */
  async function path(hz: number, turn: number): Promise<number[]> {
    const w = await fresh();
    place(w, 4480, 200, 5000, 0);
    w.rig.keyDown('KeyW', false);
    if (turn) w.rig.keyDown('ArrowLeft', false);
    if (turn) w.rig.FREE[1] = Math.min(1490, maxTop(w) + 40);
    w.run(3, 1 / hz);
    return Array.from(w.rig.FREE.slice(0, 3));
  }

  it('flies the same path at 30, 60 and 144 Hz, straight and turning (within 1.5% of the distance)', async () => {
    for (const turn of [0, 1]) {
      const a = await path(60, turn), b = await path(30, turn), c = await path(144, turn);
      const flown = Math.hypot(wrapD(a[0]! - 4480), wrapD(a[2]! - 5000));
      expect(flown).toBeGreaterThan(100);
      const off = [b, c].map((p) => Math.hypot(wrapD(p[0]! - a[0]!), p[1]! - a[1]!, wrapD(p[2]! - a[2]!)) / flown);
      console.log(`${turn ? 'turning' : 'straight'}: ${flown.toFixed(1)} m flown; 30 Hz ${(off[0]! * 100).toFixed(3)}%, 144 Hz ${(off[1]! * 100).toFixed(3)}% from 60 Hz`);
      for (const o of off) expect(o).toBeLessThan(0.015);
    }
  });

  it('does not tunnel through a wall at 945 m/s with 100 ms frames, and slides along it', async () => {
    const w = await fresh();
    const { plan, rig } = w;
    // A tall, wide, square-cornered box standing on the ground, with clear air 10 m west of it.
    let box = -1;
    for (let b = 0; b < plan.boxCount && box < 0; b++) {
      const o = b * 12, bx = plan.boxes[o]!, bz = plan.boxes[o + 2]!, hx = plan.boxes[o + 3]! / 2;
      if (plan.boxes[o + 10]! & 4 || plan.boxes[o + 1]! > 0 || plan.boxes[o + 4]! < 80 || plan.boxes[o + 5]! < 60) continue;
      const v = new Float64Array([bx - hx - 10, 40, bz]);
      if (!plan.collide(v, 4)) box = b;
    }
    expect(box).toBeGreaterThanOrEqual(0);
    const o = box * 12, face = plan.boxes[o]! - plan.boxes[o + 3]! / 2, bz = plan.boxes[o + 2]!, hz = plan.boxes[o + 5]! / 2;
    // Straight at it, boosted, facing +x (yaw -PI/2).
    place(w, face - 10, 40, bz, -Math.PI / 2);
    rig.FREE.set([945, 0, 0], 6);
    for (let i = 0; i < 5; i++) {
      rig.fly(1, 0, 0, 1, 0.1);
      expect(rig.FREE[0]!).toBeLessThanOrEqual(face - 1.8 + 1e-6);
      expect(rig.FREE[0]!).toBeGreaterThan(face - 3);
      expect(inBox(w, rig.FREE)).toBe(false);
    }
    // Into it at 45 degrees from near its south end: it slides north along the face.
    place(w, face - 5, 40, bz - hz + 4, -Math.PI / 4 - Math.PI / 2);
    for (let i = 0; i < 30; i++) {
      rig.fly(1, 0, 0, 0, 1 / 60);
      expect(rig.FREE[0]!).toBeLessThanOrEqual(face - 1.8 + 1e-6);
    }
    expect(rig.FREE[2]! - (bz - hz + 4)).toBeGreaterThan(8);
    expect(rig.FREE[8]!).toBeGreaterThan(20);
    expect(Math.abs(rig.FREE[6]!)).toBeLessThan(1);
  });

  it('stays between 1.8 m and 1,500 m', async () => {
    const w = await fresh();
    place(w, 4480, 20, 5000, 0, -1.5);
    for (let i = 0; i < 180; i++) w.rig.fly(1, 0, -1, 1, 1 / 60);
    expect(w.rig.FREE[1]!).toBeCloseTo(1.8, 9);
    place(w, 4480, 1400, 5000, 0, 1.5);
    for (let i = 0; i < 300; i++) {
      w.rig.fly(1, 0, 1, 1, 1 / 60);
      expect(w.rig.FREE[1]!).toBeLessThanOrEqual(1500);
    }
    expect(w.rig.FREE[1]!).toBe(1500);
    expect(w.rig.FREE[7]!).toBeLessThanOrEqual(0);
  });

  it('crosses the edge of the tile without a jump', async () => {
    const w = await fresh();
    place(w, 6390, 50, 5120, -Math.PI / 2);
    w.rig.FREE.set([45, 0, 0], 6);
    w.rig.keyDown('KeyW', false);
    w.step();
    let prev = w.c.P[0]!, v = w.rig.speed, crossed = false;
    w.run(1, 1 / 60, () => {
      const x = w.c.P[0]!;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(TILE);
      const d = wrapD(x - prev);
      expect(d).toBeGreaterThan(0.5);
      expect(d).toBeLessThan(1.5);
      if (x < prev) crossed = true;
      expect(Math.abs(w.rig.speed - v)).toBeLessThan(1);
      v = w.rig.speed;
      prev = x;
    });
    expect(crossed).toBe(true);
  });

  it('counts: at 945 m/s and 60 Hz a frame is 2 steps and at most 192 collide calls', async () => {
    const w = await fresh();
    place(w, 4480, 1400, 5000, 0);
    w.rig.FREE.set([0, 0, -945], 6);
    w.rig.keyDown('KeyW', false);
    w.rig.keyDown('ShiftLeft', false);
    w.step();
    const s0 = w.rig.devSteps, c0 = w.rig.devCollides;
    const t0 = performance.now();
    w.run(1);
    const us = (performance.now() - t0) * 1000 / 60;
    expect(w.rig.devSteps - s0).toBe(120);
    expect((w.rig.devCollides - c0) / 60).toBeLessThanOrEqual(192);
    console.log(`free flight at ${w.rig.speed.toFixed(0)} m/s: ${(w.rig.devCollides - c0) / 60} collide calls a frame, ${us.toFixed(1)} us a frame (not asserted)`);
  });
});

describe('input', () => {
  it('keys: held keys fly in the camera frame, Shift boosts, the arrows turn; blur forgets them', async () => {
    const w = await fresh();
    const moved = async (code: string, extra?: string): Promise<number[]> => {
      const v = await fresh();
      place(v, 4480, 300, 5000, 0);
      expect(v.rig.keyDown(code, false)).toBe(true);
      if (extra) v.rig.keyDown(extra, false);
      v.run(1);
      const f = v.rig.FREE;
      return [wrapD(f[0]! - 4480), f[1]! - 300, wrapD(f[2]! - 5000), f[3]!];
    };
    expect((await moved('KeyW'))[2]!).toBeLessThan(-30);
    expect((await moved('ArrowUp'))[2]!).toBeLessThan(-30);
    expect((await moved('KeyS'))[2]!).toBeGreaterThan(30);
    expect((await moved('KeyD'))[0]!).toBeGreaterThan(30);
    expect((await moved('KeyA'))[0]!).toBeLessThan(-30);
    expect((await moved('KeyE'))[1]!).toBeGreaterThan(20);
    expect((await moved('KeyQ'))[1]!).toBeLessThan(-20);
    expect((await moved('ArrowLeft'))[3]!).toBeCloseTo(1.3, 6);
    expect((await moved('ArrowRight'))[3]!).toBeCloseTo(-1.3, 6);
    expect((await moved('KeyW', 'ShiftRight'))[2]!).toBeLessThan(3 * (await moved('KeyW'))[2]!);
    // Held keys are forgotten on resetInput (blur, hidden, input off).
    place(w, 4480, 300, 5000, 0);
    w.rig.keyDown('KeyW', false);
    w.rig.resetInput();
    w.run(1);
    expect(w.rig.FREE[2]!).toBeCloseTo(5000, 6);
  });

  it('action keys report once, ignore auto-repeat, and other keys are not taken', async () => {
    const w = await fresh();
    const { c, rig } = w;
    for (const k of ['KeyM', 'KeyH', 'KeyT', 'KeyP', 'KeyR']) expect(rig.keyDown(k, false)).toBe(true);
    expect(w.acts).toEqual([c.ACT_MUTE, c.ACT_STATS, c.ACT_MOOD, c.ACT_PHOTO, c.ACT_STATION]);
    expect(rig.keyDown('KeyM', true)).toBe(true);
    expect(rig.keyDown('Digit3', true)).toBe(true);
    expect(rig.keyDown('Space', true)).toBe(true);
    expect(w.acts.length).toBe(5);
    expect(rig.phase).toBe(0);
    for (const k of ['KeyZ', 'Digit7', 'Digit0', 'Enter', 'Tab']) expect(rig.keyDown(k, false)).toBe(false);
    expect(rig.keyDown('Numpad4', false)).toBe(true);
    expect(w.acts.slice(5)).toEqual([c.ACT_FREE, c.ACT_VIEW + 3]);
  });

  it('mouse in free flight: looks with lock or a held button, never otherwise', async () => {
    const w = await fresh();
    place(w, 4480, 300, 5000, 0);
    w.rig.pointerMove(1, 1, 0, 0, 100, 0, 0);
    w.step();
    expect(w.rig.FREE[3]!).toBe(0);
    w.rig.pointerMove(1, 1, 0, 0, 100, -50, 1);
    w.step();
    expect(w.rig.FREE[3]!).toBeCloseTo(-0.22, 9);
    expect(w.rig.FREE[4]!).toBeCloseTo(0.11, 9);
    w.rig.pointerDown(1, 1, 0, 0, 0);
    w.rig.pointerMove(1, 1, 0, 0, -100, 0, 0);
    w.step();
    expect(w.rig.FREE[3]!).toBeCloseTo(0, 9);
    // On the tour, pointer lock alone does not pan.
    const v = await fresh();
    v.run(1);
    v.rig.pointerMove(1, 1, 0, 0, 100, 0, 1);
    v.step();
    expect(offYaw(v)).toBe(0);
  });

  it('touch in free flight: a held finger flies while its drag steers, a second boosts, the next steers from where it is', async () => {
    const one = await fresh();
    place(one, 4480, 100, 5000, 0);
    one.rig.pointerDown(7, 0, 200, 200, 0);
    one.run(1);
    const d1 = 5000 - one.rig.FREE[2]!;
    expect(d1).toBeGreaterThan(30);
    expect(Math.abs(wrapD(one.rig.FREE[0]! - 4480))).toBeLessThan(1e-6);
    // Drag right looks right; drag down looks down.
    one.rig.pointerMove(7, 0, 300, 250, 0, 0, 0);
    one.step();
    expect(one.rig.FREE[3]!).toBeCloseTo(-0.45, 9);
    expect(one.rig.FREE[4]!).toBeCloseTo(-0.225, 9);
    // A second finger boosts and does not steer.
    one.rig.pointerDown(8, 0, 500, 500, 0);
    one.rig.pointerMove(8, 0, 600, 500, 0, 0, 0);
    one.step();
    expect(one.rig.FREE[3]!).toBeCloseTo(-0.45, 9);
    // The first lifts: the second steers from where it is, without a jump.
    one.rig.pointerUp(7, 0, 300, 250, 100, 0);
    one.rig.pointerMove(8, 0, 610, 500, 0, 0, 0);
    one.step();
    expect(one.rig.FREE[3]!).toBeCloseTo(-0.495, 9);
    // A repeated down, and an up for a finger never seen, change nothing.
    one.rig.pointerDown(8, 0, 610, 500, 0);
    expect(one.rig.pointerUp(99, 0, 0, 0, 0, 0)).toBe(false);
    const two = await fresh();
    place(two, 4480, 100, 5000, 0);
    two.rig.pointerDown(7, 0, 200, 200, 0);
    two.rig.pointerDown(8, 0, 400, 200, 0);
    two.run(1);
    expect(5000 - two.rig.FREE[2]!).toBeGreaterThan(2.5 * d1);
  });

  it('double tap and double click on the tour, and what breaks them', async () => {
    const w = await fresh();
    const { rig } = w;
    w.run(1);
    let base = 0;
    /** Two presses; returns whether the second completed a double tap. */
    const twice = (o: { mouse2?: number; gap?: number; far?: number; long?: number; move?: number; pinch?: number; cancel?: number }): boolean => {
      base += 10000;
      rig.resetInput();
      const m = 0, x = 300, y = 300;
      rig.pointerDown(1, m, x, y, base);
      if (o.move) rig.pointerMove(1, m, x + o.move, y, 0, 0, 0);
      if (o.pinch) {
        rig.pointerDown(2, 0, x + 200, y, base + 20);
        rig.pointerUp(2, 0, x + 200, y, base + 40, 0);
      }
      rig.pointerUp(1, m, x + (o.move ?? 0), y, base + (o.long ?? 100), o.cancel ?? 0);
      const t2 = base + (o.long ?? 100) + (o.gap ?? 200), m2 = o.mouse2 ?? 0, id2 = m2 ? 1 : 3;
      rig.pointerDown(id2, m2, x + (o.far ?? 5), y, t2);
      return rig.pointerUp(id2, m2, x + (o.far ?? 5), y, t2 + 80, 0);
    };
    expect(twice({ gap: 351 })).toBe(false);
    expect(twice({ far: 41 })).toBe(false);
    expect(twice({ long: 301 })).toBe(false);
    expect(twice({ move: 13 })).toBe(false);
    expect(twice({ pinch: 1 })).toBe(false);
    expect(twice({ cancel: 1 })).toBe(false);
    expect(twice({ mouse2: 1 })).toBe(false);
    expect(rig.phase).toBe(0);
    expect(w.acts).toEqual([]);
    expect(twice({ gap: 340, far: 39, long: 290, move: 11 })).toBe(true);
    expect(rig.phase).toBe(3);
    // In free flight nothing is a tap.
    expect(twice({})).toBe(false);
    // A double click.
    const v = await fresh();
    v.run(1);
    v.rig.pointerDown(1, 1, 300, 300, 0);
    v.rig.pointerUp(1, 1, 300, 300, 90, 0);
    v.rig.pointerDown(1, 1, 300, 300, 200);
    expect(v.rig.pointerUp(1, 1, 300, 300, 280, 0)).toBe(true);
    expect(v.acts).toEqual([v.c.ACT_FREE]);
  });

  it('the gamepad: dead zone 0.16 rescaled, sticks, triggers and boost', async () => {
    const w = await fresh();
    w.run(1);
    w.rig.pad(0.1, -0.15, 0.12, 0.1, 0, 0, 0);
    w.step();
    expect(w.rig.phase).toBe(0);
    w.rig.pad(0, -1, 0.58, 0, 0, 0, 0);
    w.step();
    expect(w.rig.phase).toBe(3);
    place(w, 4480, 300, 5000, 0);
    w.run(1);
    expect(5000 - w.rig.FREE[2]!).toBeGreaterThan(30);
    expect(w.rig.FREE[3]!).toBeCloseTo(-1.3 * 0.5, 6);
    w.rig.pad(0, 0, 0, 0, 1, 0, 0);
    const y = w.rig.FREE[1]!;
    w.run(1);
    expect(w.rig.FREE[1]!).toBeLessThan(y - 10);
  });
});

describe('viewpoints', () => {
  it('six clear poses, glided to in 1 s from where the camera is, then free flight; each rejoins the tour', async () => {
    for (let n = 0; n < 6; n++) {
      const w = await fresh();
      const { rig, c } = w;
      w.run(5);
      const from = Array.from(rig.OUT);
      rig.goView(n);
      expect(w.acts).toEqual([c.ACT_FREE, c.ACT_VIEW + n]);
      const view = Array.from(rig.VIEW);
      for (const x of view) expect(Number.isFinite(x)).toBe(true);
      expect(inBox(w, rig.VIEW, 1.8)).toBe(false);
      w.step();
      // No jump on the first frame of the glide.
      expect(Math.hypot(wrapD(rig.OUT[0]! - from[0]!), rig.OUT[1]! - from[1]!, wrapD(rig.OUT[2]! - from[2]!)))
        .toBeLessThan(0.01 * Math.hypot(wrapD(view[0]! - from[0]!), view[1]! - from[1]!, wrapD(view[2]! - from[2]!)) + 0.01);
      w.run(0.95);
      expect(rig.phase).toBe(4);
      w.run(0.05);
      expect(rig.phase).toBe(3);
      const same = (): void => {
        expect(Math.abs(wrapD(rig.OUT[0]! - view[0]!)) + Math.abs(wrapD(rig.OUT[2]! - view[2]!))).toBeLessThan(1e-9);
        expect(Array.from(rig.OUT.slice(3, 5))).toEqual(view.slice(3, 5));
        expect(rig.OUT[1]!).toBe(view[1]!);
      };
      same();
      expect(c.S[c.S_MODE]).toBe(1);
      w.run(2);
      same();
      rig.setMode(0);
      let t = 0;
      while (rig.phase && t < 25) {
        w.step();
        t += 1 / 60;
        expect(inBox(w, rig.OUT)).toBe(false);
      }
      expect(rig.phase).toBe(0);
    }
  });

  it('stand where they were meant to', async () => {
    const w = await fresh();
    const { rig, plan } = w;
    const L = plan.landmarks, d = (plan.megaCount + plan.plazaCount) * 8;
    const at = (n: number): number[] => {
      rig.goView(n);
      return Array.from(rig.VIEW.slice(0, 5));
    };
    const ax = Math.round(L[d + 4]! / 4) * 4 * 160;
    expect(at(0)).toEqual([ax, 2.4, (L[d + 5]! + 1.5) * 160, 0, 0.07]);
    expect(at(1)).toEqual([ax, 120, (L[d + 5]! + 3.5) * 160, 0, 0.02]);
    const roof = at(2);
    expect(plan.heightAt(roof[0]!, roof[2]!)).toBeCloseTo(roof[1]! - 2.4, 4);
    expect(at(3)[1]).toBe(900);
    // 5: the tallest megatower within the view's half-width.
    const m = at(4), fx = -Math.sin(m[3]!), fz = -Math.cos(m[3]!);
    const tx = wrapD(L[1]! - m[0]!), tz = wrapD(L[2]! - m[2]!);
    expect(Math.acos((fx * tx + fz * tz) / Math.hypot(tx, tz))).toBeLessThan(Math.atan(Math.tan(31 * DEG) * 16 / 9));
    // 6: over an intersection, looking down.
    const p = at(5);
    expect(p[0]! % 160).toBe(0);
    expect(p[2]! % 160).toBe(0);
    expect(p[4]).toBe(-0.5);
  });

  it('cut under reduced motion, and land at once with the clock frozen', async () => {
    const w = await fresh();
    w.run(2);
    w.c.S[w.c.S_MOTION] = 1;
    w.rig.goView(3);
    expect(w.rig.phase).toBe(3);
    expect(w.rig.OUT[1]!).toBe(900);
    const v = await fresh();
    v.run(2);
    v.rig.goView(0);
    v.rig.camStep(0, 2);
    expect(v.rig.phase).toBe(3);
    expect(v.rig.OUT[1]!).toBe(2.4);
  });
});

describe('robustness', () => {
  it('three minutes of random input: never a NaN, never inside a box outside a glide, P always in the tile', async () => {
    const keys = 'KeyW KeyS KeyA KeyD KeyQ KeyE ArrowLeft ArrowRight ShiftLeft Space Digit1 Digit3 Digit5 Digit6'.split(' ');
    for (const seed of [1984, 873145]) {
      const w = await fresh(seed);
      let r = seed;
      const rnd = (): number => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
      let f = 0;
      // The glide to a viewpoint goes straight through buildings (as the original's does), and a
      // return started mid-glide starts from there: the frames until the first one outside are
      // not checked.
      let glide = 0;
      w.run(180, 1 / 60, () => {
        for (let i = 0; i < 7; i++) expect(Number.isFinite(w.c.P[i]!)).toBe(true);
        expect(w.c.P[0]!).toBeGreaterThanOrEqual(0);
        expect(w.c.P[0]!).toBeLessThan(TILE);
        expect(w.c.P[1]!).toBeLessThanOrEqual(1500);
        const inside = inBox(w, w.rig.OUT);
        if (w.rig.phase == 4) glide = 1;
        else if (!inside) glide = 0;
        if (!glide) expect(inside).toBe(false);
        if (++f % 20 == 0) {
          const k = keys[Math.floor(rnd() * keys.length)]!;
          if (rnd() < 0.6) w.rig.keyDown(k, false);
          else w.rig.keyUp(k);
          if (rnd() < 0.2) w.rig.pointerMove(1, 1, 0, 0, (rnd() - 0.5) * 400, (rnd() - 0.5) * 400, 1);
        }
      });
    }
  });
});
