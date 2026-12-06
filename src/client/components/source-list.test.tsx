import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { Source } from '@/shared/model';

import { DateSources, SourceList } from './source-list';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

const source = (id: string, title: string): Source => ({
  id,
  kind: 'book',
  title,
  author: null,
  locator: null,
  citationLocator: null,
  pdfHref: null,
  url: null,
  note: null,
});

describe('SourceList', () => {
  const sources = [source(A, 'Sīrat Ibn Hishām'), source(B, 'Ṭabaqāt')];

  it('gives each source the id a citation in the text links to', () => {
    const html = renderToStaticMarkup(<SourceList sources={sources} />);
    expect(html).toContain(`<li id="source-${A}"`);
    expect(html).toContain(`<li id="source-${B}"`);
  });

  it('leaves the id off a source the page already anchors in another list', () => {
    const html = renderToStaticMarkup(<SourceList sources={sources} notAnchored={new Set([A])} />);
    expect(html).not.toContain(`id="source-${A}"`);
    expect(html).toContain(`id="source-${B}"`);
  });

  it('says where the record cites the source, and links its PDF when there is one', () => {
    const html = renderToStaticMarkup(
      <SourceList
        sources={[
          { ...source(A, 'Sīrat Ibn Hishām'), citationLocator: 'p. 12', pdfHref: '/r/1/assets/f' },
        ]}
      />,
    );
    expect(html).toContain('At p. 12');
    expect(html).toContain('href="/r/1/assets/f"');
    expect(renderToStaticMarkup(<SourceList sources={sources} />)).not.toContain('At ');
  });
});

describe('DateSources', () => {
  it('names each source of a date, leading to its entry in the list, and is empty for none', () => {
    const html = renderToStaticMarkup(
      <DateSources sources={[{ ...source(A, 'Sīrat Ibn Hishām'), citationLocator: 'p. 12' }]} />,
    );
    expect(html).toContain(`href="#source-${A}"`);
    expect(html).toContain('Sīrat Ibn Hishām, p. 12');
    expect(renderToStaticMarkup(<DateSources sources={[]} />)).toBe('');
  });
});
