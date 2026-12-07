// Post (plans/T03-post.md): the bloom chain and the grade, one file for both stages and three
// programs (index.ts; plans/T14-performance.md, Decision log: one program made every pass pay for
// the largest one's registers). Owner: T03.
//   MIRROR      first down: the scene (T5) through the original's 13-tap filter, each tap guarded
//               and keyed at luminance 0.82 with 0.3 of smoothing, into level 1 (half size)
//   (neither)   X0.x 1, down: level i-1 (T0) through the same 13 taps, into level i;
//               X0.x 2, up: level i+1 (T0) through the original's 3 x 3 tent, times X0.y, added
//               onto level i
//   FAR         final: chromatic aberration on the scene, bloom (level 1 on T0, times X0.y) screen-blended,
//      the original's grade (exposure, vignette, neon curve, mid contrast, CRT, grain), exact sRGB,
//      half a level of dither, alpha 1. X0.z is the CRT pitch in buffer pixels.
// Texel offsets are in source texels, as the original's filters take them.
uniform vec4 X0;
#ifdef FS
in vec2 vUv;

// The scene, finite and not negative: a NaN or an infinity from any layer becomes black here,
// before bloom can smear it over the frame. The test reads the exponent bits, which no compiler can
// fold away; clamp(NaN) is not 0 on ANGLE D3D11. The cap keeps the bloom chain (which holds level
// values over 0.22) inside half float.
vec3 guard(vec3 c) {
  return all(lessThan(floatBitsToUint(c) & 0x7f800000u, uvec3(0x7f800000u))) ? clamp(c, 0.0, 4096.0) : vec3(0.0);
}
vec3 scene(vec2 uv) { return guard(texture(T5, uv).rgb); }

// The classic fract hash of the original's grain.
float grainHash(vec2 p) {
  vec3 p3 = fract(p.xyx * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 c = vec3(0.0);
#ifndef FAR
#ifdef MIRROR
  {
    // First down. The original keys every scene pixel at full size, then filters with 13 bilinear
    // taps; at a 2:1 step those taps cover a 6 x 6 block of scene texels evenly (0.05556 / 4 each)
    // plus its central 4 x 4 (0.125 / 4 more each). So: 36 fetches, each guarded and keyed, the
    // same sum with no full-size pass. Texels outside the frame count as black (the original
    // clamps its taps to the border).
    ivec2 n = textureSize(T5, 0);
    for (int i = -2; i < 4; i++)
      for (int j = -2; j < 4; j++) {
        ivec2 p = ivec2(gl_FragCoord.xy) * 2 + ivec2(i, j);
        vec3 t = guard(texelFetch(T5, clamp(p, ivec2(0), n - 1), 0).rgb);
        c += t * smoothstep(0.82, 1.12, luma(t)) * (abs(2 * i - 1) < 4 && abs(2 * j - 1) < 4 ? 0.04514 : 0.01389) * float(p == clamp(p, ivec2(0), n - 1));
      }
  }
#else
  if (X0.x < 1.5) {
    // Down: 4 inner taps at (+-1, +-1) source texels weighing 0.125 each, 9 outer at 0 and +-2
    // weighing 0.05556 each; a tap outside the frame counts as black.
    vec2 s = 1.0 / vec2(textureSize(T0, 0));
    for (int i = -2; i < 3; i++)
      for (int j = -2; j < 3; j++)
        if (((i ^ j) & 1) == 0) {
          vec2 p = vUv + vec2(i, j) * s;
          c += texture(T0, p).rgb * ((i & 1) == 1 ? 0.125 : 0.05556) * float(p == clamp(p, 0.0, 1.0));
        }
  } else {
    // Up: the 3 x 3 tent (0.25 centre, 0.125 edges, 0.0625 corners), one source texel apart.
    vec2 s = 1.0 / vec2(textureSize(T0, 0));
    for (int i = -1; i < 2; i++)
      for (int j = -1; j < 2; j++)
        c += texture(T0, vUv + vec2(i, j) * s).rgb * float((2 - abs(i)) * (2 - abs(j))) * 0.0625;
    c *= X0.y;
  }
#endif
#else
  {
    vec2 px = gl_FragCoord.xy;
    c = scene(vUv);
#ifdef FEAT_CA
    // Red and blue pulled apart along a fixed diagonal, growing from 0.1 of the way to the edge.
    vec2 shift = vec2(0.0011, 0.00066 * uRes.x / uRes.y) * max(distance(vUv, vec2(0.5)) * 2.0 - 0.2, 0.0);
    c.r = scene(vUv + shift).r;
    c.b = scene(vUv - shift).b;
#endif
    // Bloom, screen-blended.
    vec3 b = texture(T0, vUv).rgb * X0.y;
    c = c + b - min(c * b, 1.0);
    // The grade: exposure, then the vignette before the curve.
    c *= uLevel.y;
    vec2 q = vUv - 0.5;
    float v = dot(q, q);
    c *= 1.0 - 0.42 * smoothstep(0.08, 0.62, v);
    // The neon curve: a soft shoulder per channel (hot cores burn white) mixed 0.45 with the colour
    // scaled by its luminance (saturated neon stays saturated); a held colour past 1 drifts to white.
    float l = luma(c);
    vec3 held = c * ((1.0 - exp(-l)) / max(l, 1e-4));
    float peak = max(held.r, max(held.g, held.b));
    if (peak > 1.0) held = mix(held / peak, vec3(1.0), clamp((peak - 1.0) * 0.25, 0.0, 0.6));
    c = clamp(mix(1.0 - exp(-c), held, 0.45), 0.0, 1.0);
    // A touch of contrast in the mids.
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
#ifdef FEAT_CRT
    if (uLook.y > 0.0) {
      // Scanlines and an aperture grille X0.z buffer pixels apart (3 CSS pixels), shown most in the
      // mids and darks; most of the light they take is given back; the corners fall off.
      float k = 6.2831853 / X0.z;
      float scan = 1.0 - uLook.y * 0.6 * (1.0 - 0.45 * clamp(luma(c), 0.0, 1.0)) * (0.5 - 0.5 * cos(px.y * k));
      vec3 grille = 0.5 + 0.5 * cos(px.x * k - vec3(0.0, 2.0943951, -2.0943951));
      c *= scan * mix(vec3(1.0), grille, uLook.y * 0.3) * mix(1.0, 1.0 / ((1.0 - 0.3 * uLook.y) * (1.0 - 0.15 * uLook.y)), 0.8);
      c *= 1.0 - uLook.y * 0.35 * smoothstep(0.18, 0.5, v);
    }
#endif
#ifdef FEAT_GRAIN
    // Grain scaled with brightness, a new pattern every 60th of a second (251 of them).
    c += (grainHash(px + mod(floor(uTime.x * 60.0), 251.0) / 251.0 * 61.0) - 0.5) * 0.035 * (0.02 + dot(c, vec3(0.333)));
#endif
    // Exact sRGB, then half an 8-bit level of dither (red and blue one way, green the other).
    c = max(c, 0.0);
    c = mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(0.0031308, c)) + (0.5 - grainHash(px)) / 255.0 * vec3(1.0, -1.0, 1.0);
  }
#endif
  O = vec4(c, 1.0);
}
#else
out vec2 vUv;
void main() {
  gl_Position = screen();
  vUv = gl_Position.xy * 0.5 + 0.5;
}
#endif
