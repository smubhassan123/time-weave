import { describe, expect, it } from 'vitest';

import { PREVIEW_RELEASE } from './preview';
import {
  comparisonResponseSchema,
  crossSectionAtSchema,
  crossSectionAtText,
  currentReleaseResponseSchema,
  endpointRefSchema,
  eventResponseSchema,
  eventTimingSchema,
  MAX_PARTICIPANT_QUERY,
  participantsQuerySchema,
  pathResponseSchema,
  publishedReleaseParamSchema,
  readReleaseSchema,
  releaseNumberSchema,
  releaseParamSchema,
} from './public-api';
import { uuid } from './testing/ids';

const HIJRA = uuid(10);
const ALI = uuid(1);
const ABU_BAKR = uuid(2);

const timing = {
  start: { lower: '1728000', upper: '4320000', lowerInclusive: true, upperInclusive: false },
  end: { lower: '1814400', upper: '4406400', lowerInclusive: true, upperInclusive: false },
  status: 'bounded',
  basis: 'source',
  explanationId: 'explanation-hijra-42',
};

/** The comparison example of plan 9.5, with uuids for the illustrative ids. */
const comparison = {
  release: 42,
  axis: { unit: 'second', policyVersion: 'civil-axis-v1', displayCalendars: ['hijri', 'ce'] },
  lanes: [
    { entityId: ALI, type: 'person', lifespanEventId: uuid(11) },
    { entityId: ABU_BAKR, type: 'person', lifespanEventId: uuid(12) },
  ],
  events: [{ id: HIJRA, title: 'Hijra', kind: 'duration', displayClass: 'event', timing }],
  participations: [
    {
      entityId: ABU_BAKR,
      eventId: HIJRA,
      role: 'companion',
      roleLabel: 'Companion on the journey',
      headline: 'Accompanied the Prophet on the journey',
    },
    {
      entityId: ALI,
      eventId: HIJRA,
      role: 'stayed-behind',
      roleLabel: 'Stayed behind in Mecca',
      headline: null,
    },
  ],
  periods: [{ id: uuid(20), eventId: uuid(20) }],
  dateNotes: {},
  orderSummary: { [`${uuid(21)},${HIJRA}.start`]: 'after' },
  nextCursor: null,
};

describe('comparison response', () => {
  it('accepts the plan 9.5 example', () => {
    expect(comparisonResponseSchema.parse(comparison)).toEqual(comparison);
  });

  it('accepts only the engine order words in the order summary', () => {
    for (const answer of ['before', 'after', 'same_time', 'unknown']) {
      const orderSummary = { [`${uuid(21)},${HIJRA}.start`]: answer };
      expect(comparisonResponseSchema.safeParse({ ...comparison, orderSummary }).success).toBe(
        true,
      );
    }
    const orderSummary = { [`${uuid(21)},${HIJRA}.start`]: 'later' };
    expect(comparisonResponseSchema.safeParse({ ...comparison, orderSummary }).success).toBe(false);
  });

  it('accepts an empty selection and a next cursor', () => {
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        lanes: [],
        events: [],
        participations: [],
        periods: [],
        dateNotes: {},
        orderSummary: {},
        nextCursor: 'abc',
      }).success,
    ).toBe(true);
  });

  it('rejects displayDate in an event timing', () => {
    const withDisplayDate = {
      ...comparison,
      events: [{ ...comparison.events[0], timing: { ...timing, displayDate: '3 AH' } }],
    };
    expect(comparisonResponseSchema.safeParse(withDisplayDate).success).toBe(false);
    expect(eventTimingSchema.safeParse({ ...timing, displayDate: '3 AH' }).success).toBe(false);
  });

  it('rejects a narrative on a participation', () => {
    const withNarrative = {
      ...comparison,
      participations: [{ ...comparison.participations[0], narrative: { type: 'doc' } }],
    };
    expect(comparisonResponseSchema.safeParse(withNarrative).success).toBe(false);
  });

  it('rejects displayDate or other extra keys at the top level and on events and axis', () => {
    expect(comparisonResponseSchema.safeParse({ ...comparison, displayDate: 'x' }).success).toBe(
      false,
    );
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        events: [{ ...comparison.events[0], displayDate: 'x' }],
      }).success,
    ).toBe(false);
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        axis: { ...comparison.axis, epoch: 0 },
      }).success,
    ).toBe(false);
  });

  it('rejects a timing window that is not a valid bound object', () => {
    for (const start of [
      { ...timing.start, lower: 1728000 },
      { ...timing.start, lower: 'Infinity' },
      { ...timing.start, lower: null, lowerInclusive: true },
      { lower: '5', upper: '1', lowerInclusive: true, upperInclusive: true },
    ]) {
      expect(eventTimingSchema.safeParse({ ...timing, start }).success).toBe(false);
    }
  });

  it('rejects an axis in any unit but seconds, and an empty list of display calendars', () => {
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        axis: { ...comparison.axis, unit: 'day' },
      }).success,
    ).toBe(false);
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        axis: { ...comparison.axis, displayCalendars: [] },
      }).success,
    ).toBe(false);
  });

  it('rejects an unknown status, basis, or lane type', () => {
    expect(eventTimingSchema.safeParse({ ...timing, status: 'anchored' }).success).toBe(false);
    expect(eventTimingSchema.safeParse({ ...timing, basis: 'guess' }).success).toBe(false);
    expect(
      comparisonResponseSchema.safeParse({
        ...comparison,
        lanes: [{ ...comparison.lanes[0], type: 'city' }],
      }).success,
    ).toBe(false);
  });
});

