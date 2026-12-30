import { build as viteBuild } from 'vite';
import { build as esbuild } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const dist = resolve(root, 'dist');
const iconsDir = resolve(root, 'public/icons');

// Minimal pure-Node PNG generator for crisp brand icons (no external image deps)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function createIconPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const bg = [16, 20, 24, 255];      // #101418
  const card = [23, 30, 36, 255];    // #171E24
  const accent = [54, 201, 143, 255]; // #36C98F
  const light = [245, 247, 248, 255]; // #F5F7F8

  const r = size * 0.22;
  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      // Rounded square mask
      const dx = Math.max(0, Math.abs(x - (size - 1) / 2) - ((size - 1) / 2 - r));
      const dy = Math.max(0, Math.abs(y - (size - 1) / 2) - ((size - 1) / 2 - r));
      const dist = Math.hypot(dx, dy);

      let color = bg;
      if (dist <= r) {
        color = card;
        // Thin accent border
        if (dist >= r - Math.max(1, size * 0.08)) {
          color = accent;
        } else {
          // Stylized minimal "S" / open-book spark bars in center
          const nx = x / size;
          const ny = y / size;
          const inLeftPage = nx >= 0.26 && nx <= 0.46 && ny >= 0.30 && ny <= 0.70;
          const inRightPage = nx >= 0.54 && nx <= 0.74 && ny >= 0.30 && ny <= 0.70;
          const inSpine = nx >= 0.47 && nx <= 0.53 && ny >= 0.27 && ny <= 0.73;
          if (inSpine) {
            color = accent;
          } else if (inLeftPage || inRightPage) {
            const lineBand = (ny - 0.30) / 0.40;
            if (lineBand < 0.14 || (lineBand > 0.34 && lineBand < 0.46) || (lineBand > 0.66 && lineBand < 0.78)) {
              color = light;
            }
          }
        }
      }
      raw[px] = color[0];
      raw[px + 1] = color[1];
      raw[px + 2] = color[2];
      raw[px + 3] = color[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// 1. Ensure icons exist
mkdirSync(iconsDir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(iconsDir, `icon${size}.png`), createIconPng(size));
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
