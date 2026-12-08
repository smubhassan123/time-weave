import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CONSISTENT } from '@/client/author/testing/overview';
import type { CheckResponse } from '@/shared/model';

import ReleaseLayout from './layout';

const mocks = vi.hoisted(() => ({ author: vi.fn(), preview: vi.fn() }));
vi.mock('@/server/auth', () => ({ requireAuthorPage: () => mocks.author() as unknown }));
vi.mock('@/server/preview', () => ({
  currentPreview: (author: unknown) => mocks.preview(author) as unknown,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('./preview-action', () => ({ setIncludeDraftsAction: vi.fn() }));

const AUTHOR = { userId: 'author' };
const page = <p>The page</p>;
const render = async (release: string) =>
  renderToStaticMarkup(
    await ReleaseLayout({ children: page, params: Promise.resolve({ release }) }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.author.mockResolvedValue(AUTHOR);
});

describe('the layout of a release', () => {
  it('draws a published release as it is, asking for nobody', async () => {
    expect(await render('7')).toBe('<p>The page</p>');
    expect(mocks.author).not.toHaveBeenCalled();
    expect(mocks.preview).not.toHaveBeenCalled();
  });

  it('puts the preview bar above the page of the preview, for the author', async () => {
    mocks.preview.mockResolvedValue({
      status: 'ready',
      includeDrafts: true,
      updatedAt: '2026-12-08T14:52:03.000Z',
    });
    const html = await render('preview');
    expect(mocks.preview).toHaveBeenCalledWith(AUTHOR);
    expect(html.indexOf('Preview — your workspace, not published')).toBeLessThan(
      html.indexOf('<p>The page</p>'),
    );
    expect(html).toContain('Updated 14:52:03 UTC');
    expect(html).toContain('Include drafts');
  });

  it('shows the problems in place of the page when the workspace cannot be drawn', async () => {
    const check: CheckResponse = {
      ...CONSISTENT,
      status: 'invalid',
      problems: [
        {
          code: 'draft',
          item: { type: 'entity', id: '00000000-0000-4000-8000-000000000001' },
          refers: null,
          message: 'Abu Bakr is a draft',
        },
      ],
    };
    mocks.preview.mockResolvedValue({
      status: 'blocked',
      includeDrafts: true,
      updatedAt: '2026-12-08T14:52:03.000Z',
      check,
    });
    const html = await render('preview');
    expect(html).toContain('Preview — your workspace, not published');
    expect(html).toContain('Abu Bakr is a draft');
    expect(html).toContain('Preview ready items only');
    expect(html).not.toContain('<p>The page</p>');
  });

  it('sends anyone but the author away before reading anything', async () => {
    mocks.author.mockRejectedValue(new Error('REDIRECT /author/sign-in'));
    await expect(render('preview')).rejects.toThrow('REDIRECT /author/sign-in');
    expect(mocks.preview).not.toHaveBeenCalled();
  });
});
