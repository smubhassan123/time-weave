import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { publicRoutes } from '@/client/components/public-routes';

import PublicLayout from './layout';

const html = renderToStaticMarkup(
  <PublicLayout>
    <p>Page content</p>
  </PublicLayout>,
);

describe('public shell', () => {
  it('has a header, the page, a footer, and both navigations', () => {
    expect(html).toContain('<header');
    expect(html).toContain('<p>Page content</p>');
    expect(html).toContain('<footer');
    expect(html.match(/<nav aria-label="Main"/g)).toHaveLength(2);
  });

  it('starts with a link past the header, to the main region that follows it', () => {
    expect(html.indexOf('<a href="#main"')).toBeLessThan(html.indexOf('<header'));
    expect(html).toContain('>Skip to the page</a>');
    expect(html).toMatch(/<main id="main"/);
  });

  it('links to the public pages and searches with a plain GET form', () => {
    for (const href of Object.values(publicRoutes)) {
      expect(html).toContain(`href="${href}"`);
    }
    expect(html).toMatch(/<form[^>]* action="\/search"/);
    expect(html).toContain('name="q"');
  });

  it('never shows a sign-in prompt or links to the author area (no reader signs in)', () => {
    expect(html).not.toMatch(/sign[ -]?in|log[ -]?in|sign[ -]?up|\/author/i);
  });
});
