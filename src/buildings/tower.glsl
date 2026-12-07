// The towers (plans/T06-buildings.md): one program compiled three ways.
//   (none)   the full facade, for the near part of each visible list
//   FAR      the same picture beyond the near radius: everything whose detail has faded to its
//            average by then is replaced by that average (exactly the full program's limit values)
//   MIRROR   (with FAR) the mirror pass: windows at their zone average, no glass sky, reveal,
//            rooms, roof plant or helipads
// The vertex stage reads the box's record (src/buildings/spec.ts lists its texels) and builds the
// faces that look towards the camera from gl_VertexID: a square box is 18 vertices (its x face, its
// z face, its top; 30 draws the two far faces too, for the DEV proof), a round one 84 for the cap
// fan and 6 per wall segment, the 16 that can face the camera (28 for the proof). The fragment
// stage is the original's (src/layers/buildings/shaders/*.ts at 9e8f90c), in metres on the face.

float bit(float flags, float b) { return mod(floor(flags / b), 2.0); }
// Palette colours differ five-fold in luminance and bloom keys on luminance: this evens them out.
vec3 even(vec3 c, float power) { return c / pow(max(luma(c), 0.05), power); }

#ifdef FS
// xyz render-space position, w u on the face (metres, left to right seen from outside).
in vec4 vPu;
// xyz normal, w v on the face (metres up from the box base; on a roof, along z).
in vec4 vNv;
// vFace: face width, height, face id (0..3 sides, 4 top), flags (+16 colour pair).
// vSeed: face seed (exact integer), building seed (exact integer), style, base y.
// vGrid: window cell width and height (m), glazed share u, v.
// vLit: lit share, zone width and height (cells), accent share.
// vDeco: band spacing (0 none), fin spacing (0 none), trim half-width, trim gain.
// vPanel: sign panel u0, v0, width (0 none), height (m). vPanelK: kind (+16 whole), LED pitch u, v, seed.
// vShop: shop band height (0 none), bay width, seed, sign height.
// vC1, vC2: window colours; vC1.w roof height of the building, vC2.w variant 0..1.
// vTrimA, vTrimB: trim colours; w the panel's palette indices.
flat in vec4 vFace, vSeed, vGrid, vLit, vDeco, vPanel, vPanelK, vShop, vC1, vC2, vTrimA, vTrimB;

bool isStyle(float which) { return abs(vSeed.z - which) < 0.5; }

// A neon tube: line() with a floor under the dimming, so far outlines stay drawn; seen close, a hot
// core and dimmer shoulders.
float tube(float d, float w, float fw) {
  fw = max(fw, 1e-5);
  float ww = max(w, 0.75 * fw);
  float x = min(abs(d) / ww, 1.0);
  float body = mix(1.0, 0.5 + 0.85 * (1.0 - x * x), clamp(0.5 * w / fw - 0.5, 0.0, 1.0));
  return (1.0 - smoothstep(ww - fw, ww + fw, abs(d))) * body * max(w / ww, 0.3);
}

// Unlit surface colour: deep indigo, lifted a little by the mood's ambient light.
vec3 wallColour() { return vec3(0.011, 0.007, 0.032) + uAmbient.rgb * 0.45; }

// What a pane reflects: the sky in the mirror direction, pinker towards the sun.
vec3 skyColour(vec3 r) {
  vec2 rh = r.xz / max(length(r.xz), 1e-4);
  vec2 sh = uSun.xz / max(length(uSun.xz), 1e-4);
  float toSun = 0.5 + 0.5 * dot(rh, sh);
  vec3 low = mix(uSkyMid.rgb * 0.7, uSkyHorizon.rgb, toSun * toSun);
  vec3 sky = mix(low, uSkyMid.rgb, smoothstep(0.03, 0.4, r.y));
  sky = mix(sky, uSkyTop.rgb, smoothstep(0.4, 0.95, r.y));
  return mix(uFogCool.rgb * 0.6, sky, smoothstep(-0.25, 0.0, r.y));
}

// Interior mapping: where a ray through a window hits inside a box-shaped room. f: entry point, 0..1
// across and up; room: width, height, depth (m); vt: view direction in face space (z into the wall).
// Returns the hit in room units and the surface: 0 back wall, 1 ceiling, 2 floor, 3 side wall.
vec4 roomHit(vec2 f, vec3 room, vec3 vt) {
  vec3 rd = vt / room;
  rd = vec3(abs(rd.x) < 1e-5 ? 1e-5 : rd.x, abs(rd.y) < 1e-5 ? 1e-5 : rd.y, max(rd.z, 1e-5));
  vec3 ro = vec3(clamp(f, 0.0, 1.0), 0.0);
  vec3 tt = (step(vec3(0.0), rd) - ro) / rd;
  float t = min(tt.x, min(tt.y, tt.z));
  return vec4(ro + rd * t, t == tt.z ? 0.0 : t == tt.y ? (rd.y > 0.0 ? 1.0 : 2.0) : 3.0);
}

// Brightness of an office seen through its window, about 0.85 on average. h: a random 0..1.
float officeRoom(vec2 f, vec3 room, vec3 vt, float h) {
  vec4 hit = roomHit(f, room, vt);
  vec3 hp = hit.xyz;
  float s;
  if (hit.w < 0.5) s = 0.6 + 0.3 * hp.y + 0.55 * step(abs(hp.x - 0.3 - 0.4 * h), 0.14) * step(hp.y, 0.72) * step(h, 0.6);
  else if (hit.w < 1.5) s = 1.0 + 0.8 * step(fract(hp.z * 2.5 + h), 0.45);
  else if (hit.w < 2.5) s = 0.3;
  else s = (0.42 + 0.3 * hp.y) * (0.75 + 0.5 * step(fract(hp.z * 2.0 + h), 0.5));
  return s * mix(1.2, 0.5, hp.z);
}

