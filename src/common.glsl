// The shared GLSL (architecture.md 4.1). Owner: T00. Frozen; everyone else reads.
//
// Every program is one text serving both stages, compiled by prog() in src/gl.ts as:
//   "#version 300 es" + precision (highp everywhere) + the program's defines (FAR, MIRROR, ...)
//   + (fragment only) "#define FS" + this file + the program's own text.
// Fragment-only code here sits inside #ifdef FS, vertex-only code in its #else.
//
// "Render space": x and z relative to the camera (each anchor wrapped to the copy of the tile
// nearest the camera), y absolute. The camera is at (0, uCam.y, 0); uVP takes render space to clip
// space. In the mirror pass uCam.y is negative and the basis (uRight, uUp, uFwd) is the mirror
// camera's, so helpers that face the camera, fog and ray() are right in both passes.
//
// Names are long on purpose; tools/glslmin renames all of them. Reserved, never renamed: F, T0..T7,
// X0..X3, FS, main, and the build's defines (FAR, MIRROR, DEV, FEAT_*). The hashes, the noise,
// place() and the fog are the original's (src/contracts/glsl.ts at 9e8f90c), bit for bit.

// ---- constants, mirrored from src/contracts.ts (tests/contracts keeps them equal) ---------------
const float TILE = 6400.0;
const float CELL = 160.0;
const float CELLS = 40.0;
const float AVENUE_EVERY = 4.0;
const float ST_CORRIDOR = 12.0;
const float ST_ROAD = 8.0;
const float AV_CORRIDOR = 20.0;
const float AV_ROAD = 14.0;
const float AV_MEDIAN = 2.0;
const float LOOP = 4096.0;
const float PI = 3.141592653589793;
const float TAU = 6.283185307179586;

// ---- the uniform block (design 4.2). Slots in src/contracts.ts (U_*). -----------------------------
layout(std140) uniform F {
  mat4 uVP;        // view-projection of this pass
  mat4 uMirrorVP;  // view-projection of the mirror camera (both passes)
  vec4 uCam;       // x, z camera in tile coordinates; y height (negative in the mirror pass); w pass 0 main, 1 mirror
  vec4 uTime;      // x seconds in [0, LOOP); y loop phase; z beats mod 64; w pulse (1 - fract(beat))^3
  vec4 uBeat;      // x bar phase; y floor(beat) mod 16; z energy; w station
  vec4 uRes;       // xy target size in pixels (this pass); z tier 0..2; w density
  vec4 uFade;      // x R0; y R1; z metres per pixel at 1 m in the main view
  vec4 uRight;     // xyz camera right (this pass); w tan of the horizontal half field of view
  vec4 uUp;        // xyz camera up (this pass); w tan of the vertical half field of view
  vec4 uFwd;       // xyz camera forward (this pass)
  vec4 uLook;      // x wetness; y CRT amount; z motion (1, 0.25 reduced)
  vec4 uFog;       // x uniform density /m; y extra density at the ground /m; z height falloff /m; w cap
  vec4 uSun;       // xyz unit vector to the sun
  vec4 uLevel;     // x stars; y exposure; z glow
  vec4 uSkyTop;
  vec4 uSkyMid;
  vec4 uSkyHorizon;
  vec4 uSunTop;    // sun disc colours, HDR
  vec4 uSunBottom;
  vec4 uFogWarm;   // fog colour towards the sun
  vec4 uFogCool;   // and away from it
  vec4 uAmbient;   // lift for unlit surfaces
  vec4 uPal[8];    // the palette times the mood's tint
};

// Texture units (contracts.ts TEX_*): T0 pass input, T1 mirror image, T2 cells, T3 billboard atlas,
// T4 instance records of the set being drawn, T5..T7 post.
uniform sampler2D T0;
uniform sampler2D T1;
uniform highp sampler2D T2;
uniform sampler2D T3;
uniform highp sampler2D T4;
uniform sampler2D T5;
uniform sampler2D T6;
uniform sampler2D T7;

// ---- hashes: integer based, identical on every GPU --------------------------------------------------
// Feed them exact values: floor()ed cell indices, integer seeds, ids. -0 hashes as 0.
uint bits(float v) { return floatBitsToUint(v == 0.0 ? 0.0 : v); }
uint hashu(uint x) {
  x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16;
  return x;
}
// Top 24 bits to [0, 1).
float unit(uint h) { return float(h >> 8) * (1.0 / 16777216.0); }
float hash11(float p) { return unit(hashu(bits(p))); }
float hash21(vec2 p) { return unit(hashu(bits(p.x) ^ hashu(bits(p.y)))); }
float hash31(vec3 p) { return unit(hashu(bits(p.x) ^ hashu(bits(p.y) ^ hashu(bits(p.z))))); }
vec2 hash22(vec2 p) {
  uint h = hashu(bits(p.x) ^ hashu(bits(p.y)));
  return vec2(unit(h), unit(hashu(h)));
}
vec3 hash33(vec3 p) {
  uint h = hashu(bits(p.x) ^ hashu(bits(p.y) ^ hashu(bits(p.z))));
  uint h2 = hashu(h);
  return vec3(unit(h), unit(h2), unit(hashu(h2)));
}
// Smooth value noise, 0..1.
float noise(vec2 p) {
  vec2 i = floor(p), u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  return 0.5 * noise(p) + 0.3 * noise(p * 2.03 + 17.0) + 0.2 * noise(p * 4.01 + 43.0);
}

