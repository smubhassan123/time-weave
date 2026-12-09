import type {
  ComparisonEditorData,
  EventListItem,
  NumrangeBounds,
  PathEditorData,
  PathEditorOptions,
  PathNoteField,
  SimilarEntityCandidate,
} from '@/shared/model';

import type { TimingOfEvents } from '../path-timing';

/** The reading path of the tests, its steps, and what its pickers offer. */
export const PATH_ID = '00000000-0000-4000-8000-0000000000a1';
export const ALI_ID = '00000000-0000-4000-8000-0000000000e1';
export const ABU_BAKR_ID = '00000000-0000-4000-8000-0000000000e2';
export const HIJRA_ID = '00000000-0000-4000-8000-0000000000d1';
export const BADR_ID = '00000000-0000-4000-8000-0000000000d2';
export const UHUD_ID = '00000000-0000-4000-8000-0000000000d3';
export const ALI_LIFE_ID = '00000000-0000-4000-8000-0000000000d4';
export const STEP_1 = '00000000-0000-4000-8000-0000000000c1';
export const STEP_2 = '00000000-0000-4000-8000-0000000000c2';
export const STEP_3 = '00000000-0000-4000-8000-0000000000c3';
export const COMPARISON_ID = '00000000-0000-4000-8000-0000000000f1';

function candidate(id: string, displayName: string): SimilarEntityCandidate {
  return {
    id,
    entityType: 'person',
    readiness: 'ready',
    displayName,
    aliases: [],
    names: { version: 1, english: displayName },
    summary: null,
    honorificKey: null,
    imageryPolicy: 'default',
  };
}

function event(id: string, title: string, patch: Partial<EventListItem> = {}): EventListItem {
  return {
    id,
    title,
    titleAr: null,
    kind: 'duration',
    displayClass: 'event',
    readiness: 'ready',
    lifespanOf: null,
    participantIds: [],
    ...patch,
  };
}

/** A path note of one paragraph. */
export const note = (words: string): PathNoteField => ({
  schemaVersion: 1,
  doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }] },
});

/** Ali and Abu Bakr, four events (one of them Ali's life), and what each did in them. */
export function pathOptions(patch: Partial<PathEditorOptions> = {}): PathEditorOptions {
  return {
    entities: [candidate(ALI_ID, 'ʿAlī'), candidate(ABU_BAKR_ID, 'Abū Bakr')],
    events: [
      event(HIJRA_ID, 'The Hijra', { participantIds: [ALI_ID, ABU_BAKR_ID] }),
      event(BADR_ID, 'The Battle of Badr', { titleAr: 'غزوة بدر', participantIds: [ALI_ID] }),
      event(UHUD_ID, 'The Battle of Uḥud', { participantIds: [ABU_BAKR_ID] }),
      event(ALI_LIFE_ID, 'Life of ʿAlī', {
        displayClass: 'lifespan',
        lifespanOf: { entityType: 'person', name: 'ʿAlī' },
        participantIds: [ALI_ID],
      }),
    ],
    sources: [],
    lifespans: [{ entityId: ALI_ID, eventId: ALI_LIFE_ID }],
    parts: [
      {
        eventId: HIJRA_ID,
        entityId: ALI_ID,
        roleLabel: 'Stayed behind',
        headline: 'Slept in the Prophet’s bed',
        text: 'He took the Prophet’s place.',
      },
      {
        eventId: HIJRA_ID,
        entityId: ABU_BAKR_ID,
        roleLabel: 'Companion',
        headline: null,
        text: null,
      },
    ],
    ...patch,
  };
}

/** A saved path of three steps: the Hijra, Badr as Abu Bakr, and Ali's birth. Read as Ali. */
export function savedPath(patch: Partial<PathEditorData> = {}): PathEditorData {
  return {
    id: PATH_ID,
    slug: 'the-road-to-badr',
    readiness: 'draft',
    pin: null,
    revision: 2,
    version: { title: 'The road to Badr', summary: null, perspectiveEntityId: ALI_ID },
    steps: [
      {
        item: {
          itemId: STEP_1,
          position: 0,
          eventId: HIJRA_ID,
          endpoint: null,
          narrative: note('It begins here.'),
          perspectiveEntityId: null,
        },
        noteDraft: null,
      },
      {
        item: {
          itemId: STEP_2,
          position: 1,
          eventId: BADR_ID,
          endpoint: null,
          narrative: null,
          perspectiveEntityId: ABU_BAKR_ID,
        },
        noteDraft: null,
      },
      {
        item: {
          itemId: STEP_3,
          position: 2,
          eventId: ALI_LIFE_ID,
          endpoint: 'start',
          narrative: null,
          perspectiveEntityId: null,
        },
        noteDraft: null,
      },
    ],
    ...patch,
  };
}

export const savedComparison = (
  patch: Partial<ComparisonEditorData> = {},
): ComparisonEditorData => ({
  id: COMPARISON_ID,
  slug: 'two-companions',
  readiness: 'draft',
  pin: null,
  revision: 1,
  version: {
    title: 'Two companions',
    summary: null,
    entityIds: [ALI_ID, ABU_BAKR_ID],
    mode: 'lanes',
    viewWindow: null,
    displayCalendars: ['hijri', 'ce'],
  },
  ...patch,
});

/** A window with both sides closed, from `lower` to `upper`. */
export const closed = (lower: string, upper: string): NumrangeBounds => ({
  lower,
  lowerInclusive: true,
  upper,
  upperInclusive: true,
});

/** The rules solve each listed event to one exact window, a point at each end. */
export function timingOf(
  events: Readonly<Record<string, readonly [string, string]>>,
): TimingOfEvents {
  return new Map(
    Object.entries(events).map(([id, [start, end]]) => [
      id,
      { start: closed(start, start), end: closed(end, end) },
    ]),
  );
}
