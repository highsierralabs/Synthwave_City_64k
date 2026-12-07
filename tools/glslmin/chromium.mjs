// Launches the cached Chromium on the real GPU for the shader minifier's GPU proof. Owner: T00.
// A thin wrapper over scripts/lib/browser.mjs (one browser finder in the repository).
import { findChromium, launch } from '../../scripts/lib/browser.mjs';

export { findChromium };

/** Launches headless Chromium on the real GPU (ANGLE on D3D11 on Windows). */
export async function launchGpu() {
  const executablePath = findChromium();
  return { browser: await launch('gpu'), executablePath };
}