// A shop seen through its window: ceiling strips, a floor catching the light, posters on the back
// wall and shelves of goods on the sides.
vec3 shopRoom(vec2 f, vec3 room, vec3 vt, vec3 light, float bay, float seed) {
  vec4 hit = roomHit(f, room, vt);
  vec3 hp = hit.xyz;
  vec3 c;
  if (hit.w < 0.5) {
    vec2 dg = hp.xy * vec2(max(2.0, floor(room.x / 1.5)), 3.0);
    vec2 di = floor(dg);
    vec2 df = dg - di;
    vec3 hd = hash33(vec3(di.x + 16.0 * di.y, bay, seed));
    float inside = step(0.1, df.x) * step(df.x, 0.9) * step(0.12, df.y) * step(df.y, 0.88);
    c = mix(light * 0.3, even(pal(floor(hd.x * 7.0)), 0.5) * (0.3 + 0.9 * hd.y), inside * step(0.3, hd.z));
  } else if (hit.w < 1.5) {
    c = light * (0.75 + 1.1 * step(fract(hp.z * 3.0 + 0.2), 0.4));
  } else if (hit.w < 2.5) {
    c = light * (0.22 + 0.25 * (1.0 - hp.z));
  } else {
    vec2 sg = vec2(hp.z * max(2.0, floor(room.z / 1.2)), hp.y * 4.0);
    vec2 si = floor(sg);
    vec2 sf = sg - si;
    vec3 hd = hash33(vec3(si.x + 16.0 * si.y, bay + 0.5, seed));
    float goods = step(0.12, sf.x) * step(sf.x, 0.88) * step(0.18, sf.y) * step(sf.y, 0.3 + 0.6 * hd.y);
    c = mix(light * (0.28 + 0.3 * hp.y), even(pal(floor(hd.x * 7.0)), 0.5) * (0.35 + 0.6 * hd.z), goods * step(hp.y, 0.75));
  }
  return c * mix(1.25, 0.6, hp.z);
}

// One pseudo-glyph pixel: 5 x 7 dots, mirrored left to right so it reads as a character.
// cell: LED index, already scrolled; id: an exact number naming the line of text.
float glyph(vec2 cell, float id, float seed) {
  vec2 gid = floor(cell / vec2(6.0, 9.0));
  vec2 sub = cell - gid * vec2(6.0, 9.0);
  float blank = step(0.2, hash31(vec3(gid.x, gid.y + 64.0 * id, seed)));
  float sx = min(sub.x, 4.0 - sub.x);
  float on = step(0.45, hash31(vec3(sx + 3.0 * sub.y, gid.x + 64.0 * gid.y + 4096.0 * id, seed)));
  return on * blank * step(sub.x, 4.5) * step(0.5, sub.y) * step(sub.y, 7.5);
}

