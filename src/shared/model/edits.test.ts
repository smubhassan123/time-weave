import { describe, expect, it } from 'vitest';

import {
  changedRecordSchema,
  operationSchema,
  readinessChangeSchema,
  undoRequestSchema,
  workspaceEditSchema,
} from './edits';
import { uuid } from './testing/ids';

const entity = {
  entityId: uuid(1),
  displayName: 'Abu Bakr',
  names: { version: 1 },
  aliases: [],
  summary: null,
  about: null,
  isOngoing: false,
  honorificKey: null,
  avatarKey: null,
  imageryPolicy: 'default',
};

const lifespan = {
  eventId: uuid(2),
  title: 'Life of Abu Bakr',
  titleAr: null,
  summary: null,
  body: null,
  kind: 'duration',
  displayClass: 'lifespan',
  placeId: null,
  look: 'default',
};

const createEntity = {
  op: 'create_entity',
  slug: 'abu-bakr',
  entityType: 'person',
  version: entity,
  citations: [],
  lifespan: { slug: 'abu-bakr-lifespan', version: lifespan },
};

describe('the workspace edit request', () => {
  it('accepts a batch of operations with a summary', () => {
    const edit = {
      summary: 'Add Abu Bakr',
      operations: [
        createEntity,
        { op: 'set_readiness', type: 'entity', id: uuid(1), readiness: 'ready' },
        { op: 'archive', type: 'event', id: uuid(3), redirectTo: uuid(4) },
        { op: 'remove_rule', ruleId: uuid(5) },
      ],
    };
    expect(workspaceEditSchema.parse(edit)).toEqual(edit);
  });

  it('needs a summary that is not blank and at least one operation', () => {
    expect(
      workspaceEditSchema.safeParse({ summary: ' ', operations: [createEntity] }).success,
    ).toBe(false);
    expect(workspaceEditSchema.safeParse({ summary: 'x', operations: [] }).success).toBe(false);
    expect(workspaceEditSchema.safeParse({ operations: [createEntity] }).success).toBe(false);
  });

  it('rejects an unknown operation or an unknown field', () => {
    expect(operationSchema.safeParse({ op: 'delete_entity', id: uuid(1) }).success).toBe(false);
    expect(operationSchema.safeParse({ ...createEntity, extra: 1 }).success).toBe(false);
  });

  it('gives a lifespan event the lifespan display class', () => {
    const wrong = {
      ...createEntity,
      lifespan: { slug: 'x', version: { ...lifespan, displayClass: 'period' } },
    };
    expect(operationSchema.safeParse(wrong).success).toBe(false);
    const momentary = {
      ...createEntity,
      lifespan: { slug: 'x', version: { ...lifespan, kind: 'momentary' } },
    };
    expect(operationSchema.safeParse(momentary).success).toBe(false);
  });

  it('checks slugs, ids, and a source cited twice', () => {
    expect(operationSchema.safeParse({ ...createEntity, slug: 'Abu Bakr' }).success).toBe(false);
    expect(operationSchema.safeParse({ op: 'remove_rule', ruleId: 'rule-1' }).success).toBe(false);
    const twice = { op: 'save_entity', version: entity, citations: [uuid(9), uuid(9)] };
    expect(operationSchema.safeParse(twice).success).toBe(false);
  });

  it('checks a reading path: each item has its own id and position', () => {
    const item = (n: number, position: number) => ({
      itemId: uuid(n),
      position,
      eventId: uuid(3),
      endpoint: null,
      narrative: null,
      perspectiveEntityId: null,
    });
    const path = (items: unknown[]) => ({
      op: 'save_reading_path',
      pathId: uuid(7),
      slug: 'early-years',
      version: { title: 'Early years', summary: null, perspectiveEntityId: null },
      items,
    });
    expect(operationSchema.safeParse(path([item(10, 0), item(11, 1)])).success).toBe(true);
    expect(operationSchema.safeParse(path([item(10, 0), item(10, 1)])).success).toBe(false);
    expect(operationSchema.safeParse(path([item(10, 0), item(11, 0)])).success).toBe(false);
  });

  it('takes a participation with its role in the version, and a rule as the M8 rule shape', () => {
    const participation = {
      op: 'save_participation',
      participationId: uuid(6),
      version: {
        entityId: uuid(1),
        eventId: uuid(3),
        roleKey: 'stayed-behind',
        roleLabel: null,
        headline: null,
        narrative: null,
        editorialOrder: 0,
        impliedRulesEnabled: true,
      },
      citations: [],
    };
    expect(operationSchema.safeParse(participation).success).toBe(true);
    const rule = {
      op: 'save_rule',
      ruleId: uuid(5),
      rule: {
        kind: 'containment',
        eventA: { eventId: uuid(3) },
        eventB: { eventId: uuid(4) },
        definition: {},
        definitionSchemaVersion: 1,
        originalText: null,
        normalizationState: 'not_required',
        normalizationPolicyVersion: null,
        sourceCalendar: null,
        sourcePrecision: null,
        yearCountForm: null,
      },
      citations: [],
    };
    expect(operationSchema.safeParse(rule).success).toBe(true);
    expect(
      operationSchema.safeParse({ ...rule, rule: { ...rule.rule, kind: 'guess' } }).success,
    ).toBe(false);
  });
});