// ---- palette ------------------------------------------------------------------------------------------
// Neon colour by palette index 0..7, mood tint included (contracts.ts PAL_*).
vec3 pal(float index) { return uPal[int(clamp(index, 0.0, 7.0) + 0.5)].rgb; }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// ---- time -------------------------------------------------------------------------------------------
// Laps of a lane motion at the current loop phase: n * uTime.y with the phase split into its top
// 12 bits and the rest, so a large n keeps float precision (the original's at_laps). Integer n.
float laps(float n) {
  float hi = floor(uTime.y * 4096.0) / 4096.0;
  return fract(n * hi) + n * (uTime.y - hi);
}
// Position along a lane, 0..1, seamless over the loop: fract(n laps + phase).
float lap(float n, float phase) { return fract(laps(n) + phase); }

// ---- the wrapped world ------------------------------------------------------------------------------
// Nearest copy of a tile position, relative to the camera: each component in -TILE/2 .. TILE/2.
vec2 wrap(vec2 tileXZ) {
  vec2 d = tileXZ - uCam.xz;
  return d - TILE * floor(d / TILE + 0.5);
}
// Far-fade factor for a camera-relative offset: 1 near, 0 at and beyond R1.
float farFade(vec2 relXZ) { return 1.0 - smoothstep(uFade.x, uFade.y, length(relXZ)); }
// Places an object. anchor: its tile position (the wrap and the far fade are taken from it, so the
// object stays whole). local: this vertex's offset from the anchor. Returns render space. Heights
// sink between R0 and R1; beyond R1 the object collapses to a point and draws nothing.
vec3 place(vec3 anchor, vec3 local) {
  vec2 d = wrap(anchor.xz);
  float k = farFade(d);
  float alive = step(0.0005, k);
  return vec3(d.x + local.x * alive, (anchor.y + local.y) * k, d.y + local.z * alive);
}

// ---- fog ----------------------------------------------------------------------------------------------
// Fog colour for a view direction: warm towards the sun, cool away from it.
vec3 fogColor(vec3 dir) {
  vec2 h = dir.xz / max(length(dir.xz), 1e-4);
  vec2 s = uSun.xz / max(length(uSun.xz), 1e-4);
  float t = 0.5 + 0.5 * dot(h, s);
  return mix(uFogCool.rgb, uFogWarm.rgb, t * t);
}
// Fog amount 0..1 between the camera and a render-space position: exponential, its density
// integrated along the ray through the height falloff. |camera height| makes it right in the mirror.
float fogAmount(vec3 p) {
  float yc = abs(uCam.y);
  float dist = length(p - vec3(0.0, uCam.y, 0.0));
  float dy = p.y - yc;
  float k = uFog.z;
  float a = exp(-k * yc);
  float b = exp(-k * max(p.y, 0.0));
  float mean = abs(dy) > 1.0 ? (a - b) / (k * dy) : a;
  float tau = dist * (uFog.x + uFog.y * mean);
  return min(1.0 - exp(-tau), uFog.w);
}
// Applies fog to an opaque colour at a render-space position. Additive colour is not fogged: scale
// it by 1.0 - fogAmount(p) instead (fog() would add the fog colour a second time).
vec3 fog(vec3 color, vec3 p) {
  vec3 v = p - vec3(0.0, uCam.y, 0.0);
  return mix(color, fogColor(normalize(v)), fogAmount(p));
}

// ---- the street grid (mirrors src/contracts.ts) -------------------------------------------------
float isAvenue(float index) { return 1.0 - step(0.5, mod(index, AVENUE_EVERY)); }
// For one tile coordinate: x index of the nearest grid line (0..CELLS-1), y signed distance to its
// centre line in metres, z 1 if that line is an avenue. y jumps by CELL mid-block: do not take
// fwidth across that jump.
vec3 gridLine(float c) {
  float index = floor(c / CELL + 0.5);
  float d = c - index * CELL;
  index = mod(index, CELLS);
  return vec3(index, d, isAvenue(index));
}
float corridorHalf(float avenue) { return mix(ST_CORRIDOR, AV_CORRIDOR, avenue); }
float roadHalf(float avenue) { return mix(ST_ROAD, AV_ROAD, avenue); }
// Cell (0..CELLS-1 on each axis) holding a tile position, and that cell's bytes (0..255):
// r district, g palette index, b tallest box / 4 m, a seed (contracts.ts CB_*).
ivec2 cellOf(vec2 tileXZ) { return ivec2(mod(floor(tileXZ / CELL), CELLS)); }
vec4 cellData(ivec2 cell) { return texelFetch(T2, cell, 0) * 255.0; }

