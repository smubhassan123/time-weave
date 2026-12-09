import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { Person } from '@/server/public/person';
import { honorifics } from '@/shared/conventions';
import { strings } from '@/shared/strings';

import { openAsWritten } from '../../testing/open-link';

import PersonPage, { generateMetadata } from './page';

const mocks = vi.hoisted(() => ({ person: vi.fn(), open: vi.fn() }));
vi.mock('../../open-link', () => ({ openLink: mocks.open }));
vi.mock('@/server/public/read-person', () => ({ getLifePerson: mocks.person }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));

const LIFE = '00000000-0000-4000-8000-0000000000a1';
const OTHER = '00000000-0000-4000-8000-0000000000b1';
const PHASE = '00000000-0000-4000-8000-0000000000c1';
const FIRST = '00000000-0000-4000-8000-0000000000e1';
const PATH = '00000000-0000-4000-8000-0000000000d1';

const person: Person = {
  release: 4,
  id: LIFE,
  type: 'person',
  name: 'Abu Bakr',
  arabic: 'أبو بكر',
  honorific: honorifics.companion.forms,
  entityType: 'person',
  honorificKey: 'companion',
  avatarKey: null,
  summary: 'A cloth merchant of Mecca.',
  aboutHtml: null,
  parts: [{ part: 'kunya', value: 'Abū Bakr' }],
  alsoKnownAs: ['al-ʿAtīq'],
  events: 31,
  glance: [
    {
      kind: 'born',
      years: null,
      when: { ah: '572–574 CE', ce: 'Sometime between 572 CE and 574 CE' },
      range: true,
      wordings: [],
      sources: [],
    },
    { kind: 'chapter', id: PHASE, title: 'The Meccan years', when: { ah: '1 AH', ce: '610 CE' } },
    { kind: 'continues' },
  ],
  lived: { lunar: 'Lived about 61 to 63 lunar years', solar: 'Lived about 59 to 61 solar years' },
  chapters: [
    {
      id: PHASE,
      title: 'The Meccan years',
      office: false,
      when: { ah: '1 AH', ce: '610 CE' },
      events: 9,
      firstEventId: FIRST,
    },
  ],
  sharedMost: [
    {
      id: OTHER,
      name: 'ʿUmar',
      arabic: 'عمر',
      honorific: undefined,
      entityType: 'person',
      honorificKey: null,
      avatarKey: null,
      shared: 4,
    },
  ],
  undated: { total: 3, named: [{ id: FIRST, title: 'Frees Bilāl', readable: true }] },
  paths: [{ id: PATH, title: 'From Mecca to Medina', steps: 11 }],
  sources: [
    {
      id: '00000000-0000-4000-8000-0000000000f1',
      kind: 'book',
      title: 'al-Ṭabaqāt al-Kubrā',
      author: 'Ibn Saʿd',
      locator: null,
      citationLocator: null,
      pdfHref: null,
      url: null,
      note: null,
    },
  ],
};

const render = async (params: { release?: string; id?: string } = {}) =>
  renderToStaticMarkup(
    await PersonPage({
      params: Promise.resolve({ release: '4', id: LIFE, ...params }),
      searchParams: Promise.resolve({}),
    }),
  );

