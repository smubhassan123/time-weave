import { describe, expect, it } from 'vitest';

import { checkWorkspace } from '@/server/release';
import { passageVersion } from '@/server/workspace/testing/builders';
import { PLACEMENT_MESSAGE } from '@/shared/model';
import type { ImportResponse } from '@/shared/model';

import { createImportWorld, importRequest, sequentialIds } from './testing/import-world';

import { importFrom } from './index';

const SOURCE = '20000000-0000-4000-8000-000000000001';
const EXISTING = '40000000-0000-4000-8000-000000000001';
const OTHER = '40000000-0000-4000-8000-000000000002';

const ARABIC_96 = 'اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ';
const ARABIC_33 = 'يَا أَيُّهَا الَّذِينَ آمَنُوا اذْكُرُوا نِعْمَةَ اللَّهِ عَلَيْكُمْ';

const events = [
  { slug: 'first-revelation', title: 'The first revelation' },
  { slug: 'trench', title: 'Battle of the Trench', body: 'Armies came.' },
];

const revelation = {
  reference: '96:1-5',
  arabic: ARABIC_96,
  translation: 'Read in the name of your Lord.',
  transliteration: 'iqraʾ bi-smi rabbika',
  note: 'The **first** verses.',
  links: [{ event: 'first-revelation', relation: 'revealed_during' }],
};
const trench = {
  reference: '33:9-10',
  arabic: ARABIC_33,
  translation: 'Remember the favour of God when armies came.',
  links: [
    { event: 'trench', relation: 'revealed_during', note: 'The ditch.' },
    { event: 'first-revelation', relation: 'about' },
  ],
};

const json = (value: unknown) => importRequest('passages.json', 'json', JSON.stringify(value));
const csv = (text: string) => importRequest('passages.csv', 'csv', text);

function setup() {
  const imported = createImportWorld();
  const run = (request: ReturnType<typeof importRequest>): Promise<ImportResponse> =>
    importFrom(imported.repos, request, sequentialIds());
  const messages = (response: ImportResponse) =>
    response.errors.map((error) => [error.section, error.row, error.column, error.message]);
  return { ...imported, run, messages };
}

/** The attributes of the quotations in an event's stored body. */
function quotationsOf(workspace: ReturnType<typeof createImportWorld>['workspace'], title: string) {
  const body = workspace.rows('event_versions').find((row) => row.title === title)?.body as {
    content: { type: string; attrs?: unknown }[];
  } | null;
  return (body?.content ?? [])
    .filter((node) => node.type === 'quotation')
    .map((node) => node.attrs);
}

