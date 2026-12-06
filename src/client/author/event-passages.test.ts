import { describe, expect, it } from 'vitest';

import type { PassageOption } from '@/shared/model';

import {
  defaultRelation,
  linkablePassages,
  passagesOfEvent,
  planChangeLink,
  planLinkPassage,
  planNewPassage,
  planUnlink,
  relationsFor,
} from './event-passages';
import { newPassageForm } from './passage-form';

const EVENT = '00000000-0000-4000-8000-0000000000e1';
const OTHER = '00000000-0000-4000-8000-0000000000e2';
const collections = [{ key: 'bukhari', nameEn: 'Bukhari' }];

const option = (n: number, patch: Partial<PassageOption> = {}): PassageOption => ({
  id: `00000000-0000-4000-8000-00000000000${String(n)}`,
  reference: { kind: 'quran', surah: 33, firstAyah: n, lastAyah: n },
  arabic: 'نص',
  translation: `Meaning ${String(n)}`,
  eraKey: null,
  readiness: 'draft',
  links: [],
  ...patch,
});
const hadith = option(8, {
  reference: { kind: 'hadith', collectionKey: 'bukhari', number: 3041 },
  translation: 'The Trench was dug',
});
const fields = (relation: 'revealed_during' | 'said_during' | 'about', note = '') => ({
  relation,
  note,
});

describe('which relation a passage can have', () => {
  it('lets a verse be revealed during an event, a hadith be said during one, and either be about one', () => {
    expect(relationsFor('quran')).toEqual(['revealed_during', 'about']);
    expect(relationsFor('hadith')).toEqual(['said_during', 'about']);
    expect(defaultRelation('quran')).toBe('revealed_during');
    expect(defaultRelation('hadith')).toBe('said_during');
  });
});

describe('the passages of an event', () => {
  const linked = option(1, { links: [{ eventId: EVENT, relation: 'revealed_during', note: 'n' }] });
  const elsewhere = option(2, { links: [{ eventId: OTHER, relation: 'about' }] });
  const twice = option(3, {
    links: [
      { eventId: EVENT, relation: 'revealed_during' },
      { eventId: EVENT, relation: 'about' },
    ],
  });
  const all = [linked, elsewhere, twice, hadith];

  it('lists a passage once for each link the event has to it', () => {
    expect(
      passagesOfEvent(EVENT, all).map(({ passage, link }) => [passage.id, link.relation]),
    ).toEqual([
      [linked.id, 'revealed_during'],
      [twice.id, 'revealed_during'],
      [twice.id, 'about'],
    ]);
  });

  it('offers the passages not linked to the event yet, narrowed by what is typed', () => {
    expect(linkablePassages(EVENT, all, collections, '').map((p) => p.id)).toEqual([
      elsewhere.id,
      hadith.id,
    ]);
    expect(linkablePassages(EVENT, all, collections, 'bukhari').map((p) => p.id)).toEqual([
      hadith.id,
    ]);
    expect(linkablePassages(EVENT, all, collections, 'TRENCH was').map((p) => p.id)).toEqual([
      hadith.id,
    ]);
    expect(linkablePassages(EVENT, all, collections, '33:2').map((p) => p.id)).toEqual([
      elsewhere.id,
    ]);
    expect(linkablePassages(EVENT, all, collections, 'nothing like it')).toEqual([]);
  });
});