describe('date notes of a comparison', () => {
  const note = {
    precision: 'month',
    approximate: [{ endpoint: 'start', text: 'around 595' }],
    pending: [{ endpoint: null, text: '3 Rabīʿ I 2 AH' }],
  };

  it('carry the precision, the approximate wording, and the pending text of an event', () => {
    const withNote = { ...comparison, dateNotes: { [HIJRA]: note } };
    expect(comparisonResponseSchema.parse(withNote)).toEqual(withNote);
  });

  it('keep the wording of a date whose text was not kept as null, never as a made-up phrase', () => {
    const bare = { precision: null, approximate: [{ endpoint: null, text: null }], pending: [] };
    expect(
      comparisonResponseSchema.safeParse({ ...comparison, dateNotes: { [HIJRA]: bare } }).success,
    ).toBe(true);
  });

  it('reject an unknown precision, a made-up field such as a midpoint, and a key that is not an id', () => {
    for (const bad of [
      { ...note, precision: 'decade' },
      { ...note, midpoint: '100' },
      { ...note, approximate: [{ endpoint: 'middle', text: 'x' }] },
    ]) {
      expect(
        comparisonResponseSchema.safeParse({ ...comparison, dateNotes: { [HIJRA]: bad } }).success,
      ).toBe(false);
    }
    expect(
      comparisonResponseSchema.safeParse({ ...comparison, dateNotes: { hijra: note } }).success,
    ).toBe(false);
  });
});

describe('release number', () => {
  it('is a positive integer in the current release and in a comparison', () => {
    expect(currentReleaseResponseSchema.safeParse({ release: 42 }).success).toBe(true);
    expect(currentReleaseResponseSchema.safeParse({ release: 42, extra: 1 }).success).toBe(false);
    expect(currentReleaseResponseSchema.safeParse({}).success).toBe(false);
    for (const release of [0, -1, 1.5, '42', uuid(42)]) {
      expect(currentReleaseResponseSchema.safeParse({ release }).success).toBe(false);
    }
    for (const release of [-1, 1.5, '42', uuid(42)]) {
      expect(comparisonResponseSchema.safeParse({ ...comparison, release }).success).toBe(false);
    }
  });
});

describe('event response', () => {
  const participant = {
    entityId: ALI,
    eventId: HIJRA,
    role: 'stayed-behind',
    roleLabel: 'Stayed behind in Mecca',
    headline: null,
  };
  const event = {
    release: 42,
    perspective: {
      entityId: ALI,
      participations: [{ ...participant, narrativeHtml: '<p>He stayed.</p>', sources: [] }],
    },
    event: {
      id: HIJRA,
      slug: 'hijra',
      title: 'Hijra',
      titleAr: null,
      kind: 'duration',
      displayClass: 'event',
      summary: null,
      bodyHtml: null,
      look: 'default',
      attachments: [],
      place: null,
      timing,
      explanations: [],
      sources: [],
      passages: [
        {
          id: ALI,
          kind: 'hadith',
          reference: 'Bukhari 1',
          relation: 'said_during',
          translation: 'Actions are by intentions',
        },
      ],
    },
    participants: {
      items: [participant],
      entities: [
        {
          id: ALI,
          type: 'person',
          name: 'ʿAlī',
          arabic: 'علي',
          honorificKey: null,
          avatarKey: null,
        },
      ],
      total: 1,
      nextCursor: null,
    },
    composition: {
      people: 1,
      groups: 0,
      roles: [{ role: 'stayed-behind', roleLabel: 'Stayed behind', count: 1 }],
    },
  };

  it('carries the perspective narrative as HTML and the others as summaries', () => {
    expect(eventResponseSchema.parse(event)).toEqual(event);
    expect(eventResponseSchema.safeParse({ ...event, perspective: null }).success).toBe(true);
  });

  it('names the participants and counts the cast by role, not by loading it', () => {
    const lonely = { ...event, composition: { people: 0, groups: 0, roles: [] } };
    expect(eventResponseSchema.safeParse(lonely).success).toBe(true);
    const empty = { people: 1, groups: 0, roles: [{ role: 'x', roleLabel: 'X', count: 0 }] };
    expect(eventResponseSchema.safeParse({ ...event, composition: empty }).success).toBe(false);
    const unnamed = { ...event.participants, entities: [{ id: ALI }] };
    expect(eventResponseSchema.safeParse({ ...event, participants: unnamed }).success).toBe(false);
  });

  it('rejects a narrative on a listed participant and a displayDate in the timing', () => {
    const narrated = { ...event.participants, items: [{ ...participant, narrativeHtml: '<p/>' }] };
    expect(eventResponseSchema.safeParse({ ...event, participants: narrated }).success).toBe(false);
    const dated = { ...event.event, timing: { ...timing, displayDate: '1 AH' } };
    expect(eventResponseSchema.safeParse({ ...event, event: dated }).success).toBe(false);
  });
});

