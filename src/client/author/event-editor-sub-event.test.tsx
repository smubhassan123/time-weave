// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installLayoutStubs } from '@/client/components/rich-text-editor/testing/dom-stubs';
import type { EditResponse, EventOrderResponse, WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

import { AuthorCheckProvider } from './author-check';
import { EventEditor } from './event-editor';
import { EVENT_ID, PARTICIPATION_ID, eventOptions, savedEvent } from './testing/events';

const consistent = { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] };
const SAVED_ORDER: EventOrderResponse = {
  status: 'available',
  related: [
    {
      eventId: 'other',
      title: 'The Hijra',
      editor: { type: 'event', id: 'other' },
      answer: 'after',
      detail: 'Begins after The Hijra.',
      rules: [],
    },
  ],
};

const saved = (changedRecords: EditResponse['edit']['changedRecords']) => ({
  ok: true,
  data: {
    edit: { editId: 'edit-1', changedRecords, readinessChanges: [] },
    check: consistent,
    order: SAVED_ORDER,
  },
});

const { saveEdit, eventOrder } = vi.hoisted(() => ({
  saveEdit: vi.fn(),
  eventOrder: vi.fn(() =>
    Promise.resolve({ ok: true, data: { status: 'available', related: [] } }),
  ),
}));
vi.mock('@/client/api/author-api', () => ({
  authorApi: {
    saveEdit,
    check: vi.fn(() => Promise.resolve({ ok: true, data: consistent })),
    eventOrder,
    pathTiming: vi.fn(() =>
      Promise.resolve({ ok: true, data: { status: 'unavailable', reason: 'validation' } }),
    ),
    saveWorkingCopy: vi.fn(() => Promise.resolve({ ok: true, data: { updatedAt: 'now' } })),
  },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/author/events',
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.event.editor;

let container: HTMLElement;
let root: Root;

const account = (words: string) => ({
  schemaVersion: 1 as const,
  doc: {
    type: 'doc' as const,
    content: [{ type: 'paragraph' as const, content: [{ type: 'text' as const, text: words }] }],
  },
});

function eventWithAccount() {
  const data = savedEvent();
  const [first, second] = data.participations;
  if (first === undefined || second === undefined) {
    throw new Error('expected two participations');
  }
  return {
    ...data,
    participations: [
      { ...first, version: { ...first.version, narrative: account('He dug the trench.') } },
      second,
    ],
  };
}

async function mount(data = eventWithAccount()) {
  await act(async () => {
    root.render(
      <AuthorCheckProvider>
        <EventEditor data={data} options={eventOptions()} />
      </AuthorCheckProvider>,
    );
    await Promise.resolve();
  });
}

const button = (label: string | RegExp): HTMLButtonElement => {
  const found = [...container.querySelectorAll('button')].find((candidate) =>
    typeof label === 'string' ? candidate.textContent === label : label.test(candidate.textContent),
  );
  if (found === undefined) {
    throw new Error(`no button ${String(label)}`);
  }
  return found;
};

async function click(element: HTMLElement) {
  await act(async () => {
    element.click();
    await Promise.resolve();
  });
}

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });
}

async function openSubEventForm() {
  await click(button(/^Account · /));
  await click(button(text.who.giveDate));
  const title = container.querySelector<HTMLInputElement>(
    `input[placeholder="${text.who.subEvent.titlePlaceholder}"]`,
  );
  if (title === null) {
    throw new Error('no title field');
  }
  return title;
}

