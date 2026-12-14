import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const api = 'http://127.0.0.1:' + Number(process.env.PORT || 4173);
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key}',
        '**/.git/**',
        '**/.lignia/**',
        '**/*.sqlite*',
        '**/tmp/*.{wav,aiff}',
        '**/output/*.zip',
      ],
    },
    proxy: { '/api': api, '/socket.io': { target: api, ws: true } },
  },
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1500 },
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
});
