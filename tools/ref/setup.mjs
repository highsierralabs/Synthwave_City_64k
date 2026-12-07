// npm run ref:setup: the scratch copy of the original at the pinned commit, built twice: its
// production site (dist/, what `measure --original` serves) and its dev harness as a static build
// (dist-harness/dev/, what ref:shots and compare render). Owner: T01.
//
//   npm run ref:setup              make the copy if it is missing or at another commit; else say so
//   npm run ref:setup -- --force   remake it from nothing
//   npm run ref:setup -- --stop    stop anything left listening on 127.0.0.1:5231..5239 by a crashed run
//
// The original's own folder is only read (`git archive`); nothing is built or installed there.
// `npm ci` runs in the copy with --ignore-scripts (no package of the original needs an install
// script to build, and nothing is downloaded into the Playwright cache).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain, parseArgs } from '../../scripts/lib/browser.mjs';
import { COMMIT, COPY, COPY_DIST, COPY_HARNESS, MARKER, ORIGINAL_REPO, PORT_FIRST, PORT_LAST, REF_DIR, copyReady } from './lib.mjs';
import { readTar } from './untar.mjs';

// The harness is built the way the design phase built it for its per-layer runs, without its
// refl=0 change: the dev page as a production bundle, relative base.
const HARNESS_CONFIG = `// Written by tools/ref/setup.mjs (T01): the dev harness as a static production build.
import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  appType: 'mpa',
  logLevel: 'warn',
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, outDir: 'dist-harness', rolldownOptions: { input: { dev: 'dev/index.html' } } },
});
`;

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: COPY, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: process.platform === 'win32' && cmd === 'npm', ...opts });
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed (${r.status}):\n${(r.stdout ?? '') + (r.stderr ?? '')}`.slice(0, 4000));
  }
  return r;
}

/** Listeners on 127.0.0.1:5231..5239 as [{ port, pid }] (Windows netstat, else lsof). */
export function listeners() {
  const out = [];
  if (process.platform === 'win32') {
    const r = spawnSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8' });
    for (const line of (r.stdout ?? '').split(/\r?\n/)) {
      const m = /^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)/.exec(line);
      if (m && +m[1] >= PORT_FIRST && +m[1] <= PORT_LAST) out.push({ port: +m[1], pid: +m[2] });
    }
  } else {
    const r = spawnSync('lsof', ['-nP', `-iTCP:${PORT_FIRST}-${PORT_LAST}`, '-sTCP:LISTEN', '-Fp'], { encoding: 'utf8' });
    for (const line of (r.stdout ?? '').split('\n')) if (line.startsWith('p')) out.push({ port: NaN, pid: +line.slice(1) });
  }
  return out;
}

function stop() {
  const found = listeners();
  if (!found.length) { console.log(`nothing is listening on ${PORT_FIRST}..${PORT_LAST}`); return 0; }
  for (const { port, pid } of found) {
    console.log(`stopping pid ${pid} (port ${port})`);
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/F'], { stdio: 'inherit' });
    else { try { process.kill(pid); } catch (e) { console.log(`  ${e.message}`); } }
  }
  const left = listeners();
  console.log(left.length ? `still listening: ${left.map((l) => l.port).join(', ')}` : 'ports free');
  return left.length ? 1 : 0;
}

function setup(force) {
  if (!force && copyReady()) {
    console.log(`the scratch copy is already there at ${COMMIT.slice(0, 7)} (.tmp/ref/original, with dist/ and dist-harness/): nothing to do`);
    return 0;
  }
  if (!existsSync(join(ORIGINAL_REPO, '.git'))) throw new Error(`the original's repository is not at ${ORIGINAL_REPO} (set SC_ORIGINAL)`);
  const t0 = Date.now();
  rmSync(COPY, { recursive: true, force: true });
  mkdirSync(COPY, { recursive: true });

  // 1. The tree at the commit, read with git archive (a read-only command) and unpacked here.
  const tar = spawnSync('git', ['-C', ORIGINAL_REPO, 'archive', '--format=tar', COMMIT], { maxBuffer: 512 * 1024 * 1024 });
  if (tar.status !== 0) throw new Error(`git archive failed: ${tar.stderr}`);
  let files = 0;
  for (const e of readTar(tar.stdout)) {
    const dest = join(COPY, e.path);
    if (e.type === 'dir') mkdirSync(dest, { recursive: true });
    else { mkdirSync(dirname(dest), { recursive: true }); writeFileSync(dest, e.data); files++; }
  }
  console.log(`copied ${files} files of ${COMMIT.slice(0, 7)} into .tmp/ref/original (${tar.stdout.length} bytes of tar)`);

  // 2. Install exactly what its lockfile says.
  console.log('npm ci in the copy (a few minutes from an empty npm cache)...');
  sh('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error']);

  // 3. Its production site, with its own config.
  const vite = join(COPY, 'node_modules', 'vite', 'bin', 'vite.js');
  sh(process.execPath, [vite, 'build', '--logLevel', 'warn']);
  if (!existsSync(join(COPY_DIST, 'index.html'))) throw new Error('vite build made no dist/index.html');
  console.log('built dist/ (the production site)');

  // 4. Its dev harness, as a static build.
  writeFileSync(join(COPY, 'vite.ref-harness.config.mjs'), HARNESS_CONFIG);
  sh(process.execPath, [vite, 'build', '-c', 'vite.ref-harness.config.mjs']);
  if (!existsSync(join(COPY_HARNESS, 'dev', 'index.html'))) throw new Error('the harness build made no dist-harness/dev/index.html');
  console.log('built dist-harness/ (the dev harness)');

  writeFileSync(MARKER, COMMIT + '\n');
  console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${REF_DIR.replace(/\\/g, '/').replace(/^.*\/(\.tmp\/)/, '$1')}/original at ${COMMIT.slice(0, 7)}`);
  return 0;
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  try {
    process.exit(args.stop ? stop() : setup(!!args.force));
  } catch (error) {
    console.error(`ref:setup failed: ${error.message}`);
    process.exit(1);
  }
}
