// The beams (plans/T09-beams.md): one program for every ribbon and every flare, drawn from the
// beams set's list with 102 vertices an instance: vertices 0..95 are the ribbon (16 segments of
// two triangles), 96..101 the flare at the emitter. Additive, so drawing the flares in the same
// draw as the ribbons changes no pixel. Compiled after dir.glsl (beamDir). Owner: T09.
//   MIRROR          the mirror pass: only the pillars' prefix of the list is drawn; no shimmer.
//
// Light (architecture 3.7): a ribbon is a large see-through area and additive light stacks, so the
// body of a beam stays near L1; only its thin core and the flares reach L2 and L3. Fog only dims
// additive light. Uniforms the original named: uLoop = uTime.y, its uBeat.x (the beat's pulse) =
// uTime.w, its uBeat.y (bar phase) = uBeat.x, uGlow = uLevel.z, uMotion = uLook.z.

#ifdef FS
flat in vec4 vK;  // kind (0 searchlight, 1 pillar, 2 laser; 3 more for a flare), palette, seed 0..4095, gain
flat in vec4 vS;  // length, radius at the emitter, radius at the far end; w: where the strip ends, or a flare's glint
in vec4 vC;       // ribbon: across -1..1, along 0..1, thin-line factor, view gain; flare: corner xy
in vec3 vP;       // render space

#ifdef FEAT_BEAM_MOTES
// Rare bright motes drifting along the beam: a few cells of a grid in beam space hold a twinkling
// dot, faded out before a dot is under a couple of pixels.
float motes(float s, float x, float seed, float cell, float lanes, float speed, float rarity, float fs) {
  float k = detail(cell * 0.2, fs);
  if (k <= 0.0) return 0.0;
  vec2 g = vec2(s / cell - uTime.x * speed, (x * 0.5 + 0.5) * lanes);
  vec3 h = hash33(vec3(floor(g), seed));
  vec2 q = fract(g) - 0.5 - (h.yz - 0.5) * 0.5;
  float tw = 0.5 + 0.5 * sin(uTime.x * (2.0 + 9.0 * h.y) + h.z * TAU);
  return step(rarity, h.x) * exp(-dot(q, q) * 70.0) * tw * tw * k;
}
#endif

