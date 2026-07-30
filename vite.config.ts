import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function inlineFigmaUi(): Plugin {
  return {
    name: 'inline-figma-ui',
    apply: 'build',
    closeBundle() {
      const distDir = join(process.cwd(), 'dist');
      const htmlPath = join(distDir, 'ui.html');
      let html = readFileSync(htmlPath, 'utf8');

      html = html.replace(
        /<script type="module"(?: crossorigin)? src="\.?\/assets\/([^"]+)"><\/script>/g,
        (_, fileName: string) => `<script type="module">${readFileSync(join(distDir, 'assets', fileName), 'utf8')}</script>`
      );

      html = html.replace(
        /<link rel="stylesheet"(?: crossorigin)? href="\.?\/assets\/([^"]+)">/g,
        (_, fileName: string) => `<style>${readFileSync(join(distDir, 'assets', fileName), 'utf8')}</style>`
      );

      writeFileSync(htmlPath, html);

      try {
        rmSync(join(distDir, 'assets'), { recursive: true, force: true });
      } catch {
        // Keeping assets is harmless if the directory is already gone.
      }
    }
  };
}

export default defineConfig({
  plugins: [react(), inlineFigmaUi()],
  build: {
    target: 'es2020',
    emptyOutDir: true,
    outDir: 'dist',
    rollupOptions: {
      input: {
        ui: 'ui.html'
      },
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]'
      }
    }
  }
});
