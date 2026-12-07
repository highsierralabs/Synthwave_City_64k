// The probe's programs (dev/harness/probe/index.ts). Not shipped. Owner: T00.
//   default   boxes with a window grid           FAR      boxes, flat (the far part and the mirror)
//   SKYPASS   a flat sky gradient at the far plane
//   FLOOR     a dark wet floor that shows the mirror pass, at a constant depth behind the city
#if defined(SKYPASS) || defined(FLOOR)
#ifdef FS
void main() {
  vec3 r = ray();
#ifdef SKYPASS
  float h = clamp(r.y, 0.0, 1.0);
  vec3 c = mix(uSkyHorizon.rgb, uSkyMid.rgb, smoothstep(0.0, 0.25, h));
  c = mix(c, uSkyTop.rgb, smoothstep(0.2, 0.8, h));
  c += uSunTop.rgb * smoothstep(0.995, 0.999, dot(r, uSun.xyz));
  O = vec4(c, 1.0);
#else
  if (r.y > -1e-4) discard;
  vec3 p = r * (uCam.y / -r.y);
  p.y = 0.0;
  vec3 m = texture(T1, gl_FragCoord.xy / uRes.xy).rgb;
  O = vec4(fog(vec3(0.02, 0.015, 0.04) + m * 0.55, p), 1.0);
#endif
}
#else
void main() {
  gl_Position = screen();
#ifdef FLOOR
  gl_Position.z = 0.99999;
#endif
}
#endif

#else
#ifdef FS
flat in vec4 vC;
flat in vec3 vN;
in vec3 vP;
in vec3 vL;
void main() {
  vec3 c = vC.rgb * (0.06 + 0.05 * vN.y);
  float side = 1.0 - abs(vN.y);
#ifdef FAR
  c += vC.rgb * 0.15 * side;
#else
  vec2 g = (abs(vN.x) > 0.5 ? vL.zy : vL.xy) / vec2(4.0, 3.5);
  vec2 fw = fwidth(g);
  c += vC.rgb * pulse(g.x, 0.5, fw.x) * pulse(g.y, 0.5, fw.y) * 0.6 * side * step(0.3, hash21(floor(g) + vC.w));
#endif
  O = vec4(fog(c, vP), 1.0);
}
#else
flat out vec4 vC;
flat out vec3 vN;
out vec3 vP;
out vec3 vL;
void main() {
  vec4 a = rec(0), b = rec(1);
  vec3 n;
  vec3 u = cube(n);
  vec3 local = vec3(u.x * a.w * 0.5, u.y * b.x, u.z * b.y * 0.5);
  vec3 p = place(a.xyz, local);
  gl_Position = project(p);
  vP = p;
  vL = local + vec3(0.0, a.y, 0.0);
  vN = n;
  vC = vec4(pal(b.z) * 1.5, b.w);
}
#endif
#endif