describe('the person page', () => {
  beforeEach(() => {
    mocks.person.mockReset();
    mocks.person.mockResolvedValue(person);
    mocks.open.mockReset();
    mocks.open.mockImplementation(openAsWritten);
  });

  describe('an old link', () => {
    it('opens the life by the id or slug of the path, in the address of this page', async () => {
      mocks.open.mockResolvedValue({ kind: 'open', release: 4, ids: [LIFE], notice: null });
      await render({ id: 'abu-bakr' });
      const [input] = mocks.open.mock.calls[0] as [
        {
          release: string;
          refs: unknown;
          address: (release: number, ids: [string]) => unknown;
        },
      ];
      expect(input.release).toBe('4');
      expect(input.refs).toEqual([{ type: 'entity', ref: 'abu-bakr' }]);
      expect(input.address(9, [LIFE])).toEqual({ pathname: `/r/9/lives/${LIFE}`, query: {} });
    });

    it('shows the notice it brought the reader with', async () => {
      mocks.open.mockResolvedValue({
        kind: 'open',
        release: 4,
        ids: [LIFE],
        notice: {
          edition: false,
          moved: {
            from: 'Abu Bakr al-Siddiq',
            to: { title: 'Abu Bakr', href: `/r/4/lives/${LIFE}` },
          },
        },
      });
      const html = await render();
      expect(html).toContain('“Abu Bakr al-Siddiq” was merged into ');
      expect(html).toContain('<h1');
    });

    it('is a notice, not a missing page, for a life the author retired', async () => {
      mocks.open.mockResolvedValue({ kind: 'archived', type: 'entity', title: 'The Lost Tribe' });
      const html = await render();
      expect(html).toContain('“The Lost Tribe” is no longer in the collection');
      expect(mocks.person).not.toHaveBeenCalled();
    });
  });

  it('reads the person in the release of the path, and nothing of the reader', async () => {
    await render();
    expect(mocks.person).toHaveBeenCalledWith(4, LIFE);
  });

  it('has the head, the glance, the chapters, who shared the most, and the sources', async () => {
    const html = await render();
    expect(html).toContain('<h1');
    expect(html).toContain('A cloth merchant of Mecca.');
    expect(html).toContain('Life at a glance');
    expect(html).toContain('The Meccan years');
    expect(html).toContain('Shared the most with');
    expect(html).toContain('Ibn Saʿd, al-Ṭabaqāt al-Kubrā');
    expect(html).toContain('Also known as');
    expect(html).toContain('Reading paths with this life');
    expect(html).toContain('Continues');
  });

  it('links every way on: the lives list, reading, a chapter, the weave, the undated events, and a path', async () => {
    const html = await render();
    for (const href of [
      '/lives',
      `/r/4/lives/${LIFE}/read`,
      `/r/4/lives/${LIFE}/read/${FIRST}`,
      `/r/4/weave?entities=${LIFE},${OTHER}&amp;mode=lanes`,
      `/r/4/weave?entities=${LIFE}&amp;mode=lanes`,
      `/r/4/lives/${LIFE}/undated`,
      `/r/4/paths/${PATH}`,
    ]) {
      expect(html).toContain(`href="${href}"`);
    }
    // The reading bar on a phone and the buttons on the web are the same two links.
    expect(html.match(new RegExp(`href="/r/4/lives/${LIFE}/read"`, 'g'))).toHaveLength(1);
  });

  it('has an About under the summary only when the author wrote one', async () => {
    const without = await render();
    expect(without).not.toContain(strings.person.about.heading);

    mocks.person.mockResolvedValue({
      ...person,
      aboutHtml: '<p dir="auto">Tall and lean.</p><p dir="auto">Known for his patience.</p>',
    });
    const html = await render();
    expect(html).toContain(strings.person.about.heading);
    expect(html.indexOf('A cloth merchant of Mecca.')).toBeLessThan(
      html.indexOf(strings.person.about.heading),
    );
    expect(html).toContain('Tall and lean.');
    expect(html).toContain('Known for his patience.');
    // Under the two links, which a long About never pushes down.
    expect(html.indexOf('Weave beside someone')).toBeLessThan(
      html.indexOf(strings.person.about.heading),
    );
  });

  it('leaves out the sections a life has nothing for', async () => {
    mocks.person.mockResolvedValue({
      ...person,
      summary: null,
      aboutHtml: null,
      parts: [],
      alsoKnownAs: [],
      chapters: [],
      sharedMost: [],
      undated: { total: 0, named: [] },
      paths: [],
      sources: [],
      events: 0,
    });
    const html = await render();
    for (const heading of [
      'Chapters',
      'Shared the most with',
      'Also known as',
      'Sources for this life',
    ]) {
      expect(html).not.toContain(heading);
    }
    expect(html).not.toContain('/undated');
    expect(html).not.toContain('/read"');
    expect(html).toContain('Life at a glance');
  });

  it('is a 404 for a life or a release that is not there, and for a bad path', async () => {
    mocks.person.mockResolvedValue(null);
    await expect(render()).rejects.toThrow('NOT_FOUND');
    await expect(render({ release: 'x' })).rejects.toThrow('NOT_FOUND');
    await expect(render({ id: 'not-an-id' })).rejects.toThrow('NOT_FOUND');
  });

  it('is titled with the name of the life, and not at all for an address that is not an id', async () => {
    mocks.person.mockResolvedValue(person);
    const params = (id: string) => Promise.resolve({ release: '4', id });
    expect(await generateMetadata({ params: params(LIFE) })).toEqual(titled('Abu Bakr'));
    expect(await generateMetadata({ params: params('abu-bakr') })).toEqual({});
    mocks.person.mockResolvedValue(null);
    expect(await generateMetadata({ params: params(LIFE) })).toEqual({});
  });
});
