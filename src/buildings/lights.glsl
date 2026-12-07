// Aviation lights (plans/T06-buildings.md, BLD-27; the original's shaders/lights.ts): one additive,
// camera-facing glow sprite per roof-light site, never smaller than 2.2 pixels, dimmed by the fog.
// Record: x, y, z, size; palette index, floor(seed * 4096).
#ifdef FS
in vec2 vCorner;
in vec3 vColor;
void main() {
  float r2 = dot(vCorner, vCorner);
  float halo = max(1.0 - r2, 0.0);
  O = vec4(vColor * (exp(-r2 * 22.0) * 7.0 + halo * halo * 0.9), 1.0);
}
#else
out vec2 vCorner;
out vec3 vColor;
void main() {
  vec4 a = rec(0), b = rec(1);
  vec3 centre = place(a.xyz, vec3(0.0));
  vec2 h = hash22(vec2(b.y, 5.0));
  // Three habits: a slow beacon, a double flash, a steady lamp that breathes.
  float ph = fract(uTime.x * (0.55 + 0.35 * h.x) + h.y);
  float flash = h.x < 0.45 ? smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.3, 0.5, ph))
    : h.x < 0.8 ? step(ph, 0.06) + step(0.16, ph) * step(ph, 0.22) : 0.75 + 0.25 * sin(ph * TAU);
  vec3 c = pal(b.x);
  vColor = c / pow(max(luma(c), 0.05), 0.75) * (mix(0.7, 0.12 + flash, uLook.z) * (1.0 - fogAmount(centre)) * uLevel.z);
  vCorner = quad();
  gl_Position = project(sprite(centre, vCorner, minSize(centre, a.w * 3.2, 2.2) * step(0.0005, farFade(wrap(a.xz)))));
}
#endif
