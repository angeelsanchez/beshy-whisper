import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../globals.css'), 'utf8');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tailwindConfig = require('../../../tailwind.config.js') as {
  theme: {
    extend: {
      colors: Record<string, string>;
      fontFamily: Record<string, string[]>;
      fontSize: Record<string, [string, { lineHeight: string }]>;
    };
  };
};

function channelsDeclaredBy(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf('}', start));
  const declared = new Map<string, string>();
  for (const match of body.matchAll(/(--[a-z-]+-rgb):\s*([0-9 ]+);/g)) {
    declared.set(match[1], match[2].trim());
  }
  return declared;
}

const MIN_TEXT_ALPHA = 0.6;
const WCAG_AA_TEXT = 4.5;
type Rgb = readonly [number, number, number];

function rgbOf(theme: Map<string, string>, token: string): Rgb {
  const [r, g, b] = (theme.get(token) ?? '').split(' ').map(Number);
  return [r, g, b];
}

function blend(fg: Rgb, bg: Rgb, alpha: number): Rgb {
  return [0, 1, 2].map((i) => Math.round(fg[i] * alpha + bg[i] * (1 - alpha))) as unknown as Rgb;
}

function relativeLuminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('theme tokens', () => {
  const day = channelsDeclaredBy(':root,\nhtml.day-theme');
  const night = channelsDeclaredBy('html.night-theme');

  it('declares RGB channels for the day theme', () => {
    expect(day.size).toBeGreaterThan(0);
  });

  it('defines the same token names for day and night', () => {
    expect([...night.keys()].sort()).toEqual([...day.keys()].sort());
  });

  it('uses three space-separated 0-255 channels for every value', () => {
    for (const value of [...day.values(), ...night.values()]) {
      const channels = value.split(' ').map(Number);
      expect(channels).toHaveLength(3);
      expect(channels.every((c) => Number.isInteger(c) && c >= 0 && c <= 255)).toBe(true);
    }
  });

  it('is fully monochrome: every channel triple is a neutral grey', () => {
    for (const value of [...day.values(), ...night.values()]) {
      const [r, g, b] = value.split(' ').map(Number);
      expect(r === g && g === b, `${value} has chroma`).toBe(true);
    }
  });

  it.each([
    ['day', day],
    ['night', night],
  ])('keeps text at %s ink/60 or stronger above WCAG AA on canvas and field', (_name, theme) => {
    const ink = rgbOf(theme, '--ink-rgb');
    for (const surface of [rgbOf(theme, '--canvas-rgb'), rgbOf(theme, '--field-rgb')]) {
      expect(contrastRatio(blend(ink, surface, MIN_TEXT_ALPHA), surface)).toBeGreaterThanOrEqual(WCAG_AA_TEXT);
    }
  });

  it('maps every token to a Tailwind color that supports opacity modifiers', () => {
    const colors = tailwindConfig.theme.extend.colors;
    for (const name of day.keys()) {
      const mapped = Object.values(colors).filter((v) => v.includes(`var(${name})`));
      expect(mapped.length, `${name} has no Tailwind color`).toBeGreaterThan(0);
      for (const value of mapped) expect(value).toContain('<alpha-value>');
    }
  });
});

describe('typography tokens', () => {
  const { fontFamily, fontSize } = tailwindConfig.theme.extend;

  it('uses Geist for the UI and Literata for reading content', () => {
    expect(fontFamily.sans[0]).toBe('var(--font-geist)');
    expect(fontFamily.reading[0]).toBe('var(--font-literata)');
    expect(fontFamily.reading.at(-1)).toBe('serif');
  });

  it('defines a type scale with an explicit line height for each step', () => {
    for (const step of ['reading', 'title', 'heading', 'meta']) {
      expect(fontSize[step], `${step} missing`).toBeDefined();
      expect(fontSize[step][1].lineHeight).toMatch(/^\d(\.\d+)?$/);
    }
  });
});

