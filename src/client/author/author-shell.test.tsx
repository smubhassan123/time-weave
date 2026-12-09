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
    <AuthorShell signOut={() => Promise.resolve()}>{null}</AuthorShell>,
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

describe('the brand of the author shell', () => {
  it('shows the mark before the name', () => {
    const html = renderToStaticMarkup(
      <AuthorShell signOut={() => Promise.resolve()}>{null}</AuthorShell>,
    );
    const mark = html.indexOf('viewBox="0 0 96 96"');
    expect(mark).toBeGreaterThanOrEqual(0);
    expect(mark).toBeLessThan(html.indexOf(strings.appName));
  });
});

describe('the preview link of the author shell', () => {
  it('opens the preview in the tab the preview uses', () => {
    const html = renderToStaticMarkup(
      <AuthorShell signOut={() => Promise.resolve()}>{null}</AuthorShell>,
    );
    expect(html).toMatch(/<a href="\/author\/preview" target="tw-preview"[^>]*>Preview<\/a>/);
  });
});
