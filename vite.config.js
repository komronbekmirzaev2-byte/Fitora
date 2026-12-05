import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleApi } from './server/stylist.js';

// Dev: expose the same /api/* handlers as the production server, using non-VITE_ variables from .env (never sent to the browser).
function apiPlugin(mode) {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  const mw = (req, res, next) => {
    handleApi(req, res, env).then((done) => done || next()).catch(() => {
      res.statusCode = 500;
      res.end('{"error":"server"}');
    });
  };
  // hooks must not return the connect app: Vite would call a returned function as a post-hook
  return {
    name: 'fitora-api',
    configureServer(s) {
      s.middlewares.use(mw);
    },
    configurePreviewServer(s) {
      s.middlewares.use(mw);
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), apiPlugin(mode)],
  server: { host: true, port: 5173 },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: { main: 'index.html' },
    },
  },
}));
