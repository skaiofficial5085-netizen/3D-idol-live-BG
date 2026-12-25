import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {build as viteBuild, defineConfig, type Plugin} from 'vite';

function getLatestSourceMtime(dir: string): number {
  let latest = 0;
  const entries = fs.readdirSync(dir, {withFileTypes: true});
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      latest = Math.max(latest, getLatestSourceMtime(fullPath));
    } else {
      latest = Math.max(latest, fs.statSync(fullPath).mtimeMs);
    }
  }
  return latest;
}

async function buildStandaloneHtml(rootDir: string): Promise<string> {
  const indexHtmlPath = path.resolve(rootDir, 'index.html');
  const templateHtml = fs.readFileSync(indexHtmlPath, 'utf-8');

  const buildOutput = await viteBuild({
    configFile: false,
    mode: 'production',
    root: rootDir,
    base: './',
    logLevel: 'silent',
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    build: {
      write: false,
      minify: true,
      cssCodeSplit: false,
      assetsInlineLimit: 100_000_000,
      rollupOptions: {
        input: path.resolve(rootDir, 'src/main.tsx'),
        output: {
          format: 'iife',
          name: 'GreekStudioStandaloneApp',
          inlineDynamicImports: true,
        },
      },
    },
  });

  const outputs = Array.isArray(buildOutput) ? buildOutput : [buildOutput];
  let jsBundle = '';
  let cssBundle = '';

  for (const item of outputs) {
    if (!('output' in item)) continue;
    for (const chunkOrAsset of item.output) {
      if (chunkOrAsset.type === 'chunk' && chunkOrAsset.isEntry) {
        jsBundle += chunkOrAsset.code;
      } else if (
        chunkOrAsset.type === 'asset' &&
        chunkOrAsset.fileName.endsWith('.css')
      ) {
        const source =
          typeof chunkOrAsset.source === 'string'
            ? chunkOrAsset.source
            : Buffer.from(chunkOrAsset.source).toString('utf-8');
        cssBundle += source;
      }
    }
  }

  const safeCss = cssBundle.replace(/<\/style/gi, '\\3c /style');
  const safeJs = jsBundle.replace(/<\/script/gi, '<\\/script');

  let standalone = templateHtml
    .replace(
      /<script\s+type="module"\s+src="\/src\/main\.tsx"\s*><\/script>/i,
      '',
    )
    .replace(
      /<script[^>]+src="[^"]*_aistudio[^"]*"[^>]*><\/script>/gi,
      '',
    );

  if (safeCss) {
    standalone = standalone.replace(
      '</head>',
      () => `  <style>\n${safeCss}\n  </style>\n  </head>`,
    );
  }

  standalone = standalone.replace(
    '</body>',
    () => `  <script data-standalone="true">\n${safeJs}\n  </script>\n  </body>`,
  );

  return standalone;
}

function standaloneExportPlugin(rootDir: string): Plugin {
  let cachedHtml: string | null = null;
  let cachedMtime = 0;
  let pendingBuild: Promise<string> | null = null;

  const getOrBuildHtml = async (): Promise<string> => {
    const srcDir = path.resolve(rootDir, 'src');
    const indexPath = path.resolve(rootDir, 'index.html');
    const latestMtime = Math.max(
      getLatestSourceMtime(srcDir),
      fs.statSync(indexPath).mtimeMs,
    );
    if (cachedHtml && latestMtime <= cachedMtime) {
      return cachedHtml;
    }
    if (!pendingBuild) {
      pendingBuild = buildStandaloneHtml(rootDir)
        .then((html) => {
          cachedHtml = html;
          cachedMtime = latestMtime;
          return html;
        })
        .finally(() => {
          pendingBuild = null;
        });
    }
    return pendingBuild;
  };

  return {
    name: 'standalone-html-export',
    configureServer(server) {
      server.middlewares.use('/studio-standalone.html', async (_req, res, next) => {
        try {
          const html = await getOrBuildHtml();
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(html);
        } catch (err) {
          next(err);
        }
      });
    },
    async closeBundle(error?: Error) {
      if (error) return;
      const distDir = path.resolve(rootDir, 'dist');
      if (!fs.existsSync(distDir)) return;
      const html = await buildStandaloneHtml(rootDir);
      fs.writeFileSync(path.resolve(distDir, 'studio-standalone.html'), html, 'utf-8');
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      standaloneExportPlugin(import.meta.dirname),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