describe('linking an event to a passage that is here', () => {
  const elsewhere = option(2, { links: [{ eventId: OTHER, relation: 'about' }] });

  it('adds the link and keeps the links of other events: a new revision of the passage', () => {
    const plan = planLinkPassage(
      elsewhere,
      EVENT,
      'The Trench',
      fields('revealed_during', ' why '),
      collections,
    );
    expect(plan).toMatchObject({
      ok: true,
      edit: {
        summary: 'Linked Qur’an 33:2 to “The Trench”',
        operations: [
          {
            op: 'save_passage_links',
            passageId: elsewhere.id,
            links: [
              { eventId: OTHER, relation: 'about' },
              { eventId: EVENT, relation: 'revealed_during', note: 'why' },
            ],
          },
        ],
      },
    });
  });

  it('refuses a relation that does not fit the kind, a note past 500 characters, and a link it already has', () => {
    expect(planLinkPassage(elsewhere, EVENT, 'T', fields('said_during'), collections)).toEqual({
      ok: false,
      message: 'A Quran passage is revealed during an event, not said during it',
    });
    expect(planLinkPassage(hadith, EVENT, 'T', fields('revealed_during'), collections)).toEqual({
      ok: false,
      message: 'A hadith is said during an event, not revealed during it',
    });
    expect(
      planLinkPassage(elsewhere, EVENT, 'T', fields('about', 'x'.repeat(501)), collections),
    ).toEqual({
      ok: false,
      message: 'A note is at most 500 characters.',
    });
    const taken = option(4, { links: [{ eventId: EVENT, relation: 'about' }] });
    expect(planLinkPassage(taken, EVENT, 'T', fields('about'), collections).ok).toBe(false);
  });
});

describe('changing and removing a link', () => {
  const [first, second] = [
    { eventId: EVENT, relation: 'revealed_during' as const },
    { eventId: OTHER, relation: 'about' as const },
  ];
  const passage = option(1, { links: [first, second] });
  const entry = { passage, link: first };

  it('changes the relation and the note of this event’s link only', () => {
    const plan = planChangeLink(entry, 'The Trench', fields('about', 'the ditch'), collections);
    expect(plan).toMatchObject({
      ok: true,
      passage: {
        links: [{ eventId: EVENT, relation: 'about', note: 'the ditch' }, second],
      },
    });
  });

  it('refuses to change it to a relation the passage already has with this event', () => {
    const both = option(1, {
      links: [first, { eventId: EVENT, relation: 'about' }],
    });
    const [again] = both.links;
    const plan = planChangeLink(
      { passage: both, link: again ?? first },
      'T',
      fields('about'),
      collections,
    );
    expect(plan.ok).toBe(false);
  });

  it('removes only this event’s link, and the passage stays', () => {
    const plan = planUnlink(entry, 'The Trench', collections);
    expect(plan).toMatchObject({
      ok: true,
      edit: {
        summary: 'Unlinked Qur’an 33:1 from “The Trench”',
        operations: [{ op: 'save_passage_links', passageId: passage.id, links: [second] }],
      },
      passage: { links: [second] },
    });
  });
});

describe('a new passage made from an event', () => {
  const form = {
    ...newPassageForm(),
    surah: '33',
    firstAyah: '9',
    lastAyah: '10',
    arabic: 'نص',
    translation: 'O you who believe',
  };
  const ids = { passageId: '00000000-0000-4000-8000-0000000000d1', eventId: EVENT };

  it('is created with its link in the one edit, as a draft', () => {
    const plan = planNewPassage(
      form,
      fields('revealed_during', 'the ditch'),
      ids,
      'The Trench',
      collections,
    );
    expect(plan).toMatchObject({
      ok: true,
      edit: {
        summary: 'Made Qur’an 33:9-10 and linked it to “The Trench”',
        operations: [
          {
            op: 'create_passage',
            passageId: ids.passageId,
            links: [{ eventId: EVENT, relation: 'revealed_during', note: 'the ditch' }],
          },
        ],
      },
      passage: {
        id: ids.passageId,
        readiness: 'draft',
        eraKey: null,
        links: [{ eventId: EVENT, relation: 'revealed_during', note: 'the ditch' }],
      },
    });
  });

  it('is refused as the passage editor refuses it: an ayah past the surah’s end, or nothing written', () => {
    expect(
      planNewPassage({ ...form, lastAyah: '99' }, fields('about'), ids, 'T', collections),
    ).toMatchObject({
      ok: false,
      errors: { lastAyah: 'The surah has only 73 ayahs.' },
    });
    expect(
      planNewPassage({ ...form, arabic: '' }, fields('about'), ids, 'T', collections),
    ).toMatchObject({
      ok: false,
      errors: { arabic: expect.any(String) as string },
    });
  });

  it('is refused with a relation that does not fit its kind', () => {
    expect(planNewPassage(form, fields('said_during'), ids, 'T', collections)).toMatchObject({
      ok: false,
      message: 'A Quran passage is revealed during an event, not said during it',
    });
  });
});
