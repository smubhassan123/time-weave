import type { ReadingContents } from '@/server/public/reading';
import type { ReadingEvent } from '@/shared/model';

/** One life, ʿAlī, and his reading of the Battle of Badr, for the tests of the reading pages (the current reader's and reader v2's). */

export const LIFE = '00000000-0000-4000-8000-0000000000a1';
export const [HIJRA, BADR, UHUD, UNDATED] = [1, 2, 3, 4].map(
  (n) => `0000000${String(n)}-0000-4000-8000-000000000000`,
) as [string, string, string, string];
export const PHASE = '00000000-0000-4000-8000-0000000000c1';
export const OTHER = '00000000-0000-4000-8000-0000000000b1';
export const FATIMAH = '00000000-0000-4000-8000-0000000000b2';

export const row = (id: string, title: string, chapterId: string | null = null) => ({
  id,
  chapterId,
  periodId: null,
  title,
  years: { ah: '2 AH', ce: '624 CE' },
});

export const contents: ReadingContents = {
  release: 4,
  life: {
    id: LIFE,
    name: 'ʿAlī',
    arabic: 'علي',
    honorific: undefined,
    entityType: 'person',
    honorificKey: null,
    avatarKey: null,
    ...{},
  },
  order: 'time',
  hasTelling: true,
  kind: 'chapter',
  headings: [
    {
      id: PHASE,
      title: 'The Medinan years',
      years: { ah: '1–11 AH', ce: '622–632 CE' },
      caption: null,
    },
  ],
  periods: [],
  items: [
    row(HIJRA, 'The Hijra'),
    row(BADR, 'Battle of Badr', PHASE),
    row(UHUD, 'Battle of Uḥud', PHASE),
  ],
  unplaced: [{ id: UNDATED, chapterId: null, periodId: null, title: 'A saying', years: null }],
};

export const entity = (id: string, name: string, arabic: string | null) => ({
  id,
  type: 'person' as const,
  name,
  arabic,
  honorificKey: null,
  avatarKey: null,
});
export const ALI = entity(LIFE, 'ʿAlī', 'علي');
export const ABU_BAKR = entity(OTHER, 'Abu Bakr', 'أبو بكر');
export const DUELS = '00000000-0000-4000-8000-0000000000d2';
export const SOURCE = {
  id: '00000000-0000-4000-8000-0000000000d1',
  kind: 'book' as const,
  title: 'al-Sīrah',
  author: 'Ibn Hishām',
  locator: 'p. 5',
  citationLocator: null,
  pdfHref: null,
  url: null,
  note: null,
};

export const reading: ReadingEvent = {
  release: 4,
  event: {
    id: BADR,
    slug: 'badr',
    title: 'Battle of Badr',
    titleAr: 'غزوة بدر',
    kind: 'momentary',
    displayClass: 'event',
    summary: 'The first great battle',
    bodyHtml: '<p>They met at the wells of <a class="mention" href="/x">Badr</a>.</p>',
    look: 'default',
    attachments: [],
    place: { id: OTHER, name: 'Badr', originalScriptName: 'بدر', approxLat: null, approxLon: null },
    timing: {
      start: { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false },
      end: { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false },
      status: 'bounded',
      basis: 'source',
      explanationId: null,
    },
    explanations: [],
    sources: [SOURCE],
    passages: [],
  },
  perspective: ALI,
  parts: [
    {
      entityId: LIFE,
      eventId: BADR,
      role: 'combatant',
      roleLabel: 'Held the line',
      headline: 'Stood firm at the centre',
      narrativeHtml: '<p>He stood firm.</p>',
      sources: [{ ...SOURCE, id: '00000000-0000-4000-8000-0000000000d3', title: 'Lecture' }],
    },
  ],
  dates: { ah: 'Ramaḍān 2 AH', ce: 'March 624 CE' },
  dateWordings: [],
  dateSources: [],
  age: { lunar: 'Age 52 to 54', solar: 'Age 50 to 52' },
  claims: [
    {
      kind: 'date',
      dates: { ah: 'Ramaḍān 2 AH', ce: 'March 624 CE' },
      basis: 'The sources date this event directly. Based on 2 dating rules.',
    },
    {
      kind: 'text',
      text: 'ʿAlī was alive and present',
      basis: 'Took part as Combatant, and taking part means being alive during the event.',
    },
    { kind: 'age', age: { lunar: 'Age 52 to 54', solar: 'Age 50 to 52' }, basis: 'Worked out.' },
  ],
  readAs: [ALI, ABU_BAKR],
  readAsText: [ALI, ABU_BAKR],
  within: [
    {
      id: DUELS,
      title: 'The opening single combats',
      years: { ah: '2 AH', ce: '624 CE' },
      people: [ABU_BAKR],
      participants: 3,
      takenPartIn: true,
    },
  ],
  comparisons: [
    {
      id: HIJRA,
      title: 'The Hijra',
      answer: 'after',
      words: { head: 'Before Battle of Badr.', detail: 'The Hijra begins before it.' },
    },
    {
      id: UHUD,
      title: 'Battle of Uḥud',
      answer: 'unknown',
      words: { head: 'Battle of Uḥud: order not known.', detail: 'No rule decides it.' },
    },
  ],
  participants: {
    items: [
      { entityId: OTHER, eventId: BADR, role: 'companion', roleLabel: 'Companion', headline: null },
    ],
    entities: [ABU_BAKR],
    total: 9,
    nextCursor: 'next',
  },
  composition: {
    people: 8,
    groups: 1,
    roles: [
      { role: 'companion', roleLabel: 'Companion', count: 5 },
      { role: 'combatant', roleLabel: 'Combatant', count: 4 },
    ],
  },
};

export const lifeRow = (id: string, name: string) => ({
  id,
  name,
  arabic: undefined,
  honorific: undefined,
  entityType: 'person',
  honorificKey: null,
  avatarKey: null,
  events: 3,
  lifespan: { ah: '23 BH–11 AH', ce: '605–632 CE' },
  aliases: [],
});