// The LED sign panel at this fragment (panels.ts). cover: how much of the pixel it takes.
vec3 panel(vec2 uv, vec2 fw, out float cover) {
  vec2 pm = uv - vPanel.xy;
  vec2 ps = vPanel.zw;
  vec2 e2 = min(pm, ps - pm);
  vec2 cv = clamp(e2 / fw + 0.5, 0.0, 1.0);
  cover = cv.x * cv.y;
  float kind = vPanelK.x;
  float whole = step(15.5, kind);
  kind -= whole * 16.0;
  vec2 pitch = vPanelK.yz;
  float seed = vPanelK.w;
  vec2 n = max(vec2(1.0), floor(ps / pitch + 0.5));
  vec2 q = pm / pitch;
  vec2 qi = clamp(floor(q), vec2(0.0), n - 1.0);
  vec2 c01 = (qi + 0.5) / n;
  vec3 hs = hash33(vec3(seed, 71.0, 9.0));
  float t = uTime.x;
  float pace = 0.3 + 0.7 * uLook.z;
  vec3 ca = even(pal(vTrimA.w), 0.75);
  vec3 cb = even(pal(vTrimB.w), 0.75);
  float I = 0.0, tone = 0.0, avg = 0.4, hot = 0.0;
  if (kind < 0.5) {
    // Chevrons marching up or down.
    float ph = (qi.y + 0.5 + abs(qi.x + 0.5 - 0.5 * n.x) * (pitch.x / pitch.y) * (hs.z < 0.5 ? 1.0 : -1.0)) / (6.0 + floor(hs.x * 6.0))
      + t * 0.7 * pace * (hs.y < 0.5 ? 1.0 : -1.0);
    I = step(fract(ph), 0.5);
    tone = mod(floor(ph), 2.0);
    avg = 0.5;
  } else if (kind < 1.5) {
    // Equaliser: bars jump on the beat and fall back.
    float barW = max(1.0, floor(n.x / 12.0 + 0.5));
    float gap = (whole < 0.5 && barW > 2.5) ? step(mod(qi.x, barW), barW - 1.5) : 1.0;
    float lv = (0.18 + 0.82 * hash31(vec3(floor(qi.x / barW), uBeat.y, seed))) * (0.42 + 0.58 * mix(0.6, uTime.w, uLook.z));
    float rows = floor(lv * n.y + 0.5);
    I = step(qi.y + 0.5, rows) * gap;
    hot = step(rows - 1.5, qi.y) * I;
    tone = c01.y / max(lv, 0.05) * 0.8;
    avg = 0.33;
  } else if (kind < 2.5) {
    // Rings, squares or diamonds growing out of the centre.
    vec2 dl = (qi + 0.5 - 0.5 * n) * vec2(pitch.x / pitch.y, 1.0);
    float r = hs.x < 0.4 ? length(dl) : hs.x < 0.7 ? max(abs(dl.x), abs(dl.y)) : abs(dl.x) + abs(dl.y);
    float ph = r / (5.0 + floor(hs.z * 5.0)) - t * 0.55 * pace;
    I = step(fract(ph), 0.45);
    tone = mod(floor(ph), 2.0);
    avg = 0.45;
#ifdef FEAT_BLD_LED_EXTRA
  } else if (kind < 3.5) {
    // Wipes: stacked bars sliding against each other.
    float rb = floor(c01.y * (3.0 + floor(hs.x * 4.0)));
    float hr = hash31(vec3(rb, 5.0, seed));
    float ph = c01.x * (0.6 + hr) + (mod(rb, 2.0) * 2.0 - 1.0) * t * (0.1 + 0.22 * hr) * pace + hr * 7.0;
    I = step(fract(ph), 0.5);
    tone = mod(rb + floor(ph), 2.0);
    avg = 0.5;
  } else if (kind < 4.5) {
    // Checker shimmer.
    vec2 cc = floor(qi / (whole > 0.5 ? 1.0 : 2.0 + floor(hs.x * 3.0)));
    vec3 hk = hash33(vec3(cc, seed));
    I = 0.1 + 0.9 * step(0.45, fract(hk.x + 0.618 * floor(t * (0.5 + 1.5 * hk.y) * pace + hk.z * 5.0)));
    tone = mod(cc.x + cc.y, 2.0);
    avg = 0.6;
#endif
  } else if (kind < 5.5) {
    // Rain of light: a bright head falling down each column with a tail above it.
    vec3 hk = hash33(vec3(qi.x, 13.0, seed));
    float len = max(6.0, n.y * (0.35 + 0.6 * hk.z));
    float ph = 1.0 - fract((qi.y + 0.5) / len + t * (7.0 + 16.0 * hk.x) * pace / len + hk.y);
    I = ph * ph * ph;
    hot = step(0.93, ph);
    tone = step(0.7, hk.z);
    avg = 0.25;
#ifdef FEAT_BLD_LED_EXTRA
  } else if (kind < 6.5) {
    // The striped sun.
    vec2 dm = (qi + 0.5) * pitch - 0.5 * ps;
    float R = 0.43 * min(ps.x, ps.y);
    float y01 = clamp(0.5 + 0.5 * dm.y / R, 0.0, 1.0);
    float cut = step(fract(y01 * 11.0 - t * 0.18 * pace), mix(0.3, 0.92, clamp(y01 / 0.56, 0.0, 1.0)));
    I = step(length(dm), R) * mix(cut, 1.0, step(0.56, y01));
    tone = y01;
    ca = even(uPal[0].rgb, 0.75);
    cb = even(uPal[4].rgb, 0.75);
    avg = 0.3;
#endif
  } else {
    // Lines of invented glyphs scrolling sideways.
    float textRow = floor(qi.y / 9.0);
    I = glyph(vec2(qi.x + floor(t * (5.0 + 9.0 * hash31(vec3(textRow, 17.0, seed))) * pace), qi.y), textRow, seed);
    tone = mod(textRow, 2.0);
    avg = 0.25;
  }
  // The LED grid, box-filtered; the pattern gives way to its average once LEDs are sub-pixel.
  vec2 gf = fw / pitch;
  vec2 ld = whole > 0.5 ? vGrid.zw : vec2(0.78);
  float led = pulse(q.x - 0.5 * (1.0 - ld.x), ld.x, gf.x) * pulse(q.y - 0.5 * (1.0 - ld.y), ld.y, gf.y);
  float ledDetail = detail(1.0, max(gf.x, gf.y) * 0.4);
  I = mix(avg, I, ledDetail);
  hot *= ledDetail;
  vec3 pc = mix(mix(ca, cb, clamp(tone, 0.0, 1.0)), vec3(1.6), hot * 0.7);
  // A framed sign keeps a dark border of one LED inside its frame.
  float inner = whole > 0.5 ? 1.0 : step(0.5, qi.x) * step(qi.x, n.x - 1.5) * step(0.5, qi.y) * step(qi.y, n.y - 1.5);
  vec3 col = vec3(0.012, 0.008, 0.03) + pc * (led * inner * (0.03 + I * 1.45 * uLevel.z));
  if (whole < 0.5) col += cb * (tube(min(e2.x, e2.y) - 0.3, 0.16, max(fw.x, fw.y)) * 1.7 * uLevel.z);
  return col;
}

// Distance to the outline of an equilateral triangle of "radius" r, point up.
float triangle(vec2 p, float r) {
  p.x = abs(p.x) - r;
  p.y = p.y + r / 1.7320508;
  if (p.x + 1.7320508 * p.y > 0.0) p = vec2(p.x - 1.7320508 * p.y, -1.7320508 * p.x - p.y) * 0.5;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return length(p);
}

