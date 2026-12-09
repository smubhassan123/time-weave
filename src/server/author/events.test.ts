import { describe, expect, it } from 'vitest';

import type { TableRow } from '@/server/repo';
import { RepoError } from '@/server/repo';
import { normalizeProductRule } from '@/shared/model';
import type { TimingRule } from '@/shared/model';

import { eventVersionOfRow, listEventsFrom, loadEventEditor } from './events';
import type { EventEditorRepos } from './events';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const AT = '2026-01-01T00:00:00Z';

function eventRow(n: number, patch: Partial<TableRow<'events'>> = {}): TableRow<'events'> {
  return {
    id: id(n),
    current_revision: 1,
    slug: `event-${String(n)}`,
    owner_entity_id: null,
    readiness: 'draft',
    archived_at: null,
    redirect_to_event_id: null,
    created_at: AT,
    ...patch,
  };
}

function eventVersion(
  n: number,
  title: string,
  patch: Partial<TableRow<'event_versions'>> = {},
): TableRow<'event_versions'> {
  return {
    event_id: id(n),
    revision: 1,
    title,
    title_ar: null,
    title_search: '',
    summary: null,
    body: null,
    body_schema_version: null,
    body_refs: null,
    kind: 'duration',
    display_class: 'event',
    place_id: null,
    look: 'default',
    created_at: AT,
    ...patch,
  };
}

function entityRow(n: number, patch: Partial<TableRow<'entities'>> = {}): TableRow<'entities'> {
  return {
    id: id(n),
    current_revision: 1,
    slug: `entity-${String(n)}`,
    entity_type: 'person',
    lifespan_event_id: id(n + 100),
    readiness: 'draft',
    archived_at: null,
    redirect_to_entity_id: null,
    created_at: AT,
    ...patch,
  };
}

function entityVersion(n: number, displayName: string): TableRow<'entity_versions'> {
  return {
    entity_id: id(n),
    revision: 1,
    display_name: displayName,
    names: { version: 1, english: displayName },
    aliases: [],
    name_search: '',
    summary: null,
    about: null,
    about_schema_version: null,
    about_refs: null,
    is_ongoing: false,
    honorific_key: null,
    avatar_key: null,
    imagery_policy: 'default',
    created_at: AT,
  };
}

function participationRow(n: number, entityN: number, eventN: number): TableRow<'participations'> {
  return {
    id: id(n),
    current_revision: 1,
    entity_id: id(entityN),
    event_id: id(eventN),
    role_key: 'commander',
    archived_at: null,
    created_at: AT,
  };
}

function participationVersion(
  n: number,
  entityN: number,
  eventN: number,
  patch: Partial<TableRow<'participation_versions'>> = {},
): TableRow<'participation_versions'> {
  return {
    participation_id: id(n),
    revision: 1,
    entity_id: id(entityN),
    event_id: id(eventN),
    role_key: 'commander',
    role_label: null,
    headline: null,
    narrative: null,
    narrative_schema_version: null,
    narrative_text: null,
    narrative_refs: null,
    editorial_order: 0,
    implied_rules_enabled: true,
    created_at: AT,
    ...patch,
  };
}

function ruleVersion(
  ruleId: string,
  rule: TimingRule,
  revision = 1,
): TableRow<'timing_rule_versions'> {
  return {
    rule_id: ruleId,
    revision,
    kind: rule.kind,
    definition_schema_version: rule.definitionSchemaVersion,
    event_a_id: rule.eventA.eventId,
    event_a_endpoint: 'endpoint' in rule.eventA ? rule.eventA.endpoint : null,
    event_b_id: 'eventB' in rule ? rule.eventB.eventId : null,
    event_b_endpoint: 'eventB' in rule && 'endpoint' in rule.eventB ? rule.eventB.endpoint : null,
    definition: rule.definition,
    original_text: rule.originalText,
    source_calendar: rule.sourceCalendar,
    source_precision: rule.sourcePrecision,
    year_count_form: rule.yearCountForm,
    normalization_state: rule.normalizationState,
    normalization_policy_version: rule.normalizationPolicyVersion,
    created_at: AT,
  };
}

