// Far traffic and the light on the road (plans/T07-street-life.md M2; the original's FAR_VERT,
// FAR_FRAG and POOL_FRAG): one quad per road, 80 in all, as wide as the carriageway and 2 R1 long,
// centred on the camera, 4 cm above the road, additive, main pass only. Per pixel: the lane under
// it, the two cars either side, and their light: lamp dots (fading in over 240 to 320 m, where the
// sprites fade out), and at every distance the headlight pool, the tail smear and the underglow.
// Spots are Gaussians whose variance includes the pixel footprint, so they filter themselves.
// Owner: T07.
#ifdef FS
in vec2 vRel;       // render-space x and z
in float vAcross;   // metres from the road's centre line
flat in vec2 vRoad; // axis, grid line

// A soft spot: offset from its centre (along, across), size sigma, pixel footprint fw. Held at
// minPx pixels or more; energy kept when enlarged if keep is 1, brightness kept if 0.
float spot(vec2 at, vec2 sigma, vec2 fw, float minPx, float keep) {
  vec2 s = max(sqrt(sigma * sigma + 0.25 * fw * fw), minPx * fw);
  vec2 u = at / s;
  return exp(-0.5 * dot(u, u)) * mix(1.0, sigma.x * sigma.y / (s.x * s.y), keep);
}

void main() {
  float axis = vRoad.x, line = vRoad.y;
  float relAlong = axis < 0.5 ? vRel.x : vRel.y, relAcross = axis < 0.5 ? vRel.y : vRel.x;
  vec2 fw = max(vec2(fwidth(relAlong), fwidth(vAcross)), 1e-4);

  // The lane under this pixel: lanes 4 m apart from 2 m (street, two a side) or 4 m (avenue, three).
  float av = isAvenue(line);
  float row = axis * 6.0 + step(0.0, vAcross) * 3.0 + clamp(floor((abs(vAcross) - 2.0 - 2.0 * av) / 4.0 + 0.5), 0.0, 1.0 + av);
  vec4 L = laneAt(int(row) * 40 + int(line));
  float dl = vAcross - L.x, dir = sign(L.y), spacing = TILE / max(L.z, 1.0);
  float q = ((axis < 0.5 ? uCam.x : uCam.z) + relAlong) / TILE * L.z - lap(L.y, L.w) * L.z;
  // From the street the wet road throws light forward, not up: faint from the street, plain from the air.
  vec3 col = vec3(0.0);
  for (int j = 0; j < 2; j++) {
    float idxF = floor(q) + float(j);
    float offset = (idxF - q + car(L, line + row * 64.0, row, idxF - L.z * floor((idxF + 0.5) / L.z))) * spacing;
    float halfL = DIMS.x, x = -offset * dir, carAlong = relAlong + offset;
    float dist = max(length(vec3(carAlong, relAcross - dl, uCam.y)), 1.0);
    float facing = -dir * carAlong / dist, lift = uCam.y / dist, pool = mix(0.45, 1.0, smoothstep(0.08, 0.5, lift));
    vec3 head = headColor(), tail = tailColor();
    // Lamps: each end's pair as one dot, held at 0.9 px sigma and dimmed as the sprites are; one lamp on a motorcycle.
    float gain = 1.6 * mix(0.45, 1.0, clamp(0.25 / min(fw.x, fw.y), 0.0, 1.0)) * (KLASS > 2.5 ? 0.55 : 1.0) * smoothstep(480.0, 640.0, dist);
    vec3 c = (head * spot(vec2(x - halfL - 0.3, dl), vec2(0.5), fw, 0.9, 0.0) * headShow(facing, lift) * 6.0
      + tail * spot(vec2(x + halfL + 0.3, dl), vec2(0.5), fw, 0.9, 0.0) * tailShow(facing, lift) * 4.0) * gain;
    // The headlight pool: two beams merging into one widening pool 20 m long; a Gaussian of the same
    // energy once a pixel spans metres along.
    float t = clamp((x - halfL) / 20.0, 0.0, 1.0), w = mix(0.7, 1.74, t) * (KLASS > 2.5 ? 0.6 : 1.0);
    float y = abs(dl) - 0.55 * min(DIMS.z / 0.95, 1.0) * (1.0 - t);
    vec3 road = mix(head, pal(4.0), 0.25) * pool * mix(smoothstep(0.0, 0.06, t) * pow(1.0 - t, 2.4) * exp(-y * y / (w * w)) * 0.7,
      spot(vec2(x - halfL - 6.5, dl), vec2(4.0, 0.8), fw, 0.0, 1.0) * 0.29, smoothstep(1.0, 4.0, fw.x));
    // The red smear behind, and what the car throws under itself.
    road += tail * spot(vec2(x + halfL + 2.0, dl), vec2(1.5, 0.75), fw, 0.0, 1.0) * 0.45 * pool;
    road += underglow() * spot(vec2(x, dl), vec2(halfL * 0.75 + 0.5, 1.1), fw, 0.0, 1.0);
    // Light on the road stays in its lane: faded out towards the lane's edges, so no edge shows.
    col += (c + road * (1.0 - smoothstep(1.2, 2.0, abs(dl)))) * SHOW;
  }
  // Only the two nearest cars are summed; where a pixel spans more of them, make up the rest.
  col *= clamp(1.125 * fw.x / spacing, 1.0, 2.5);
  O = vec4(col * farFade(vRel) * (1.0 - fogAmount(vec3(vRel.x, 0.04, vRel.y))) * uLevel.z, 1.0);
}
#else
out vec2 vRel;
out float vAcross;
flat out vec2 vRoad;
void main() {
  float axis = float(gl_InstanceID / 40), line = float(gl_InstanceID % 40);
  vec2 c = quad(), centre = wrap(vec2(line * CELL));
  float across = c.y * roadHalf(isAvenue(line));
  vec3 p = axis < 0.5 ? vec3(c.x * uFade.y, 0.04, centre.y + across) : vec3(centre.x + across, 0.04, c.x * uFade.y);
  vRel = p.xz;
  vAcross = across;
  vRoad = vec2(axis, line);
  gl_Position = project(p);
}
#endif