// The shop front along the bottom of a street-level box (street.ts). cover: share of the pixel.
vec3 shop(vec2 uv, vec2 fw, vec3 vt, out float cover) {
  float shopH = vShop.x, bayW = vShop.y, seed = vShop.z;
  cover = clamp((shopH - uv.y) / fw.y + 0.5, 0.0, 1.0);
  float fwm = max(fw.x, fw.y);
  float bay = floor(uv.x / bayW);
  float bu = uv.x - bay * bayW;
  vec3 h1 = hash33(vec3(bay, 3.0, seed));
  vec3 h2 = hash33(vec3(bay, 9.0, seed));
  float i1 = floor(h1.x * 7.0);
  vec3 c2 = even(pal(mod(i1 + 1.0 + floor(h1.y * 5.0), 7.0)), 0.75);
  // Glass between piers, from a low plinth up to the sign. A third lit white, the rest one colour.
  float glassTop = max(shopH - vShop.w - 0.6, 1.0);
  float gx = pulse((uv.x - 0.3) / bayW, 1.0 - 0.6 / bayW, fw.x / bayW);
  float gy = clamp((uv.y - 0.45) / fw.y + 0.5, 0.0, 1.0) * clamp((glassTop - uv.y) / fw.y + 0.5, 0.0, 1.0);
  vec3 light = h1.z < 0.33 ? vec3(1.0, 0.86, 0.68) * (0.9 + 0.25 * h2.y) : mix(vec3(1.0, 0.82, 0.6), even(pal(i1), 0.5), 0.88) * (0.6 + 0.4 * h2.y);
  vec3 inside = light * 0.8;
  float shape = 0.0;
#ifndef FAR
  float near = detail(bayW, fwm * 9.0);
  if (near > 0.01) {
#ifdef FEAT_BLD_SHOP_ROOMS
    inside = shopRoom(vec2(bu / bayW, uv.y / glassTop), vec3(bayW, glassTop, 7.0), vt, light, bay, seed);
    // Goods standing in the window, dark against the light.
    float column = floor(bu / 0.55);
    float tall = hash21(vec2(column, seed + bay));
    inside *= 1.0 - 0.8 * step(uv.y - 0.45, (0.08 + 0.3 * tall * tall) * glassTop) * step(0.25, tall) * step(fract(bu / 0.55), 0.82);
#endif
    // Glazing bars and a transom.
    float bars = 2.0 + floor(h2.z * 3.0);
    float frame = max(line((fract(bu / bayW * bars + 0.5) - 0.5) * bayW / bars, 0.05, fw.x), line(uv.y - 0.72 * glassTop, 0.05, fw.y));
    inside = mix(light * 0.8, inside * (1.0 - 0.85 * frame), near);
#ifdef FEAT_BLD_SHAPES
    // A neon shape hung in the window: ring, triangle or diamond.
    vec2 sp = vec2(bu - 0.5 * bayW, uv.y - 0.42 * glassTop);
    float r = 0.24 * min(bayW, glassTop);
    shape = tube(h2.x < 0.2 ? abs(length(sp) - r) : h2.x < 0.38 ? triangle(sp, r) : h2.x < 0.52 ? abs(abs(sp.x) + abs(sp.y) - r) : 1e3, 0.055, fwm) * near;
#endif
  }
#endif
  vec3 col = mix(vec3(0.016, 0.01, 0.04), inside, gx * gy) + c2 * (shape * gx * gy * 2.4 * uLevel.z);
  // The sign strip above the glass: glyphs, tubes, a light box, or a chase of bulbs.
  float sy0 = glassTop + 0.3, sy1 = shopH - 0.3;
  float margin = 0.5 + 1.2 * h2.z;
  float sgy = clamp((uv.y - sy0) / fw.y + 0.5, 0.0, 1.0) * clamp((sy1 - uv.y) / fw.y + 0.5, 0.0, 1.0);
  float sgx = pulse((uv.x - margin) / bayW, 1.0 - 2.0 * margin / bayW, fw.x / bayW);
  float pitch = max(sy1 - sy0, 0.2) / 9.0;
  vec2 q = vec2(bu - margin, uv.y - sy0) / pitch;
  vec2 gf = fw / pitch;
#ifdef FAR
  float fine = 0.0;
#else
  float fine = detail(1.0, max(gf.x, gf.y) * 0.5);
#endif
  float amount;
  if (h1.y < 0.4) {
    amount = 0.3;
    if (fine > 0.0) amount = mix(0.3, glyph(vec2(floor(q.x), clamp(floor(q.y), 0.0, 8.0)), bay, seed) * pulse(q.x - 0.1, 0.8, gf.x) * pulse(q.y - 0.1, 0.8, gf.y), fine);
  } else if (h1.y < 0.6) {
    float d = uv.y - 0.5 * (sy0 + sy1);
    float sh = max(sy1 - sy0, 0.2);
    amount = max(line(d - 0.25 * sh, 0.1 * sh, fw.y), line(d + 0.25 * sh, 0.1 * sh, fw.y));
  } else if (h1.y < 0.8) {
    // Light box: a bright plate with the glyphs cut out of it.
    amount = 0.62;
    if (fine > 0.0) amount = 0.62 * (1.0 - 0.9 * glyph(vec2(floor(q.x * 0.75), clamp(floor(q.y), 0.0, 8.0)), bay, seed) * fine);
  } else {
    // Theatre bulbs chasing round a dark plate.
    float bulbs = step(mod(floor(q.x * 0.5) + floor(uTime.x * 4.0 * (0.3 + 0.7 * uLook.z)), 3.0), 0.5) * pulse(q.x * 0.5 - 0.15, 0.7, gf.x * 0.5);
    amount = mix(0.25, bulbs * max(line(q.y - 1.5, 0.8, gf.y), line(q.y - 7.5, 0.8, gf.y)) + 0.5 * line(q.y - 4.5, 0.5, gf.y), fine);
  }
  float blink = h1.z > 0.8 ? mix(0.8, 0.3 + 0.7 * step(0.3, fract(uTime.x * (0.6 + h2.z) + h2.y * 9.0)), uLook.z) : 1.0;
  col += c2 * (amount * sgx * sgy * 2.1 * blink * uLevel.z);
  // The sign lights the fascia round it.
  return col + c2 * (0.05 * sgx * clamp((uv.y - glassTop) / 0.6, 0.0, 1.0));
}

