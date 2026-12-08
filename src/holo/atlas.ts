// The advert atlas (plans/T10-holograms.md M1, design D-10). Owner: T10. Imports no GL, so the
// generator can be sized and drawn alone.
//
// Every advert is generated from one grammar instead of the original's 51 kB of hand-drawn
// routines: a layout (motif left, motif right, motif as backdrop, or text only), an ink pattern,
// motifs (rule motifs drawn by code, a few bespoke ones as SVG path strings), and a column of lines
// in a handful of styles (wordmark, outlined wordmark, frequency numerals, stacked letters, tracked
// subline, small line, badge, rule, FM dial, glyph run, a row of motifs), laid out top to bottom
// and fitted to the text area. The copy is invented (the original's, docs/original/moving.md 5.2);
// the five station billboards read their names and frequencies from the contracts' station table.
//
// The canvas holds inks, not colours (moving.md 4.1): red is the panel's ink A, green its ink B,
// blue white-hot. The texture is RGBA8 and read as linear values, so dim levels are written at the
// levels the original's sRGB-decoded canvas gave (a 50% ink is 0.22, written #380000 -> 0x38).
//
// Layout (the original's, layout.ts): 16 wide cells 512 x 256 at y 0..1024 (4 a row), 8 tall cells
// 256 x 512 at y 1024..1536, 4 strips 2048 x 128 at y 1536..2048, all in a 2048 space scaled to
// the canvas. Every cell keeps a 10-unit black border so mip levels do not bleed.
import { STATION_TABLE } from '../contracts';
// Switches (src/features.ts). Each single-use rule motif draws nothing when its switch is off; the
// advert keeps its other motifs and its words: GRID perspective grid floor (ZEPHYRA), SKYLINE
// skyline with lit windows (STRATA TOWERS), BULBS marquee bulbs (ARCADE), CHECKER chequered floor
// (PLAZA's billboard), LASERS lasers converging (STARPORT's billboard), BARS equaliser bars (SUNSET
// FM tall, CLUB PARALLAX), HALFTONE halftone (KILOVOLT, GRAVBALL), MOON crescent moon (VELVET,
// HOTEL), SPEED speed lines (HYPERLINE, OBSIDIAN; the car's fallback). FEAT_HOLO_SUBLINES: the
// copy's taglines, small lines and the tails of sublines that do not name the product.
// The chequered floor, the lasers and the fluted columns belong to the billboards of the two
// stations FEAT_STATIONS5 adds and to nothing else, so they are built only with it: with three
// stations on air no advert names them, and code nothing calls would ship.
import {
  FEAT_HOLO_SUBLINES, FEAT_MOTIF_BARS, FEAT_MOTIF_BOLT, FEAT_MOTIF_BOWL, FEAT_MOTIF_BULBS, FEAT_MOTIF_CAN,
  FEAT_MOTIF_CAR, FEAT_MOTIF_CASSETTE, FEAT_MOTIF_CHECKER, FEAT_MOTIF_EYE, FEAT_MOTIF_GRID, FEAT_MOTIF_HALFTONE,
  FEAT_MOTIF_LASERS, FEAT_MOTIF_MOON, FEAT_MOTIF_PALM, FEAT_MOTIF_PLANET, FEAT_MOTIF_SKYLINE, FEAT_MOTIF_SPEED,
  FEAT_STATIONS5,
} from '../features';
import { rnd } from '../rand';

const T = FEAT_HOLO_SUBLINES;

/** Wide adverts (0..15), then tall ones (16..23), then the four strips. */
export const WIDE_ADS = 16;
export const TALL_ADS = 8;

/** Top-left corner and size of advert `i` (0..23) or strip 24..27, in the 2048 space: [x, y, w, h]. */
export function adRect(i: number): [number, number, number, number] {
  return i < 16 ? [i % 4 * 512, (i >> 2) * 256, 512, 256] : i < 24 ? [(i - 16) * 256, 1024, 256, 512] : [0, 1536 + (i - 24) * 128, 2048, 128];
}

// Ink A, ink B, white-hot, black. An advert's pattern rotates the first three.
const INKS = ['#f00', '#0f0', '#00f', '#000'];
// Dim A and B (the original's 75% and 50% fills after its sRGB decode) for large areas, so they
// stay under the bloom threshold.
const DIMS = ['#800', '#080', '#380000', '#003800'];

