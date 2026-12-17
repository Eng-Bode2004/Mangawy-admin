import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// In dev, the dashboard calls /api/v1 and Vite forwards it to the backend
// (server to server, so the backend's CORS list doesn't matter here).
// Default: the deployed backend. For the throwaway local one (`bun run dev:memory`):
//   API_PROXY=http://localhost:4000 npm run dev
const LIVE_API = 'https://mangawy-backend-mangawy.cloud.thalmet.com';
const apiTarget = (process.env.API_PROXY ?? LIVE_API).replace(/\/+$/, '');

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  define: { 'import.meta.env.VITE_API_TARGET': JSON.stringify(apiTarget) },
  server: {
    port: 5190,
    strictPort: true,
    proxy: { '/api': { target: apiTarget, changeOrigin: true, secure: true } },
  },
  preview: { port: 5190, strictPort: true },
});
