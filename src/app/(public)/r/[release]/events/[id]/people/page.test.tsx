import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { EventPeople } from '@/server/public/people';

import PeoplePage, { generateMetadata } from './page';

const mocks = vi.hoisted(() => ({ cast: vi.fn() }));
vi.mock('../../../open-link', async () => ({
  openLink: (await import('../../../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/read-life', () => ({ getEventCast: mocks.cast }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  useRouter: () => ({ push: vi.fn() }),
}));

const HIJRA = '00000000-0000-4000-8000-0000000000e1';
const PROPHET = '00000000-0000-4000-8000-0000000000a1';
const ABU_BAKR = '00000000-0000-4000-8000-0000000000a2';
const person = (id: string, name: string) => ({
  id,
  type: 'person' as const,
  name,
  arabic: null,
  honorificKey: null,
  avatarKey: null,
});

const cast: EventPeople = {
  release: 4,
  event: { id: HIJRA, title: 'The Hijra' },
  dates: { ah: 'Rabīʿ I, 1 AH', ce: '622 CE' },
  life: person(PROPHET, 'The Prophet'),
  composition: {
    people: 9,
    groups: 0,
    roles: [
      { role: 'leader', roleLabel: 'Led the journey', count: 1 },
      { role: 'companion', roleLabel: 'Companion', count: 8 },
    ],
  },
  participants: {
    items: [
      {
        entityId: PROPHET,
        eventId: HIJRA,
        role: 'leader',
        roleLabel: 'Led the journey',
        headline: 'Left by night',
      },
      {
        entityId: ABU_BAKR,
        eventId: HIJRA,
        role: 'companion',
        roleLabel: 'Companion',
        headline: 'Shared the cave',
      },
    ],
    entities: [person(PROPHET, 'The Prophet'), person(ABU_BAKR, 'Abu Bakr')],
    total: 9,
    nextCursor: 'next.cursor',
  },
};

const render = async (search: { life?: string } = {}, params: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await PeoplePage({
      params: Promise.resolve({ release: '4', id: HIJRA, ...params }),
      searchParams: Promise.resolve(search),
    }),
  );

describe('everyone in an event', () => {
  beforeEach(() => {
    mocks.cast.mockReset().mockResolvedValue(cast);
  });

  it('names the event, its date, and how many took part', async () => {
    const html = await render({ life: PROPHET });
    expect(mocks.cast).toHaveBeenCalledWith(4, HIJRA, PROPHET);
    expect(html).toContain('<h1');
    expect(html).toContain('Everyone in this event');
    expect(html).toContain('The Hijra');
    expect(html).toContain('<span class="date-ah">Rabīʿ I, 1 AH</span>');
    expect(html).toContain('9 people, with the part each played');
  });

  it('lists the cast with a search, chips by part played, and the life in view locked in', async () => {
    const html = await render({ life: PROPHET });
    expect(html).toContain('Find a person or role');
    expect(html).toContain('>All 9<');
    expect(html).toContain('>Companion 8<');
    expect(html).toContain('Shared the cave');
    expect(html).toContain('0 selected · The Prophet is already in your view');
  });

  it('closes to the life’s reading page when it came from one, else to the event', async () => {
    expect(await render({ life: PROPHET })).toContain(`href="/r/4/lives/${PROPHET}/read/${HIJRA}"`);
    mocks.cast.mockResolvedValue({ ...cast, life: null });
    const html = await render();
    expect(mocks.cast).toHaveBeenLastCalledWith(4, HIJRA, null);
    expect(html).toContain(`href="/r/4/events/${HIJRA}"`);
    expect(html).not.toContain('is already in your view');
  });

  it('reads a person as them on the life’s page, or on the event’s own page', async () => {
    expect(await render({ life: PROPHET })).toContain(
      `href="/r/4/lives/${PROPHET}/read/${HIJRA}?as=${ABU_BAKR}"`,
    );
    mocks.cast.mockResolvedValue({ ...cast, life: null });
    expect(await render()).toContain(`href="/r/4/events/${HIJRA}?as=${ABU_BAKR}"`);
  });

  it('is not found for a bad address, and for an event the release does not have', async () => {
    await expect(render({}, { release: '0' })).rejects.toThrow('NOT_FOUND');
    await expect(render({}, { id: 'nope' })).rejects.toThrow('NOT_FOUND');
    mocks.cast.mockResolvedValue(null);
    await expect(render()).rejects.toThrow('NOT_FOUND');
  });

  it('is titled with the event and the page', async () => {
    const params = Promise.resolve({ release: '4', id: HIJRA });
    expect(await generateMetadata({ params, searchParams: Promise.resolve({}) })).toEqual({
      title: titled('The Hijra', 'Everyone in this event').title,
    });
    mocks.cast.mockResolvedValue(null);
    expect(await generateMetadata({ params, searchParams: Promise.resolve({}) })).toEqual({});
  });
});
