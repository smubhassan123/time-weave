import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/server/http/errors';
import { strings } from '@/shared/strings';

import WorkspaceLayout from './(workspace)/layout';
import WorkspacePage from './(workspace)/page';
import SignInPage from './sign-in/page';

const requireAuthor = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock('@/server/auth/require-author', () => ({ requireAuthor: () => requireAuthor() }));
vi.mock('next/navigation', () => ({
  redirect: (path: string): never => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  },
}));
vi.mock('@/server/supabase/session-client', () => ({ createSessionClient: vi.fn() }));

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
    const unknown = await signInMarkup('<script>alert(1)</script>');
    expect(unknown).not.toContain('alert(1)');
    expect(unknown).not.toContain('role="alert"');
  });

  it('offers no way to sign up', async () => {
    expect(await signInMarkup()).not.toMatch(/sign[ -]?up|register|create (an )?account/i);
  });
});

describe('the workspace placeholder', () => {
  beforeEach(() => {
    requireAuthor.mockReset();
  });

  it('has a heading, the placeholder line, and a sign-out button', () => {
    const html = renderToStaticMarkup(<WorkspacePage />);
    expect(html).toContain(text.workspace.heading);
    expect(html).toContain(text.workspace.placeholder);
    expect(html).toContain(text.workspace.signOut);
    expect(html).toContain('<form');
  });

  it('renders for the author', async () => {
    requireAuthor.mockResolvedValue({ userId: 'u', db: {} });
    const layout = await WorkspaceLayout({ children: <p>Inside</p> });
    expect(renderToStaticMarkup(layout)).toBe('<p>Inside</p>');
  });

  it.each(['unauthorized', 'forbidden'] as const)(
    'sends a %s visitor to the sign-in page instead of rendering',
    async (code) => {
      requireAuthor.mockRejectedValue(new AppError(code, 'No.'));
      await expect(WorkspaceLayout({ children: <p>Inside</p> })).rejects.toThrow(
        'NEXT_REDIRECT /author/sign-in',
      );
    },
  );
});
