import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    target: ['chrome90', 'safari15', 'firefox90'],
    rolldownOptions: {
      input: {
        home: resolve(import.meta.dirname, 'index.html'),
        car: resolve(import.meta.dirname, 'car/index.html'),
      },
    },
  },
});
