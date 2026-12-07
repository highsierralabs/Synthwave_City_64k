// Wire holograms over the plazas (plans/T10-holograms.md M4, HOLO-12, with HOLO-13's inner glow
// behind FEAT_HOLO_STAGE). Owner: T10. The original's WIRE_VERT and WIRE_FRAG
// (src/layers/holograms/shaders.ts), with its uBeat.x as uTime.w, uGlow as uLevel.z and uMotion as
// uLook.z. Main pass only, state ADD.
//
// A solid draws 744 vertices of its shape from the mesh texture (wire.ts, bound on unit 3 for this
// draw instead of the atlas), then, with the stage, 6 more: a camera-facing glow sprite.
// Record (pack.ts): 0 x, y, z, seed; 1 radius, -, -, keep key; 2 ink A, ink B, direction, shape.
#ifdef FS
in vec3 vB;        // grid coordinates (wire.ts): a line where one is whole; the glow: corner -1..1 in xy
in vec3 vP;
in vec3 vX;        // height above the sweeping plane (radii), line half-width (pixels), raster coordinate
flat in vec4 vL;   // palette index, face fill, brightness, 1 for the glow

void main() {
  // Derivatives first.
  vec3 px = abs(vB - round(vB)) / max(fwidth(vB), vec3(1e-6));
  float fr = fwidth(vX.z), d = min(px.x, min(px.y, px.z)), edge = line(d, vX.y, 1.0), sweep = exp(-abs(vX.x) / 0.06);
  // Edges glow; faces carry a little light, cut by raster lines; a plane of light sweeps up.
  vec3 col = pal(vL.x) * (edge * 2.8 + exp(-d / (vX.y * 2.5 + 2.0)) * 0.2 + vL.y * (0.25 + 0.75 * pulse(vX.z, 0.5, fr)) * 0.42) * (1.0 + 2.2 * sweep)
    + vec3(0.8, 0.93, 1.0) * edge * (0.6 + 2.0 * sweep);
#ifdef FEAT_HOLO_STAGE
  float g = max(1.0 - length(vB.xy), 0.0);
  if (vL.w > 0.5) col = pal(vL.x) * (g * g * 0.11 + pow(g, 6.0) * 0.25);
#endif
  O = vec4(max(col * vL.z * (1.0 - fogAmount(vP)), 0.0), 1.0);
}

#else
out vec3 vB;
out vec3 vP;
out vec3 vX;
flat out vec4 vL;

vec4 mesh(int i) { return texelFetch(T3, ivec2(i & 1023, i >> 10), 0); }
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

void main() {
  vec4 r0 = rec(0), r1 = rec(1), r2 = rec(2);
  int i = (int(r2.w) * 744 + gl_VertexID) * 3;
  vec4 m0 = mesh(i), m1 = mesh(i + 1), m2 = mesh(i + 2);
  float rad = r1.x, ph = r0.w, k = (1.0 + fract(m0.w)) * (1.0 + 0.25 * uTime.w), glow = 0.0;
  // Bobbing 1.6 m, 8 s a cycle.
  vec3 anchor = r0.xyz + vec3(0.0, 1.6 * sin(TAU * lap(512.0, ph)) * uLook.z, 0.0);
  // Spin about its own axis, tilt, precess: whole laps of the loop.
  vec3 q = m0.xyz;
  q.xz *= turn(TAU * lap(m2.x * r2.z, ph));
  q.yz *= turn(-m1.w);
  q.xz *= turn(TAU * lap(m2.y * r2.z, ph * 1.7));
  vec3 p = place(anchor, q * rad);
  vB = m1.xyz;
#ifdef FEAT_HOLO_STAGE
  if (gl_VertexID >= 744) {
    vec2 c = quad();
    p = sprite(place(anchor, vec3(0.0)), c, 1.9 * rad * farFade(wrap(anchor.xz)));
    vB = vec3(c, 0.0);
    k = 0.8 + 0.4 * uTime.w;
    glow = 1.0;
  }
#endif
  vP = p;
  // The brightness per solid per frame: the beat, the glow level, a flicker.
  vL = vec4(m0.w < 1.0 ? r2.x : m0.w < 2.0 ? r2.y : 7.0, fract(m0.w), k * uLevel.z * (1.0 - uLook.z * 0.1 * noise(vec2(uTime.x * 7.0, ph * 4096.0))), glow);
  gl_Position = r1.w < max(uRes.w, 0.5) ? project(p) : vec4(0.0);
  // The sweep every 9 s, the line's half-width max(0.12, 0.006 r) m in pixels, raster lines max(0.9,
  // 0.045 r) m apart.
  vX = vec3(q.y - mix(-1.25, 1.25, fract(uTime.x * 0.11 + ph * 708.6)), max(0.12, 0.006 * rad) / max(gl_Position.w * uFade.z, 1e-4), p.y / max(0.9, 0.045 * rad));
}
#endif
