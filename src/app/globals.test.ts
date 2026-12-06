import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const CSS = readFileSync(resolve(import.meta.dirname, 'globals.css'), 'utf8');

describe('an honorific after a name', () => {
  it('is one span that never breaks across lines', () => {
    const rule = /(?:^|\n)\.honorific \{([^}]*)\}/.exec(CSS);
    expect(rule?.[1]).toContain('white-space: nowrap');
  });
});
