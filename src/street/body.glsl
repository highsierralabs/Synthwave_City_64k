// Car bodies (plans/T07-street-life.md M4, M6; the original's CAR_VERT and CAR_FRAG): one 34-vertex
// mesh carrying three shapes per vertex (car, van, motorcycle with its rider; a bus is the van
// stretched), drawn indexed, opaque, both faces, main pass only. Dark paint with the sky on the
// roof and the block's neon sliding over the flanks; lamps painted on the ends; trim, bus windows,
// round wheels. Shrinks about its anchor over 240 to 320 m, where the far traffic takes over.
// Owner: T07.
#ifdef FS
in vec3 vP;
in vec3 vL;
flat in vec4 vInfo;    // class, kind, part, tile coordinate along the lane
flat in vec3 vDims;
flat in vec3 vRand;    // paint, lamp style, trim
flat in vec3 vR1;      // the car's hashes (car.glsl R1, R2)
flat in vec3 vR2;
flat in vec3 vTint;    // the block's neon

// A filled rectangle, antialiased; it dims rather than aliases when thinner than a pixel.
float rect(vec2 p, vec2 centre, vec2 halfSize, vec2 fw) {
  return line(p.x - centre.x, halfSize.x, fw.x) * line(p.y - centre.y, halfSize.y, fw.y);
}

