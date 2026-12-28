import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // Bind to every interface so the sandbox preview proxy can reach us.
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    hmr: { clientPort: 443 },
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
  },
});
