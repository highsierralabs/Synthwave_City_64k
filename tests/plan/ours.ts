// This build's plan as the canonical stage bytes of tests/plan/digest.ts. Pure (no Node, no DOM):
// the unit test runs it in Node and tests/plan/engines.mjs bundles it into a browser page.
import { B_FLAGS, B_N, BF_ROUND, LA_N, LM_N, SI_N } from '../../src/contracts';
import * as plan from '../../src/plan/index';
import { hashUnit, rnd, rngFork, rngSeed } from '../../src/rand';
import {
  canonBoxes, canonBuildings, canonCells, canonCollide, canonDistricts, canonHeightAt, canonHeightAtRound, canonLandmarks, canonLanes,
  canonRng, canonSites, SITE_KINDS, type BuildingLike, type Counts, type LandmarkLike, type LaneLike, type SiteLike, type Stage,
} from './digest';

/** The building table as the original's BuildingInfo list. */
export function buildingList(): BuildingLike[] {
  const out: BuildingLike[] = [];
  const b = plan.buildings;
  for (let o = 0; o < b.length; o += plan.BI_N) {
    const segments: { y0: number; h: number; sx: number; sz: number }[] = [];
    for (let s = 0; s < b[o + plan.BI_SEGN]!; s++) {
      const g = b[o + plan.BI_SEG]! + 4 * s;
      segments.push({ y0: plan.segments[g]!, h: plan.segments[g + 1]!, sx: plan.segments[g + 2]!, sz: plan.segments[g + 3]! });
    }
    out.push({
      cell: b[o + plan.BI_CELL]!, district: b[o + plan.BI_DISTRICT]!, x: b[o + plan.BI_X]!, z: b[o + plan.BI_Z]!,
      baseX: b[o + plan.BI_BASEX]!, baseZ: b[o + plan.BI_BASEZ]!, top: b[o + plan.BI_TOP]!, spireTop: b[o + plan.BI_SPIRE]!,
      hasCrown: b[o + plan.BI_CROWN]! === 1, colorA: b[o + plan.BI_COLA]!, colorB: b[o + plan.BI_COLB]!, segments,
    });
  }
  return out;
}

function laneList(): LaneLike[] {
  const out: LaneLike[] = [];
  const l = plan.lanes;
  for (let o = 0; o < plan.laneCount * LA_N; o += LA_N) {
    out.push({ kind: l[o]!, axis: l[o + 1]!, fixed: l[o + 2]!, y: l[o + 3]!, dir: l[o + 4]!, line: l[o + 5]!, slot: l[o + 6]! });
  }
  return out;
}

/** The sites from `first` to `end`. The original's are the first plan.firstExtra; the rest are this
 *  build's extra billboards (architecture.md D-31), which the golden does not cover. */
export function siteList(first = 0, end = plan.firstExtra): SiteLike[] {
  const out: SiteLike[] = [];
  const s = plan.sites;
  for (let o = first * SI_N; o < end * SI_N; o += SI_N) {
    out.push({ kind: s[o]!, x: s[o + 1]!, y: s[o + 2]!, z: s[o + 3]!, w: s[o + 4]!, h: s[o + 5]!, d: s[o + 6]!, yaw: s[o + 7]!, color: s[o + 8]!, seed: s[o + 9]! });
  }
  return out;
}

function landmarkList(): LandmarkLike[] {
  const out: LandmarkLike[] = [];
  const m = plan.landmarks;
  for (let o = 0; o < plan.landmarkCount * LM_N; o += LM_N) {
    out.push({ kind: m[o]!, x: m[o + 1]!, z: m[o + 2]!, height: m[o + 3]!, cellX: m[o + 4]!, cellZ: m[o + 5]! });
  }
  return out;
}

/** createRng(seed), or its fork(n), on the shared stream. Each is drawn whole before the next. */
const stream = (seed: number, fork: number): (() => number) => {
  rngSeed(seed);
  if (fork) rngFork(fork);
  return rnd;
};

const sphere = new Float64Array(3);

/** Builds the plan for a seed and returns every stage's canonical bytes. */
export function ourStages(seed: number): Record<Stage, Uint8Array> {
  plan.buildPlan(seed);
  const out: Record<Stage, Uint8Array> = {
    rng: new Uint8Array(0),
    districts: canonDistricts(plan.field, plan.cells, plan.peakCell, plan.megaCells, plan.plazaCells),
    buildings: canonBuildings(buildingList()),
    boxes: canonBoxes(plan.boxes),
    cells: canonCells(plan.cells),
    lanes: canonLanes(laneList()),
    sites: canonSites(siteList()),
    landmarks: canonLandmarks(landmarkList()),
    heightAt: canonHeightAt(seed, plan.heightAt, hashUnit),
    heightAtRound: canonHeightAtRound(seed, plan.heightAt, plan.boxes, hashUnit),
    collide: canonCollide(seed, (x, y, z, r) => {
      sphere[0] = x;
      sphere[1] = y;
      sphere[2] = z;
      const moved = plan.collide(sphere, r);
      return [moved ? 1 : 0, sphere[0]!, sphere[1]!, sphere[2]!];
    }, plan.boxes, hashUnit),
  };
  // Last, because it moves the shared stream.
  out.rng = canonRng(seed, stream, hashUnit);
  return out;
}

/** The counts of the plan last built: the original's sites only (the extras are counted by the
 *  billboard tests in plan.test.ts). */
export function ourCounts(): Counts {
  const sitesByKind = SITE_KINDS.map(() => 0);
  for (let o = 0; o < plan.firstExtra * SI_N; o += SI_N) sitesByKind[plan.sites[o]!]!++;
  let roundBoxes = 0;
  for (let o = 0; o < plan.boxCount * B_N; o += B_N) if (plan.boxes[o + B_FLAGS]! & BF_ROUND) roundBoxes++;
  return {
    boxCount: plan.boxCount, buildingCount: plan.buildingCount, laneCount: plan.laneCount, siteCount: plan.firstExtra,
    sitesByKind, megaCount: plan.megaCount, plazaCount: plan.plazaCount, peakCell: plan.peakCell, roundBoxes,
    landmarkCount: plan.landmarkCount,
  };
}