// ---- filtering (take fw = fwidth(coordinate) BEFORE any fract or branch) ---------------------------
// A line of half-width w centred on d = 0, antialiased; thinner than a pixel it dims instead of aliasing.
float line(float d, float w, float fw) {
  fw = max(fw, 1e-5);
  float ww = max(w, fw);
  return (1.0 - smoothstep(ww - fw, ww + fw, abs(d))) * (w / ww);
}
// A repeating pulse of period 1, on for x in [0, duty), box-filtered over a footprint fw.
float pulse(float x, float duty, float fw) {
  fw = max(fw, 1e-5);
  float a = x - 0.5 * fw, b = x + 0.5 * fw;
  float ia = floor(a) * duty + min(fract(a), duty);
  float ib = floor(b) * duty + min(fract(b), duty);
  return clamp((ib - ia) / fw, 0.0, 1.0);
}
// 1 where detail of size cellSize (same units as fw) is resolvable, 0 under about 1.5 pixels.
// Mix a pattern towards its average with it.
float detail(float cellSize, float fw) { return 1.0 - smoothstep(0.35, 0.7, fw / max(cellSize, 1e-5)); }

#ifdef FS
// ---- fragment only ----------------------------------------------------------------------------------
out vec4 O;

// World direction of this fragment's view ray, for full-screen passes (the sky). Right in the
// mirror pass, where the basis is the mirror camera's.
vec3 ray() {
  vec2 u = gl_FragCoord.xy / uRes.xy * 2.0 - 1.0;
  return normalize(uFwd.xyz + u.x * uRight.w * uRight.xyz + u.y * uUp.w * uUp.xyz);
}

#else
// ---- vertex only ------------------------------------------------------------------------------------
// The instance's list entry (a record id, or whatever the layer encoded in its own list), from the
// set's list through drawSet. 0 in a draw without a list.
layout(location = 0) in float ID;

// Texel n of record id of the set being drawn (its record texture is on unit 4: REC_ROW = 64
// records per row, so the row's width / 64 is the texels per record).
vec4 recAt(int id, int n) {
  int k = textureSize(T4, 0).x >> 6;
  return texelFetch(T4, ivec2((id & 63) * k + n, id >> 6), 0);
}
// Texel n of this instance's record (the list entry is the record id).
vec4 rec(int n) { return recAt(int(ID), n); }

// Clip position of a render-space point.
vec4 project(vec3 p) { return uVP * vec4(p, 1.0); }

// Corner of a quad from gl_VertexID, 6 vertices per quad, both coordinates in -1..1.
vec2 quad() {
  int c = int[6](0, 1, 2, 2, 1, 3)[gl_VertexID % 6];
  return vec2(c & 1, c >> 1) * 2.0 - 1.0;
}
// Unit box from gl_VertexID, 36 vertices: x and z in -1..1, y in 0..1 (it stands on its base).
// n is the outward face normal. Counter-clockwise from outside. Faces -x +x -y +y -z +z.
vec3 cube(out vec3 n) {
  float s = float(gl_VertexID / 6 & 1) * 2.0 - 1.0;
  vec3 e = vec3(equal(ivec3(gl_VertexID / 12), ivec3(0, 1, 2)));
  vec2 q = quad();
  n = e * s;
  vec3 p = n + e.zxy * q.x * s + e.yzx * q.y;
  p.y = p.y * 0.5 + 0.5;
  return p;
}
// Full-screen triangle at the far plane, 3 vertices. Draw with state SKY (depth LEQUAL) or FULL.
vec4 screen() {
  return vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 1.0, 1.0);
}
// Camera-facing sprite. centre: render space; corner: -1..1 on each axis; size: half-size, metres.
vec3 sprite(vec3 centre, vec2 corner, float size) {
  return centre + (uRight.xyz * corner.x + uUp.xyz * corner.y) * size;
}
// Half-size in metres that covers at least minPixels pixels at this render-space position.
float minSize(vec3 centre, float size, float minPixels) {
  return max(size, minPixels * length(centre - vec3(0.0, uCam.y, 0.0)) * uFade.z);
}
// A ribbon that turns about its own axis to face the camera (beams, trails). point: render space on
// the axis; axis: unit direction; side: -1..1 across; halfWidth: metres. Draw with culling off.
vec3 ribbon(vec3 point, vec3 axis, float side, float halfWidth) {
  vec3 right = cross(axis, vec3(0.0, uCam.y, 0.0) - point);
  float len = length(right);
  right = len > 1e-4 ? right / len : vec3(1.0, 0.0, 0.0);
  return point + right * side * halfWidth;
}
// The ribbon's end-on gain: 0 when the camera looks nearly along the axis, 1 side-on.
float ribbonFacing(vec3 point, vec3 axis) {
  vec3 toCam = normalize(vec3(0.0, uCam.y, 0.0) - point);
  return smoothstep(0.02, 0.25, length(cross(axis, toCam)));
}
#endif
