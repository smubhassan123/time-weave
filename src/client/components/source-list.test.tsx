import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { Source } from '@/shared/model';

import { SourceList } from './source-list';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

const source = (id: string, title: string): Source => ({
  id,
  kind: 'book',
  title,
  author: null,
  locator: null,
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
});
