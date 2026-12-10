import { readFileSync } from 'node:fs';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { PageColumns } from './page-columns';

const styles = readFileSync(new URL('./page-columns.module.css', import.meta.url), 'utf8');

describe('the page of two columns (reader v2, weave v2’s landing)', () => {
  it('reads the head, the main column, then the side column, which is what one column on a phone shows', () => {
    const html = renderToStaticMarkup(
      <PageColumns head={<h1>head</h1>} main={<p>main</p>} side={<p>side</p>} />,
    );
    const order = ['head', 'main', 'side'].map((part) => html.indexOf(part));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((at) => at >= 0)).toBe(true);
  });

  it('is one column until 900px, and from there a flexible column beside one of 400px', () => {
    const [phone = '', wide = ''] = styles.split('@media (min-width: 900px)');
    expect(phone).toMatch(/\.columns\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
    expect(wide).toMatch(/grid-template-columns: minmax\(0, 1fr\) 400px/);
    expect(wide).toMatch(/column-gap: var\(--column-gap\)/);
    expect(phone).toMatch(/--column-gap: clamp\(40px, 5vw, 80px\)/);
  });
});
