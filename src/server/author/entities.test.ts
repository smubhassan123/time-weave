import { describe, expect, it } from 'vitest';

import type { TableRow } from '@/server/repo';
import { RepoError } from '@/server/repo';
import { normalizeProductRule } from '@/shared/model';
import type { TimingRule } from '@/shared/model';

import {
  entityVersionOfRow,
  listArchivedEntitiesFrom,
  listEntitiesFrom,
  loadEntityEditor,
} from './entities';
import type { EntityPageRepos } from './entities';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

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
    created_at: '2026-01-01T00:00:00Z',
    ...patch,
  };
}

function versionRow(
  n: number,
  displayName: string,
  patch: Partial<TableRow<'entity_versions'>> = {},
): TableRow<'entity_versions'> {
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
    created_at: '2026-01-01T00:00:00Z',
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
    created_at: '2026-01-01T00:00:00Z',
  };
}

const ageOf = (lifespanId: string, years: number): TimingRule =>
  normalizeProductRule({
    kind: 'calendar_years_after',
    from: { eventId: lifespanId, endpoint: 'start' },
    to: { eventId: lifespanId, endpoint: 'end' },
    years,
    calendar: 'hijri',
    form: 'age',
  });

interface World {
  entities: TableRow<'entities'>[];
  versions: TableRow<'entity_versions'>[];
  /** Active rules and every revision of each, any order. */
  rules: TableRow<'timing_rules'>[];
  ruleVersions: TableRow<'timing_rule_versions'>[];
  links: TableRow<'source_links'>[];
  workingCopies: TableRow<'rich_text_working_copies'>[];
}

