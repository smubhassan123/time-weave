import { describe, expect, it } from 'vitest';

import { checkWorkspace } from '@/server/release';
import { importResponseSchema } from '@/shared/model';
import type { ImportResponse } from '@/shared/model';

import { createImportWorld, importRequest, sequentialIds } from './testing/import-world';
import tidyPeriods from './testing/tidy-periods.json';

import { importFrom } from './index';

const SOURCE = '20000000-0000-4000-8000-000000000001';
const RULE_BIRTH = '30000000-0000-4000-8000-000000000001';
const RULE_ORDER = '30000000-0000-4000-8000-000000000002';

const ali = {
  slug: 'ali',
  entityType: 'person',
  names: { english: 'ʿAlī ibn Abī Ṭālib', ism: 'ʿAlī' },
  sourceIds: [SOURCE],
  about: 'He was **young** at the time.',
};
const sufyanIbnHarb = {
  slug: 'abu-sufyan-ibn-harb',
  entityType: 'person',
  names: { english: 'Abū Sufyān ibn Ḥarb', kunya: 'Abū Sufyān' },
};
const sufyanIbnUmayya = {
  slug: 'abu-sufyan-ibn-umayya',
  entityType: 'person',
  names: { english: 'Abū Sufyān ibn Umayya', kunya: 'Abū Sufyān' },
};

/** A small file with every kind of record: two people who share a kunya, an event, and a rule of each kind. */
function file(overrides: { badr?: Record<string, unknown>; ali?: Record<string, unknown> } = {}) {
  return {
    sources: [{ sourceId: SOURCE, kind: 'book', title: 'Sīrat Rasūl Allāh', author: 'Ibn Isḥāq' }],
    entities: [
      { ...ali, ...overrides.ali },
      sufyanIbnHarb,
      sufyanIbnUmayya,
      { slug: 'quraysh', entityType: 'group', names: { english: 'Quraysh' } },
    ],
    events: [
      {
        slug: 'badr',
        title: 'Battle of Badr',
        kind: 'duration',
        body: 'Led by [[ʿAlī]] against [[Abū Sufyān]].',
        ...overrides.badr,
      },
    ],
    participations: [
      {
        entity: 'ali',
        event: 'badr',
        roleKey: 'combatant',
        narrative: '[[ʿAlī]] fought **bravely**.',
      },
    ],
    rules: [
      {
        ruleId: RULE_BIRTH,
        rule: {
          kind: 'endpoint_date',
          x: { eventId: 'ali-lifespan', endpoint: 'start' },
          date: { calendar: 'gregorian', year: 598, to: { year: 603 } },
        },
        sourceIds: [SOURCE],
      },
      { ruleId: RULE_ORDER, rule: { kind: 'before', x: 'ali-lifespan', y: 'badr' } },
    ],
  };
}

const json = (value: unknown) => importRequest('people.json', 'json', JSON.stringify(value));

function setup() {
  const imported = createImportWorld();
  const run = async (request: ReturnType<typeof importRequest>): Promise<ImportResponse> =>
    importFrom(imported.repos, request, sequentialIds());
  return { ...imported, run };
}

const total = (counts: ImportResponse['added']) => Object.values(counts).reduce((a, b) => a + b, 0);

