import { defineConfig } from 'vite';

export default defineConfig({
  base: '/raiden-sky-storm/',
  build: {
    target: 'es2020',
    outDir: 'dist',
    sourcemap: false,
  },
});
