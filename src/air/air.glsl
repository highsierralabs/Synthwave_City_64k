// Air traffic (plans/T08-air-traffic.md): craft in the sky lanes, their lights and trails, the six
// hero ships. One source, five programs (src/air/index.ts):
//   HULL           craft hulls: 162 corners a craft (the shape's corners from the records)
//   (none)         craft lights: 3 sprites (engine pair, headlamp, strobe and belly beacon) and a
//                  trail of 3 segments; MIRROR keeps the engine pair and the trail
//   HERO HULL      hero hulls: 996 corners a ship
//   HERO           hero lights: 40 quads a ship (sprites, plumes, the searchlight cone and pool)
// The craft set's list holds one entry per 4 slots of a lane: lane + 256 (slot / 4 + 64). Slot k is
// the craft (floor(fract(camAlong / TILE - u) n) + k) mod n of the lane, u its moving phase; a craft
// is drawn only at the slot that matches its position (within 0.9 spacing), so it is never drawn
// twice, culled or whole. Record layouts: src/air/pack.ts. Light levels: hulls under 0.15 with
// neon details, trails about 2 at the head, cores up to 6 (architecture.md 3.7).

#ifdef FS
// ---- fragment ----------------------------------------------------------------------------------
#ifdef HULL
in vec3 vP;          // render space
in vec3 vL;          // hull-local metres
flat in vec4 vK;     // seed, shape (0 car, 1 hauler, 2 drone; 3 + hero type), engine colour, accent colour
flat in vec3 vR;     // right, up, forward
flat in vec3 vU;
flat in vec3 vF;
flat in float vPart; // 0 body, 1 glass, 2 engine, 3 cargo, 4 fin, 5 light bar, 6 lamp

// Antialiased box: 1 inside |p - c| < h. fw is clamped as line() clamps it: a caller passing one
// component of fwidth gets 0 on a face where that coordinate is constant (review round 8).
float box(vec2 p, vec2 c, vec2 h, float fw) {
  fw = max(fw, 1e-5);
  vec2 d = abs(p - c) - h;
  return 1.0 - smoothstep(-fw, fw, max(d.x, d.y));
}
// A grid of windows, each lit or dark by hash; fades to its average when a cell is under two pixels.
float windows(vec2 uv, vec2 cell, vec2 fill, float seed, float litPart, vec2 fw) {
  vec2 g = uv / cell, f = fract(g), e = max(fw / cell, 1e-4), lo = 0.5 - 0.5 * fill;
  vec2 m = smoothstep(lo - e, lo + e, f) * (1.0 - smoothstep(1.0 - lo - e, 1.0 - lo + e, f));
  return mix(litPart * fill.x * fill.y, step(1.0 - litPart, hash21(floor(g) + seed)) * m.x * m.y, detail(min(cell.x, cell.y), max(fw.x, fw.y)));
}
// Two quick flashes at the start of a cycle of phase 0..1.
float flash(float ph) { return step(ph, 0.07) + step(0.15, ph) * step(ph, 0.22); }

#ifdef FEAT_AIRSHIP_SCREEN
// The airship's flank screen: a striped sun over a neon grid, and an equaliser driven by the beat.
// p: metres on the panel, x -50..50 (reading direction), y -8.5..12.5.
vec3 screen(vec2 p, float seed) {
  float v = (p.y + 8.5) / 21.0;
  vec3 c = mix(pal(0.0), pal(2.0), smoothstep(0.25, 1.0, v)) * mix(0.42, 0.1, v);
  vec2 sp = p - vec2(-24.0, 1.5);
  float cut = step(sp.y, 1.0) * step(fract((sp.y - uTime.x * 0.7) / 2.4), 0.36 - 0.03 * sp.y);
  c = mix(c, mix(pal(0.0), pal(4.0), smoothstep(-8.0, 7.0, sp.y)) * 2.1, (1.0 - smoothstep(8.4, 9.0, length(sp))) * (1.0 - cut));
  float below = step(p.y, -3.6);
  float depth = 1.0 / max((-3.6 - p.y) / 4.9 + 0.04, 0.04);
  float rows = step(fract(depth * 0.9 - uTime.x * 0.5), 0.3);
  float cols = step(abs(fract((p.x + 24.0) * depth * 0.035 + 0.5) - 0.5), 0.07 + 0.02 * depth);
  c = mix(c, pal(1.0) * 1.7, below * max(rows, cols) * step(p.x, -2.0)) * (1.0 - 0.75 * below * step(-2.0, p.x) * step(p.x, 0.0));
  float bar = floor((p.x - 2.0) / 3.0), beat = uBeat.y + seed * 64.0;
  float level = mix(hash21(vec2(bar, beat + 1.0)), hash21(vec2(bar, beat)), uTime.w) * (0.45 + 0.55 * uBeat.z) * 0.85 + 0.12;
  float on = step(2.0, p.x) * step(p.x, 47.0) * step(0.2, fract((p.x - 2.0) / 3.0));
  c = mix(c, mix(pal(1.0), pal(0.0), smoothstep(0.2, 0.8, v)) * 1.9, on * step(v, level));
  return mix(c, pal(7.0) * 2.4, on * step(abs(v - level - 0.035), 0.022));
}
#endif

