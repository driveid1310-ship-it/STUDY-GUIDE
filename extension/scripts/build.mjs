import { build as viteBuild } from 'vite';
import { build as esbuild } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const dist = resolve(root, 'dist');
const iconsDir = resolve(root, 'public/icons');

// 1. Verify committed OCRYX skull-O icon assets exist (never overwrite with legacy generated icons)
mkdirSync(iconsDir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  const iconPath = resolve(iconsDir, `icon${size}.png`);
  if (!existsSync(iconPath)) {
    throw new Error(`Missing OCRYX icon asset: ${iconPath}`);
  }
}

// 2. Build popup & options pages with Vite
await viteBuild({ configFile: resolve(root, 'vite.config.ts') });

// 3. Bundle background service worker (ES module)
await esbuild({
  entryPoints: [resolve(root, 'src/background/service-worker.ts')],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: resolve(dist, 'service-worker.js'),
  minify: false,
  sourcemap: false,
});

// 4. Bundle content script as self-contained IIFE (required for MV3 content scripts)
const assistantCss = readFileSync(resolve(root, 'src/content/assistant.css'), 'utf8');
await esbuild({
  entryPoints: [resolve(root, 'src/content/index.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  outfile: resolve(dist, 'content.js'),
  minify: false,
  sourcemap: false,
  define: {
    __STUDY_GUIDE_ASSISTANT_CSS__: JSON.stringify(assistantCss),
  },
});

// 5. Copy manifest & icons cleanly (Vite already copies public/, ensure manifest.json matches)
copyFileSync(resolve(root, 'public/manifest.json'), resolve(dist, 'manifest.json'));
console.log('STUDY GUIDE extension build complete -> extension/dist');
