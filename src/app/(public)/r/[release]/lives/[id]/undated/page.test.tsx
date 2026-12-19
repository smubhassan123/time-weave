import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Undated } from '@/server/public/undated';
import { honorifics } from '@/shared/conventions';

import UndatedPage from './page';

const mocks = vi.hoisted(() => ({ undated: vi.fn() }));
vi.mock('../../../open-link', async () => ({
  openLink: (await import('../../../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/read-person', () => ({ getLifeUndated: mocks.undated }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));

const LIFE = '00000000-0000-4000-8000-0000000000a1';
const [ACCEPTS, BILAL, AMIR, MOSQUE] = [1, 2, 3, 4].map(
  (n) => `0000000${String(n)}-0000-4000-8000-000000000000`,
) as [string, string, string, string];

const undated: Undated = {
  release: 4,
  life: {
    id: LIFE,
    name: 'Abu Bakr',
    arabic: 'أبو بكر',
    honorific: honorifics.companion.forms,
    entityType: 'person',
    honorificKey: 'companion',
    avatarKey: null,
  },
  total: 4,
  branches: [
    [
      [{ id: ACCEPTS, title: 'Accepts Islam', after: [], readable: true }],
      [
        { id: BILAL, title: 'Frees Bilāl', after: ['Accepts Islam'], readable: true },
        { id: AMIR, title: 'Frees ʿĀmir', after: ['Accepts Islam'], readable: true },
      ],
    ],
  ],
  alone: [{ id: MOSQUE, title: 'Builds a place of prayer', readable: false }],
};

const render = async (params: { release?: string; id?: string } = {}) =>
  renderToStaticMarkup(
    await UndatedPage({
      params: Promise.resolve({ release: '4', id: LIFE, ...params }),
      searchParams: Promise.resolve({}),
    }),
  );

describe('the page of undated events', () => {
  beforeEach(() => {
    mocks.undated.mockReset();
    mocks.undated.mockResolvedValue(undated);
  });

  it('reads the undated events in the release of the path', async () => {
    await render();
    expect(mocks.undated).toHaveBeenCalledWith(4, LIFE);
  });

  it('says whose events they are, and that the order is all that is known', async () => {
    const html = await render();
    expect(html).toContain('Events we can order, but not date');
    expect(html).toContain('Here, spacing shows order only, never time.');
    expect(html).toContain('Without a date');
    expect(html).toContain('Abu Bakr');
  });

  it('draws the branches and the event tied to nothing, each linked to its place in the life', async () => {
    const html = await render();
    for (const event of [ACCEPTS, BILAL, AMIR]) {
      expect(html).toContain(`href="/r/4/v2/lives/${LIFE}/read/${event}"`);
    }
    // The event tied to nothing is a phase here: counted, shown, but not an event to read.
    expect(html).toContain('Builds a place of prayer');
    expect(html).not.toContain(`/read/${MOSQUE}`);
    expect(html).toContain('Order between these is not known');
    expect(html).toContain('Not yet tied to anything dated');
    expect(html).not.toMatch(/same time|simultaneous/i);
  });

  it('has a visible Close that goes back to the person, and is a page, not a dialog', async () => {
    const html = await render();
    expect(html).toMatch(new RegExp(`<a [^>]*href="/r/4/lives/${LIFE}"[^>]*>`));
    expect(html).toContain('Close');
    expect(html).not.toContain('role="dialog"');
  });

  it('says there is nothing without a date, rather than drawing an empty order', async () => {
    mocks.undated.mockResolvedValue({ ...undated, total: 0, branches: [], alone: [] });
    const html = await render();
    expect(html).toContain('This life has no events without a date.');
    expect(html).toContain('Close');
  });

  it('is a 404 for a life or a release that is not there, and for a bad path', async () => {
    mocks.undated.mockResolvedValue(null);
    await expect(render()).rejects.toThrow('NOT_FOUND');
    await expect(render({ release: '0' })).rejects.toThrow('NOT_FOUND');
  });
});
