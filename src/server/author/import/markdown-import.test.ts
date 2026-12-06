import { describe, expect, it } from 'vitest';

import { nameUuid } from '@/server/helpers/name-uuid';
import type { ImportResponse } from '@/shared/model';

import { markdownRows } from './markdown-file';
import { readImportFile } from './read-file';
import { createImportWorld, importRequest, sequentialIds } from './testing/import-world';

import { importFrom } from './index';

const ARABIC = 'يَا أَيُّهَا الَّذِينَ آمَنُوا اذْكُرُوا نِعْمَةَ اللَّهِ عَلَيْكُمْ';
const BADR_PLACE = '50000000-0000-4000-8000-000000000001';

/** Two people, a group, and an event that a passage may already be linked to. */
const WORKSPACE = {
  entities: [
    { slug: 'ali', entityType: 'person', names: { english: 'ʿAlī ibn Abī Ṭālib', ism: 'ʿAlī' } },
    { slug: 'abu-bakr', entityType: 'person', names: { english: 'Abū Bakr', kunya: 'Abū Bakr' } },
    {
      slug: 'sufyan-a',
      entityType: 'person',
      names: { english: 'Abū Sufyān', kunya: 'Abū Sufyān' },
    },
    {
      slug: 'sufyan-b',
      entityType: 'person',
      names: { english: 'Abū Sufyān', kunya: 'Abū Sufyān' },
    },
    { slug: 'quraysh', entityType: 'group', names: { english: 'Quraysh' } },
  ],
  sources: [
    {
      sourceId: '20000000-0000-4000-8000-000000000001',
      kind: 'book',
      title: 'Sīrat Rasūl Allāh',
      author: 'Ibn Isḥāq',
    },
  ],
  events: [{ slug: 'trench', title: 'Battle of the Trench' }],
  passages: [
    {
      reference: '33:9-10',
      arabic: ARABIC,
      translation: 'Remember the favour of God.',
      links: [{ event: 'trench', relation: 'revealed_during' }],
    },
  ],
};

const BADR = `---
title: Battle of Badr
kind: duration
date: 2 AH Ramadan 17
end: 2 AH Ramadan 18
wording: the seventeenth of Ramadan
place: Badr
summary: The first great battle.
people:
  - ʿAlī: Combatant
  - Quraysh: Defeated
sources:
  - title: Sīrat Rasūl Allāh
    locator: p. 12
  - A New Book
passages:
  - reference: 33:9-10
    relation: about
    arabic: ${ARABIC}
    meaning: Remember the favour of God.
---
Led by [[ʿAlī]].

> Remember what God did for you.
> ${ARABIC}
> — Qur'an 33:9
`;

const UHUD = `---
title: Battle of Uḥud
date: 3 AH Shawwāl 7
people:
  - Abū Bakr: Companion
sources:
  - A New Book
---
A **second** battle.
`;

const TWO = `${BADR}\n${UHUD}`;

const md = (text: string) => importRequest('events.md', 'markdown', text);

async function setup() {
  const imported = createImportWorld();
  imported.world.place(BADR_PLACE, 'Badr');
  const ids = sequentialIds();
  await importFrom(
    imported.repos,
    importRequest('workspace.json', 'json', JSON.stringify(WORKSPACE)),
    ids,
  );
  const applied = imported.workspace.applied.length;
  const run = (request: ReturnType<typeof importRequest>): Promise<ImportResponse> =>
    importFrom(imported.repos, request, ids);
  const preview = (text: string) => run({ ...md(text), preview: true });
  return { ...imported, run, preview, appliedBefore: applied };
}

const messages = (response: ImportResponse) =>
  response.errors.map((error) => [error.section, error.row, error.column, error.message]);

