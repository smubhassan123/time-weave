import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { Home } from '@/server/public/home';
import type { Lives } from '@/server/public/lives';
import type { SuggestedWeaves } from '@/server/public/suggested-weaves';

import WeavesPage, { metadata } from './page';

const current = vi.hoisted(() => ({ home: vi.fn(), lives: vi.fn(), suggested: vi.fn() }));
vi.mock('@/server/public/current-home', () => ({ getCurrentHome: current.home }));
vi.mock('@/server/public/current-lives', () => ({ getCurrentLives: current.lives }));
vi.mock('@/server/public/current-suggested-weaves', () => ({
  getCurrentSuggestedWeaves: current.suggested,
}));

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

const home = (weaves: Home['weaves']): Home => ({
  release: 5,
  tabs: [],
  weaves,
  paths: [],
  index: { lives: {}, paths: {} },
});

const listed = (id: string, name: string, arabic?: string) => ({
  id,
  name,
  arabic,
  aliases: [],
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  events: 4,
  lifespan: null,
});
const lives: Lives = {
  release: 5,
  tabs: [
    {
      type: 'person',
      lives: [listed(A, 'Muhammad'), listed(B, 'Abū Bakr', 'أبو بكر')],
    },
  ],
};
const suggested: SuggestedWeaves = {
  release: 5,
  weaves: [
    {
      lives: [
        { id: A, name: 'Muhammad' },
        { id: B, name: 'Abū Bakr' },
      ],
      shared: 12,
    },
  ],
};

const render = async (searchParams: Record<string, string | string[] | undefined> = {}) =>
  renderToStaticMarkup(await WeavesPage({ searchParams: Promise.resolve(searchParams) }));

describe('the weaves page', () => {
  beforeEach(() => {
    for (const mock of Object.values(current)) {
      mock.mockReset();
    }
    current.home.mockResolvedValue(home([]));
    current.lives.mockResolvedValue(lives);
    current.suggested.mockResolvedValue(suggested);
  });

  it('opens with the picker of lives, then the suggested weaves, each opening its comparison', async () => {
    const html = await render();
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain('type="search"');
    expect(html).toContain('aria-label="Include Muhammad"');
    expect(html.indexOf('type="search"')).toBeLessThan(html.indexOf('>Try one of these</h2>'));
    expect(html).toContain('Muhammad with Abū Bakr');
    expect(html).toContain('12 shared events');
    expect(html).toContain(`href="/r/5/weave?entities=${A},${B}&amp;mode=lanes"`);
    expect(html).not.toContain('Weaves in this release');
    expect(metadata).toEqual(titled('Weaves'));
  });

  it('links to the new weave, which opens on its own landing', async () => {
    const html = await render();
    expect(html).toContain('<a class="');
    expect(html).toMatch(/<a [^>]*href="\/weaves\/v2"[^>]*>Open the new weave<\/a>/);
    expect(html.match(/Open the new weave/g)).toHaveLength(1);
  });

  it('lists the featured weaves of the live release after the suggestions, none left out', async () => {
    current.home.mockResolvedValue(
      home([
        {
          id: 'w1',
          title: 'The first four caliphs',
          href: '/r/5/weave?entities=a,b,c,d&mode=lanes',
          count: 4,
          kind: 'lives',
        },
        {
          id: 'w2',
          title: 'The Umayyads and ʿAbbāsids',
          href: '/r/5/weave?entities=u,a&mode=lanes',
          count: 2,
          kind: 'polities',
        },
      ]),
    );
    const html = await render();
    expect(html.indexOf('>Try one of these</h2>')).toBeLessThan(
      html.indexOf('>Weaves in this release</h2>'),
    );
    expect(html).toContain('href="/r/5/weave?entities=a,b,c,d&amp;mode=lanes"');
    expect(html).toContain('4 lives');
    expect(html).toContain('2 polities');
  });

  it('opens with the lives of ?entities= picked, and the weave ready', async () => {
    const html = await render({ entities: `${B},${A}` });
    expect(html).toContain('aria-label="Remove Abū Bakr"');
    expect(html).toContain('Weave 2 lives together');
    expect(html).toContain(`href="/r/5/weave?entities=${B},${A}&amp;mode=lanes"`);
  });

  it('opens with one life alone when one is picked', async () => {
    const html = await render({ entities: A });
    expect(html).toContain('Weave 1 life<');
    expect(html).toContain(`href="/r/5/weave?entities=${A}&amp;mode=lanes"`);
  });

  it('leaves out lives the release does not have, and a query that is not a list of lives', async () => {
    const gone = '00000000-0000-4000-8000-0000000000ff';
    expect(await render({ entities: `${gone},${A}` })).toContain(
      `href="/r/5/weave?entities=${A}&amp;mode=lanes"`,
    );
    for (const entities of ['not an id', [A, B]]) {
      const html = await render({ entities });
      expect(html).toContain('type="search"');
      expect(html).toContain('Pick a life to weave');
    }
  });

  it('shows only the picker when nothing is suggested or featured', async () => {
    current.suggested.mockResolvedValue({ release: 5, weaves: [] });
    const html = await render();
    expect(html).toContain('type="search"');
    expect(html).not.toContain('Try one of these');
    expect(html).not.toContain('Weaves in this release');
  });

  it('says so when nothing is published yet', async () => {
    current.home.mockResolvedValue(null);
    current.lives.mockResolvedValue(null);
    current.suggested.mockResolvedValue(null);
    const html = await render();
    expect(html).toContain('No lives are published yet.');
    expect(html).not.toContain('type="search"');
    expect(html).not.toContain('href="/r/');
  });
});
