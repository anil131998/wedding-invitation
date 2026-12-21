import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative links, so the site works at any address, including a GitHub Pages subfolder
  build: { chunkSizeWarningLimit: 700 }, // Three.js alone is over the default 500 kB
});