describe('a markdown file read into records', () => {
  it('holds the same records as its JSON form', () => {
    const json = {
      events: [
        {
          slug: 'battle-of-badr',
          title: 'Battle of Badr',
          kind: 'duration',
          summary: 'The first great battle.',
          body:
            'Led by [[ʿAlī]].\n\n> Remember what God did for you.\n> ' +
            ARABIC +
            "\n> — Qur'an 33:9",
          place: 'Badr',
          sources: [{ title: 'Sīrat Rasūl Allāh', locator: 'p. 12' }, { title: 'A New Book' }],
        },
        {
          slug: 'battle-of-uhud',
          title: 'Battle of Uḥud',
          sources: [{ title: 'A New Book' }],
          body: 'A **second** battle.',
        },
      ],
      passages: [
        {
          reference: '33:9-10',
          arabic: ARABIC,
          translation: 'Remember the favour of God.',
          addLinks: [{ event: 'battle-of-badr', relation: 'about' }],
        },
      ],
      participations: [
        { entity: 'ʿAlī', event: 'battle-of-badr', roleKey: 'Combatant' },
        { entity: 'Quraysh', event: 'battle-of-badr', roleKey: 'Defeated' },
        { entity: 'Abū Bakr', event: 'battle-of-uhud', roleKey: 'Companion' },
      ],
      rules: [
        {
          ruleId: nameUuid('markdown-rule:battle-of-badr:start'),
          rule: {
            kind: 'endpoint_date',
            x: { eventId: 'battle-of-badr', endpoint: 'start' },
            date: {
              calendar: 'hijri',
              year: 2,
              month: 9,
              day: 17,
              note: 'the seventeenth of Ramadan',
            },
          },
        },
        {
          ruleId: nameUuid('markdown-rule:battle-of-badr:end'),
          rule: {
            kind: 'endpoint_date',
            x: { eventId: 'battle-of-badr', endpoint: 'end' },
            date: { calendar: 'hijri', year: 2, month: 9, day: 18 },
          },
        },
        {
          ruleId: nameUuid('markdown-rule:battle-of-uhud:date'),
          rule: {
            kind: 'endpoint_date',
            x: { eventId: 'battle-of-uhud' },
            date: { calendar: 'hijri', year: 3, month: 10, day: 7 },
          },
        },
      ],
    };
    const fromMarkdown = readImportFile(md(TWO));
    const fromJson = readImportFile(importRequest('events.json', 'json', JSON.stringify(json)));
    expect(fromMarkdown.errors).toEqual([]);
    expect(fromJson.errors).toEqual([]);
    const records = (file: typeof fromJson) =>
      Object.fromEntries(
        Object.entries(file.records).map(
          ([section, rows]: [string, readonly { record: unknown }[]]) => [
            section,
            rows.map((row) => row.record),
          ],
        ),
      );
    expect(records(fromMarkdown)).toEqual(records(fromJson));
  });

  it('numbers each record by the line where its event opens', () => {
    const { rows } = markdownRows(TWO);
    const lines = TWO.split('\n');
    const second = lines.indexOf('title: Battle of Uḥud');
    expect(rows.filter((row) => row.section === 'events').map((row) => row.row)).toEqual([
      1,
      second,
    ]);
    expect(rows.filter((row) => row.section === 'rules').map((row) => row.row)).toEqual([
      1,
      1,
      second,
    ]);
  });

  it('names the line of an event with no title', () => {
    const file = '---\ntitle: First\n---\nText.\n\n---\nkind: duration\n---\nMore.\n';
    const { errors } = markdownRows(file);
    expect(errors).toEqual([
      expect.objectContaining({ section: 'events', row: 6, column: 'title' }),
    ]);
  });

  it('names the line of a front matter that is not YAML, a field it does not know, and text before the first event', () => {
    expect(markdownRows('---\ntitle: A\nplace: [unclosed\n---\n').errors[0]).toMatchObject({
      row: 1,
      message: expect.stringContaining('line ') as string,
    });
    expect(markdownRows('Hello\n---\ntitle: A\n---\n').errors).toEqual([
      expect.objectContaining({ row: 1 }),
    ]);
    expect(markdownRows('---\ntitle: A\nplace: B\ncolour: red\n---\n').errors).toEqual([
      expect.objectContaining({ row: 1, column: 'colour' }),
    ]);
    expect(markdownRows('---\ntitle: A\n').errors).toEqual([expect.objectContaining({ row: 1 })]);
  });

  it('refuses an end date on a moment, and a date that is not one, on the event’s line', () => {
    expect(markdownRows('---\ntitle: A\ndate: 1 AH\nend: 2 AH\n---\n').errors).toEqual([
      expect.objectContaining({ row: 1, column: 'end' }),
    ]);
    expect(markdownRows('---\ntitle: A\ndate: spring\n---\n').errors).toEqual([
      expect.objectContaining({ row: 1, column: 'date' }),
    ]);
  });

  it('makes one passage of a passage two events cite, and refuses two readings of it', () => {
    const text = (second: string) =>
      `---\ntitle: A\npassages:\n  - reference: 33:9\n    arabic: ${ARABIC}\n    meaning: One.\n---\n---\ntitle: B\npassages:\n  - reference: 33:9\n    relation: revealed_during\n    arabic: ${ARABIC}\n    meaning: ${second}\n---\n`;
    const same = markdownRows(text('One.'));
    expect(same.errors).toEqual([]);
    expect(same.rows.filter((row) => row.section === 'passages')).toHaveLength(1);
    expect(markdownRows(text('Two.')).errors).toEqual([
      expect.objectContaining({ section: 'passages', row: 8, column: 'reference' }),
    ]);
  });
});

