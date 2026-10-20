// Genera los iconos PWA/TWA desde public/logo-bw.svg. Uso (desde la raíz del repo):
//   node mobile/android/generate-icons.mjs
// sharp no es dependencia directa: apunta SHARP_PATH a una copia instalada, p. ej.
//   SHARP_PATH=node_modules/.pnpm/sharp@0.34.5/node_modules/sharp node mobile/android/generate-icons.mjs
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP_PATH ? resolve(process.env.SHARP_PATH) : 'sharp');

const ROOT = resolve(import.meta.dirname, '../..');
const OUT_DIR = resolve(ROOT, 'public/icons');
const LOGO_SVG = readFileSync(resolve(ROOT, 'public/logo-bw.svg'), 'utf8');

const INK_DARK_BG = '#202020';
const INK_LIGHT = '#ECECEC';
const ANY_LOGO_RATIO = 0.7;
const MASKABLE_LOGO_RATIO = 0.54;
const MONOCHROME_LOGO_RATIO = 0.6;
const BADGE_LOGO_RATIO = 0.78;
const SVG_RENDER_DENSITY = 96;

async function renderLogo(color, targetWidth) {
  const svg = LOGO_SVG.replace('fill="#000000"', `fill="${color}"`);
  const trimmed = await sharp(Buffer.from(svg), { density: SVG_RENDER_DENSITY })
    .trim()
    .png()
    .toBuffer();
  return sharp(trimmed)
    .resize({ width: targetWidth, fit: 'inside' })
    .png()
    .toBuffer();
}

async function compose({ size, background, logoColor, ratio, file }) {
  const logo = await renderLogo(logoColor, Math.round(size * ratio));
  await sharp({
    create: { width: size, height: size, channels: 4, background },
  })
    .composite([{ input: logo, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toFile(resolve(OUT_DIR, file));
}

const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

mkdirSync(OUT_DIR, { recursive: true });

for (const size of [192, 512]) {
  await compose({ size, background: INK_DARK_BG, logoColor: INK_LIGHT, ratio: ANY_LOGO_RATIO, file: `icon-${size}.png` });
  await compose({ size, background: INK_DARK_BG, logoColor: INK_LIGHT, ratio: MASKABLE_LOGO_RATIO, file: `icon-maskable-${size}.png` });
}
await compose({ size: 512, background: TRANSPARENT, logoColor: '#000000', ratio: MONOCHROME_LOGO_RATIO, file: 'icon-monochrome-512.png' });
await compose({ size: 96, background: TRANSPARENT, logoColor: '#FFFFFF', ratio: BADGE_LOGO_RATIO, file: 'badge-monochrome-96.png' });
console.log('Iconos generados en', OUT_DIR);
