import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // three + rapier (WASM embutido) são grandes por natureza
  build: { target: 'es2022', chunkSizeWarningLimit: 5000 },
});
