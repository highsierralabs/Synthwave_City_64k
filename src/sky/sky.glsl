// The sky (plans/T04-sky.md): the original's sky dome (src/layers/sky/shaders.ts at 9e8f90c, its
// constants from params.ts written in as literals), drawn as the full-screen triangle at depth 1
// after every opaque layer, so it shades only the pixels the city leaves open. Owner: T04.
//
// The direction of a pixel comes from ray() (the pass's camera basis), so the same text serves the
// main pass and, with MIRROR defined, the mirror pass (gradient, sun, ridge silhouettes and haze;
// no stars, clouds, mesh or lights: the ground blurs them and stars read as dust on the road).
//
// Every periodic thing is filtered against px, the angle one pixel covers, taken from derivatives
// of the direction at the top of main; everything after that may branch.
//
// Cheaper than the original, same statistics (plan section 2): the 3D value noise makes one hashu
// per lattice corner (8, not 24), a star cell and a light cell two (not 10), a mountain column's
// row jitter one, split into 6-bit fields. The ridge heights stay the original's exactly.
#ifdef FS

// Shared by main and the ridge function.
vec3 col, fillNear, fillFar;
vec2 gt, gaz;
float az, tanEl, px, flank, notch;

const float SUN_R = 0.1569182;  // chord of 9 degrees, 2 sin(4.5 deg)
const float BASE = -0.002;      // tan(elevation) of the ridges' base line
const float FOOT = -0.012;      // and of the slopes' foot, in the haze below the horizon

// Three values in (0, 1) from the three low 10-bit fields of a hash.
vec3 u3(uint h) { return (vec3(uvec3(h) >> uvec3(0, 10, 20) & 1023u) + 0.5) / 1024.0; }

// Value noise on a 3D lattice, 0..1, one hashu per corner (|p| < 500). Sampled on the direction,
// so it has no seam on the dome.
float corner(uint k) { return unit(hashu(k)); }
// One face of the lattice cell: the four corners from key k (x in bits 0-9, y in 10-19, z above).
float square(uint k, vec2 u) { return mix(mix(corner(k), corner(k + 1u), u.x), mix(corner(k + 1024u), corner(k + 1025u), u.x), u.y); }
float vnoise(vec3 p) {
  vec3 i = floor(p), u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  uvec3 c = uvec3(ivec3(i) + 512);
  uint k = c.x | c.y << 10 | c.z << 20;
  return mix(square(k, u.xy), square(k + 1048576u, u.xy), u.z);
}

// Distance e (in the units of tanEl or x) to a line whose screen gradient is g, in pixels.
float pixels(float e, vec2 g) { return e / max(length(g), 1e-7); }

// The cube face a direction falls on; q is the direction in that face's frame (xy across, z out).
// On the four side faces q.y is world up, so sparkle arms stand upright.
float cubeFace(vec3 d, out vec3 q) {
  vec3 a = abs(d);
  if (a.x >= a.y && a.x >= a.z) { q = vec3(d.z, d.y, a.x); return d.x > 0.0 ? 0.0 : 1.0; }
  if (a.y >= a.z) { q = vec3(d.x, d.z, a.y); return d.y > 0.0 ? 2.0 : 3.0; }
  q = vec3(d.x, d.y, a.z);
  return d.z > 0.0 ? 4.0 : 5.0;
}

// One layer of stars: n x n cells per cube face, at most one star per cell, kept clear of the cell
// edge. A star is a Gaussian at least 0.8 px in radius, so it does not flicker as the camera turns.
// size: x smallest and y largest radius (radians), z brightest intensity.
vec3 stars(vec3 q, vec2 w, float face, float n, float seed, float density, float share, vec3 size) {
  vec2 cell = floor(clamp((w * 0.5 + 0.5) * n, 0.0, n - 0.001));
  uint h = hashu(uint(cell.x + n * cell.y + n * n * (face * 8.0 + seed)));
  vec3 r = u3(h), r2 = u3(hashu(h));
  vec2 cw = (cell + 0.16 + 0.68 * r2.xy) / n * 2.0 - 1.0;
  vec3 o = q - normalize(vec3(tan(cw * (PI * 0.25)), 1.0));
  float sparkle = step(r2.z, share);
  float b = r.y * r.y;
  b = mix(b * b, 0.85, sparkle);
  float rad = mix(size.x, size.y, b);
  float used = max(rad, 0.8 * px);
  float point = mix(0.07, 1.0, b) * size.z * (rad / used) * exp(-dot(o, o) / (used * used));
  float twinkle = 1.0 + (0.28 + 0.3 * sparkle) * uLook.z * sin(uTime.x * (0.8 + 3.5 * r.z) + r.z * 97.0);
  // Four-point arms, for the few sparkles.
  float len = 0.021 * (0.55 + 0.45 * r.z);
  float aw = max(0.0003, 0.7 * px);
  vec2 ao = abs(o.xy);
  vec2 a = max(1.0 - ao / len, 0.0);
  float arms = (exp(-ao.y * ao.y / (aw * aw)) * a.x * a.x * a.x + exp(-ao.x * ao.x / (aw * aw)) * a.y * a.y * a.y) * 1.5 * (0.0003 / aw + 0.35);
  vec3 tint = mix(pal(7.0), pal(1.0), 0.55 * smoothstep(0.72, 0.9, r.z));
  tint = mix(tint, pal(4.0), 0.5 * (1.0 - smoothstep(0.08, 0.2, r.z)));
  return tint * (max(step(r.x, density), sparkle) * twinkle * (point + sparkle * arms));
}