void main() {
  // Derivatives first, before anything branches.
  vec3 n = cross(dFdx(vP), dFdy(vP));
  vec3 fl = fwidth(vL);
  float fwm = max(fl.x, max(fl.y, fl.z)) + 1e-4;
  vec3 L = vL;
  vec3 view = normalize(vP - vec3(0.0, uCam.y, 0.0));
  n /= max(length(n), 1e-20);
  n = dot(n, view) > 0.0 ? -n : n;
  vec3 nl = vec3(dot(n, vR), dot(n, vU), -dot(n, vF));
  float fres = pow(clamp(1.0 - abs(dot(n, view)), 0.0, 1.0), 3.0);
  // Unlit hull: deep indigo, a little sky from above, city glow from below, a fog-coloured rim.
  vec3 col = vec3(0.007, 0.006, 0.018)
    + mix(uFogWarm.rgb * 0.6 + uAmbient.rgb * 0.6, uSkyMid.rgb * 0.7 + uAmbient.rgb, smoothstep(-0.5, 0.7, n.y)) * 0.16
    + fres * fogColor(view) * 0.22 + pow(max(dot(n, uSun.xyz), 0.0), 2.0) * uSunBottom.rgb * 0.012;
  vec3 em = vec3(0.0);
  vec3 engine = pal(vK.z), accent = pal(vK.w), white = pal(7.0);
  vec3 cyan = pal(1.0), warm = mix(pal(3.0), pal(4.0), 0.55);
  float side = smoothstep(0.3, 0.65, abs(nl.x));
  float top = smoothstep(0.5, 0.8, nl.y);
  float under = smoothstep(0.45, 0.75, -nl.y);
  float rear = smoothstep(0.6, 0.9, nl.z);
  float front = smoothstep(0.25, 0.6, -nl.z);
  float upright = 1.0 - smoothstep(0.3, 0.6, abs(nl.y));
  float shape = vK.y, part = vPart, seed = floor(vK.x * 4096.0);
  // Engine exhausts: a hot disc on the back of each engine.
  vec4 ex = vec4[6](vec4(0.8, 0.0, 0.42, 0.15), vec4(2.95, 0.0, 0.42, 0.52), vec4(0.0), vec4(23.0, -5.0, 3.6, 3.6),
    vec4(28.25, -9.0, 2.9, 2.9), vec4(3.5, 0.0, 1.3, 1.2))[int(shape)];
  if (shape < 0.5 ? part < 0.5 : part > 1.5 && part < 2.5 && abs(shape - 2.0) > 0.5) {
    vec2 q = (vec2(abs(L.x), L.y) - ex.xy) / ex.zw;
    float g = shape > 2.5 ? 1.0 - smoothstep(0.25, 1.0, length(q)) : box(q, vec2(0.0), vec2(1.0), fwm / ex.w);
    em += (engine * mix(5.0, 6.0, step(2.5, shape)) + white * 1.5 * g) * g * rear;
  }
  if (shape < 0.5) {
    // ---- wedge car
#ifdef FEAT_HULL_DETAIL
    if (part < 0.5) {
      em += accent * 2.4 * line(L.y - mix(-0.27, -0.12, smoothstep(-4.0, 3.3, L.z)), 0.04, fl.y) * side * smoothstep(-3.9, -3.2, L.z);
      em += accent * (0.7 + 1.3 * pulse(L.z / 0.55 + uTime.x * 2.2, 0.5, fl.z / 0.55)) * box(vec2(abs(L.x), L.z), vec2(0.62, 0.7), vec2(0.2, 1.7), fwm) * under;
      em += accent * 1.3 * line(L.x, 0.025, fl.x) * top * (1.0 - smoothstep(-2.2, -1.9, L.z));
    } else if (part < 1.5) {
      // Canopy: dark glass with a glow inside, a bright roof rail and a centre spar.
      col = vec3(0.004, 0.006, 0.016) + fres * uSkyHorizon.rgb * 0.4;
      em += mix(accent, white, 0.2) * (0.05 + 0.2 * smoothstep(-1.9, 1.1, L.z)) * (1.0 - line(L.x, 0.045, fl.x));
      em += accent * 1.8 * line(L.z - 1.02, 0.05, fl.z) * (1.0 - rear);
    } else {
      em += engine * 1.6 * smoothstep(3.5, 3.58, L.z);
    }
#endif
  } else if (shape < 1.5) {
    // ---- hauler
#ifdef FEAT_HULL_DETAIL
    if (part < 0.5) {
      vec3 glass = mix(white, pal(4.0), 0.35) * (0.2 + 0.5 * (1.0 - smoothstep(0.4, 1.3, L.y)));
      em += glass * box(L.xy, vec2(0.0, 0.85), vec2(1.45, 0.42), fwm) * front * step(L.z, -6.6) * (1.0 - 0.8 * line(L.x, 0.05, fl.x));
      em += glass * box(L.zy, vec2(-5.7, 0.85), vec2(0.7, 0.4), fwm) * side;
      em += accent * (2.2 * line(L.y + 0.95, 0.05, fl.y) * side + 1.5 * box(vec2(abs(L.x), L.z), vec2(1.0, -6.6), vec2(0.35, 1.5), fwm) * under);
    } else if (part > 2.5) {
      // Container: ribs, a lit band of panels down each flank, marker lights on the rails, tail lights.
      col *= 1.0 - 0.55 * pulse(L.z / 1.31, 0.1, fl.z / 1.31) * side;
      col += accent * 0.02;
      em += accent * 0.7 * (0.55 + 0.45 * pulse(L.z / 0.36, 0.6, fl.z / 0.36)) * box(vec2(L.y, 0.0), vec2(0.45, 0.0), vec2(0.3, 1.0), fl.y) * side * pulse(L.z / 4.36 + 0.08, 0.86, fl.z / 4.36);
      float dots = 1.0 - smoothstep(0.08, 0.08 + max(fwm, 0.01), length(vec2((fract(L.z / 2.18) - 0.5) * 2.18, abs(L.y - 0.2) - 1.72)));
      em += pal(4.0) * 3.2 * mix(line(abs(L.y - 0.2) - 1.72, 0.05, fl.y) * 0.3, dots, detail(2.18, fl.z)) * side;
      em += accent * 1.3 * line(abs(L.x) - 1.7, 0.07, fl.x) * top;
      em += (pal(6.0) * 4.0 * box(vec2(abs(L.x), L.y), vec2(1.85, -1.3), vec2(0.28, 0.16), fwm) + accent * 1.6 * line(L.y - 1.85, 0.06, fl.y)) * rear;
      em += accent * (0.6 + 1.2 * pulse(L.z / 0.9 + uTime.x * 1.6, 0.5, fl.z / 0.9)) * box(vec2(abs(L.x), L.z), vec2(1.2, 1.8), vec2(0.45, 5.2), fwm) * under;
    } else {
      em += engine * 2.0 * line(L.z - 8.5, 0.07, fl.z) * (1.0 - rear);
    }
#endif
  } else if (shape < 2.5) {
    // ---- drone
#ifdef FEAT_HULL_DETAIL
    if (part < 0.5) {
      em += accent * 2.4 * (1.0 - smoothstep(-1.45, -1.0, L.z)) + engine * 1.6 * line(L.z - 0.3, 0.05, fl.z);
    } else {
      float rotor = length(vec2((abs(L.x) - 1.1) / 0.6, (L.z - 0.05) / 0.8));
      float flat_ = smoothstep(0.4, 0.7, abs(nl.y));
      em += (accent * 2.4 * line(rotor - 0.6, 0.1, fwidth(rotor)) + engine * 0.5 * (1.0 - smoothstep(0.0, 0.6, rotor))) * flat_;
    }
#endif
  } else if (shape < 3.5) {
    // ================= freighter
    if (part < 0.5) {
      // Rows of portholes along the hull, a neon gunwale, running strips under the keel.
      float lit = windows(vec2(L.z, L.y + 11.0), vec2(3.4, 3.6), vec2(0.5, 0.3), seed, 0.6, fl.zy);
      vec3 pane = mix(warm, cyan, step(0.85, hash11(floor(L.z / 3.4) + seed)));
      em += pane * 1.25 * lit * box(L.zy, vec2(6.0, -5.2), vec2(84.0, 5.4), fwm) * step(L.y, -3.0) * side;
      em += pal(0.0) * 2.6 * line(L.y - 3.6, 0.28, fl.y) * upright * (1.0 - front) * (1.0 - rear);
      em += cyan * 1.2 * line(L.y + 2.0, 0.14, fl.y) * side;
      em += (cyan * 2.0 * line(abs(L.x) - 7.5, 0.4, fl.x) * pulse(L.z / 9.0 - uTime.x * 0.3, 0.55, fl.z / 9.0) + pal(2.0) * 0.22) * under;
      em += pal(4.0) * (1.2 * line(abs(L.x) - 16.6, 0.22, fl.x) + 0.8 * pulse(L.z / 17.5 + 0.02, 0.05, fl.z / 17.5) * step(abs(L.x), 16.6)) * top;
    } else if (part > 2.5 && part < 3.5) {
#ifdef FEAT_HERO_DETAIL
      // Containers: each stack its own colour, with lit bands, ribs and corner posts.
      float zi = (L.z + 64.0) / 17.5, block = floor(zi), zb = (zi - block) * 17.5;
      vec3 tint = pal(floor(hash11(block * 7.0 + seed) * 6.0)), tint2 = pal(floor(hash11(block * 7.0 + seed + 3.0) * 6.0));
      float ribs = pulse(zb / 2.0, 0.12, fl.z / 2.0);
      col = col * (1.0 - 0.5 * ribs * side) + tint * 0.035;
      em += tint * 1.9 * line(min(zb, 16.0 - zb) - 0.35, 0.2, fl.z) * upright;
      em += tint * 0.8 * box(vec2(L.y, 0.0), vec2(9.2, 0.0), vec2(1.3, 1.0), fl.y) * side * (1.0 - ribs);
      em += tint2 * 1.6 * line(L.y - 6.2, 0.16, fl.y) * upright;
      em += (tint * 1.5 * line(abs(L.x) - 12.5, 0.25, fl.x) + tint2 * 1.2 * line(abs(zb - 8.0) - 6.6, 0.25, fl.z) * step(abs(L.x), 12.5)) * top;
#endif
    } else if (part > 0.5 && part < 1.5) {
      // Superstructure: a wall of lit windows, and the bridge's strip of glass on top.
      float bridge = step(22.0, L.y);
      vec2 uv = vec2(mix(L.x, L.z, side), L.y), fw2 = vec2(mix(fl.x, fl.z, side), fl.y);
      em += mix(warm, white, 0.3) * 1.4 * windows(uv + vec2(0.0, -5.4), vec2(2.4, 2.75), vec2(0.6, 0.45), seed + 11.0, 0.72, fw2) * upright * (1.0 - bridge);
      em += (cyan * 2.6 * box(vec2(L.y, 0.0), vec2(24.9, 0.0), vec2(1.25, 1.0), fl.y) * pulse(uv.x / 2.2, 0.9, fw2.x / 2.2) * upright
        + pal(0.0) * 2.0 * line(L.y - 27.2, 0.14, fl.y) * upright + cyan * 1.2 * line(length(L.xz - vec2(0.0, 53.5)) - 5.0, 0.3, fwm) * top) * bridge;
    } else if (part > 1.5 && part < 2.5) {
      em += pal(3.0) * 1.8 * pulse(L.z / 7.0, 0.12, fl.z / 7.0) * (1.0 - rear);
    } else {
#ifdef FEAT_HERO_DETAIL
      em += pal(6.0) * 2.0 * pulse(L.y / 4.0, 0.2, fl.y / 4.0) * step(20.0, L.y) + cyan * 1.6 * under * step(L.y, -10.0);
#endif
    }
  } else if (shape < 4.5) {
    // ================= airship
    if (part < 0.5) {
#ifdef FEAT_AIRSHIP_SCREEN
      // The flank screens: LED cells sampled at their centres, round dots up close.
      vec2 pp = vec2(L.z * sign(L.x), L.y);
      vec2 cf = fract(pp / 0.75) - 0.5;
      em += screen((floor(pp / 0.75) + 0.5) * 0.75, vK.x) * mix(0.55, (1.0 - smoothstep(0.3, 0.46, length(cf))) * 1.25, detail(0.75, fwm))
        * box(pp, vec2(0.0, 2.0), vec2(50.0, 10.5), fwm) * side;
      em += cyan * 2.4 * line(max(abs(pp.x) - 50.6, abs(pp.y - 2.0) - 11.1), 0.22, fwm) * side;
#endif
      // Envelope: station rings, a glowing nose, a magenta belt, and the belly that breathes.
      em += pal(2.0) * 1.8 * (line(abs(L.z) - 66.0, 0.3, fl.z) + line(abs(L.z) - 80.0, 0.25, fl.z));
      em += cyan * 1.5 * (1.0 - smoothstep(-90.0, -84.5, L.z));
      em += pal(0.0) * 1.6 * line(L.y - 16.5, 0.22, fl.y) * step(abs(L.z), 62.0) * (1.0 - top);
      em += mix(pal(0.0), cyan, 0.5 + 0.5 * sin(L.z * 0.045 + uTime.x * 0.4))
        * (0.5 + 0.35 * uTime.w + 0.9 * pulse(L.z / 7.0 - uTime.x * 0.22, 0.5, fl.z / 7.0) * line(abs(L.x) - 9.0, 1.1, fl.x))
        * under * (1.0 - smoothstep(48.0, 64.0, abs(L.z + 4.0)));
    } else if (part < 1.5) {
      vec2 uv = vec2(mix(L.x, L.z, side), L.y), fw2 = vec2(mix(fl.x, fl.z, side), fl.y);
      em += mix(warm, white, 0.25) * 1.5 * box(vec2(L.y, 0.0), vec2(-27.2, 0.0), vec2(1.7, 1.0), fl.y) * pulse(uv.x / 2.4, 0.84, fw2.x / 2.4) * upright;
      // Underside: a lit landing grid.
      em += pal(4.0) * (0.12 + 1.5 * max(line(abs(L.x) - 3.2, 0.25, fl.x), pulse((L.z + 28.0) / 6.0, 0.1, fl.z / 6.0))) * under;
    } else if (part < 2.5) {
      em += pal(2.0) * 1.6 * line(L.z - 24.0, 0.25, fl.z) * (1.0 - rear);
    } else {
#ifdef FEAT_HERO_DETAIL
      // Fins: chevron stripes and a lit trailing edge.
      em += pal(0.0) * 0.9 * pulse((L.z - abs(L.x + L.y) * 0.5) / 6.0, 0.3, (fl.z + 0.5 * (fl.x + fl.y)) / 6.0) * step(64.0, L.z);
      em += pal(6.0) * 2.6 * smoothstep(89.0, 89.8, L.z);
#endif
    }
  } else {
    // ================= patrol craft
    float ph = fract(uTime.x * 1.5 + vK.x);
    vec3 blue = mix(cyan, pal(2.0), 0.62);
    vec3 bar = L.x < 0.0 ? pal(6.0) * mix(0.5, 0.06 + flash(ph), uLook.z) : blue * mix(0.5, 0.06 + flash(fract(ph + 0.5)), uLook.z);
    if (part < 0.5) {
      // Livery: a chequered band along each flank, hood lines, hover pads.
      em += mix(blue * 0.9, white * 0.75, pulse(L.z / 5.0, 0.5, fl.z / 5.0)) * box(vec2(L.y, 0.0), vec2(-1.05, 0.0), vec2(0.55, 1.0), fl.y) * step(-24.0, L.z) * side;
      em += blue * 2.2 * line(L.y + 0.28, 0.07, fl.y) * side;
      em += cyan * 1.6 * line(abs(L.x) - 1.5, 0.1, fl.x) * top * step(-3.0, L.z);
      em += (blue * 1.9 * box(vec2(abs(L.x), L.z), vec2(3.3, 9.0), vec2(1.0, 11.0), fwm) + white * 0.6 * box(L.xz, vec2(0.0, -20.0), vec2(1.0, 4.0), fwm)) * under;
    } else if (part < 1.5) {
      col = vec3(0.005, 0.008, 0.02) + fres * uSkyHorizon.rgb * 0.25;
      em += cyan * (0.2 + 0.5 * smoothstep(1.5, 3.6, L.y));
    } else if (part > 3.5 && part < 4.5) {
#ifdef FEAT_HERO_DETAIL
      // Wings: a lit strip near the tip; fins: one red, one blue, flashing.
      float fin = step(1.0, L.y);
      em += cyan * 1.8 * line(abs(L.x) - 11.9, 0.14, fl.x) * (1.0 - fin) * (1.0 - smoothstep(0.3, 0.6, abs(nl.x)));
      em += (bar * 1.8 * smoothstep(6.6, 7.2, L.y) + white * 0.5 * line(L.y - 5.0, 0.12, fl.y)) * fin;
#endif
    } else if (part > 4.5 && part < 5.5) {
      em += bar * 4.5;
    } else if (part > 5.5) {
      em += white * 5.0 * under + cyan * 0.8;
    }
  }
  col += em * uLevel.z;
  O = vec4(max(fog(col, vP), 0.0), 1.0);
}
#else
centroid in vec2 vUv;   // sprite: position from the sprite's centre in units of its half-size; ribbon: across -1..1, along 0..1
flat in vec2 vE;        // sprite: offset of core A (core B is at -vE)
centroid in vec3 vA;    // colour A (sprite core A, or the ribbon's), intensity, fog and fade applied
flat in vec3 vB;        // colour B (sprite core B)
centroid in vec4 vS;    // sprite: core radius, streak, aspect, gain. ribbon: line offset, line width, seed, length
flat in float vKind;    // 0 sprite, 1 ribbon, 2 cone, 3 pool

