// Token rewrites that shorten the text without changing what it means (T16's squeeze). Owner: T00;
// written by T16 for bytes only. Both run on the token list after pruning and before renaming, and
// leave every preprocessor line alone.
//
// mergeDeclarations: "T a=x;T b=y;" -> "T a=x,b=y;" when two declaration statements stand next to
//   each other with exactly the same qualifiers and type (GLSL ES 3.00 4.3, a declaration may list
//   several declarators; each name is in scope from the end of its own declarator, so a later
//   initializer that reads an earlier name reads the same thing). Only statements that start right
//   after ";", "{" or "}" outside any parenthesis, or after a directive line when every build of the
//   shader has finished its statement there (review round 8); never across a directive line; never a
//   function, a block, an array type ("float[3] a") or a layout-qualified declaration.
// constructorInts: "vec3(0.,1.,-2.)" -> "vec3(0,1,-2)": an argument of a vector or matrix
//   constructor that is a whole-number float literal (optionally negated) is written as an int.
//   Constructors convert every scalar argument to their component type (5.4.1), so the value is
//   the same. Only a canonical decimal (no leading zero: "010" would be octal) of at most 2^24, which
//   a float and an int both hold exactly, and never a negative zero (review round 8). Never an array
//   constructor ("vec4[2](...)"), never on a directive line.

import { BUILTINS, KEYWORDS, TYPES } from './names.mjs';

const QUALIFIERS = new Set(['const', 'in', 'out', 'flat', 'smooth', 'centroid', 'uniform', 'highp', 'mediump', 'lowp', 'invariant']);
const CTORS = new Set(['vec2', 'vec3', 'vec4', 'ivec2', 'ivec3', 'ivec4', 'uvec2', 'uvec3', 'uvec4', 'bvec2', 'bvec3', 'bvec4',
  'mat2', 'mat3', 'mat4', 'mat2x2', 'mat2x3', 'mat2x4', 'mat3x2', 'mat3x3', 'mat3x4', 'mat4x2', 'mat4x3', 'mat4x4']);

/** The declaration statement starting at k: { prefix: [k, typeIndex], end: index of its ";" } or null. */
function declarationAt(toks, k, types) {
  let j = k;
  while (toks[j] && toks[j].t === 'id' && QUALIFIERS.has(toks[j].v) && !toks[j].dir) j++;
  const type = toks[j];
  if (!type || type.dir || type.t !== 'id' || !types.has(type.v) || type.v === 'void') return null;
  const name = toks[j + 1];
  if (!name || name.t !== 'id' || name.dir || types.has(name.v)) return null;
  if (toks[j + 2]?.v === '(') return null; // a function
  let depth = 0;
  for (let q = j + 2; q < toks.length; q++) {
    const t = toks[q];
    if (t.dir) return null;
    const v = t.v;
    if (v === '(' || v === '[') depth++;
    else if (v === ')' || v === ']') { if (--depth < 0) return null; }
    else if (v === '{' || v === '}') return null;
    else if (v === ';' && depth === 0) return { start: k, type: j, end: q };
  }
  return null;
}

const samePrefix = (toks, a, b) => {
  if (a.type - a.start !== b.type - b.start) return false;
  for (let i = 0; i <= a.type - a.start; i++) if (toks[a.start + i].v !== toks[b.start + i].v) return false;
  return true;
};

