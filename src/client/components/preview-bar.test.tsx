// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { announceWorkspaceChange } from '@/client/api/workspace-channel';
import { CONSISTENT, CONTRADICTION } from '@/client/author/testing/overview';
import type { CheckResponse } from '@/shared/model';

import { PreviewBar, PreviewBlocked } from './preview-bar';

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.clearAllMocks();
});

const render = async (node: React.ReactNode) => {
  await act(async () => {
    root.render(node);
    await Promise.resolve();
  });
};

const UPDATED = '2026-12-08T14:52:03.123Z';

describe('the preview bar', () => {
  it('says what the page is, when it was made, and the way back to editing', async () => {
    await render(<PreviewBar includeDrafts setIncludeDrafts={vi.fn()} updatedAt={UPDATED} />);
    expect(container.textContent).toContain('Preview — your workspace, not published');
    expect(container.textContent).toContain('Updated 14:52:03 UTC');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/author');
    expect(container.querySelector('a')?.textContent).toBe('Back to editing');
  });

  it('has a switch for the drafts that shows the choice made', async () => {
    await render(<PreviewBar includeDrafts setIncludeDrafts={vi.fn()} updatedAt={UPDATED} />);
    const drafts = container.querySelector<HTMLInputElement>('input[role="switch"]');
    expect(drafts?.checked).toBe(true);
    expect(container.textContent).toContain('Include drafts');
    await render(
      <PreviewBar includeDrafts={false} setIncludeDrafts={vi.fn()} updatedAt={UPDATED} />,
    );
    expect(container.querySelector<HTMLInputElement>('input[role="switch"]')?.checked).toBe(false);
  });

  it('keeps the choice through its action, then draws the page again', async () => {
    const set = vi.fn().mockResolvedValue(undefined);
    await render(<PreviewBar includeDrafts setIncludeDrafts={set} updatedAt={UPDATED} />);
    await act(async () => {
      container.querySelector<HTMLInputElement>('input[role="switch"]')?.click();
      await Promise.resolve();
    });
    expect(set).toHaveBeenCalledWith(false);
    await vi.waitFor(() => {
      expect(router.refresh).toHaveBeenCalledTimes(1);
    });
  });

  it('draws the page again when another page of the browser announces a save', async () => {
    await render(<PreviewBar includeDrafts setIncludeDrafts={vi.fn()} updatedAt={UPDATED} />);
    expect(router.refresh).not.toHaveBeenCalled();
    announceWorkspaceChange();
    await vi.waitFor(() => {
      expect(router.refresh).toHaveBeenCalledTimes(1);
    });
    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
    root = createRoot(container);
    announceWorkspaceChange();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
});

describe('the preview of a workspace with problems', () => {
  const BLOCKED: CheckResponse = {
    ...CONSISTENT,
    status: 'invalid',
    problems: [
      {
        code: 'draft',
        item: { type: 'entity', id: '00000000-0000-4000-8000-000000000001' },
        refers: null,
        message: 'The picture of The Trench is not ready',
      },
    ],
  };

  it('lists the problems in place of the page', async () => {
    await render(
      <PreviewBlocked check={BLOCKED} includeDrafts={false} setIncludeDrafts={vi.fn()} />,
    );
    expect(container.textContent).toContain('cannot be previewed');
    expect(container.textContent).toContain('The picture of The Trench is not ready');
    expect(container.querySelector('button')).toBeNull();
  });

  it('lists the contradictions the same way', async () => {
    await render(
      <PreviewBlocked check={CONTRADICTION} includeDrafts={false} setIncludeDrafts={vi.fn()} />,
    );
    expect(container.textContent).toContain('cannot all hold together');
  });

  it('offers the ready items only while drafts are included, and previews them on a click', async () => {
    const set = vi.fn().mockResolvedValue(undefined);
    await render(<PreviewBlocked check={BLOCKED} includeDrafts setIncludeDrafts={set} />);
    const button = container.querySelector('button');
    expect(button?.textContent).toBe('Preview ready items only');
    await act(async () => {
      button?.click();
      await Promise.resolve();
    });
    expect(set).toHaveBeenCalledWith(false);
    await vi.waitFor(() => {
      expect(router.refresh).toHaveBeenCalledTimes(1);
    });
  });
});