// One glow core at offset d: Gaussian core, (1 - r)^3 halo, the anamorphic streak of an 80s lens.
vec3 core(vec2 d, vec3 c, float streak) {
  float r = length(d), rc = max(vS.x, 0.05);
  float k = exp(-r * r / (rc * rc)) * vS.w;
  float s = streak * exp(-abs(d.y) / (rc * 0.3)) * pow(max(1.0 - abs(d.x) / vS.z, 0.0), 2.0) * min(vS.w * 2.0, 1.0);
  return c * (k * 6.0 + pow(max(1.0 - r, 0.0), 3.0) * 0.45 + s * 1.2) + 1.5 * k * k * luma(c);
}

void main() {
  vec2 uv = vUv;
  vec3 col;
  float a = clamp(uv.y, 0.0, 1.0);
  if (vKind < 0.5) {
    col = core(uv - vE, vA, vS.y) + core(uv + vE, vB, 0.0);
  } else if (vKind < 1.5) {
    // Trail or plume: two hot exhaust lines inside a soft glow, fading to the tip, flickering.
    uv.x = clamp(uv.x, -1.0, 1.0);
    float sigma = max(vS.y, 0.02);
    float d1 = (uv.x - vS.x) / sigma, d2 = (uv.x + vS.x) / sigma;
    float glow = 1.0 - uv.x * uv.x;
    float prof = exp(-d1 * d1) + exp(-d2 * d2) + 0.16 * glow * glow;
    float fade = pow(max(1.0 - a, 0.0), 1.6) * smoothstep(0.0, 0.03, a);
    float flick = 0.8 + 0.2 * noise(vec2(a * vS.w * 0.3 - uTime.x * 7.0, floor(vS.z * 4096.0 + 0.5)));
    col = vA * prof * fade * flick * (1.0 + 0.4 * exp(-a * 30.0));
  } else if (vKind < 2.5) {
    // Searchlight cone.
    float across = 1.0 - uv.x * uv.x;
    float shimmer = 0.75 + 0.25 * noise(vec2(a * vS.w * 0.08 - uTime.x * 0.7, uv.x * 1.5 + vS.z * 40.0));
    col = vA * across * across * mix(1.0, 0.16, smoothstep(0.0, 1.0, a)) * smoothstep(0.0, 0.01, a) * (1.0 - smoothstep(0.985, 1.0, a)) * shimmer;
  } else {
    // Its pool on the road.
    float r = length(uv);
    col = vA * ((1.0 - smoothstep(0.5, 1.0, r)) * 0.8 + 0.6 * exp(-r * r * 9.0));
  }
  O = vec4(max(col, 0.0), 1.0);
}
#endif

