import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const appDataMode = process.env.APP_DATA_MODE === 'production' ? 'production' : 'demo';
  const enableRealPilot = process.env.ENABLE_REAL_PILOT === 'true';

  return {
    define: {
      __APP_DATA_MODE__: JSON.stringify(appDataMode),
      __ENABLE_REAL_PILOT__: JSON.stringify(enableRealPilot),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Phase 5 Candidate DB Isolation (Gate 4.2 Backlog Item A & Section 18):
      // Unconditionally exclude the 127 unverified Candidate DB JSON from EVERY
      // frontend client bundle (Demo, Staging, and Production). Candidate data is
      // accessible strictly through RBAC-protected server-side Admin APIs.
      {
        name: 'exclude-candidate-db-from-client-bundle',
        enforce: 'pre' as const,
        resolveId(source: string) {
          if (
            source.endsWith('binh_thanh_places.json') ||
            source.endsWith('osm_binh_thanh_odbl_reference.json')
          ) {
            return '\0empty-candidate-db-client';
          }
          return null;
        },
        load(id: string) {
          if (id === '\0empty-candidate-db-client') {
            return 'export default [];';
          }
          return null;
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds, and strips raw internal Candidate DB text attachments
      // from dist/assets/aistudio/ so zero Candidate DB bytes ship in any frontend build.
      (() => {
        let resolvedOutDir = path.resolve(__dirname, 'dist');
        return {
          name: 'copy-unbundled-src-assets',
          apply: 'build' as const,
          configResolved(config: { build: { outDir: string } }): void {
            resolvedOutDir = path.resolve(__dirname, config.build.outDir);
          },
          closeBundle(error?: Error): void {
            if (error) {
              return;
            }
            const srcAssets = path.resolve(__dirname, 'src/assets');
            const distAssets = path.resolve(resolvedOutDir, 'src/assets');
            if (fs.existsSync(resolvedOutDir) && fs.existsSync(srcAssets)) {
              fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
            }
            const distAiStudioDir = path.resolve(resolvedOutDir, 'assets/aistudio');
            const allowedAiStudioMedia = new Set([
              '1795588190185_8609346808131520700_g3684632974194283748_9664acd5bc5bfeb86368ac057babc33b_a593d9d5.jpg',
              'detail0_b8a1c00d.jpg',
            ]);
            if (fs.existsSync(distAiStudioDir)) {
              for (const entry of fs.readdirSync(distAiStudioDir)) {
                if (!allowedAiStudioMedia.has(entry)) {
                  fs.rmSync(path.join(distAiStudioDir, entry), {force: true});
                }
              }
            }
          },
        };
      })(),
    ],
    optimizeDeps: {
      exclude: ['maplibre-gl'],
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