let c: CanvasRenderingContext2D;
let pattern = 0;

/** The ink of a role (0 primary, 1 secondary, 2 white-hot, 3 black) under the current pattern. */
function ink(role: number): string {
  return INKS[role < 3 ? (role + pattern) % 3 : 3]!;
}

/** Sets fill and stroke to one ink. */
function paint(style: string | CanvasGradient): void {
  c.fillStyle = c.strokeStyle = style;
}

/** A vertical gradient between two roles. */
function grad(y0: number, y1: number, top: number, bottom: number): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, ink(top));
  g.addColorStop(1, ink(bottom));
  return g;
}

/** A regular polygon (or star when `inner` < 1) path round (x, y). */
function poly(x: number, y: number, r: number, n: number, inner = 1, turn = -Math.PI / 2): void {
  c.beginPath();
  for (let i = 0; i < 2 * n; i++) {
    const a = turn + i * Math.PI / n, q = i & 1 ? r * inner : r;
    c.lineTo(x + q * Math.cos(a), y + q * Math.sin(a));
  }
  c.closePath();
}

// ---- bespoke motifs: SVG paths in a 100 x 100 box, segments split by '|', each led by its paint:
// a b w k fill ink A, B, white-hot, black; A B W stroke; g fill a gradient from A to white-hot.
// A leading '!' stretches the box to the motif's rectangle. A motif switched off is its fallback
// rule motif (the string's first character; '.' for none).
const BESPOKE = [
  // H palm (falls back to nothing: it always stands on a sun)
  FEAT_MOTIF_PALM ? '.KM48 100Q44 60 56 32|kM56 32Q30 12 6 34Q30 22 56 34ZM56 32Q82 10 98 32Q76 22 56 34ZM56 32Q42 0 20 6Q44 10 56 34ZM56 32Q70 0 90 8Q66 12 56 34ZM56 32Q28 38 18 62Q36 40 56 34ZM56 32Q86 40 92 62Q76 40 56 34Z' : '.',
  // C sports car
  FEAT_MOTIF_CAR ? 'laM0 64L4 52 30 46 42 32H66L82 46 100 52V64Z|kM44 36H54V45H34ZM58 36H64L75 45H58Z|wM14 64a10 10 0 1 0 20 0a10 10 0 1 0-20 0M66 64a10 10 0 1 0 20 0a10 10 0 1 0-20 0|kM20 64a4 4 0 1 0 8 0a4 4 0 1 0-8 0M72 64a4 4 0 1 0 8 0a4 4 0 1 0-8 0' : 'l',
  // P ringed planet
  FEAT_MOTIF_PLANET ? 'rgM22 50a28 28 0 1 0 56 0a28 28 0 1 0-56 0|kM20 52h60v3H20ZM22 60h56v4H22Z|BM10 66C-8 56 104 30 94 44C100 52 24 74 10 66' : 'r',
  // N soda can
  FEAT_MOTIF_CAN ? 'bgM30 10h40v80H30Z|kM30 46Q40 36 50 46T70 46V56Q60 46 50 56T30 56Z|WM30 14h40M30 86h40' : 'b',
  // M cassette
  FEAT_MOTIF_CASSETTE ? 'cWM6 18h88v64H6ZM26 82L32 70H68L74 82|aM14 26h72v28H14Z|kM24 34h52v12H24Z|wM30 40a5 5 0 1 0 10 0a5 5 0 1 0-10 0M60 40a5 5 0 1 0 10 0a5 5 0 1 0-10 0' : 'c',
  // K noodle bowl
  FEAT_MOTIF_BOWL ? 'ybM8 52H92Q92 88 50 88T8 52Z|AM20 52Q24 40 28 52T36 52T44 52T52 52T60 52T68 52T76 52|WM36 40Q30 32 36 24T36 8M50 40Q44 32 50 24T50 8M64 40Q58 32 64 24T64 8M60 46L98 18M66 48L100 26' : 'y',
  // E eye
  FEAT_MOTIF_EYE ? 'rWM2 50Q50 2 98 50Q50 98 2 50Z|gM28 50a22 22 0 1 0 44 0a22 22 0 1 0-44 0|kM40 50a10 10 0 1 0 20 0a10 10 0 1 0-20 0|WM50 0V14M50 86V100M0 50H10M90 50H100' : 'r',
  // Z lightning bolt
  FEAT_MOTIF_BOLT ? 'bgM58 2L16 56H46L34 98 84 38H54Z' : 'b',
  // O faceted shard (Obsidian's station billboard)
  '.aM40 2L72 28 62 92 28 98 12 40Z|WM40 2L44 52 72 28M44 52L62 92M44 52L12 40M44 52L28 98M40 2L12 40|aM78 70L90 60 94 84ZM4 70L14 80 6 90Z',
  // I fluted columns at the cell's sides (Plaza's station billboard)
  !FEAT_STATIONS5 ? '.' : '!aM2 8H12V92H2ZM88 8H98V92H88Z|kM5 12V88M9 12V88M91 12V88M95 12V88|aM0 4H14V9H0ZM86 4H100V9H86ZM0 91H14V96H0ZM86 91H100V96H86Z|WM7 4C30 -6 70 -6 93 4',
];