#else
// ---- vertex ------------------------------------------------------------------------------------
// Trail segments a craft: 4 cross-sections curving with the past weave near, 2 (straight) in the FAR
// program and without FEAT_SWAY; and the smallest a light is drawn, pixels.

// Plain #ifdef only: the build decides FEAT_ lines alone, and `#if defined(FEAT_X)` is never true.
#ifdef FEAT_SWAY
#ifdef FAR
#define TRAIL 1
#else
#define TRAIL 3
#endif
#else
#define TRAIL 1
#endif
#ifdef HERO
#define MINPX 2.4
#else
#define MINPX 2.2
#endif
vec4 c0, c1, c2, c3;    // the craft's record (hero: route, run, bob)
vec3 anchor;            // tile position of its centre
vec3 rgt, upv, fwd;     // its frame
float dead;             // 1: not drawn here
float speed;

// Sideways and vertical sway `back` seconds ago: whole cycles per loop, so the loop seam is seamless.
vec2 sway(float back) {
  return vec2(c1.z * sin(TAU * (laps(c1.w) - c1.w * back / LOOP + c3.x)),
              c2.x * sin(TAU * (laps(c2.y) - c2.y * back / LOOP + c3.x * 7.0)));
}

// Hull-local (x right, y up, z back) to an offset from the anchor.
vec3 world(vec3 l) { return rgt * l.x + upv * l.y - fwd * l.z; }