describe('importing passages', () => {
  it('adds events and the verses revealed in them as drafts, in one edit', async () => {
    const { repos, workspace, run } = setup();
    const response = await run(json({ events, passages: [revelation, trench] }));

    expect(response).toMatchObject({
      status: 'imported',
      errors: [],
      added: { event: 2, passage: 2 },
    });
    expect((await checkWorkspace(repos)).status).toBe('consistent');
    expect(workspace.applied).toHaveLength(1);

    const passages = workspace.rows('passages');
    expect(passages.map((row) => [row.kind, row.readiness]).sort()).toEqual([
      ['quran', 'draft'],
      ['quran', 'draft'],
    ]);
    expect(passages.map((row) => row.slug).sort()).toEqual([
      expect.stringMatching(/^quran-33-9-10-[0-9a-f]{8}$/),
      expect.stringMatching(/^quran-96-1-5-[0-9a-f]{8}$/),
    ]);
    const versions = workspace.rows('passage_versions');
    expect(versions).toHaveLength(2);
    expect(versions.find((row) => row.surah === 96)).toMatchObject({
      first_ayah: 1,
      last_ayah: 5,
      arabic: ARABIC_96,
      transliteration: 'iqraʾ bi-smi rabbika',
      era_key: null,
    });
    const ids = new Map(workspace.rows('events').map((row) => [row.slug, row.id]));
    expect(
      workspace
        .rows('passage_links')
        .map((link) => [link.event_id, link.relation, link.note])
        .sort(),
    ).toEqual(
      [
        [ids.get('first-revelation'), 'revealed_during', null],
        [ids.get('first-revelation'), 'about', null],
        [ids.get('trench'), 'revealed_during', 'The ditch.'],
      ].sort(),
    );
  });

  it('imports a passage placed by an era, and a hadith', async () => {
    const { workspace, run } = setup();
    const response = await run(
      json({
        passages: [
          { reference: '96:1', arabic: ARABIC_96, translation: 'Read.', era: 'meccan-phase' },
          { reference: 'Bukhari 3041', arabic: 'حدثنا', translation: 'We were told.' },
        ],
      }),
    );
    expect(response).toMatchObject({ status: 'imported', errors: [], added: { passage: 2 } });
    expect(workspace.rows('passage_versions').map((row) => row.era_key)).toContain('meccan-phase');
    expect(
      workspace
        .rows('passages')
        .map((row) => row.kind)
        .sort(),
    ).toEqual(['hadith', 'quran']);
  });

  it('changes nothing when the same file is imported again, in any order of its links', async () => {
    const { workspace, run } = setup();
    const file = { events, passages: [revelation, trench] };
    await run(json(file));
    const again = await run(json(file));
    expect(again).toMatchObject({
      status: 'unchanged',
      added: { passage: 0 },
      updated: { passage: 0 },
      unchanged: { passage: 2, event: 2 },
    });
    const reordered = await run(
      json({
        events,
        passages: [trench, { ...revelation }].map((p) => ({ ...p, links: [...p.links].reverse() })),
      }),
    );
    expect(reordered.status).toBe('unchanged');
    expect(workspace.applied).toHaveLength(1);
  });

  it('matches a passage by its reference and makes a new revision only when it differs', async () => {
    const { workspace, run } = setup();
    await run(json({ events, passages: [revelation] }));
    const changed = await run(
      json({
        passages: [{ reference: '96:1-5', translation: 'Recite in the name of your Lord.' }],
      }),
    );
    expect(changed).toMatchObject({
      status: 'imported',
      updated: { passage: 1 },
      added: { passage: 0 },
    });
    expect(workspace.rows('passages')).toHaveLength(1);
    const revisions = workspace.rows('passage_versions');
    expect(revisions.map((row) => row.revision)).toEqual([1, 2]);
    // What the file left out is kept: the Arabic, and the links.
    expect(revisions[1]).toMatchObject({
      arabic: ARABIC_96,
      translation: 'Recite in the name of your Lord.',
    });
    expect(
      workspace.rows('passage_links').filter((link) => link.passage_revision === 2),
    ).toHaveLength(1);
  });

  it('keeps the links a file leaves out, and clears them with an empty list', async () => {
    const { workspace, run } = setup();
    await run(json({ events, passages: [revelation] }));
    const cleared = await run(
      json({ passages: [{ reference: '96:1-5', links: [], era: 'meccan-phase' }] }),
    );
    expect(cleared.errors).toEqual([]);
    expect(workspace.rows('passage_links').filter((link) => link.passage_revision === 2)).toEqual(
      [],
    );
    expect(workspace.rows('passage_versions')[1]?.era_key).toBe('meccan-phase');
    const cleaned = await run(json({ passages: [{ reference: '96:1-5', era: null }] }));
    expect(cleaned.status).toBe('imported');
    expect(workspace.rows('passage_versions')[2]?.era_key).toBeNull();
  });

  it('keeps the readiness of a passage that exists', async () => {
    const { world, run } = setup();
    await run(json({ events, passages: [revelation] }));
    const [row] = world.tables.passages ?? [];
    world.update('passages', String(row?.id), { readiness: 'ready' });
    await run(json({ passages: [{ reference: '96:1-5', translation: 'Changed.' }] }));
    expect(world.tables.passages?.[0]?.readiness).toBe('ready');
  });

  it('matches a passage by its passageId, so its reference can be corrected', async () => {
    const { world, run } = setup();
    world.passage(EXISTING, passageVersion({ arabic: ARABIC_33 }));
    const response = await run(
      json({ passages: [{ passageId: EXISTING, reference: '33:9', translation: 'Remember.' }] }),
    );
    expect(response).toMatchObject({ errors: [], updated: { passage: 1 }, added: { passage: 0 } });
    expect(world.tables.passage_versions?.at(-1)).toMatchObject({ first_ayah: 9, last_ayah: 9 });
  });

  describe('rows that cannot be imported', () => {
    it('refuses a link to an unknown event, writing nothing', async () => {
      const { workspace, run, messages } = setup();
      const response = await run(
        json({
          events,
          passages: [
            { ...revelation, links: [{ event: 'no-such-event', relation: 'revealed_during' }] },
          ],
        }),
      );
      expect(response.status).toBe('rejected');
      expect(messages(response)).toEqual([
        [
          'passages',
          1,
          'links.0.event',
          '“no-such-event” is not an event in the file or the workspace.',
        ],
      ]);
      expect(workspace.applied).toHaveLength(0);
    });

    it('refuses links and an era together', async () => {
      const { run, messages } = setup();
      const response = await run(
        json({ events, passages: [{ ...revelation, era: 'meccan-phase' }] }),
      );
      expect(messages(response)).toEqual([['passages', 1, 'era', PLACEMENT_MESSAGE]]);
    });

    it('refuses a relation that does not fit the kind of passage', async () => {
      const { run, messages } = setup();
      const response = await run(
        json({
          events,
          passages: [
            { ...revelation, links: [{ event: 'first-revelation', relation: 'said_during' }] },
            {
              reference: 'Bukhari 3041',
              arabic: 'حدثنا',
              translation: 'We were told.',
              links: [{ event: 'trench', relation: 'revealed_during' }],
            },
          ],
        }),
      );
      expect(messages(response)).toEqual([
        [
          'passages',
          1,
          'links.0.relation',
          'A Quran passage is revealed during an event, not said during it',
        ],
        [
          'passages',
          2,
          'links.0.relation',
          'A hadith is said during an event, not revealed during it',
        ],
      ]);
    });

    it('refuses a new passage with no Arabic or no translation', async () => {
      const { run, messages } = setup();
      const response = await run(
        json({
          passages: [
            { reference: '96:1-5', translation: 'Read.' },
            { reference: '96:6', arabic: ARABIC_96 },
          ],
        }),
      );
      expect(messages(response)).toEqual([
        ['passages', 1, 'arabic', 'A new passage needs its Arabic text in arabic.'],
        ['passages', 2, 'translation', 'A new passage needs its translation.'],
      ]);
    });

    it('refuses a reference that is not one, or names an unknown collection', async () => {
      const { run, messages } = setup();
      const response = await run(
        json({
          passages: [
            { reference: '999:1', arabic: ARABIC_96, translation: 'x' },
            { reference: 'Nobody 12', arabic: ARABIC_96, translation: 'x' },
            { arabic: ARABIC_96, translation: 'x', passageId: EXISTING },
          ],
        }),
      );
      expect(messages(response).map(([, row, column]) => [row, column])).toEqual([
        [1, 'reference'],
        [2, 'reference'],
        [3, 'reference'],
      ]);
    });

    it('refuses a reference two passages of the workspace have, naming them', async () => {
      const { world, run, messages } = setup();
      world.passage(EXISTING, passageVersion());
      world.passage(OTHER, passageVersion());
      const response = await run(json({ passages: [{ reference: '33:9-10', translation: 'x' }] }));
      expect(response.status).toBe('rejected');
      const [error] = messages(response);
      expect(error?.[2]).toBe('reference');
      expect(error?.[3]).toContain(EXISTING);
      expect(error?.[3]).toContain(OTHER);
    });

    it('refuses a reference twice in one file, and an id and a reference that name two passages', async () => {
      const { world, run, messages } = setup();
      world.passage(EXISTING, passageVersion());
      const response = await run(
        json({
          passages: [
            { reference: '96:1', arabic: ARABIC_96, translation: 'a' },
            { reference: '96:1', arabic: ARABIC_96, translation: 'b' },
            { passageId: OTHER, reference: '33:9-10', arabic: ARABIC_33, translation: 'c' },
          ],
        }),
      );
      expect(messages(response)).toEqual([
        ['passages', 2, null, 'It is in the file twice (first at row 1).'],
        ['passages', 3, 'passageId', 'The passageId and the reference name different passages.'],
      ]);
    });

    it('refuses a passage that changes its kind, an archived one, and a source that is not there', async () => {
      const { world, run, messages } = setup();
      world.passage(EXISTING, passageVersion());
      world.passage(
        OTHER,
        passageVersion({ reference: { kind: 'quran', surah: 1, firstAyah: 1, lastAyah: 1 } }),
        [],
        {
          archived: true,
        },
      );
      const response = await run(
        json({
          passages: [
            { passageId: EXISTING, reference: 'Bukhari 1' },
            { passageId: OTHER, translation: 'x' },
            { reference: '96:1', arabic: ARABIC_96, translation: 'x', sourceId: SOURCE },
          ],
        }),
      );
      expect(messages(response).map(([, row, column]) => [row, column])).toEqual([
        [1, 'reference'],
        [2, null],
        [3, 'sourceId'],
      ]);
    });

    it('refuses a transliteration on a hadith, with the model’s message', async () => {
      const { run, messages } = setup();
      const response = await run(
        json({
          passages: [
            {
              reference: 'Bukhari 1',
              arabic: 'حدثنا',
              translation: 'x',
              transliteration: 'haddathana',
            },
          ],
        }),
      );
      expect(messages(response)).toEqual([
        ['passages', 1, 'transliteration', 'Only a Quran passage has a transliteration'],
      ]);
    });
  });

  describe('quotations in Markdown', () => {
    it('point at a passage of the same file, keeping the Arabic and the reference', async () => {
      const { workspace, run } = setup();
      const body = `Armies came.\n\n> Remember the favour of God.\n> ${ARABIC_33}\n> — Qur'an 33:9-10`;
      const response = await run(
        json({
          events: [{ ...events[1], body }, events[0]],
          passages: [trench],
        }),
      );
      expect(response).toMatchObject({ status: 'imported', errors: [] });
      const passageId = workspace.rows('passages')[0]?.id;
      expect(quotationsOf(workspace, 'Battle of the Trench')).toEqual([
        {
          translation: 'Remember the favour of God.',
          original: ARABIC_33,
          reference: { text: "Qur'an 33:9-10" },
          passageId,
        },
      ]);
    });

    it('keep their Arabic and reference without a passage, and re-import unchanged', async () => {
      const { workspace, run } = setup();
      const file = {
        events: [
          {
            slug: 'trench',
            title: 'Trench',
            body: `> Remember.\n> ${ARABIC_33}\n> — Qur'an 33:9-10`,
          },
        ],
      };
      const first = await run(json(file));
      expect(first.status).toBe('imported');
      expect(quotationsOf(workspace, 'Trench')).toEqual([
        { translation: 'Remember.', original: ARABIC_33, reference: { text: "Qur'an 33:9-10" } },
      ]);
      expect((await run(json(file))).status).toBe('unchanged');
    });
  });

  describe('as a spreadsheet', () => {
    const sheet = [
      'reference,arabic,transliteration,translation,note,links,era',
      `96:1-5,${ARABIC_96},iqraʾ,Read in the name of your Lord.,"The **first** verses.",first-revelation:revealed_during,`,
      `33:9-10,${ARABIC_33},,Remember the favour of God.,,trench:revealed_during; first-revelation:about,`,
      `96:6,${ARABIC_96},,Truly man transgresses.,,,meccan-phase`,
    ].join('\n');

    it('is read from its reference column, and re-importing it changes nothing', async () => {
      const { workspace, run } = setup();
      await run(json({ events }));
      const response = await run(csv(sheet));
      expect(response).toMatchObject({ status: 'imported', errors: [], added: { passage: 3 } });
      expect(workspace.rows('passage_links')).toHaveLength(3);
      const again = await run(csv(sheet));
      expect(again).toMatchObject({ status: 'unchanged', unchanged: { passage: 3 } });
    });

    it('is read from passageId, with a sourceId column of its own that an empty cell clears', async () => {
      const { world, run } = setup();
      await run(
        json({
          sources: [{ sourceId: SOURCE, kind: 'book', title: 'A book' }],
          passages: [
            { reference: '96:1', arabic: ARABIC_96, translation: 'Read.', sourceId: SOURCE },
          ],
        }),
      );
      const id = String(world.tables.passages?.[0]?.id);
      const response = await run(csv(`passageId,sourceId\n${id},`));
      expect(response).toMatchObject({ status: 'imported', errors: [], updated: { passage: 1 } });
      expect(world.tables.passage_versions?.at(-1)?.source_id).toBeNull();
    });

    it('says which link is not event:relation, and which relation is unknown', async () => {
      const { run, messages } = setup();
      const response = await run(
        csv(
          [
            'reference,arabic,translation,links',
            `96:1,${ARABIC_96},x,trench`,
            `96:2,${ARABIC_96},x,trench:wrote`,
          ].join('\n'),
        ),
      );
      expect(messages(response).map(([section, row, column]) => [section, row, column])).toEqual([
        ['passages', 2, 'links'],
        ['passages', 3, 'links.0.relation'],
      ]);
    });
  });
});