describe('importing a JSON file', () => {
  it('adds every record as a draft, in one edit, and checks the workspace', async () => {
    const { repos, workspace, world, run } = setup();
    const response = await run(json(file()));

    expect(response).toMatchObject({
      fileName: 'people.json',
      status: 'imported',
      errors: [],
      added: { person: 3, group: 1, event: 1, participation: 1, rule: 2, source: 1, polity: 0 },
    });
    expect((await checkWorkspace(repos)).status).toBe('consistent');
    expect(workspace.applied).toHaveLength(1);

    const entities = workspace.rows('entities');
    expect(entities.map((row) => row.slug).sort()).toEqual([
      'abu-sufyan-ibn-harb',
      'abu-sufyan-ibn-umayya',
      'ali',
      'quraysh',
    ]);
    expect(entities.every((row) => row.readiness === 'draft')).toBe(true);
    expect(
      workspace
        .rows('events')
        .map((row) => [row.slug, row.readiness])
        .sort(),
    ).toContainEqual(['badr', 'draft']);
    // Each entity has its lifespan event, which the rule on `ali-lifespan` points at.
    expect(workspace.rows('events').filter((row) => row.owner_entity_id !== null)).toHaveLength(4);
    expect(world.siteState.current_release_id).toBeNull();
  });

  it('turns Markdown into the stored story, and [[Name]] into a mention only when one entity has the name', async () => {
    const { workspace, run } = setup();
    const response = await run(json(file()));
    const aliId = workspace.rows('entities').find((row) => row.slug === 'ali')?.id;

    const about = workspace.rows('entity_versions').find((row) => row.entity_id === aliId)?.about;
    expect(about).toMatchObject({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'He was ' },
            { type: 'text', text: 'young', marks: [{ type: 'bold' }] },
            { type: 'text', text: ' at the time.' },
          ],
        },
      ],
    });
    const badr = workspace.rows('event_versions').find((row) => row.title === 'Battle of Badr');
    expect(badr?.body).toEqual({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Led by ' },
            { type: 'entityMention', attrs: { entityId: aliId } },
            { type: 'text', text: ' against [[Abū Sufyān]].' },
          ],
        },
      ],
    });
    // The ambiguous name is on the report, linked to where it is fixed.
    expect(response.flagged).toEqual([
      {
        section: 'events',
        row: 1,
        title: 'Battle of Badr',
        column: 'body',
        name: 'Abū Sufyān',
        reason: 'ambiguous',
        target: { type: 'event', id: badr?.event_id },
      },
    ]);
  });

  describe('the about of an entity, and the body it used to be called', () => {
    const aboutOf = (workspace: ReturnType<typeof setup>['workspace']) =>
      workspace.rows('entity_versions').find((row) => row.about !== null)?.about;

    it('reads about without a warning', async () => {
      const { workspace, run } = setup();
      const response = await run(json(file()));
      expect(response.warnings).toEqual([]);
      expect(JSON.stringify(aboutOf(workspace))).toContain('young');
    });

    it('reads body as the about of an entity, once, and says so', async () => {
      const { workspace, run } = setup();
      const response = await run(
        json(file({ ali: { about: undefined, body: 'He was **young** at the time.' } })),
      );
      expect(response.status).toBe('imported');
      expect(response.warnings).toEqual([
        {
          section: 'entities',
          row: 1,
          column: 'body',
          message: expect.stringContaining('now its about') as string,
        },
      ]);
      expect(JSON.stringify(aboutOf(workspace))).toContain('young');
      // The event's body is still a body, and says nothing.
      expect(workspace.rows('event_versions').filter((row) => row.body !== null)).toHaveLength(1);
    });

    it('refuses a record that gives both', async () => {
      const { workspace, run } = setup();
      const response = await run(json(file({ ali: { body: 'Old.' } })));
      expect(response.status).toBe('rejected');
      expect(response.errors).toEqual([
        {
          section: 'entities',
          row: 1,
          column: 'body',
          message: expect.stringContaining('about, not a body') as string,
        },
      ]);
      expect(workspace.applied).toHaveLength(0);
    });

    it('reads an about column of a CSV file', async () => {
      const { workspace, run } = setup();
      const response = await run(
        importRequest(
          'people.csv',
          'csv',
          'slug,entityType,names.english,about\nali,person,Ali,He was **young**.\n',
        ),
      );
      expect(response.status).toBe('imported');
      expect(JSON.stringify(aboutOf(workspace))).toContain('young');
    });
  });

  it('keeps a narrative to bold, italic, and mentions', async () => {
    const { workspace, run } = setup();
    await run(json(file()));
    const narrative = workspace.rows('participation_versions')[0]?.narrative;
    expect(JSON.stringify(narrative)).toContain('"entityMention"');
    expect(JSON.stringify(narrative)).toContain('"bold"');
  });

  it('answers the response schema, and records the rules as the editor would', async () => {
    const { workspace, run } = setup();
    const response = await run(json(file()));
    expect(importResponseSchema.parse(response)).toEqual(response);
    const birth = workspace.rows('timing_rule_versions').find((row) => row.rule_id === RULE_BIRTH);
    expect(birth).toMatchObject({
      kind: 'endpoint_window',
      normalization_state: 'normalized',
      source_calendar: 'gregorian',
      source_precision: 'window',
    });
  });
});