/** Draws motif `m` (a letter) in the rectangle x, y, w, h. */
function motif(m: string, x: number, y: number, w: number, h: number): void {
  const s = Math.min(w, h), r = s * 0.48, cx = x + w / 2, cy = y + h / 2;
  c.lineWidth = Math.max(2, s / 60);
  const b = 'HCPNMKEZOI'.indexOf(m);
  if (b >= 0) {
    const def = BESPOKE[b]!, stretch = def[0] == '!';
    if (!def[1]) return motif(def, x, y, w, h);
    c.save();
    c.translate(stretch ? x : cx - s / 2, stretch ? y : cy - s / 2);
    c.scale((stretch ? w : s) / 100, (stretch ? h : s) / 100);
    c.lineWidth = 3;
    for (const seg of def.slice(1).split('|')) {
      const code = seg[0]!, i = 'abwk'.indexOf(code.toLowerCase());
      paint(code == 'g' ? grad(0, 100, 0, 2) : ink(i));
      const p = new Path2D(seg.slice(1));
      code < 'a' ? c.stroke(p) : c.fill(p);
    }
    c.restore();
    return;
  }
  paint(ink(0));
  c.beginPath();
  switch (m) {
    case 's': // striped sun
      paint(grad(cy - r, cy + r, 1, 0));
      c.arc(cx, cy, r, 0, 7);
      c.fill();
      paint(ink(3));
      for (let i = 0; i < 6; i++) c.fillRect(cx - r, cy + r * (0.08 + i * 0.15), 2 * r, r * (0.025 + i * 0.022));
      break;
    case 'g': // perspective grid floor
      if (FEAT_MOTIF_GRID) {
        for (let i = -12; i <= 12; i++) c.moveTo(cx + i * w / 60, y), c.lineTo(cx + i * w / 10, y + h);
        for (let j = 0; j < 8; j++) c.moveTo(x, y + h * (j / 7) ** 2), c.lineTo(x + w, y + h * (j / 7) ** 2);
        c.stroke();
      }
      break;
    case 'c': // chevrons
      for (let k = Math.min(h, w / 2.2), px = x, y0 = cy - k / 2; px < x + w - k * 0.6; px += k * 0.55) {
        c.moveTo(px, y0), c.lineTo(px + k * 0.4, cy), c.lineTo(px, y0 + k);
        c.lineTo(px + k * 0.2, y0 + k), c.lineTo(px + k * 0.6, cy), c.lineTo(px + k * 0.2, y0);
      }
      c.fill();
      break;
    case 'k': // skyline with lit windows
      if (FEAT_MOTIF_SKYLINE) {
        for (let px = x; px < x + w;) {
          const bw = s * (0.15 + 0.2 * rnd()), bh = h * (0.3 + 0.7 * rnd());
          paint(DIMS[0]!);
          c.fillRect(px, y + h - bh, bw - 3, bh);
          paint(ink(1));
          for (let wy = y + h - bh + 6; wy < y + h - 6; wy += 9) for (let wx = px + 4; wx < px + bw - 9; wx += 8) if (rnd() < 0.5) c.fillRect(wx, wy, 4, 5);
          px += bw;
        }
      }
      break;
    case 'b': // burst. With three stations on air it is a twelve-pointed spark: as the release is
      // switched the Easter egg is then its one user (it is also the fallback of the can and the
      // bolt, should their switches go off)
      paint(ink(2));
      poly(cx, cy, r, FEAT_STATIONS5 ? 16 : 12, FEAT_STATIONS5 ? 0.62 : 0.36);
      c.fill();
      break;
    case 't': // nested triangles
    case 'r': // concentric rings
      for (let i = 5; i > 0; i--) {
        paint(ink(i & 1));
        poly(cx, cy + (m == 't' ? r * 0.15 : 0), r * i / 5, m == 't' ? 1.5 : 40);
        c.stroke();
      }
      break;
    case 'e': // equaliser bars
      if (FEAT_MOTIF_BARS) {
        for (let i = 0; i < 12; i++) {
          const bh = h * (0.25 + 0.75 * rnd());
          paint(grad(y, y + h, 2, 0));
          for (let k = y + h - h / 10; k > y + h - bh; k -= h / 10) c.fillRect(x + i * w / 12, k, w / 12 - 3, h / 10 - 3);
        }
      }
      break;
    case 'h': // halftone, shrinking to one side
      if (FEAT_MOTIF_HALFTONE) {
        paint(DIMS[1]!);
        for (let px = 4; px < w; px += 12) for (let py = 4; py < h; py += 12) c.moveTo(x + px, y + py), c.arc(x + px, y + py, 5 * (1 - px / w), 0, 7);
        c.fill();
      }
      break;
    case 'l': // speed lines
      if (FEAT_MOTIF_SPEED) {
        for (let i = 0; i < 24; i++) c.fillRect(x + rnd() * w * 0.6, y + rnd() * h, w * rnd() * 0.4, 2);
      }
      break;
    case 'm': // crescent moon
      if (FEAT_MOTIF_MOON) {
        paint(grad(cy - r, cy + r, 2, 0));
        c.arc(cx, cy, r * 0.7, 0, 7);
        c.fill();
        paint(ink(3));
        c.beginPath();
        c.arc(cx + r * 0.3, cy - r * 0.2, r * 0.6, 0, 7);
        c.fill();
      }
      break;
    case 'q': // marquee bulbs round the rectangle
      if (FEAT_MOTIF_BULBS) {
        // Round dots of a dashed stroke, in two inks.
        c.lineCap = 'round';
        c.lineWidth = 8;
        c.setLineDash([0, 20]);
        for (let i = 0; i < 2; i++) paint(ink(i * 2)), c.lineDashOffset = i * 10, c.strokeRect(x, y, w, h);
        c.setLineDash([]);
      }
      break;
    case 'x': // perspective chequered floor
      if (FEAT_MOTIF_CHECKER && FEAT_STATIONS5) {
        for (let j = 0; j < 6; j++) {
          const y0 = y + h * (0.6 + 0.4 * (j / 6) ** 1.6), y1 = y + h * (0.6 + 0.4 * ((j + 1) / 6) ** 1.6);
          const k0 = (y0 - y) / h * 2 - 1, k1 = (y1 - y) / h * 2 - 1;
          for (let i = -8; i < 8; i++) {
            paint(DIMS[(i + j) & 1]!);
            c.beginPath();
            c.moveTo(cx + i * w / 8 * k0, y0), c.lineTo(cx + (i + 1) * w / 8 * k0, y0);
            c.lineTo(cx + (i + 1) * w / 8 * k1, y1), c.lineTo(cx + i * w / 8 * k1, y1);
            c.fill();
          }
        }
      }
      break;
    case 'z': // lasers converging on the centre
      if (FEAT_MOTIF_LASERS && FEAT_STATIONS5) {
        for (let i = 0; i < 16; i++) {
          paint(ink(i & 1));
          c.beginPath();
          c.moveTo(cx, cy), c.lineTo(x + w * rnd(), i & 2 ? y : y + h);
          c.stroke();
        }
      }
      break;
    case 'y': // invented glyphs
      for (let gx = x; gx < x + w - h * 0.5; gx += h * 0.8) glyph(gx, y + h * 0.15, h * 0.7);
      break;
  }
}