vec3 cam() { return vec3(0.0, uCam.y, 0.0); }

#ifdef HERO
// The hero ship of this instance: one record of 4 texels, closed form in the loop.
void ship() {
  int id = int(ID);
  c0 = recAt(id, 0);
  c1 = recAt(id, 1);
  c2 = recAt(id, 2);
  vec3 ln = vec3(1.0 - c0.z, 0.0, c0.z);
  anchor = ln * lap(c0.w * c1.x, c1.y) * TILE + ln.zyx * c0.x
    + vec3(0.0, c0.y + c2.x * sin(TAU * (laps(c2.y) + c1.z)), 0.0);
  fwd = ln * c0.w;
  upv = vec3(0.0, 1.0, 0.0);
  rgt = cross(fwd, upv);
  dead = 0.0;
}
// The patrol craft's searchlight: a slow swing ahead and astern, a smaller one side to side.
vec3 searchDir() {
  return normalize(fwd * (0.2 + 0.36 * sin(TAU * (laps(372.0) + c1.z))) + rgt * (0.035 * sin(TAU * (laps(585.0) + c1.z * 3.0))) - upv);
}
#else
// The craft of this instance (list entry and gl_InstanceID), its motion and its frame.
void craft() {
  int e = int(ID), l = e & 255;
  float k = float(((e >> 8) - 64) * 4 + gl_InstanceID % 4);
  vec4 l0 = recAt(l, 0), l1 = recAt(l, 1);
  float s = TILE / l1.z;
  float camAlong = l0.z > 0.5 ? uCam.z : uCam.x;
  int id = int(l1.w + mod(floor(fract(camAlong / TILE - lap(l0.w * l1.x, l1.y)) * l1.z) + k, l1.z));
  c0 = recAt(id, 0);
  c1 = recAt(id, 1);
  c2 = recAt(id, 2);
  c3 = recAt(id, 3);
  vec3 ln = vec3(1.0 - c0.z, 0.0, c0.z);
  float along = lap(c0.w * c1.x, c1.y) * TILE;
  float x = along - camAlong;
  dead = step(0.9 * s, abs(x - TILE * floor(x / TILE + 0.5) - k * s));
  speed = c1.x * (TILE / LOOP);
  upv = vec3(0.0, 1.0, 0.0);
#ifdef FEAT_SWAY
  // Heading follows the velocity (lane speed, weave and bob), and the craft banks into its weave;
  // velocity and acceleration as differences over a quarter second.
  vec2 s0 = sway(0.0), s1 = sway(0.25), acc = (s0 - 2.0 * s1 + sway(0.5)) * 16.0;
  fwd = normalize(ln * (c0.w * speed) + ln.zyx * (s0.x - s1.x) * 4.0 + upv * (s0.y - s1.y) * 4.0);
  vec3 r = normalize(cross(fwd, upv)), u = cross(r, fwd);
  float roll = clamp(dot(ln.zyx, r) * acc.x * 0.4, -0.5, 0.5);
  rgt = r * cos(roll) - u * sin(roll);
  upv = u * cos(roll) + r * sin(roll);
#else
  vec2 s0 = vec2(0.0);
  fwd = ln * c0.w;
  rgt = cross(fwd, upv);
#endif
  anchor = ln * along + ln.zyx * (c0.x + s0.x) + vec3(0.0, c0.y + s0.y, 0.0);
}
#endif