describe('importing a CSV file', () => {
  const people = [
    'slug,entityType,names.english,names.arabic,aliases,summary',
    'abu-bakr,person,Abū Bakr,أبو بكر,al-Ṣiddīq; ʿAtīq,The first caliph',
    'byzantium,polity,Byzantine Empire,,Rome; Byzantium,',
  ].join('\n');

  it('adds the records of one kind, from the columns of that kind', async () => {
    const { workspace, run } = setup();
    const response = await run(importRequest('people.csv', 'csv', people));
    expect(response).toMatchObject({ status: 'imported', added: { person: 1, polity: 1 } });
    const versions = workspace.rows('entity_versions');
    expect(versions.find((row) => row.display_name === 'Abū Bakr')).toMatchObject({
      aliases: ['al-Ṣiddīq', 'ʿAtīq'],
      summary: 'The first caliph',
      names: { version: 1, english: 'Abū Bakr', arabic: 'أبو بكر' },
    });
  });

  it('reads participations that name an entity and an event of the same file or the workspace', async () => {
    const { workspace, run } = setup();
    await run(json({ ...file(), participations: [] }));
    const response = await run(
      importRequest(
        'badr-participants.csv',
        'csv',
        'entity,event,roleKey,headline,editorialOrder\nali,badr,combatant,Opened the duel,3\nquraysh,badr,defeated,,',
      ),
    );
    expect(response).toMatchObject({ status: 'imported', added: { participation: 2 } });
    expect(workspace.rows('participation_versions').map((row) => row.headline)).toContain(
      'Opened the duel',
    );
  });
});