/** An invented glyph: three or four strokes on a 3 x 3 lattice, in a box of side `s`. */
function glyph(x: number, y: number, s: number): void {
  c.beginPath();
  c.lineWidth = s / 8;
  for (let k = 0; k < 3 + (rnd() < 0.5 ? 1 : 0); k++) {
    const a = rnd() * 9 | 0, b = rnd() * 9 | 0;
    c.moveTo(x + a % 3 * s / 2, y + (a / 3 | 0) * s / 2), c.lineTo(x + b % 3 * s / 2, y + (b / 3 | 0) * s / 2);
  }
  c.stroke();
}

/** One line of type, centred at (x, y), squeezed into width w. Returns nothing; fonts are system ones. */
/** Sets the font: weight and style `f`, size, tracking as a share of the size. */
function font(f: string, size: number, track = 0, family = 'system-ui,sans-serif'): void {
  c.font = f + size + 'px ' + family;
  c.letterSpacing = size * track + 'px';
}

function type(t: string, x: number, y: number, w: number, size: number, f: string, track = 0): void {
  font(f, size, track);
  const tw = c.measureText(t).width;
  // Shrink a long line, but squeeze it up to 25% first: condensed type is the look.
  if (tw > w * 1.25) font(f, size * w * 1.25 / tw, track);
  c.fillText(t, x, y, w);
}

