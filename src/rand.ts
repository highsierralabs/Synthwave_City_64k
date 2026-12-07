// Seeded random numbers and integer hashes: the original's src/core/random.ts and its engine's
// hashText, bit for bit, in the flat style the packer rewards (no objects). Owner: T00, frozen.
// Imports nothing; nothing here reads a clock or Math.random.
//
// The original's `createRng(seed)` returns an object; here there is one current stream, held in
// RNG = [state, base]. rngSeed(seed) makes it createRng(seed); rngFork(label) replaces it with
// createRng(seed).fork(label) of the current stream's base, exactly as the original's fork; rnd()
// and friends draw from it. A user that interleaves streams saves and restores one with
// rngGet(out) / rngSet(src) (two numbers). The plan draws in the original's order, so the same seed
// gives the same city.

/** A well-mixed 32-bit hash of an integer (the GLSL hashu() is the same mix). */
export function hash32(x: number): number {
  let h = x | 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Combines several integers into one hash. */
export function hashInts(...values: number[]): number {
  let h = 0x9e3779b9;
  for (let i = 0; i < values.length; i++) h = hash32(h ^ (values[i]! | 0));
  return h;
}

/** Hash to a float in [0, 1). */
export function hashUnit(...values: number[]): number {
  return hashInts(...values) / 4294967296;
}

/** The original engine's text hash (layer seeds: hashInts(seed, hashText(layerId))). */
export function hashText(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return h;
}

/** The seed the original gives a layer: hashInts(seed, hashText(id)), e.g. layerSeed(seed, 'sky'). */
export function layerSeed(seed: number, id: string): number {
  return hashInts(seed, hashText(id));
}

/** The current stream: [state, base]. */
export const RNG = new Uint32Array(2);

/** Makes the current stream the original's createRng(seed) (mulberry32). */
export function rngSeed(seed: number): void {
  RNG[0] = RNG[1] = hash32(seed) || 1;
}

/** Replaces the current stream with its fork(label): createRng(hashInts(base, label)). */
export function rngFork(label: number): void {
  rngSeed(hashInts(RNG[1]!, label));
}

/** Float in [0, 1): the original's next(). */
export function rnd(): number {
  const s = RNG[0] = (RNG[0]! + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Float in [min, max): the original's range(). */
export function rndRange(min: number, max: number): number {
  return min + (max - min) * rnd();
}

/** Integer in [min, max], both inclusive: the original's int(). pick(items) is
 *  items[rndInt(0, items.length - 1)]. */
export function rndInt(min: number, max: number): number {
  return min + Math.floor(rnd() * (max - min + 1));
}

/** True with probability p: the original's chance(). */
export function rndChance(p: number): boolean {
  return rnd() < p;
}

/** Copies the current stream into out[0..1]. */
export function rngGet(out: Uint32Array): void {
  out[0] = RNG[0]!;
  out[1] = RNG[1]!;
}

/** Makes src[0..1] the current stream. */
export function rngSet(src: Uint32Array): void {
  RNG[0] = src[0]!;
  RNG[1] = src[1]!;
}
