// Lamp sprites (plans/T07-street-life.md M3; the original's LAMP_VERT and LAMP_FRAG): three
// camera-facing quads per car slot, additive, drawn in both passes (the mirror draws only the near
// part of the list, and fades it out from 120 to 160 m). Quad 0 the headlight pair, 1 the tail pair:
// one sprite with two cores, at the lamps' places along the car's right vector seen on screen
// (one core on a motorcycle). Quad 2 the roof beacon of taxis and emergency cars. A lamp is held at
// 2.4 px half-size or more, dimmed to 0.45 when held, its core widened so it never falls under a
// pixel. Faded out over 480 to 640 m, where the far traffic's dots fade in. Owner: T07.
#ifdef FS
in vec2 vUv;        // in units of the drawn half-size
flat in vec4 vSep;  // xy the second core's offset from the first's mirror image; z core sharpness; w streak
flat in vec3 vColor;
float core(vec2 u) {
  float r2 = dot(u, u);
  // Core, halo, and on headlights a thin horizontal flare, as an anamorphic lens would draw.
  return (exp(-r2 * vSep.z) + 0.16 * exp(-r2 * 3.2) + vSep.w * 0.3 * exp(-u.y * u.y * 110.0 - u.x * u.x * 2.4))
    * (1.0 - smoothstep(0.7, 1.0, sqrt(r2)));
}
void main() {
  O = vec4(vColor * (core(vUv - vSep.xy) + core(vUv + vSep.xy)), 1.0);
}
#else
out vec2 vUv;
flat out vec4 vSep;
flat out vec3 vColor;
void main() {
  nearCar();
  float fade = (1.0 - smoothstep(480.0, 640.0, DIST)) * SHOW;
  int id = gl_VertexID / 6;
  float bike = step(2.5, KLASS), boxy = step(0.5, KLASS) - bike, size = 0.5, pair = 0.0;
  vec3 lamp = vec3(0.0, 0.66, 0.0), color = tailColor() * 4.0;
  if (id < 1) {
    lamp = vec3(DIMS.x + 0.05, boxy > 0.5 ? 0.25 * DIMS.y : 0.39, 0.0);
    pair = (boxy > 0.5 ? 0.68 : 0.63) * DIMS.z;
    color = headColor() * 6.0;
    size = 0.6;
  } else if (id < 2) {
    lamp = vec3(-DIMS.x - 0.05, boxy > 0.5 ? 0.36 * DIMS.y : 0.66, 0.0);
    pair = (boxy > 0.5 ? 0.8 : 0.62) * DIMS.z;
  } else {
    lamp = vec3(-0.45, DIMS.y + 0.12, 0.0);
    color = KIND > 1.5 ? strobe() * 5.0 : pal(4.0) * 1.25 * KIND;
    size = KIND > 1.5 ? 1.0 : 0.32;
  }
  if (bike > 0.5 && id < 2) {
    // A motorcycle has one lamp at each end, on its centre line: both cores in one place, half each.
    lamp.y = 0.8;
    pair = 0.0;
    color *= 0.5;
  }
  vec3 centre = place(ANCHOR, turn(lamp));
  vec3 toCam = vec3(0.0, uCam.y, 0.0) - centre;
  float range = max(length(toCam), 1e-3);
  toCam /= range;
  // Headlights throw forward, tail lights back; neither shows through its own car.
  float facing = dot(toCam, vec3(FWD.x, 0.0, FWD.y));
  float amount = id < 1 ? headShow(facing, toCam.y) : id < 2 ? tailShow(facing, toCam.y) : 1.0;
  // Stand the sprite clear of the bodywork, and never let it fall under a few pixels.
  centre += toCam * min(0.45, range * 0.5);
  float drawn = minSize(centre, size, 2.4), grow = size / drawn;
  vec3 right = turn(vec3(0.0, 0.0, pair));
  vec2 sep = vec2(dot(right, uRight.xyz), dot(right, uUp.xyz)) / drawn;
  vec2 corner = quad() * (1.0 + abs(sep));
  vUv = corner;
  vSep = vec4(sep, mix(3.5, 14.0, smoothstep(0.5, 1.0, grow)), float(id < 1) * grow);
  vColor = color * amount * fade * mix(0.45, 1.0, grow) * (1.0 - fogAmount(centre)) * uLevel.z
    * (1.0 - uCam.w * smoothstep(120.0, 160.0, length(centre.xz)));
  // Nothing to show: a point, which draws nothing.
  gl_Position = project(sprite(centre, corner, drawn * sign(amount * fade * color.r)));
}
#endif
