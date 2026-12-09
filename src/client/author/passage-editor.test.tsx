// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authorApi } from '@/client/api/author-api';
import { installLayoutStubs } from '@/client/components/rich-text-editor/testing/dom-stubs';
import { strings } from '@/shared/strings';

import { AuthorCheckProvider } from './author-check';
import { PassageEditor } from './passage-editor';
import { CONSISTENT } from './testing/overview';
import { PASSAGE_ID, passageOptions, savedPassage } from './testing/passages';

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/author/passages',
}));
vi.mock('@/client/api/author-api', () => ({
  authorApi: {
    check: vi.fn(),
    saveEdit: vi.fn(),
    addHadithCollection: vi.fn(),
    saveWorkingCopy: vi.fn(() => Promise.resolve({ ok: true, data: { updatedAt: 'now' } })),
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.passage.editor;
const picker = text.reference;

let container: HTMLElement;
let root: Root;

const saved = (revision: number) => ({
  ok: true,
  data: {
    edit: {
      editId: '00000000-0000-4000-8000-0000000000ee',
      changedRecords: [{ type: 'passage', id: PASSAGE_ID, change: 'revised', revision }],
      readinessChanges: [],
    },
    check: CONSISTENT,
  },
});

async function mount(props: Parameters<typeof PassageEditor>[0]) {
  await act(async () => {
    root.render(
      <AuthorCheckProvider>
        <PassageEditor {...props} />
      </AuthorCheckProvider>,
    );
    await Promise.resolve();
  });
}

const button = (label: string): HTMLButtonElement => {
  const found = [...container.querySelectorAll('button')].find(
    (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent) === label,
  );
  if (found === undefined) {
    throw new Error(`no button ${label}`);
  }
  return found;
};

async function click(element: HTMLElement) {
  await act(async () => {
    element.click();
    await Promise.resolve();
  });
}

function control(
  selector: string,
  label: string,
): HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement {
  const found = [
    ...container.querySelectorAll<HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement>(
      selector,
    ),
  ].find(
    (candidate) => container.querySelector(`label[for="${candidate.id}"]`)?.textContent === label,
  );
  if (found === undefined) {
    throw new Error(`no field ${label}`);
  }
  return found;
}

async function fill(selector: 'input' | 'select' | 'textarea', label: string, value: string) {
  const element = control(selector, label);
  const prototype = {
    input: HTMLInputElement.prototype,
    select: HTMLSelectElement.prototype,
    textarea: HTMLTextAreaElement.prototype,
  }[selector];
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
    element.dispatchEvent(new Event(selector === 'select' ? 'change' : 'input', { bubbles: true }));
    await Promise.resolve();
  });
}

beforeEach(() => {
  installLayoutStubs();
  vi.mocked(authorApi.check).mockResolvedValue({ ok: true, data: CONSISTENT });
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

describe('the passage editor for a new passage', () => {
  it('starts as a draft that is not saved, with no archive', async () => {
    await mount({ data: null, options: passageOptions() });
    expect(container.querySelector('h1')?.textContent).toBe(text.newTitle);
    expect(container.textContent).toContain(text.notSaved);
    expect(container.textContent).toContain(text.readiness.newNote);
    expect(container.textContent).not.toContain(text.aside.archive.open);
  });

  it('refuses an ayah past the end of the surah and says how long it is', async () => {
    await mount({ data: null, options: passageOptions() });
    await fill('select', picker.surah, '1');
    await fill('input', picker.firstAyah, '8');
    await fill('textarea', text.texts.arabic, 'الْحَمْدُ');
    await fill('textarea', text.texts.translation, 'Praise.');
    await click(button(text.save));
    expect(authorApi.saveEdit).not.toHaveBeenCalled();
    expect(container.textContent).toContain('The surah has only 7 ayahs.');
  });

  it('creates a verse in one edit and opens it', async () => {
    vi.mocked(authorApi.saveEdit).mockResolvedValue(saved(1) as never);
    await mount({ data: null, options: passageOptions() });
    await fill('select', picker.surah, '1');
    await fill('input', picker.firstAyah, '2');
    await fill('textarea', text.texts.arabic, 'الْحَمْدُ لِلَّهِ');
    await fill('textarea', text.texts.translation, 'All praise is for God.');
    await click(button(text.save));
    expect(authorApi.saveEdit).toHaveBeenCalledTimes(1);
    const [op] = vi.mocked(authorApi.saveEdit).mock.calls[0]?.[0].operations ?? [];
    expect(op).toMatchObject({
      op: 'create_passage',
      version: {
        reference: { kind: 'quran', surah: 1, firstAyah: 2, lastAyah: 2 },
        translation: 'All praise is for God.',
      },
      links: [],
    });
    expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/author\/passages\/.+/));
  });

  it('warns, without stopping the save, when the reference is already here', async () => {
    vi.mocked(authorApi.saveEdit).mockResolvedValue(saved(1) as never);
    await mount({ data: null, options: passageOptions() });
    await fill('select', picker.surah, '33');
    await fill('input', picker.firstAyah, '10');
    await fill('textarea', text.texts.arabic, 'x');
    await fill('textarea', text.texts.translation, 'y');
    expect(container.textContent).toContain(text.duplicate.heading);
    expect(container.textContent).toContain(text.duplicate.warning);
    expect(container.querySelector('a[href^="/author/passages/"]')?.textContent).toBe(
      'Open Qur’an 33:9-10',
    );
    await click(button(text.save));
    expect(authorApi.saveEdit).toHaveBeenCalledTimes(1);
  });

  it('asks for the collection and number of a hadith, and the Arabic and the meaning', async () => {
    await mount({ data: null, options: passageOptions() });
    await click(button(strings.author.passage.kinds.hadith));
    await click(button(text.save));
    expect(authorApi.saveEdit).not.toHaveBeenCalled();
    for (const message of [
      text.errors.collection,
      text.errors.number,
      text.errors.arabic,
      text.errors.translation,
    ]) {
      expect(container.textContent).toContain(message);
    }
    expect(container.textContent).not.toContain(text.texts.transliteration);
  });
});

describe('the passage editor for a saved passage', () => {
  it('shows the reference as its title, the events it is linked to, and the archive', async () => {
    await mount({ data: savedPassage(), options: passageOptions() });
    expect(container.querySelector('h1')?.textContent).toBe('Qur’an 33:9-10');
    expect(container.textContent).toContain(text.saved);
    expect(container.textContent).toContain('The Battle of the Trench');
    expect(container.textContent).toContain(strings.author.passage.relations.revealed_during);
    expect(button(text.aside.archive.open).disabled).toBe(false);
    // It is placed by its link, so a phase cannot be chosen too.
    expect(control('select', text.placement.era).disabled).toBe(true);
  });

  it('saves a changed meaning and a new readiness as two operations', async () => {
    vi.mocked(authorApi.saveEdit).mockResolvedValue(saved(3) as never);
    await mount({ data: savedPassage(), options: passageOptions() });
    await fill('textarea', text.texts.translation, 'Remember the favour of God.');
    await click(button(strings.author.readiness.markReady));
    expect(container.textContent).toContain(text.unsaved);
    expect(button(text.aside.archive.open).disabled).toBe(true);
    await click(button(text.save));
    const edit = vi.mocked(authorApi.saveEdit).mock.calls[0]?.[0];
    expect(edit?.operations.map((op) => op.op)).toEqual(['save_passage', 'set_readiness']);
    expect(container.textContent).toContain(text.saved);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('shows why a save failed', async () => {
    vi.mocked(authorApi.saveEdit).mockResolvedValue({
      ok: false,
      error: { code: 'conflict', message: 'Changed elsewhere', details: [] },
    } as never);
    await mount({ data: savedPassage(), options: passageOptions() });
    await fill('textarea', text.texts.translation, 'Other words.');
    await click(button(text.save));
    expect(container.textContent).toContain('It was not saved. Changed elsewhere');
  });
});
