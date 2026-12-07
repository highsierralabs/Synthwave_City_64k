// DEV only (plans/T03-post.md M1): copies the test card (RGBA32F on T0) into the scene target as
// it is, values above 1, NaN and infinity included. Not shipped: card.ts imports it inside DEV code.
// Owner: T03.
#ifdef FS
void main() {
  O = texelFetch(T0, ivec2(gl_FragCoord.xy / uRes.xy * vec2(textureSize(T0, 0))), 0);
}
#else
void main() {
  gl_Position = screen();
}
#endif