describe('participants query', () => {
  it('takes a cursor, a role, a search text, and the entity to leave out, all optional', () => {
    expect(participantsQuerySchema.parse({})).toEqual({});
    const full = { cursor: 'abc.def', role: 'stayed-behind', q: 'abu bakr', exclude: ALI };
    expect(participantsQuerySchema.parse(full)).toEqual(full);
  });

  it('refuses a role that is not a key, a search that is too long, and an entity that is not an id', () => {
    expect(participantsQuerySchema.safeParse({ role: 'Not A Key' }).success).toBe(false);
    expect(
      participantsQuerySchema.safeParse({ q: 'x'.repeat(MAX_PARTICIPANT_QUERY + 1) }).success,
    ).toBe(false);
    expect(participantsQuerySchema.safeParse({ exclude: 'ali' }).success).toBe(false);
    expect(participantsQuerySchema.safeParse({ cursor: '' }).success).toBe(false);
  });
});

describe('endpoint references', () => {
  it('name an event and one of its endpoints', () => {
    expect(endpointRefSchema.safeParse(`${HIJRA}.start`).success).toBe(true);
    expect(endpointRefSchema.safeParse(`${HIJRA}.middle`).success).toBe(false);
    expect(endpointRefSchema.safeParse(HIJRA).success).toBe(false);
  });
});

describe('crossSectionAtText', () => {
  it('writes each cursor as the route reads it', () => {
    for (const text of [`event:${HIJRA}`, 'date:-86400', 'date:0..31536000']) {
      expect(crossSectionAtText(crossSectionAtSchema.parse(text))).toBe(text);
    }
  });
});

describe('reading path response', () => {
  const step = {
    itemId: uuid(21),
    eventId: HIJRA,
    endpoint: null,
    perspectiveEntityId: ABU_BAKR,
    narrativeHtml: '<p dir="auto">He left by night.</p>',
    noteSources: [],
    event: { id: HIJRA, title: 'Hijra', kind: 'duration', displayClass: 'event', timing },
  };
  const path = {
    release: 42,
    id: uuid(20),
    title: 'The road to Badr',
    summary: null,
    perspectiveEntityId: ALI,
    items: [step, { ...step, itemId: uuid(22), endpoint: 'end', perspectiveEntityId: null }],
  };

  it('has its steps in order, each with its end, perspective, note and the event’s timing', () => {
    const parsed = pathResponseSchema.parse(path);
    expect(parsed.items.map((item) => item.endpoint)).toEqual([null, 'end']);
    expect(parsed.items[0]?.event.timing.status).toBe('bounded');
  });

  it('is strict: no display date, no array position, no end other than start or end', () => {
    for (const bad of [
      { ...path, items: [{ ...step, displayDate: '2 AH' }] },
      { ...path, items: [{ ...step, position: 0 }] },
      { ...path, items: [{ ...step, endpoint: 'middle' }] },
      {
        ...path,
        items: [{ ...step, event: { ...step.event, timing: { ...timing, midpoint: '1' } } }],
      },
      { ...path, title: ' ' },
    ]) {
      expect(pathResponseSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('the release path segment', () => {
  it('reads a published number, and `preview` as the preview release', () => {
    expect(releaseParamSchema.parse('42')).toBe(42);
    expect(releaseParamSchema.parse('preview')).toBe(PREVIEW_RELEASE);
  });

  it('refuses a number that is no published release, however it is spelled', () => {
    for (const text of ['0', '00', '01', '-1', '1.5', 'Preview', 'latest', '']) {
      expect(releaseParamSchema.safeParse(text).success).toBe(false);
    }
  });

  it('is refused by the schema of the routes that need a published release', () => {
    expect(publishedReleaseParamSchema.parse('7')).toBe(7);
    for (const text of ['0', 'preview']) {
      expect(publishedReleaseParamSchema.safeParse(text).success).toBe(false);
    }
  });

  it('lets a read response carry the preview release, but never a negative one', () => {
    expect(readReleaseSchema.safeParse(PREVIEW_RELEASE).success).toBe(true);
    expect(readReleaseSchema.safeParse(-1).success).toBe(false);
    expect(
      comparisonResponseSchema.safeParse({ ...comparison, release: PREVIEW_RELEASE }).success,
    ).toBe(true);
    // Only a published release can be the live one.
    expect(releaseNumberSchema.safeParse(PREVIEW_RELEASE).success).toBe(false);
    expect(currentReleaseResponseSchema.safeParse({ release: PREVIEW_RELEASE }).success).toBe(
      false,
    );
  });
});