// The top face (tops.ts). uv: metres from one corner; W, H: the footprint.
vec3 roof(vec2 uv, vec2 fw) {
  float W = vFace.x, H = vFace.y;
  float fwm = max(fw.x, fw.y);
  vec2 c = uv - 0.5 * vec2(W, H);
  float e = bit(vFace.w, 4.0) > 0.5 ? 0.5 * W - length(c) : min(min(uv.x, W - uv.x), min(uv.y, H - uv.y));
  vec3 col = wallColour() * 1.25;
  if (isStyle(6.0)) return vTrimA.rgb * 1.6 * uLevel.z;
  // Parapet: a thin outline and its spill on the roof deck.
  float tw = min(vDeco.z, 0.4);
  col += vTrimA.rgb * (tube(e - tw - 0.15, tw * 0.8, fwm) * vDeco.w * 0.7 * uLevel.z + 0.05 * exp(-max(e, 0.0) * 0.7));
#ifndef MIRROR
#ifdef FEAT_BLD_PLANT
  // Plant: a 7 m grid of cooling units, vents and a few small lights, away from the edge.
  vec2 pg = uv / 7.0;
  vec2 pid = floor(pg);
  vec2 pf = pg - pid;
  vec3 hp = hash33(vec3(pid, vSeed.x));
  float inside = smoothstep(3.0, 4.0, e);
  vec2 bd = abs(pf - 0.5) - 0.22 - 0.2 * hp.yz;
  float plantUnit = step(hp.x, 0.34) * (1.0 - smoothstep(-0.02, 0.02, max(bd.x, bd.y)));
  col += inside * detail(7.0, fwm * 3.0) * plantUnit * (wallColour() * (1.2 + 1.4 * step(fract(pf.y * 9.0), 0.45) * step(0.5, hp.z)) + vTrimB.rgb * 0.012);
#ifdef FAR
  float lamp = 0.012;
#else
  float lamp = mix(0.012, step(0.8, hp.x) * (1.0 - smoothstep(0.03, 0.07, length(pf - 0.3 - 0.4 * hp.yz))) * 2.5, detail(1.2, fwm));
#endif
  col += inside * (hp.y < 0.5 ? vec3(1.0, 0.85, 0.6) : vTrimB.rgb) * lamp * uLevel.z;
#endif
#ifdef FEAT_BLD_HELIPADS
  // Helipad on some of the larger exposed roofs.
  float hpad = hash11(vSeed.x + 3.0);
  if (bit(vFace.w, 1.0) > 0.5 && min(W, H) > 30.0 && hpad < 0.4) {
    float r = length(c);
    vec2 a = abs(c);
#ifdef FAR
    float bar = 0.0;
#else
    float bar = max(step(abs(a.x - 2.4), 0.45) * step(a.y, 3.6), step(a.y, 0.45) * step(a.x, 2.4)) * detail(1.0, fwm);
#endif
    col = mix(col, wallColour() * 2.2, (1.0 - smoothstep(8.0, 8.3, r)) * 0.7);
    col += (hpad < 0.2 ? vec3(1.0, 0.8, 0.25) : vTrimB.rgb) * ((line(r - 8.0, 0.3, fwm) * 1.5 + bar * 1.2) * uLevel.z);
  }
#endif
#endif
  return col;
}

// The lit cap of a tower: louvres, bars or a chase of segments, in the main colour.
vec3 crown(vec2 uv, vec2 fw) {
  float W = vFace.x, H = vFace.y;
  float variant = vC2.w;
  float mega = bit(vFace.w, 8.0);
  float g = uv.y / H;
  float pattern;
  if (variant < 0.4) {
    float s = mix(0.9, 2.0, fract(variant * 13.0));
    pattern = pulse(uv.x / s, 0.55, fw.x / s) * mix(1.25, 0.5, g);
  } else if (variant < 0.7) {
    float s = H / max(2.0, floor(H / 1.4 + 0.5));
    pattern = pulse(uv.y / s + 0.2, 0.5, fw.y / s) * 1.1;
  } else {
    float s = mix(5.0, 10.0, fract(variant * 13.0));
    pattern = (0.35 + 0.9 * pulse(uv.x / s - uTime.x * 0.35 * (0.3 + 0.7 * uLook.z), 0.6, fw.x / s)) * (0.6 + 0.4 * pulse(g * 2.0 + 0.25, 0.5, fw.y / H * 2.0));
  }
  // Half the crowns pulse on the beat.
  vec3 col = wallColour() + vTrimA.rgb * (pattern * (0.85 + 0.5 * mega) * (1.0 + 0.5 * uTime.w * uLook.z * step(0.5, fract(variant * 5.0))) * uLevel.z);
  float tw = vDeco.z;
  float trim = max(max(tube(H - uv.y - tw, tw, fw.y), tube(uv.y - tw, tw, fw.y)), (1.0 - bit(vFace.w, 4.0)) * tube(min(uv.x, W - uv.x) - tw, tw, fw.x));
  return col + mix(vTrimB.rgb, vec3(1.5), 0.25 + 0.4 * mega) * (trim * vDeco.w * uLevel.z);
}