#ifdef HULL
out vec3 vP;
out vec3 vL;
flat out vec4 vK;
flat out vec3 vR;
flat out vec3 vU;
flat out vec3 vF;
flat out float vPart;
void main() {
#ifdef HERO
  ship();
  // Corners of the ship's type: texel 24 + type * 996 + vertex (pack.ts HERO_CORNER_REC).
  int t = 24 + int(c1.w) * 996 + gl_VertexID;
  float sc = 1.0;
  vK = vec4(c1.z, c1.w + 3.0, 3.0 - c1.w, 0.0);
#else
  craft();
  // Corners of the craft's shape: texel 640 + shape * 162 + vertex (pack.ts CORNER_REC).
  int t = 640 + int(c3.y) * 162 + gl_VertexID;
  // Hulls within 600 m, shrinking about their centre from 450 m; beyond, a craft is its lights.
  float sc = c2.w * (1.0 - smoothstep(450.0, 600.0, length(place(anchor, vec3(0.0)) - cam()))) * (1.0 - dead);
  vK = c3;
#endif
  vec4 v = recAt(t >> 2, t & 3);
  vP = place(anchor, world(v.xyz) * sc);
  vL = v.xyz;
  vPart = v.w;
  vR = rgt;
  vU = upv;
  vF = fwd;
  gl_Position = project(vP);
}
#else
centroid out vec2 vUv;
flat out vec2 vE;
centroid out vec3 vA;
flat out vec3 vB;
centroid out vec4 vS;
flat out float vKind;
// A glow sprite with two cores A and B (B may be dark), held at least 2.2 pixels across (heroes 2.4). size: the
// A glow sprite with two cores A and B (B may be dark), held at least minPixels across. size: the
// half-size of a core, metres; aspect widens the quad for the streak; level: intensity of A.
// Writes the vertex. The cores' gain falls with enlargement, so far lights stay points.
void glow(vec3 a, vec3 b, float size, vec3 colA, vec3 colB, float streak, float aspect, float fade) {
  vec3 centre = (a + b) * 0.5, e = (a - b) * 0.5;
  float drawn = minSize(centre, size, MINPX);
  float pixels = drawn / (length(centre - cam()) * uFade.z);
  float rc = max(0.16, 0.85 / pixels);
  float k = sqrt(size / drawn);
  vec2 ex = vec2(dot(e, uRight.xyz), dot(e, uUp.xyz)) / drawn;
  vec2 q = quad() * (vec2(aspect, 1.0) + abs(ex));
  vUv = q;
  vE = ex;
  vS = vec4(rc, streak, aspect, 0.0256 / (rc * rc) * k);
  float f = fade * (1.0 - fogAmount(centre)) * uLevel.z;
#ifndef HERO
  f *= mix(k, 1.0, 0.5);
#endif
  vA = colA * f;
  vB = colB * f;
  vKind = 0.0;
  gl_Position = size > 0.0 ? project(sprite(centre, q, drawn)) : vec4(0.0);
}

