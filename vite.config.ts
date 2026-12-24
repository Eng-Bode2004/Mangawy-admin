import { cp, readFile } from 'node:fs/promises';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// In dev, the dashboard calls /api/v1 and Vite forwards it to the backend
// (server to server, so the backend's CORS list doesn't matter here).
// Default: the deployed backend. For the throwaway local one (`bun run dev:memory`):
//   API_PROXY=http://localhost:4000 npm run dev
const LIVE_API = 'https://mangawy-backend-mangawy.cloud.thalmet.com';
const apiTarget = (process.env.API_PROXY ?? LIVE_API).replace(/\/+$/, '');

/** Serves what the PDF reader loads while it opens a file (picture decoders, fonts) under /pdfjs/. */
function pdfReaderFiles(): Plugin {
  const from = path.resolve(import.meta.dirname, 'node_modules/pdfjs-dist');
  let outDir = '';
  return {
    name: 'pdf-reader-files',
    configResolved: (c) => void (outDir = path.resolve(c.root, c.build.outDir)),
    configureServer(server) {
      server.middlewares.use('/pdfjs', (req, res, next) => {
        const file = path.join(from, decodeURIComponent((req.url ?? '').split('?')[0]!));
        if (!file.startsWith(from + path.sep)) return next();
        readFile(file).then((b) => {
          res.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
          res.end(b);
        }, () => next());
      });
    },
    async closeBundle() {
      for (const dir of ['wasm', 'cmaps', 'standard_fonts', 'iccs']) await cp(path.join(from, dir), path.join(outDir, 'pdfjs', dir), { recursive: true });
    },
  };
}

export default defineConfig({
  plugins: [react(), pdfReaderFiles()],
  worker: { format: 'es' },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  define: { 'import.meta.env.VITE_API_TARGET': JSON.stringify(apiTarget) },
  server: {
    port: 5190,
    strictPort: true,
    proxy: { '/api': { target: apiTarget, changeOrigin: true, secure: true } },
  },
  preview: { port: 5190, strictPort: true },
});
