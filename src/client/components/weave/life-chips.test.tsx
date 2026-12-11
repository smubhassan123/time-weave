import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { LifeChips } from './life-chips';
import type { ChipLife } from './life-chips';
import styles from './life-chips.module.css';

const life = (n: number, avatar?: ChipLife['avatar']): ChipLife => ({
  id: `00000000-0000-4000-8000-00000000000${String(n)}`,
  name: `Life ${String(n)}`,
  arabic: undefined,
  honorific: undefined,
  readHref: `/lives/${String(n)}`,
  removeHref: null,
  ...(avatar === undefined ? {} : { avatar }),
});

const draw = (lives: readonly ChipLife[]) =>
  renderToStaticMarkup(
    <LifeChips lives={lives} add={<a href="/add">Add</a>} className={undefined} />,
  );

const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;
const GLYPH = /<svg[^>]*viewBox="0 0 52 52"/g;
const DOT = new RegExp(`class="${styles.dot ?? 'dot'}"`, 'g');

describe('the life chips', () => {
  it('draw a dot in the life’s pigment for each life of the current weave', () => {
    const html = draw([life(1), life(2)]);
    expect(count(html, DOT)).toBe(2);
    expect(count(html, GLYPH)).toBe(0);
    expect(html).toContain('background:var(--thread-1)');
    expect(html).toContain('background:var(--thread-2)');
  });

  it('draw the life’s avatar instead of the dot for lives of weave v2, ringed in the life’s pigment', () => {
    const person = { entityType: 'person', honorificKey: null, avatarKey: null } as const;
    const html = draw([life(1, person), life(2, { ...person, entityType: 'polity' })]);
    expect(count(html, GLYPH)).toBe(2);
    expect(count(html, DOT)).toBe(0);
    expect(html).toContain('box-shadow:0 0 0 2px var(--thread-1)');
    expect(html).toContain('box-shadow:0 0 0 2px var(--thread-2)');
  });
});