// A ribbon about `axis` through `pt` (render space), half-width w, `side` -1..1 across.
void ribbonAt(vec3 pt, vec3 axis, float side, float w) {
  gl_Position = project(ribbon(pt, axis, side, w));
}

void main() {
  vec2 qd = quad();
  int part = gl_VertexID / 6;
  vKind = 1.0;
  vE = vec2(0.0);
  vB = vec3(0.0);
#ifdef HERO
  ship();
  // Light `part` of the ship's type: texels 3012 + (type * 40 + part) * 2 (pack.ts).
  int t = 3012 + (int(c1.w) * 40 + part) * 2;
  vec4 l = recAt(t >> 2, t & 3), m = recAt((t + 1) >> 2, (t + 1) & 3);
  float seed = c1.z, mode = m.y, fade = farFade(wrap(anchor.xz));
  vec3 tint = mix(pal(floor(m.x)), pal(floor(m.x) + 1.0), fract(m.x));
  vec3 origin = world(l.xyz);
  vec3 centre = place(anchor, origin);
  float ahead = dot(normalize(cam() - centre), fwd);
  vUv = qd;
  vS = vec4(0.0, 0.5, seed, l.w);
  if (mode < 9.5) {
    float level = 2.6, streak = 0.5, aspect = 1.0;
    float ph = fract(uTime.x * 1.5 + seed + step(3.5, mode) * 0.5);
    float flash = step(ph, 0.07) + step(0.15, ph) * step(ph, 0.22);
    if (mode < 0.5) {
      // Steady: level 2.6.
    } else if (mode < 1.5) {
      ph = fract(uTime.x * 0.8 + m.z + seed);
      level = mix(1.5, 0.1 + 8.0 * (step(ph, 0.07) + step(0.15, ph) * step(ph, 0.22)), uLook.z);
      streak = 1.0; aspect = 2.0;
    } else if (mode < 2.5) {
      level = 0.5 + 3.2 * pow(max(0.5 + 0.5 * sin(TAU * (uTime.x * 0.45 - m.z + seed)), 0.0), 2.0);
    } else if (mode < 4.5) {
      level = mix(2.0, 0.15 + 9.0 * flash, uLook.z);
      streak = 1.0; aspect = 2.2;
    } else if (mode < 5.5) {
      level = 6.0 * mix(0.12, 1.0, smoothstep(-0.25, 0.5, -ahead)) * (0.9 + 0.1 * sin(uTime.x * 23.0 + seed * 90.0 + l.x));
    } else if (mode < 6.5) {
      level = 3.0 + 9.0 * pow(max(dot(normalize(cam() - centre), searchDir()), 0.0), 6.0);
      streak = 1.0; aspect = 2.4;
    } else if (mode > 6.5) {
      level = 4.0 * (mix(0.08, 0.8, smoothstep(-0.1, 0.6, ahead)) + 0.8 * pow(max(ahead, 0.0), 14.0));
      streak = 1.0; aspect = 2.4;
    }
    glow(centre, centre, l.w, tint * level / 6.0, vec3(0.0), streak, aspect, fade);
  } else if (mode < 11.5) {
#ifdef FEAT_PATROL_LIGHT
    // The searchlight: the cone from the lamp to the road, and the pool where it lands.
    vec3 dir = searchDir();
    float reach = (anchor.y + origin.y) / max(-dir.y, 0.2);
    vec3 c = mix(tint, pal(1.0), 0.25) * fade * uLevel.z;
    vS.w = reach;
    if (mode < 10.5) {
      float along = qd.y * 0.5 + 0.5;
      vec3 pt = place(anchor, origin + dir * (reach * along));
      vUv.y = along;
      vKind = 2.0;
      vA = c * 1.5 * (1.0 - fogAmount(pt));
      ribbonAt(pt, dir, qd.x, mix(1.1, 10.0, along));
    } else {
      vec3 g = anchor + origin + dir * reach;
      vec3 p = place(vec3(g.x, 0.0, g.z), vec3(qd.x * 11.0, 0.5, qd.y * 11.0));
      vKind = 3.0;
      vA = c * 1.3 * (1.0 - fogAmount(p));
      gl_Position = project(p);
    }
#else
    gl_Position = vec4(0.0);
#endif
  } else {
#ifdef FEAT_PLUMES
    // Exhaust plume, straight astern.
    float along = qd.y * 0.5 + 0.5;
    vec3 pt = place(anchor, origin - fwd * (l.w * along));
    vUv.y = along;
    vA = tint * 1.1 * fade * ribbonFacing(pt, fwd) * (1.0 - fogAmount(pt)) * uLevel.z;
    ribbonAt(pt, fwd, qd.x, l.w * mix(0.07, 0.025, along));
#else
    gl_Position = vec4(0.0);
#endif
  }
#else
  craft();
  int sh = int(c3.y);
  // Per shape (car, hauler, drone): engine half-separation, z, half-size, exhaust line half-width;
  // headlamp y, z, half-size, strobe and beacon half-size; strobe y, z, beacon y, z.
  vec4 en = vec4[3](vec4(0.8, 3.5, 1.9, 0.3), vec4(2.95, 9.4, 2.8, 0.5), vec4(1.1, 0.95, 1.0, 0.2))[sh];
  vec4 hd = vec4[3](vec4(-0.14, -4.1, 1.2, 0.9), vec4(-0.9, -9.15, 1.7, 1.2), vec4(-0.05, -1.65, 0.8, 0.6))[sh];
  vec4 sb = vec4[3](vec4(1.05, 0.7, -0.66, 0.6), vec4(2.35, -3.6, -1.95, 2.0), vec4(0.55, 0.0, 0.0, 0.0))[sh];
  float scale = c2.w, seed = c3.x;
  vec3 engine = pal(c3.z);
  float fade = farFade(wrap(anchor.xz)) * (1.0 - dead);
  vec3 eng = place(anchor, world(vec3(0.0, 0.0, en.y * scale)));
  float ahead = dot(normalize(cam() - eng), fwd);
  // Parts of 6 vertices: 0 the engine pair, 1 .. TRAIL the trail's segments, then the headlamp and
  // the strobe with the beacon (the mirror draws only the first 1 + TRAIL).
  if (part == 0) {
    // The engine pair: one sprite, two cores, brightest from behind, a faint flicker.
    vec3 e = world(vec3(en.x * scale, 0.0, 0.0));
    vec3 c = engine * mix(0.1, 1.0, smoothstep(-0.25, 0.5, -ahead)) * (0.88 + 0.12 * sin(uTime.x * 37.0 + seed * 420.0));
    glow(eng + e, eng - e, en.z * scale, c, c, 0.35, 1.0, fade);
  } else if (part > TRAIL + 1) {
    // Strobe on top (a white double flash, calmed by reduced motion) and the red belly beacon.
    float ph = fract(uTime.x * (0.7 + 0.5 * fract(seed * 5.0)) + seed * 31.0);
    float flash = step(ph, 0.06) + step(0.14, ph) * step(ph, 0.2);
    vec3 b = vec3(0.0);
#ifdef FEAT_BEACON
    b = pal(6.0) * (0.25 + 0.6 * (0.5 + 0.5 * sin(TAU * (uTime.x * 0.55 + seed * 17.0)))) * float(sh < 2);
#endif
    glow(place(anchor, world(vec3(0.0, sb.x, sb.y) * scale)), place(anchor, world(vec3(0.0, sb.z, sb.w) * scale)), hd.w * scale,
      pal(7.0) * mix(0.3, 0.05 + 1.5 * flash, uLook.z), b, 0.6, 1.0, fade);
  } else if (part > TRAIL) {
    // Headlamp: white, or tinted yellow or cyan, with a glint head-on.
    vec3 c = mix(pal(7.0), pal(fract(seed * 13.0) < 0.5 ? 4.0 : 1.0), 0.45 * step(0.4, fract(seed * 29.0)));
    vec3 h = place(anchor, world(vec3(0.0, hd.x, hd.y) * scale));
    glow(h, h, hd.z * scale, c * (mix(0.05, 0.6, smoothstep(-0.1, 0.6, ahead)) + 0.4 * pow(max(ahead, 0.0), 14.0)), vec3(0.0), 1.0, 2.4, fade);
  } else {
    // Trail: where the craft was, drawn back along the lane; it follows the weave and the bob.
    vec3 ln = vec3(1.0 - c0.z, 0.0, c0.z), axis = ln * c0.w;
#if TRAIL > 1
    float along = float[4](0.0, 0.14, 0.48, 1.0)[part - 1 + int(qd.y > 0.0)];
    // Straightened over 450 to 600 m, where the FAR program (one straight segment) takes over.
    vec2 past = (sway(along * c2.z / speed) - sway(0.0)) * (1.0 - smoothstep(450.0, 600.0, length(eng - cam())));
#else
    float along = qd.y * 0.5 + 0.5;
    vec2 past = vec2(0.0);
#endif
    vec3 pt = place(anchor, world(vec3(0.0, 0.0, en.y * scale)) + ln.zyx * past.x + vec3(0.0, past.y, 0.0) - axis * along * c2.z);
    vec3 across = cross(axis, cam() - pt);
    float sep = en.x * scale * abs(dot(across / max(length(across), 1e-4), rgt));
    float lw = en.w * scale;
    float taper = mix(1.0, 0.45, along);
    float hw = (sep + lw * 2.6) * taper;
    float mpp = 1.8 * length(pt - cam()) * uFade.z;
    float drawn = max(hw, mpp);
    float sigma = max(lw * taper / drawn, 0.42 * step(hw, mpp));
    vUv = vec2(qd.x, along);
    vS = vec4(sep * taper / drawn, sigma, seed, c2.z);
    // Wider on screen than it is: dimmed by the same factor; a thin far line lifted a little.
    float energy = min(max(lw * taper / (sigma * drawn), sqrt(hw / drawn)), 1.0) * (1.0 + 0.6 * smoothstep(250.0, 1100.0, length(pt - cam())));
    vA = engine * 2.2 * energy * fade * ribbonFacing(pt, axis) * (1.0 - fogAmount(pt)) * uLevel.z;
    ribbonAt(pt, axis, qd.x, drawn);
  }
#endif
}
#endif
#endif
