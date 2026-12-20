import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const css = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

const [, phone = ''] = css('./display-settings-button.module.css').split(
  '@media (max-width: 719px)',
);

describe('display settings options fit their buttons on phones (M102)', () => {
  const option = /\n {2}\.option\s*\{([^}]*)\}/.exec(phone)?.[1] ?? '';

  it('gives the phone option no fixed height and lets its words wrap', () => {
    expect(option).toContain('min-height: 44px;');
    expect(option).not.toMatch(/(^|[^-])height:/);
    expect(option).not.toMatch(/line-height: \d+px/);
    expect(option).toContain('white-space: normal;');
    expect(option).toMatch(/padding: var\(--space-2\);/);
  });

  it('stacks a long group as a list of full-width rows', () => {
    expect(phone).toMatch(/\.options\[data-layout='list'\]\s*\{[^}]*flex-direction: column;/);
  });

  it('keeps the reader v2 pill style on the Aa and Share buttons only, not inside their dialogs', () => {
    const layout = css('./reader-v2-layout.module.css');
    expect(layout).toContain('.tools > button {');
    expect(layout).not.toMatch(/\.tools button/);
  });
});
