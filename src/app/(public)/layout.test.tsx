import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { publicRoutes } from '@/client/components/public-routes';

import PublicLayout from './layout';

const route = vi.hoisted((): { pathname: string | null } => ({ pathname: '/lives' }));
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

const shellAt = (pathname: string | null) => {
  route.pathname = pathname;
  return renderToStaticMarkup(
    <PublicLayout>
      <p>Page content</p>
    </PublicLayout>,
  );
};

const html = shellAt('/lives');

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

  it('hides the site header and footer on the weave route only, and keeps the rest', () => {
    for (const pathname of ['/r/7/weave', '/r/7/weave/', '/r/7/weave?view=list']) {
      const weave = shellAt(pathname);
      expect(weave).not.toContain('<header');
      expect(weave).not.toContain('<footer');
      expect(weave).not.toMatch(/<form[^>]* action="\/search"/);
      // The skip link, the page, and the tab bar stay.
      expect(weave).toContain('<a href="#main"');
      expect(weave).toContain('<p>Page content</p>');
      expect(weave.match(/<nav aria-label="Main"/g)).toHaveLength(1);
    }
    for (const pathname of [
      '/',
      '/lives',
      '/weaves',
      '/r/7/compare',
      '/r/7/weaves',
      '/r/7/lives/abc',
      '/r/7/lives/abc/undated',
      '/r/7/weave/extra',
      '/author/weave',
      null,
    ]) {
      const other = shellAt(pathname);
      expect(other).toContain('<header');
      expect(other).toContain('<footer');
    }
  });

  it('leaves out the site header and the tab bar on a life being read, which has a bar of its own', () => {
    for (const pathname of ['/r/7/lives/abc/read', '/r/7/lives/abc/read/def?order=time']) {
      const reading = shellAt(pathname);
      expect(reading).not.toContain('<header');
      expect(reading).not.toMatch(/<nav aria-label="Main"/);
      expect(reading).not.toMatch(/<form[^>]* action="\/search"/);
      // The skip link, the page, and the footer stay.
      expect(reading).toContain('<a href="#main"');
      expect(reading).toContain('<p>Page content</p>');
      expect(reading).toContain('<footer');
    }
  });

  it('gives the author’s preview the same shell as a release, its weave filling the window under the bar', () => {
    const weave = shellAt('/author/preview/weave?view=list');
    expect(weave).not.toContain('<header');
    expect(weave).not.toContain('<footer');
    expect(weave).toMatch(/class="[^"]*_preview_/);
    const life = shellAt('/author/preview/lives/abc/read');
    expect(life).not.toContain('<header');
    const page = shellAt('/author/preview/lives/abc');
    expect(page).toContain('<header');
    expect(page).toContain('<footer');
    expect(shellAt('/r/7/weave')).not.toMatch(/class="[^"]*_preview_/);
  });
});
