import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { IsolatedText } from './isolated-text';
import { LinkList } from './link-list';
import { SourceList } from './source-list';

describe('IsolatedText', () => {
  it('leaves text with no Arabic as it is', () => {
    expect(renderToStaticMarkup(<IsolatedText>The Hijra</IsolatedText>)).toBe('The Hijra');
  });

  it('isolates each Arabic phrase and keeps the words around it', () => {
    const html = renderToStaticMarkup(<IsolatedText>Siege of بدر and after</IsolatedText>);
    expect(html).toMatch(/^Siege of <bdi lang="ar" dir="rtl"[^>]*>بدر<\/bdi> and after$/);
  });
});

describe('where the text of authors and sources is shown', () => {
  it('isolates an Arabic title in the list of sources, and in a note', () => {
    const html = renderToStaticMarkup(
      <SourceList
        sources={[
          {
            id: '00000000-0000-4000-8000-00000000000a',
            kind: 'book',
            title: 'الطبقات الكبرى',
            author: 'Ibn Saʿd',
            locator: null,
            citationLocator: null,
            pdfHref: null,
            url: null,
            note: 'Ed. إحسان عباس',
          },
        ]}
      />,
    );
    expect(html.match(/<bdi lang="ar" dir="rtl"/g)).toHaveLength(2);
  });

  it('isolates an Arabic phrase in the title of a weave or a path', () => {
    const html = renderToStaticMarkup(
      <LinkList
        heading="Weaves"
        items={[{ id: 'a', href: '/r/1/weave', title: 'غزوة بدر and Uḥud', meta: '2 lives' }]}
      />,
    );
    expect(html).toContain('<bdi lang="ar" dir="rtl"');
    expect(html).toContain('and Uḥud');
  });
});
