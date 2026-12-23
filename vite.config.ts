import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { render, type Content, type Photos } from './src/render.ts';

// Puts the finished invitation into index.html, so it shows before any script runs.
function invitation(): Plugin {
  const read = <T>(file: string): T => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
  return {
    name: 'invitation',
    transformIndexHtml(html) {
      const page = render(read<Content>('./src/content.json'), read<Photos>('./src/photos.gen.json'));
      return html.replace('<!--meta-->', page.meta).replace('<!--sections-->', page.html);
    },
    handleHotUpdate({ file, server }) {
      if (/content\.json|photos\.gen\.json|render\.ts|ornaments\.ts/.test(file)) server.ws.send({ type: 'full-reload' });
    },
  };
}

export default defineConfig({
  base: './', // relative links, so the site works at any address, including a GitHub Pages subfolder
  plugins: [invitation()],
});
