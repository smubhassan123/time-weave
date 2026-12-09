// @vitest-environment jsdom
import { act, startTransition, Suspense, use, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { polyfillDialog } from '@/client/components/testing/dialog';
import type { ChangeItem } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ChangesList } from './changes-list';
import { EVENT_ID, PERSON_ID, overview } from './testing/overview';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const api = vi.hoisted(() => ({
  saveEditUnchecked: vi.fn(),
  saveEdit: vi.fn(),
  check: vi.fn(),
  discardPreview: vi.fn(),
}));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('@/client/api/author-api', () => ({ authorApi: api }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const SAVED = { edit: { editId: 'e1', changedRecords: [], readinessChanges: [] } };
const REFUSED = {
  ok: false,
  error: { code: 'unprocessable', message: 'The Badr does not exist.', details: [] },
};

let container: HTMLElement;
let root: Root;
/** Lets a test finish the refresh the page asked for. */
let finishRefresh: () => void;
/** The items the page holds: what the refresh brings. */
let items: ChangeItem[];
let askRefresh: () => void;

/**
 * Stands in for the page the workspace screen sits in: `router.refresh()` starts a transition
 * that draws the page again with the items it holds now, and the page waits (suspends) until the
 * test finishes the refresh, as the page waits for the server's answer.
 */
function Page() {
  const [round, setRound] = useState(0);
  const [pending, setPending] = useState<Promise<void> | null>(null);
  useEffect(() => {
    askRefresh = () => {
      startTransition(() => {
        setPending(
          new Promise<void>((resolve) => {
            finishRefresh = resolve;
          }),
        );
        setRound((n) => n + 1);
      });
    };
  }, []);
  return (
    <Suspense fallback={null}>
      <Waiting pending={pending} />
      <ChangesList key="list" changes={{ ...overview().changes, items: [...items] }} />
      <span data-round={round} />
    </Suspense>
  );
}

function Waiting({ pending }: { pending: Promise<void> | null }) {
  if (pending !== null) {
    use(pending);
  }
  return null;
}

beforeAll(polyfillDialog);
beforeEach(() => {
  api.saveEditUnchecked.mockReset();
  api.saveEdit.mockReset();
  api.check.mockReset();
  api.discardPreview.mockReset();
  router.refresh.mockReset();
  router.refresh.mockImplementation(() => {
    askRefresh();
  });
  items = overview().changes.items;
  container = document.createElement('div');
  root = createRoot(container);
  act(() => {
    root.render(<Page />);
  });
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
});

const group = (title: string) =>
  [...container.querySelectorAll('[role="group"]')].find((element) =>
    element.getAttribute('aria-label')?.includes(title),
  );
const buttons = (title: string) => [...(group(title)?.querySelectorAll('button') ?? [])];
const pressed = (title: string) =>
  buttons(title).map((button) => [button.textContent, button.getAttribute('aria-pressed')]);
const disabled = (title: string) => buttons(title).map((button) => button.disabled);
const press = async (title: string, label: string) => {
  await act(() => {
    buttons(title)
      .find((button) => button.textContent === label)
      ?.click();
    return Promise.resolve();
  });
};

const dialogButton = (label: string) =>
  [...container.querySelectorAll('dialog button')].find((button) => button.textContent === label);
const confirm = async (label: string) => {
  await act(() => {
    (dialogButton(label) as HTMLButtonElement | undefined)?.click();
    return Promise.resolve();
  });
};

describe('the Draft/Ready toggle', () => {
  it('saves without the check, flips at once, and keeps both buttons locked until the refresh is done', async () => {
    let finishSave: (value: unknown) => void = () => undefined;
    api.saveEditUnchecked.mockReturnValue(
      new Promise((resolve) => {
        finishSave = resolve;
      }),
    );
    expect(pressed('Ubaydah')).toEqual([
      ['Draft', 'true'],
      ['Ready', 'false'],
    ]);

    await press('Ubaydah', 'Ready');
    // The save has not answered, and the toggle already shows the new state, locked.
    expect(pressed('Ubaydah')).toEqual([
      ['Draft', 'false'],
      ['Ready', 'true'],
    ]);
    expect(disabled('Ubaydah')).toEqual([true, true]);
    expect(api.saveEditUnchecked).toHaveBeenCalledWith({
      summary: 'Marked “Ubaydah” ready to publish',
      operations: [{ op: 'set_readiness', type: 'entity', id: PERSON_ID, readiness: 'ready' }],
    });
    // The check is the refresh's to read, not the save's.
    expect(api.saveEdit).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();

    // The save is done; the page is drawn again with the old state until the refresh answers.
    await act(async () => {
      finishSave({ ok: true, data: SAVED });
      await Promise.resolve();
    });
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(pressed('Ubaydah')).toEqual([
      ['Draft', 'false'],
      ['Ready', 'true'],
    ]);
    expect(disabled('Ubaydah')).toEqual([true, true]);
    // The other rows are not locked by it.
    expect(disabled('Badr')).toEqual([false, false]);

    // The refresh answers with the item as the server holds it now.
    items = items.map((item) => (item.id === PERSON_ID ? { ...item, readiness: 'ready' } : item));
    await act(async () => {
      finishRefresh();
      await Promise.resolve();
    });
    expect(pressed('Ubaydah')).toEqual([
      ['Draft', 'false'],
      ['Ready', 'true'],
    ]);
    expect(disabled('Ubaydah')).toEqual([false, false]);
  });

  it('flips back and shows the error when the save is refused, with nothing to refresh', async () => {
    api.saveEditUnchecked.mockResolvedValue(REFUSED);
    await press('Badr', 'Draft');
    await confirm(strings.author.readiness.takeOffConfirm.confirm);

    expect(pressed('Badr')).toEqual([
      ['Draft', 'false'],
      ['Ready', 'true'],
    ]);
    expect(disabled('Badr')).toEqual([false, false]);
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'The change was not saved. The Badr does not exist.',
    );
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('asks before it takes an item of the release off the site, and saves only when told to', async () => {
    api.saveEditUnchecked.mockResolvedValue({ ok: true, data: SAVED });
    await press('Badr', 'Draft');

    expect(container.querySelector('dialog')?.textContent).toContain(
      'stays on the site until the next publish',
    );
    expect(api.saveEditUnchecked).not.toHaveBeenCalled();

    await confirm(strings.author.readiness.takeOffConfirm.keep);
    expect(container.querySelector('dialog')).toBeNull();
    expect(api.saveEditUnchecked).not.toHaveBeenCalled();

    await press('Badr', 'Draft');
    await confirm(strings.author.readiness.takeOffConfirm.confirm);
    expect(api.saveEditUnchecked).toHaveBeenCalledWith({
      summary: 'Marked “Badr” as a draft',
      operations: [{ op: 'set_readiness', type: 'event', id: EVENT_ID, readiness: 'draft' }],
    });
  });

  it('does not ask before it marks a new item as a draft', async () => {
    api.saveEditUnchecked.mockResolvedValue({ ok: true, data: SAVED });
    items = items.map((item) => (item.id === PERSON_ID ? { ...item, readiness: 'ready' } : item));
    act(() => {
      root.render(<Page />);
    });
    await press('Ubaydah', 'Draft');
    expect(container.querySelector('dialog')).toBeNull();
    expect(api.saveEditUnchecked).toHaveBeenCalledOnce();
  });

  it('offers Discard on a row the release holds, and not on a new one', () => {
    const discards = [...container.querySelectorAll('button')]
      .map((button) => button.getAttribute('aria-label') ?? '')
      .filter((label) => label.startsWith('Discard changes to'));
    expect(discards).toEqual(['Discard changes to Badr']);
  });

  it('shows what a discard would do, and writes the discard only when confirmed', async () => {
    api.discardPreview.mockResolvedValue({
      ok: true,
      data: { release: 3, fields: ['Title'], restored: [], removed: [], backOnSite: false },
    });
    api.saveEditUnchecked.mockResolvedValue({ ok: true, data: SAVED });
    const discard = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Discard changes to Badr"]',
    );
    await act(async () => {
      discard?.click();
      await Promise.resolve();
    });
    expect(api.discardPreview).toHaveBeenCalledWith({ type: 'event', id: EVENT_ID });
    expect(container.querySelector('dialog')?.textContent).toContain('Title');
    expect(api.saveEditUnchecked).not.toHaveBeenCalled();

    await confirm(strings.author.discard.confirm);
    expect(api.saveEditUnchecked).toHaveBeenCalledWith({
      summary: 'Discarded changes to “Badr”',
      operations: [{ op: 'revert_to_release', type: 'event', id: EVENT_ID }],
    });
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it('does not save the state the item already has', async () => {
    await press('Badr', 'Ready');
    expect(api.saveEditUnchecked).not.toHaveBeenCalled();
  });
});
