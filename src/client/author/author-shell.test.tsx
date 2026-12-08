import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { strings } from '@/shared/strings';

import { AuthorShell } from './author-shell';

const navigation = vi.hoisted(() => ({ pathname: '/author' }));

vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const text = strings.author.shell;

/** The labels of the navigation links that say they are the current page. */
function current(pathname: string): string[] {
  navigation.pathname = pathname;
  const html = renderToStaticMarkup(
    <AuthorShell signOut={() => Promise.resolve()} previewHref={null}>
      {null}
    </AuthorShell>,
  );
  return [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>([^<]*)</g)].map(
    (match) => match[1] ?? '',
  );
}

beforeEach(() => {
  navigation.pathname = '/author';
});

describe('the navigation of the author shell', () => {
  it('marks the page the author is on, the overview only on its own page', () => {
    expect(current('/author')).toEqual([text.nav.overview]);
    expect(current('/author/events/abc')).toEqual([text.nav.events]);
  });

  it('keeps reading paths current for the paths and for the featured comparisons beside them', () => {
    expect(current('/author/paths')).toEqual([text.nav.paths]);
    expect(current('/author/paths/abc')).toEqual([text.nav.paths]);
    expect(current('/author/featured/new')).toEqual([text.nav.paths]);
  });
});

describe('the preview link of the author shell', () => {
  const shell = (previewHref: string | null) =>
    renderToStaticMarkup(
      <AuthorShell signOut={() => Promise.resolve()} previewHref={previewHref}>
        {null}
      </AuthorShell>,
    );

  it('opens the preview it is given in the tab the preview uses', () => {
    const html = shell('/author/preview/weave?entities=a1&mode=lanes');
    expect(html).toMatch(
      /<a href="\/author\/preview\/weave\?entities=a1&amp;mode=lanes" target="tw-preview"[^>]*>Preview<\/a>/,
    );
  });

  it('is left out when there is nothing to preview', () => {
    expect(shell(null)).not.toContain('tw-preview');
  });
});
