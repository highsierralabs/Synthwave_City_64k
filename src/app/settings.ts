// The stored settings, the seed and the step-down rule (plans/T13-app-shell.md M2; behaviour.md
// APP-10, APP-12, APP-13). Pure: no DOM, so tests/app can run it in node.
//
// The record is one comma-separated string: S joined (its slots by their S_* index), then the tier
// to keep (K_TIER) and the step-down mark (K_MARK). S_TIER in it is the tier of that moment, which a
// ?q= may have forced, so it is never read back; K_TIER is the one the user chose or the governor
// stepped to. S_MODE and S_MOTION are never read back either. Each field is validated alone; what
// is missing or garbled reads as NaN and the caller keeps its default.
import { S_SEED } from '../contracts';
import { FEAT_STATIONS5 } from '../features';

/** Slots after S in the record: the tier to keep, and the step-down mark. */
export const K_TIER = 9;
export const K_MARK = 10;
export const K_N = 11;

/** Stations on air (contracts.ts STATION_TABLE): five, or the first three without FEAT_STATIONS5. */
export const ON_AIR = FEAT_STATIONS5 ? 5 : 3;

/** A city number typed or given as ?seed=: digits only (spaces around trimmed), 1 to 4294967295.
 *  Anything else gives 0. */
export function parseSeed(text: string | null | undefined): number {
  const t = String(text).trim();
  return /^\d{1,10}$/.test(t) && +t > 0 && +t < 2 ** 32 ? +t : 0;
}

/** The stored record to values by slot (S_MOOD .. S_SEED, K_TIER, K_MARK), NaN where a field is
 *  missing or not one of its allowed spellings. */
export function parse(text: string | null | undefined): Float64Array {
  const fields = String(text).split(',');
  const out = new Float64Array(K_N);
  // Allowed spellings by slot, as Float64Array.join writes them; 'x' is never written.
  const allowed = ('0 1 2|x|0 30 60|0 1|0 1 2' + (FEAT_STATIONS5 ? ' 3 4' : '') + '|0 0.7|x|x|x|0 1 2|0 1 2').split('|');
  for (let i = 0; i < K_N; i++) {
    const f = fields[i]!;
    out[i] = i == S_SEED ? parseSeed(f) || NaN : allowed[i]!.split(' ').includes(f) ? +f : NaN;
  }
  return out;
}

/** The record for these settings: S joined, then the tier to keep and the mark (-1 none). */
export function record(s: Float64Array, keep: number, mark: number): string {
  return s.join() + ',' + keep + ',' + mark;
}

/** The step-down rule (APP-13): a mark is the tier of a boot that never drew four frames, so the
 *  next boot uses at most one tier under it, not below Low; no mark (-1 or NaN) changes nothing.
 *  Capping (not comparing with the tier about to be used) makes a forced ?q= converge to Low too
 *  (review round 2, finding 8: High, Medium, High, Medium before). */
export function stepDown(mark: number, tierNow: number): number {
  return mark >= 0 ? Math.max(0, Math.min(tierNow, mark - 1)) : tierNow;
}
