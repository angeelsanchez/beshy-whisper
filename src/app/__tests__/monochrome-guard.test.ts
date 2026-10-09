import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../..');
const SCANNED_DIRS = ['components', 'app'];
// Server-rendered share images and API handlers are outside the UI design system.
const EXCLUDED = [/__tests__/, /^app\/api\//, /opengraph-image/, /twitter-image/];

const PALETTE_CLASS =
  /\b(?:bg|text|border|ring|fill|stroke|from|to|via|divide|placeholder|outline|decoration|shadow|accent)-(?:red|green|blue|amber|yellow|orange|purple|indigo|pink|emerald|teal|cyan|sky|violet|fuchsia|rose|lime)-\d{2,3}\b/;
const HEX = /#([0-9A-Fa-f]{6})\b/g;
const NOISY_MOTION = /\banimate-(?:ping|bounce|float[\w-]*|pulse-glow|confetti|celebration-pop)\b/;

function listTsx(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listTsx(path);
    return path.endsWith('.tsx') ? [path] : [];
  });
}

const files = SCANNED_DIRS.flatMap((dir) => listTsx(join(SRC, dir)))
  .map((path) => ({ path, rel: relative(SRC, path) }))
  .filter(({ rel }) => !EXCLUDED.some((pattern) => pattern.test(rel)));

function hasChroma(hex: string): boolean {
  return !(hex.slice(0, 2) === hex.slice(2, 4) && hex.slice(2, 4) === hex.slice(4, 6));
}

describe('no-dopamine monochrome guard', () => {
  it('scans the UI source tree', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('uses no Tailwind palette colours in UI components', () => {
    const offenders = files.filter(({ path }) => PALETTE_CLASS.test(readFileSync(path, 'utf8'))).map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it('uses no chromatic hex colours in UI components', () => {
    const offenders = files
      .filter(({ path }) => [...readFileSync(path, 'utf8').matchAll(HEX)].some((m) => hasChroma(m[1])))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it('uses no looping or celebratory animations', () => {
    const offenders = files.filter(({ path }) => NOISY_MOTION.test(readFileSync(path, 'utf8'))).map((f) => f.rel);
    expect(offenders).toEqual([]);
  });
});
