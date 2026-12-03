import { defineConfig } from 'vite';

export default defineConfig({
  // Keep built assets portable under a GitHub Pages repository subpath.
  base: './',
  server: { host: '0.0.0.0' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.replaceAll('\\', '/').includes('/node_modules/three/')) return 'three';
        },
      },
    },
  },
});