interface World {
  events: TableRow<'events'>[];
  eventVersions: TableRow<'event_versions'>[];
  entities: TableRow<'entities'>[];
  entityVersions: TableRow<'entity_versions'>[];
  participations: TableRow<'participations'>[];
  participationVersions: TableRow<'participation_versions'>[];
  roles: TableRow<'roles'>[];
  places: TableRow<'places'>[];
  placeVersions: TableRow<'place_versions'>[];
  rules: TableRow<'timing_rules'>[];
  ruleVersions: TableRow<'timing_rule_versions'>[];
  links: TableRow<'source_links'>[];
  sources: TableRow<'sources'>[];
  sourceVersions: TableRow<'source_versions'>[];
  workingCopies: TableRow<'rich_text_working_copies'>[];
  eventAssets: TableRow<'event_assets'>[];
  assets: TableRow<'assets'>[];
  passages: TableRow<'passages'>[];
  passageVersions: TableRow<'passage_versions'>[];
  passageLinks: TableRow<'passage_links'>[];
}

const latest = <T extends { revision: number }>(rows: T[], same: (row: T) => boolean): T[] => {
  const best = rows.filter(same).sort((a, b) => b.revision - a.revision)[0];
  return best === undefined ? [] : [best];
};

function repos(world: Partial<World>): EventEditorRepos {
  const {
    events = [],
    eventVersions = [],
    entities = [],
    entityVersions = [],
    participations = [],
    participationVersions = [],
    roles = [],
    places = [],
    placeVersions = [],
    rules = [],
    ruleVersions = [],
    links = [],
    sources = [],
    sourceVersions = [],
    workingCopies = [],
    eventAssets = [],
    assets = [],
    passages = [],
    passageVersions = [],
    passageLinks = [],
  } = world;
  const active = <T extends { archived_at: string | null }>(rows: T[], includeArchived?: boolean) =>
    Promise.resolve(
      includeArchived === true ? rows : rows.filter((row) => row.archived_at === null),
    );
  return {
    workingCopies: {
      get: (targetType, targetId, field) =>
        Promise.resolve(
          workingCopies.find(
            (copy) =>
              copy.target_type === targetType &&
              copy.target_id === targetId &&
              copy.field === field,
          ) ?? null,
        ),
    },
    assets: {
      getMany: (ids) => Promise.resolve(assets.filter((asset) => ids.includes(asset.id))),
    },
    events: {
      listAssets: (eventId, revision) =>
        Promise.resolve(
          eventAssets.filter((row) => row.event_id === eventId && row.revision === revision),
        ),
      list: () => active(events),
      getCurrentMany: (ids) =>
        Promise.resolve(
          ids.flatMap((eventId) => latest(eventVersions, (row) => row.event_id === eventId)),
        ),
    },
    entities: {
      list: () => active(entities),
      getCurrentMany: (ids) =>
        Promise.resolve(
          ids.flatMap((entityId) => latest(entityVersions, (row) => row.entity_id === entityId)),
        ),
    },
    participations: {
      list: () => active(participations),
      listByEvent: (eventId) => active(participations.filter((row) => row.event_id === eventId)),
      getCurrentMany: (ids) =>
        Promise.resolve(
          ids.flatMap((participationId) =>
            latest(participationVersions, (row) => row.participation_id === participationId),
          ),
        ),
    },
    passages: {
      list: () => active(passages),
      getCurrentMany: (ids) =>
        Promise.resolve(
          ids.flatMap((passageId) =>
            latest(passageVersions, (row) => row.passage_id === passageId),
          ),
        ),
      listAllLinks: () => Promise.resolve(passageLinks),
      listCollections: () => Promise.resolve([]),
    },
    roles: { list: (options) => active(roles, options?.includeArchived) },
    places: {
      list: (options) => active(places, options?.includeArchived),
      getCurrentMany: (ids) =>
        Promise.resolve(
          ids.flatMap((placeId) => latest(placeVersions, (row) => row.place_id === placeId)),
        ),
    },
    timingRules: {
      list: () => active(rules),
      listVersionsReferencingEvent: (eventId) =>
        Promise.resolve(
          ruleVersions.filter((row) => row.event_a_id === eventId || row.event_b_id === eventId),
        ),
      getCurrentMany: (ids) =>
        Promise.resolve(
          ids.flatMap((ruleId) => latest(ruleVersions, (row) => row.rule_id === ruleId)),
        ),
    },
    sources: {
      list: () => active(sources),
      getCurrentMany: (ids) =>
        Promise.resolve(
          ids.flatMap((sourceId) => latest(sourceVersions, (row) => row.source_id === sourceId)),
        ),
      listLinksForTarget: (type, targetId, revision) =>
        Promise.resolve(
          links.filter(
            (link) =>
              link.target_type === type &&
              link.target_id === targetId &&
              link.target_revision === revision,
          ),
        ),
    },
  };
}

