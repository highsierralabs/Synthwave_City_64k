// The similarity number of a comparison pair, a guide only (design D-11). Pure functions on
// decoded images ({ width, height, data: RGBA bytes }), standard library only. Owner: T01.
//
// similarity(a, b):
//   1. both pictures are reduced to 1/8 size with a box filter, averaging in linear light (so fine
//      detail such as window grids and grain counts by its average brightness, not its pattern);
//   2. each reduced pixel is converted to OKLab (a perceptual colour space in which black to white
//      is a distance of 1);
//   3. the number is 100 x (1 - the mean over pixels of min(1, the OKLab distance)).
// Identical pictures give 100. A white picture against the same with one half black gives 50.

export const FACTOR = 8;

const toLinear = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  toLinear[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Box-filtered linear RGB at 1/factor size: { width, height, rgb: Float64Array }. Partial edge
 *  blocks average the pixels they have. */
export function reduce({ width, height, data }, factor = FACTOR) {
  const w = Math.ceil(width / factor), h = Math.ceil(height / factor);
  const rgb = new Float64Array(w * h * 3);
  const count = new Float64Array(w * h);
  for (let y = 0; y < height; y++) {
    const row = ((y / factor) | 0) * w;
    for (let x = 0; x < width; x++) {
      const o = (row + ((x / factor) | 0));
      const i = (y * width + x) * 4;
      rgb[o * 3] += toLinear[data[i]];
      rgb[o * 3 + 1] += toLinear[data[i + 1]];
      rgb[o * 3 + 2] += toLinear[data[i + 2]];
      count[o]++;
    }
  }
  for (let o = 0; o < w * h; o++) for (let k = 0; k < 3; k++) rgb[o * 3 + k] /= count[o];
  return { width: w, height: h, rgb };
}

/** OKLab of a linear sRGB colour (Ottosson's matrices). */
export function oklab(r, g, b) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

/** The similarity of two decoded pictures of the same size, 0..100 (see the header). */
export function similarity(a, b, factor = FACTOR) {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`pictures differ in size: ${a.width}x${a.height} and ${b.width}x${b.height}`);
  }
  const ra = reduce(a, factor), rb = reduce(b, factor);
  const n = ra.width * ra.height;
  let sum = 0;
  for (let o = 0; o < n; o++) {
    const p = oklab(ra.rgb[o * 3], ra.rgb[o * 3 + 1], ra.rgb[o * 3 + 2]);
    const q = oklab(rb.rgb[o * 3], rb.rgb[o * 3 + 1], rb.rgb[o * 3 + 2]);
    sum += Math.min(1, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
  }
  return 100 * (1 - sum / n);
}

/** The one-line caption written above a pair. `where` is 'left' or 'top' (see layout). */
export function caption({ view, mood, q, t, size, layers, left, right, score, where = 'left' }) {
  const what = layers && layers.length ? `layers ${layers.join(',')}` : 'whole city';
  const [a, b] = where === 'top' ? ['top', 'bottom'] : ['left', 'right'];
  return `${view}  ${mood} ${q} t=${t} ${size[0]}x${size[1]}  ${what}  |  ${a}: ${left}  ${b}: ${right}  |  similarity ${score.toFixed(1)} (guide only)`;
}

/** Font size in px that fits `chars` monospace characters (about 0.55 em each) in `width`, 9..15. */
export function captionFont(width, chars) {
  return Math.max(9, Math.min(15, Math.floor((width - 16) / (chars * 0.56))));
}

/** Widest a pair may be: review pictures stay at or under 1920 px so they are seen unscaled. */
export const MAX_WIDTH = 1920;

/**
 * Where the parts of a pair go: the caption strip on top, then the original on the left and this
 * build on the right, or, when two side by side would be wider than MAX_WIDTH, the original above
 * and this build below. `where` says which.
 */
export function layout(width, height, { gap = 8, captionHeight = 28, maxWidth = MAX_WIDTH } = {}) {
  if (width * 2 + gap <= maxWidth) {
    return {
      where: 'left', width: width * 2 + gap, height: height + captionHeight,
      caption: { x: 0, y: 0, width: width * 2 + gap, height: captionHeight },
      left: { x: 0, y: captionHeight, width, height },
      right: { x: width + gap, y: captionHeight, width, height },
    };
  }
  return {
    where: 'top', width, height: height * 2 + gap + captionHeight,
    caption: { x: 0, y: 0, width, height: captionHeight },
    left: { x: 0, y: captionHeight, width, height },
    right: { x: 0, y: captionHeight + height + gap, width, height },
  };
}
