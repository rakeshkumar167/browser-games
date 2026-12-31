import { defineConfig } from 'vitest/config';
// The build goes to ../fracture, where the arcade serves it. Files keep plain names: its CDN holds the page for some minutes, and an old page must still find its code after a release.
const plain = { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' };
export default defineConfig({
  base: './',
  build: { outDir: '../fracture', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 6000, rolldownOptions: { output: plain } },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000 },
});
