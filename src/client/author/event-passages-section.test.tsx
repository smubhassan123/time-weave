// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authorApi } from '@/client/api/author-api';
import type { PassageOption } from '@/shared/model';
import { strings } from '@/shared/strings';

import { EventPassagesSection } from './event-passages-section';
import { CONSISTENT } from './testing/overview';
import {
  BADR_ID,
  COLLECTIONS,
  HADITH_ID,
  PASSAGE_ID,
  PLACED_ID,
  TRENCH_ID,
  hadith,
  placed,
  verse,
} from './testing/passages';

vi.mock('@/client/api/author-api', () => ({
  authorApi: { saveEdit: vi.fn(), addHadithCollection: vi.fn() },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.passage.event;
const editor = strings.author.passage.editor;

let container: HTMLElement;
let root: Root;
const onPassage = vi.fn<(passage: PassageOption) => void>();
const onChecked = vi.fn();

async function mount(patch: { eventId?: string; eventSaved?: boolean } = {}) {
  await act(async () => {
    root.render(
      <EventPassagesSection
        eventId={patch.eventId ?? TRENCH_ID}
        eventTitle="The Battle of the Trench"
        eventSaved={patch.eventSaved ?? true}
        passages={[verse, hadith, placed]}
        collections={COLLECTIONS}
        onPassage={onPassage}
        onCollectionAdded={vi.fn()}
        onChecked={onChecked}
      />,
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

async function fill(selector: 'input' | 'select' | 'textarea', label: string, value: string) {
  const element = [
    ...container.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      selector,
    ),
  ].find(
    (candidate) => container.querySelector(`label[for="${candidate.id}"]`)?.textContent === label,
  );
  if (element === undefined) {
    throw new Error(`no field ${label}`);
  }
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

const saveMock = () => vi.mocked(authorApi.saveEdit);
const operationsOfCall = (call = 0) => saveMock().mock.calls[call]?.[0].operations;

beforeEach(() => {
  saveMock().mockResolvedValue({
    ok: true,
    data: { edit: { editId: 'e', changedRecords: [], readinessChanges: [] }, check: CONSISTENT },
  } as never);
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

describe('the Passages section of the event editor', () => {
  it('asks for the event to be saved first', async () => {
    await mount({ eventSaved: false });
    expect(container.textContent).toContain(text.saveFirst);
    expect(container.querySelector('button')).toBeNull();
  });

  it('lists the passages linked to the event, and none of the others', async () => {
    await mount();
    expect(container.textContent).toContain('Qur’an 33:9-10');
    expect(container.querySelectorAll('li')).toHaveLength(1);
    await mount({ eventId: BADR_ID });
    expect(container.textContent).toContain(text.none);
  });

  it('unlinks a passage by writing its links without this event', async () => {
    await mount();
    await click(button('Unlink Qur’an 33:9-10'));
    expect(operationsOfCall()).toEqual([
      { op: 'save_passage_links', passageId: PASSAGE_ID, links: [] },
    ]);
    expect(onChecked).toHaveBeenCalledWith(CONSISTENT);
    expect(onPassage).toHaveBeenCalledWith(expect.objectContaining({ id: PASSAGE_ID, links: [] }));
  });

  it('changes the note of a link', async () => {
    await mount();
    expect(button('Save the link of Qur’an 33:9-10').disabled).toBe(true);
    await fill('input', text.note, ' Revealed as the siege began ');
    await click(button('Save the link of Qur’an 33:9-10'));
    expect(operationsOfCall()).toEqual([
      {
        op: 'save_passage_links',
        passageId: PASSAGE_ID,
        links: [
          { eventId: TRENCH_ID, relation: 'revealed_during', note: 'Revealed as the siege began' },
        ],
      },
    ]);
  });

  it('links a passage that is already here, finding it by a word of its meaning', async () => {
    await mount({ eventId: BADR_ID });
    await fill('input', text.link.search, 'narrated');
    await fill('select', text.link.choose, HADITH_ID);
    // A hadith is said, not revealed.
    await fill('select', text.relation, 'about');
    await click(button(text.link.add));
    expect(operationsOfCall()).toEqual([
      {
        op: 'save_passage_links',
        passageId: HADITH_ID,
        links: [{ eventId: BADR_ID, relation: 'about' }],
      },
    ]);
  });

  it('refuses a passage that is placed in a phase, and says what to do', async () => {
    await mount();
    await fill('select', text.link.choose, PLACED_ID);
    expect(container.textContent).toContain('It is placed in the Meccan phase.');
    expect(button(text.link.add).disabled).toBe(true);
    expect(saveMock()).not.toHaveBeenCalled();
  });

  it('makes a passage and links it in one edit, as a draft', async () => {
    await mount({ eventId: BADR_ID });
    await click(button(text.make.open));
    await fill('select', editor.reference.surah, '8');
    await fill('input', editor.reference.firstAyah, '17');
    await fill('textarea', editor.texts.arabic, 'فَلَمْ تَقْتُلُوهُمْ');
    await fill('textarea', editor.texts.translation, 'It was not you who killed them.');
    await click(button(text.make.add));
    expect(saveMock()).toHaveBeenCalledTimes(1);
    expect(operationsOfCall()).toEqual([
      expect.objectContaining({
        op: 'create_passage',
        version: expect.objectContaining({
          reference: { kind: 'quran', surah: 8, firstAyah: 17, lastAyah: 17 },
        }) as unknown,
        links: [{ eventId: BADR_ID, relation: 'revealed_during' }],
      }),
    ]);
    expect(onPassage).toHaveBeenCalledWith(
      expect.objectContaining({
        readiness: 'draft',
        links: [{ eventId: BADR_ID, relation: 'revealed_during' }],
      }),
    );
  });

  it('checks the new passage like the editor does, and writes nothing while it is wrong', async () => {
    await mount({ eventId: BADR_ID });
    await click(button(text.make.open));
    await fill('select', editor.reference.surah, '1');
    await fill('input', editor.reference.firstAyah, '9');
    await click(button(text.make.add));
    expect(saveMock()).not.toHaveBeenCalled();
    expect(container.textContent).toContain('The surah has only 7 ayahs.');
    expect(container.textContent).toContain(editor.errors.arabic);
  });

  it('says why a link was not written', async () => {
    saveMock().mockResolvedValue({
      ok: false,
      error: { code: 'conflict', message: 'Changed elsewhere', details: [] },
    } as never);
    await mount();
    await click(button('Unlink Qur’an 33:9-10'));
    expect(container.textContent).toContain('It was not saved. Changed elsewhere');
    expect(onPassage).not.toHaveBeenCalled();
  });
});
