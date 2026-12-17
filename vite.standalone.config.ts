import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(() => {
  return {
    base: './',
    define: {
      'import.meta.env.VITE_STANDALONE_SINGLEFILE': JSON.stringify('1'),
    },
    plugins: [
      react(),
      tailwindcss(),
      viteSingleFile({
        removeViteModuleLoader: true,
      }),
      {
        name: 'scavenger-standalone-html-finalize',
        enforce: 'post',
        transformIndexHtml(html: string) {
          // Strip external stylesheet/font/icon links that do not resolve when opened offline via file://
          let out = html
            .replace(/<link\b[^>]*href=["']https?:\/\/fonts\.[^"']*["'][^>]*>\s*/gi, '')
            .replace(/<link\b[^>]*rel=["']preconnect["'][^>]*>\s*/gi, '')
            .replace(/<link\b[^>]*rel=["'](?:apple-touch-icon|icon|manifest)["'][^>]*>\s*/gi, '');
          // Mark HTML as standalone single-file before scripts run
          out = out.replace(
            '<head>',
            '<head>\n    <script>window.__SCAV_STANDALONE__ = true;</script>'
          );
          return out;
        },
        closeBundle(error?: Error) {
          if (error) return;
          const rootDir = import.meta.dirname;
          const outFile = path.resolve(rootDir, 'dist-standalone', 'index.html');
          const targetFile = path.resolve(rootDir, 'public', 'SCAVENGER_Standalone_App.html');
          if (fs.existsSync(outFile)) {
            fs.mkdirSync(path.dirname(targetFile), { recursive: true });
            fs.copyFileSync(outFile, targetFile);
            fs.rmSync(path.resolve(rootDir, 'dist-standalone'), { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      outDir: 'dist-standalone',
      emptyOutDir: true,
      assetsInlineLimit: 100_000_000,
      chunkSizeWarningLimit: 10_000,
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
  };
});