describe('a file with a bad row', () => {
  it('lists each error with its section, row, and column, and writes nothing', async () => {
    const { workspace, run } = setup();
    const bad = file();
    const response = await run(
      json({
        ...bad,
        entities: [
          ...bad.entities,
          { slug: 'x', entityType: 'person', names: { arabic: 'أبو' } },
          {
            slug: 'polity-with-kunya',
            entityType: 'polity',
            names: { english: 'P', kunya: 'Abū' },
          },
        ],
        participations: [{ entity: 'ali', event: 'nowhere', roleKey: 'no-such-role-key' }],
        rules: [{ ruleId: RULE_BIRTH, rule: { kind: 'before', x: 'ali-lifespan', y: 'nowhere' } }],
        events: [{ slug: 'Not A Slug', title: 'T' }],
      }),
    );

    expect(response.status).toBe('rejected');
    expect(total(response.added)).toBe(0);
    expect(response.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ section: 'events', row: 1, column: 'slug' }),
      ]),
    );
    expect(workspace.applied).toEqual([]);
    expect(workspace.rows('entities')).toEqual([]);
    expect(workspace.rows('sources')).toEqual([]);
  });

  it('reports row errors found when the file is matched against the workspace', async () => {
    const { workspace, run } = setup();
    const bad = file();
    const response = await run(
      json({
        entities: [
          { slug: 'x', entityType: 'person', names: { arabic: 'أبو' } },
          { slug: 'p', entityType: 'polity', names: { english: 'P', kunya: 'Abū' } },
          {
            slug: 'g',
            entityType: 'group',
            names: { english: 'G' },
            isOngoing: true,
            sourceIds: [SOURCE],
          },
        ],
        events: bad.events,
        participations: [{ entity: 'ali', event: 'badr', roleKey: 'no-such-role-key' }],
        rules: [{ ruleId: RULE_BIRTH, rule: { kind: 'before', x: 'g-lifespan', y: 'nowhere' } }],
      }),
    );
    expect(response.status).toBe('rejected');
    expect(
      response.errors.map(
        ({ section, row, column }) => `${String(section)}:${String(row)}:${String(column)}`,
      ),
    ).toEqual([
      'entities:1:names.english',
      'entities:2:names.kunya',
      'entities:3:sourceIds',
      'participations:1:entity',
      'rules:1:rule',
    ]);
    expect(workspace.applied).toEqual([]);
  });

  it('reports a person who is ongoing, and a convention the model does not check', async () => {
    const { workspace, run } = setup();
    const response = await run(
      json({
        entities: [
          {
            slug: 'x',
            entityType: 'person',
            names: { english: 'X' },
            isOngoing: true,
            honorificKey: 'the-prophet',
            imageryPolicy: 'allowed',
          },
        ],
      }),
    );
    expect(response.status).toBe('rejected');
    expect(response.errors.map(({ column }) => column)).toEqual(['imageryPolicy', 'isOngoing']);
    expect(workspace.applied).toEqual([]);
  });

  it('puts a refusal by the workspace back on the rows that made the refused records', async () => {
    const { workspace, repos } = setup();
    const quraysh = { slug: 'quraysh', entityType: 'group', names: { english: 'Quraysh' } };
    const first = await importFrom(repos, json({ entities: [quraysh] }), sequentialIds());
    expect(first.status).toBe('imported');
    const before = workspace.applied.length;

    // A reader that has not yet seen Quraysh, as when someone else imports it in between.
    const stale = {
      ...repos,
      entities: { ...repos.entities, list: () => Promise.resolve([]) },
      events: { ...repos.events, list: () => Promise.resolve([]) },
    } as typeof repos;
    const laterIds = sequentialIds();
    for (let used = 0; used < 10; used += 1) {
      laterIds();
    }
    const second = await importFrom(
      stale,
      json({
        entities: [{ slug: 'fresh', entityType: 'group', names: { english: 'Fresh' } }, quraysh],
      }),
      laterIds,
    );

    expect(second.status).toBe('rejected');
    expect(second.errors).not.toHaveLength(0);
    // Only Quraysh is refused, so only its row is named: not Fresh, and not the file.
    expect(second.errors.map(({ section, row }) => `${String(section)}:${String(row)}`)).toEqual(
      second.errors.map(() => 'entities:2'),
    );
    expect(total(second.added)).toBe(0);
    expect(second.editId).toBeNull();
    expect(workspace.applied).toHaveLength(before);
  });

  it('reports a CSV row by its row in the sheet, with the header as row 1', async () => {
    const { run } = setup();
    const response = await run(
      importRequest(
        'people.csv',
        'csv',
        'slug,entityType,names.english\nok,person,Ok\n\nbad,person,\n',
      ),
    );
    expect(response.errors).toEqual([
      expect.objectContaining({ section: 'entities', row: 4, column: 'names.english' }),
    ]);
  });

  it.each([
    ['json', '{ not json', 'is not valid JSON'],
    ['json', '[]', 'one object'],
    ['json', '{"people":[]}', 'no column or field named “people”'],
    ['json', '{}', 'no records'],
    ['csv', 'a,b\n1,2', 'does not say what the records are'],
    ['csv', 'slug,entityType,colour\nx,person,red', 'no column or field named “colour”'],
  ] as const)('says what is wrong with a file that is %s: %s', async (format, text, message) => {
    const { workspace, run } = setup();
    const response = await run(importRequest('f', format, text));
    expect(response.status).toBe('rejected');
    expect(response.errors[0]?.message).toContain(message);
    expect(workspace.applied).toEqual([]);
  });

  it('refuses a row with no id for a record that has no other key', async () => {
    const { run } = setup();
    const response = await run(
      importRequest(
        'rules.csv',
        'csv',
        'ruleId,rule\n,"{""kind"":""before"",""x"":""a"",""y"":""b""}"',
      ),
    );
    expect(response.errors[0]).toMatchObject({ section: 'rules', row: 2, column: 'ruleId' });
  });
});

describe('importing the same file again', () => {
  it('changes nothing, and writes no edit', async () => {
    const { workspace, run } = setup();
    await run(json(file()));
    const rowsBefore = JSON.stringify(workspace.rows('entity_versions'));
    const second = await run(json(file()));

    expect(second).toMatchObject({
      status: 'unchanged',
      editId: null,
      added: { person: 0, event: 0, rule: 0 },
      unchanged: { person: 3, group: 1, event: 1, participation: 1, rule: 2, source: 1 },
    });
    expect(workspace.applied).toHaveLength(1);
    expect(JSON.stringify(workspace.rows('entity_versions'))).toBe(rowsBefore);
    // The name that stays plain text is still reported, so it is not forgotten.
    expect(second.flagged).toHaveLength(1);
  });
});

