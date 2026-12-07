// The original's post chain in Node, on the post test card (plans/T03-post.md M1). Owner: T03.
//
// A float reference of what the original's pipeline (docs/original/picture.md 1.3; pmndrs
// BloomEffect with mipmapBlur, ChromaticAberrationEffect, the grade of grade.ts) makes of a linear
// HDR image, and of what this build's chain (src/post/post.glsl) should make of it, so the GPU
// picture can be checked against both by number.
//
//   variant 'original': luminance key on the full-size image, then 7 x 13-tap downs, 6 x 9-tap ups
//                       mixed mix(down_i, up, 0.78)
//   variant 'build':    the same sums (post.glsl keys every scene texel in its first down), its
//                       levels stored divided by 0.22; 'tap': the key on each bilinear tap instead
//   levels:             bloom levels (7 the original's)
//   quant:              { scene, bloom } each 'f32' | 'half' | 'f11' (R11F_G11F_B10F) | 'u8': the
//                       storage format simulated on the scene and on every bloom pass's output
//   grain: never (the GPU's is a hash; shoot with --off FEAT_GRAIN to compare); dither: off.
//
// CLI:
//   node tests/post/ref.mjs --out .tmp/T03/ref-card.png [--variant build] [--levels 7]
//        [--gpu shots/T03/card.png] [--bloom 0] [--ca 0] [--quant-scene f11] [--quant-bloom f11]
// prints the comparison with --gpu: whole-card mean and max level difference, patch centres, and
// the radial profile of the isolated patch.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { deflateSync, crc32 } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** The card (src/post/carddata.ts, bundled with esbuild): { w, h, rgb Float64Array, rows top first }. */
export async function loadCard() {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, 'src/post/carddata.ts')], bundle: true, write: false, format: 'esm', platform: 'node', define: { DEV: 'true' } });
  const mod = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
  const a = mod.cardData(), w = mod.CARD_W, h = mod.CARD_H;
  const rgb = new Float64Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let n = 0; n < 3; n++) rgb[(y * w + x) * 3 + n] = a[((h - 1 - y) * w + x) * 4 + n];
  return { w, h, rgb };
}

// ---- storage formats ----------------------------------------------------------------------------
/** Rounds a value to a float with `m` mantissa bits and a 5-bit exponent (bias 15), round to nearest.
 *  signed: half float; unsigned (11/10-bit): negatives become 0. */
function minifloat(x, m, signed) {
  if (Number.isNaN(x)) return x;
  if (x < 0 && !signed) return 0;
  const s = Math.sign(x), a = Math.abs(x);
  if (a === 0 || !Number.isFinite(a)) return x;
  const maxv = (2 - 2 ** -m) * 2 ** 15;
  if (a > maxv) return s * Infinity;
  const e = Math.max(Math.floor(Math.log2(a)), -14);
  const step = 2 ** (e - m);
  return s * Math.round(a / step) * step;
}
export const QUANT = {
  f32: (x) => Math.fround(x),
  half: (x) => minifloat(x, 10, true),
  f11: (x, n) => minifloat(x, n === 2 ? 5 : 6, false),
  u8: (x) => Math.round(Math.min(Math.max(x, 0), 1) * 255) / 255,
};
function quantize(img, q) {
  const f = QUANT[q];
  for (let i = 0; i < img.length; i++) img[i] = f(img[i], i % 3);
  return img;
}

// ---- sampling -----------------------------------------------------------------------------------
/** Bilinear sample with clamp to edge, uv in 0..1 (texel centres at (i + 0.5) / w); into out[0..2]. */
function bilinear(img, w, h, u, v, out) {
  const x = u * w - 0.5, y = v * h - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const cx0 = Math.min(Math.max(x0, 0), w - 1), cx1 = Math.min(Math.max(x0 + 1, 0), w - 1);
  const cy0 = Math.min(Math.max(y0, 0), h - 1), cy1 = Math.min(Math.max(y0 + 1, 0), h - 1);
  for (let n = 0; n < 3; n++) {
    const a = img[(cy0 * w + cx0) * 3 + n], b = img[(cy0 * w + cx1) * 3 + n];
    const c = img[(cy1 * w + cx0) * 3 + n], d = img[(cy1 * w + cx1) * 3 + n];
    out[n] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }
}

