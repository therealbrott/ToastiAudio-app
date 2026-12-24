import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
export default defineConfig({
  root: 'src/ui', base: './', plugins: [svelte()], worker: { format: 'es' },
  build: { outDir: '../../dist-ui', emptyOutDir: true, target: 'chrome140', chunkSizeWarningLimit: 2000 },
});