const role = (key: string, archived = false): TableRow<'roles'> => ({
  key,
  label: key.toUpperCase(),
  label_ar: null,
  timing_property: 'exists_during',
  is_builtin: true,
  archived_at: archived ? AT : null,
  created_at: AT,
});

const link = (
  type: 'timing_rule' | 'participation' | 'event',
  target: string,
  source: string,
  revision = 1,
): TableRow<'source_links'> => ({
  target_type: type,
  target_id: target,
  target_revision: revision,
  source_id: source,
  locator: null,
  created_at: AT,
});

const sourceVersion = (n: number, title: string): TableRow<'source_versions'> => ({
  source_id: id(n),
  revision: 1,
  kind: 'book',
  title,
  author: null,
  locator: null,
  asset_id: null,
  note: null,
  url: null,
  created_at: AT,
});

const TRENCH = 1;
const UHUD = 2;
const world: Partial<World> = {
  sources: [
    { id: id(71), archived_at: null, created_at: AT, current_revision: 1 },
    { id: id(70), archived_at: null, created_at: AT, current_revision: 1 },
    { id: id(72), archived_at: AT, created_at: AT, current_revision: 1 },
  ],
  sourceVersions: [
    sourceVersion(71, 'Al-Ṭabarī'),
    sourceVersion(70, 'Ibn Hishām'),
    sourceVersion(72, 'Archived'),
  ],
  events: [
    eventRow(TRENCH, { readiness: 'ready' }),
    eventRow(UHUD),
    eventRow(103, { owner_entity_id: id(3) }),
    eventRow(104, { owner_entity_id: id(4), archived_at: AT }),
    eventRow(5, { archived_at: AT }),
  ],
  eventVersions: [
    eventVersion(TRENCH, 'The Battle of the Trench', {
      title_ar: 'غزوة الخندق',
      place_id: id(60),
      display_class: 'period',
    }),
    eventVersion(UHUD, 'Battle of Uḥud', { kind: 'momentary' }),
    eventVersion(103, 'Life of ʿAlī', { display_class: 'lifespan' }),
    eventVersion(5, 'Gone'),
  ],
  entities: [entityRow(3), entityRow(4, { archived_at: AT })],
  entityVersions: [entityVersion(3, 'ʿAlī'), entityVersion(4, 'Archived person')],
  participations: [
    participationRow(30, 3, TRENCH),
    participationRow(31, 7, TRENCH),
    participationRow(32, 3, UHUD),
  ],
  participationVersions: [
    participationVersion(30, 3, TRENCH, { editorial_order: 2, headline: 'Fought' }),
    participationVersion(31, 7, TRENCH, { editorial_order: 1 }),
    participationVersion(32, 3, UHUD),
  ],
  roles: [role('commander'), role('old', true)],
  places: [
    { id: id(60), archived_at: AT, created_at: AT, current_revision: 1 },
    { id: id(61), archived_at: null, created_at: AT, current_revision: 1 },
    { id: id(62), archived_at: AT, created_at: AT, current_revision: 1 },
  ],
  placeVersions: [
    {
      place_id: id(60),
      revision: 1,
      name: 'Medina',
      original_script_name: null,
      approx_lat: null,
      approx_lon: null,
      created_at: AT,
    },
    {
      place_id: id(61),
      revision: 1,
      name: 'Mecca',
      original_script_name: null,
      approx_lat: null,
      approx_lon: null,
      created_at: AT,
    },
  ],
};

describe('listEventsFrom', () => {
  it('lists the events that are not archived and not a lifespan, by title, with who took part', async () => {
    const list = await listEventsFrom(repos(world));
    expect(list.map((item) => item.title)).toEqual(['Battle of Uḥud', 'The Battle of the Trench']);
    expect(list[1]).toMatchObject({
      id: id(TRENCH),
      titleAr: 'غزوة الخندق',
      kind: 'duration',
      displayClass: 'period',
      readiness: 'ready',
      lifespanOf: null,
    });
    expect([...(list[1]?.participantIds ?? [])].sort()).toEqual([id(3), id(7)]);
  });

  it('says so when an event has no version, rather than listing half of it', async () => {
    await expect(
      listEventsFrom(repos({ events: [eventRow(1)], eventVersions: [] })),
    ).rejects.toBeInstanceOf(RepoError);
  });
});