const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const key = (c) => { const k = smooth(0.82, 1.12, luma(c[0], c[1], c[2])); c[0] *= k; c[1] *= k; c[2] *= k; };
const INNER = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
const OUTER = [[-2, 2], [0, 2], [2, 2], [-2, 0], [2, 0], [-2, -2], [0, -2], [2, -2], [0, 0]];

/** One 13-tap down from src (sw x sh) into a new dw x dh image; keyTaps applies the key per tap. */
function down(src, sw, sh, dw, dh, keyTaps) {
  const out = new Float64Array(dw * dh * 3), t = [0, 0, 0];
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const u = (x + 0.5) / dw, v = (y + 0.5) / dh, o = (y * dw + x) * 3;
    for (const [taps, wt] of [[INNER, 0.125], [OUTER, 0.05556]]) for (const [i, j] of taps) {
      const pu = u + i / sw, pv = v + j / sh;
      if (pu < 0 || pu > 1 || pv < 0 || pv > 1) continue;
      bilinear(src, sw, sh, pu, pv, t);
      if (keyTaps) key(t);
      for (let n = 0; n < 3; n++) out[o + n] += t[n] * wt;
    }
  }
  return out;
}

/** The 9-tap tent of src (sw x sh) sampled for every pixel of a dw x dh image. */
function tent(src, sw, sh, dw, dh) {
  const out = new Float64Array(dw * dh * 3), t = [0, 0, 0];
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const u = (x + 0.5) / dw, v = (y + 0.5) / dh, o = (y * dw + x) * 3;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      bilinear(src, sw, sh, u + i / sw, v + j / sh, t);
      const wt = (2 - Math.abs(i)) * (2 - Math.abs(j)) / 16;
      for (let n = 0; n < 3; n++) out[o + n] += t[n] * wt;
    }
  }
  return out;
}

/** The bloom texture (the original's top up level, before x 1.15) and its size. */
export function bloom(scene, w, h, { variant = 'original', levels = 7, quant = {} } = {}) {
  const qb = quant.bloom ?? 'f32';
  let src = scene, sw = w, sh = h;
  if (variant !== 'tap') {
    src = Float64Array.from(scene);
    const t = [0, 0, 0];
    for (let i = 0; i < w * h; i++) { t[0] = src[i * 3]; t[1] = src[i * 3 + 1]; t[2] = src[i * 3 + 2]; key(t); src.set(t, i * 3); }
    quantize(src, qb);
  }
  const downs = [];
  for (let i = 0; i < levels; i++) {
    const dw = Math.round(sw / 2) || 1, dh = Math.round(sh / 2) || 1;
    const d = quantize(down(src, sw, sh, dw, dh, variant === 'tap' && i === 0), qb);
    downs.push([d, dw, dh]);
    src = d; sw = dw; sh = dh;
  }
  // Ups: up_i = mix(down_i, tent(up_i+1), 0.78). The build stores up_i / 0.22 in place, which is
  // the same number times a constant, so the same values model both (quantised at its own scale).
  let [prev, pw, ph] = downs[levels - 1];
  for (let i = levels - 2; i >= 0; i--) {
    const [d, dw, dh] = downs[i];
    const t = tent(prev, pw, ph, dw, dh);
    const up = new Float64Array(d.length);
    const scale = variant === 'original' ? 1 : 1 / 0.22;
    for (let k = 0; k < d.length; k++) up[k] = QUANT[qb]((0.22 * d[k] + 0.78 * t[k]) * scale, k % 3) / scale;
    prev = up; pw = dw; ph = dh;
  }
  return [prev, pw, ph];
}

/** The original's grade of one linear colour c (array of 3, changed in place) at uv (u, v). */
export function grade(c, u, v, exposure = 1) {
  for (let n = 0; n < 3; n++) c[n] = Math.max(c[n], 0) * exposure;
  const qx = u - 0.5, qy = v - 0.5, vv = qx * qx + qy * qy;
  const vig = 1 - 0.42 * smooth(0.08, 0.62, vv);
  for (let n = 0; n < 3; n++) c[n] *= vig;
  curve(c);
  for (let n = 0; n < 3; n++) c[n] = c[n] + (c[n] * c[n] * (3 - 2 * c[n]) - c[n]) * 0.18;
  return c;
}