void main() {
  // Derivatives first, before anything branches on per-pixel data.
  float fw = fwidth(vC.y);
  float fs = fw * vS.x;
  float kind = vK.x;
  float seed = vK.z;
  vec3 tint = pal(vK.y);
  // Under MSAA a varying is extrapolated outside its triangle: clamp before pow and sqrt.
  float x = clamp(vC.x, -1.0, 1.0);
  float t = clamp(vC.y, 0.0, 1.0);
  float s = t * vS.x;
  float edge = 1.0 - x * x;
  // r >= the emitter radius (t is clamped and a beam only widens), so pow(vS.y / r) is safe.
  float r = mix(vS.y, vS.z, t);
  float g = vK.w;
  vec3 col = vec3(0.0);
  if (kind > 2.5) {
    // The flare: a hot core, a glow and the thin horizontal streak of the era, never under a pixel.
    float d = length(vC.xy);
    float rim = max(1.0 - d, 0.0);
    float glow = rim * rim * rim;
    float streak = 0.0;
#ifdef FEAT_BEAM_STREAK
    float sw = max(0.033, fw);
    float sy = vC.y / sw;
    streak = exp(-sy * sy) * (0.033 / sw) * rim * rim;
#endif
    float glint = vS.w;
    col = kind > 4.5 ? mix(tint, vec3(1.0), 0.4) * exp(-d * d * 30.0) * (4.0 + 20.0 * glint) + tint * glow * 0.5
        : kind > 3.5 ? mix(tint, vec3(1.0), 0.5) * exp(-d * d * 150.0) * 7.0 + tint * (glow * 0.34 + streak * 0.5) * (1.0 + 0.35 * uTime.w * uLook.z)
        : mix(tint, vec3(1.0), 0.5) * exp(-d * d * 45.0) * (4.5 + 5.0 * glint) + tint * (glow * 0.35 + streak * (0.3 + 1.5 * glint));
  } else {
    // Seen end-on a ribbon fades and the flare takes over; it fades out as the viewer flies in.
    g *= clamp(vC.z, 0.0, 1.0) * clamp(vC.w, 0.0, 1.5) * smoothstep(1.5 * r, 6.0 * r + 15.0, length(vP - vec3(0.0, uCam.y, 0.0)))
       * (1.0 - smoothstep(vS.w - 0.1, vS.w, t));
    if (g > 1e-4) {
      // The shimmer's one value noise a pixel (haze drifting up a pillar, puffs up a searchlight; the
      // original's two fbm fields at one scale between theirs), its average where a pixel spans 8 m.
      float n = 0.5;
#ifndef MIRROR
      if (fs < 8.0) n = mix(0.5, noise(vec2(s / 80.0 - uTime.x * 0.75, s / 330.0 + x * 1.2 + seed)), 0.7);
#endif
      if (kind > 1.5) {
        // A hair line: a narrow gaussian, nearly constant along, a sparkle running outwards.
        float core = exp(-x * x * 5.5) * edge;
        float spark = detail(3.0, fs);
        if (spark > 0.0) {
          float k = noise(vec2(s / 3.0 - uTime.x * 26.0, seed));
          k *= k;
          spark *= k * k * 4.0;
        }
        col = mix(tint, vec3(1.0), 0.25 * core) * core * (1.5 + 1.6 * spark)
            * mix(1.0, 0.5, t) * (1.0 - smoothstep(0.6, 1.0, t)) * smoothstep(0.0, 0.003, t);
      } else if (kind > 0.5) {
        // A column: a hot thread, a core about a radius wide and a glow that reaches zero at the
        // ribbon's edge; bands rising slowly, a pulse climbing it once a bar, a swell on the beat.
        float u = x * 5.0;
        float glow = 0.87 * exp(-u * u * 0.06) * edge;
        float core = exp(-u * u * 0.4);
        float hot = exp(-u * u * 6.0);
        float bands = (0.74 + 0.26 * sin(TAU * (s / 230.0 - uTime.x * 0.105))) * (0.86 + 0.14 * sin(TAU * (s / 61.0 - uTime.x * 0.41 + fract(seed * 0.618))));
        float shimmer = 1.0;
#ifndef MIRROR
        bands = mix(0.74, bands, detail(61.0, fs));
        // Rays: two sines across the column at unrelated rates, in place of a second noise.
        shimmer = (0.45 + 1.1 * n) * (1.0 + 0.09 * sin(u * 3.7 + seed + uTime.x * 1.4 + s * 0.006) - 0.09 * sin(u * 5.3 - seed + uTime.x * 0.9 - s * 0.004));
#endif
        float dp = (t - uBeat.x) * 14.0;
        float body = (1.5 * hot + 1.5 * core + glow) * bands * shimmer * (1.0 + 0.3 * uTime.w * uLook.z)
                   + (core + 0.35 * glow) * exp(-dp * dp) * 0.6 * uLook.z;
#ifdef FEAT_BEAM_MOTES
#ifndef MIRROR
        body += motes(s, x, seed, 14.0, 9.0, 1.6, 0.95, fs) * edge * 2.2;
#endif
#endif
        col = mix(tint, vec3(1.0), 0.2 * core + 0.3 * hot) * body
            * exp(-1.3 * t) * (1.0 - smoothstep(0.5, 1.0, t)) * smoothstep(0.0, 0.003, t);
      } else {
        // A searchlight: the chord through a soft cone and a tighter core, thinning as it widens;
        // long rays waver across it and haze drifts up it.
        float core = exp(-x * x * 9.0);
        float light = 0.9 * (edge * sqrt(edge) + core)
                    * (0.35 + 1.3 * (0.5 + 0.15 * sin(x * 9.4 + seed + uTime.x * 2.2 + s * 0.016) + 0.1 * sin(x * 22.0 - seed - uTime.x * 5.0 - s * 0.038)))
                    * (0.15 + 1.7 * n);
#ifdef FEAT_BEAM_MOTES
        light += motes(s, x, seed, 10.0, 4.0, 1.0, 0.9, fs) * edge * 6.0;
#endif
        col = mix(tint, vec3(1.0), 0.35 * core) * light
            * pow(vS.y / r, 0.6) * exp(-1.9 * t) * (1.0 - smoothstep(0.55, 1.0, t)) * smoothstep(0.0, 0.003, t);
      }
    }
  }
  O = vec4(max(col * g * (1.0 - fogAmount(vP)), 0.0), 1.0);
}

