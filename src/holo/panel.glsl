// Advert panels (plans/T10-holograms.md M2, M3). Owner: T10. One source, two programs: the near one
// draws three quads a panel (18 vertices: the image, the projector lamp, the fan of light up to the
// image), the FAR one (beyond 300 m, and the mirror pass) draws 12, the image and the lamp. The part
// is gl_VertexID / 6. All of it is light, added (state ADD); fog only dims it. The original's
// src/layers/holograms/shaders.ts PANEL_VERT and PANEL_FRAG, with its uBeat.x as uTime.w, uGlow as
// uLevel.z and uMotion as uLook.z.
//
// Record (index.ts): 0 x, y, z, seed; 1 width, height, yaw, keep key; 2 ink A, ink B, wipe laps,
// wipe style; 3 ad A, ad B. The atlas holds inks, not colours: red ink A, green ink B, blue white-hot.
#ifdef FS
in vec2 vU;     // image: panel uv 0..1 (mirrored for a viewer behind); lamp: -1..1; fan: metres across, 0..1 up
in vec3 vP;
flat in vec4 vA;   // ink A, ink B, share of the panel showing ad B, wipe style
flat in vec4 vB;   // width, height, quantised seed, part
flat in vec4 vC;   // fit x, fit y, this side's brightness, lamp half-width
flat in vec4 vD;   // ad A, ad B, flicker, quantised seed

// Atlas rectangle of ad a (0..15 wide, 16..23 tall; atlas.ts adRect) pulled in by one unit of the
// 2048 space, as x, y, width, height in uv (v = 0 at the canvas top).
vec4 adRect(float a) {
  return ((a < 16.0 ? vec4(mod(a, 4.0) * 2.0, floor(a / 4.0), 2.0, 1.0) * 256.0 : vec4(a * 256.0 - 4096.0, 1024.0, 256.0, 512.0)) + vec4(1.0, 1.0, -2.0, -2.0)) / 2048.0;
}

void main() {
  float part = vB.w;
  vec3 view = vec3(0.0, uCam.y, 0.0) - vP;
  float dist = max(length(view), 1e-3);
  vec3 inkA = pal(vA.x), inkB = pal(vA.y);
  // Every derivative before anything branches.
  vec2 uv = vU;
  vec2 m = uv * vB.xy;
  vec2 fwm = max(fwidth(m), vec2(1e-5));
  vec2 cuv = (uv - 0.5) * vC.xy + 0.5;
  vec4 rect = adRect(vD.x);
  float graze = smoothstep(0.04, 0.32, abs(dot(view / dist, vec3(-sin(vB.z), 0.0, -cos(vB.z)))));
  // Flying through a panel is a wash of light, not a white-out.
  float near = mix(0.14, 1.0, smoothstep(3.0, 44.0, dist));
  vec3 col;
  if (part < 0.5) {
    float wipeEdge = 0.0;
#ifdef FEAT_HOLO_WIPE
    // ---- the wipe to the second ad, in one of four styles, with a torn bright edge
    float wc = vA.w < 0.5 ? uv.x : vA.w < 1.5 ? 1.0 - uv.y : vA.w < 2.5 ? 0.5 * (uv.x + uv.y) : abs(uv.x - 0.5) * 2.0;
    float kk = vA.z * 1.3 - 0.15;
    wipeEdge = exp(-abs(wc - kk) * 38.0);
    if (wc <= kk) rect = adRect(vD.y);
    cuv.x += wipeEdge * 0.06 * (hash21(vec2(floor(uv.y * 48.0), floor(uTime.x * 6.0))) - 0.5);
#endif
    // ---- the ad as light; outside 0..1 is the frame's margin
    vec3 t = texture(T3, rect.xy + vec2(cuv.x, 1.0 - cuv.y) * rect.zw).rgb;
    t *= step(0.0, cuv.x) * step(cuv.x, 1.0) * step(0.0, cuv.y) * step(cuv.y, 1.0);
    vec3 img = inkA * t.r + inkB * t.g + vec3(0.86, 0.95, 1.0) * 1.3 * t.b;
    // ---- raster lines in panel space, box-filtered, gone by the time a line is two pixels
    float period = vB.y / clamp(floor(vB.y / 0.42), 24.0, 110.0);
    float scan = mix(0.62, pulse((m.y + uTime.x * 0.35) / period, 0.62, fwm.y / period), 1.0 - smoothstep(0.22, 0.5, fwm.y / period));
    // ---- frame, corner brackets, and the fade to nothing at the quad's edge
    float ex = min(m.x, vB.x - m.x), ey = min(m.y, vB.y - m.y);
    float e = min(ex, ey), fe = max(fwm.x, fwm.y), s = min(vB.x, vB.y);
    float inset = clamp(0.022 * s, 0.4, 1.2);
    float bracket = line(e - inset, inset * 0.48, fe) * (1.0 - smoothstep(0.17 * s, 0.17 * s + fe, max(ex, ey)));
    // Far away a panel is only a few pixels: lift it so it still reads as a card of coloured light.
    float far = smoothstep(150.0, 1500.0, dist);
    vec3 body = (img * 3.1 * (1.0 + 0.7 * far) + inkA * (0.03 + 0.035 * uv.y) * (1.0 + 4.0 * far)) * mix(0.42, 1.2, scan)
      + (inkA + inkB + 0.6) * wipeEdge * 0.9;
    vec3 trim = (inkA * (line(e - inset, inset * 0.15, fe) * 1.7 + bracket * 2.4 + exp(-abs(e - inset) / (inset * 0.8)) * 0.1) + bracket * 0.7) * (1.0 + 0.4 * uTime.w);
    col = (body * smoothstep(inset - fe, inset + fe, e) + trim) * smoothstep(0.0, inset * 0.6, e) * vC.z;
  } else if (part < 1.5) {
    // ---- the lamp: a slim bar with a white-hot middle
    float r = length(uv);
    col = inkA * (exp(-abs(uv.y) * 7.0) * (1.0 - smoothstep(0.5, 0.62, abs(uv.x))) * 2.2 + exp(-length(uv * vec2(1.0, 2.0)) * 3.0) * 0.35 * (1.0 - smoothstep(0.6, 1.0, r)))
      + vec3(0.9, 0.97, 1.0) * exp(-length(uv * vec2(2.4, 5.0)) * 3.2) * 5.0 * (1.0 + 0.3 * uTime.w);
    near = 1.0;
  } else {
    // ---- the fan from the lamp up to the image: brightest at the lamp, gone at the image, streaked
    // by two sines (the original's noise costs four hashes a pixel over the fan's large area)
    float t = clamp(uv.y, 0.0, 1.0);
    float x = uv.x / mix(vC.w, 0.5 * vB.x, t);
    col = inkA * (1.0 - smoothstep(0.35, 1.0, abs(x))) * (0.55 + 0.2 * sin(x * 17.0 + vD.w + uTime.x * 0.9) + 0.2 * sin(x * 29.0 - uTime.x * 0.6))
      * (0.06 + 0.6 * pow(1.0 - t, 2.2)) * smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.85, 1.0, t)) * 0.55;
  }
  col *= vD.z * graze * near * uLevel.z * (1.0 - fogAmount(vP));
  O = vec4(max(col, 0.0), 1.0);
}