/** The neon curve (grade.ts gradeNeon, hold 0.45), in place. */
export function curve(c) {
  const l = luma(c[0], c[1], c[2]);
  const held = c.map((x) => x * ((1 - Math.exp(-l)) / Math.max(l, 1e-4)));
  const peak = Math.max(...held);
  if (peak > 1) { const t = Math.min(Math.max((peak - 1) * 0.25, 0), 0.6); for (let n = 0; n < 3; n++) held[n] = held[n] / peak + (1 - held[n] / peak) * t; }
  for (let n = 0; n < 3; n++) c[n] = Math.min(Math.max((1 - Math.exp(-c[n])) + (held[n] - (1 - Math.exp(-c[n]))) * 0.45, 0), 1);
  return c;
}

export const srgb = (x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);

/** The whole chain: { w, h, rgb } linear -> Float64Array of sRGB 0..1 (rows top first). */
export function chain(card, { variant = 'original', levels = 7, quant = {}, bloomGain = 1.15, ca = true, exposure = 1 } = {}) {
  const { w, h } = card;
  // NaN and infinity become black (what the build's guard does; the original has none).
  const scene = quantize(card.rgb.map((x) => (Number.isFinite(x) ? Math.max(x, 0) : 0)), quant.scene ?? 'f32');
  const [b, bw, bh] = bloom(scene, w, h, { variant, levels, quant });
  const out = new Float64Array(w * h * 3), c = [0, 0, 0], t = [0, 0, 0], bl = [0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // uv with v up, as GL's (the card's row 0 is the top).
    const u = (x + 0.5) / w, v = 1 - (y + 0.5) / h;
    const sample = (su, sv, o) => bilinear(scene, w, h, su, 1 - sv, o);
    sample(u, v, c);
    if (ca) {
      const d = Math.max(Math.hypot(u - 0.5, v - 0.5) * 2 - 0.2, 0);
      const sx = 0.0011 * d, sy = 0.00066 * (w / h) * d;
      sample(u + sx, v + sy, t); c[0] = t[0];
      sample(u - sx, v - sy, t); c[2] = t[2];
    }
    bilinear(b, bw, bh, u, 1 - v, bl);
    for (let n = 0; n < 3; n++) { const bb = bl[n] * bloomGain; c[n] = c[n] + bb - Math.min(c[n] * bb, 1); }
    grade(c, u, v, exposure);
    for (let n = 0; n < 3; n++) out[(y * w + x) * 3 + n] = srgb(Math.max(c[n], 0));
  }
  return out;
}

/** sRGB 0..1 floats to 8-bit levels (0..255, unrounded floats kept for comparisons). */
export const levels8 = (img) => img.map((x) => Math.min(Math.max(x, 0), 1) * 255);

export function writePng(path, w, h, rgb01) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let i = 0; i < w * 3; i++) raw[y * (w * 3 + 1) + 1 + i] = Math.round(Math.min(Math.max(rgb01[y * w * 3 + i], 0), 1) * 255);
  }
  const chunk = (type, data) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0);
    b.write(type, 4, 'ascii');
    data.copy(b, 8);
    b.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

/** A PNG (screenshot) as levels 0..255, rgb, rows top first. */
export async function readPng(path) {
  const { decodePng } = await import(pathToFileURL(join(ROOT, 'scripts/lib/png.mjs')).href);
  const { width, height, data } = decodePng(readFileSync(path));
  const out = new Float64Array(width * height * 3);
  for (let i = 0; i < width * height; i++) for (let n = 0; n < 3; n++) out[i * 3 + n] = data[i * 4 + n];
  return { w: width, h: height, rgb: out };
}

/** Mean and max absolute difference (levels) over a rectangle (x, y from the top). */
export function diff(a, b, w, x0 = 0, y0 = 0, x1 = w, y1 = a.length / 3 / w) {
  let s = 0, m = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let k = 0; k < 3; k++) {
    const d = Math.abs(a[(y * w + x) * 3 + k] - b[(y * w + x) * 3 + k]);
    s += d; m = Math.max(m, d); n++;
  }
  return { mean: s / n, max: m };
}