// Height of ridge vertex k with massif value m: the original's sky_peak after its massif mix.
float peak(float m, float k, float seed) { return (0.12 + 0.88 * m * m) * (0.5 + 0.5 * hash21(vec2(k, seed + 0.5))); }

// One range of wireframe mountains, a triangulated mesh seen side-on, laid over col (the original's
// sky_range with its constants as arguments). Ridge vertices on integer columns x round the horizon;
// rows up the slope in perspective spacing u = s / (rho + s (1 - rho)), each vertex nudged off its
// row; edges are rows, columns and one diagonal per cell, their distances turned into pixels with the
// screen gradients of tanEl and x. hi: rows at Medium and High; Low has (hi + 2) / 2 (5 4 3 -> 3 3 2).
void ridges(float cols, float massif, float seed, float amp, float sink, float away, float dip,
            float rho, int hi, float jitter, float color, float ridgeGain, float gridGain, float aerial) {
  amp *= mix(away, 1.0, flank) * (1.0 - dip * notch);
  float x = az * cols;
  vec2 gx = gaz * cols;
  float i = floor(x);
  float fx = x - i;
  float ka = i - cols * floor((i + 0.5) / cols);
  float kb = ka + 1.0;
  kb -= cols * floor((kb + 0.5) / cols);
  // The massif swell of both columns from one pair of hashes: kb is in ka's massif, or it is the
  // first of the next, where the original's mix weight is 0 and its value is m1.
  float j = floor((ka + 0.5) / massif);
  float groups = cols / massif;
  float j1 = j + 1.0;
  j1 -= groups * floor((j1 + 0.5) / groups);
  float m0 = hash21(vec2(j, seed));
  float m1 = hash21(vec2(j1, seed));
  float g = (ka - j * massif) / massif;
  float topA = BASE + amp * (peak(mix(m0, m1, g * g * (3.0 - 2.0 * g)), ka, seed) - sink);
  g = (ka + 1.0 - j * massif) / massif;
  float topB = BASE + amp * (peak(g < 0.99 ? mix(m0, m1, g * g * (3.0 - 2.0 * g)) : m1, kb, seed) - sink);
  float top = mix(topA, topB, fx);

  // Silhouette and ridge line, from the distance to the ridge in pixels.
  float ePx = pixels(tanEl - top, gt - (topB - topA) * gx);
  float cover = 1.0 - smoothstep(-0.7, 0.7, ePx);
  float wRidge = 0.00085 / px;
  float ridge = line(ePx + max(wRidge, 1.0), wRidge, 1.0);

  float facet = 0.0, mesh = 0.0;
#ifndef MIRROR
  int rows = uRes.z < 0.5 ? (hi + 2) / 2 : hi;
  float edge = pixels(min(fx, 1.0 - fx), gx);  // pixels to the nearest mesh edge; columns first
  float lowA = FOOT, above = step(FOOT, tanEl), uPrev = 0.0;
  uint hA = hashu(uint(ka + seed * 256.0)), hB = hashu(uint(kb + seed * 256.0));
  for (int k = 1; k <= rows; k++) {
    float s = float(k) / float(rows);
    float uk = s / (rho + s * (1.0 - rho));
    float wob = k < rows ? jitter * (uk - uPrev) : 0.0;
    float hiA = FOOT + (topA - FOOT) * (uk + wob * (float(hA >> 6 * k & 63u) / 31.5 - 1.0));
    float hiB = FOOT + (topB - FOOT) * (uk + wob * (float(hB >> 6 * k & 63u) / 31.5 - 1.0));
    float er = tanEl - mix(hiA, hiB, fx);
    float inRow = above * step(er, 0.0);
    edge = min(edge, pixels(abs(er), gt - (hiB - hiA) * gx));
    float ed = tanEl - mix(lowA, hiB, fx);
    edge = min(edge, mix(1e4, pixels(abs(ed), gt - (hiB - lowA) * gx), inRow));
    facet = mix(facet, float(k) * 2.0 + step(0.0, ed), inRow);
    above = step(0.0, er);
    lowA = hiA;
    uPrev = uk;
  }
  // The mesh fades out where a cell is only a couple of pixels across.
  float cellPx = min(pixels(1.0, gx), pixels((top - FOOT) / float(rows), gt));
  mesh = line(edge, 0.00042 / px, 1.0) * smoothstep(2.0, 5.0, cellPx);
#endif

  float u = clamp((tanEl - FOOT) / max(top - FOOT, 1e-4), 0.0, 1.0);
  float shade = 0.6 + 0.8 * unit(hashu(uint(ka * 32.0 + facet) ^ uint(seed) << 16));
  vec3 c = mix(fillNear, fillFar, aerial) * shade * (0.7 + 0.6 * u);
  c += pal(color) * uLevel.z * (ridge * ridgeGain + mesh * gridGain * (0.4 + 0.6 * u));
  col = mix(col, c, cover);
}