beforeEach(() => {
  installLayoutStubs();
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

describe('making a sub-event in the event editor', () => {
  it('saves one edit that makes the event, its participation and rule, and takes the account out of the part', async () => {
    saveEdit.mockResolvedValue(
      saved([
        { type: 'event', id: 'sub', revision: 1, change: 'created' },
        { type: 'participation', id: PARTICIPATION_ID, revision: 2, change: 'revised' },
      ]),
    );
    await mount();
    // How the event's order was worked out is read once when the editor opens; a save answers
    // with it from the plan of its check, so nothing is read again.
    expect(eventOrder).toHaveBeenCalledExactlyOnceWith({ eventId: EVENT_ID });
    expect(container.textContent).toContain(text.order.empty);
    await type(await openSubEventForm(), 'The Prophet meets Salmān');
    await click(button(text.who.subEvent.make));
    expect(eventOrder).toHaveBeenCalledTimes(1);
    expect(saveEdit.mock.calls[0]?.[1]).toEqual({ order: { eventId: EVENT_ID } });
    expect(container.textContent).toContain('Begins after The Hijra.');
    expect(container.textContent).not.toContain(text.order.empty);

    expect(saveEdit).toHaveBeenCalledTimes(1);
    const edit = saveEdit.mock.calls[0]?.[0] as WorkspaceEdit;
    expect(edit.operations.map((op) => op.op)).toEqual([
      'create_event',
      'save_participation',
      'save_rule',
      'save_participation',
    ]);
    expect(edit.operations[3]).toMatchObject({
      participationId: PARTICIPATION_ID,
      version: { eventId: EVENT_ID, headline: 'Led the defence', narrative: null },
    });

    // The author is told, with a way to open it; the part has no account left, and the page
    // still says it is saved.
    expect(container.textContent).toContain(
      'Made “The Prophet meets Salmān”, kept inside this event.',
    );
    const open = [...container.querySelectorAll('a')].find(
      (link) => link.textContent === text.who.subEvent.open,
    );
    expect(open?.getAttribute('href')).toMatch(/^\/author\/events\/.+/);
    expect(button(/^Add account/)).not.toBeNull();
    expect(container.querySelector('[role="status"]')?.textContent).toContain(text.saved);
    expect(container.textContent).not.toContain(text.unsaved);
  });

  it('says what went wrong, and changes nothing, when the edit does not save', async () => {
    saveEdit.mockResolvedValue({
      ok: false,
      error: { code: 'invalid_input', message: 'Nope', details: [] },
    });
    await mount();
    await type(await openSubEventForm(), 'The Prophet meets Salmān');
    await click(button(text.who.subEvent.make));
    expect(container.textContent).toContain('The event was not saved. Nope');
    expect(container.textContent).not.toContain('kept inside this event.');
    expect(button(/^Account · /)).not.toBeNull();
  });

  it('makes the sub-event on Enter in the title, and never submits the event form', async () => {
    saveEdit.mockResolvedValue(saved([]));
    await mount();
    const title = await openSubEventForm();
    await type(title, 'The Prophet meets Salmān');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    await act(async () => {
      title.dispatchEvent(enter);
      await Promise.resolve();
    });
    // Enter would otherwise submit the form the field is in, which saves the whole event.
    expect(enter.defaultPrevented).toBe(true);
    expect(saveEdit).toHaveBeenCalledTimes(1);
    expect((saveEdit.mock.calls[0]?.[0] as WorkspaceEdit).operations[0]?.op).toBe('create_event');
  });

  it('does nothing on Enter while the event has changes that are not saved', async () => {
    await mount();
    const title = await openSubEventForm();
    const headline = container.querySelector<HTMLInputElement>('input[value="Led the defence"]');
    if (headline === null) {
      throw new Error('no headline field');
    }
    await type(headline, 'Led the whole defence');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    await act(async () => {
      title.dispatchEvent(enter);
      await Promise.resolve();
    });
    expect(enter.defaultPrevented).toBe(true);
    expect(saveEdit).not.toHaveBeenCalled();
  });

  it('asks for a title first', async () => {
    await mount();
    await openSubEventForm();
    await click(button(text.who.subEvent.make));
    expect(saveEdit).not.toHaveBeenCalled();
    expect(container.textContent).toContain(text.who.subEvent.errors.title);
  });

  it('waits for the event to be saved when it has changes', async () => {
    await mount();
    await openSubEventForm();
    const headline = container.querySelector<HTMLInputElement>('input[value="Led the defence"]');
    if (headline === null) {
      throw new Error('no headline field');
    }
    await type(headline, 'Led the whole defence');
    expect(button(text.who.subEvent.make).disabled).toBe(true);
    expect(container.textContent).toContain(text.who.subEvent.saveFirst);
  });
});