// A thin lit mast: a bright core, rings up its length and a pulse climbing it.
vec3 spire(vec2 uv, vec2 fw) {
  float W = vFace.x, H = vFace.y;
  float mega = bit(vFace.w, 8.0);
  float s = 7.0 + 5.0 * mega;
  float climb = fract(uv.y / (60.0 + 60.0 * mega) - uTime.x * 0.25);
  climb *= climb;
  return wallColour() * 2.0
    + vTrimA.rgb * (line(uv.x - 0.5 * W, 0.2 * W, fw.x) * (0.8 + 1.6 * climb * climb) * uLevel.z + 0.25 * (1.0 - uv.y / H))
    + mix(vTrimB.rgb, vec3(1.4), 0.5) * (line((fract(uv.y / s + 0.5) - 0.5) * s, 0.35, fw.y) * detail(s, fw.y * 3.0) * 2.0 * uLevel.z);
}

// A side face of an ordinary box: wall, windows, sign panel, shop front, then the neon structure.
vec3 facade(vec2 uv, vec2 fw, vec3 vn, vec3 n) {
  float W = vFace.x, H = vFace.y;
  float seed = vSeed.x;
  float yAbs = vSeed.w + uv.y;
  float hn = clamp(yAbs / vC1.w, 0.0, 1.0);
  float isRound = bit(vFace.w, 4.0);
  float glassy = isStyle(2.0) || isStyle(8.0) ? 1.0 : 0.5;
  // View direction in face space: x right, y up, z into the wall.
  vec3 vt = vec3(dot(vn, vec3(n.z, 0.0, -n.x)), vn.y, max(-dot(vn, n), 1e-3));

  // ---- wall, washed by the glow of the street near the ground
  vec3 wall = wallColour() + (vTrimA.rgb + vTrimB.rgb) * (0.002 + 0.012 * exp(-yAbs / 22.0));

  // ---- windows
  vec2 cell = vGrid.xy;
  vec2 duty = vGrid.zw;
  vec2 g = uv / cell;
  vec2 gf = fw / cell;
  vec2 id = floor(g);
  vec2 m0 = 0.5 * (1.0 - duty);
  float mask = pulse(g.x - m0.x, duty.x, gf.x) * pulse(g.y - m0.y, duty.y, gf.y);
#ifdef MIRROR
  float dx = 0.0, dy = 0.0;
#else
  float dx = detail(1.0, gf.x), dy = detail(1.0, gf.y);
#endif
  float dd = dx * dy;
  float hz = hash31(vec3(floor(id / vLit.yz), seed));
  float hr = hash31(vec3(id.y, 7.0, seed));
  vec3 hw = hash33(vec3(id, seed));
  // Zones are dark, ordinary or busy; a few rows are lit end to end; a few windows re-roll.
  float pZone = clamp(vLit.x * (0.25 + 1.5 * smoothstep(0.15, 0.9, hz)), 0.0, 1.0);
  float rowAll = step(0.93, hr);
  float pRow = mix(clamp(pZone * (0.5 + hr), 0.0, 1.0), 1.0, rowAll);
  float lit = step(1.0 - pRow, fract(hw.x + 0.618 * floor(uTime.x * 0.06 + hw.y * 11.0) * step(hw.z, 0.14)));
  float amount = mix(pZone + 0.07 * (1.0 - pZone), mix(pRow, lit, dx), dy);
  float share = mix(vLit.w, 0.92, step(0.74, hz));
  // Curtain glass fades from one colour at the street to the other at the roof.
  if (glassy > 0.75) share = clamp(hn * 1.1 - 0.05 + (hz - 0.5) * 0.3, 0.04, 0.96);
  vec3 mean = mix(vC1.rgb, vC2.rgb, share) * 0.75;
  vec3 pane = mix(vC1.rgb, vC2.rgb, max(step(1.0 - share, hw.y), rowAll));
  // A dim window goes deeper in hue, not greyer.
  pane = mix(pane * pane / max(max(pane.r, pane.g), max(pane.b, 0.05)), pane, hw.z) * (0.45 + 0.55 * hw.z);
  float room = 0.85;
#ifndef MIRROR
  if (dd > 0.01) {
    vec2 paneSize = cell * duty;
#ifdef FEAT_BLD_ROOMS
    float floors = max(1.0, floor(cell.y / 3.8 + 0.5));
    room = officeRoom(vec2(g.x - id.x, fract(g.y * floors)), vec3(cell.x, cell.y / floors, 4.5), vt, hw.z);
#endif
#ifdef FEAT_BLD_BARS
    // Glazing bars split a wide pane, and floor slabs cross a tall one.
    vec2 parts = max(vec2(1.0), floor(paneSize / vec2(1.7, 3.8) + 0.5));
    vec2 bar = (fract(clamp((g - id - m0) / duty, 0.0, 1.0) * parts + 0.5) - 0.5) * paneSize / parts;
    room *= 1.0 - 0.85 * max(line(bar.x, 0.05, fw.x) * step(1.5, parts.x), line(bar.y, 0.12, fw.y) * step(1.5, parts.y));
#endif
    room = mix(0.85, room, dd);
  }
#endif
  vec3 glow = mix(mean, pane, dd) * room;
  vec3 glass = wall * 0.45;
#ifdef FEAT_BLD_GLASS
#ifndef MIRROR
  // Unlit glass shows the sky; curtain glass also carries a faint gradient up the tower.
  glass += skyColour(reflect(vn, n)) * (min(0.05 + 0.95 * pow(1.0 - clamp(vt.z, 0.0, 1.0), 4.0), 0.45) * 0.3 * glassy)
    + mix(vTrimA.rgb, vTrimB.rgb, hn) * (0.02 * glassy);
#endif
#endif
  vec3 col = mix(wall, glass, mask) + glow * (mask * amount);
#ifdef FEAT_BLD_REVEAL
#ifndef MIRROR
  // The reveal: a narrow rim round each window that catches its light.
  vec2 rim = min(vec2(0.13) / cell, m0);
  float outer = pulse(g.x - m0.x + rim.x, duty.x + 2.0 * rim.x, gf.x) * pulse(g.y - m0.y + rim.y, duty.y + 2.0 * rim.y, gf.y);
  col += max(outer - mask, 0.0) * (wall * 1.2 + mix(mean, pane, dd) * (amount * 0.32));
#endif
#endif

  // ---- sign panel and shop front replace the windows where they sit
  float clear = 1.0, cover;
  if (vPanel.z > 0.0) {
    vec3 signCol = panel(uv, fw, cover);
    col = mix(col, signCol, cover);
    clear *= 1.0 - cover;
  }
  // Not above the shop band, where its cover is 0 (one pixel of margin keeps the antialiased top
  // edge; review round 8). No derivative is taken after this branch: fw comes from main().
  if (vShop.x > 0.0 && uv.y < vShop.x + fw.y) {
    vec3 front = shop(uv, fw, vt, cover);
    col = mix(col, front, cover);
    clear *= 1.0 - cover;
  }

  // ---- neon structure
  float tw = vDeco.z;
  float gain = vDeco.w * uLevel.z;
  float eu = min(uv.x, W - uv.x);
  float et = H - uv.y;
  float corner = 1.0 - isRound;
  col += vTrimA.rgb * (max(tube(et - tw, tw, fw.y), corner * tube(eu - tw, tw, fw.x)) * gain + 0.05 * (exp(-et * 0.7) + corner * exp(-eu * 0.7)));
  if (vShop.x > 0.0) {
    // A cornice tube along the top of the shops, and the signs washing the wall above them.
    col += vTrimB.rgb * (tube(uv.y - vShop.x, 0.09, fw.y) * 0.8 * gain + 0.04 * exp(-max(uv.y - vShop.x, 0.0) / 4.0) * step(vShop.x, uv.y));
  }
  if (vDeco.x > 0.0) {
    // Light bands every so many floors, not on the base line or the roof line.
    float s = vDeco.x;
    float d = (fract(uv.y / s + 0.5) - 0.5) * s;
    col += vTrimB.rgb * ((line(d, vC2.w < 0.5 ? 0.18 : 0.42, fw.y) * detail(s, fw.y * 4.0) * 0.75 * gain + 0.04 * exp(-abs(d) * 0.8)) * step(0.5 * s, uv.y) * step(0.5 * s, et) * clear);
  }
  if (vDeco.y > 0.0) {
    // Fins: thin vertical tubes on the mullion lines.
    float s = vDeco.y;
    col += (fract(vC2.w * 3.0) < 0.5 ? vTrimA.rgb : vTrimB.rgb) * (line((fract(uv.x / s + 0.5) - 0.5) * s, 0.1, fw.x) * detail(s, fw.x * 4.0) * step(0.5 * s, uv.x) * step(0.5 * s, W - uv.x) * clear * 0.7 * gain);
  }
  if (isStyle(7.0)) {
    // The spine: a wide band of light up the middle of every face, with dashes climbing it.
    float sx = abs(uv.x - 0.5 * W);
    float sw = max(2.5, 0.04 * W);
    col = mix(col, vTrimB.rgb * (1.35 * (0.4 + 0.6 * pulse(yAbs / 26.0 - uTime.x * 0.3, 0.5, fw.y / 26.0)) * uLevel.z), (1.0 - smoothstep(sw - fw.x, sw + fw.x, sx)) * clear);
    col += vTrimA.rgb * (tube(sx - sw - 1.6, 0.35, fw.x) * clear * gain);
    // Every tier ends in a broad band of light under its parapet.
    col += mix(vTrimA.rgb, vec3(1.3), 0.3) * (line(et - 5.0, 1.5, fw.y) * 0.85 * gain);
  }
  return col;
}

