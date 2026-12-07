// Bundling shared by build, shot, dev, verify, size and smoke. Owner: T00.
//
//   bundle({ entry, dev, glsl, off, stubs, flat })  esbuild: strip types, one scope, DEV defined,
//                                                   .glsl as text, feature switches decided
//   minifyJs(js)                    terser with several option sets; returns every candidate
//   writeEntry(dir, names, opts)    a generated harness entry importing only the named layers
//   ESBUILD_BASE, TERSER_SETS       the option sets, exported so a test can minify a module the
//                                   way the build does
//
// The shader minifier is loaded fresh on every call (cache-busted by mtime), so a long-lived dev
// server picks up a new version.
import * as esbuild from 'esbuild';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { minify } from 'terser';
import { checkOff, featuresSource, onSet, resolveGlsl } from './features.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const rel = (p) => relative(ROOT, p).replaceAll('\\', '/');
const posix = (p) => p.replaceAll('\\', '/');

/** The product's layers and post, in the order the app inits them. `--layers all` means these. */
export const LAYERS = ['post', 'sky', 'ground', 'buildings', 'street', 'air', 'beams', 'holo'];
/** Harness-only layers, under dev/harness/. */
export const DEV_LAYERS = ['probe'];
/** The modules npm run size measures (stubbed one at a time), with the plan that owns each. The
 *  core row is measured differently (the whole program minus every module above it). */
export const MODULES = [
  ['plan', 'src/plan/index.ts', 'T02'],
  ['post', 'src/post/index.ts', 'T03'],
  ['sky', 'src/sky/index.ts', 'T04'],
  ['ground', 'src/ground/index.ts', 'T05'],
  ['buildings', 'src/buildings/index.ts', 'T06'],
  ['street', 'src/street/index.ts', 'T07'],
  ['air', 'src/air/index.ts', 'T08'],
  ['beams', 'src/beams/index.ts', 'T09'],
  ['holo', 'src/holo/index.ts', 'T10'],
  ['audio', 'src/audio/index.ts', 'T11'],
  ['camera', 'src/camera/index.ts', 'T12'],
  ['app', 'src/app/index.ts', 'T13'],
  ['gov', 'src/gov.ts', 'T14'],
];

/** Source file of a layer name: dev/harness/<name>/index.ts for dev layers, else src/<name>/index.ts. */
export function layerPath(name) {
  return DEV_LAYERS.includes(name) ? join(ROOT, 'dev', 'harness', name, 'index.ts') : join(ROOT, 'src', name, 'index.ts');
}

/** Imports a repository module fresh (cache-busted by mtime). */
export async function freshImport(relPath) {
  const file = join(ROOT, relPath);
  return import(pathToFileURL(file).href + '?v=' + statSync(file).mtimeMs);
}

function listGlsl(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    if (name.isDirectory()) listGlsl(p, out);
    else if (name.name.endsWith('.glsl')) out.push(p);
  }
  return out;
}

/** Every .glsl under src/ (and dev/ when `withDev`), switches decided, minified in one call with
 *  one name map. `stubbed`: relative paths whose GLSL is left out (size's stubbed module). */
export async function minifyAllGlsl({ rename = true, withDev = false, off = [], up = [], stubbed = [] } = {}) {
  const on = onSet(ROOT, off, up);
  const files = [...listGlsl(join(ROOT, 'src')), ...(withDev ? listGlsl(join(ROOT, 'dev')) : [])].sort();
  const sources = {};
  for (const f of files) {
    const key = rel(f);
    if (stubbed.some((d) => key.startsWith(d))) continue;
    sources[key] = resolveGlsl(readFileSync(f, 'utf8'), on);
  }
  const { minifyShaders } = await freshImport('tools/glslmin/index.mjs');
  // T16: language words through macros defined at the top of common.glsl (tools/glslmin/squeeze.mjs).
  const { out, names } = minifyShaders(sources, { rename, macros: { into: 'src/common.glsl', min: 40 } });
  return { out, names, count: Object.keys(sources).length };
}

// glsl.sabotage (verify's self-test) breaks one rename on purpose: in the first bundled shader other
// than common.glsl that calls fog(), one call is renamed to an undeclared name.
function glslPlugin(glsl, off, up = []) {
  return {
    name: 'glsl',
    setup(build) {
      let minified = null, sabotaged = false;
      build.onStart(() => { minified = null; sabotaged = false; });
      build.onLoad({ filter: /\.glsl$/ }, async (args) => {
        const text = resolveGlsl(readFileSync(args.path, 'utf8'), onSet(ROOT, off, up));
        if (!glsl) return { contents: text, loader: 'text', watchFiles: [args.path] };
        minified ??= await minifyAllGlsl({ ...glsl, off, up });
        const key = rel(args.path);
        if (!(key in minified.out)) throw new Error(`glsl: ${key} was not in the minified set`);
        let contents = minified.out[key];
        const call = new RegExp(`\\b${minified.names?.fog ?? 'fog'}\\(`);
        if (glsl.sabotage && !sabotaged && key !== 'src/common.glsl' && call.test(contents)) {
          contents = contents.replace(call, 'zzSabotaged(');
          sabotaged = true;
          console.log(`sabotage: broke the rename of fog() in ${key}`);
        }
        return { contents, loader: 'text' };
      });
    },
  };
}