describe('importing an updated file', () => {
  it('writes a new version of each record that changed, and leaves the rest and their readiness alone', async () => {
    const { workspace, world, run } = setup();
    await run(json(file()));
    const aliId = workspace.rows('entities').find((row) => row.slug === 'ali')?.id as string;
    // The author marks Badr ready between the two imports.
    const badrId = workspace.rows('events').find((row) => row.slug === 'badr')?.id as string;
    world.update('events', badrId, { readiness: 'ready' });

    const response = await run(
      json(
        file({
          badr: { title: 'The Battle of Badr', summary: 'In Ramaḍān' },
          ali: { summary: 'The cousin of the Prophet' },
        }),
      ),
    );

    expect(response).toMatchObject({
      status: 'imported',
      added: { person: 0, event: 0 },
      updated: { person: 1, event: 1 },
      unchanged: { person: 2, group: 1, participation: 1, rule: 2, source: 1 },
    });
    expect(workspace.applied).toHaveLength(2);
    const revisions = (table: string, key: string, id: string) =>
      workspace
        .rows(table as 'entity_versions')
        .filter((row) => row[key] === id)
        .map((row) => row.revision);
    expect(revisions('entity_versions', 'entity_id', aliId)).toEqual([1, 2]);
    expect(revisions('event_versions', 'event_id', badrId)).toEqual([1, 2]);
    expect(workspace.rows('events').find((row) => row.id === badrId)?.readiness).toBe('ready');
    expect(
      workspace
        .rows('entity_versions')
        .filter((row) => row.entity_id !== aliId)
        .every((row) => row.revision === 1),
    ).toBe(true);
    // No second event or entity: the slug matched the record, not a new one.
    expect(workspace.rows('entities')).toHaveLength(4);
    expect(workspace.rows('events').filter((row) => row.slug === 'badr')).toHaveLength(1);
  });

  it('matches a record by its id when the slug changes, and by its slug when no id is given', async () => {
    const { workspace, run } = setup();
    await run(
      json({ entities: [{ slug: 'ali', entityType: 'person', names: { english: 'ʿAlī' } }] }),
    );
    const id = workspace.rows('entities')[0]?.id as string;
    const response = await run(
      json({
        entities: [
          { entityId: id, entityType: 'person', names: { english: 'ʿAlī ibn Abī Ṭālib' } },
        ],
      }),
    );
    expect(response).toMatchObject({ status: 'imported', updated: { person: 1 } });
    expect(workspace.rows('entities')).toHaveLength(1);
  });

  it('refuses a record the workspace holds as another type, or archived', async () => {
    const { workspace, world, run } = setup();
    await run(
      json({ entities: [{ slug: 'ali', entityType: 'person', names: { english: 'ʿAlī' } }] }),
    );
    const id = workspace.rows('entities')[0]?.id as string;
    const asPolity = await run(
      json({ entities: [{ slug: 'ali', entityType: 'polity', names: { english: 'ʿAlī' } }] }),
    );
    expect(asPolity.errors[0]?.message).toContain('cannot change');
    world.update('entities', id, { archived_at: '2026-01-01T00:00:00.000Z' });
    const archived = await run(
      json({ entities: [{ slug: 'ali', entityType: 'person', names: { english: 'ʿAlī' } }] }),
    );
    expect(archived.errors[0]?.message).toContain('archived');
  });

  it('keeps the fields a file leaves out, and clears the ones it gives as empty', async () => {
    const { workspace, run } = setup();
    await run(
      importRequest(
        'a.csv',
        'csv',
        'slug,entityType,names.english,summary\nali,person,ʿAlī,A summary',
      ),
    );
    await run(importRequest('b.csv', 'csv', 'slug,entityType,aliases\nali,person,al-Murtaḍā'));
    expect(workspace.rows('entity_versions').at(-1)).toMatchObject({
      display_name: 'ʿAlī',
      summary: 'A summary',
      aliases: ['al-Murtaḍā'],
    });
    await run(importRequest('c.csv', 'csv', 'slug,entityType,summary\nali,person,'));
    expect(workspace.rows('entity_versions').at(-1)?.summary).toBeNull();
  });

  it('keeps the avatar the author chose, since a file has no avatar column', async () => {
    const { workspace, run } = setup();
    await run(
      importRequest(
        'a.csv',
        'csv',
        'slug,entityType,names.english,honorificKey\nali,person,ʿAlī,companion',
      ),
    );
    const version = workspace.rows('entity_versions').at(-1);
    if (version === undefined) {
      throw new Error('nothing was imported');
    }
    version.avatar_key = 'star-badr';
    await run(importRequest('b.csv', 'csv', 'slug,entityType,summary\nali,person,Updated'));
    expect(workspace.rows('entity_versions').at(-1)).toMatchObject({
      summary: 'Updated',
      avatar_key: 'star-badr',
    });
  });
});