describe('importing a markdown file', () => {
  it('adds the events as drafts, in one edit, with their people, dates, sources, place, and passage', async () => {
    const { run, workspace, appliedBefore } = await setup();
    const response = await run(md(TWO));

    expect(messages(response)).toEqual([]);
    expect(response.status).toBe('imported');
    expect(response.added).toMatchObject({ event: 2, participation: 3, rule: 3, source: 1 });
    expect(response.updated).toMatchObject({ passage: 1 });
    expect(workspace.applied).toHaveLength(appliedBefore + 1);
    expect(response.events.map((event) => [event.title, event.outcome])).toEqual([
      ['Battle of Badr', 'added'],
      ['Battle of Uḥud', 'added'],
    ]);
    expect(response.draft).toBeNull();

    const badr = workspace.rows('events').find((row) => row.slug === 'battle-of-badr');
    expect(badr?.readiness).toBe('draft');
    expect(badr?.id).toBe(response.events[0]?.eventId);
    const version = workspace.rows('event_versions').find((row) => row.event_id === badr?.id);
    expect(version).toMatchObject({
      place_id: BADR_PLACE,
      kind: 'duration',
      summary: 'The first great battle.',
    });
    // The book is made once, for both events, and the one that exists keeps its locator.
    expect(workspace.rows('sources').filter((row) => row.id !== undefined)).toHaveLength(2);
    expect(
      workspace
        .rows('source_links')
        .filter((link) => link.target_id === badr?.id)
        .map((l) => l.locator)
        .sort(),
    ).toEqual([null, 'p. 12']);
    // The passage the workspace had keeps its link to the Trench and gains one to Badr.
    const links = workspace.rows('passage_links');
    const latest = Math.max(...links.map((link) => Number(link.passage_revision)));
    expect(links.filter((link) => link.passage_revision === latest)).toHaveLength(2);
  });

  it('changes nothing when the same file is dropped again', async () => {
    const { run, workspace } = await setup();
    await run(md(TWO));
    const applied = workspace.applied.length;
    const again = await run(md(TWO));
    expect(again.status).toBe('unchanged');
    expect(again.events.map((event) => event.outcome)).toEqual(['unchanged', 'unchanged']);
    expect(workspace.applied).toHaveLength(applied);
  });

  it('adds five events as five drafts in one edit', async () => {
    const { run, workspace, appliedBefore } = await setup();
    const five = ['One', 'Two', 'Three', 'Four', 'Five']
      .map(
        (name) =>
          `---\ntitle: Event ${name}\ndate: ${String(1 + name.length)} AH\n---\nStory ${name}.\n`,
      )
      .join('\n');
    const response = await run(md(five));
    expect(response.status).toBe('imported');
    expect(response.added.event).toBe(5);
    expect(response.events).toHaveLength(5);
    expect(workspace.applied).toHaveLength(appliedBefore + 1);
    expect(
      workspace.rows('events').filter((row) => String(row.slug).startsWith('event-')),
    ).toHaveLength(5);
  });

  it('refuses the whole file, naming the line, for a person the workspace does not have', async () => {
    const { run, workspace, appliedBefore } = await setup();
    const response = await run(md(TWO.replace('Quraysh: Defeated', 'Nobody Known: Defeated')));
    expect(response.status).toBe('rejected');
    expect(messages(response)).toEqual([
      [
        'participations',
        1,
        'entity',
        '“Nobody Known” is not an entity in the file or the workspace.',
      ],
    ]);
    expect(workspace.applied).toHaveLength(appliedBefore);
  });

  it('refuses a name two entities have, a role that is not one, and a place that is not one', async () => {
    const { run } = await setup();
    const response = await run(
      md(
        '---\ntitle: A\nplace: Atlantis\npeople:\n  - Abū Sufyān: Companion\n  - ʿAlī: Astronaut\n---\n',
      ),
    );
    expect(response.errors.map((error) => [error.section, error.row, error.column])).toEqual([
      ['events', 1, 'place'],
      ['participations', 1, 'entity'],
      ['participations', 1, 'roleKey'],
    ]);
  });

  it('refuses a source title two sources have', async () => {
    const { repos } = createImportWorld();
    const ids = sequentialIds();
    const sources = [
      { sourceId: '20000000-0000-4000-8000-000000000001', kind: 'book', title: 'Same' },
      { sourceId: '20000000-0000-4000-8000-000000000002', kind: 'web', title: 'same' },
    ];
    await importFrom(repos, importRequest('two.json', 'json', JSON.stringify({ sources })), ids);
    const response = await importFrom(repos, md('---\ntitle: A\nsources:\n  - Same\n---\n'), ids);
    expect(messages(response)).toEqual([
      ['events', 1, 'sources.0', 'More than one source has the title “Same”.'],
    ]);
  });

  it('is also what the import dialog does with a .md file', async () => {
    const { run } = await setup();
    const response = await run(md(UHUD));
    expect(response).toMatchObject({ status: 'imported', draft: null });
    expect(response.events).toHaveLength(1);
  });
});

