import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiRouter } from './server/api-routes';
import { LocalPhase5Database } from './server/db-store';
import type { SupabasePhase5DataProvider } from './server/supabase-data-provider';

/**
 * GÓC ĂN NGON — Phase 5 Full-Stack Express + Vite Server Entrypoint (Port 3000)
 *
 * Security & Isolation Guarantees:
 * - Blocks direct static HTTP access to /data/* and raw Candidate CSV attachments.
 * - Serves RBAC-protected /api/admin/* and safe-projection /api/public/* routes.
 * - Mounts Vite middleware in dev mode or serves compiled dist/ in production mode.
 */

export async function createAppServer(options?: {
  dbPath?: string;
  isProduction?: boolean;
  mountFrontend?: boolean;
  supabaseProvider?: SupabasePhase5DataProvider | null;
}) {
  const isProd = options?.isProduction ?? process.env.NODE_ENV === 'production';
  const mountFrontend = options?.mountFrontend ?? true;

  const store = new LocalPhase5Database(options?.dbPath);
  store.ensureCandidatesSeededFromDisk(process.cwd());
  store.ensureLocationEnrichmentsPopulated(process.cwd());

  const app = express();
  app.disable('x-powered-by');

  const ALLOWED_DEV_SYNTHETIC_FIXTURES = new Set([
    '/data/demo/context.json',
    '/data/demo/default_filters.json',
    '/data/demo/exposure_history.json',
    '/data/demo/field_surveys.json',
    '/data/demo/menu_items.json',
    '/data/demo/schedules.json',
    '/data/demo/selling_points.json',
    '/data/demo/vendor_consents.json',
    '/data/demo/vendors.json',
  ]);

  const ALLOWED_PUBLIC_AISTUDIO_MEDIA = new Set([
    '/assets/aistudio/1795588190185_8609346808131520700_g3684632974194283748_9664acd5bc5bfeb86368ac057babc33b_a593d9d5.jpg',
    '/assets/aistudio/detail0_b8a1c00d.jpg',
  ]);

  // Strict Candidate DB & Source Pack static file block (Phase 5 Sec 18 + Phase 7 Sec 36)
  app.use((req, res, next) => {
    const lowerPath = req.path.toLowerCase();
    const isAlwaysBlocked =
      lowerPath.includes('binh_thanh_places') ||
      lowerPath.includes('database___n_ngon') ||
      lowerPath.includes('paste_') ||
      lowerPath.includes('.local_backend') ||
      lowerPath.includes('.sqlite') ||
      lowerPath.includes('/.env') ||
      lowerPath.endsWith('.log') ||
      lowerPath.endsWith('.bak') ||
      lowerPath.startsWith('/docs/') ||
      lowerPath.startsWith('/scripts/') ||
      lowerPath.startsWith('/supabase/') ||
      lowerPath.startsWith('/tests/') ||
      lowerPath.startsWith('/references/') ||
      lowerPath.startsWith('/.aistudio/');

    if (isAlwaysBlocked) {
      res.status(403).json({
        error: 'FORBIDDEN_STATIC_ACCESS',
        message: 'Tài nguyên dữ liệu nội bộ không được phép truy cập trực tiếp qua tệp tĩnh.',
      });
      return;
    }

    if (lowerPath.startsWith('/assets/aistudio/') && !ALLOWED_PUBLIC_AISTUDIO_MEDIA.has(lowerPath)) {
      res.status(403).json({
        error: 'FORBIDDEN_STATIC_ACCESS',
        message: 'Tài liệu nguồn nội bộ không được phép truy cập trực tiếp qua tệp tĩnh.',
      });
      return;
    }

    if (lowerPath.startsWith('/data/')) {
      const isViteDevSyntheticImport =
        !isProd &&
        ALLOWED_DEV_SYNTHETIC_FIXTURES.has(lowerPath) &&
        Object.prototype.hasOwnProperty.call(req.query, 'import');
      if (!isViteDevSyntheticImport) {
        res.status(403).json({
          error: 'FORBIDDEN_STATIC_ACCESS',
          message: 'Tài nguyên dữ liệu nội bộ không được phép truy cập trực tiếp qua tệp tĩnh.',
        });
        return;
      }
    }
    next();
  });

  app.use('/api', createApiRouter(store, { supabaseProvider: options?.supabaseProvider }));

  if (mountFrontend) {
    if (!isProd) {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir, { index: false }));
      app.get('*', (_req, res) => {
        const indexHtml = path.join(distDir, 'index.html');
        if (fs.existsSync(indexHtml)) {
          res.sendFile(indexHtml);
        } else {
          res.status(503).send('Production bundle not built. Run npm run build first.');
        }
      });
    }
  }

  return { app, store };
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isDirectExecution) {
  const PORT = Number(process.env.PORT ?? 3000);
  createAppServer()
    .then(({ app }) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`[goc-an-ngon] Server running on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('[goc-an-ngon] Failed to start server:', err);
      process.exit(1);
    });
}