describe('eventVersionOfRow', () => {
  it('reads a stored version into the model, with its rich text', () => {
    const doc = { type: 'doc', content: [{ type: 'paragraph' }] };
    expect(
      eventVersionOfRow(
        eventVersion(1, 'Badr', { body: doc, body_schema_version: 1, summary: 'A battle.' }),
      ),
    ).toMatchObject({
      eventId: id(1),
      title: 'Badr',
      summary: 'A battle.',
      body: { schemaVersion: 1, doc },
    });
  });

  it('refuses a momentary event that is not shown as an event', () => {
    expect(() =>
      eventVersionOfRow(eventVersion(1, 'x', { kind: 'momentary', display_class: 'period' })),
    ).toThrow();
  });
});

describe('loadEventEditor for a new event', () => {
  it('has no data, and offers every role, place, entity, and event, lifespans included', async () => {
    const page = await loadEventEditor(repos(world), null);
    expect(page?.data).toBeNull();
    expect(page?.options.roles).toEqual([
      { key: 'commander', label: 'COMMANDER', timingProperty: 'exists_during', archived: false },
      { key: 'old', label: 'OLD', timingProperty: 'exists_during', archived: true },
    ]);
    expect(page?.options.places).toEqual([{ id: id(61), name: 'Mecca' }]);
    expect(page?.options.entities).toEqual([
      {
        id: id(3),
        entityType: 'person',
        readiness: 'draft',
        displayName: 'ʿAlī',
        aliases: [],
        names: { version: 1, english: 'ʿAlī' },
        summary: null,
        honorificKey: null,
        imageryPolicy: 'default',
      },
    ]);
    expect(page?.options.sources).toEqual([
      { id: id(71), title: 'Al-Ṭabarī' },
      { id: id(70), title: 'Ibn Hishām' },
    ]);
    expect(page?.options.events.map((item) => item.title)).toEqual([
      'Battle of Uḥud',
      'Life of ʿAlī',
      'The Battle of the Trench',
    ]);
    expect(page?.options.events.find((item) => item.id === id(103))).toMatchObject({
      lifespanOf: { entityType: 'person', name: 'ʿAlī' },
    });
  });
});

describe('the passages an event can link (M54)', () => {
  const passageRow = (
    n: number,
    patch: Partial<TableRow<'passages'>> = {},
  ): TableRow<'passages'> => ({
    id: id(n),
    current_revision: 1,
    slug: `passage-${String(n)}`,
    kind: 'quran',
    readiness: 'draft',
    created_at: AT,
    archived_at: null,
    ...patch,
  });
  const passageVersionRow = (
    n: number,
    patch: Partial<TableRow<'passage_versions'>> = {},
  ): TableRow<'passage_versions'> => ({
    passage_id: id(n),
    revision: 1,
    kind: 'quran',
    surah: 33,
    first_ayah: 9,
    last_ayah: 10,
    collection_key: null,
    hadith_number: null,
    arabic: 'يا أيها الذين آمنوا',
    transliteration: null,
    translation: 'O you who believe',
    source_id: null,
    note: null,
    note_schema_version: null,
    note_refs: null,
    era_key: null,
    created_at: AT,
    ...patch,
  });
  const link = (n: number, revision: number, eventId: string): TableRow<'passage_links'> => ({
    passage_id: id(n),
    passage_revision: revision,
    event_id: eventId,
    relation: 'revealed_during',
    note: null,
    created_at: AT,
  });

  it('offers every passage that is not archived, in reference order, with the links it has now', async () => {
    const page = await loadEventEditor(
      repos({
        passages: [passageRow(1), passageRow(2), passageRow(3, { archived_at: AT })],
        passageVersions: [
          passageVersionRow(1, { revision: 1, surah: 8, first_ayah: 1, last_ayah: 4 }),
          passageVersionRow(1, { revision: 2, surah: 8, first_ayah: 1, last_ayah: 4 }),
          passageVersionRow(2),
          passageVersionRow(3),
        ],
        passageLinks: [link(1, 1, id(TRENCH)), link(1, 2, id(UHUD)), link(2, 1, id(UHUD))],
      }),
      null,
    );
    expect(page?.options.catalog.passages.map((passage) => passage.id)).toEqual([id(1), id(2)]);
    expect(page?.options.catalog.passages[0]).toMatchObject({
      reference: { kind: 'quran', surah: 8, firstAyah: 1, lastAyah: 4 },
      readiness: 'draft',
      links: [{ eventId: id(UHUD), relation: 'revealed_during' }],
    });
  });
});

