// STUB by T00, owned by T14, which replaces this file: the governor (architecture.md 5.4,
// plans/T14-performance.md). The stub keeps the render scale at 1 and never changes the tier.
// It reads engine.ts's frameMs, cpuMs, scale and tier and calls setScale and setTier; the engine
// imports it, so it must not import engine.ts at module load in a way that runs code (functions only).

/** Called once by the app after boot(), before run(): reads the remembered tier and sets up a probe. */
export function govInit(): void {}

/** Called by the engine's loop once per drawn frame, after the updates and before the passes. */
export function govFrame(): void {}
