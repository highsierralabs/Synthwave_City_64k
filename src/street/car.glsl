// Street traffic: the original's lane model (streetlife/shaders.ts SL_LANES), shared by the car
// bodies, the lamp sprites (vertex stage) and the far traffic (fragment stage). Prepended to each.
// Owner: T07. The lane table is the set's records on unit 4: lane texel i = row * 40 + line holds
// (offset from the road's centre line, dir * laps, car count, phase). src/street/lanes.ts builds it.

// The car set up by car(): its hashes (x jitter, y presence, z tints; x class, y kind, z accent),
// class (0 car, 1 van, 2 bus, 3 motorcycle), kind (0 plain, 1 taxi, 2 emergency), whether the slot
// holds a vehicle, and its half length, height and half width in metres.
vec3 R1, R2;
float KLASS, KIND, SHOW;
vec3 DIMS;

vec4 laneAt(int i) { return texelFetch(T4, ivec2(i & 63, i >> 6), 0); }

// Car idx (0 .. count - 1, exact) of lane L (laneId = line + row * 64). Returns its jitter, in slots.
float car(vec4 L, float laneId, float row, float idx) {
  R1 = hash33(vec3(laneId, idx, 1.0));
  R2 = hash33(vec3(laneId, idx, 2.0));
  SHOW = step(0.12, R1.y) * step(idx + 0.5, L.z);
  KIND = R2.y < 0.006 ? 2.0 : R2.y < 0.066 ? 1.0 : 0.0;
  // Buses keep out of the fast inner lane; taxis and emergency cars are always cars.
  KLASS = KIND > 0.5 ? 0.0 : R2.x < 0.06 ? 2.0 - step(mod(row, 3.0), 0.5) : R2.x < 0.21 ? 1.0
#ifdef FEAT_BIKES
    : R2.x < 0.31 ? 3.0
#endif
    : 0.0;
  DIMS = KLASS > 2.5 ? vec3(1.05, 1.62, 0.4) : KLASS > 1.5 ? vec3(5.751, 3.108, 1.2648) : KLASS > 0.5 ? vec3(2.7, 2.1, 1.02)
    : vec3(2.25 * (0.94 + 0.12 * fract(R1.z * 17.0)), 1.26, 0.95);
  return (R1.x - 0.5) * clamp(1.0 - 16.0 * L.z / TILE, 0.0, 0.5);
}

// Headlights ice white to gold; tail lights signal red, a few leaning magenta.
vec3 headColor() { return mix(pal(7.0), pal(4.0), 0.1 + 0.45 * fract(R1.z * 5.0)); }
vec3 tailColor() { return mix(pal(6.0), pal(0.0), 0.6 * step(0.78, fract(R1.z * 9.0))); }
vec3 accent() {
  float a = R2.z;
  return pal(a < 0.3 ? 0.0 : a < 0.58 ? 1.0 : a < 0.76 ? 2.0 : a < 0.88 ? 3.0 : a < 0.95 ? 5.0 : 4.0);
}
// Emergency strobe in double flashes: red side, blue side (the palette has no pure blue).
vec3 strobe() {
  float ph = fract(uTime.x * 1.9 + R1.z * 7.0);
  vec2 s = mix(vec2(0.3), vec2(1.0 - step(0.5, ph), step(0.5, ph)) * step(0.5, fract(ph * 6.0)), uLook.z);
  return pal(6.0) * s.x + vec3(0.03, 0.16, 1.0) * s.y;
}
// Underglow strength: every car carries a little, a few are over-bright. Also lights the skirts.
float glowAmount() {
  float g = fract(R2.z * 13.0);
  return (0.3 + 0.9 * g * g) * (1.0 + 2.4 * step(0.93, fract(R2.x * 29.0))) * (KLASS > 0.5 && KLASS < 2.5 ? 0.55 : 1.0);
}
// What the car throws on the road under itself: its underglow, or an emergency car's strobe.
vec3 underglow() {
  return KIND > 1.5 ? strobe() * 2.4 :
#ifdef FEAT_UNDERGLOW
    accent() * glowAmount();
#else
    vec3(0.0);
#endif
}
// How much of a lamp shows: facing 1 looking straight into it, -1 from behind; lift the sine of the
// camera's elevation seen from the car. From above both ends glow; from the street only one.
float headShow(float facing, float lift) {
  return smoothstep(-0.05, 0.3, facing) * (0.3 + 0.7 * facing * facing) + 0.2 * smoothstep(0.15, 0.6, lift);
}
float tailShow(float facing, float lift) {
  return smoothstep(-0.05, 0.3, -facing) * (0.45 - 0.55 * min(facing, 0.0)) + 0.24 * smoothstep(0.15, 0.6, lift);
}

#ifndef FS
// The near car of this instance: list entry ID = lane texel + 480 * chunk, car chunk * 2 +
// gl_InstanceID % 2 (lanes.ts CHUNK). Sets the car, its tile anchor on the road, its direction of
// travel, its tile coordinate along the lane, and DIST, its 3D distance from the camera (bodies
// shrink away over 240 to 320 m, lamp sprites hand over to the far traffic over 480 to 640 m).
vec3 ANCHOR;
vec2 FWD;
float ALONG, DIST, IDX, LANEID;
void nearCar() {
  int e = int(ID), lane = e % 480;
  vec4 L = laneAt(lane);
  float row = float(lane / 40);
  IDX = float(e / 480 * 2 + gl_InstanceID % 2);
  LANEID = float(lane % 40) + row * 64.0;
  ALONG = fract(lap(L.y, L.w) + (IDX + car(L, LANEID, row, IDX)) / L.z) * TILE;
  float across = float(lane % 40) * CELL + L.x, dir = sign(L.y);
  ANCHOR = row < 5.5 ? vec3(ALONG, 0.0, across) : vec3(across, 0.0, ALONG);
  FWD = row < 5.5 ? vec2(dir, 0.0) : vec2(0.0, dir);
  DIST = length(vec3(wrap(ANCHOR.xz), uCam.y));
}
// A car-frame offset (x forward, y up, z to the driver's right) turned to the direction of travel.
vec3 turn(vec3 v) { return vec3(FWD.x * v.x - FWD.y * v.z, v.y, FWD.y * v.x + FWD.x * v.z); }
#endif
