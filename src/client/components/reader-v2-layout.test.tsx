import { readFileSync } from 'node:fs';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ReaderV2Layout } from './reader-v2-layout';
import { readerV2ShareLines } from './reader-v2-tools';

const styles = readFileSync(new URL('./reader-v2-layout.module.css', import.meta.url), 'utf8');

describe('reader v2’s layout on a phone (M80)', () => {
  it('puts the side column’s sections after the story, so one column reads breadcrumb, story, side', () => {
    const html = renderToStaticMarkup(
      <ReaderV2Layout
        breadcrumb={<nav>crumbs</nav>}
        main={<article>the story</article>}
        side={<section>in this life</section>}
      />,
    );
    const order = ['crumbs', 'the story', 'in this life'].map((part) => html.indexOf(part));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((at) => at >= 0)).toBe(true);
  });

  it('is one column until 900px, and two from there', () => {
    const [phone = '', wide = ''] = styles.split('@media (min-width: 900px)');
    expect(phone).toMatch(/\.columns\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
    expect(wide).toMatch(/grid-template-columns: minmax\(0, 1fr\) 400px/);
    // The row of Aa, Share and the way back wraps instead of scrolling sideways.
    expect(phone).toMatch(/\.crumbs\s*\{[^}]*flex-wrap: wrap;/);
  });
});

describe('what a shared link to reader v2 says', () => {
  it('names the event as the person it is read as, then the dates the link carries', () => {
    expect(
      readerV2ShareLines({
        eventTitle: 'The Battle of Badr',
        readAs: 'Muhammad ﷺ',
        dates: 'ah-ce',
      }),
    ).toEqual(['The Battle of Badr, read as Muhammad ﷺ', 'Dates in AH and CE']);
  });

  it('names only the event when it is read as no one, and follows the reader’s dates', () => {
    expect(
      readerV2ShareLines({ eventTitle: 'The Battle of Badr', readAs: null, dates: 'ce' }),
    ).toEqual(['The Battle of Badr', 'Dates in CE']);
  });
});
