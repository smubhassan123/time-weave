// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installLayoutStubs } from '@/client/components/rich-text-editor/testing/dom-stubs';
import { strings } from '@/shared/strings';

import { formOfEvent } from './event-form';
import type { ParticipantFlag } from './event-import';
import type { ParticipantDraft } from './event-participants';
import { EventParticipantsSection } from './event-participants-section';
import type { PartsOfEvent } from './event-participants-section';
import { previewAs } from './perspective-preview';
import {
  PARTICIPATION2_ID,
  PARTICIPATION_ID,
  SOURCE_ID,
  eventOptions,
  savedEvent,
} from './testing/events';

vi.mock('@/client/api/author-api', () => ({
  authorApi: {
    saveWorkingCopy: vi.fn(() => Promise.resolve({ ok: true, data: { updatedAt: 'now' } })),
    saveEdit: vi.fn(),
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.event.editor.who;

const account = (words: string): ParticipantDraft['narrative'] => ({
  schemaVersion: 1,
  doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }] },
});

type ParticipantSectionFlags = Readonly<Record<string, ParticipantFlag>>;

let container: HTMLElement;
let root: Root;

const options = eventOptions();

/** A saved participant of the event, as the form shows it. */
function part(index: number): ParticipantDraft {
  const found = formOfEvent(savedEvent()).participants[index];
  if (found === undefined) {
    throw new Error(`expected participant ${String(index)}`);
  }
  return found;
}

const nameOf = (index: number): string => {
  const person = options.entities[index];
  if (person === undefined) {
    throw new Error(`expected person ${String(index)}`);
  }
  return person.displayName;
};

async function mount(
  patch: {
    participants?: ParticipantDraft[];
    canMakeSubEvent?: boolean;
    flags?: ParticipantSectionFlags;
    addPerson?: (name: string) => Promise<string | null>;
  } = {},
) {
  const form = formOfEvent(savedEvent());
  const participants = patch.participants ?? [
    {
      ...part(0),
      narrative: account('He dug the trench.'),
      headline: 'Led the defence',
    },
    part(1),
  ];
  const onChange = vi.fn();
  const makeSubEvent = vi.fn(() => Promise.resolve(null));
  const current = { ...form, participants };
  const event: PartsOfEvent = {
    title: 'The Battle of the Trench',
    eventId: null,
    previewAs: (entityId) =>
      previewAs(current, entityId, {
        people: options.entities,
        roles: options.roles,
        summary: 'A siege of Medina.',
      }),
    world: { people: options.entities, events: options.events, sources: options.sources },
    canMakeSubEvent: patch.canMakeSubEvent ?? true,
    makeSubEvent,
  };
  await act(async () => {
    root.render(
      <EventParticipantsSection
        participants={participants}
        saved={new Map(participants.map((row) => [row.id, row]))}
        revisions={{ [PARTICIPATION_ID]: 1, [PARTICIPATION2_ID]: 1 }}
        restoredIds={new Set()}
        editorKey={0}
        entities={options.entities}
        roles={options.roles}
        world={{
          people: options.entities,
          events: options.events,
          sources: options.sources,
          catalog: { sources: options.sources, add: () => undefined },
          addPerson: patch.addPerson ?? null,
          fullScreenContext: { back: 'Back', subtitle: 'Event' },
        }}
        event={event}
        errors={{}}
        flags={patch.flags ?? {}}
        newParticipationId={() => 'new-id'}
        onChange={onChange}
      />,
    );
    await Promise.resolve();
  });
  return { onChange, makeSubEvent };
}

const button = (label: string | RegExp): HTMLButtonElement => {
  const found = [...container.querySelectorAll('button')].find((candidate) =>
    typeof label === 'string'
      ? (candidate.getAttribute('aria-label') ?? candidate.textContent) === label
      : label.test(candidate.getAttribute('aria-label') ?? candidate.textContent),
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

describe('a participant row', () => {
  it('shows what it holds in one line: the account and its sources, or the way to add one', async () => {
    await mount({
      participants: [
        {
          ...part(0),
          narrative: account('He dug the trench.'),
          citations: [{ sourceId: SOURCE_ID }],
        },
        {
          ...part(1),
          narrative: account('Advised.'),
          citations: [],
        },
        {
          ...part(1),
          id: 'blank',
          narrative: null,
        },
      ],
    });
    const toggles = [...container.querySelectorAll('button[aria-expanded]')].map(
      (toggle) => toggle.textContent,
    );
    expect(toggles).toEqual(['Account · 1 source ▾', 'Account · no sources ▾', 'Add account ▾']);
  });

  it('moves up and down with visible buttons, never past either end', async () => {
    const { onChange } = await mount();
    expect(button(`Move ${nameOf(0)} up`).disabled).toBe(true);
    await click(button(`Move ${nameOf(0)} down`));
    const moved = onChange.mock.calls[0]?.[0] as ParticipantDraft[];
    expect(moved.map((row) => [row.id, row.editorialOrder])).toEqual([
      [PARTICIPATION2_ID, 0],
      [PARTICIPATION_ID, 1],
    ]);
    expect(button(`Move ${nameOf(1)} down`).disabled).toBe(true);
  });

  it('opens to the account in the narrative editor, with the sources for the part', async () => {
    await mount();
    expect(container.querySelector('[role="textbox"]')).toBeNull();
    await click(button(/^Account · /));
    expect(container.querySelector('[role="textbox"]')?.textContent).toBe('He dug the trench.');
    expect(container.textContent).toContain(text.account.sources);
    expect(container.textContent).toContain(text.account.note);
  });

  it('cites a source for the part from the sources in the workspace', async () => {
    const { onChange } = await mount({
      participants: [{ ...part(0), citations: [] }],
    });
    await click(button(/^Add account/));
    const select = container.querySelector<HTMLSelectElement>(
      `select[aria-label="${text.account.sources}: ${strings.author.citations.choiceLabel}"]`,
    );
    expect(select).not.toBeNull();
    await act(async () => {
      if (select !== null) {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(
          select,
          SOURCE_ID,
        );
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await Promise.resolve();
    });
    await click(button(strings.author.citations.add));
    const rows = onChange.mock.calls.at(-1)?.[0] as ParticipantDraft[];
    expect(rows[0]?.citations).toEqual([{ sourceId: SOURCE_ID }]);
  });

  it('previews the event as that person, from the draft, leading with their role, headline and account', async () => {
    await mount();
    await click(button(/^Account · /));
    await click(button(`Preview as ${nameOf(0)}`));
    const panel = container.querySelector('section[aria-label^="Read as"]');
    expect(panel?.getAttribute('aria-label')).toBe('Read as The Prophet');
    const words = panel?.textContent ?? '';
    // The part leads: its role, its headline, then its account.
    expect(words.indexOf('Their part · Commander')).toBeGreaterThan(-1);
    expect(words.indexOf('Led the defence')).toBeGreaterThan(
      words.indexOf('Their part · Commander'),
    );
    expect(words.indexOf('He dug the trench.')).toBeGreaterThan(words.indexOf('Led the defence'));
    // Then the shared summary, and everyone else.
    expect(words.indexOf('A siege of Medina.')).toBeGreaterThan(
      words.indexOf('He dug the trench.'),
    );
    expect(words.indexOf('Salmān al-Fārisī · Adviser')).toBeGreaterThan(
      words.indexOf('A siege of Medina.'),
    );
    await click(button(text.preview.close));
    expect(container.querySelector('section[aria-label^="Read as"]')).toBeNull();
  });
});

describe('giving a part its own date', () => {
  it('is offered for a part with an account, and says what a sub-event is', async () => {
    await mount();
    await click(button(/^Account · /));
    await click(button(text.giveDate));
    expect(container.textContent).toContain(
      'To place it at a point in The Battle of the Trench, make it a sub-event',
    );
    expect(button(text.subEvent.make)).not.toBeNull();
  });

  it('is not offered for a part with no account', async () => {
    await mount({
      participants: [{ ...part(0), narrative: null }],
    });
    await click(button(/^Add account/));
    expect(container.textContent).not.toContain(text.giveDate);
  });

  it('asks for the event to be saved first when it has changes', async () => {
    const { makeSubEvent } = await mount({ canMakeSubEvent: false });
    await click(button(/^Account · /));
    await click(button(text.giveDate));
    expect(button(text.subEvent.make).disabled).toBe(true);
    expect(container.textContent).toContain(text.subEvent.saveFirst);
    expect(makeSubEvent).not.toHaveBeenCalled();
  });

  it('makes the sub-event with the title the author typed, moving the whole account by default', async () => {
    const { makeSubEvent } = await mount();
    await click(button(/^Account · /));
    await click(button(text.giveDate));
    const title = container.querySelector<HTMLInputElement>(
      `input[placeholder="${text.subEvent.titlePlaceholder}"]`,
    );
    await act(async () => {
      if (title !== null) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
          title,
          'The Prophet meets Salmān',
        );
        title.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await Promise.resolve();
    });
    // With nothing selected, moving only the selection cannot be chosen.
    expect(
      container.querySelector<HTMLInputElement>('input[type="checkbox"][disabled]'),
    ).not.toBeNull();
    await click(button(text.subEvent.make));
    expect(makeSubEvent).toHaveBeenCalledWith({
      participationId: PARTICIPATION_ID,
      title: 'The Prophet meets Salmān',
      range: null,
    });
  });
});

describe('a row a dropped file could not fill in', () => {
  const unknown: ParticipantDraft = {
    ...part(0),
    id: 'flagged-row',
    entityId: '',
    roleKey: 'commander',
  };
  const flags: ParticipantSectionFlags = {
    'flagged-row': {
      name: 'Nobody Known',
      person: { name: 'Nobody Known', role: 'Commander', reason: 'unknown' },
      role: null,
    },
  };

  it('says who the file named, and "+ New person" makes them and chooses them', async () => {
    const addPerson = vi.fn(() => Promise.resolve(options.entities[0]?.id ?? null));
    const { onChange } = await mount({ participants: [unknown], flags, addPerson });
    expect(container.textContent).toContain('The file names “Nobody Known” as Commander');
    await click(button('+ New person “Nobody Known”'));
    expect(addPerson).toHaveBeenCalledWith('Nobody Known');
    expect(onChange).toHaveBeenCalledWith([{ ...unknown, entityId: options.entities[0]?.id }]);
  });

  it('says which role the file wrote when it is not one, until one is chosen', async () => {
    const row: ParticipantDraft = { ...part(0), id: 'flagged-row', roleKey: '' };
    await mount({
      participants: [row],
      flags: { 'flagged-row': { name: 'The Prophet', person: null, role: 'Astronaut' } },
    });
    expect(container.textContent).toContain('the role “Astronaut” for The Prophet');
  });

  it('shows nothing for a row that has been fixed', async () => {
    await mount({ participants: [{ ...unknown, entityId: part(0).entityId }], flags });
    expect(container.textContent).not.toContain('The file names');
  });
});
