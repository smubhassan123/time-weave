// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { importResponseSchema } from '@/shared/model';
import type { ImportDraft, ImportRequest, ImportResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { EventImport } from './event-import';
import { EventImportDrop } from './event-import-drop';

const importFile = vi.fn<(request: ImportRequest) => Promise<unknown>>();

vi.mock('@/client/api/author-api', () => ({
  authorApi: { importFile: (request: ImportRequest) => importFile(request) },
}));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.event.editor.importFile;
const EVENT = '60000000-0000-4000-8000-000000000001';
const OTHER = '60000000-0000-4000-8000-000000000002';

const none = {
  person: 0,
  polity: 0,
  group: 0,
  event: 0,
  passage: 0,
  participation: 0,
  rule: 0,
  source: 0,
  path: 0,
  comparison: 0,
};

const response = (patch: Partial<ImportResponse>): { ok: true; data: ImportResponse } => ({
  ok: true,
  data: importResponseSchema.parse({
    fileName: 'events.md',
    status: 'previewed',
    added: { ...none, event: 1 },
    updated: none,
    unchanged: none,
    errors: [],
    warnings: [],
    flagged: [],
    events: [],
    draft: null,
    editId: null,
    check: null,
    ...patch,
  }),
});

let container: HTMLElement;
let root: Root;

beforeEach(() => {
  importFile.mockReset();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

const filled: EventImport = {
  eventId: EVENT,
  slug: 'badr',
  summary: null,
  form: {} as EventImport['form'],
  newSources: [],
  passageOps: [],
  passages: [],
  flags: {},
  place: { name: 'Atlantis', reason: 'unknown' },
};

async function mount(onDraft: (draft: ImportDraft) => EventImport | null = () => filled) {
  await act(async () => {
    root.render(<EventImportDrop onDraft={onDraft} />);
    await Promise.resolve();
  });
  return onDraft;
}

async function choose(name: string, contents = '---\ntitle: Badr\n---\n') {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (input === null) {
    throw new Error('no file input');
  }
  const file = new File([contents], name, { type: 'text/markdown' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const button = (label: RegExp | string) =>
  [...container.querySelectorAll('button')].find((candidate) =>
    typeof label === 'string' ? candidate.textContent === label : label.test(candidate.textContent),
  );

describe('the drop zone of a new event', () => {
  it('says what it takes, and has a visible Choose file button', async () => {
    await mount();
    expect(container.textContent).toContain(text.drop);
    expect(button(text.choose)).toBeDefined();
  });

  it('refuses a file that is not markdown without sending anything', async () => {
    await mount();
    await choose('events.json');
    expect(container.textContent).toContain(text.wrongType);
    expect(importFile).not.toHaveBeenCalled();
  });

  it('asks for a preview, which writes nothing, and fills the form from the one event', async () => {
    importFile.mockResolvedValue(
      response({
        events: [{ row: 1, title: 'Badr', slug: 'badr', eventId: EVENT, outcome: 'added' }],
        draft: { eventId: EVENT, slug: 'badr', operations: [], people: [], place: null },
      }),
    );
    const onDraft = vi.fn(() => filled);
    await mount(onDraft);
    await choose('events.md');
    expect(importFile).toHaveBeenCalledTimes(1);
    expect(importFile).toHaveBeenCalledWith({
      fileName: 'events.md',
      format: 'markdown',
      text: '---\ntitle: Badr\n---\n',
      preview: true,
    });
    expect(onDraft).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Nothing is saved until you press Save');
    expect(container.textContent).toContain('“Atlantis”');
  });

  it('lists the errors with their lines, and fills nothing', async () => {
    importFile.mockResolvedValue(
      response({
        status: 'rejected',
        errors: [
          { section: 'events', row: 12, column: 'title', message: 'This event has no title.' },
        ],
      }),
    );
    const onDraft = vi.fn(() => filled);
    await mount(onDraft);
    await choose('events.md');
    expect(container.textContent).toContain('Events, line 12, title: This event has no title.');
    expect(onDraft).not.toHaveBeenCalled();
  });

  it('lists the events of a larger file, and adds them as drafts only when asked', async () => {
    const events = [
      { row: 1, title: 'Badr', slug: 'badr', eventId: EVENT, outcome: 'added' as const },
      { row: 9, title: 'Uḥud', slug: 'uhud', eventId: OTHER, outcome: 'added' as const },
    ];
    importFile.mockResolvedValueOnce(response({ events }));
    importFile.mockResolvedValueOnce(response({ status: 'imported', events }));
    await mount();
    await choose('events.md');
    expect(container.textContent).toContain('This file has 2 events');
    expect(container.textContent).toContain('Uḥud');
    expect(importFile).toHaveBeenCalledTimes(1);

    await act(async () => {
      button('Add 2 events as drafts')?.click();
      await Promise.resolve();
    });
    expect(importFile).toHaveBeenCalledTimes(2);
    expect(importFile.mock.calls[1]?.[0]).not.toHaveProperty('preview');
    expect(container.textContent).toContain('Added 2 events as drafts');
    expect([...container.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      expect.stringContaining(EVENT),
      expect.stringContaining(OTHER),
    ]);
  });
});