// stubs: Map of absolute source path -> TypeScript text loaded in its place (size's stubbed module,
// and src/features.ts with switches turned off).
function stubPlugin(stubs) {
  return {
    name: 'stubs',
    setup(build) {
      build.onLoad({ filter: /\.ts$/ }, (args) => {
        const key = resolve(args.path).toLowerCase();
        for (const [path, contents] of stubs) if (resolve(path).toLowerCase() === key) return { contents, loader: 'ts' };
        return undefined;
      });
    },
  };
}

/** The esbuild options every bundle shares. */
export const ESBUILD_BASE = {
  bundle: true,
  target: 'es2022',
  platform: 'browser',
  charset: 'utf8',
  legalComments: 'none',
  logLevel: 'silent',
};

/** esbuild options for one bundle. `glsl` null keeps shaders as written (switches decided); an
 *  object minifies them all together ({ rename, withDev, sabotage, stubbed }). `stubs` replaces
 *  modules (Map path -> text). `off`: feature switches turned off. `flat`: no IIFE and no
 *  "use strict" around the program, for the packed file, whose unpacker evaluates the text with an
 *  indirect eval (global scope, sloppy mode). `on`: switches turned on that src/features.ts has
 *  off (the lab page's build, T14). */
export function bundleOptions({ entry, dev = true, glsl = null, outfile, stubs, off = [], on = [], flat = false } = {}) {
  checkOff(ROOT, [...off, ...on]);
  const all = new Map(stubs ?? []);
  if (off.length || on.length) all.set(join(ROOT, 'src', 'features.ts'), featuresSource(ROOT, off, on));
  return {
    ...ESBUILD_BASE,
    entryPoints: [entry],
    format: flat ? 'esm' : 'iife',
    // T16: esbuild's syntax minifier ahead of terser for the packed program (24 bytes smaller).
    ...(flat ? { minifySyntax: true } : {}),
    define: { DEV: dev ? 'true' : 'false' },
    plugins: [...(all.size ? [stubPlugin(all)] : []), glslPlugin(glsl, off, on)],
    ...(outfile ? { outfile, write: true } : { write: false }),
  };
}

/** Bundles `entry` into one JavaScript text. */
export async function bundle(opts) {
  const result = await esbuild.build(bundleOptions(opts));
  return result.outputFiles[0].text;
}

/** terser option sets tried by the build. Safe transforms only: nothing that changes float
 *  arithmetic (no unsafe_math), so the packed file draws the same pixels as the sources. */
export const TERSER_SETS = {
  A: { compress: { passes: 3, ecma: 2022, pure_getters: true, unsafe_arrows: true, unsafe_methods: true, toplevel: true }, mangle: { toplevel: true } },
  B: { compress: { passes: 2, ecma: 2022, toplevel: true }, mangle: { toplevel: true } },
  C: { compress: { passes: 3, ecma: 2022, pure_getters: true, unsafe_arrows: true, booleans_as_integers: true, keep_fargs: false, hoist_funs: true, toplevel: true }, mangle: { toplevel: true } },
  // T16: C without reduce_funcs (single-use functions stay functions instead of being inlined as
  // closures at their call): about 490 bytes smaller packed, 700 characters longer minified.
  D: { compress: { passes: 3, ecma: 2022, pure_getters: true, unsafe_arrows: true, booleans_as_integers: true, keep_fargs: false, hoist_funs: true, reduce_funcs: false, toplevel: true }, mangle: { toplevel: true } },
};

/** Minifies with one or all option sets; returns [{ name, code }]. */
export async function minifyJs(js, names = Object.keys(TERSER_SETS)) {
  const out = [];
  for (const name of names) {
    const set = TERSER_SETS[name];
    const r = await minify(js, { ecma: 2022, module: false, toplevel: true, ...set, format: { ecma: 2022, comments: false } });
    out.push({ name, code: await constToLet(r.code) });
  }
  return out;
}

