import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2020',
    emptyOutDir: false,
    outDir: 'dist',
    lib: {
      entry: 'src/main/code.ts',
      name: 'FigGridV3Plugin',
      formats: ['iife'],
      fileName: () => 'code.js'
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true
      }
    }
  }
});
