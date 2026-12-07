# Third-party notices

## What ships

The release file, `docs/release/synthwave-city-64k.html`, contains **no third-party code, library,
font, image or sound**. It has no runtime dependency (`package.json` lists none), makes no network
request, and loads no asset. Everything in it is this repository's own source, packed by this
repository's own tools (`tools/pack`, `tools/glslmin`):

- The program, written for this build in TypeScript and GLSL. Its shaders, city plan, camera and
  music follow the original, [Synthwave City](https://github.com/highsierralabs/Synthwave_City)
  (the operator's own project, MIT), re-expressed here; no file of it is copied in.
- The unpacker at the head of the file and the shader minifier, ported from the operator's earlier
  single-file build, [Synthwave City HTML](https://github.com/highsierralabs/Synthwave_City_html)
  (also the operator's own, MIT).
- Short, widely published algorithms that the original uses and this build repeats bit for bit:
  the mulberry32 random number generator and a 32-bit integer hash mix (`src/rand.ts`). Neither
  build carries a licence text for them; where these two came from was not traced for this file.
- The compressed stream inside the file is produced by `@gfx/zopfli` at build time; it is data,
  and no zopfli code ships. The browser's own `DecompressionStream` unpacks it.

## What builds it (development only, not shipped)

Listed for information, as installed from `package-lock.json` on 2026-12-07
(`node .tmp/T17/licences.mjs`; the licence is the one each package declares). None of these is in
the release file.

| Package | Version | Licence | Job |
|---|---|---|---|
| TypeScript | 6.0.3 | Apache-2.0 | Type checking |
| esbuild | 0.28.2 | MIT | Bundling, type stripping, the dev harness |
| terser | 5.51.2 | BSD-2-Clause | Minifying |
| @gfx/zopfli | 1.0.15 | Apache-2.0 | Deflate |
| Vitest | 5.1.0 | MIT | Unit tests |
| Playwright | 1.64.1 | Apache-2.0 | Screenshots, comparisons, smoke and input runs in real browsers |
| @types/node | 24.19.2 | MIT | Types for the build scripts |

With their own dependencies the lockfile holds 104 packages: 82 MIT, 12 MPL-2.0, 6 Apache-2.0,
2 BSD-3-Clause, 1 ISC and 1 BSD-2-Clause, by each package's declared licence. The browsers
Playwright drives come from its own cache on the build machine and are not part of the repository.

This repository has no licence of its own yet: that is the operator's decision.