/** Mean level (all three channels averaged) on rings of 4 px around a centre, radius 0 .. rmax. */
export function profile(img, w, h, cx, cy, rmax = 200, step = 4) {
  const sums = new Float64Array(Math.ceil(rmax / step) + 1), counts = new Float64Array(sums.length);
  for (let y = Math.max(0, cy - rmax); y < Math.min(h, cy + rmax); y++) for (let x = Math.max(0, cx - rmax); x < Math.min(w, cx + rmax); x++) {
    const r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (r >= rmax) continue;
    const k = Math.floor(r / step);
    sums[k] += (img[(y * w + x) * 3] + img[(y * w + x) * 3 + 1] + img[(y * w + x) * 3 + 2]) / 3;
    counts[k]++;
  }
  return Array.from(sums, (s, k) => (counts[k] ? s / counts[k] : 0));
}

async function main() {
  const args = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
  const card = await loadCard();
  const opts = {
    variant: args.variant ?? 'original', levels: Number(args.levels ?? 7),
    quant: { scene: args['quant-scene'] ?? 'f32', bloom: args['quant-bloom'] ?? 'f32' },
    bloomGain: args.bloom === '0' ? 0 : 1.15, ca: args.ca !== '0', exposure: Number(args.exposure ?? 1),
  };
  const t0 = Date.now();
  const img = chain(card, opts);
  const ref = levels8(img);
  console.log(`ref: ${JSON.stringify(opts)} in ${Date.now() - t0} ms`);
  if (args.out) { writePng(resolve(args.out), card.w, card.h, img); console.log(`wrote ${args.out}`); }
  if (args.gpu) {
    const g = await readPng(resolve(args.gpu));
    const w = card.w;
    const d = diff(ref, g.rgb, w);
    console.log(`whole card: mean ${d.mean.toFixed(2)} max ${d.max.toFixed(1)} levels`);
    const levelsK = [0.05, 0.3, 1, 2, 4, 10];
    let worst = 0;
    const rows = [];
    for (let k = 0; k < 6; k++) {
      const cells = [];
      for (let c = 0; c < 8; c++) {
        const x = 24 + 60 * c + 8, y = 20 + 44 * k + 8;
        const p = diff(ref, g.rgb, w, x, y, x + 4, y + 4);
        worst = Math.max(worst, p.max);
        cells.push(p.max.toFixed(1));
      }
      rows.push(`  level ${String(levelsK[k]).padEnd(4)} max per colour: ${cells.join(' ')}`);
    }
    console.log(`patch centres (4 x 4): worst ${worst.toFixed(1)} levels\n${rows.join('\n')}`);
    const pr = profile(ref, w, card.h, 840, 140), pg = profile(g.rgb, w, card.h, 840, 140);
    console.log(`isolated patch profile, every 4 px (ref / gpu / diff):`);
    console.log('  ' + pr.slice(0, 50).map((v, i) => `${i * 4}:${v.toFixed(0)}/${pg[i].toFixed(0)}`).join(' '));
    console.log(`  max |diff| ${Math.max(...pr.map((v, i) => Math.abs(v - pg[i]))).toFixed(2)} levels`);
    for (const [name, x, y] of [['NaN', 520, 220], ['Inf', 640, 220]]) {
      let black = 0;
      for (let yy = y - 24; yy < y + 40; yy++) for (let xx = x - 24; xx < x + 40; xx++) {
        if (xx >= x && xx < x + 16 && yy >= y && yy < y + 16) continue;
        const o = (yy * w + xx) * 3;
        if (g.rgb[o] + g.rgb[o + 1] + g.rgb[o + 2] === 0) black++;
      }
      const ring = diff(ref, g.rgb, w, x - 24, y - 24, x + 40, y + 40);
      console.log(`${name} patch: black pixels within 24 px outside it ${black}; region vs ref mean ${ring.mean.toFixed(2)} max ${ring.max.toFixed(1)}`);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
