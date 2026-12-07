// Ambient declarations for the product. Owner: T00.

// Shaders import as strings (the build bundles them as text, minified in the shipped file).
declare module '*.glsl' {
  const source: string;
  export default source;
}

/** Build-time flag. `if (DEV) { ... }` is removed from the shipped file. True in the harness and the
 *  unit tests. */
declare const DEV: boolean;

interface Window {
  /** Shader compile and link logs (src/gl.ts, prog). Absent until the first failure. Kept in the
   *  shipped file (design 5.5). */
  __E?: string[];
  /** DEV: per-layer counters of the last frame, written by the engine: for each layer name, draw
   *  calls, vertices and triangles submitted, by pass. Read by scripts/shot.mjs. */
  __S?: Record<string, number[]>;
}
