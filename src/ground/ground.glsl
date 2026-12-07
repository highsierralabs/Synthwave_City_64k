// The ground disc (plans/T05-ground.md): streets, curbs, markings, sidewalks, block floors, plazas,
// lamp pools, the far-field sparkle and the wet reflection, all from the tile coordinate of the
// fragment. The original's src/layers/ground/shaders.ts, re-expressed for cost:
//   default   Medium and High: reads the mirror pass (unit 1)
//   FAR       Low: no mirror pass; the fake wet look (sky, glint, neon streaks) instead
// Conventions: `tile` is the fragment in tile coordinates (it may lie outside 0..TILE; every
// pattern is periodic in the tile); `fw` is the pixel footprint along x and z, and each pattern is
// filtered against the axis it varies along. Derivatives are all taken at the top of main; the
// branches below them only skip work whose result would be zero (a mask or a detail factor of 0).
#ifdef FS
in vec3 vP;

// Signed distance to a box of half-size h with corner radius r; negative inside.
float rbox(vec2 p, vec2 h, float r) {
  vec2 q = abs(p) - h + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// Share of a footprint fw centred on x that lies inside [a, b]: a box-filtered band.
float band(float x, float a, float b, float fw) {
  fw = max(fw, 1e-4);
  return clamp((min(b, x + 0.5 * fw) - max(a, x - 0.5 * fw)) / fw, 0.0, 1.0);
}
// line(), but a line thinner than a pixel dims more slowly than its coverage (the original's
// LIGHT.keep 0.3), so the street grid still reads from the air.
float gline(float d, float w, float fw) {
  return line(d, w, fw) * pow(max(fw, w) / w, 0.3);
}
// Lines of half-width w every period metres along c, fading to their average under two pixels.
float grid(float c, float period, float w, float fw) {
  return mix(2.0 * w / period, line((fract(c / period + 0.5) - 0.5) * period, w, fw), detail(period, fw));
}
// One hash of a wrapped lattice point: the key packs both indices (period^2 < 2^31).
float lattice(int x, int y, int period) {
  return unit(hashu(uint(x + y * period)));
}
// Value noise 0..1 repeating every `period` lattice cells: 4 hashes (common.glsl's noise() is 8).
// The frequency is chosen so that TILE * frequency == period, so it wraps with the tile.
float vnoise(vec2 p, int period) {
  vec2 i = floor(p), u = p - i;
  u = u * u * (3.0 - 2.0 * u);
  ivec2 a = (ivec2(i) + period * 16384) % period, b = (a + 1) % period;
  return mix(mix(lattice(a.x, a.y, period), lattice(b.x, a.y, period), u.x),
             mix(lattice(a.x, b.y, period), lattice(b.x, b.y, period), u.x), u.y);
}
// Cell bytes of an unwrapped cell index.
vec4 cellAt(vec2 c) { return cellData(ivec2(mod(c, CELLS))); }
float isPlaza(vec4 d) { return 1.0 - step(0.5, abs(d.r - 3.0)); }
// Lamp colour of a grid line: orange on even lines, cyan on odd.
vec3 lampColor(float index) { return pal(3.0 - 2.0 * mod(index, 2.0)); }

// Everything painted on one road, as emission before glow.
//  lat, fl      signed offset from the centre line, and the footprint across the road
//  along, fa    tile coordinate along the road, and the footprint along it
//  index, av    the road's grid line, and 1 if it is an avenue
//  crossD       signed distance along the road to the nearest crossing line; crossAv its avenue flag
//  flip         +1 for a road along z, -1 for a road along x (which side drives towards the crossing)
vec3 marks(float lat, float fl, float along, float fa, float index, float av, float crossD, float crossAv, float flip) {
  float a = abs(lat);
  float rh = roadHalf(av);
  float cK = corridorHalf(crossAv), cR = roadHalf(crossAv);
  float ad = abs(crossD);
  // 1 outside the junction, beyond the stop line (1.6 m outside the cross road's building line).
  float open = 1.0 - band(ad, -1e4, cK + 1.6, fa);
  // Lane dividers (street 4 m; avenue 6 and 10 m), dashed 10 m at 35%; edge lines 0.55 m inside the curb.
  float divider = gline(a - mix(4.0, 6.0, av), 0.07, fl) + av * gline(a - 10.0, 0.07, fl);
  float dash = pulse(along / 10.0 + 0.175, 0.35, fa / 10.0);
  float edge = gline(a - rh + 0.55, 0.06, fl);
  vec3 e = pal(7.0) * ((divider * dash + 0.55 * edge) * open * 1.5);
  // Centre: a double yellow line on a street; on an avenue a median with violet edges and a tube of
  // light, cyan or magenta by avenue, flowing at 10 m/s and +35% on the beat.
  float flow = pulse(along / 20.0 - uTime.x * 0.5, 0.5, fa / 20.0);
  float tube = (0.6 + 0.4 * mix(0.5, flow, uLook.z)) * (1.0 + 0.35 * uTime.w * uLook.z);
  vec3 street = pal(4.0) * (gline(a - 0.24, 0.06, fl) * 1.9);
  vec3 avenue = pal(2.0) * (gline(a - AV_MEDIAN, 0.08, fl) * 1.3)
              + pal(1.0 - mod(floor(index / AVENUE_EVERY + 0.5), 2.0)) * (gline(lat, 0.17, fl) * tube * 2.8);
  e += mix(street, avenue, av) * open;
#ifdef FEAT_GND_ZEBRA
  // Zebra stripes over the carriageway, in the band of the cross road's sidewalk.
  e += pal(7.0) * (band(ad, cR + 0.8, cK - 0.5, fa) * pulse(lat / 1.4 + 0.25, 0.5, fl / 1.4)
                   * band(a, av * (AV_MEDIAN + 0.5), rh - 0.6, fl) * 0.62);
#endif
#ifdef FEAT_GND_STOP
  // Stop bar across the lanes that drive towards the crossing (traffic keeps right).
  e += pal(6.0) * (band(ad, cK + 0.7, cK + 1.25, fa) * band(a, mix(0.5, AV_MEDIAN + 0.5, av), rh - 0.6, fl)
                   * step(0.0, lat * crossD * flip) * 2.1);
#endif
  return e;
}

#ifdef FEAT_GND_POOLS
// Light on the ground from the two rows of lamps along one road (arguments as marks; sp the
// spacing): gaussians of sigma 5 m convolved with the pixel footprint.
float pool(float lat, float fl, float along, float fa, float av, float sp) {
  float dl = abs(lat) - roadHalf(av) + 1.7;
  float da = (fract(along / sp) - 0.5) * sp;
  float sl = sqrt(25.0 + 0.25 * fl * fl), sa = sqrt(25.0 + 0.25 * fa * fa);
  return (5.0 / sl) * exp(-dl * dl / (2.0 * sl * sl))
       * mix(12.533 / sp, (5.0 / sa) * exp(-da * da / (2.0 * sa * sa)), detail(sp, fa));
}
#endif

// One octave of far-field lights: at most one per s-metre cell (s divides the tile), drawn as a
// pixel-sized gaussian; one hash gives the jitter, whether it is lit (30%) and its colour.
vec3 dots(vec2 p, float s, float level, vec2 fw, vec3 cellCol) {
  vec2 c = floor(p / s);
  int n = int(TILE / s + 0.5);
  ivec2 ci = (ivec2(c) + n * 64) % n;
  uint h = hashu(uint(ci.x + ci.y * n + int(level + 8.0) * 16777216));
  float z = float(h >> 16) / 65536.0;
  vec2 d = (p - (c + 0.3 + 0.4 * vec2(h & 255u, h >> 8 & 255u) / 255.0) * s) / fw;
  return mix(vec3(1.0, 0.7, 0.4), cellCol, step(0.6, fract(z * 61.0)))
       * (step(0.7, z) * exp(-0.9 * dot(d, d)) * (0.7 + 0.3 * sin(uTime.x * 1.69965071 + fract(z * 61.0) * 60.0)));
}

#ifdef FAR
// 1D value noise round the bearing, 2 hashes; `row` keeps two noises apart.
float vnoise1(float x, int period, int row) {
  float i = floor(x), u = x - i;
  int a = (int(i) + period * 16384) % period;
  return mix(lattice(a, row, period), lattice((a + 1) % period, row, period), u * u * (3.0 - 2.0 * u));
}
#endif

void main() {
  vec2 tile = uCam.xz + vP.xz;
  vec2 fw = max(fwidth(vP.xz), vec2(1e-4));
  float fmax = max(fw.x, fw.y);
  float viewDist = max(length(vec3(vP.x, uCam.y, vP.z)), 1e-3);
  float cosT = clamp(abs(uCam.y) / viewDist, 0.0, 1.0);

  // ---- the cell that owns this fragment, its curb box (rounded 3 m) and its building-line box
  vec2 cellF = floor(tile / CELL);
  vec2 u = tile - cellF * CELL;
  vec2 avLo = vec2(isAvenue(cellF.x), isAvenue(cellF.y));
  vec2 avHi = vec2(isAvenue(cellF.x + 1.0), isAvenue(cellF.y + 1.0));
  vec2 rLo = mix(vec2(ST_ROAD), vec2(AV_ROAD), avLo), rHi = mix(vec2(ST_ROAD), vec2(AV_ROAD), avHi);
  vec2 kLo = mix(vec2(ST_CORRIDOR), vec2(AV_CORRIDOR), avLo), kHi = mix(vec2(ST_CORRIDOR), vec2(AV_CORRIDOR), avHi);
  vec2 bl = u - 0.5 * (kLo + CELL - kHi);
  float sdCurb = rbox(u - 0.5 * (rLo + CELL - rHi), 0.5 * (CELL - rHi - rLo), 3.0);
  float sdBlock = rbox(bl, 0.5 * (CELL - kHi - kLo), 0.0);
  float fwCurb = max(fwidth(sdCurb), 1e-4);
  float fwBlock = max(fwidth(sdBlock), 1e-4);
  float road = clamp(sdCurb / fwCurb + 0.5, 0.0, 1.0);
  float inBlock = clamp(0.5 - sdBlock / fwBlock, 0.0, 1.0);
  float walk = clamp(1.0 - road - inBlock, 0.0, 1.0);

  // ---- cell data, box-filtered: exact near the camera, blended once a cell nears a pixel
  vec2 g = tile / CELL - 0.5, gi = floor(g);
  vec2 kf = clamp(fw / CELL, vec2(0.004), vec2(0.5));
  vec2 w = smoothstep(0.5 - kf, 0.5 + kf, g - gi);
  vec4 d00 = cellAt(gi), d10 = cellAt(gi + vec2(1.0, 0.0)), d01 = cellAt(gi + vec2(0.0, 1.0)), d11 = cellAt(gi + 1.0);
  vec3 cellCol = mix(mix(pal(d00.g), pal(d10.g), w.x), mix(pal(d01.g), pal(d11.g), w.x), w.y);
  float plaza = mix(mix(isPlaza(d00), isPlaza(d10), w.x), mix(isPlaza(d01), isPlaza(d11), w.x), w.y);
  cellCol = mix((pal(0.0) + pal(1.0) + pal(2.0)) / 3.0, cellCol, detail(CELL * 2.0, fmax));

  // ---- the nearest road on each axis: markings (on the carriageway only) and lamp pools
  vec2 lineF = floor(tile / CELL + 0.5);
  vec2 ld = tile - lineF * CELL;
  vec2 lav = vec2(isAvenue(lineF.x), isAvenue(lineF.y));
  vec3 glow = vec3(0.0), lit = vec3(0.0);
  if (road > 0.0) {
    glow = marks(ld.x, fw.x, tile.y, fw.y, lineF.x, lav.x, ld.y, lav.y, 1.0)
         + marks(ld.y, fw.y, tile.x, fw.x, lineF.y, lav.y, ld.x, lav.x, -1.0);
  }
#ifdef FEAT_GND_POOLS
  // Lamps every 40 m at full density (High), 80 m otherwise.
  float sp = uRes.w > 0.8 ? 40.0 : 80.0;
  lit = (lampColor(lineF.x) * pool(ld.x, fw.x, tile.y, fw.y, lav.x, sp)
       + lampColor(lineF.y) * pool(ld.y, fw.y, tile.x, fw.x, lav.y, sp))
      * (road * 0.04 + walk * 0.2 + inBlock * 0.12);
#endif

  // ---- surface noise: damp patches at 40 and 8 m; 2 m and the 0.2 m grain on High only
  float dMid = detail(8.0, fmax), dFine = detail(2.0, fmax), dGrain = detail(0.2, fmax);
  float damp = 0.5 + (vnoise(tile * 0.025, 160) - 0.5) * 0.9 * detail(40.0, fmax);
  if (dMid > 0.0) damp += (vnoise(tile * 0.125 + 7.0, 800) - 0.5) * 0.7 * dMid;
  float grain = 0.0;
  if (uRes.z > 1.5) {
    if (dFine > 0.0) damp += (vnoise(tile * 0.5 + 3.0, 3200) - 0.5) * 0.3 * dFine;
    if (dGrain > 0.0) grain = (vnoise(tile * 5.0, 32000) - 0.5) * dGrain;
  }
  float puddle = smoothstep(0.585, 0.665, damp + 0.09 * exp(-max(sdCurb, 0.0) / 1.3)) * road * dMid;
  vec3 asphalt = (vec3(0.0075, 0.0068, 0.0185) + uAmbient.rgb * 0.3) * (0.82 + 0.7 * (damp - 0.5) + 0.5 * grain) * (1.0 - 0.5 * puddle);

  // ---- sidewalk: 2 m slabs with dark joints and a tone per slab
  vec3 walkCol = (vec3(0.021, 0.017, 0.043) + uAmbient.rgb * 0.5) * (1.0 + 0.25 * grain);
#ifdef FEAT_GND_SLABS
  if (walk > 0.0) {
    vec2 sj = (fract(tile * 0.5 + 0.5) - 0.5) * 2.0;
    ivec2 slab = (ivec2(floor(tile * 0.5)) + 3200 * 1024) % 3200;
    walkCol *= (1.0 + 0.4 * (lattice(slab.x, slab.y, 3200) - 0.5) * detail(3.0, fmax))
             * (1.0 - 0.6 * max(line(sj.x, 0.03, fw.x) * detail(2.0, fw.x), line(sj.y, 0.03, fw.y) * detail(2.0, fw.y)));
  }
#endif

  // ---- block floor: dark, with a faint 8 m grid in the cell colour
  vec3 floorCol = vec3(0.011, 0.0085, 0.027) + uAmbient.rgb * 0.4 + cellCol * 0.008;
#ifdef FEAT_GND_FLOOR
  floorCol += cellCol * (0.16 * max(grid(bl.x, 8.0, 0.05, fw.x), grid(bl.y, 8.0, 0.05, fw.y)));
#endif

  // ---- plaza: polished floor, a bright 8 m grid, rings every 12 m, a ring of light on every beat
  if (plaza * inBlock > 0.0) {
    float pr = length(bl);
    float fr = max(dot(abs(bl), fw) / max(pr, 1e-3), 1e-4);
    float zone = smoothstep(6.0, 8.0, pr) * (1.0 - smoothstep(50.0, 54.0, pr));
    float beatT = fract(uTime.z);
    float wave = exp(-abs(pr - beatT * 62.0) / 7.0) * (1.0 - 0.7 * beatT) * uLook.z;
    vec3 ringCol = mix(cellCol, pal(7.0), clamp(0.18 + 0.8 * wave, 0.0, 1.0));
    glow += (cellCol * (max(grid(bl.x, 8.0, 0.08, fw.x), grid(bl.y, 8.0, 0.08, fw.y)) * (1.0 - 0.6 * zone) * (1.0 + 0.9 * wave) * 2.0)
           + ringCol * (grid(pr, 12.0, 0.14, fr) * zone * (0.42 + wave) * 2.6)
           + ringCol * ((1.0 - smoothstep(4.0 - fr, 4.0 + fr, pr)) * (0.3 + 0.5 * uTime.w * uLook.z)))
          * (plaza * inBlock);
  }

  // ---- beyond R0 the buildings have sunk: scatter small lights so the plain still reads as city
  float farField = 1.0 - farFade(vP.xz);
  if (farField * inBlock * (1.0 - plaza) > 0.0 && fmax < 260.0) {
    float sLod = clamp(log2(fmax * 0.24), -3.0, 6.0);
    float sLevel = floor(sLod);
    float s0 = floor(25.0 * exp2(sLevel) * 8.0 + 0.5) / 8.0;
    glow += mix(dots(tile, s0, sLevel, fw, cellCol), dots(tile, s0 * 2.0, sLevel + 1.0, fw, cellCol), sLod - sLevel)
          * (farField * inBlock * (1.0 - plaza) * (1.0 - smoothstep(120.0, 260.0, fmax)) * 2.6);
  }

  // ---- wet reflection. Surface weights: asphalt, puddle, sidewalk, block floor, plaza.
  float wA = road - puddle, wB = inBlock * (1.0 - plaza), wZ = inBlock * plaza;
  float gloss = wA * (0.5 + 0.5 * (damp - 0.5)) + puddle * 0.95 + walk * 0.24 + wB * 0.16 + wZ * 0.75;
  float fres = 1.0 - cosT;
  fres *= fres;
  float mirror = mix(0.07, 1.0, fres * fres) * gloss;
  vec3 refl;
#ifndef FAR
  // Where this fragment lands in the mirror image (aligned with this view), and which way "up the
  // reflected wall" runs there: the mirror projection of a point 4% of the distance above it.
  float spread = (wA + walk) * 0.075 + puddle * 0.006 + wB * 0.085 + wZ * 0.012;
  float amp = wA * 0.026 + puddle * 0.004 + (walk + wB) * 0.012 + wZ * 0.003;
  vec2 ruv = gl_FragCoord.xy / uRes.xy;
  vec4 q = uMirrorVP * vec4(vP.x, 0.04 * viewDist, vP.z, 1.0);
  vec2 rup = q.xy / max(q.w, 1e-3) * 0.5 + 0.5 - ruv;
  rup /= max(length(rup), 1e-5);
  // Ripples tilt the film of water: the image slides along the streak, a little sideways. The
  // fields drift at the original's speeds (0.11, 0.07 and -0.03, 0.02 cells a second) out for half
  // the loop and back for the other half, so they are where they started when the loop wraps (a
  // shift of whole periods would take 8000 and 1600 cells a loop, 15 and 11 times as fast).
  float sweep = 0.5 - abs(uTime.y - 0.5);
  float ripA = 0.0, ripB = 0.0, dA = detail(0.8, fmax), dB = detail(4.0, fmax);
  if (dA > 0.0) ripA = (vnoise(tile * 1.25 + sweep * vec2(451.0, 287.0), 8000) - 0.5) * dA;
  if (uRes.z > 1.5 && dB > 0.0) ripB = (vnoise(tile * 0.25 + sweep * vec2(-123.0, 82.0), 1600) - 0.5) * dB;
  vec2 c0 = ruv + rup * ((0.8 * ripA + 0.55 * ripB) * amp) + vec2(-rup.y, rup.x) * ((ripA - 0.4 * ripB) * amp * 0.22);
  // Roughness: taps along the streak at a mip level that makes them overlap: five on High; three on
  // Medium with the same variance (offsets 0, +-0.8; weights 0.44, 0.28, 0.28) half a level higher.
  float lod = log2(max(spread * float(textureSize(T1, 0).y) * 0.55, 1.0));
  vec2 st = rup * spread;
  if (uRes.z > 1.5) {
    refl = textureLod(T1, c0, lod).rgb * 0.3
         + (textureLod(T1, c0 + st * 0.5, lod).rgb + textureLod(T1, c0 - st * 0.5, lod).rgb) * 0.22
         + (textureLod(T1, c0 + st, lod).rgb + textureLod(T1, c0 - st, lod).rgb) * 0.13;
  } else {
    lod += 0.5;
    refl = textureLod(T1, c0, lod).rgb * 0.44
         + (textureLod(T1, c0 + st * 0.8, lod).rgb + textureLod(T1, c0 - st * 0.8, lod).rgb) * 0.28;
  }
#else
  // Low: the sky the mirror would show, dimmed in tall districts, a glint towards the sun, and the
  // neon of the block beside the road smeared into streaks that point at the viewer (noise over the
  // bearing from the camera).
  vec3 rdir = vec3(vP.x, abs(uCam.y), vP.z) / viewDist;
  refl = mix(mix(uSkyHorizon.rgb, uSkyMid.rgb, smoothstep(0.0, 0.3, rdir.y)), uSkyTop.rgb, smoothstep(0.3, 0.9, rdir.y));
  float canyon = clamp(mix(mix(d00.b, d10.b, w.x), mix(d01.b, d11.b, w.x), w.y) / 63.75, 0.0, 1.0);
  float sunEl = (rdir.y - uSun.y) * 10.0;
  float bearing = atan(vP.x, abs(vP.z) < 1e-4 ? 1e-4 : vP.z) / TAU;
  float streak = vnoise1(bearing * 512.0, 512, 1);
  refl = refl * mix(0.45, 0.07, canyon)
       + uSunBottom.rgb * (pow(max(dot(rdir.xz / max(length(rdir.xz), 1e-4), uSun.xz / max(length(uSun.xz), 1e-4)), 0.0), 900.0) * exp(-sunEl * sunEl) * 0.4)
       + mix(cellCol, mix(pal(0.0), pal(1.0), vnoise1(bearing * 128.0 + 31.0, 128, 7)), 0.4)
         * ((0.03 + 0.5 * canyon) * (0.25 + 0.75 * exp(-max(sdCurb, 0.0) / 6.0)) * (0.3 + 1.4 * streak * streak));
#endif

  // ---- compose: base, pools and spill, reflection, then curb, markings, plaza and sparkle as neon
  vec3 base = asphalt * road + walkCol * walk + mix(floorCol, vec3(0.007, 0.0055, 0.019) + uAmbient.rgb * 0.3 + cellCol * 0.006, plaza) * inBlock;
  // The curb line spills a little of its colour onto the wet ground on both sides.
  float spillLen = max(2.4, fwCurb);
  lit += cellCol * (exp(-abs(sdCurb) / spillLen) * (2.4 / spillLen) * 0.06);
  glow += cellCol * (gline(sdCurb + 0.14, 0.14, fwCurb) * 2.6);
  O = vec4(fog(base + lit + refl * mirror + glow * uLevel.z, vP), 1.0);}
#else
out vec3 vP;
// The disc of rings 0, 2, 4, ... 16,384 m and 24,500 m (1.75 x FAR), 48 segments, from gl_VertexID:
// 15 rings of 48 quads. Small triangles near the camera keep the interpolated position exact.
// Depth is constant (0.9999 in NDC, the depth of 20 km): behind everything modelled, in front of
// the sky. The early depth test still rejects ground hidden by what was drawn before it.
void main() {
  vec2 c = quad() * 0.5 + 0.5;
  int t = gl_VertexID / 6;
  float ring = float(t / 48) + c.y;
  float a = float((t % 48 + int(c.x)) % 48) * (TAU / 48.0);
  float r = ring < 0.5 ? 0.0 : ring > 14.5 ? 24500.0 : exp2(ring);
  vP = vec3(cos(a) * r, 0.0, sin(a) * r);
  gl_Position = project(vP);
  gl_Position.z = 0.9999 * gl_Position.w;
}
#endif
