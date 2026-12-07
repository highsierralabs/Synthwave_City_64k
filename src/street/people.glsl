// People (plans/T07-street-life.md M5; the original's WALKER_VERT, BLOCK_VERT and WALKER_FRAG): one
// upright quad per person, turned to face the camera, opaque with a signed-distance silhouette,
// main pass only. List entries (lanes.ts fillPeople), 16 slots each, slots sub * 16 onwards of:
//   24000 + sub * 6400 + ((axis * 2 + side) * 40 + line) * 40 + block
//                                                          one block face of sidewalk: people walk it
//                                                          curb to curb and back, some stand
//   sub * 1600 + cell                                      a cell: walkers and
//                                                          window-shoppers in its alleys, or on a plaza
//                                                          people on rings, crossing, standing
// The cell's alleys are its records (4 texels; lanes.ts ALLEY). Shrinking from 240 m, gone at 330.
// Owner: T07.
#ifdef FS
in vec3 vP;
in vec2 vQ;           // metres: x across the figure, y up from the feet
flat in vec4 vBody;   // stature, leg swing -1..1, bob, accent variant 0..1
flat in vec4 vLook;   // umbrella, coat, cloth shade
flat in vec3 vAccent;
flat in vec3 vRim;

// Distance to a limb: a segment from a to b whose radius runs from ra to rb.
float limb(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  vec2 pa = p - a, ba = b - a;
  float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * t) - mix(ra, rb, t);
}

void main() {
  vec2 p = vQ;
  float px = fwidth(vQ.x) + 1e-5, py = fwidth(vQ.y) + 1e-5;
  float h = vBody.x, swing = vBody.y, k = h / 1.75, reach = swing * 0.24 * k;
  p.y -= vBody.z;
  // Head, neck, shoulders, a torso narrowing to the hips; legs swing from the hips, arms against them.
  float d = min(min(min(length(p - vec2(0.0, h - 0.11 * k)) - 0.1 * k,
    limb(p, vec2(0.0, 0.8 * h), vec2(0.0, 0.88 * h), 0.05 * k, 0.045 * k)),
    limb(p, vec2(-0.11 * k, 0.79 * h), vec2(0.11 * k, 0.79 * h), 0.065 * k, 0.065 * k)),
    limb(p, vec2(0.0, 0.75 * h), vec2(0.0, 0.54 * h), 0.15 * k, 0.115 * k));
#ifdef FEAT_COAT
  if (vLook.y > 0.5) d = min(d, limb(p, vec2(0.0, 0.56 * h), vec2(0.0, 0.31 * h), 0.13 * k, 0.185 * k));
#endif
  d = min(min(d, limb(p, vec2(-0.05 * k, 0.52 * h), vec2(reach - 0.03 * k, 0.05 + max(swing, 0.0) * 0.03), 0.095 * k, 0.05 * k)),
    limb(p, vec2(0.05 * k, 0.52 * h), vec2(0.03 * k - reach, 0.05 + max(-swing, 0.0) * 0.03), 0.095 * k, 0.05 * k));
  d = min(min(d, limb(p, vec2(-0.17 * k, 0.78 * h), vec2((-0.2 - swing * 0.12) * k, 0.47 * h), 0.05 * k, 0.038 * k)),
    limb(p, vec2(0.17 * k, 0.78 * h), vec2((0.2 + swing * 0.12) * k, 0.47 * h), 0.05 * k, 0.038 * k));
  // An umbrella: a dome over the head on a thin pole.
  float canopy = max(length(p - vec2(0.0, h + 0.02)) - 0.52, h + 0.2 - p.y);
  if (vLook.x > 0.5) d = min(min(d, limb(p, vec2(0.2 * k, 0.5 * h), vec2(0.0, h + 0.4), 0.012, 0.012)), canopy);
  // Keep a far figure at least a pixel wide.
  d -= 0.35 * px;

  // The block's neon catches the outline: a hairline close by, the whole figure once it is tiny.
  vec3 col = mix(vec3(0.010, 0.008, 0.024), vec3(0.045, 0.04, 0.065), vLook.z) + vRim * smoothstep(-max(0.02, 1.2 * px), 0.0, d) * 0.32;
  // One lit detail: an open jacket's seam, a visor, lit soles, a screen in the hand, or piping.
  float v = vBody.w, chest = step(0.56 * h, p.y) * step(p.y, 0.77 * h);
  vec3 glow = v < 0.28 ? vAccent * line(p.x, 0.012, px) * chest * 2.6
    : v < 0.5 ? vAccent * line(p.x, 0.08 * k, px) * line(p.y - h + 0.1 * k, 0.016, py) * 3.2
    : v < 0.7 ? vAccent * line(p.y - 0.045, 0.03, py) * 2.6
    : v < 0.84 ? pal(7.0) * line(p.x - 0.14 * k, 0.03, px) * line(p.y - 0.6 * h, 0.05, py) * 3.0
    : vAccent * line(abs(p.x) - 0.12 * k, 0.011, px) * chest * 2.2;
  glow += vAccent * vLook.x * step(h + 0.2, p.y) * (line(canopy + 0.016, 0.016, px) * 2.4 + 0.1 * step(canopy, 0.0));
  if (d > 0.0) discard;
  O = vec4(fog(col + glow * uLevel.z, vP), 1.0);
}
#else
out vec3 vP;
out vec2 vQ;
flat out vec4 vBody;
flat out vec4 vLook;
flat out vec3 vAccent;
flat out vec3 vRim;