describe('the class a duration event is shown as', () => {
  const classOf = (workspace: ReturnType<typeof setup>['workspace'], title: string) =>
    workspace.rows('event_versions').find((row) => row.title === title)?.display_class;

  it('is an event when the file gives no class', async () => {
    const { workspace, run } = setup();
    await run(json({ events: [{ slug: 'badr', title: 'Badr', kind: 'duration' }] }));
    expect(classOf(workspace, 'Badr')).toBe('event');
  });

  it('is what the file says when it names a class', async () => {
    const { workspace, run } = setup();
    await run(
      json({
        events: [
          { slug: 'meccan', title: 'The Meccan period', kind: 'duration', displayClass: 'period' },
          { slug: 'khadija', title: 'Khadija’s years', kind: 'duration', displayClass: 'phase' },
        ],
      }),
    );
    expect(classOf(workspace, 'The Meccan period')).toBe('period');
    expect(classOf(workspace, 'Khadija’s years')).toBe('phase');
  });

  it('stays what the workspace has when a later file leaves the class out', async () => {
    const { workspace, run } = setup();
    await run(
      json({
        events: [{ slug: 'meccan', title: 'Meccan', kind: 'duration', displayClass: 'period' }],
      }),
    );
    await run(json({ events: [{ slug: 'meccan', title: 'The Meccan period' }] }));
    expect(classOf(workspace, 'The Meccan period')).toBe('period');
  });
});

describe('importing into a workspace that has records', () => {
  it('points a participation at an entity and an event of the workspace', async () => {
    const { workspace, run } = setup();
    await run(
      json({
        entities: [{ ...ali, sourceIds: [] }],
        events: [{ slug: 'badr', title: 'Badr', kind: 'duration' }],
      }),
    );
    const response = await run(
      json({ participations: [{ entity: 'ali', event: 'badr', roleKey: 'combatant' }] }),
    );
    expect(response).toMatchObject({ status: 'imported', added: { participation: 1 } });
    expect(workspace.rows('participations')).toHaveLength(1);
  });

  it('resolves [[Name]] against the entities already in the workspace', async () => {
    const { workspace, run } = setup();
    await run(json({ entities: [{ ...ali, sourceIds: [] }] }));
    const response = await run(
      json({ events: [{ slug: 'hijra', title: 'Hijra', body: '[[ʿAlī]] stayed.' }] }),
    );
    expect(response.flagged).toEqual([]);
    expect(JSON.stringify(workspace.rows('event_versions').at(-1)?.body)).toContain(
      'entityMention',
    );
  });
});