describe('loadEventEditor for a saved event', () => {
  const afterUhud = normalizeProductRule({ kind: 'after', x: id(TRENCH), y: id(UHUD) });
  const trenchAfterBirth = normalizeProductRule({
    kind: 'age_at_event',
    lifespanEventId: id(103),
    eventId: id(TRENCH),
    years: 40,
    calendar: 'hijri',
  });
  const uhudRule = normalizeProductRule({ kind: 'before', x: id(UHUD), y: id(TRENCH) });
  const elsewhere = normalizeProductRule({ kind: 'before', x: id(UHUD), y: id(103) });
  const withRules: Partial<World> = {
    ...world,
    rules: [
      { id: id(40), archived_at: null, created_at: AT, current_revision: 1 },
      { id: id(41), archived_at: null, created_at: AT, current_revision: 1 },
      { id: id(42), archived_at: AT, created_at: AT, current_revision: 1 },
      { id: id(43), archived_at: null, created_at: AT, current_revision: 1 },
      { id: id(44), archived_at: null, created_at: AT, current_revision: 1 },
    ],
    ruleVersions: [
      ruleVersion(id(40), afterUhud),
      ruleVersion(id(41), trenchAfterBirth),
      // Archived, so it is gone.
      ruleVersion(id(42), uhudRule),
      // Once named this event, and no longer does.
      ruleVersion(id(43), uhudRule, 1),
      ruleVersion(id(43), elsewhere, 2),
      // A second revision that still names it.
      ruleVersion(id(44), uhudRule, 1),
      ruleVersion(id(44), afterUhud, 2),
    ],
    links: [
      link('timing_rule', id(40), id(90)),
      link('participation', id(30), id(91)),
      link('event', id(TRENCH), id(92)),
      link('timing_rule', id(44), id(93), 2),
      link('timing_rule', id(44), id(94), 1),
    ],
  };

  it('is the current version, its sources, and its readiness', async () => {
    const page = await loadEventEditor(repos(withRules), id(TRENCH));
    expect(page?.data).toMatchObject({
      id: id(TRENCH),
      readiness: 'ready',
      citations: [{ sourceId: id(92) }],
      version: {
        eventId: id(TRENCH),
        title: 'The Battle of the Trench',
        titleAr: 'غزوة الخندق',
        displayClass: 'period',
        placeId: id(60),
      },
    });
  });

  it('restores the story the editor kept only when it started from the current revision', async () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Draft' }] }],
    };
    const copy = (baseRevision: number | null) => ({
      target_type: 'event',
      target_id: id(TRENCH),
      field: 'body',
      doc,
      schema_version: 1,
      base_revision: baseRevision,
      updated_at: AT,
    });
    const page = await loadEventEditor(
      repos({ ...withRules, workingCopies: [copy(1)] }),
      id(TRENCH),
    );
    expect(page?.data?.revision).toBe(1);
    expect(page?.data?.bodyDraft).toEqual({ schemaVersion: 1, doc, baseRevision: 1 });
    const stale = await loadEventEditor(
      repos({ ...withRules, workingCopies: [copy(null)] }),
      id(TRENCH),
    );
    expect(stale?.data?.bodyDraft).toBeNull();
    expect((await loadEventEditor(repos(withRules), id(TRENCH)))?.data?.bodyDraft).toBeNull();
  });

  it('restores a participant\u2019s account only when it started from that participation\u2019s current revision', async () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'His part' }] }],
    };
    const copy = (targetId: string, baseRevision: number | null, field = 'narrative') => ({
      target_type: 'participation',
      target_id: targetId,
      field,
      doc,
      schema_version: 1,
      base_revision: baseRevision,
      updated_at: AT,
    });
    const draftsOf = async (workingCopies: TableRow<'rich_text_working_copies'>[]) => {
      const page = await loadEventEditor(repos({ ...withRules, workingCopies }), id(TRENCH));
      return page?.data?.participations.map((p) => [
        p.participationId,
        p.revision,
        p.narrativeDraft,
      ]);
    };
    expect(await draftsOf([copy(id(30), 1)])).toEqual([
      [id(31), 1, null],
      [id(30), 1, { schemaVersion: 1, doc, baseRevision: 1 }],
    ]);
    // A copy that started from an older revision, or from none, is not offered; nor is another field's.
    expect(await draftsOf([copy(id(30), 2), copy(id(31), null), copy(id(31), 1, 'body')])).toEqual([
      [id(31), 1, null],
      [id(30), 1, null],
    ]);
    // A copy that no longer reads as an account is not offered.
    const broken = { ...copy(id(30), 1), doc: { type: 'doc', content: [{ type: 'heading' }] } };
    expect(await draftsOf([broken])).toEqual([
      [id(31), 1, null],
      [id(30), 1, null],
    ]);
  });

  it('lists the files attached to the current revision and what each file is', async () => {
    const image = (n: number, patch: Partial<TableRow<'assets'>> = {}): TableRow<'assets'> => ({
      id: id(n),
      status: 'verified',
      media_type: 'image/png',
      byte_size: 10,
      original_filename: `file-${String(n)}.png`,
      content_hash: null,
      storage_key: `assets/${id(n)}`,
      created_at: AT,
      ...patch,
    });
    const attach = (n: number, revision: number): TableRow<'event_assets'> => ({
      event_id: id(TRENCH),
      revision,
      asset_id: id(n),
      caption: 'A caption',
      classification: 'map',
      ordering: 0,
    });
    const page = await loadEventEditor(
      repos({
        ...withRules,
        assets: [image(60), image(61, { media_type: 'application/pdf' }), image(62)],
        eventAssets: [attach(60, 1), attach(61, 1), attach(62, 2)],
      }),
      id(TRENCH),
    );
    expect(page?.data?.assets.map((asset) => asset.assetId)).toEqual([id(60), id(61)]);
    expect(page?.data?.assetFiles.map((file) => [file.id, file.mediaType])).toEqual([
      [id(60), 'image/png'],
      [id(61), 'application/pdf'],
    ]);
  });

  it('lists the participants in their order, each with the sources it cites', async () => {
    const page = await loadEventEditor(repos(withRules), id(TRENCH));
    expect(page?.data?.participations.map((p) => [p.participationId, p.citations])).toEqual([
      [id(31), []],
      [id(30), [{ sourceId: id(91) }]],
    ]);
    expect(page?.data?.participations[1]?.version).toMatchObject({
      entityId: id(3),
      roleKey: 'commander',
      headline: 'Fought',
      editorialOrder: 2,
    });
  });

  it('lists the active rules that name it first or second, as of their current revision', async () => {
    const page = await loadEventEditor(repos(withRules), id(TRENCH));
    const rules = [...(page?.data?.rules ?? [])].sort((a, b) => a.ruleId.localeCompare(b.ruleId));
    expect(rules.map((rule) => rule.ruleId)).toEqual([id(40), id(41), id(44)]);
    expect(rules[0]).toEqual({
      ruleId: id(40),
      rule: afterUhud,
      citations: [{ sourceId: id(90) }],
    });
    // The sources of the current revision, not of the one before.
    expect(rules[2]).toEqual({
      ruleId: id(44),
      rule: afterUhud,
      citations: [{ sourceId: id(93) }],
    });
  });

  it('offers its place even when that place is archived, and leaves itself out of the events', async () => {
    const page = await loadEventEditor(repos(withRules), id(TRENCH));
    expect(page?.options.places).toEqual([
      { id: id(61), name: 'Mecca' },
      { id: id(60), name: 'Medina' },
    ]);
    expect(page?.options.events.map((item) => item.id)).not.toContain(id(TRENCH));
  });

  it('is nothing for an event that does not exist, is archived, or is a lifespan', async () => {
    expect(await loadEventEditor(repos(world), id(999))).toBeNull();
    expect(await loadEventEditor(repos(world), id(5))).toBeNull();
    expect(await loadEventEditor(repos(world), id(103))).toBeNull();
  });
});
