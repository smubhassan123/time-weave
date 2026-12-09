import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { Lives } from '@/server/public/lives';

import LivesPage, { metadata } from './page';

const current = vi.hoisted(() => ({ lives: vi.fn() }));
vi.mock('@/server/public/current-lives', () => ({ getCurrentLives: current.lives }));

const ALI = '00000000-0000-4000-8000-000000000001';
const UMAYYADS = '00000000-0000-4000-8000-000000000002';

const life = (id: string, name: string, arabic?: string) => ({
  id,
  name,
  arabic,
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  aliases: [],
  events: 3,
  lifespan: null,
});

const lives: Lives = {
  release: 5,
  tabs: [
    { type: 'person', lives: [life(ALI, 'ʿAlī', 'علي')] },
    { type: 'polity', lives: [life(UMAYYADS, 'The Umayyads')] },
  ],
};

const render = async () => renderToStaticMarkup(await LivesPage());

describe('the lives page', () => {
  beforeEach(() => {
    current.lives.mockReset();
  });

  it('lists every life of the live release, each linked to its own page', async () => {
    current.lives.mockResolvedValue(lives);
    const html = await render();
    expect(html).toContain('All lives');
    expect(html).toContain(`href="/r/5/lives/${ALI}"`);
    expect(html).toContain(`href="/r/5/lives/${UMAYYADS}"`);
    expect(html).toContain('<bdi lang="ar" dir="rtl"');
    expect(html).toContain('type="search"');
  });

  it('is titled', () => {
    expect(metadata).toEqual(titled('All lives'));
  });

  it('does not link to itself', async () => {
    current.lives.mockResolvedValue(lives);
    expect(await render()).not.toContain('href="/lives"');
  });

  it('says nothing is published before the first release', async () => {
    current.lives.mockResolvedValue(null);
    const html = await render();
    expect(html).toContain('No lives are published yet.');
    expect(html).not.toContain('href="/r/');
  });
});
