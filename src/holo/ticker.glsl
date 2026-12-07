// Ticker rings round the megatowers (plans/T10-holograms.md M4, HOLO-14). Owner: T10. The original's
// TICKER_VERT and TICKER_FRAG. 24 vertices a ring: four sides of one quad each (gl_VertexID / 6),
// twice the band's height: the band fills the middle half, the rest carries only a soft halo, so a
// ring still reads as a line of light from a kilometre away. Main pass only.
//
// Record (index.ts): 0 x, y, z, seed; 1 half-extent x, band height, half-extent z, keep key;
// 2 ink A, ink B, strip repeats round the ring, laps per loop.
#ifdef FS
in vec3 vP;
in vec3 vBand;     // strip coordinate (in strips), metres round the ring, 0..1 up the band (-0.5..1.5 over the quad)
flat in vec4 vL;   // ink A, ink B, quantised seed, band height
flat in vec3 vN;
flat in float vV;  // the strip's top v

void main() {
  float h = vL.w;
  vec3 inkA = pal(vL.x);
  vec2 metres = vec2(vBand.y, vBand.z * h);
  vec2 fwm = max(fwidth(metres), vec2(1e-5));
  // The text fills the middle of the band; rules run along its top and bottom.
  float tv = (vBand.z - 0.14) / 0.72;

  vec3 t = texture(T3, vec2(vBand.x, vV + (1.0 - clamp(tv, 0.0, 1.0)) * (124.0 / 2048.0))).rgb * step(0.0, tv) * step(tv, 1.0);
  // LED dots, fading to their average once they are too small to resolve.
  float pitch = h / 26.0;
  float led = mix(1.0, (1.0 - smoothstep(0.2, 0.47, length(fract(metres / pitch) - 0.5))) * 2.3, detail(pitch, max(fwm.x, fwm.y)));
  float ey = min(vBand.z, 1.0 - vBand.z) * h;   // metres inside the band; negative in the halo
  float edge = smoothstep(0.0, 0.03 * h, ey);
  // The band sits in front of lit megatower facades, so its text is pushed towards white-hot.
  vec3 lit = inkA * t.r + pal(vL.y) * t.g + vec3(0.86, 0.95, 1.0) * 1.3 * t.b;
  lit = lit * 3.4 + luma(lit) * 1.6;
  vec3 col = (lit * led + inkA * (0.1 + line(ey - 0.07 * h, 0.012 * h, fwm.y) * 2.6)) * edge
    + inkA * exp(min(ey, 0.0) / (0.2 * h)) * smoothstep(-0.5 * h, -0.25 * h, ey) * (1.0 - edge) * 0.45;
  vec3 view = vec3(0.0, uCam.y, 0.0) - vP;
  col *= (0.85 + 0.35 * uTime.w) * (1.0 - uLook.z * 0.08 * noise(vec2(uTime.x * 8.0, vL.z)))
    * smoothstep(0.03, 0.25, abs(dot(normalize(view), vN))) * uLevel.z * (1.0 - fogAmount(vP));
  O = vec4(max(col, 0.0), 1.0);
}

#else
out vec3 vP;
out vec3 vBand;
flat out vec4 vL;
flat out vec3 vN;
flat out float vV;

void main() {
  vec4 r0 = rec(0), r1 = rec(1), r2 = rec(2);
  int s = gl_VertexID / 6;
  vec2 q = quad() * 0.5 + 0.5;
  // Walk the ring so that the text runs left to right for a viewer outside it.
  // Corner k of the ring (k = 0..4, the fifth the first again): (+,-) (-,-) (-,+) (+,+).
  vec2 a = vec2(1 - (s + 1 & 2), (s & 2) - 1) * r1.xz;
  vec2 b = vec2(1 - (s + 2 & 2), (s + 1 & 2) - 1) * r1.xz;
  vec2 dir = b - a;
  float metres = float((s + 1) >> 1) * 2.0 * r1.x + float(s >> 1) * 2.0 * r1.z + q.x * length(dir);
  vec2 xz = mix(a, b, q.x);
  vec3 p = place(r0.xyz, vec3(xz.x, (q.y - 0.5) * 2.0 * r1.y, xz.y));
  vP = p;
  // Whole laps per loop: the scroll closes exactly when time wraps.
  vBand = vec3((metres / (4.0 * (r1.x + r1.z)) + lap(r2.w, r0.w)) * r2.z, metres, q.y * 2.0 - 0.5);
  vL = vec4(r2.xy, floor(r0.w * 4096.0), r1.y);
  vN = normalize(vec3(-dir.y, 0.0, dir.x));
  // The strip: the ticker's place in the set (its record id) modulo 4; v of its top, 2 units in.
  vV = float(1538 + (int(ID) & 3) * 128) / 2048.0;
  // Kept where the key is under max(density, 0.6): the original thins tickers only on Low.
  gl_Position = r1.w < max(uRes.w, 0.6) ? project(p) : vec4(0.0);
}
#endif