describe('previewing a markdown file', () => {
  it('writes nothing, and lists each event with what it would do', async () => {
    const { preview, workspace, appliedBefore } = await setup();
    const response = await preview(TWO);
    expect(response.status).toBe('previewed');
    expect(response.events.map((event) => event.outcome)).toEqual(['added', 'added']);
    expect(response.draft).toBeNull();
    expect(response.editId).toBeNull();
    expect(workspace.applied).toHaveLength(appliedBefore);
    expect(workspace.rows('events').filter((row) => row.slug === 'battle-of-badr')).toHaveLength(0);
  });

  it('answers a file of several events with the line of each error and nothing saved', async () => {
    const { preview, workspace, appliedBefore } = await setup();
    const response = await preview(TWO.replace('Quraysh: Defeated', 'Nobody Known: Defeated'));
    expect(response.status).toBe('rejected');
    expect(response.errors[0]).toMatchObject({ section: 'participations', row: 1 });
    expect(workspace.applied).toHaveLength(appliedBefore);
  });

  it('answers a file of one new event as a draft for the form, and saves nothing', async () => {
    const { preview, workspace, appliedBefore } = await setup();
    const response = await preview(UHUD);
    expect(response.status).toBe('previewed');
    expect(response.draft).toMatchObject({
      slug: 'battle-of-uhud',
      eventId: response.events[0]?.eventId,
      people: [],
      place: null,
    });
    expect(response.draft?.operations.map((operation) => operation.op)).toEqual([
      'save_source',
      'create_event',
      'save_participation',
      'save_rule',
    ]);
    expect(workspace.applied).toHaveLength(appliedBefore);
    expect(workspace.rows('events').filter((row) => row.slug === 'battle-of-uhud')).toHaveLength(0);
  });

  it('flags a person, a role, and a place it cannot match instead of dropping them', async () => {
    const { preview, workspace, appliedBefore } = await setup();
    const response = await preview(
      '---\ntitle: A\nplace: Atlantis\npeople:\n  - Nobody Known: Companion\n  - ʿAlī: Astronaut\n  - Abū Sufyān: Companion\n  - Abū Bakr: Companion\n---\n',
    );
    expect(response.status).toBe('previewed');
    expect(response.errors).toEqual([]);
    expect(response.draft?.people).toEqual([
      {
        name: 'Nobody Known',
        role: 'Companion',
        entityId: null,
        roleKey: 'companion',
        reason: 'unknown',
      },
      expect.objectContaining({
        name: 'ʿAlī',
        role: 'Astronaut',
        roleKey: null,
        reason: 'unknown',
      }),
      {
        name: 'Abū Sufyān',
        role: 'Companion',
        entityId: null,
        roleKey: 'companion',
        reason: 'ambiguous',
      },
    ]);
    expect(response.draft?.place).toEqual({ name: 'Atlantis', reason: 'unknown' });
    // The person that matched is a participation of the draft.
    expect(
      response.draft?.operations.filter((operation) => operation.op === 'save_participation'),
    ).toHaveLength(1);
    expect(workspace.applied).toHaveLength(appliedBefore);
  });

  it('gives no draft for an event the workspace already has, and says it matches', async () => {
    const { preview, run } = await setup();
    await run(md(UHUD));
    const response = await preview(UHUD);
    expect(response.status).toBe('unchanged');
    expect(response.draft).toBeNull();
    expect(response.events.map((event) => event.outcome)).toEqual(['unchanged']);
  });
});