function repos(world: Partial<World>): EntityPageRepos {
  const {
    entities = [],
    versions = [],
    rules = [],
    ruleVersions = [],
    links = [],
    workingCopies = [],
  } = world;
  return {
    assets: { getMany: () => Promise.resolve([]) },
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
    entities: {
      list: (options) =>
        Promise.resolve(
          entities.filter((row) => options?.includeArchived === true || row.archived_at === null),
        ),
      getCurrentMany: (ids) =>
        Promise.resolve(
          ids.flatMap((entityId) => {
            const all = versions.filter((version) => version.entity_id === entityId);
            const best = all.sort((a, b) => b.revision - a.revision)[0];
            return best === undefined ? [] : [best];
          }),
        ),
    },
    timingRules: {
      list: () => Promise.resolve(rules.filter((row) => row.archived_at === null)),
      listVersionsReferencingEvent: (eventId) =>
        Promise.resolve(
          ruleVersions.filter(
            (version) => version.event_a_id === eventId || version.event_b_id === eventId,
          ),
        ),
    },
    sources: {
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

describe('listEntitiesFrom', () => {
  it('lists the entities that are not archived, by name without diacritics', async () => {
    const list = await listEntitiesFrom(
      repos({
        entities: [
          entityRow(1),
          entityRow(2, { readiness: 'ready', entity_type: 'group' }),
          entityRow(3, { archived_at: '2026-02-01T00:00:00Z' }),
          entityRow(4),
        ],
        versions: [
          versionRow(1, 'ʿUmar'),
          versionRow(2, 'Banu Hashim'),
          versionRow(3, 'Gone'),
          versionRow(4, 'Abū Bakr'),
        ],
      }),
    );
    expect(list).toEqual([
      { id: id(4), entityType: 'person', readiness: 'draft', displayName: 'Abū Bakr' },
      { id: id(2), entityType: 'group', readiness: 'ready', displayName: 'Banu Hashim' },
      { id: id(1), entityType: 'person', readiness: 'draft', displayName: 'ʿUmar' },
    ]);
  });

  it('says so when an entity has no version, rather than listing half of it', async () => {
    await expect(
      listEntitiesFrom(repos({ entities: [entityRow(1)], versions: [] })),
    ).rejects.toBeInstanceOf(RepoError);
  });
});

describe('listArchivedEntitiesFrom', () => {
  it('lists only the archived entities, by name', async () => {
    const archivedAt = '2026-02-01T00:00:00Z';
    const list = await listArchivedEntitiesFrom(
      repos({
        entities: [
          entityRow(1),
          entityRow(2, { archived_at: archivedAt }),
          entityRow(3, { archived_at: archivedAt }),
        ],
        versions: [versionRow(1, 'Umar'), versionRow(2, 'Zayd'), versionRow(3, 'Bilal')],
      }),
    );
    expect(list.map((item) => item.displayName)).toEqual(['Bilal', 'Zayd']);
  });
});

describe('entityVersionOfRow', () => {
  it('reads a stored version into the model, with its rich text', () => {
    const doc = { type: 'doc', content: [{ type: 'paragraph' }] };
    expect(
      entityVersionOfRow(
        versionRow(1, 'Abu Bakr', {
          about: doc,
          about_schema_version: 1,
          honorific_key: 'companion',
          avatar_key: 'star-ten',
          aliases: ['al-ʿAtīq'],
          summary: 'A merchant.',
        }),
      ),
    ).toMatchObject({
      entityId: id(1),
      displayName: 'Abu Bakr',
      aliases: ['al-ʿAtīq'],
      summary: 'A merchant.',
      honorificKey: 'companion',
      avatarKey: 'star-ten',
      about: { schemaVersion: 1, doc },
    });
  });

  it('refuses a names payload that is not the conventions’ shape', () => {
    expect(() => entityVersionOfRow(versionRow(1, 'X', { names: { version: 1 } }))).toThrow();
  });
});

describe('loadEntityEditor', () => {
  const lifespan = id(101);
  const base: Partial<World> = {
    entities: [entityRow(1, { readiness: 'ready' }), entityRow(2)],
    versions: [
      versionRow(1, 'Abu Bakr', { revision: 1 }),
      versionRow(1, 'Abu Bakr', { revision: 2, summary: 'Second.' }),
      versionRow(2, 'Abu Hurayra', { aliases: ['Abd al-Rahman'] }),
    ],
  };

  it('is null for an entity that does not exist, or is archived', async () => {
    expect(await loadEntityEditor(repos(base), id(99))).toBeNull();
    expect(
      await loadEntityEditor(
        repos({ ...base, entities: [entityRow(1, { archived_at: '2026-02-01T00:00:00Z' })] }),
        id(1),
      ),
    ).toBeNull();
  });

  it('loads the current version, the readiness, the lifespan event, and the sources it cites', async () => {
    const data = await loadEntityEditor(
      repos({
        ...base,
        links: [
          {
            source_id: id(500),
            target_type: 'entity',
            target_id: id(1),
            target_revision: 2,
            locator: null,
            created_at: '',
          },
          {
            source_id: id(501),
            target_type: 'entity',
            target_id: id(1),
            target_revision: 1,
            locator: null,
            created_at: '',
          },
        ],
      }),
      id(1),
    );
    expect(data).toMatchObject({
      id: id(1),
      entityType: 'person',
      readiness: 'ready',
      lifespanEventId: lifespan,
      version: { displayName: 'Abu Bakr', summary: 'Second.' },
      citations: [{ sourceId: id(500) }],
      rules: [],
    });
  });

  it('lists the other entities, with their names, for the duplicate warning', async () => {
    const data = await loadEntityEditor(repos(base), id(1));
    expect(data?.others).toEqual([
      {
        id: id(2),
        entityType: 'person',
        readiness: 'draft',
        displayName: 'Abu Hurayra',
        aliases: ['Abd al-Rahman'],
        names: { version: 1, english: 'Abu Hurayra' },
        summary: null,
        honorificKey: null,
        imageryPolicy: 'default',
      },
    ]);
  });

  describe('the About the editor kept', () => {
    const storyDoc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Draft' }] }],
    };
    const copy = (patch: Partial<TableRow<'rich_text_working_copies'>> = {}) => ({
      target_type: 'entity',
      target_id: id(1),
      field: 'about',
      doc: storyDoc,
      schema_version: 1,
      base_revision: 2,
      updated_at: '2026-01-02T00:00:00Z',
      ...patch,
    });

    it('is restored when it was started from the current revision', async () => {
      const data = await loadEntityEditor(repos({ ...base, workingCopies: [copy()] }), id(1));
      expect(data?.revision).toBe(2);
      expect(data?.aboutDraft).toEqual({ schemaVersion: 1, doc: storyDoc, baseRevision: 2 });
    });

    it('is left out when there is none, it is from another revision, or it no longer reads', async () => {
      for (const copies of [
        [],
        [copy({ base_revision: 1 })],
        [copy({ base_revision: null })],
        [copy({ doc: { type: 'doc', content: [] } })],
        [copy({ field: 'narrative' })],
        [copy({ field: 'body' })],
      ]) {
        const data = await loadEntityEditor(repos({ ...base, workingCopies: copies }), id(1));
        expect(data?.aboutDraft).toBeNull();
      }
    });
  });

  it('loads the active rules of the lifespan event, at their current revision, with their sources', async () => {
    const ruleId = id(700);
    const archivedId = id(701);
    const otherId = id(702);
    const data = await loadEntityEditor(
      repos({
        ...base,
        rules: [
          { id: ruleId, archived_at: null, created_at: '', current_revision: 1 },
          {
            id: archivedId,
            archived_at: '2026-02-01T00:00:00Z',
            created_at: '',
            current_revision: 1,
          },
          { id: otherId, archived_at: null, created_at: '', current_revision: 1 },
        ],
        ruleVersions: [
          ruleVersion(ruleId, ageOf(lifespan, 60), 1),
          ruleVersion(ruleId, ageOf(lifespan, 63), 2),
          ruleVersion(archivedId, ageOf(lifespan, 10)),
          // Another event's rule that has this lifespan only as its second event: not shown here.
          ruleVersion(
            otherId,
            normalizeProductRule({
              kind: 'at_or_before',
              x: { eventId: id(102), endpoint: 'start' },
              y: { eventId: lifespan, endpoint: 'start' },
            }),
          ),
        ],
        links: [
          {
            source_id: id(600),
            target_type: 'timing_rule',
            target_id: ruleId,
            target_revision: 2,
            locator: null,
            created_at: '',
          },
        ],
      }),
      id(1),
    );
    expect(data?.rules).toEqual([
      {
        ruleId,
        rule: expect.objectContaining({
          kind: 'elapsed_calendar_years',
          definition: { years: 63 },
        }) as TimingRule,
        citations: [{ sourceId: id(600) }],
      },
    ]);
  });

  it('refuses a rule it cannot read rather than hiding it', async () => {
    const ruleId = id(700);
    const broken = { ...ruleVersion(ruleId, ageOf(lifespan, 63)), definition: { years: -1 } };
    await expect(
      loadEntityEditor(
        repos({
          ...base,
          rules: [{ id: ruleId, archived_at: null, created_at: '', current_revision: 1 }],
          ruleVersions: [broken],
        }),
        id(1),
      ),
    ).rejects.toBeInstanceOf(RepoError);
  });
});