// Line styles: the character leading each line, and its share of the text area's height.
const STYLES = 'WOFVswBG-D@';
const WEIGHTS = [10, 9, 12, 7, 3.4, 2.8, 4.2, 3.4, 1.4, 4.4, 18];

/** Lays a column of lines out in x, y, w, h and draws it. */
function column(lines: string[], x: number, y: number, w: number, h: number): void {
  let sum = 0;
  for (const l of lines) sum += WEIGHTS[STYLES.indexOf(l[0]!)]!;
  const u = Math.min(h / sum, w / 3.2), cx = x + w / 2;
  y += (h - sum * u) / 2;
  for (const l of lines) {
    const kind = l[0]!, t = l.slice(1), lh = WEIGHTS[STYLES.indexOf(kind)]! * u, cy = y + lh / 2;
    paint(ink(1));
    switch (kind) {
      case 'W': // wordmark: heavy italic, primary ink fading to white-hot
        paint(grad(cy - lh / 2, cy + lh / 2, 0, 2));
        type(t, cx, cy, w, lh * 0.9, 'italic 900 ');
        break;
      case 'O': // outlined wordmark
        c.lineWidth = lh / 24;
        font('italic 900 ', lh * 0.9);
        c.strokeText(t, cx, cy, w);
        break;
      case 'F': { // frequency numerals with a small FM tag
        paint(grad(cy - lh / 2, cy + lh / 2, 2, 0));
        type(t, cx - w * 0.08, cy, w * 0.8, lh * 0.95, 'italic 900 ');
        paint(ink(1));
        if (t.includes('.')) type('FM', x + w * 0.92, cy + lh * 0.2, w * 0.14, lh * 0.3, 'italic 900 ');
        break;
      }
      case 'V': // a stacked letter
        paint(grad(cy - lh / 2, cy + lh / 2, 0, 2));
        type(t, cx, cy, w, lh * 0.95, '900 ');
        break;
      case 's': // tracked subline
        type(t, cx, cy, w, lh * 0.8, '800 ', 0.3);
        break;
      case 'w': // small white-hot line
        paint(ink(2));
        type(t, cx, cy, w, lh * 0.75, '700 ', 0.15);
        break;
      case 'B': { // badge: knocked-out type in a rounded box
        font('900 ', lh * 0.6, 0.1);
        const bw = Math.min(w, c.measureText(t).width + lh);
        paint(ink(0));
        c.beginPath();
        c.roundRect(cx - bw / 2, y + lh * 0.1, bw, lh * 0.8, lh * 0.2);
        c.fill();
        paint(ink(3));
        c.fillText(t, cx, cy, bw - lh * 0.5);
        break;
      }
      case 'G': // a run of invented glyphs
        motif('y', x + w * 0.1, y, w * 0.8, lh);
        break;
      case '-': { // a gradient rule
        const g = c.createLinearGradient(x, 0, x + w, 0);
        g.addColorStop(0, ink(0));
        g.addColorStop(1, ink(1));
        paint(g);
        c.fillRect(x, cy - lh * 0.15, w, lh * 0.3);
        break;
      }
      case 'D': { // FM dial, 88 to 108, its needle at the station's frequency
        c.fillRect(x, cy, w, 2);
        for (let f = 88; f <= 108; f++) {
          const fx = x + (f - 88) / 20 * w;
          c.fillRect(fx, cy - (f % 4 ? lh * 0.15 : lh * 0.3), 2, f % 4 ? lh * 0.15 : lh * 0.3);
          if (f % 4 == 0) type('' + f, fx, cy + lh * 0.3, lh, lh * 0.3, '700 ');
        }
        paint(ink(2));
        c.fillRect(x + (+t - 88) / 20 * w - 2, cy - lh * 0.45, 4, lh * 0.55);
        break;
      }
      case '@': // a row of motifs
        for (const m of t) motif(m, x, y, w, lh);
        break;
    }
    y += lh;
  }
}

