import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { Home } from '@/server/public/home';

import WeavesPage, { metadata } from './page';

const current = vi.hoisted(() => ({ home: vi.fn() }));
vi.mock('@/server/public/current-home', () => ({ getCurrentHome: current.home }));

const home = (weaves: Home['weaves']): Home => ({
  release: 5,
  tabs: [],
  weaves,
  paths: [],
  index: { lives: {}, paths: {} },
});

const render = async () => renderToStaticMarkup(await WeavesPage());

describe('the weaves page', () => {
  beforeEach(() => {
    current.home.mockReset();
  });

  it('lists the featured weaves of the live release, each opening its comparison', async () => {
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
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain('>Weaves in this release</h2>');
    expect(html).toContain('href="/r/5/weave?entities=a,b,c,d&amp;mode=lanes"');
    expect(html).toContain('4 lives');
    expect(html).toContain('2 polities');
    expect(metadata).toEqual(titled('Weaves'));
  });

  it('says so when no weave is featured, and when nothing is published yet', async () => {
    current.home.mockResolvedValue(home([]));
    expect(await render()).toContain('No weaves are featured yet.');
    current.home.mockResolvedValue(null);
    const html = await render();
    expect(html).toContain('No weaves are featured yet.');
    expect(html).not.toContain('href="/r/');
  });
});