/** The index after the string literal that starts (with its quote) at `start`. */
function literalEnd(code, start) {
  const q = code[start];
  if (q !== '"' && q !== "'") throw new Error('hoistShaders: not a plain string literal at ' + start);
  for (let i = start + 1; i < code.length; i++) {
    if (code[i] === '\\') i++;
    else if (code[i] === q) return i + 1;
  }
  throw new Error('hoistShaders: unterminated string at ' + start);
}

/** T16: the shaders side by side. Every string literal of the minified program that is a minified
 *  shader, or several of them joined (terser folds `dirSrc + beamSrc` into one), is replaced by a
 *  fresh name, and the literals are declared once at the top of the program in `let`, ordered by
 *  their source path. Deflate then finds one shader's words in the one before it (about 500 bytes
 *  in the packed file). The same program: a string literal has no side effect, so evaluating it
 *  before everything else changes nothing; the names are new (none occurs anywhere in the text)
 *  and start with `$`, which no window property's name does.
 *  `shaders`: path -> minified text, as minifyAllGlsl gave them to this bundle. */
export async function hoistShaders(code, shaders) {
  const byText = new Map(Object.entries(shaders).map(([path, text]) => [text, path]));
  const pathsOf = (value) => {
    const paths = [];
    let rest = value;
    while (rest) {
      let hit = null;
      for (const [text, path] of byText) if (text && rest.startsWith(text) && (!hit || text.length > hit[0].length)) hit = [text, path];
      if (!hit) return null;
      paths.push(hit[1]);
      rest = rest.slice(hit[0].length);
    }
    return paths.length ? paths : null;
  };
  const { ast } = await minify(code, { compress: false, mangle: false, format: { ecma: 2022, comments: false, ast: true, code: false } });
  const found = [];
  const seen = new Set();
  const walk = (node) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (node.TYPE === 'String' && node.value.length > 64) {
      const paths = pathsOf(node.value);
      if (paths) {
        const end = literalEnd(code, node.start.pos);
        // The text cut out must be this literal: it reads back as the same value.
        if (new Function('return ' + code.slice(node.start.pos, end))() !== node.value) throw new Error('hoistShaders: literal at ' + node.start.pos + ' does not read back');
        found.push({ start: node.start.pos, end, paths: paths.join('+') });
      }
    }
    for (const k of Object.keys(node)) walk(node[k]);
  };
  walk(ast);
  if (!found.length) return code;
  const words = new Set(code.match(/[A-Za-z_$][\w$]*/g));
  const names = [];
  for (let i = 0; names.length < found.length; i++) {
    const name = '$' + i.toString(36);
    if (!words.has(name)) names.push(name);
  }
  found.sort((a, b) => a.start - b.start);
  found.forEach((f, i) => { f.name = names[i]; });
  // Review round 8: a space where the name would join a word on either side (terser prints
  // `return"..."` and `"..."in o`; `return$0` would be one identifier).
  const word = (c) => c !== undefined && /[\w$]/.test(c);
  let body = '', last = 0;
  for (const f of found) {
    body += code.slice(last, f.start) + (word(code[f.start - 1]) ? ' ' : '') + f.name + (word(code[f.end]) ? ' ' : '');
    last = f.end;
  }
  body += code.slice(last);
  // common.glsl (which carries the macro lines) first, then by path: 16 bytes smaller than by path alone.
  const key = (f) => (f.paths === 'src/common.glsl' ? '' : f.paths);
  const order = [...found].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  return 'let ' + order.map((f) => f.name + '=' + code.slice(f.start, f.end)).join(',') + ';' + body;
}

/** T16: global objects the program names often (`Math`, ...) read through short aliases declared at
 *  the top: `let $A=Math;` then `$A.floor(...)`. The same objects, so the same program; only
 *  references are replaced (never a property name or a key), and the alias names occur nowhere
 *  else in the text. Review round 8: a program that declares or assigns one of the names, or uses it
 *  as a shorthand property (`{Math}`, whose key would change), is refused: the rewrite would not be
 *  the same program, and none occurs in the product. */
