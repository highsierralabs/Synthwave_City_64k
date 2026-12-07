// Unit tests are pure logic in the node environment: tests/**/*.test.ts and tests/**/*.test.mjs.
// They test every feature whatever the release has switched off: src/features.ts is loaded with
// every switch on (the build's own switch handling is tested from the file on disk in
// tests/engine/features.test.mjs).
export default {
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.mjs'],
  },
  define: { DEV: 'true' },
  plugins: [{
    name: 'all-features-on',
    enforce: 'pre',
    transform(code, id) {
      if (id.split('\\').join('/').endsWith('/src/features.ts')) return code.replace(/= false;/g, '= true;');
    },
  }],
};
