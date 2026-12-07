// The harness's default post: copies the scene into the canvas, clamped, gamma 2.2 out, alpha 1.
// Not shipped; it runs in packed harness builds too (verify), where the engine's DEV blit is gone. Owner: T00.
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
