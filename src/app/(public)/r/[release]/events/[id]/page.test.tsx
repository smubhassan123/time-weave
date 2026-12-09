import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { ReadingEvent } from '@/shared/model';

import EventPage, { generateMetadata } from './page';

const mocks = vi.hoisted(() => ({ reading: vi.fn(), central: vi.fn() }));
vi.mock('../../open-link', async () => ({
  openLink: (await import('../../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/read-life', () => ({
  getEventReading: mocks.reading,
  getEventDefaultPerspective: mocks.central,
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  useRouter: () => ({ push: vi.fn() }),
}));

const BADR = '00000000-0000-4000-8000-0000000000e1';
const ALI = '00000000-0000-4000-8000-0000000000a1';
const ABU_BAKR = '00000000-0000-4000-8000-0000000000a2';
const DUELS = '00000000-0000-4000-8000-0000000000e2';
const names = (id: string, name: string) => ({
  id,
  type: 'person' as const,
  name,
  arabic: null,
  honorificKey: null,
  avatarKey: null,
});
const window = { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false };

const reading: ReadingEvent = {
  release: 4,
  event: {
    id: BADR,
    slug: 'badr',
    title: 'Battle of Badr',
    titleAr: null,
    kind: 'momentary',
    displayClass: 'event',
    summary: null,
    bodyHtml: '<p>They met at the wells.</p>',
    look: 'default',
    attachments: [],
    place: null,
    timing: { start: window, end: window, status: 'bounded', basis: 'source', explanationId: null },
    explanations: [],
    sources: [],
    passages: [],
  },
  perspective: null,
  parts: [],
  dates: { ah: '2 AH', ce: '624 CE' },
  dateWordings: [],
  dateSources: [],
  age: null,
  claims: [{ kind: 'date', dates: { ah: '2 AH', ce: '624 CE' }, basis: 'From the sources.' }],
  readAs: [names(ALI, 'ʿAlī')],
  readAsText: [],
  within: [
    {
      id: DUELS,
      title: 'The opening single combats',
      years: null,
      people: [names(ALI, 'ʿAlī')],
      participants: 1,
      takenPartIn: false,
    },
  ],
  comparisons: [],
  participants: {
    items: [
      { entityId: ALI, eventId: BADR, role: 'combatant', roleLabel: 'Combatant', headline: null },
    ],
    entities: [names(ALI, 'ʿAlī')],
    total: 1,
    nextCursor: null,
  },
  composition: {
    people: 1,
    groups: 0,
    roles: [{ role: 'combatant', roleLabel: 'Combatant', count: 1 }],
  },
};

const render = async (search: { as?: string } = {}, params: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await EventPage({
      params: Promise.resolve({ release: '4', id: BADR, ...params }),
      searchParams: Promise.resolve(search),
    }),
  );

describe('an event on its own', () => {
  beforeEach(() => {
    mocks.reading.mockReset().mockResolvedValue(reading);
    mocks.central.mockReset().mockResolvedValue(null);
  });

  it('is read as everyone by default, with no life', async () => {
    const html = await render();
    expect(mocks.reading).toHaveBeenCalledWith(4, BADR, null, null);
    expect(html).toContain('Battle of Badr');
    expect(html).toContain('They met at the wells.');
    expect(html).not.toContain('Their part');
    expect(html).toContain('Everyone at Battle of Badr');
  });

  it('shows the author’s wording of the date under the date line, and nothing when there is none', async () => {
    expect(await render()).not.toContain('As the sources put it');
    mocks.reading.mockResolvedValue({ ...reading, dateWordings: ['17 Ramaḍān, on a Friday'] });
    const html = await render();
    expect(html).toContain('As the sources put it:');
    expect(html).toContain('17 Ramaḍān, on a Friday');
  });

  describe('with files attached', () => {
    const PHOTO = '00000000-0000-4000-8000-0000000000f1';
    const REPORT = '00000000-0000-4000-8000-0000000000f2';
    const attachments = [
      { assetId: REPORT, mediaType: 'application/pdf', caption: 'The excavation report' },
      { assetId: PHOTO, mediaType: 'image/jpeg', caption: 'The wells' },
    ];
    const withFiles = (look: string) => ({
      ...reading,
      event: { ...reading.event, look, attachments },
    });

    it('draws one of the event’s own images behind the title for the look from an image', async () => {
      mocks.reading.mockResolvedValue(withFiles('event_image'));
      const html = await render();
      // The first image, never the PDF, through the release-keyed asset route.
      expect(html).toContain(`--look-image:url(&quot;/r/4/assets/${PHOTO}&quot;)`);
    });

    it('draws no image for any other look', async () => {
      mocks.reading.mockResolvedValue(withFiles('night_stars'));
      expect(await render()).not.toContain('--look-image');
    });

    it('lists a PDF to open, which is never shown inside the page', async () => {
      mocks.reading.mockResolvedValue(withFiles('default'));
      const html = await render();
      expect(html).toContain(`<a href="/r/4/assets/${REPORT}">The excavation report</a>`);
      expect(html).not.toContain(`href="/r/4/assets/${PHOTO}"`);
    });
  });

  describe('with passages tied to it', () => {
    const TRENCH_VERSE = '00000000-0000-4000-8000-0000000000b1';
    const ABOUT_VERSE = '00000000-0000-4000-8000-0000000000b2';
    const SAID = '00000000-0000-4000-8000-0000000000b3';
    const passages = [
      {
        id: TRENCH_VERSE,
        kind: 'quran' as const,
        reference: '33:9-10',
        relation: 'revealed_during' as const,
        translation: 'Remember the favour when armies came',
      },
      {
        id: ABOUT_VERSE,
        kind: 'quran' as const,
        reference: '8:1-4',
        relation: 'about' as const,
        translation: 'They ask you about the spoils',
      },
      {
        id: SAID,
        kind: 'hadith' as const,
        reference: 'Bukhari 1',
        relation: 'said_during' as const,
        translation: 'Actions are by intentions',
      },
    ];

    it('shows nothing about passages when there are none', async () => {
      const html = await render();
      expect(html).not.toContain('Revealed in this event');
      expect(html).not.toContain('Said in this event');
      expect(html).not.toContain('Passages about this event');
    });

    it('lists what was revealed, what was said, and what is about the event, each linked to its page', async () => {
      mocks.reading.mockResolvedValue({ ...reading, event: { ...reading.event, passages } });
      const html = await render();
      const section = (heading: string) =>
        html.slice(html.indexOf(heading)).split('</section>')[0] ?? '';
      expect(section('Revealed in this event')).toContain(`href="/r/4/passages/${TRENCH_VERSE}"`);
      expect(section('Revealed in this event')).toContain('33:9-10');
      expect(section('Revealed in this event')).not.toContain('8:1-4');
      expect(section('Said in this event')).toContain(`href="/r/4/passages/${SAID}"`);
      expect(section('Said in this event')).toContain('Actions are by intentions');
      expect(section('Passages about this event')).toContain(`href="/r/4/passages/${ABOUT_VERSE}"`);
      expect(section('Passages about this event')).toContain('8:1-4');
    });

    it('lists them in every read-as view of the event, not only for everyone', async () => {
      mocks.reading.mockResolvedValue({
        ...reading,
        event: { ...reading.event, passages },
        perspective: names(ALI, 'ʿAlī'),
      });
      const html = await render({ as: ALI });
      expect(html).toContain('Revealed in this event');
      expect(html).toContain(`href="/r/4/passages/${TRENCH_VERSE}"`);
    });

    it('leaves out a section that has no passage', async () => {
      mocks.reading.mockResolvedValue({
        ...reading,
        event: { ...reading.event, passages: passages.slice(0, 1) },
      });
      const html = await render();
      expect(html).toContain('Revealed in this event');
      expect(html).not.toContain('Said in this event');
      expect(html).not.toContain('Passages about this event');
    });
  });

  it('is read as one of its participants with `as`, and as everyone for `everyone`', async () => {
    await render({ as: ALI });
    expect(mocks.reading).toHaveBeenLastCalledWith(4, BADR, ALI, null);
    await render({ as: 'everyone' });
    expect(mocks.reading).toHaveBeenLastCalledWith(4, BADR, null, null);
    await render({ as: 'junk' });
    expect(mocks.reading).toHaveBeenLastCalledWith(4, BADR, null, null);
  });

  it('gives each listed source one anchor for the citations, even when two lists hold it', async () => {
    const both = {
      id: '00000000-0000-4000-8000-0000000000d1',
      kind: 'book' as const,
      title: 'Sīrat Ibn Hishām',
      author: null,
      citationLocator: null,
      pdfHref: null,
      locator: null,
      url: null,
      note: null,
    };
    const only = { ...both, id: '00000000-0000-4000-8000-0000000000d2', title: 'Lecture' };
    const part = {
      entityId: ALI,
      eventId: BADR,
      role: 'combatant',
      roleLabel: 'Combatant',
      headline: null,
      narrativeHtml: null,
      sources: [both],
    };
    mocks.reading.mockResolvedValue({
      ...reading,
      event: { ...reading.event, sources: [both, only] },
      perspective: ALI,
      parts: [part],
    });
    const html = await render({ as: ALI });
    expect(html.match(new RegExp(`id="source-${both.id}"`, 'g'))).toHaveLength(1);
    expect(html.match(new RegExp(`id="source-${only.id}"`, 'g'))).toHaveLength(1);
  });

  it('has no chrome of a life: no contents, no position, no page turns', async () => {
    const html = await render();
    expect(html).not.toContain('Contents of this life');
    expect(html).not.toContain('Turn the page');
    expect(html).not.toContain('Tip: the');
    expect(html).not.toContain('event 1 of');
  });

  it('switches the perspective with links to this same page', async () => {
    const html = await render();
    expect(html).toContain(`href="/r/4/events/${BADR}?as=${ALI}"`);
    expect(html).toContain(`href="/r/4/events/${BADR}/people"`);
    expect(html).toContain('Someone else…');
  });

  describe('with a central figure', () => {
    beforeEach(() => {
      mocks.central.mockResolvedValue(ALI);
    });

    it('opens read as that person when the address says no one', async () => {
      await render();
      expect(mocks.reading).toHaveBeenCalledWith(4, BADR, ALI, null);
    });

    it('is still read as the person the reader picks, and as everyone when they pick everyone', async () => {
      await render({ as: ABU_BAKR });
      expect(mocks.reading).toHaveBeenLastCalledWith(4, BADR, ABU_BAKR, null);
      await render({ as: 'everyone' });
      expect(mocks.reading).toHaveBeenLastCalledWith(4, BADR, null, null);
    });

    it('says `everyone` in the link to everyone, since no query now means the central figure', async () => {
      const html = await render();
      expect(html).toContain(`href="/r/4/events/${BADR}?as=everyone"`);
    });
  });

  it('opens a sub-event as the event on its own', async () => {
    expect(await render()).toContain(`href="/r/4/events/${DUELS}"`);
    mocks.reading.mockResolvedValue({
      ...reading,
      perspective: names(ABU_BAKR, 'Abu Bakr'),
      within: reading.within.map((sub) => ({ ...sub, takenPartIn: true })),
    });
    expect(await render({ as: ABU_BAKR })).toContain(`href="/r/4/events/${DUELS}?as=${ABU_BAKR}"`);
  });

  it('is not found for a bad address, and for an event the release does not have', async () => {
    await expect(render({}, { release: '0' })).rejects.toThrow('NOT_FOUND');
    await expect(render({}, { id: 'not-an-id' })).rejects.toThrow('NOT_FOUND');
    mocks.reading.mockResolvedValue(null);
    await expect(render()).rejects.toThrow('NOT_FOUND');
  });

  it('is titled with the event', async () => {
    const params = Promise.resolve({ release: '4', id: BADR });
    expect(await generateMetadata({ params, searchParams: Promise.resolve({}) })).toEqual({
      title: titled('Battle of Badr').title,
    });
    mocks.reading.mockResolvedValue(null);
    expect(await generateMetadata({ params, searchParams: Promise.resolve({}) })).toEqual({});
  });
});
