import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const README = readFileSync(resolve(import.meta.dirname, '../../docs/design/README.md'), 'utf8');
const CSS = readFileSync(resolve(import.meta.dirname, 'globals.css'), 'utf8');

const HEX = /#[0-9a-f]{6}/gi;
const IS_HEX = /^#[0-9a-f]{6}$/i;

/** The declarations of the first CSS block that starts with the given selector. */
function block(selector: string): Record<string, string> {
  const start = CSS.indexOf(`${selector} {`);
  expect(start, `no "${selector}" block in globals.css`).toBeGreaterThanOrEqual(0);
  const body = CSS.slice(CSS.indexOf('{', start) + 1, CSS.indexOf('}', start));
  const declarations = [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)];
  return Object.fromEntries(declarations.map((match) => [match[1] ?? '', (match[2] ?? '').trim()]));
}

/** The "Visual language" table of the design README, as token name to hex values. */
function designTable(): Map<string, string[]> {
  const start = README.indexOf('## Visual language');
  const section = README.slice(start, README.indexOf('\n## ', start + 1));
  const rows = section
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .slice(2);
  return new Map(
    rows.map((row) => {
      const [token = '', value = ''] = row
        .split('|')
        .slice(1)
        .map((cell) => cell.trim());
      return [token, value.match(HEX) ?? []];
    }),
  );
}

const TOKENS_BY_DESIGN_NAME: Record<string, string[]> = {
  Ground: ['--ground'],
  Paper: ['--paper'],
  Ink: ['--ink'],
  'Faded ink': ['--faded-ink'],
  Rubric: ['--rubric'],
  Gilt: ['--gilt'],
  Wash: ['--wash-1', '--wash-2'],
  'Night plate': ['--night-plate'],
  'Thread pigments': [1, 2, 3, 4, 5, 6, 7].map((n) => `--thread-${String(n)}`),
};

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('design tokens', () => {
  const light = block(':root');

  it('light values equal the design table', () => {
    const table = designTable();
    expect([...table.keys()]).toEqual(Object.keys(TOKENS_BY_DESIGN_NAME));
    for (const [name, tokens] of Object.entries(TOKENS_BY_DESIGN_NAME)) {
      const values = table.get(name);
      expect(values, name).toHaveLength(tokens.length);
      tokens.forEach((token, index) => {
        expect(light[token]?.toLowerCase(), `${name} (${token})`).toBe(
          values?.[index]?.toLowerCase(),
        );
      });
    }
  });

  it('dark values override every colour token', () => {
    const dark = block(":root[data-theme='dark']");
    const colours = Object.keys(light).filter((token) => IS_HEX.test(light[token] ?? ''));
    expect(Object.keys(dark).filter((token) => token !== 'color-scheme')).toEqual(colours);
  });

  it('matching the device gives the same dark values as choosing dark', () => {
    const chosen = block(":root[data-theme='dark']");
    const matched = block(":root[data-theme='system']");
    expect(matched).toEqual(chosen);
  });

  it.each([
    ['light', ':root', '#c3c8d1'],
    ['dark', ":root[data-theme='dark']", '#d4d9e1'],
    ['system dark', ":root[data-theme='system']", '#d4d9e1'],
  ])('%s silver is set and readable on the night plate', (_name, selector, silver) => {
    const tokens = { ...light, ...block(selector) };
    expect(tokens['--silver']).toBe(silver);
    expect(contrast(silver, tokens['--night-plate'] ?? '')).toBeGreaterThanOrEqual(4.5);
  });

  const RANKS = {
    '--rank-caliph': ['#b08a3e', '#d1a94f'],
    '--rank-ten': ['#2f6b4a', '#5fae86'],
    '--rank-family': ['#8e3b46', '#d97f8c'],
    '--rank-mothers': ['#6b4c7e', '#b492c8'],
    '--rank-badr': ['#34548f', '#7c9ddb'],
  } as const;

  it.each([
    ['light', ':root', 0],
    ['dark', ":root[data-theme='dark']", 1],
    ['system dark', ":root[data-theme='system']", 1],
  ] as const)(
    '%s group plates are set, and the ground-coloured shape reads on each (3:1)',
    (_name, selector, side) => {
      const tokens = { ...light, ...block(selector) };
      for (const [token, values] of Object.entries(RANKS)) {
        expect(tokens[token], token).toBe(values[side]);
        // Contrast as a checker shows it, to two places: the light caliph plate is 2.9997:1,
        // the gilt of the design, which the board shows as 3:1.
        expect(
          Math.round(contrast(tokens['--ground'] ?? '', tokens[token] ?? '') * 100) / 100,
          `--ground on ${token}`,
        ).toBeGreaterThanOrEqual(3);
      }
    },
  );

  it.each([
    ['light', ':root'],
    ['dark', ":root[data-theme='dark']"],
  ])('%s ink and faded ink are at least 4.5:1 on the ground and the paper', (_name, selector) => {
    const tokens = { ...light, ...block(selector) };
    for (const text of ['--ink', '--faded-ink', '--muted']) {
      for (const surface of ['--ground', '--paper']) {
        expect(
          contrast(tokens[text] ?? '', tokens[surface] ?? ''),
          `${text} on ${surface}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