#else
flat out vec4 vK;
flat out vec4 vS;
out vec4 vC;
out vec3 vP;

void main() {
  vec4 a = rec(0), b = rec(1), c = rec(2);
  float kind = a.w;
  float seed = floor(c.y * 4096.0);
  vec3 dir = beamDir(rec(3), rec(4), rec(5), rec(6), c.z, uTime.y);
  vec3 eye = vec3(0.0, uCam.y, 0.0);
  vec2 q = quad();
  // The anchor is the emitter, so the whole beam wraps and sinks as one object.
  vec3 p0 = place(a.xyz, vec3(0.0));
  vec3 p;
  // A flicker (20% at about 5 Hz) for laser lines and every flare.
  float flick = 1.0 - 0.2 * uLook.z * noise(vec2(uTime.x * 5.5, seed));
  vK = vec4(kind, c.x, seed, b.w * uLevel.z);
  vS = b;
  if (gl_VertexID < 96) {
    // Rows sit closer near the emitter, where the beam is brightest and narrowest. The strip stops
    // where the light along it has fallen to 1/64 of its value at the emitter (a searchlight's
    // sooner the wider it opens), and the fragment fades it to zero over the last tenth: fog can
    // leave a far emitter dimmer than its near end, so a bare cut would show.
    float u = (float(gl_VertexID / 6) + q.y * 0.5 + 0.5) / 16.0;
    float end = kind > 1.5 ? 0.96 : kind > 0.5 ? 0.93 : 0.89 - 0.0018 * b.z;
    float t = u * (0.4 + 0.6 * u) * end;
    vS.w = end;
    vec3 d = place(a.xyz, dir * b.x) - p0;
    float len = length(d);
    vec3 axis = len > 1e-3 ? d / len : vec3(0.0, 1.0, 0.0);
    vec3 pt = p0 + d * t;
    float w = mix(b.y, b.z, t) * (kind > 1.5 ? 4.0 : kind > 0.5 ? 5.0 : 1.0);
    // Never thinner than a pixel or so: widened, and dimmed by the same factor.
    float wPix = minSize(pt, w, 1.3);
    // Seen nearly end-on the ribbon fades (and a row that adds nothing collapses); a little before
    // that the longer path through the beam makes it brighter.
    float sinA = length(cross(axis, normalize(eye - pt)));
    float gain = smoothstep(0.02, 0.25, sinA) * (1.5 - 0.5 * smoothstep(0.3, 0.95, sinA));
    p = ribbon(pt, axis, q.x, gain < 0.004 ? 0.0 : wPix);
    vC = vec4(q.x, t, w / wPix, gain);
    if (kind > 1.5) vK.w *= flick;
  } else {
    // The flare: lifted towards the viewer so the roof it stands on does not slice it; a
    // searchlight's grows and glints as the beam sweeps past the viewer.
    vec3 toCam = eye - p0;
    float dist = max(length(toCam), 1e-3);
    toCam /= dist;
    float glint = kind == 1.0 ? 0.0 : pow(max(dot(dir, toCam), 0.0), kind > 1.5 ? 220.0 : 28.0);
    float size = kind > 1.5 ? 3.5 : kind > 0.5 ? b.y * 13.0 : 7.0 + 14.0 * glint;
    float sizePix = minSize(p0, size, kind == 1.0 ? 6.0 : 3.0);
    float thin = size / sizePix;
    float alive = farFade(wrap(a.xz));
    // The quad stops at 0.75 of the flare's radius, where its glow is under 2% of the core's.
    q *= 0.75;
    p = sprite(p0 + toCam * min(min(sizePix, 8.0), dist * 0.5), q, sizePix * alive);
    vC = vec4(q, 0.0, 0.0);
    vK.x += 3.0;
    vK.w *= thin * thin * alive * c.w * flick;
    vS.w = glint;
  }
  vP = p;
  gl_Position = project(p);
}
#endif