describe('importing reading paths and featured comparisons', () => {
  const BADR_PATH = '40000000-0000-4000-8000-000000000001';
  const COMPARISON = '40000000-0000-4000-8000-000000000002';

  /** The people and event a path points at, with no sources. */
  const base = () => ({
    entities: [
      { slug: ali.slug, entityType: ali.entityType, names: ali.names, about: ali.about },
      sufyanIbnHarb,
      sufyanIbnUmayya,
    ],
    events: [{ slug: 'badr', title: 'Battle of Badr', kind: 'duration' }],
  });

  const road = (patch: Record<string, unknown> = {}) => ({
    pathId: BADR_PATH,
    slug: 'the-road-to-badr',
    title: 'The road to Badr',
    perspective: 'ali',
    steps: [
      { event: 'ali-lifespan', endpoint: 'start', note: 'Born in **Mecca**.' },
      { event: 'badr', perspective: 'abu-sufyan-ibn-harb', note: '[[ʿAlī]] fights.' },
    ],
    ...patch,
  });

  const comparison = (patch: Record<string, unknown> = {}) => ({
    comparisonId: COMPARISON,
    slug: 'two-lives',
    title: 'Two lives',
    entities: ['ali', 'abu-sufyan-ibn-harb'],
    window: { calendar: 'gregorian', year: 570, to: { year: 650 } },
    ...patch,
  });

  const pathItems = (workspace: ReturnType<typeof setup>['workspace']) =>
    workspace
      .rows('reading_path_items')
      .map((row) => [row.item_id, row.position, row.endpoint, row.perspective_entity_id]);

  it('adds a path with its steps and a comparison as drafts, matched later by id or slug', async () => {
    const { repos, workspace, run } = setup();
    const response = await run(json({ ...base(), paths: [road()], comparisons: [comparison()] }));

    expect(response).toMatchObject({
      status: 'imported',
      errors: [],
      added: { path: 1, comparison: 1 },
    });
    expect((await checkWorkspace(repos)).status).toBe('consistent');
    expect(workspace.rows('reading_paths')).toMatchObject([
      { id: BADR_PATH, slug: 'the-road-to-badr', readiness: 'draft' },
    ]);
    expect(workspace.rows('featured_comparisons')).toMatchObject([
      { id: COMPARISON, slug: 'two-lives', readiness: 'draft' },
    ]);
    const entityId = (slug: string) =>
      workspace.rows('entities').find((row) => row.slug === slug)?.id;
    expect(workspace.rows('reading_path_versions')[0]).toMatchObject({
      title: 'The road to Badr',
      perspective_entity_id: entityId('ali'),
    });
    expect(
      workspace
        .rows('reading_path_items')
        .map((row) => [row.position, row.endpoint, row.perspective_entity_id]),
    ).toEqual([
      [0, 'start', null],
      [1, null, entityId('abu-sufyan-ibn-harb')],
    ]);
    // The note is Markdown with the path-note tools: bold, and a mention that resolved.
    expect(JSON.stringify(workspace.rows('reading_path_items')[0]?.narrative)).toContain('bold');
    expect(workspace.rows('featured_comparison_versions')[0]).toMatchObject({
      entity_ids: [entityId('ali'), entityId('abu-sufyan-ibn-harb')],
      mode: 'lanes',
      display_calendars: ['hijri', 'ce'],
    });
    expect(workspace.rows('featured_comparison_versions')[0]?.view_window).toEqual(
      expect.stringMatching(/^\[.*,.*\)$/),
    );
  });

  it('changes nothing when the same file is imported again, and keeps every step’s id', async () => {
    const { workspace, run } = setup();
    await run(json({ ...base(), paths: [road()], comparisons: [comparison()] }));
    const before = pathItems(workspace);
    const again = await run(json({ ...base(), paths: [road()], comparisons: [comparison()] }));

    expect(again).toMatchObject({
      status: 'unchanged',
      added: { path: 0, comparison: 0 },
      unchanged: { path: 1, comparison: 1 },
    });
    expect(workspace.applied).toHaveLength(1);
    expect(pathItems(workspace)).toEqual(before);
  });

  it('keeps the id of a step that moved, matching it on its event and endpoint', async () => {
    const { workspace, run } = setup();
    await run(json({ ...base(), paths: [road()] }));
    const [first, second] = pathItems(workspace);

    const [birth, badr] = road().steps;
    const response = await run(json({ paths: [{ pathId: BADR_PATH, steps: [badr, birth] }] }));

    expect(response).toMatchObject({ status: 'imported', updated: { path: 1 } });
    const items = workspace
      .rows('reading_path_items')
      .filter((row) => row.revision === 2)
      .map((row) => [row.item_id, row.position]);
    expect(items).toEqual([
      [second?.[0], 0],
      [first?.[0], 1],
    ]);
    // What a step leaves out is kept: the notes and the perspective moved with them.
    const moved = workspace.rows('reading_path_items').filter((row) => row.revision === 2);
    expect(moved[0]).toMatchObject({ perspective_entity_id: second?.[3] });
    expect(moved[0]?.narrative).not.toBeNull();
    // Nothing about the order writes a timing rule.
    expect(workspace.rows('timing_rules')).toHaveLength(0);
  });

  it('keeps what a path or comparison file leaves out, and clears what it gives as null', async () => {
    const { workspace, run } = setup();
    await run(
      json({ ...base(), paths: [road({ summary: 'Two steps.' })], comparisons: [comparison()] }),
    );

    await run(json({ paths: [{ slug: 'the-road-to-badr', title: 'Road to Badr' }] }));
    expect(workspace.rows('reading_path_versions').at(-1)).toMatchObject({
      title: 'Road to Badr',
      summary: 'Two steps.',
    });
    expect(workspace.rows('reading_path_items').filter((row) => row.revision === 2)).toHaveLength(
      2,
    );

    await run(json({ paths: [{ slug: 'the-road-to-badr', summary: null, perspective: null }] }));
    expect(workspace.rows('reading_path_versions').at(-1)).toMatchObject({
      summary: null,
      perspective_entity_id: null,
    });

    await run(json({ comparisons: [{ slug: 'two-lives', window: null, mode: 'merged' }] }));
    expect(workspace.rows('featured_comparison_versions').at(-1)).toMatchObject({
      view_window: null,
      mode: 'merged',
    });
  });

  it('leaves the readiness of an existing path and comparison alone', async () => {
    const { workspace, world, run } = setup();
    await run(json({ ...base(), paths: [road()], comparisons: [comparison()] }));
    world.update('reading_paths', BADR_PATH, { readiness: 'ready' });
    await run(json({ paths: [road({ title: 'The road' })] }));
    expect(workspace.rows('reading_paths')[0]?.readiness).toBe('ready');
  });

  it('reports each problem on its row and column, and writes nothing', async () => {
    const { workspace, run } = setup();
    const response = await run(
      json({
        ...base(),
        paths: [
          road({
            steps: [
              { event: 'nowhere' },
              { event: 'badr', endpoint: 'start' },
              { event: 'badr', perspective: 'nobody' },
              { itemId: BADR_PATH, event: 'badr' },
              { itemId: BADR_PATH, event: 'badr' },
            ],
          }),
          { slug: 'untitled' },
        ],
        comparisons: [
          comparison({
            entities: ['ali', 'nobody'],
            window: { calendar: 'hijri', year: 3, approximate: true },
          }),
          { slug: 'no-lives', title: 'No lives' },
        ],
      }),
    );
    expect(response.status).toBe('rejected');
    expect(response.errors.map((error) => [error.section, error.row, error.column])).toEqual(
      expect.arrayContaining([
        ['paths', 1, 'steps'],
        ['paths', 2, 'title'],
        ['comparisons', 1, 'entities.1'],
        ['comparisons', 1, 'window'],
        ['comparisons', 2, 'entities'],
      ]),
    );
    expect(workspace.rows('reading_paths')).toHaveLength(0);
  });

  it('reports the problems of the steps themselves', async () => {
    const { run } = setup();
    const response = await run(
      json({
        ...base(),
        paths: [
          road({
            steps: [
              { event: 'nowhere' },
              { event: 'badr', endpoint: 'start' },
              { event: 'badr', perspective: 'nobody' },
            ],
          }),
        ],
      }),
    );
    expect(response.errors.map((error) => error.column)).toEqual([
      'steps.0.event',
      'steps.1.endpoint',
      'steps.2.perspective',
    ]);
  });

  it('refuses an archived path, and a spreadsheet row of one', async () => {
    const { world, run } = setup();
    await run(json({ ...base(), paths: [road()] }));
    world.update('reading_paths', BADR_PATH, { archived_at: '2026-01-01T00:00:00.000Z' });
    const archived = await run(json({ paths: [road()] }));
    expect(archived.errors[0]).toMatchObject({ section: 'paths', row: 1 });
    expect(archived.errors[0]?.message).toContain('archived');

    const csv = await run(importRequest('paths.csv', 'csv', 'pathId,title\nx,y'));
    expect(csv.errors).toEqual([expect.objectContaining({ section: null })]);
    expect(csv.errors[0]?.message).toContain('JSON');
  });
});