/** Merges neighbouring declarations of the same type. Returns a new token list. */
export function mergeDeclarations(toks, structs = new Set()) {
  const types = new Set([...TYPES, ...structs]);
  const drop = new Set();
  const comma = new Set();
  let paren = 0;
  let prev = null; // the last declaration statement, when it ended right before the current token
  // Review round 8: a statement can run across a directive line ("uniform" alone inside "#ifdef FS",
  // then "#endif", then "float a;"), so the token after a directive line starts a statement only if
  // no directive line since the last ";", "{" or "}" outside every conditional followed an
  // unfinished statement (`open`; `cond` counts the open #if/#ifdef/#ifndef).
  let open = false, cond = 0, last = null;
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.dir) {
      if (t.t === '#') {
        const name = toks[k + 1]?.t === 'id' ? toks[k + 1].v : '';
        if (name === 'if' || name === 'ifdef' || name === 'ifndef') cond++;
        else if (name === 'endif') cond--;
        if (last && last.v !== ';' && last.v !== '{' && last.v !== '}') open = true;
      }
      prev = null;
      continue;
    }
    last = t;
    if (cond === 0 && (t.v === ';' || t.v === '{' || t.v === '}')) open = false;
    if (t.v === '(') paren++;
    else if (t.v === ')') paren--;
    const before = toks[k - 1];
    const atStart = paren === 0 && (k === 0 || (before.t === 'eol' && !open) || before.v === ';' || before.v === '{' || before.v === '}');
    if (!atStart || t.t !== 'id') { if (t.v !== ';') prev = null; continue; }
    const d = declarationAt(toks, k, types);
    if (!d) { prev = null; continue; }
    if (prev && prev.end === k - 1 && samePrefix(toks, prev, d)) {
      comma.add(prev.end);
      for (let i = d.start; i <= d.type; i++) drop.add(i);
      prev = { ...prev, end: d.end };
    } else {
      prev = d;
    }
    k = d.end; // the statement's own tokens hold no other statement start (and no directive)
    last = toks[k];
    if (cond === 0) open = false;
  }
  const out = [];
  toks.forEach((t, i) => {
    if (drop.has(i)) return;
    out.push(comma.has(i) ? { ...t, v: ',' } : t);
  });
  return out;
}

/**
 * The language words (types, keywords, built-in functions and variables) worth writing
 * through a macro: "#define a1 smoothstep" once, then "a1(" everywhere. A macro is expanded before
 * the compiler sees a token, so the program is the same. Only identifiers outside directive lines,
 * not after "." and not renamed (`sites`) are counted; the caller names and replaces them.
 * options: { words?: string[] (exactly these), min?: number (estimated characters saved with a
 * two-letter name, default 0) }. Returns Map word -> count.
 */
export function macroCandidates(files, sites, options = {}) {
  const count = new Map();
  files.forEach((toks, f) => {
    toks.forEach((t, k) => {
      if (t.t !== 'id' || t.dir || (k > 0 && toks[k - 1].v === '.') || sites[f].has(k)) return;
      if (!(TYPES.has(t.v) || BUILTINS.has(t.v) || KEYWORDS.has(t.v) || t.v.startsWith('gl_'))) return;
      count.set(t.v, (count.get(t.v) ?? 0) + 1);
    });
  });
  const est = (w) => count.get(w) * (w.length - 2) - (w.length + 12);
  const keep = options.words ? (w) => options.words.includes(w) : (w) => est(w) > (options.min ?? 0);
  return new Map([...count].filter(([w]) => keep(w)));
}

/** Whole-number float literals as constructor arguments become ints. Returns a new token list. */
export function constructorInts(toks) {
  const out = toks.map((t) => ({ ...t }));
  for (let k = 0; k + 1 < out.length; k++) {
    const t = out[k];
    if (t.dir || t.t !== 'id' || !CTORS.has(t.v) || out[k + 1].v !== '(') continue;
    if (k > 0 && out[k - 1].v === '.') continue;
    // Arguments at depth 1 of this call.
    let depth = 0;
    let argStart = k + 2;
    for (let q = k + 1; q < out.length; q++) {
      const v = out[q].v;
      if (v === '(' || v === '[') depth++;
      else if (v === ')' || v === ']') depth--;
      if ((depth === 1 && v === ',') || (depth === 0 && v === ')')) {
        const arg = out.slice(argStart, q);
        const lit = arg.length === 1 ? arg[0] : arg.length === 2 && arg[0].v === '-' ? arg[1] : null;
        const whole = lit && lit.t === 'num' ? /^(0|[1-9]\d*)?\.0*$/.exec(lit.v) : null;
        if (whole && Number(whole[1] ?? 0) <= 16777216 && !(lit !== arg[0] && !Number(whole[1] ?? 0))) lit.v = whole[1] ?? '0';
        argStart = q + 1;
        if (depth === 0) break;
      }
    }
  }
  return out;
}