void main() {
  vec3 d = ray();
  // Derivatives first, before anything branches on the direction.
  vec3 ddx = dFdx(d), ddy = dFdy(d);
  px = max(max(length(ddx), length(ddy)), 1e-6);
  float lenXZ = max(length(d.xz), 1e-4);
  tanEl = d.y / lenXZ;
  gt = vec2(dFdx(tanEl), dFdy(tanEl));

  float hp = max(d.y, 0.0);
  float cs = dot(d.xz, normalize(uSun.xz)) / lenXZ;  // cosine of the azimuth to the sun
  float warm = (0.5 + 0.5 * cs) * (0.5 + 0.5 * cs);
  vec3 fogCol = fogColor(d);
  az = atan(d.x, -d.z + 1e-9) / TAU;

  // ---- gradient: indigo overhead, through the mid colour, to a horizon that is hottest sunward.
  vec3 horizon = mix(uSkyHorizon.rgb * 0.42 + uSkyMid.rgb * 0.9, uSkyHorizon.rgb, warm);
  col = uSkyTop.rgb + (uSkyMid.rgb - uSkyTop.rgb) * exp(-hp * 4.2) + (horizon - uSkyMid.rgb) * exp(-hp * mix(16.0, 10.5, warm));

  // ---- the sun's frame, and this direction's offset from the sun.
  vec3 off = d - uSun.xyz;
  float rd = length(off);

#ifndef MIRROR
  // ---- stars: two layers on a cube grid, plus a faint dense band.
  float starMask = smoothstep(0.02, 0.3, d.y) * smoothstep(1.15, 3.2, rd / SUN_R);
  if (starMask > 0.0) {
    float amount = clamp(uLevel.x, 0.0, 2.5);
    float band = 0.0;
#ifdef FEAT_SKY_BAND
    float bandD = dot(d, normalize(vec3(0.42, 0.52, -0.74))) / 0.17;
    band = exp(-bandD * bandD);
#endif
    // Patchy density, so the fine layer clusters and thins instead of showing its grid (Low: flat).
    float clump = 0.5, glow = band * 0.6;
    if (uRes.z > 0.5) {
      clump = vnoise(d * 5.5 + 9.0);
#ifdef FEAT_SKY_BAND
      glow = band * (0.3 + 0.7 * vnoise(d * 7.0 + 3.0)) * (0.5 + clump);
#endif
    }
    vec3 q;
    float face = cubeFace(d, q);
    vec2 w = atan(q.xy / q.z) * (4.0 / PI);
    vec3 starCol = stars(q, w, face, 96.0, 1.0, min(0.3 * amount * (0.25 + 1.5 * clump * clump + 1.2 * band), 0.6), 0.0, vec3(0.00045, 0.0012, 1.5))
                 + stars(q, w, face, 18.0, 3.0, min(0.5 * amount, 0.96), 0.035 * min(amount, 1.5), vec3(0.0009, 0.0021, 5.0));
    col += starMask * (starCol * (0.35 + 0.65 * min(amount, 1.4)) + mix(uSkyMid.rgb, pal(2.0), 0.5) * glow * 0.07 * amount);
  }

#ifdef FEAT_SKY_CLOUDS
  // ---- thin cloud streaks low in the sky, one turn round the vertical axis per loop.
  float streakMask = smoothstep(0.012, 0.07, d.y) * (1.0 - smoothstep(0.12, 0.34, d.y));
  if (streakMask > 0.0) {
    float drift = uTime.y * TAU;
    vec3 pc = vec3(d.x * cos(drift) - d.z * sin(drift), d.y * 11.0, d.x * sin(drift) + d.z * cos(drift)) * 4.2;
    float cloud = vnoise(pc);
    if (uRes.z > 0.5) cloud = 0.62 * cloud + 0.38 * vnoise(pc * 2.07 + 11.3);
    col += mix(uSkyHorizon.rgb, uSunBottom.rgb * 0.22, 0.45) * mix(0.3, 1.0, warm) * smoothstep(0.52, 0.8, cloud) * streakMask * 0.22;
  }
#endif
#endif

  // ---- the sun: halo, then the disc with its scrolling cut-outs, through which the sky shows.
  vec3 behind = col;
  float outside = max(rd - SUN_R, 0.0) / SUN_R;
  col += mix(uSunBottom.rgb, uSunTop.rgb, 0.12) * (0.07 * exp(-outside * 2.8) + 0.028 * exp(-outside * 0.75));
  float disc = 1.0 - smoothstep(-0.75, 0.75, (rd - SUN_R) / px);
  vec3 sunUp = cross(normalize(vec3(-uSun.z, 0.0, uSun.x)), uSun.xyz);
  float v = dot(off, sunUp) / SUN_R;                      // 1 at the top of the disc, -1 at the bottom
  float vHorizon = clamp(-uSun.y / SUN_R, -1.0, 0.1);     // where the horizon crosses the disc
  float gap = pulse(v / 0.17 + laps(384.0), 0.66 * sqrt(clamp((0.5 - v) / (0.5 - vHorizon), 0.0, 1.0)), px / (SUN_R * 0.17));
  vec3 sunCol = mix(uSunBottom.rgb * 0.42, uSunTop.rgb * 0.85, pow(clamp((v - vHorizon) / (1.0 - vHorizon), 0.0, 1.0), 2.2));
  col = mix(col, mix(sunCol, behind * 0.75, gap), disc);

  // ---- wireframe mountains, far range first.
  if (tanEl > FOOT - 0.01 && tanEl < 0.188) {
    gaz = vec2(d.x * ddx.z - d.z * ddx.x, d.x * ddy.z - d.z * ddy.x) / (lenXZ * lenXZ * TAU);
    flank = smoothstep(-0.4, 0.85, cs);
    notch = exp(-(1.0 - cs) / 0.014);
    fillNear = uAmbient.rgb * 0.25 + uSkyTop.rgb * 0.35;
    fillFar = mix(fillNear, fogCol, 0.4);
    ridges(150.0, 6.0, 11.0, 0.18, 0.12, 0.5, 0.76, 0.5, 5, 0.42, 2.0, 1.5, 0.7, 1.0);
    ridges(180.0, 6.0, 23.0, 0.11, 0.2, 0.6, 0.68, 0.55, 4, 0.42, 0.0, 1.9, 0.8, 0.5);
#ifdef FEAT_SKY_RANGE3
    ridges(210.0, 7.0, 37.0, 0.055, 0.3, 0.75, 0.45, 0.65, 3, 0.35, 1.0, 1.7, 0.8, 0.0);
#endif
  }

  // ---- haze: the sky rises out of the fog colour in a thin band at the horizon, and is fog below.
  col = mix(fogCol, col, exp(-0.009 / max(hp, 1e-5)));

#ifndef MIRROR
#ifdef FEAT_SKY_LIGHTS
  // ---- distant city lights: soft dots in four rows along the horizon line, 1,500 round it.
  vec2 lg = vec2(az * 1500.0, (tanEl + 0.0015) / 0.0034);
  if (lg.y >= 0.0 && lg.y < 4.0) {
    vec2 lcell = floor(lg);
    vec2 lf = lg - lcell - 0.5;
    // 1,500 whole cells close the circle, so the cell index needs no wrap to stay seamless.
    uint h = hashu(uint(lcell.x + 2e3 * lcell.y + 1e4));
    vec3 l1 = u3(h), l2 = u3(hashu(h));
    float rowShare = 1.0 - 0.175 * lcell.y;
    vec2 lo = (lf - (l2.xy - 0.5) * 0.5) * vec2(TAU / 1500.0, 0.0034);
    float lrad = max(0.0006, 0.8 * px);
    vec2 lw = 1.0 - 4.0 * lf * lf;
    float lb = l1.y * l1.y;
    vec3 lightCol = mix(mix(pal(3.0), pal(4.0), 0.5), pal(0.0), step(0.45, l2.z));
    lightCol = mix(lightCol, pal(1.0), step(0.66, l2.z));
    lightCol = mix(lightCol, pal(7.0), step(0.86, l2.z));
    float lit = step(l1.x, 0.55 * rowShare) * exp(-dot(lo, lo) / (lrad * lrad)) * lw.x * lw.x * lw.y * lw.y
              * (0.3 + 2.4 * lb * lb) * (0.72 + 0.28 * uLook.z * sin(uTime.x * (1.5 + 4.0 * l1.z) + l1.z * 61.0));
    col += lightCol * (uLevel.z * 1.6 * mix(0.06 * rowShare, lit, smoothstep(1.2, 2.4, 0.0034 / px)));
  }
#endif
#endif

  O = vec4(max(col, 0.0), 1.0);
}
#else
void main() { gl_Position = screen(); }
#endif
