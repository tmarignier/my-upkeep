import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'client',
  // Relative paths so the app works behind the Home Assistant ingress prefix.
  base: './',
  plugins: [react()],
  build: {
    outDir: '../public',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      // A plain '/api' prefix would also catch the client module /api.ts.
      '^/api/': `http://localhost:${process.env['PORT'] ?? '3001'}`,
    },
  },
});