describe('the M95 tidy-periods file', () => {
  /** The events the file names, as the workspace had them on 2026-12-19. */
  function seed() {
    const events = tidyPeriods.events
      .filter((event) => event.slug !== 'before-prophethood')
      .map((event) => ({
        slug: event.slug,
        title: event.slug,
        kind: 'duration',
        displayClass:
          event.slug.endsWith('-period') || event.slug === 'arabia-before-islam'
            ? 'phase'
            : 'period',
      }));
    return {
      events: [
        ...events,
        { slug: 'hijra', title: 'The Hijra' },
        { slug: 'birth-of-the-prophet', title: 'The birth of the Prophet' },
      ],
    };
  }

  it('imports with no errors and leaves exactly three periods', async () => {
    const { workspace, run } = setup();
    await run(json(seed()));
    const response = await run(json(tidyPeriods));
    expect(response).toMatchObject({
      status: 'imported',
      added: { event: 1, rule: 3 },
      updated: { event: 33 },
    });
    // The newest version of each event is the one the workspace shows.
    const current = new Map(workspace.rows('event_versions').map((row) => [row.event_id, row]));
    const periods = [...current.values()]
      .filter((row) => row.display_class === 'period')
      .map((row) => row.title);
    expect(new Set(periods)).toEqual(
      new Set(['Before prophethood', 'meccan-period', 'medinan-period']),
    );
  });
});
