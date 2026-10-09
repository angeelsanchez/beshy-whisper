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

  it('uses the day canvas as the night ink', () => {
    expect(night.get('--ink-rgb')).toBe(day.get('--canvas-rgb'));
    expect(day.get('--canvas-rgb')).not.toBe(night.get('--canvas-rgb'));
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

  it('keeps Montserrat for the UI and adds a serif for reading content', () => {
    expect(fontFamily.montserrat[0]).toBe('var(--font-montserrat)');
    expect(fontFamily.reading[0]).toBe('var(--font-newsreader)');
    expect(fontFamily.reading.at(-1)).toBe('serif');
  });

  it('defines a type scale with an explicit line height for each step', () => {
    for (const step of ['reading', 'title', 'heading']) {
      expect(fontSize[step], `${step} missing`).toBeDefined();
      expect(fontSize[step][1].lineHeight).toMatch(/^\d(\.\d+)?$/);
    }
  });
});