// Share of the full crowd by district: lowrise, midtown, downtown, plaza, mega.
float crowd(float district) {
  return district < 0.5 ? 1.0 : district < 1.5 ? 0.7 : district < 2.5 ? 0.55 : district < 3.5 ? 1.0 : 0.4;
}

void main() {
  int e = int(ID);
  float p = float(gl_InstanceID % 16), show, walked, moving = 1.0;
  vec2 at;
  vec3 r1, r2, r3;
  vec4 cell;
  if (e >= 24000) {
    // A block face of sidewalk: from one cross street's curb to the next.
    e -= 24000;
    p += float(e / 6400 * 16);
    e %= 6400;
    float block = float(e % 40), line = float(e / 40 % 40), axisSide = float(e / 1600), axis = step(1.5, axisSide), side = axisSide - 2.0 * axis;
    float lo = block * CELL + roadHalf(isAvenue(block)) + 1.0, hi = (block + 1.0) * CELL - roadHalf(isAvenue(block + 1.0)) - 1.0;
    // The block it fronts decides how crowded it is and what colour its light is.
    float other = mod(line + side - 1.0, CELLS);
    cell = cellData(ivec2(axis < 0.5 ? vec2(block, other) : vec2(other, block)));
    float id = line + axisSide * 64.0;
    r1 = hash33(vec3(id, block, p));
    r2 = hash33(vec3(id, block, p + 256.0));
    r3 = hash33(vec3(id, block, p + 512.0));
    show = step(p + 0.5, floor(64.0 * uRes.w + 0.5) * crowd(cell.r));
    // Walk the block face there and back for ever; some just stand.
    moving = step(0.16, r2.x);
    float tri = abs(2.0 * lap(floor(12.0 + 11.99 * r1.y) * moving, r1.z) - 1.0), avenue = isAvenue(line);
    float along = mix(lo, hi, tri), across = line * CELL + (side * 2.0 - 1.0) * mix(roadHalf(avenue) + 0.8, corridorHalf(avenue) - 0.8, r1.x);
    at = axis < 0.5 ? vec2(along, across) : vec2(across, along);
    walked = tri * (hi - lo);
  } else {
    // A cell: its block is the cell less the road corridors on its four sides.
    float cx = float(e % 40), cz = float(e % 1600 / 40);
    p += float(e / 1600 * 16);
    cell = cellData(ivec2(cx, cz));
    float share = crowd(cell.r), perCell = floor(240.0 * uRes.w + 0.5);
    vec2 lo = vec2(cx, cz) * CELL + vec2(corridorHalf(isAvenue(cx)), corridorHalf(isAvenue(cz)));
    vec2 hi = vec2(cx + 1.0, cz + 1.0) * CELL - vec2(corridorHalf(isAvenue(cx + 1.0)), corridorHalf(isAvenue(cz + 1.0)));
    float id = cz * 40.0 + cx + 2048.0;
    r1 = hash33(vec3(id, p, 11.0));
    r2 = hash33(vec3(id, p, 12.0));
    r3 = hash33(vec3(id, p, 13.0));
    vec3 r4 = hash33(vec3(id, p, 14.0));
    if (cell.r > 2.5 && cell.r < 3.5) {
      // A plaza: rings round the centre, straight across it, or standing about.
      show = step(p + 0.5, perCell);
      vec2 mid = (lo + hi) * 0.5, halfSize = (hi - lo) * 0.5;
      if (r4.x < 0.7) {
        moving = step(r4.x, 0.55);
        float radius = mix(24.0, 50.0, r4.y);
        float u = lap((r4.z < 0.5 ? -moving : moving) * max(1.0, floor((1.0 + 0.5 * r1.y) * LOOP / (TAU * radius))), r1.z);
        at = mid + radius * vec2(cos(TAU * u), sin(TAU * u));
        walked = u * TAU * radius;
      } else {
        bool along0 = r4.z < 0.5;
        float ha = along0 ? halfSize.x : halfSize.y, hp = along0 ? halfSize.y : halfSize.x;
        float offset = (fract(r4.z * 7.0) < 0.5 ? -1.0 : 1.0) * (22.0 + (hp - 46.0) * r4.y);
        float tri = abs(2.0 * lap(floor(12.0 + 11.99 * r1.y), r1.z) - 1.0);
        float along = 1.0 - ha + (2.0 * ha - 2.0) * tri;
        at = mid + (along0 ? vec2(along, offset) : vec2(offset, along));
        walked = tri * (2.0 * ha - 2.0);
      }
    } else {
      // An alley: slot p belongs to alley place p mod 6 (three per axis); the cell may have fewer.
      float a = p - 6.0 * floor((p + 0.5) / 6.0), axis = step(2.5, a), k = a - 3.0 * axis;
      vec4 centres = recAt(e % 1600, int(axis) * 2), halves = recAt(e % 1600, int(axis) * 2 + 1);
      show = step(k + 0.5, centres.w) * step(floor((p - a) / 6.0 + 0.5) + 0.5, perCell / 6.0 * share);
      float centre = k < 0.5 ? centres.x : k < 1.5 ? centres.y : centres.z, halfW = k < 0.5 ? halves.x : k < 1.5 ? halves.y : halves.z;
      // Some stand at a shop window; the rest walk the alley end to end and back.
      moving = step(0.25, r2.x);
      float tri = abs(2.0 * lap(floor(12.0 + 11.99 * r1.y) * moving, r1.z) - 1.0);
      float l0 = (axis < 0.5 ? lo.x : lo.y) + 0.5, l1 = (axis < 0.5 ? hi.x : hi.y) - 0.5;
      float along = mix(l0, l1, tri);
      float across = (axis < 0.5 ? cz : cx) * CELL + centre + (moving > 0.5
        ? (2.0 * r1.x - 1.0) * max(halfW - 0.9, 0.0) : (r1.x < 0.5 ? -1.0 : 1.0) * max(halfW - 0.7, 0.0));
      at = axis < 0.5 ? vec2(along, across) : vec2(across, along);
      walked = tri * (l1 - l0);
    }
  }
  // Dress the figure from its hashes and stand it upright, turned about the vertical to face the camera.
  float stride = walked * PI / 0.72, scale = (1.0 - smoothstep(240.0, 330.0, length(vec3(wrap(at), uCam.y)))) * show;
  vBody = vec4(mix(1.52, 1.9, r2.y), sin(stride) * moving, abs(sin(stride)) * 0.035 * moving, r2.z);
  vLook = vec4(step(0.86, r3.x), step(0.62, r3.y), r3.z * r3.z, 0.0);
  float c = fract(r3.x * 7.0);
  vAccent = pal(c < 0.3 ? 0.0 : c < 0.6 ? 1.0 : c < 0.75 ? 4.0 : c < 0.87 ? 5.0 : c < 0.95 ? 3.0 : 7.0);
  vRim = pal(cell.g);
  vec2 corner = quad();
  vQ = vec2(corner.x * 0.58, corner.y * 1.3 + 1.3);
  vec3 right = normalize(vec3(uRight.x, 0.0, uRight.z) + vec3(1e-5, 0.0, 0.0));
  vP = place(vec3(at.x, 0.0, at.y), (right * vQ.x + vec3(0.0, vQ.y, 0.0)) * scale);
  gl_Position = project(vP);
}
#endif