void main() {
  // Flat shading from derivatives, taken before any branch.
  vec3 ddx = dFdx(vL), ddy = dFdy(vL);
  vec3 fw = abs(ddx) + abs(ddy);
  vec3 n = cross(ddx, ddy);
  float nl = length(n);
  vec3 an = nl > 1e-12 ? abs(n) / nl : vec3(0.0, 1.0, 0.0);

  // The car again, so car.glsl gives its colours here.
  R1 = vR1;
  R2 = vR2;
  KLASS = vInfo.x;
  KIND = vInfo.y;
  vec3 acc = accent();
  float klass = KLASS, kind = KIND, part = vInfo.z;
  float halfL = vDims.x, tall = vDims.y, halfW = vDims.z;
  float bike = step(2.5, klass), boxy = step(0.5, klass) - bike, bus = step(1.5, klass) - bike;
  vec3 q = vL;
  vec2 zy = q.zy, fzy = fw.zy;
  vec2 zyN = zy / vec2(halfW, tall), fzyN = fzy / vec2(halfW, tall);
  float floorY = bike > 0.5 ? 0.45 : klass < 0.5 ? 0.2 : 0.3 * (bus > 0.5 ? 1.48 : 1.0);

  float pr = vRand.x;
  vec3 paint = pr < 0.30 ? vec3(0.012, 0.010, 0.030) : pr < 0.48 ? vec3(0.085, 0.008, 0.020)
    : pr < 0.62 ? vec3(0.008, 0.045, 0.060) : pr < 0.76 ? vec3(0.045, 0.010, 0.085)
    : pr < 0.88 ? vec3(0.110, 0.110, 0.130) : vec3(0.120, 0.045, 0.008);
  if (kind > 1.5) paint = vec3(0.11, 0.11, 0.13);
  else if (kind > 0.5) paint = vec3(0.14, 0.095, 0.006);
  if (bus > 0.5) paint = vec3(0.02, 0.016, 0.04) + vTint * 0.035;

  // The street's neon slides over the flanks and the glass as the car passes it.
  float streak = smoothstep(0.5, 0.85, noise(vec2((vInfo.w + q.x) * 0.07, q.y * 1.7 + pr * 31.0)));
  float up = an.y;
  vec3 col = paint * (0.3 + 0.7 * up) + uSkyMid.rgb * 0.05 * up + vTint * streak * 0.16 * (1.0 - up);
  vec3 glow = vec3(0.0);
  float cut = 0.0;

  if (part < 0.5) {
    if (an.x > 0.9) {
      float m;
      if (q.x < 0.0) {
        // Tail lights: a bar, two blocks or a segmented bar on cars; bars on vans and buses.
        if (bike > 0.5) {
          m = rect(zy, vec2(0.0, 0.8), vec2(0.075, 0.05), fzy);
        } else if (klass < 0.5) {
          float bar = rect(zy, vec2(0.0, 0.66), vec2(0.84, 0.07), fzy);
          m = vRand.y < 0.4 ? bar : vRand.y < 0.7 ? rect(vec2(abs(q.z), q.y), vec2(0.6, 0.66), vec2(0.25, 0.08), fzy)
            : bar * (0.25 + 0.75 * pulse(q.z / 0.21 + 0.5, 0.7, fw.z / 0.21));
        } else {
          m = rect(vec2(abs(zyN.x), zyN.y), vec2(0.8, 0.36), vec2(0.11, 0.07), fzyN)
            + bus * rect(zyN, vec2(0.0, 0.52), vec2(0.5, 0.012), fzyN);
        }
        glow += tailColor() * m * 5.5;
      } else {
        // Headlights: two slots or a full-width light bar.
        if (bike > 0.5) {
          m = rect(zy, vec2(0.0, 0.8), vec2(0.09, 0.07), fzy);
        } else if (klass < 0.5) {
          m = fract(vRand.y * 7.0) < 0.3 ? rect(zy, vec2(0.0, 0.39), vec2(0.86, 0.03), fzy)
            : rect(vec2(abs(q.z), q.y), vec2(0.6, 0.39), vec2(0.24, 0.055), fzy);
        } else {
          m = rect(vec2(abs(zyN.x), zyN.y), vec2(0.68, 0.25), vec2(0.17, 0.035), fzyN);
        }
        glow += headColor() * m * 7.0;
      }
    } else if (an.z > 0.9) {
#ifdef FEAT_CAR_TRIM
      // Flanks: a lit skirt, and a route stripe on vans and buses.
      glow += acc * (line(q.y - floorY - 0.05, 0.03, fw.y) * (0.5 + glowAmount()) * 1.3
        + boxy * line(zyN.y - mix(0.4, 0.33, bus), mix(0.008, 0.014, bus), fzyN.y) * mix(1.2, 2.6, bus));
#endif
    } else if (q.y < floorY + 0.01) {
      col = vec3(0.004, 0.004, 0.008);
    }
  } else if (part < 1.5 && bike > 0.5) {
    // The rider: dark leathers, a helmet in the paint colour, a lit visor round its front.
    col = mix(vec3(0.012, 0.010, 0.022) * (0.4 + 0.6 * up), col, step(tall - 0.3, q.y));
    glow += acc * line(q.y - tall + 0.16, 0.035, fw.y) * step(-0.02, q.x) * (1.0 - up) * 3.0;
  } else if (part < 1.5) {
    float base = klass < 0.5 ? 0.7 : 1.18 * (bus > 0.5 ? 1.48 : 1.0);
    float t = clamp((q.y - base) / (tall - base), 0.0, 1.0);
    vec3 glass = vec3(0.006, 0.008, 0.02) + uSkyHorizon.rgb * 0.09 * t * t + vTint * streak * 0.22;
    if (up > 0.85) {
#ifdef FEAT_CAR_TRIM
      // Roof: an emergency light bar, a taxi sign, or a neon roof line on some cars.
      if (klass < 0.5) {
        glow += kind > 1.5 ? strobe() * rect(q.xz, vec2(-0.45, 0.0), vec2(0.1, 0.56), fw.xz) * 9.0
          : kind > 0.5 ? pal(4.0) * rect(q.xz, vec2(-0.45, 0.0), vec2(0.1, 0.3), fw.xz) * 3.0
          : acc * line(q.z, 0.045, fw.z) * step(0.45, vRand.z) * 2.2;
      } else {
        glow += acc * bus * line(abs(q.z) - halfW * 0.7, 0.04, fw.z) * 1.6;
      }
#endif
    } else if (klass < 0.5) {
      col = glass;
#ifdef FEAT_BUS_WINDOWS
    } else if (bus > 0.5) {
      if (an.z > 0.9) {
        // A lit saloon behind a row of windows.
        col = paint * 0.5;
        glow += mix(vec3(1.0, 0.74, 0.42), vec3(0.5, 0.9, 1.0), step(0.55, fract(R1.z * 3.0))) * line(zyN.y - 0.74, 0.115, fzyN.y)
          * pulse(q.x / 1.5 + 0.25, 0.86, fw.x / 1.5) * mix(0.7, 1.1, t);
      } else {
        col = glass;
        // The destination sign over the windscreen.
        glow += pal(3.0) * rect(zyN, vec2(0.0, 0.93), vec2(0.6, 0.028), fzyN) * 2.5 * step(0.0, q.x);
      }
    } else {
      // A van: a windscreen and a door window; the rest is panel.
      col = an.x > 0.3 && q.x > 0.0 ? glass : mix(col, glass, step(0.9, an.z) * rect(vec2(q.x, zyN.y), vec2(1.55, 0.76), vec2(0.5, 0.12), vec2(fw.x, fzyN.y)));
#else
    } else {
      col = an.x > 0.3 && q.x > 0.0 ? glass : col;
#endif
    }
  } else {
    col = vec3(0.004, 0.004, 0.008);
    if (an.z > 0.9) {
      // The axle is a box; cut its two outer faces down to round wheels (a pair of them on a bus).
      float sx = klass < 0.5 ? halfL / 2.25 : (bus > 0.5 ? 2.13 : 1.0);
      float sy = bus > 0.5 ? 1.48 : 1.0;
      float r0 = bike > 0.5 ? 0.33 : klass < 0.5 ? 0.34 : 0.36;
      float axle = bike > 0.5 ? (q.x > 0.0 ? 0.72 : -0.7) : (klass < 0.5 ? (q.x > 0.0 ? 1.42 : -1.38) : (q.x > 0.0 ? 1.75 : -1.75)) * sx;
      float radius = r0 * sy;
      float r = length(vec2(max(abs(q.x - axle) - max(r0 * sx - radius, 0.0), 0.0), q.y - radius));
      cut = step(radius, r);
      // A dull hub, and on a few cars a lit ring.
      col += paint * 0.35 * (1.0 - step(0.55 * radius, r));
#ifdef FEAT_WHEEL_RING
      glow += acc * line(r - 0.68 * radius, 0.03, max(fw.x, fw.y)) * step(0.8, vRand.z) * (1.0 - boxy) * 2.0;
#endif
    }
  }

  // Every derivative was taken above, so discarding here cannot outline anything.
  if (cut > 0.5) discard;
  O = vec4(fog(col + glow * uLevel.z, vP), 1.0);
}
#else
layout(location = 1) in vec4 A;  // the car: xyz, w part (0 body, 1 cabin or rider, 2 wheels)
layout(location = 2) in vec3 B;  // the van
layout(location = 3) in vec3 C;  // the motorcycle
out vec3 vP;
out vec3 vL;
flat out vec4 vInfo;
flat out vec3 vDims;
flat out vec3 vRand;
flat out vec3 vR1;
flat out vec3 vR2;
flat out vec3 vTint;
void main() {
  nearCar();
  vec3 shape = KLASS > 2.5 ? C : KLASS < 0.5 ? A.xyz * vec3(DIMS.x / 2.25, 1.0, 1.0) : B * (KLASS > 1.5 ? vec3(2.13, 1.48, 1.24) : vec3(1.0));
  vec3 p = place(ANCHOR, turn(shape * (1.0 - smoothstep(240.0, 320.0, DIST)) * SHOW));
  vP = p;
  vL = shape;
  vInfo = vec4(KLASS, KIND, A.w, ALONG);
  vDims = DIMS;
  vRand = hash33(vec3(LANEID, IDX, 3.0));
  vR1 = R1;
  vR2 = R2;
  vTint = pal(cellData(cellOf(ANCHOR.xz)).g);
  gl_Position = project(p);
}
#endif
