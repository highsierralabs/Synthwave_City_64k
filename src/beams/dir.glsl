// The direction of a beam (plans/T09-beams.md M2): the original's bm_dir, a closed form of the loop
// phase. Every rate is a whole number of cycles per loop, so the motion is seamless over the loop.
// Written in a scalar subset of GLSL (float locals, .x .y .z .w reads, sin, cos, fract, one
// vec3 return) because tests/beams/dir.test.ts translates this file into JavaScript and checks it
// against the original's beamDirection. Owner: T09.
float beamWave(float cyclesPerLoop, float phase, float loop) {
  return sin(TAU * fract(cyclesPerLoop * loop) + phase);
}
// tilt, azim, fan, roll: texels 3 to 6 of the record (src/beams/pack.ts); fanPos: the beam's place
// in its fan; loop: the loop phase 0..1.
vec3 beamDir(vec4 tilt, vec4 azim, vec4 fan, vec4 roll, float fanPos, float loop) {
  float th = tilt.x + tilt.y * beamWave(tilt.z, tilt.w, loop);
  float ph = azim.x + TAU * fract(azim.y * loop) + azim.z * beamWave(azim.w, roll.z, loop);
  float st = sin(th), ct = cos(th), sp = sin(ph), cp = cos(ph);
  float a = fanPos * (fan.x + fan.y * beamWave(fan.z, fan.w, loop));
  float ro = roll.x + TAU * fract(roll.y * loop);
  float cr = cos(ro), sr = sin(ro), ca = cos(a), sa = sin(a);
  // The centre line c = (st cp, ct, st sp), turned by a towards cos(ro) e1 + sin(ro) e2, where
  // e1 = (-sp, 0, cp) and e2 = (ct cp, -st, ct sp) span the plane across c.
  return vec3(ca * st * cp + sa * (sr * ct * cp - cr * sp), ca * ct - sa * sr * st, ca * st * sp + sa * (cr * cp + sr * ct * sp));
}
