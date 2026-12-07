// STUB by T00, owned by T02, which replaces this file: the original's city plan, seed for seed
// (plans/T02-city-plan.md). The stub's plan is empty: no boxes, no sites, no lanes, every cell a
// zero-height lowrise. Record layouts are in src/contracts.ts (B_*, SI_*, LA_*, LM_*, CB_*); the
// random helpers are in src/rand.ts. Pure: no DOM, no GL, no Math.random, no Date.
import { CB_N, CELLS } from '../contracts';

/** Cell bytes, CB_N per cell, index cz * CELLS + cx. */
export let cells = new Uint8Array(CELLS * CELLS * CB_N);
/** Boxes, B_N floats each, and their count. */
export let boxes = new Float32Array(0);
export let boxCount = 0;
export let buildingCount = 0;
/** The cell (cz * CELLS + cx) of each box, for the engine's addSet. */
export let boxCell = new Uint16Array(0);
/** Every site in creation order, SI_N floats each. */
export let sites = new Float32Array(0);
export let siteCount = 0;
/** Lanes, LA_N floats each (520 for any seed). */
export let lanes = new Float32Array(0);
export let laneCount = 0;
/** Landmarks, LM_N floats each: megatowers tallest first, then plazas, then the one downtown. */
export let landmarks = new Float32Array(0);
export let landmarkCount = 0;
export let megaCount = 0;
export let plazaCount = 0;

/** Builds the plan for a seed (an integer 1 to 4294967295) into the bindings above. Called by the
 *  engine's boot() with S[S_SEED]. */
export function buildPlan(seed: number): void {
  void seed;
  cells = new Uint8Array(CELLS * CELLS * CB_N);
}

/** Height of the city's roofs at a tile position (wrap-aware), metres; 0 on roads. */
export function heightAt(x: number, z: number): number {
  void x;
  void z;
  return 0;
}

/** Pushes a sphere of radius r at v[0..2] (x, y, z, float64, the caller's unwrapped frame) out of
 *  the buildings, mutating v as the original mutates its position. True when it moved. */
export function collide(v: Float64Array, r: number): boolean {
  void v;
  void r;
  return false;
}
