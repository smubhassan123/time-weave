import { beforeAll, describe, expect, it } from 'vitest';

import type { EntityRecord, EventDetail } from '@/server/repo/public-content';
import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { id, mentionNode, storyOf, textNode } from '@/server/workspace/testing/builders';
import { getCalendar } from '@/shared/calendar';
import type { SearchDocument } from '@/shared/editor';
import { normalizeSearchText } from '@/shared/helpers';
import { searchResponseSchema } from '@/shared/model';

import type { PublicDeps } from './deps';
import { getSearch } from './search';
import {
  NO_NOTE,
  PASSAGE_ANFAL,
  PASSAGE_BADR,
  PASSAGE_INTENTIONS,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

const [ABU_BAKR, AISHA, NIGHT, HIJRA, BADR] = [1, 2, 3, 4, 5].map(id) as [
  string,
  string,
  string,
  string,
  string,
];
const [MECCA, PATH, COMPANION] = [id(6), id(7), id(9)];
const LIFESPAN = id(90);

const person = (
  entityId: string,
  displayName: string,
  names: Record<string, unknown>,
  aliases: string[] = [],
): EntityRecord => ({
  id: entityId,
  slug: displayName.toLowerCase(),
  entity_type: 'person',
  lifespan_event_id: LIFESPAN,
  version: {
    revision: 1,
    display_name: displayName,
    names: { version: 1, english: displayName, ...names },
    aliases,
    summary: null,
    about: null,
    about_schema_version: null,
    about_refs: null,
    is_ongoing: false,
    honorific_key: null,
    avatar_key: null,
  },
});

const people = [
  person(ABU_BAKR, 'Abu Bakr', { laqab: 'al-Ṣiddīq', arabic: 'أبو بكر' }, ['Abū Bakr']),
  {
    ...person(AISHA, 'ʿĀʾishah', { nasab: 'bint al-Ṣiddīq' }),
    version: {
      ...person(AISHA, 'ʿĀʾishah', {}).version,
      names: { version: 1, english: 'ʿĀʾishah', nasab: 'bint al-Ṣiddīq' },
      honorific_key: 'companion-female',
      avatar_key: null,
    },
  },
  {
    ...person(COMPANION, 'Companion', {}),
    version: { ...person(COMPANION, 'Companion', {}).version, summary: 'Fought at Badr.' },
  },
];

const story = (...inline: unknown[]) => {
  const field = storyOf(...inline);
  return { body: field.doc as never, body_schema_version: field.schemaVersion };
};
const event = (
  eventId: string,
  title: string,
  extra: Partial<EventDetail> & { refs?: string[] } = {},
): EventDetail => {
  const { refs = [], ...rest } = extra;
  return {
    event_id: eventId,
    slug: eventId,
    revision: 1,
    title,
    title_ar: null,
    summary: null,
    kind: 'momentary',
    display_class: 'event',
    place_id: null,
    look: 'default',
    body: null,
    body_schema_version: null,
    body_refs: { entities: refs, events: [], sources: [], assets: [] },
    ...rest,
  };
};
const events = [
  // Names Abu Bakr only by a mention: the words "siddiq" are not in the text, only in his aliases.
  event(HIJRA, 'The Hijra', {
    ...story(textNode('After '), mentionNode(ABU_BAKR), textNode(' left Mecca.')),
    refs: [ABU_BAKR],
  }),
  event(NIGHT, 'The Night Journey', { summary: 'Where he earned the name al-Ṣiddīq.' }),
  event(BADR, 'Battle of Badr', {
    ...story(textNode('Then ʿAlī carried the banner, and Abu Bakr stood by the Prophet.')),
    refs: [],
  }),
];

const doc = (
  type: SearchDocument['type'],
  documentId: string,
  label: string,
  names: string,
  body = '',
): SearchDocument => ({
  type,
  id: documentId,
  label,
  nameSearch: normalizeSearchText(names),
  bodySearch: normalizeSearchText(body),
});
const documents: SearchDocument[] = [
  doc('entity', ABU_BAKR, 'Abu Bakr', 'Abu Bakr Abū Bakr al-Ṣiddīq أبو بكر'),
  doc('entity', AISHA, 'ʿĀʾishah', 'ʿĀʾishah bint al-Ṣiddīq'),
  // The database's "%ali%" finds it; only a word that starts with "ali" answers.
  doc('entity', id(8), 'Khalid', 'Khalid', 'Khalid and Salih'),
  // Found by "badr" only through its text.
  doc('entity', COMPANION, 'Companion', 'Companion', 'Fought at Badr.'),
  doc(
    'event',
    HIJRA,
    'The Hijra',
    'The Hijra',
    'After Abu Bakr left Mecca. Abu Bakr Abū Bakr al-Ṣiddīq أبو بكر',
  ),
  doc(
    'event',
    NIGHT,
    'The Night Journey',
    'The Night Journey',
    'Where he earned the name al-Ṣiddīq.',
  ),
  doc(
    'event',
    BADR,
    'Battle of Badr',
    'Battle of Badr',
    'Then ʿAlī carried the banner, and Abu Bakr stood by the Prophet.',
  ),
  doc('place', MECCA, 'Mecca', 'Mecca مكة'),
  doc(
    'reading_path',
    PATH,
    'The four caliphs',
    'The four caliphs',
    'Begins with Abu Bakr al-Ṣiddīq',
  ),
  // As the release indexes a passage: the reference and the names of its surah or collection,
  // then its texts. These are the passages the scenario's release has.
  doc('passage', PASSAGE_BADR, '8:9', '8:9 Al-Anfal الأنفال', 'When you sought help'),
  doc('passage', PASSAGE_ANFAL, '8:1-4', '8:1-4 Al-Anfal الأنفال', 'They ask you about the spoils'),
  doc(
    'passage',
    PASSAGE_INTENTIONS,
    'Bukhari 1',
    'Bukhari 1 صحيح البخاري',
    'Actions are by intentions, and each person has what they intended.',
  ),
  // A passage the release no longer has is left out, not an error.
  doc('passage', id(99), '8:70', '8:70 Al-Anfal', 'A draft'),
];

const julian = getCalendar('julian');
// The years of the lives and the dates of the events the release resolved.
const resolvedEvents = [
  {
    eventId: LIFESPAN,
    start: julian.toAxis({ precision: 'year', year: 661 }),
    end: julian.toAxis({ precision: 'year', year: 725 }),
  },
  {
    eventId: BADR,
    start: julian.toAxis({ precision: 'year', year: 624 }),
    end: julian.toAxis({ precision: 'year', year: 624 }),
  },
] as PublicResolvedEvent[];
const resolvedRequests: (readonly string[])[] = [];

let scenario: Scenario;
let deps: PublicDeps;
beforeAll(async () => {
  scenario = await createScenario();
  const { content } = scenario.deps.repos;
  deps = {
    ...scenario.deps,
    repos: {
      ...scenario.deps.repos,
      timing: {
        ...scenario.deps.repos.timing,
        resolved: (_release, eventIds) => {
          resolvedRequests.push(eventIds);
          return Promise.resolve(
            resolvedEvents.filter((event) => eventIds.includes(event.eventId)),
          );
        },
      },
      content: {
        ...content,
        searchDocuments: (_release, words) =>
          Promise.resolve(
            documents.filter((candidate) =>
              words.every(
                (word) =>
                  candidate.nameSearch.includes(word) || candidate.bodySearch.includes(word),
              ),
            ),
          ),
        entities: (_release, ids) =>
          Promise.resolve(people.filter((entity) => ids.includes(entity.id))),
        eventDetail: (_release, eventId) =>
          Promise.resolve(events.find((candidate) => candidate.event_id === eventId) ?? null),
        places: (_release, ids) =>
          Promise.resolve(
            ids.includes(MECCA)
              ? [
                  {
                    place_id: MECCA,
                    name: 'Mecca',
                    original_script_name: 'مكة',
                    approx_lat: null,
                    approx_lon: null,
                  },
                ]
              : [],
          ),
        releasedPaths: () =>
          Promise.resolve([
            {
              path_id: PATH,
              title: 'The four caliphs',
              summary: 'Begins with Abu Bakr al-Ṣiddīq.',
              perspective_entity_id: null,
              items: [1, 2, 3].map((position) => ({
                ...NO_NOTE,
                item_id: id(100 + position),
                position,
                event_id: HIJRA,
                endpoint: null,
              })),
            },
          ]),
        participants: (_release, eventId) =>
          Promise.resolve({
            items:
              eventId === HIJRA
                ? [
                    {
                      participation_id: id(200),
                      revision: 1,
                      entity_id: ABU_BAKR,
                      event_id: HIJRA,
                      role_key: 'companion',
                      role_label: null,
                      headline: null,
                      editorial_order: 0,
                    },
                  ]
                : [],
            total: 1,
          }),
      },
    },
  };
});

const search = async (text: string) => {
  const found = await getSearch(deps, scenario.release, text);
  return searchResponseSchema.parse(found);
};
const labels = (results: { label: string }[]) => results.map((result) => result.label);
const marked = (result: { snippet: { text: string; match: boolean }[] } | undefined) =>
  result?.snippet.filter((segment) => segment.match).map((segment) => segment.text);

describe('searching a release', () => {
  it('answers in lives, events, places, and reading paths, each best match first', async () => {
    const found = await search('siddiq');
    expect(labels(found.lives)).toEqual(['Abu Bakr', 'ʿĀʾishah']);
    expect(labels(found.events)).toEqual(['The Hijra', 'The Night Journey']);
    expect(labels(found.places)).toEqual([]);
    expect(labels(found.paths)).toEqual(['The four caliphs']);
    expect(labels(found.passages)).toEqual([]);
    expect(found).toMatchObject({ release: 1, query: 'siddiq' });
  });

  it('puts the event first for "badr", before the lives that only mention it', async () => {
    const found = await search('badr');
    expect(found.best).toEqual({ group: 'events', id: BADR });
    expect(found.order).toEqual(['events', 'lives']);
    expect(found.events[0]).toMatchObject({ label: 'Battle of Badr', level: 'name-word' });
    expect(found.lives).toMatchObject([{ label: 'Companion', level: 'text' }]);
  });

  it('has no best match when every answer matched only its text', async () => {
    const found = await search('fought');
    expect(labels(found.lives)).toEqual(['Companion']);
    expect(found.best).toBeNull();
    expect(found.order).toEqual(['lives']);
  });

  it('says how each result matched and has the groups that answered in order', async () => {
    const found = await search('siddiq');
    expect(found.lives.map((life) => life.level)).toEqual(['name-word', 'name-word']);
    expect(found.events.map((result) => result.level)).toEqual(['text', 'text']);
    expect(found.best).toEqual({ group: 'lives', id: ABU_BAKR });
    expect(found.order).toEqual(['lives', 'events', 'paths']);
    expect((await search('zzzz')).order).toEqual([]);
  });

  it('gives a life the type and honorific key that pick its avatar, and nothing else the key', async () => {
    const found = await search('siddiq');
    expect(found.lives.map((life) => [life.entityType, life.honorificKey])).toEqual([
      ['person', null],
      ['person', 'companion-female'],
    ]);
    for (const result of [...found.events, ...found.paths]) {
      expect([result.entityType, result.honorificKey]).toEqual([null, null]);
    }
  });

  it('gives a life its years and an event its dates in one read, and never a made-up date', async () => {
    resolvedRequests.length = 0;
    const found = await search('abu bakr');
    expect(found.lives[0]?.dates).toEqual({ ce: '661 CE – 725 CE', ah: '40–41 AH – 106–107 AH' });
    expect(resolvedRequests).toHaveLength(1);
    const badr = (await search('badr')).events[0];
    expect(badr?.dates).toEqual({ ce: 'In 624 CE', ah: 'Sometime between 2 AH and 3 AH' });
    // The event without a resolved timing has no dates, and neither have places or paths.
    expect(found.events.find((result) => result.label === 'The Hijra')?.dates).toBeNull();
    expect((await search('mecca')).places[0]?.dates).toBeNull();
    expect((await search('caliphs')).paths[0]?.dates).toBeNull();
  });

  it('finds a passage by its reference, the name of its surah, or its words, and opens its page', async () => {
    expect(labels((await search('8:9')).passages)).toEqual(['Qurʾān 8:9 · al-Anfāl']);
    expect(labels((await search('Bukhari 1')).passages)).toEqual(['Bukhārī 1']);
    expect(labels((await search('الأنفال')).passages)).toEqual([
      'Qurʾān 8:1-4 · al-Anfāl',
      'Qurʾān 8:9 · al-Anfāl',
    ]);
    const found = await search('anfal');
    // In ayah order for the same match; the label has the surah's name, so nothing more is said.
    expect(found.passages.map((result) => [result.label, result.matchedName])).toEqual([
      ['Qurʾān 8:1-4 · al-Anfāl', null],
      ['Qurʾān 8:9 · al-Anfāl', null],
    ]);
    expect(found.passages[1]?.steps).toEqual([
      { kind: 'open', href: `/r/1/passages/${PASSAGE_BADR}?hl=anfal` },
    ]);
  });

  it('shows the words of the translation that matched, marked, and the start of it when none did', async () => {
    const help = (await search('help')).passages[0];
    expect(help).toMatchObject({ label: 'Qurʾān 8:9 · al-Anfāl', matchedName: null });
    expect(marked(help)).toEqual(['help']);
    expect(help?.snippet.map((segment) => segment.text).join('')).toBe('When you sought help');
    const byReference = (await search('8:9')).passages[0];
    expect(marked(byReference)).toEqual([]);
    expect(byReference?.snippet.map((segment) => segment.text).join('')).toBe(
      'When you sought help',
    );
  });

  it('says which other name form matched, and nothing when the label itself did', async () => {
    const found = await search('Siddiq');
    expect(found.lives.map((life) => life.matchedName)).toEqual(['al-Ṣiddīq', 'bint al-Ṣiddīq']);
    // The name part the form is: Abu Bakr's title, ʿĀʾishah's lineage, nothing for a place.
    expect(found.lives.map((life) => life.matchedPart)).toEqual(['laqab', 'nasab']);
    expect((await search('مكة')).places[0]?.matchedPart).toBeNull();
    expect((await search('abu bakr')).lives[0]?.matchedName).toBeNull();
  });

  it('finds the same person by every form of the name, in any spelling or script', async () => {
    for (const query of ['Abū Bakr', 'Abu Bakr', 'al-Ṣiddīq', 'أبو بكر']) {
      expect(labels((await search(query)).lives)[0], query).toBe('Abu Bakr');
    }
  });

  it('shows the original words around the match, with the matched words marked', async () => {
    const found = await search('Ali');
    const badr = found.events.find((result) => result.label === 'Battle of Badr');
    expect(marked(badr)).toEqual(['ʿAlī']);
    expect(badr?.snippet.map((segment) => segment.text).join('')).toBe(
      'Then ʿAlī carried the banner, and Abu Bakr stood by the Prophet.',
    );
    expect(badr?.mentions).toBeNull();
  });

  it('does not answer "ali" with a word that only contains it', async () => {
    const found = await search('ali');
    expect(labels(found.lives)).toEqual([]);
    expect(labels(found.events)).toEqual(['Battle of Badr']);
  });

  it('finds a text that names Abu Bakr only by a mention, and says whom it mentions', async () => {
    const hijra = (await search('siddiq')).events.find((result) => result.label === 'The Hijra');
    expect(hijra).toMatchObject({ mentions: 'Abu Bakr' });
    expect(marked(hijra)).toEqual([]);
    expect(hijra?.snippet.map((segment) => segment.text).join('')).toBe(
      'After Abu Bakr left Mecca.',
    );
  });

  it('gives each result its next steps, carrying the query to the page it opens', async () => {
    const found = await search('siddiq');
    expect(found.lives[0]?.steps).toEqual([
      { kind: 'read', href: `/r/1/lives/${ABU_BAKR}?hl=siddiq` },
      { kind: 'weave-in', href: `/r/1/compare?entities=${ABU_BAKR}` },
    ]);
    const hijra = found.events.find((result) => result.label === 'The Hijra');
    expect(hijra?.steps).toEqual([
      { kind: 'open', href: `/r/1/events/${HIJRA}?hl=siddiq` },
      {
        kind: 'show-in-weave',
        href: `/r/1/weave?entities=${ABU_BAKR}&mode=lanes&cursor=event:${HIJRA}`,
      },
    ]);
    // An event with nobody in it has nothing to weave.
    expect(found.events.find((result) => result.label === 'The Night Journey')?.steps).toEqual([
      { kind: 'open', href: `/r/1/events/${NIGHT}?hl=siddiq` },
    ]);
    expect(found.paths[0]).toMatchObject({
      size: 3,
      steps: [{ kind: 'start', href: `/r/1/paths/${PATH}?hl=siddiq` }],
    });
    expect((await search('مكة')).places[0]).toMatchObject({
      label: 'Mecca',
      matchedName: 'مكة',
      steps: [{ kind: 'find-events', href: '/r/1/search?q=Mecca' }],
    });
  });

  it('encodes the query it hands to the next page', async () => {
    const found = await search('al-Ṣiddīq');
    expect(found.lives[0]?.steps[0]?.href).toBe(`/r/1/lives/${ABU_BAKR}?hl=al-%E1%B9%A2idd%C4%ABq`);
  });

  it('finds nothing for a blank text or a text nothing has', async () => {
    for (const text of ['', '   ', ' - ', 'zzzz']) {
      expect(await search(text), text).toMatchObject({
        lives: [],
        events: [],
        places: [],
        paths: [],
        passages: [],
      });
    }
  });
});

describe('what the answer shows of a story', () => {
  it('reads a story it cannot parse as a server error', async () => {
    const broken = event(HIJRA, 'The Hijra', {
      body: { not: 'a document' } as never,
      body_schema_version: 1,
    });
    const { content } = deps.repos;
    const failing: PublicDeps = {
      ...deps,
      repos: { ...deps.repos, content: { ...content, eventDetail: () => Promise.resolve(broken) } },
    };
    await expect(getSearch(failing, scenario.release, 'siddiq')).rejects.toThrow(RangeError);
  });
});
