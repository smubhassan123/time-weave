import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const ICON = readFileSync(resolve(import.meta.dirname, 'icon.svg'), 'utf8');

describe('the favicon (icon.svg)', () => {
  it('is the mark of three threads and a gilt dot, in the light palette', () => {
    expect(ICON).toContain('viewBox="0 0 96 96"');
    for (const colour of ['#34548f', '#2f7466', '#946a1e', '#b08a3e']) {
      expect(ICON).toContain(colour);
    }
    expect(ICON).toContain('<circle cx="48" cy="48" r="7"');
  });

  it('cannot read CSS variables, and has no ground of its own', () => {
    expect(ICON).not.toContain('var(');
    expect(ICON).not.toContain('<style');
    expect(ICON).not.toContain('<rect');
  });
});