// The adverts, one record each, '^' between them: a header (layout L motif left, R motif right,
// B motif as backdrop, N none; the ink pattern 0..2; the side motifs) and then its lines, '|'
// between them, each led by its style (STYLES). %df is field f of station d in STATION_TABLE
// (0 frequency, 1 name, 2 genre). With five stations on air (FEAT_STATIONS5) wide cells 5 and 6 are
// the billboards of the fourth and fifth. With three, two stand-in adverts fill the sixteen: KIRO in
// cell 5, and in the last wide cell the one Easter egg the operator asked for (2026-12-07), which
// pack.ts puts on a single panel of the city. The choice is made when the program is built, so the
// copy of an advert that is never drawn does not ship. Strips: items led by their ink (0 1 2) or a
// separator (> chevrons, u d up and down arrows, x diamond, g glyphs). Invented words only, but for
// the egg.
export const ADS =
  'L1Ol|W%11|F%10|D%10|w%12' + (T ? ' ALL NIGHT' : '') + '|BLIVE' +
  '^B2l|WHYPERLINE|-|sMAGLEV EXPRESS' + (T ? '|wDOWNTOWN IN 4 MIN' : '') +
  '^L0rm|W%21|F%20|s%22' + (T ? ' / LATE HOURS' : '') + '|BON AIR' +
  '^L0s|W%01|F%00|BON AIR' + (T ? '|sALL NIGHT SYNTH' : '') +
  '^N2|WZEPHYRA|sMOTORS|@gC' + (T ? '|wVECTOR GT / TWIN TURBO' : '') +
  (FEAT_STATIONS5 ? '^L1zb|W%31|F%30|s%32' + (T ? ' NONSTOP' : '') + '|D%30^B0xI|W%41|F%40|s%42' + (T ? ' / OPEN TIL CLOSE' : '') : '^R1K|WKIRO|sNOODLE BAR' + (T ? '|wOPEN 25 HRS' : '') + '|BHOT') +
  '^L2P|WORBIT|sAIRLINES' + (T ? '|wFLY THE NEON SKY|-|wGATE 88 / NOW BOARDING' : '|-') +
  '^L0sH|WCOSTA|ONEON|sBEACH CLUB' + (T ? ' / SUBLEVEL 3' : '') +
  '^N1|WLIVE ABOVE IT ALL|sSTRATA TOWERS|BLEVEL 400|@k' +
  '^L0r|WMIRA 9|sPERSONAL A.I. COMPANION|-' + (T ? '|wSHE REMEMBERS EVERYTHING' : '') +
  '^R1c|WMEGAMALL|sLEVEL 88|BSALE -50%' + (T ? '|wEVERYTHING. ALWAYS.' : '') +
  '^L0hZ|WKILOVOLT|sENERGY DRINK|-' + (T ? '|wSTAY UP FOREVER' : '') +
  '^L2M|WMAGNETA|sCHROME C-90|-' + (T ? '|wRECORD THE NIGHT' : '') +
  '^L1E|WOKU|sOPTICS' + (T ? '|wSEE IN NEON' : '') + '|G' +
  '^B0h|sGRAVBALL FINALS|WCRIMSON VS COBALT|BLIVE' + (T ? '|wTONIGHT / CHANNEL 404' : '') +
  (FEAT_STATIONS5 ? '' : '^L1b|WCLAUDE|sBUILT THIS CITY') +
  '^N0|VK|VI|VR|VO|@K|sNOODLE BAR' +
  '^N2|@m|VH|VO|VT|VE|VL|BVACANCY' +
  '^B1q|VA|VR|VC|VA|VD|VE' + (T ? '|sOPEN ALL NIGHT' : '') +
  '^N0|WNOVA|@N|WCOLA|sICE COLD' +
  '^N1|WOPEN|@r|F25|sHRS' + (T ? '|wWE NEVER CLOSE' : '') +
  '^N0|@sH|F%00|W%01|@e|BON AIR' +
  '^N2|G|G|G|G|G|G|sLEVEL 88' +
  '^N1|sCLUB|@t|WPARALLAX|@e' + (T ? '|wDANCE TIL DAWN' : '') +
  '^2NVC|u|088.08|2HYPR|d|112.40|2KIRO|u|03.33|2ORBT|d|14.10|2KVLT|u|0125.0' +
  '^2GRAVBALL FINALS TONIGHT|x|2SKYLANE 4 DELAYS|x|1RAIN OF LIGHT AT MIDNIGHT|x|2%11 %10 FM|x' +
  '^>|1NOVA COLA|>|2HYPERLINE|>|0KIRO NOODLE BAR|>|2KILOVOLT' +
  '^g|2WELCOME TO THE CITY THAT NEVER DIMS|g|>|0LEVEL 400 SKY DECK|>';