#else
out vec2 vU;
out vec3 vP;
flat out vec4 vA;
flat out vec4 vB;
flat out vec4 vC;
flat out vec4 vD;

void main() {
  vec4 r0 = rec(0), r1 = rec(1), r2 = rec(2), r3 = rec(3);
  float part = float(gl_VertexID / 6);
  vec2 q = quad() * 0.5;
  float w = r1.x, h = r1.y, ph = r0.w, a = r1.z, seed = floor(ph * 4096.0);
  vec3 n = vec3(-sin(a), 0.0, -cos(a));
  vec3 right = vec3(-cos(a), 0.0, sin(a));
  // The image is mirrored for a viewer behind the panel, so the ad reads from both sides.
  float side = dot(-wrap(r0.xz), n.xz) >= 0.0 ? 1.0 : -1.0;
  float lampHalf = 0.5 * clamp(w * 0.16, 2.5, 12.0);
  vec3 foot = vec3(0.0, -0.5 * h - clamp(h * 0.2, 3.0, 9.0), 0.0);
  vec3 local;
  if (part < 0.5) {
    local = right * (q.x * w) + vec3(0.0, q.y * h, 0.0);
    vU = vec2(0.5 + q.x * side, 0.5 + q.y);
  } else if (part < 1.5) {
    local = right * (q.x * lampHalf * 3.2) + foot + vec3(0.0, q.y * 2.6, 0.0);
    vU = q * 2.0;
  } else {
    float t = q.y + 0.5;
    float across = q.x * 2.0 * mix(lampHalf, 0.5 * w, t);
    local = right * across + mix(foot, vec3(0.0, -0.5 * h, 0.0), t);
    vU = vec2(across, t);
  }
  vec3 p = place(r0.xyz, local);
  vP = p;
  // The ad keeps its shape (stretched at most 12%) and fills 93% of the panel (pack.ts contentFit).
  float pa = w / h, ca = r3.x < 16.0 ? 2.0 : 0.5;
  vec2 f = vec2(1.0);
  if (pa > ca) f.x = min(1.0, ca / pa * 1.12);
  else f.y = min(1.0, pa / ca * 1.12);
  float k = 0.0;
#ifdef FEAT_HOLO_WIPE
  // Share of the panel showing ad B: an A-B-A cycle in whole laps of the loop, each wipe 1.1 s.
  if (r2.z > 0.5) {
    float cycle = lap(r2.z, ph), wipe = 1.1 * r2.z / LOOP;
    k = cycle < 0.5 ? 1.0 - clamp(cycle / wipe, 0.0, 1.0) : clamp((cycle - 0.5) / wipe, 0.0, 1.0);
  }
#endif
  vA = vec4(r2.xy, k, r2.w);
  vB = vec4(w, h, a, part);
  vC = vec4(1.0 / (f * 0.93), side > 0.0 ? 1.0 : 0.82, lampHalf);
  // Flicker, per panel per frame: a slow shimmer and now and then a dip.
  vD = vec4(r3.xy, 1.0 - uLook.z * (0.07 * noise(vec2(uTime.x * 9.0, seed)) + 0.3 * step(0.972, hash21(vec2(seed + 5.0, floor(uTime.x * 12.0))))), seed);
  // A panel thinned out at this tier collapses (its key is not under the tier's density).
  gl_Position = r1.w < uRes.w ? project(p) : vec4(0.0);
}
#endif