void main() {
  vec3 p = vPu.xyz;
  vec2 raw = vec2(vPu.w, vNv.w);
  vec2 fw = max(fwidth(raw), vec2(1e-4));
  // Under MSAA a silhouette pixel is shaded outside its triangle: clamp the face coordinate.
  vec2 uv = clamp(raw, vec2(0.0), vFace.xy);
  vec3 v = p - vec3(0.0, uCam.y, 0.0);
  vec3 col;
  if (vFace.z > 3.5) col = roof(uv, fw);
  else if (isStyle(5.0)) col = crown(uv, fw);
  else if (isStyle(6.0)) col = spire(uv, fw);
  else col = facade(uv, fw, v / max(length(v), 1e-3), normalize(vNv.xyz));
  // A last guard: one runaway pixel would be smeared over the whole frame by the bloom.
  O = vec4(fog(clamp(col, vec3(0.0), vec3(12.0)), p), 1.0);
}

#else
out vec4 vPu;
out vec4 vNv;
flat out vec4 vFace, vSeed, vGrid, vLit, vDeco, vPanel, vPanelK, vShop, vC1, vC2, vTrimA, vTrimB;

void main() {
  vec4 b0 = rec(0), b1 = rec(1), b2 = rec(2), b3 = rec(3), b4 = rec(4), b5 = rec(5);
  vec2 d = wrap(b0.xz);
  vec2 q = quad() * 0.5 + 0.5;
  int vid = gl_VertexID;
  int slot = vid / 6;
  vec3 corner01, n = vec3(0.0, 1.0, 0.0);
  vec2 uv;
  float faceId = 4.0;
  float W = b1.x, H = b1.z;
  if (bit(b0.w, 4.0) > 0.5) {
    // A round tower: the cap as a fan of 28, then wall segments starting 8 before the one facing
    // the camera, so the first 16 are every segment that can face it.
    float col;
    float radius = 0.5;
    if (vid < 84) {
      int k = vid % 3;
      col = float(vid / 3 + (k == 1 ? 1 : 0));
      radius = k == 0 ? 0.0 : 0.5;
      q.y = 1.0;
    } else {
      col = mod(floor(atan(-d.y, -d.x) / TAU * 28.0 + 0.5) - 8.0 + float((vid - 84) / 6), 28.0) + 1.0 - q.x;
    }
    float a = col / 28.0 * TAU;
    n = vec3(cos(a), 0.0, sin(a));
    corner01 = vec3(n.x * radius, q.y, n.z * radius);
    uv = (corner01.xz + 0.5) * b1.xz;
    if (vid >= 84) {
      faceId = 0.0;
      W = PI * b1.x;
      H = b1.y;
      uv = vec2((1.0 - col / 28.0) * W, q.y * H);
    } else n = vec3(0.0, 1.0, 0.0);
  } else if (slot == 2) {
    // The top, counter-clockwise from above; u along x, v along z as in the original.
    corner01 = vec3(q.y - 0.5, 1.0, q.x - 0.5);
    uv = q.yx * b1.xz;
  } else {
    // A side face towards the camera (slots 3 and 4, drawn only by the DEV proof, face away).
    bool alongX = slot == 0 || slot == 3;
    float s = (alongX ? -sign(d.x + 1e-6) : -sign(d.y + 1e-6)) * (slot > 2 ? -1.0 : 1.0);
    n = alongX ? vec3(s, 0.0, 0.0) : vec3(0.0, 0.0, s);
    faceId = (alongX ? 0.0 : 2.0) + (s > 0.0 ? 0.0 : 1.0);
    corner01 = 0.5 * n + (q.x - 0.5) * vec3(n.z, 0.0, -n.x);
    corner01.y = q.y;
    W = alongX ? b1.z : b1.x;
    H = b1.y;
    uv = q * vec2(W, H);
  }
  vec3 p = place(b0.xyz, corner01 * b1.xyz);
  gl_Position = project(p);
  vPu = vec4(p, uv.x);
  vNv = vec4(n, uv.y);

  int fb = 6 + 3 * int(faceId > 3.5 ? 0.0 : faceId);
  vec4 f0 = rec(fb), f1 = rec(fb + 1), f2 = rec(fb + 2);
  float fq = b2.x * 8.0 + faceId;
  float kind = mod(f2.x, 32.0);
  vFace = vec4(W, H, faceId, b0.w);
  vSeed = vec4(fq, b2.y, b1.w, b0.y);
  vGrid = vec4(f0.x, b3.xyz);
  vLit = vec4(b4.x, f0.y, b4.yz);
  vDeco = vec4(b4.w, f0.z, b5.xy);
  vPanel = f1;
  vPanelK = vec4(kind, f2.yz, kind > 15.5 ? b2.y : fq);
  vShop = vec4(b3.w, f0.w, fq, f2.w);
  // Window colours: warm + A, cool + B, A + B, or an A-warm mix + cool.
  vec3 cA = pal(b5.z), cB = pal(b5.w);
  vec3 wA = even(cA, 0.5) * 0.7, wB = even(cB, 0.5) * 0.7;
  vec3 warm = vec3(1.0, 0.5, 0.15), cool = vec3(0.3, 0.82, 1.0) * 0.8;
  float pair = floor(b0.w / 16.0);
  vC1 = vec4(pair < 0.5 ? warm * 0.9 : pair < 1.5 ? cool : pair < 2.5 ? wA : mix(wA / 0.7, warm, 0.5) * 0.8, b2.z);
  vC2 = vec4(pair < 0.5 ? wA : pair < 1.5 ? wB : pair < 2.5 ? wB : cool, b2.w);
  vTrimA = vec4(even(cA, 0.75), mod(floor(f2.x / 32.0), 8.0));
  vTrimB = vec4(even(cB, 0.75), floor(f2.x / 256.0));
}
#endif
