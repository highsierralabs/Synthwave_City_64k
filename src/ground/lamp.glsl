// Street lamps (plans/T05-ground.md, GND-17, GND-18), drawn from the lamp set's visible list.
//   FAR       the glows: one camera-facing quad per lamp, every listed lamp, both passes
//   default   the posts (FEAT_GND_POSTS): a tapered pole, an arm 2.6 m over the road and a flat L3
//             head, three boxes per lamp, near the camera only (520 to 760 m fade), both passes
//             (the reflected L3 heads make the streaks under the near lamps, as in the original)
// A record is one Medium lamp: x, z of the pole base, the unit direction to the road centre. On High
// each record draws two lamps, 20 m either side of it along the road (40 m spacing); otherwise one.
#ifdef FS
flat in vec3 vCol;
#ifdef FAR
in vec2 vUv;
flat in vec2 vG; // gain, and how far the sprite is held at its minimum size (0 none, towards 1)
void main() {
  float r2 = dot(vUv, vUv);
  // A soft halo round a small hot core; held at minimum size the core's light spreads into the halo.
  float halo = exp(-r2 * mix(5.5, 2.3, vG.y)) * (1.0 - smoothstep(0.55, 1.0, sqrt(r2)));
  O = vec4((vCol * (halo * 0.55) + mix(vCol, pal(7.0), 0.6) * mix(exp(-r2 * 110.0) * 6.0, halo * 1.6, vG.y)) * (vG.x * uLevel.z), 1.0);
}
#else
#ifdef FEAT_GND_POSTS
in vec3 vP;
in float vUp;
flat in float vHead;
void main() {
  // Unlit metal that catches a little of its own lamp near the top; the head is L3.
  vec3 pole = vec3(0.016, 0.013, 0.034) + uAmbient.rgb * 0.4 + vCol * (0.1 * smoothstep(0.55, 1.0, vUp));
  O = vec4(fog(mix(pole, mix(vCol, pal(7.0), 0.5) * (7.0 * uLevel.z), vHead), vP), 1.0);
}
#endif
#endif
#else
flat out vec3 vCol;
#ifdef FAR
out vec2 vUv;
flat out vec2 vG;
#else
#ifdef FEAT_GND_POSTS
out vec3 vP;
out float vUp;
flat out float vHead;
// cube() of common.glsl for vertex v (0..35) instead of gl_VertexID: several boxes per instance.
vec3 box(int v) {
  float s = float(v / 6 & 1) * 2.0 - 1.0;
  vec3 e = vec3(equal(ivec3(v / 12), ivec3(0, 1, 2)));
  int c = int[6](0, 1, 2, 2, 1, 3)[v % 6];
  vec2 q = vec2(c & 1, c >> 1) * 2.0 - 1.0;
  vec3 p = e * s + e.zxy * q.x * s + e.yzx * q.y;
  p.y = p.y * 0.5 + 0.5;
  return p;
}
#endif
#endif
void main() {
  vec4 r = rec(0);
  // Lamp n of this record (High: 0 and 1); the posts also take the vertex v of box `part`.
#ifdef FAR
  int n = gl_VertexID / 6;
#else
#ifdef FEAT_GND_POSTS
  int n = gl_VertexID / 108, v = gl_VertexID % 108, part = v / 36;
#endif
#endif
  // Along the road, a quarter turn from the direction to it (a rotation, so the winding holds).
  vec2 along = vec2(-r.w, r.z);
  vec2 base = r.xy + along * (uRes.z > 1.5 ? float(n) * 40.0 - 20.0 : 0.0);
  // The road's grid line from the pole's coordinate across it: colour by parity, head 9 m on avenues.
  float index = floor(dot(r.xy, abs(r.zw)) / CELL + 0.5);
  float h = mix(7.0, 9.0, isAvenue(index));
  vCol = pal(3.0 - 2.0 * mod(index, 2.0));
#ifdef FAR
  vec3 head = vec3(base.x + r.z * 2.6, h - 0.05, base.y + r.w * 2.6);
  vec3 c = place(head, vec3(0.0));
  float k = farFade(wrap(head.xz));
  // Half-size 2.2 m but at least 2 px; held at a few pixels a glow dims more slowly than its size.
  float size = minSize(c, 2.2, 2.0), ratio = 2.2 / size;
  vG = vec2(k * pow(ratio, 1.35) * (1.0 - fogAmount(c)), 1.0 - ratio);
  vUv = quad();
  gl_Position = project(sprite(c, vUv, size * step(0.001, k)));
#else
#ifdef FEAT_GND_POSTS
  vec3 b = box(v % 36);
  vec2 rel = wrap(base);
  // Half of 1.1 px at this distance: the pole and the arm are never drawn thinner, or they crawl.
  float px = 0.55 * length(vec3(rel.x, uCam.y - 0.5 * h, rel.y)) * uFade.z;
  float taper = max(mix(0.17, 0.08, b.y), px);
  vec3 l = part == 0 ? vec3(b.x * taper, b.y * (h - 0.07), b.z * taper)
         : part == 1 ? vec3(1.3 + b.x * 1.3, h - 0.17 + b.y * max(0.1, 2.0 * px), b.z * max(0.05, px))
         : vec3(2.6 + b.x * 0.62, h - 0.11 + b.y * 0.18, b.z * 0.2);
  vUp = l.y / h;
  vHead = float(part == 2);
  l *= 1.0 - smoothstep(520.0, 760.0, length(rel));
  vP = place(vec3(base.x, 0.0, base.y), vec3(l.x * r.z + l.z * along.x, l.y, l.x * r.w + l.z * along.y));
  gl_Position = project(vP);
#endif
#endif
}
#endif
