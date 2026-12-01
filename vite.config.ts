import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { defineConfig } from 'vite';

const requireFromConfig = createRequire(import.meta.url);
const operaWasm = resolve(dirname(requireFromConfig.resolve('spine-opera-mediapipe')), 'wasm');

export default defineConfig({
  base: './',
  appType: 'mpa',
  resolve: {
    alias: {
      'spine-opera-mediapipe-wasm': operaWasm,
    },
  },
  optimizeDeps: {
    // MediaPipe loads these assets by URL as classic scripts.
    exclude: ['spine-opera-mediapipe-wasm'],
  },
  server: {
    port: 46105,
  },
  build: {
    rolldownOptions: {
      input: {
        opera: resolve(import.meta.dirname, 'index.html'),
        pose: resolve(import.meta.dirname, 'test/index.html'),
        operaDemo: resolve(import.meta.dirname, 'references/spine_opera_motion.html'),
      },
    },
  },
});
