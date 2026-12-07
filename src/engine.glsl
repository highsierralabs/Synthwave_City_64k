// The engine's own program (DEV only): copies a texture into the current target, clamped, gamma
// 2.2 out, alpha 1. devBlit() in src/engine.ts; the harness's default post. Owner: T00.
#ifdef FS
in vec2 vUv;
void main() {
  O = vec4(pow(clamp(texture(T0, vUv).rgb, 0.0, 1.0), vec3(0.4545)), 1.0);
}
#else
out vec2 vUv;
void main() {
  gl_Position = screen();
  vUv = gl_Position.xy * 0.5 + 0.5;
}
#endif
