import { describe, expect, it } from 'vitest';

import { createPublicContentRepo } from './public-content';
import type { PublishedRelease } from './public-release';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';

const release = { id: 'r-1', number: 1, normalizerVersion: '1' } as PublishedRelease;
const [A, B, EVENT, PART] = [1, 2, 3, 4].map(
  (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
) as [string, string, string, string];

const pinFilters = (type: string, ids: string[]) => [
  ['eq', 'release_id', 'r-1'],
  ['eq', 'item_type', type],
  ['in', 'item_id', ids],
];

describe('public content reads', () => {
  it('read an entity through its pin, with named columns and no readiness or archive column', async () => {
    const { db, queries } = createMockClient(
      respond([{ item_id: A, revision: 2 }]),
      respond([{ id: A, slug: 'ali', entity_type: 'person', lifespan_event_id: EVENT }]),
      respond([{ entity_id: A, revision: 2, display_name: 'Ali' }]),
    );
    const found = await createPublicContentRepo(db).entities(release, [A]);
    expect(found).toEqual([
      {
        id: A,
        slug: 'ali',
        entity_type: 'person',
        lifespan_event_id: EVENT,
        version: { entity_id: A, revision: 2, display_name: 'Ali' },
      },
    ]);
    expect(queries[0]).toEqual(
      expectedQuery(
        'release_items',
        ['select', 'item_id, revision'],
        ...(pinFilters('entity', [A]) as [string, ...unknown[]][]),
        ['limit', 1],
      ),
    );
    expect(queries[1]).toEqual(
      expectedQuery(
        'entities',
        ['select', 'id, slug, entity_type, lifespan_event_id'],
        ['in', 'id', [A]],
        ['limit', 1],
      ),
    );
    expect(queries[2]?.table).toBe('entity_versions');
    expect(queries[2]?.calls.find((call) => call.method === 'or')?.args).toEqual([
      `and(entity_id.eq.${A},revision.eq.2)`,
    ]);
  });

  it('read nothing of an item the release does not pin', async () => {
    const { db, queries } = createMockClient(respond([]));
    expect(await createPublicContentRepo(db).entities(release, [A])).toEqual([]);
    expect(await createPublicContentRepo(db).eventSummaries(release, [A])).toEqual([]);
    expect(await createPublicContentRepo(db).eventDetail(release, A)).toBeNull();
    expect(queries.every((query) => query.table === 'release_items')).toBe(true);
  });

  it('read an event body only for the one event asked for', async () => {
    const { db, queries } = createMockClient(
      respond([{ item_id: EVENT, revision: 4 }]),
      respond([{ event_id: EVENT, revision: 4, title: 'Hijra' }]),
      respond([{ id: EVENT, slug: 'hijra' }]),
    );
    expect(await createPublicContentRepo(db).eventDetail(release, EVENT)).toMatchObject({
      slug: 'hijra',
      title: 'Hijra',
    });
    expect(queries[1]).toEqual(
      expectedQuery(
        'event_versions',
        [
          'select',
          'event_id, revision, title, title_ar, summary, body, body_schema_version, body_refs, kind, display_class, place_id, look',
        ],
        ['eq', 'event_id', EVENT],
        ['eq', 'revision', 4],
        ['limit', 1],
      ),
    );
    expect(queries[2]).toEqual(
      expectedQuery('events', ['select', 'id, slug'], ['eq', 'id', EVENT], ['limit', 1]),
    );
  });

  it('read the files attached to a pinned event revision with their types, in the author’s order', async () => {
    const PDF = '00000000-0000-4000-8000-0000000000f2';
    const PNG = '00000000-0000-4000-8000-0000000000f1';
    const { db, queries } = createMockClient(
      respond([
        { asset_id: PNG, caption: 'The wells', classification: 'place', ordering: 0 },
        { asset_id: PDF, caption: null, classification: null, ordering: 1 },
      ]),
      respond([
        { id: PDF, media_type: 'application/pdf' },
        { id: PNG, media_type: 'image/png' },
      ]),
    );
    expect(await createPublicContentRepo(db).eventAttachments(EVENT, 4)).toEqual([
      { asset_id: PNG, media_type: 'image/png', caption: 'The wells', classification: 'place' },
      { asset_id: PDF, media_type: 'application/pdf', caption: null, classification: null },
    ]);
    expect(queries[0]).toEqual(
      expectedQuery(
        'event_assets',
        ['select', 'asset_id, caption, classification, ordering'],
        ['eq', 'event_id', EVENT],
        ['eq', 'revision', 4],
        ['order', 'ordering'],
        ['order', 'asset_id'],
      ),
    );
    expect(queries[1]?.table).toBe('assets');
  });

  it('list the participations of entities through the release function, in a total order', async () => {
    const { db, rpcs, queries } = createMockClient(respond([]));
    await createPublicContentRepo(db).participations(release, [A, B], EVENT);
    expect(rpcs).toEqual([
      {
        fn: 'tw_released_participations',
        args: { p_release_id: 'r-1', p_entity_ids: [A, B], p_event_id: EVENT },
      },
    ]);
    expect(queries).toEqual([]);
    const empty = createMockClient();
    expect(await createPublicContentRepo(empty.db).participations(release, [])).toEqual([]);
    expect(empty.rpcs).toEqual([]);
  });

  it('page participants by the keyset the cursor holds, for one release and event', async () => {
    const row = {
      participation_id: PART,
      revision: 1,
      entity_id: A,
      event_id: EVENT,
      role_key: 'combatant',
      role_label: null,
      headline: 'Fought',
      editorial_order: 2,
      total: 301,
    };
    const { db, rpcs } = createMockClient(respond([row]));
    const page = await createPublicContentRepo(db).participants(release, EVENT, {
      limit: 51,
      exclude: B,
      after: { editorialOrder: 1, entityId: B, participationId: PART },
    });
    expect(rpcs).toEqual([
      {
        fn: 'tw_released_participants',
        args: {
          p_release_id: 'r-1',
          p_event_id: EVENT,
          p_limit: 51,
          p_exclude_entity_id: B,
          p_after_order: 1,
          p_after_entity_id: B,
          p_after_participation_id: PART,
        },
      },
    ]);
    expect(page.total).toBe(301);
    expect(page.items).toHaveLength(1);
    expect(Object.keys(page.items[0] ?? {})).not.toContain('total');
    expect(Object.keys(page.items[0] ?? {})).not.toContain('narrative');
  });

  it('pass the role and the search text of a participants list to the release function', async () => {
    const { db, rpcs } = createMockClient(respond([]));
    await createPublicContentRepo(db).participants(release, EVENT, {
      limit: 21,
      filters: { role: 'combatant', query: 'abu bakr' },
    });
    expect(rpcs[0]?.args).toEqual({
      p_release_id: 'r-1',
      p_event_id: EVENT,
      p_limit: 21,
      p_role_key: 'combatant',
      p_query: 'abu bakr',
    });
  });

  it('count the participations of an event by role and entity type through the release function', async () => {
    const counts = [{ role_key: 'combatant', entity_type: 'person', n: 296, first_order: 0 }];
    const { db, rpcs } = createMockClient(respond(counts));
    const repo = createPublicContentRepo(db);
    expect(await repo.participantCounts(release, EVENT, A)).toEqual(counts);
    expect(rpcs[0]).toEqual({
      fn: 'tw_released_participant_counts',
      args: { p_release_id: 'r-1', p_event_id: EVENT, p_exclude_entity_id: A },
    });
  });

  it('list the events an authored containment rule puts inside an event', async () => {
    const { db, rpcs } = createMockClient(respond([{ event_id: A }, { event_id: B }]));
    expect(await createPublicContentRepo(db).subEventIds(release, EVENT)).toEqual([A, B]);
    expect(rpcs).toEqual([
      { fn: 'tw_released_sub_events', args: { p_release_id: 'r-1', p_event_id: EVENT } },
    ]);
  });

  it('read the label and the timing property of roles, and refuse a property it does not know', async () => {
    const { db } = createMockClient(
      respond([{ key: 'martyred', label: 'Martyred', timing_property: 'ends_in_event' }]),
    );
    expect(await createPublicContentRepo(db).roles(['martyred'])).toEqual(
      new Map([['martyred', { label: 'Martyred', timingProperty: 'ends_in_event' }]]),
    );
    const bad = createMockClient(respond([{ key: 'x', label: 'X', timing_property: 'sometimes' }]));
    await expect(createPublicContentRepo(bad.db).roles(['x'])).rejects.toThrow();
  });

  it('leave the cursor arguments out of the first page', async () => {
    const { db, rpcs } = createMockClient(respond([]));
    const page = await createPublicContentRepo(db).participants(release, EVENT, { limit: 51 });
    expect(rpcs[0]?.args).toEqual({ p_release_id: 'r-1', p_event_id: EVENT, p_limit: 51 });
    expect(page).toEqual({ items: [], total: 0 });
  });

  it('read a narrative only at the revision the release pins', async () => {
    const { db, queries } = createMockClient(
      respond([{ item_id: PART, revision: 3 }]),
      respond([{ participation_id: PART, narrative: null }]),
    );
    await createPublicContentRepo(db).narratives(release, [PART]);
    expect(queries[0]?.table).toBe('release_items');
    expect(queries[1]?.calls.find((call) => call.method === 'select')?.args).toEqual([
      'participation_id, revision, narrative, narrative_schema_version, narrative_refs',
    ]);
    expect(queries[1]?.calls.find((call) => call.method === 'or')?.args).toEqual([
      `and(participation_id.eq.${PART},revision.eq.3)`,
    ]);
  });

  it('name the entities with a headline or an account in an event, only at the revisions the release pins', async () => {
    const version = (participation: string, revision: number, entity: string, order: number) => ({
      participation_id: participation,
      revision,
      entity_id: entity,
      editorial_order: order,
    });
    const { db, queries } = createMockClient(
      // Revision 1 of the first part had text; the release pins revision 2, which also does.
      respond([version(PART, 1, A, 5), version(PART, 2, A, 5), version(EVENT, 1, B, 1)]),
      respond([
        { item_id: PART, revision: 2 },
        { item_id: EVENT, revision: 1 },
      ]),
    );
    expect(await createPublicContentRepo(db).participantsWithText(release, EVENT)).toEqual([B, A]);
    expect(queries[0]?.table).toBe('participation_versions');
    expect(queries[0]?.calls.find((call) => call.method === 'select')?.args).toEqual([
      'participation_id, revision, entity_id, editorial_order',
    ]);
    expect(queries[0]?.calls.find((call) => call.method === 'or')?.args).toEqual([
      'headline.not.is.null,narrative.not.is.null',
    ]);
    expect(queries[1]?.table).toBe('release_items');
  });

  it('leave out a part whose text is only in a revision the release does not pin', async () => {
    const { db } = createMockClient(
      respond([{ participation_id: PART, revision: 3, entity_id: A, editorial_order: 0 }]),
      respond([{ item_id: PART, revision: 2 }]),
    );
    expect(await createPublicContentRepo(db).participantsWithText(release, EVENT)).toEqual([]);
  });

  it('read the sources of a target at its pinned revision, and only released sources', async () => {
    const { db, queries } = createMockClient(
      respond([{ source_id: A, target_type: 'event', target_id: EVENT }]),
      respond([{ item_id: A, revision: 1 }]),
      respond([{ source_id: A, kind: 'book', title: 'Sira' }]),
    );
    const found = await createPublicContentRepo(db).sourcesOf(release, [
      { type: 'event', id: EVENT, revision: 4 },
    ]);
    expect(found.get(`event:${EVENT}`)).toEqual([{ source_id: A, kind: 'book', title: 'Sira' }]);
    expect(queries[0]?.calls.find((call) => call.method === 'or')?.args).toEqual([
      `and(target_type.eq.event,target_id.eq.${EVENT},target_revision.eq.4)`,
    ]);
    expect(queries[1]?.table).toBe('release_items');
  });

  it('read a date rule only at the revision the release pins, found first by id alone', async () => {
    const rule = {
      rule_id: PART,
      revision: 3,
      kind: 'occurrence_window',
      event_a_id: EVENT,
      event_a_endpoint: null,
      source_precision: 'month',
      normalization_state: 'normalized',
      original_text: null,
      definition: {},
    };
    const { db, queries } = createMockClient(
      respond([
        { rule_id: PART, revision: 1 },
        { rule_id: PART, revision: 2 },
        { rule_id: PART, revision: 3 },
      ]),
      respond([{ item_id: PART, revision: 3 }]),
      respond([rule, { ...rule, rule_id: B, event_a_id: A }]),
    );
    const found = await createPublicContentRepo(db).dateRules(release, [EVENT, EVENT]);
    // A revision of the rule may have moved it to another event; only the events asked for count.
    expect(found).toEqual([rule]);
    expect(queries[0]).toEqual(
      expectedQuery(
        'timing_rule_versions',
        ['select', 'rule_id, revision'],
        ['in', 'kind', ['occurrence_window', 'endpoint_window']],
        ['in', 'event_a_id', [EVENT]],
        ['order', 'rule_id'],
        ['order', 'revision'],
        ['range', 0, 999],
      ),
    );
    expect(queries[1]?.table).toBe('release_items');
    expect(
      queries[1]?.calls.find((call) => call.method === 'eq' && call.args[0] === 'item_type')?.args,
    ).toEqual(['item_type', 'timing_rule']);
    expect(queries[2]?.calls.find((call) => call.method === 'select')?.args[0]).toContain(
      'source_precision, normalization_state, original_text, definition',
    );
    expect(queries[2]?.calls.find((call) => call.method === 'or')?.args).toEqual([
      `and(rule_id.eq.${PART},revision.eq.3)`,
    ]);
  });

  it('read no date rule for no events', async () => {
    const { db, queries } = createMockClient();
    expect(await createPublicContentRepo(db).dateRules(release, [])).toEqual([]);
    expect(queries).toEqual([]);
  });

  it('list the period events through the release function', async () => {
    const { db, rpcs } = createMockClient(respond([{ event_id: A, revision: 1 }]));
    expect(await createPublicContentRepo(db).eventIdsOfClass(release, 'period')).toEqual([A]);
    expect(rpcs).toEqual([
      { fn: 'tw_released_events', args: { p_release_id: 'r-1', p_display_class: 'period' } },
    ]);
  });

  it('read when each event was created, by id, with no body and no pin', async () => {
    const { db, queries } = createMockClient(
      respond([{ id: A, created_at: '2026-12-01T10:00:00.5+00:00' }]),
    );
    const created = await createPublicContentRepo(db).eventCreation([A, A]);
    expect(created).toEqual(new Map([[A, '2026-12-01T10:00:00.5+00:00']]));
    expect(queries).toEqual([
      expectedQuery('events', ['select', 'id, created_at'], ['in', 'id', [A]], ['limit', 1]),
    ]);
  });

  it('find the reading paths of a perspective through the release pins of paths', async () => {
    const { db, queries } = createMockClient(
      respond([{ item_id: PART, revision: 2 }]),
      respond([
        {
          path_id: PART,
          revision: 2,
          title: 'The life of Ali',
          perspective_entity_id: A,
          summary: null,
        },
      ]),
      respond([{ item_id: B, position: 0, event_id: EVENT, endpoint: null }]),
    );
    const paths = await createPublicContentRepo(db).pathsOfPerspective(release, A);
    expect(paths).toEqual([
      {
        path_id: PART,
        title: 'The life of Ali',
        summary: null,
        perspective_entity_id: A,
        items: [{ item_id: B, position: 0, event_id: EVENT, endpoint: null }],
      },
    ]);
    expect(queries[0]?.calls).toContainEqual({ method: 'eq', args: ['release_id', 'r-1'] });
    expect(queries[1]?.calls).toContainEqual({ method: 'eq', args: ['perspective_entity_id', A] });
    expect(queries[2]?.calls).toContainEqual({ method: 'eq', args: ['revision', 2] });
  });
});

describe('the lists of the home page', () => {
  it('lists every entity the release pins, each with its version', async () => {
    const { db, queries } = createMockClient(
      respond([
        { item_id: A, revision: 2 },
        { item_id: B, revision: 1 },
      ]),
      respond([
        { id: A, slug: 'ali', entity_type: 'person', lifespan_event_id: EVENT },
        { id: B, slug: 'umayyads', entity_type: 'polity', lifespan_event_id: EVENT },
      ]),
      respond([
        { entity_id: A, revision: 2, display_name: 'Ali' },
        { entity_id: B, revision: 1, display_name: 'Umayyads' },
      ]),
    );
    const found = await createPublicContentRepo(db).releasedEntities(release);
    expect(found.map((entity) => [entity.id, entity.version.display_name])).toEqual([
      [A, 'Ali'],
      [B, 'Umayyads'],
    ]);
    expect(queries[0]?.table).toBe('release_items');
    expect(queries[0]?.calls).toContainEqual({ method: 'eq', args: ['item_type', 'entity'] });
    expect(queries[2]?.calls.find((call) => call.method === 'or')?.args).toEqual([
      `and(entity_id.eq.${A},revision.eq.2),and(entity_id.eq.${B},revision.eq.1)`,
    ]);
  });

  it('lists every reading path of the release with its items, whatever its perspective', async () => {
    const { db, queries } = createMockClient(
      respond([{ item_id: PART, revision: 2 }]),
      respond([
        { path_id: PART, revision: 2, title: 'From Mecca to Medina', perspective_entity_id: null },
      ]),
      respond([{ item_id: B, position: 0, event_id: EVENT, endpoint: null }]),
    );
    const paths = await createPublicContentRepo(db).releasedPaths(release);
    expect(paths).toEqual([
      {
        path_id: PART,
        title: 'From Mecca to Medina',
        perspective_entity_id: null,
        items: [{ item_id: B, position: 0, event_id: EVENT, endpoint: null }],
      },
    ]);
    expect(queries[1]?.calls.some((call) => call.args[0] === 'perspective_entity_id')).toBe(false);
  });

  it('reads one reading path through its own pin, with each step’s perspective and note', async () => {
    const step = {
      item_id: B,
      position: 0,
      event_id: EVENT,
      endpoint: 'start',
      perspective_entity_id: A,
      narrative: null,
      narrative_schema_version: null,
      narrative_refs: null,
    };
    const { db, queries } = createMockClient(
      respond([{ item_id: PART, revision: 2 }]),
      respond([
        {
          path_id: PART,
          revision: 2,
          title: 'The road',
          summary: null,
          perspective_entity_id: null,
        },
      ]),
      respond([step]),
    );
    expect(await createPublicContentRepo(db).releasedPath(release, PART)).toEqual({
      path_id: PART,
      title: 'The road',
      summary: null,
      perspective_entity_id: null,
      items: [step],
    });
    expect(queries[0]?.calls).toContainEqual({ method: 'in', args: ['item_id', [PART]] });
    expect(queries[2]?.calls.find((call) => call.method === 'select')?.args[0]).toContain(
      'perspective_entity_id, narrative, narrative_schema_version, narrative_refs',
    );
  });

  it('knows no reading path the release does not pin', async () => {
    const { db, queries } = createMockClient(respond([]));
    expect(await createPublicContentRepo(db).releasedPath(release, PART)).toBeNull();
    expect(queries).toHaveLength(1);
  });

  it('finds whose life an event is the lifespan of, among the entities the release pins', async () => {
    const { db, queries } = createMockClient(
      respond([{ id: A }]),
      respond([{ item_id: A, revision: 2 }]),
      respond([{ id: A, slug: 'ali', entity_type: 'person', lifespan_event_id: EVENT }]),
      respond([{ entity_id: A, revision: 2, display_name: 'Ali' }]),
    );
    const owners = await createPublicContentRepo(db).lifespanOwners(release, [EVENT, EVENT]);
    expect(owners.map((owner) => [owner.id, owner.version.display_name])).toEqual([[A, 'Ali']]);
    expect(queries[0]?.calls).toContainEqual({
      method: 'in',
      args: ['lifespan_event_id', [EVENT]],
    });
    expect(queries[1]?.calls).toContainEqual({ method: 'in', args: ['item_id', [A]] });
  });

  it('lists the featured comparisons the release pins, at their pinned revisions', async () => {
    const row = {
      featured_comparison_id: PART,
      revision: 3,
      title: 'The four caliphs',
      entity_ids: [A, B],
      mode: 'lanes',
      display_calendars: ['ce', 'hijri'],
      view_window: '[-1000,2000)',
    };
    const { db, queries } = createMockClient(
      respond([{ item_id: PART, revision: 3 }]),
      respond([row]),
    );
    expect(await createPublicContentRepo(db).featuredComparisons(release)).toEqual([
      {
        featured_comparison_id: PART,
        title: 'The four caliphs',
        entity_ids: [A, B],
        mode: 'lanes',
        display_calendars: ['ce', 'hijri'],
        view_window: { lower: '-1000', lowerInclusive: true, upper: '2000', upperInclusive: false },
      },
    ]);
    expect(queries[0]?.calls).toContainEqual({
      method: 'eq',
      args: ['item_type', 'featured_comparison'],
    });
    expect(queries[1]?.table).toBe('featured_comparison_versions');
    expect(queries[1]?.calls.find((call) => call.method === 'or')?.args).toEqual([
      `and(featured_comparison_id.eq.${PART},revision.eq.3)`,
    ]);
  });

  it('leaves the window of a featured comparison without one empty', async () => {
    const { db } = createMockClient(
      respond([{ item_id: PART, revision: 1 }]),
      respond([
        {
          featured_comparison_id: PART,
          revision: 1,
          title: 'T',
          entity_ids: [A],
          mode: 'lanes',
          display_calendars: ['hijri', 'ce'],
          view_window: null,
        },
      ]),
    );
    const [weave] = await createPublicContentRepo(db).featuredComparisons(release);
    expect(weave?.view_window).toBeNull();
  });

  it('read nothing when the release pins none', async () => {
    const { db } = createMockClient(respond([]), respond([]), respond([]), respond([]));
    const repo = createPublicContentRepo(db);
    expect(await repo.releasedEntities(release)).toEqual([]);
    expect(await repo.releasedPaths(release)).toEqual([]);
    expect(await repo.featuredComparisons(release)).toEqual([]);
  });
});

describe('every public content query', () => {
  it('names its columns, and starts from the release pins or a release function', async () => {
    const { db, queries, rpcs } = createMockClient(
      respond([{ item_id: A, revision: 1 }]),
      respond([{ id: A, slug: 's', entity_type: 'person', lifespan_event_id: EVENT }]),
    );
    const repo = createPublicContentRepo(db);
    await repo.entities(release, [A]);
    await repo.eventSummaries(release, [A]);
    await repo.places(release, [A]);
    await repo.sources(release, [A]);
    await repo.roles(['combatant']);
    await repo.participations(release, [A]);
    await repo.pathsOfPerspective(release, A);

    const forbidden = /\*|readiness|archived_at|redirect_to|workspace|working_cop/;
    for (const query of queries) {
      const select = query.calls.find((call) => call.method === 'select');
      expect(select?.args[0], query.table).toEqual(expect.any(String));
      expect(String(select?.args[0]), query.table).not.toMatch(forbidden);
    }
    const allowed = new Set([
      'release_items',
      'entities',
      'entity_versions',
      'event_versions',
      'place_versions',
      'source_versions',
      'roles',
      'reading_path_versions',
    ]);
    expect(queries.every((query) => allowed.has(query.table))).toBe(true);
    expect(rpcs.every((rpc) => (rpc.args as { p_release_id: string }).p_release_id === 'r-1')).toBe(
      true,
    );
  });
});

describe('the passages of a release', () => {
  const passage = {
    passage_id: A,
    revision: 3,
    slug: 'trench',
    kind: 'quran',
    surah: 33,
    first_ayah: 9,
    last_ayah: 10,
    collection_key: null,
    hadith_number: null,
    arabic: 'x',
    transliteration: null,
    translation: 'y',
    source_id: null,
    era_key: null,
  };

  it('are listed through the release function, narrowed by what the page asks for', async () => {
    const { db, rpcs, queries } = createMockClient(respond([passage]), respond([]));
    const repo = createPublicContentRepo(db);
    expect(await repo.releasedPassages(release, { kind: 'quran', surah: 33 })).toEqual([passage]);
    await repo.releasedPassages(release, { ids: [A, B], collectionKey: 'bukhari' });
    expect(rpcs).toEqual([
      { fn: 'tw_released_passages', args: { p_release_id: 'r-1', p_kind: 'quran', p_surah: 33 } },
      {
        fn: 'tw_released_passages',
        args: { p_release_id: 'r-1', p_passage_ids: [A, B], p_collection_key: 'bukhari' },
      },
    ]);
    expect(queries).toEqual([]);
  });

  it('read nothing for no ids', async () => {
    const { db, rpcs } = createMockClient();
    const repo = createPublicContentRepo(db);
    expect(await repo.releasedPassages(release, { ids: [] })).toEqual([]);
    expect(await repo.passageLinks(release, { eventIds: [] })).toEqual([]);
    expect(rpcs).toEqual([]);
  });

  it('list the events of passages, or the passages of events, through the release function', async () => {
    const link = { passage_id: A, event_id: EVENT, relation: 'revealed_during', note: null };
    const { db, rpcs } = createMockClient(respond([link]), respond([link]));
    const repo = createPublicContentRepo(db);
    expect(await repo.passageLinks(release, { passageIds: [A] })).toEqual([link]);
    expect(await repo.passageLinks(release, { eventIds: [EVENT] })).toEqual([link]);
    expect(rpcs).toEqual([
      { fn: 'tw_released_passage_links', args: { p_release_id: 'r-1', p_passage_ids: [A] } },
      { fn: 'tw_released_passage_links', args: { p_release_id: 'r-1', p_event_ids: [EVENT] } },
    ]);
  });

  it('count the Quran passages of each surah', async () => {
    const { db, rpcs } = createMockClient(
      respond([
        { surah: 2, n: 4 },
        { surah: 33, n: 1 },
      ]),
    );
    expect(await createPublicContentRepo(db).surahCounts(release)).toEqual(
      new Map([
        [2, 4],
        [33, 1],
      ]),
    );
    expect(rpcs).toEqual([{ fn: 'tw_released_surah_counts', args: { p_release_id: 'r-1' } }]);
  });

  it('read the note of one pinned revision, and only the columns of the note', async () => {
    const stored = { note: null, note_schema_version: null, note_refs: null };
    const { db, queries } = createMockClient(respond(stored));
    expect(await createPublicContentRepo(db).passageNote(A, 3)).toEqual(stored);
    expect(queries).toEqual([
      expectedQuery(
        'passage_versions',
        ['select', 'note, note_schema_version, note_refs'],
        ['eq', 'passage_id', A],
        ['eq', 'revision', 3],
        ['maybeSingle'],
      ),
    ]);
  });

  it('read the names of hadith collections', async () => {
    const { db, queries } = createMockClient(
      respond([{ key: 'bukhari', name_en: 'Bukhari', name_ar: null }]),
    );
    expect(await createPublicContentRepo(db).hadithCollections(['bukhari', 'bukhari'])).toEqual([
      { key: 'bukhari', name_en: 'Bukhari', name_ar: null },
    ]);
    expect(queries).toEqual([
      expectedQuery(
        'hadith_collections',
        ['select', 'key, name_en, name_ar'],
        ['in', 'key', ['bukhari']],
        ['limit', 1],
      ),
    ]);
  });
});

describe('the search documents of a release', () => {
  const row = (id: string, label: string, name: string, body = '') => ({
    target_type: 'entity',
    target_id: id,
    label,
    name_search: name,
    body_search: body,
  });
  const columns = ['select', 'target_type, target_id, label, name_search, body_search'] as const;

  it('reads the ones named by every word, then the ones with every word in names or text', async () => {
    const { db, queries } = createMockClient(
      respond([
        row(A, 'Abu Bakr', 'abu al-siddiq'),
        { target_type: 'unknown', target_id: B, label: 'x', name_search: 'x', body_search: '' },
      ]),
      respond([row(A, 'Abu Bakr', 'abu al-siddiq'), row(B, 'Umar', 'umar', 'abu al-siddiq')]),
    );
    const found = await createPublicContentRepo(db).searchDocuments(release, ['abu', 'al-siddiq']);
    expect(found).toEqual([
      { type: 'entity', id: A, label: 'Abu Bakr', nameSearch: 'abu al-siddiq', bodySearch: '' },
      {
        type: 'entity',
        id: B,
        label: 'Umar',
        nameSearch: 'umar',
        bodySearch: 'abu al-siddiq',
      },
    ]);
    expect(queries).toEqual([
      expectedQuery(
        'release_search_documents',
        columns,
        ['eq', 'release_id', 'r-1'],
        ['in', 'target_type', ['entity', 'event', 'place', 'reading_path', 'passage']],
        ['ilike', 'name_search', '%abu%'],
        ['ilike', 'name_search', '%al-siddiq%'],
        ['order', 'label'],
        ['order', 'target_id'],
        ['limit', 300],
      ),
      expectedQuery(
        'release_search_documents',
        columns,
        ['eq', 'release_id', 'r-1'],
        ['in', 'target_type', ['entity', 'event', 'place', 'reading_path', 'passage']],
        ['or', 'name_search.ilike.%abu%,body_search.ilike.%abu%'],
        ['or', 'name_search.ilike.%al-siddiq%,body_search.ilike.%al-siddiq%'],
        ['order', 'label'],
        ['order', 'target_id'],
        ['limit', 300],
      ),
    ]);
  });

  it('reads nothing for no words', async () => {
    const { db, queries } = createMockClient();
    expect(await createPublicContentRepo(db).searchDocuments(release, [])).toEqual([]);
    expect(queries).toEqual([]);
  });
});
