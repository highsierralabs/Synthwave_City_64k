// The feature switches at build time (architecture.md 5.1). Owner: T00.
//
//   readFeatures(root)            { name: boolean } from src/features.ts as it is on disk
//   featuresSource(root, off, on) the text of src/features.ts with the switches in `off` set false
//                                 and those in `on` set true (the lab page's build, T14)
//   pictureSwitches(root)         the switches of the picture's plans (T03 to T10), by the section
//                                 comments of src/features.ts
//   resolveGlsl(text, on)         GLSL with every `#ifdef FEAT_X` / `#ifndef FEAT_X` block decided
//
// GLSL switches are decided here, at bundle time, in every build (the harness too), so no FEAT_
// name ever ships and a shader sees exactly the switches the TypeScript sees. Only #ifdef and
// #ifndef of a FEAT_ name are decided; every other directive passes through untouched (nesting
// is tracked so an #else or #endif belongs to the right #if).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const LINE = /^export const (FEAT_[A-Z0-9_]+)\s*=\s*(true|false)\s*;/;

/** The switches and their committed values. */
export function readFeatures(root) {
  const out = {};
  for (const line of readFileSync(join(root, 'src', 'features.ts'), 'utf8').split('\n')) {
    const m = LINE.exec(line.trim());
    if (m) out[m[1]] = m[2] === 'true';
  }
  return out;
}

/** Throws on a name that is not a switch, so a typo on the command line cannot pass silently. */
export function checkOff(root, off) {
  const all = readFeatures(root);
  for (const name of off) if (!(name in all)) throw new Error(`--off ${name}: no such switch in src/features.ts`);
}

/** src/features.ts with the switches in `off` turned to false and those in `on` to true. */
export function featuresSource(root, off, on = []) {
  const set = new Set(off), up = new Set(on);
  return readFileSync(join(root, 'src', 'features.ts'), 'utf8')
    .split('\n')
    .map((line) => {
      const m = LINE.exec(line.trim());
      return m && set.has(m[1]) ? line.replace('= true', '= false') : m && up.has(m[1]) ? line.replace('= false', '= true') : line;
    })
    .join('\n');
}

/** The set of switch names that are on for a build with `off` turned off and `on` turned on. */
export function onSet(root, off = [], on = []) {
  const all = readFeatures(root);
  const set = new Set(off);
  return new Set(Object.keys(all).filter((k) => (all[k] || on.includes(k)) && !set.has(k)));
}

/** The switches of the picture (sections "// <layer> (T03)" to "(T10)" of src/features.ts). */
export function pictureSwitches(root) {
  const out = [];
  let task = 0;
  for (const line of readFileSync(join(root, 'src', 'features.ts'), 'utf8').split('\n')) {
    const sec = /^\/\/ .*\(T(\d\d)\)\s*$/.exec(line.trim());
    if (sec) task = Number(sec[1]);
    const m = LINE.exec(line.trim());
    if (m && task >= 3 && task <= 10) out.push(m[1]);
  }
  return out;
}

/** Decides every #ifdef FEAT_X / #ifndef FEAT_X block of a GLSL text. */
export function resolveGlsl(text, on) {
  const out = [];
  // Stack of frames: { feat: boolean, keep: boolean (this branch), parentKeep: boolean }.
  const stack = [];
  const keeping = () => stack.every((f) => f.keep);
  for (const line of text.split('\n')) {
    const t = line.trim();
    const m = /^#\s*(ifdef|ifndef)\s+(FEAT_[A-Z0-9_]+)\s*(\/\/.*)?$/.exec(t);
    if (m) {
      const def = on.has(m[2]);
      stack.push({ feat: true, keep: m[1] === 'ifdef' ? def : !def });
      continue;
    }
    if (/^#\s*if/.test(t)) {
      stack.push({ feat: false, keep: true });
      if (keeping()) out.push(line);
      continue;
    }
    if (/^#\s*(else|elif)\b/.test(t)) {
      const top = stack[stack.length - 1];
      if (top && top.feat) {
        if (/^#\s*elif/.test(t)) throw new Error('glsl: #elif after #ifdef FEAT_ is not supported');
        top.keep = !top.keep;
        continue;
      }
      if (keeping()) out.push(line);
      continue;
    }
    if (/^#\s*endif\b/.test(t)) {
      const top = stack.pop();
      if (!top) throw new Error('glsl: #endif without #if');
      if (!top.feat && keeping()) out.push(line);
      continue;
    }
    if (keeping()) out.push(line);
  }
  if (stack.length) throw new Error('glsl: unterminated #if');
  return out.join('\n');
}
