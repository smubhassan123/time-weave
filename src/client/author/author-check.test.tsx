// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthorCheckProvider, useAuthorCheck } from './author-check';
import { CONSISTENT, CONTRADICTION, overview } from './testing/overview';
import { WorkspaceOverview } from './workspace-overview';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const api = vi.hoisted(() => ({ check: vi.fn() }));
vi.mock('@/client/api/author-api', () => ({ authorApi: api }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

let container: HTMLElement;
let root: Root;
beforeEach(() => {
  api.check.mockReset();
  container = document.createElement('div');
  root = createRoot(container);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
});

/** What the header would show: the status of the check the provider holds. */
function Status() {
  const { check } = useAuthorCheck();
  return <span data-testid="status">{check?.status ?? 'none'}</span>;
}

const status = () => container.querySelector('[data-testid="status"]')?.textContent;

describe('the author check provider', () => {
  it('reads the check once when no page has supplied one', async () => {
    api.check.mockResolvedValue({ ok: true, data: CONSISTENT });
    await act(async () => {
      root.render(
        <AuthorCheckProvider>
          <Status />
        </AuthorCheckProvider>,
      );
      await Promise.resolve();
    });

    expect(api.check).toHaveBeenCalledOnce();
    expect(status()).toBe('consistent');
  });

  it('does not ask for a check the workspace screen already holds', async () => {
    const clash = overview({ check: CONTRADICTION });
    await act(async () => {
      root.render(
        <AuthorCheckProvider>
          <Status />
          <WorkspaceOverview overview={clash} />
        </AuthorCheckProvider>,
      );
      await Promise.resolve();
    });

    expect(api.check).not.toHaveBeenCalled();
    expect(status()).toBe('contradiction');
  });

  it('shows the newer check when the screen is refreshed with one', () => {
    const show = (check: typeof CONSISTENT) => {
      act(() => {
        root.render(
          <AuthorCheckProvider>
            <Status />
            <WorkspaceOverview overview={overview({ check })} />
          </AuthorCheckProvider>,
        );
      });
    };
    show(CONSISTENT);
    expect(status()).toBe('consistent');
    show(CONTRADICTION);

    expect(status()).toBe('contradiction');
    expect(api.check).not.toHaveBeenCalled();
  });
});