export async function aliasGlobals(code, globals) {
  const { ast } = await minify(code, { compress: false, mangle: false, format: { ecma: 2022, comments: false, ast: true, code: false } });
  const at = [];
  const seen = new Set();
  const refuse = (name, pos, what) => { throw new Error(`aliasGlobals: ${what} ${name} at ${pos}; the alias would change the program`); };
  const isDeclaration = (node) => {
    for (let p = Object.getPrototypeOf(node); p && p.TYPE; p = Object.getPrototypeOf(p)) if (Object.hasOwn(p, 'TYPE') && p.TYPE === 'SymbolDeclaration') return true;
    return false;
  };
  const walk = (node, parent) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (node.TYPE && globals.includes(node.name) && node.TYPE !== 'SymbolRef' && isDeclaration(node)) refuse(node.name, node.start.pos, 'a binding named');
    if (node.TYPE === 'SymbolRef' && globals.includes(node.name)) {
      if (code.slice(node.start.pos, node.start.pos + node.name.length) !== node.name) throw new Error('aliasGlobals: ' + node.name + ' not at ' + node.start.pos);
      if (parent?.TYPE === 'ObjectKeyVal' && parent.start.pos === node.start.pos) refuse(node.name, node.start.pos, 'a shorthand property');
      if ((parent?.TYPE === 'Assign' && parent.left === node) || ((parent?.TYPE === 'UnaryPrefix' || parent?.TYPE === 'UnaryPostfix') && /^(\+\+|--)$/.test(parent.operator))) refuse(node.name, node.start.pos, 'an assignment to');
      at.push([node.start.pos, node.name]);
    }
    for (const k of Object.keys(node)) walk(node[k], node.TYPE ? node : parent);
  };
  walk(ast, null);
  if (!at.length) return code;
  const words = new Set(code.match(/[A-Za-z_$][\w$]*/g));
  const alias = new Map();
  let n = 0;
  for (const g of globals) {
    let a;
    do { a = '$' + String.fromCharCode(65 + n++); } while (words.has(a));
    alias.set(g, a);
  }
  at.sort((a, b) => a[0] - b[0]);
  let out = '', last = 0;
  for (const [pos, name] of at) {
    out += code.slice(last, pos) + alias.get(name);
    last = pos + name.length;
  }
  return 'let ' + [...alias].map(([g, a]) => a + '=' + g).join(',') + ';' + out + code.slice(last);
}

/** T16: every `const` declaration printed as `let` (2 characters each, and one keyword fewer for
 *  deflate). The same program: TypeScript has already refused any assignment to a const, the
 *  bindings, scopes and dead zones of the two are the same, and a `for (let x of ...)` makes a fresh
 *  binding per pass as `const` does. Done on terser's own tree, so strings (the shaders) and every
 *  other byte of the printed text are untouched. */
export async function constToLet(code) {
  const format = { ecma: 2022, comments: false };
  const { ast } = await minify(code, { compress: false, mangle: false, format: { ...format, ast: true, code: false } });
  const { ast: probe } = await minify('let a', { compress: false, mangle: false, format: { ast: true, code: false } });
  const letNode = Object.getPrototypeOf(probe.body[0]);
  const seen = new Set();
  const walk = (node) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (node.TYPE === 'Const') Object.setPrototypeOf(node, letNode);
    for (const k of Object.keys(node)) walk(node[k]);
  };
  walk(ast);
  return (await minify(ast, { compress: false, mangle: false, format })).code;
}

/** Writes a harness entry under `dir` that imports only the named layers (and the camera when
 *  `tour`), and returns its path. */
export function writeEntry(dir, names, { tour = false } = {}) {
  mkdirSync(dir, { recursive: true });
  const lines = [`import { harness } from '${posix(join(ROOT, 'dev', 'harness', 'index.ts'))}';`];
  const list = [];
  names.forEach((name, i) => {
    const file = layerPath(name);
    if (!existsSync(file)) throw new Error(`unknown layer "${name}" (${rel(file)} does not exist)`);
    lines.push(`import { init as L${i} } from '${posix(file)}';`);
    list.push(`['${name}', L${i}]`);
  });
  if (tour) lines.push(`import { cameraInit } from '${posix(join(ROOT, 'src', 'camera', 'index.ts'))}';`);
  lines.push(`harness([${list.join(', ')}], ${tour ? 'cameraInit' : 'undefined'});`);
  const entry = join(dir, 'entry.ts');
  writeFileSync(entry, lines.join('\n') + '\n');
  return entry;
}

/** Expands a --layers value: 'all' is every product layer plus post; 'none' or empty is none. */
export function parseLayers(value) {
  if (!value || value === true || value === 'none') return [];
  return String(value).split(',').map((s) => s.trim()).filter(Boolean).flatMap((s) => (s === 'all' ? LAYERS : [s]));
}

/** A minimal HTML page that loads a classic script next to it. */
export function pageFor(scriptName) {
  return `<!doctype html><meta charset="utf-8"><body><script src="${scriptName}"></script>`;
}

/** A unique scratch directory under .tmp/<group>/ for one run of a script. */
export function scratchDir(group) {
  const dir = join(ROOT, '.tmp', group, `${process.pid}-${Date.now().toString(36)}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** True when a module file is still T00's stub (its first line says so). */
export function isStub(relPath) {
  const file = join(ROOT, relPath);
  return existsSync(file) && readFileSync(file, 'utf8').startsWith('// STUB by T00');
}
