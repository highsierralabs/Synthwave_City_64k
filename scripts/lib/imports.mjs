// The dependency rules of architecture.md 3.3, checked by reading import lines. Owner: T00.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { ROOT, rel } from './bundle.mjs';

export const LAYERS = ['sky', 'ground', 'buildings', 'street', 'air', 'beams', 'holo', 'post'];
/** Anyone may import these: they import nothing themselves. */
const SHARED = ['contracts', 'features', 'rand'];

/** What a src module may import beyond SHARED, by module id. A module may always import files in
 *  its own folder (a layer's own .ts and .glsl files). */
const ALLOWED = {
  contracts: [],
  features: [],
  rand: [],
  plan: [],
  gl: ['common.glsl'],
  engine: ['gl', 'gov', 'plan', 'engine.glsl'],
  gov: ['engine', 'gl'],
  audio: ['engine'],
  camera: ['engine', 'plan'],
  app: ['*'],
  main: ['*'],
  ...Object.fromEntries(LAYERS.map((l) => [l, ['gl', 'engine', 'plan']])),
};

/** Module id of a src file: 'gl', 'engine', 'common.glsl', or the folder name for src/<dir>/... */
function moduleOf(file) {
  const r = relative(join(ROOT, 'src'), file).replaceAll('\\', '/');
  if (r.startsWith('..')) return null;
  const parts = r.split('/');
  if (parts.length > 1) return parts[0];
  return r.endsWith('.glsl') ? r : r.replace(/\.(ts|d\.ts)$/, '');
}

function listTs(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) listTs(p, out);
    else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

/** [{ file, line, spec, reason }] for every import in src/ that breaks a rule. */
export function importViolations() {
  const out = [];
  for (const file of listTs(join(ROOT, 'src'))) {
    const from = moduleOf(file);
    const allowed = ALLOWED[from];
    const text = readFileSync(file, 'utf8');
    // Multi-line import statements: match from the keyword to the module string.
    for (const m of text.matchAll(/^\s*(?:import|export)\b[^;'"]*?\bfrom\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]/gm)) {
      const spec = m[1] ?? m[2];
      const line = text.slice(0, m.index).split('\n').length;
      const bad = (reason) => out.push({ file: rel(file), line, spec, reason });
      if (!spec.startsWith('.')) { bad('a package import: the product has no runtime dependencies'); continue; }
      const to = moduleOf(resolve(dirname(file), spec));
      if (to === null) { bad('imports from outside src/'); continue; }
      if (!allowed) { bad(`no import rule for module "${from}"`); continue; }
      if (to === from || SHARED.includes(to)) continue;
      if (allowed.includes('*') || allowed.includes(to)) continue;
      if (LAYERS.includes(from) && LAYERS.includes(to)) { bad('a layer never imports another layer'); continue; }
      if (SHARED.includes(from)) { bad(`"${from}" imports nothing (design 3.3)`); continue; }
      bad(`"${from}" may import only ${[...SHARED, ...allowed].join(', ')} (design 3.3)`);
    }
  }
  return out;
}