/** Draws one strip item (or measures it: draw 0) at x along a strip whose top is y. Returns its width. */
function item(it: string, x: number, y: number, draw: number): number {
  const k = it[0]!, t = it.slice(1);
  pattern = 0;
  if (k < '3') {
    y == 1536 ? font('700 ', 96, 0, 'ui-monospace,monospace') : font('italic 900 ', 100);
    const w = c.measureText(t + ' ').width;
    paint(ink(+k));
    if (draw) c.fillText(t, x + w / 2, y + 64);
    return w;
  }
  if (draw) {
    paint(ink(k == 'u' ? 0 : 1));
    c.beginPath();
    if (k == 'g') for (let i = 0; i < 3; i++) paint(ink(i)), glyph(x + i * 80 + 10, y + 34, 60);
    else if (k == '>') motif('c', x, y + 34, 180, 60);
    // A diamond, or a triangle pointing up or down.
    else poly(x + 30, y + 64, 34, k == 'x' ? 2 : 1.5, k == 'x' ? 0.5 : 1, k == 'd' ? 1.57 : -1.57), c.fill();
  }
  return k == 'g' ? 260 : k == '>' ? 200 : 70;
}

/** Draws the whole atlas into a new canvas of side `size` (2048, or 1024 on a touch-first device).
 *  The caller seeds the random stream first. */
export function drawAtlas(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  c = canvas.getContext('2d')!;
  c.scale(size / 2048, size / 2048);
  c.fillRect(0, 0, 2048, 2048);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const st = STATION_TABLE.split('|').map((s) => s.split(','));
  ADS.split('^').forEach((ad, i) => {
    const lines = ad.replace(/%(\d)(\d)/g, (_, d: string, f: string) => st[+d]![+f]!).split('|');
    const [x, y, w, h] = adRect(i);
    c.save();
    c.beginPath();
    // Strips keep their border above and below only: they wrap round in u.
    c.rect(i < 24 ? x + 10 : 0, y + 10, i < 24 ? w - 20 : 2048, h - 20);
    c.clip();
    if (i < 24) {
      const head = lines.shift()!, layout = head[0];
      pattern = +head[1]!;
      // Text area and motif area, 12 units inside the cell's border.
      let tx = x + 22, tw = w - 44;
      if (layout != 'N') {
        const side = layout == 'B' ? 0 : layout == 'L' ? 1 : 2;
        const mx = side == 2 ? x + w - h : x, mw = side ? h : w;
        for (const m of head.slice(2)) motif(m, mx + 22, y + 22, mw - 44, h - 44);
        if (side) tw = w - h - 22, tx = side == 1 ? x + h : x + 22;
      }
      column(lines, tx, y + 22, tw, h - 44);
    } else {
      // A strip: measured dry, then stretched to fill 2048 exactly so it wraps without a seam.
      let total = 0;
      for (const it of lines) total += item(it, total, y, 0);
      c.scale(2048 / total, 1);
      let px = 0;
      for (const it of lines) px += item(it, px, y, 1);
    }
    c.restore();
  });
  return canvas;
}