describe('passage operations', () => {
  const version = {
    reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 },
    arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا',
    transliteration: null,
    translation: 'O you who believe',
    sourceId: null,
    note: null,
    eraKey: null,
  };
  const link = { eventId: uuid(7), relation: 'revealed_during' };
  const create = {
    op: 'create_passage',
    passageId: uuid(20),
    slug: 'quran-33-9-10',
    version,
    links: [link],
  };
  const save = { op: 'save_passage', passageId: uuid(20), version };

  it('accepts a passage with links, a passage in an era, and an unplaced one', () => {
    expect(operationSchema.safeParse(create).success).toBe(true);
    expect(
      operationSchema.safeParse({
        ...create,
        version: { ...version, eraKey: 'meccan-phase' },
        links: [],
      }).success,
    ).toBe(true);
    expect(operationSchema.safeParse({ ...create, links: [] }).success).toBe(true);
    expect(operationSchema.safeParse(save).success).toBe(true);
    expect(operationSchema.safeParse({ ...save, links: [link] }).success).toBe(true);
    expect(
      operationSchema.safeParse({ op: 'save_passage_links', passageId: uuid(20), links: [] })
        .success,
    ).toBe(true);
  });

  it('refuses event links and an era together, in a create and in a save that states its links', () => {
    const era = { ...version, eraKey: 'medinan-phase' };
    expect(operationSchema.safeParse({ ...create, version: era }).success).toBe(false);
    expect(operationSchema.safeParse({ ...save, version: era, links: [link] }).success).toBe(false);
    expect(operationSchema.safeParse({ ...save, version: era }).success).toBe(true);
  });

  it('refuses an era that is not a phase of the prophetic era, and a passage with no text', () => {
    expect(
      operationSchema.safeParse({ ...save, version: { ...version, eraKey: 'umayyad-era' } })
        .success,
    ).toBe(false);
    for (const field of ['arabic', 'translation']) {
      expect(
        operationSchema.safeParse({ ...save, version: { ...version, [field]: ' ' } }).success,
      ).toBe(false);
    }
  });

  it('refuses an ayah range past the end of the surah and a transliterated hadith', () => {
    const past = { kind: 'quran', surah: 33, firstAyah: 70, lastAyah: 74 };
    expect(
      operationSchema.safeParse({ ...save, version: { ...version, reference: past } }).success,
    ).toBe(false);
    const hadith = { kind: 'hadith', collectionKey: 'bukhari', number: 3041 };
    expect(
      operationSchema.safeParse({ ...save, version: { ...version, reference: hadith } }).success,
    ).toBe(true);
    expect(
      operationSchema.safeParse({
        ...save,
        version: { ...version, reference: hadith, transliteration: 'x' },
      }).success,
    ).toBe(false);
  });

  it('checks a link: a known relation, a short note, and each event once per relation', () => {
    const links = (...list: unknown[]) => operationSchema.safeParse({ ...create, links: list });
    expect(links({ ...link, relation: 'seen_during' }).success).toBe(false);
    expect(links({ ...link, note: 'the ditch' }).success).toBe(true);
    expect(links({ ...link, note: ' ' }).success).toBe(false);
    expect(links({ ...link, note: 'x'.repeat(501) }).success).toBe(false);
    expect(links(link, { ...link, relation: 'about' }).success).toBe(true);
    expect(links(link, link).success).toBe(false);
  });

  it('sets a passage ready or draft, and logs the change', () => {
    expect(
      operationSchema.safeParse({
        op: 'set_readiness',
        type: 'passage',
        id: uuid(20),
        readiness: 'ready',
      }).success,
    ).toBe(true);
    const flag = { type: 'passage', id: uuid(20), from: 'draft', to: 'ready' };
    expect(readinessChangeSchema.parse(flag)).toEqual(flag);
  });

  it('archives a passage, and logs it as a passage', () => {
    expect(
      operationSchema.safeParse({ op: 'archive', type: 'passage', id: uuid(20) }).success,
    ).toBe(true);
    expect(
      changedRecordSchema.safeParse({
        type: 'passage',
        id: uuid(20),
        revision: 1,
        change: 'created',
      }).success,
    ).toBe(true);
  });
});

describe('undo requests and the log entries', () => {
  it('takes an edit id and an optional summary', () => {
    expect(undoRequestSchema.parse({ editId: uuid(1) })).toEqual({ editId: uuid(1) });
    expect(undoRequestSchema.safeParse({ editId: uuid(1), summary: ' ' }).success).toBe(false);
    expect(undoRequestSchema.safeParse({ editId: 'x' }).success).toBe(false);
  });

  it('reads a changed record and a readiness change as the log stores them', () => {
    const changed = { type: 'timing_rule', id: uuid(5), revision: 2, change: 'revised' };
    expect(changedRecordSchema.parse(changed)).toEqual(changed);
    expect(changedRecordSchema.safeParse({ ...changed, change: 'deleted' }).success).toBe(false);
    expect(changedRecordSchema.safeParse({ ...changed, revision: 0 }).success).toBe(false);
    const redirected = { type: 'event', id: uuid(5), revision: 1, change: 'archived' };
    expect(changedRecordSchema.parse({ ...redirected, redirectTo: uuid(6) })).toEqual({
      ...redirected,
      redirectTo: uuid(6),
    });
    expect(changedRecordSchema.safeParse({ ...redirected, redirectTo: 'x' }).success).toBe(false);
    const flag = { type: 'entity', id: uuid(1), from: 'draft', to: 'ready' };
    expect(readinessChangeSchema.parse(flag)).toEqual(flag);
    expect(readinessChangeSchema.safeParse({ ...flag, type: 'timing_rule' }).success).toBe(false);
  });
});
