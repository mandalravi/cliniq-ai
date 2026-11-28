/**
 * Express Full-Stack Server Entrypoint for ClinIQ AI.
 *
 * Feature Overview:
 * Serves both the ClinIQ AI backend API (`/api/*`) and the React + Vite frontend
 * application from a single unified HTTP server on port 3000. In development mode,
 * mounts Vite's middleware (`server.middlewareMode = true`) directly onto Express;
 * in production, serves the compiled static assets from `dist/`.
 *
 * Use Cases:
 * 1. Development Runtime (`npm run dev`): Runs `tsx server.ts` on port 3000 with live
 *    server-side Gemini API endpoints and Vite bundling.
 * 2. Production Deployment (`npm start`): Serves built `dist/` bundle alongside `/api/*`.
 */

import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { SERVER_CONFIG } from './server/config/serverConfig';
import { createApiRouter } from './server/routes/apiRouter';
import { logServerCall } from './server/utils/serverLogger';

/**
 * Starts the Express HTTP server on port 3000 with `/api/*` routes and Vite/static frontend.
 *
 * @returns Promise resolving once the server is listening.
 */
async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';
  logServerCall('server.startServer', {
    port: SERVER_CONFIG.port,
    mode: isProd ? 'production' : 'development',
  });

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'cliniq-ai' });
  });

  app.use('/api', createApiRouter());

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(500).send('Build output missing. Run npm run build first.');
      }
    });
  }

  app.listen(SERVER_CONFIG.port, '0.0.0.0', () => {
    console.info(
      `[INFO][server] ClinIQ AI listening on http://0.0.0.0:${SERVER_CONFIG.port}`,
    );
  });
}

startServer().catch((err) => {
  console.error('[ERROR][server] Fatal startup error:', err);
  process.exit(1);
});
