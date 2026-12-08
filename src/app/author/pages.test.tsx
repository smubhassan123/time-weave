import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthorCheckProvider } from '@/client/author/author-check';
import { CONTRADICTION, RELEASES, overview } from '@/client/author/testing/overview';
import { AppError } from '@/server/http/errors';
import { strings } from '@/shared/strings';

import WorkspaceLayout from './(workspace)/layout';
import WorkspacePage from './(workspace)/page';
import ReleaseHistoryPage from './(workspace)/release-history/page';
import SignInPage from './sign-in/page';

const requireAuthor = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock('@/server/auth/require-author', () => ({ requireAuthor: () => requireAuthor() }));
vi.mock('next/navigation', () => ({
  redirect: (path: string): never => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  },
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => '/author/entities',
}));
vi.mock('@/server/supabase/session-client', () => ({ createSessionClient: vi.fn() }));
const entry = vi.hoisted(() => vi.fn<() => Promise<string | null>>());
vi.mock('@/server/preview', () => ({ previewEntryHref: () => entry() }));
vi.mock('@/server/author', () => ({
  loadAuthorOverview: () => Promise.resolve(overview({ check: CONTRADICTION })),
  listPublishedReleases: () => Promise.resolve({ releases: RELEASES }),
}));

const text = strings.author;

async function signInMarkup(error?: string) {
  const page = await SignInPage({
    searchParams: Promise.resolve(error === undefined ? {} : { error }),
  });
  return renderToStaticMarkup(page);
}

describe('the sign-in page', () => {
  it('is a plain form with an email, a password, and a submit button', async () => {
    const html = await signInMarkup();
    expect(html).toContain('<form');
    expect(html).toContain('type="email"');
    expect(html).toContain('type="password"');
    expect(html).toContain(text.signIn.submit);
    expect(html).not.toContain('role="alert"');
  });

  it('shows the message for a known error code, and ignores any other text', async () => {
    expect(await signInMarkup('refused')).toContain(text.signIn.errors.refused);
    expect(await signInMarkup('input')).toContain(text.signIn.errors.input);
    expect(await signInMarkup('too_many')).toContain(text.signIn.errors.too_many);
    const unknown = await signInMarkup('<script>alert(1)</script>');
    expect(unknown).not.toContain('alert(1)');
    expect(unknown).not.toContain('role="alert"');
  });

  it('offers no way to sign up', async () => {
    expect(await signInMarkup()).not.toMatch(/sign[ -]?up|register|create (an )?account/i);
  });
});

describe('the workspace', () => {
  beforeEach(() => {
    requireAuthor.mockReset();
    requireAuthor.mockResolvedValue({ userId: 'u', db: {} });
    entry.mockReset();
    entry.mockResolvedValue('/author/preview/weave?entities=a1&mode=lanes');
  });

  it('shows the workspace screen: counts, attention, changes, and the publish panel', async () => {
    const html = renderToStaticMarkup(
      <AuthorCheckProvider>{await WorkspacePage()}</AuthorCheckProvider>,
    );
    expect(html).toContain(text.workspace.heading);
    expect(html).toContain(text.workspace.attention.heading);
    expect(html).toContain('Changed since release 3');
    expect(html).toContain('Publish · fix 1 issue first');
  });

  it('lists the release history newest first', async () => {
    const html = renderToStaticMarkup(await ReleaseHistoryPage());
    expect(html).toContain(text.workspace.history.heading);
    expect([...html.matchAll(/Release (\d+)/g)].map((match) => match[1])).toEqual(['3', '2', '1']);
  });

  it('gives the shell the preview of the first life, or none before there is one', async () => {
    const html = renderToStaticMarkup(await WorkspaceLayout({ children: null }));
    expect(html).toContain('href="/author/preview/weave?entities=a1&amp;mode=lanes"');
    entry.mockResolvedValue(null);
    expect(renderToStaticMarkup(await WorkspaceLayout({ children: null }))).not.toContain(
      'tw-preview',
    );
  });

  it('renders the shell for the author: navigation, check status, publish, and sign out', async () => {
    const layout = await WorkspaceLayout({ children: <p>Inside</p> });
    const html = renderToStaticMarkup(layout);
    expect(html).toContain('<p>Inside</p>');
    for (const label of Object.values(text.shell.nav)) {
      expect(html).toContain(label);
    }
    expect(html).toContain(text.shell.check.checking);
    expect(html).toMatch(/<a[^>]*href="\/author#publish"[^>]*>Publish release<\/a>/);
    expect(html).toContain(text.shell.signOut);
  });

  it('underlines the current page only', async () => {
    const html = renderToStaticMarkup(await WorkspaceLayout({ children: null }));
    const current = [...html.matchAll(/<a[^>]*aria-current="page"[^>]*>([^<]*)<\/a>/g)].map(
      (match) => match[1],
    );
    expect(current).toEqual([text.shell.nav.entities]);
  });

  it.each(['unauthorized', 'forbidden'] as const)(
    'sends a %s visitor to the sign-in page instead of rendering',
    async (code) => {
      requireAuthor.mockRejectedValue(new AppError(code, 'No.'));
      await expect(WorkspaceLayout({ children: <p>Inside</p> })).rejects.toThrow(
        'NEXT_REDIRECT /author/sign-in',
      );
      await expect(WorkspacePage()).rejects.toThrow('NEXT_REDIRECT /author/sign-in');
    },
  );
});
