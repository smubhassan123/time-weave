// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Overview } from '@/shared/model';

import { AuthorCheckProvider } from './author-check';
import { ChangesList } from './changes-list';
import { NO_DRAFTS, overview } from './testing/overview';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const api = vi.hoisted(() => ({ markAllReady: vi.fn(), check: vi.fn() }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock('@/client/api/author-api', () => ({ authorApi: api }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

let container: HTMLElement;
let root: Root;
beforeEach(() => {
  api.markAllReady.mockReset();
  api.check.mockReset();
  api.check.mockReturnValue(new Promise(() => undefined));
  refresh.mockReset();
  container = document.createElement('div');
  root = createRoot(container);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
});

const SAVED = { edit: { editId: 'e1', changedRecords: [], readinessChanges: [] } };

function mount(draftCounts: Overview['changes']['draftCounts']) {
  act(() => {
    root.render(
      <AuthorCheckProvider>
        <ChangesList changes={{ ...overview().changes, draftCounts }} />
      </AuthorCheckProvider>,
    );
  });
}

const buttons = () =>
  [...container.querySelectorAll('button')]
    .map((button) => button.textContent)
    .filter((label) => label.startsWith('Mark all'));
const press = async (label: string) => {
  const button = [...container.querySelectorAll('button')].find((b) => b.textContent === label);
  await act(() => {
    button?.click();
    return Promise.resolve();
  });
};

describe('Mark all ready', () => {
  it('shows no button when nothing is a draft', () => {
    mount(NO_DRAFTS);
    expect(buttons()).toEqual([]);
  });

  it('shows one button with the count, and none per type, when only one type has drafts', () => {
    mount({ ...NO_DRAFTS, event: 149 });
    expect(buttons()).toEqual(['Mark all ready to publish (149)']);
  });

  it('adds a button for each type that has drafts when there are several', () => {
    mount({ ...NO_DRAFTS, entity: 302, event: 149, passage: 384 });
    expect(buttons()).toEqual([
      'Mark all ready to publish (835)',
      'Mark all 302 entities ready to publish',
      'Mark all 149 events ready to publish',
      'Mark all 384 passages ready to publish',
    ]);
    expect(container.textContent).toContain('can be undone from the workspace history');
  });

  it('asks for every draft, then refreshes the page', async () => {
    api.markAllReady.mockResolvedValue({ ok: true, data: SAVED });
    mount({ ...NO_DRAFTS, entity: 2, event: 3 });
    await press('Mark all ready to publish (5)');

    expect(api.markAllReady).toHaveBeenCalledWith({});
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('asks for the drafts of one type from its button', async () => {
    api.markAllReady.mockResolvedValue({ ok: true, data: SAVED });
    mount({ ...NO_DRAFTS, entity: 2, event: 3 });
    await press('Mark all 3 events ready to publish');

    expect(api.markAllReady).toHaveBeenCalledWith({ type: 'event' });
  });

  it('disables the buttons while it saves', async () => {
    api.markAllReady.mockReturnValue(new Promise(() => undefined));
    mount({ ...NO_DRAFTS, entity: 2, event: 3 });
    await press('Mark all ready to publish (5)');

    const disabled = [...container.querySelectorAll('button')]
      .filter((button) => button.textContent.startsWith('Mark all'))
      .map((button) => button.disabled);
    expect(disabled).toEqual([true, true, true]);
  });

  it('shows why it failed, and does not refresh', async () => {
    api.markAllReady.mockResolvedValue({
      ok: false,
      error: { code: 'unprocessable', message: 'There are no drafts to mark ready.', details: [] },
    });
    mount({ ...NO_DRAFTS, event: 3 });
    await press('Mark all ready to publish (3)');

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'The change was not saved. There are no drafts to mark ready.',
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});
