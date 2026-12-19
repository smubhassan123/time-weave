import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Home } from '@/server/public/home';

import HomePage from './page';

const current = vi.hoisted(() => ({ home: vi.fn() }));
vi.mock('@/server/public/current-home', () => ({ getCurrentHome: current.home }));

const ALI = '00000000-0000-4000-8000-000000000001';
const UMAYYADS = '00000000-0000-4000-8000-000000000002';
const WEAVE = '00000000-0000-4000-8000-000000000003';
const PATH = '00000000-0000-4000-8000-000000000004';

const life = (
  id: string,
  name: string,
  extra: Partial<Home['tabs'][number]['lives'][number]> = {},
) => ({
  id,
  name,
  arabic: undefined,
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  summary: null,
  events: 3,
  lifespan: null,
  ...extra,
});

const home: Home = {
  release: 5,
  tabs: [
    { type: 'person', lives: [life(ALI, 'ʿAlī', { arabic: 'علي' })] },
    { type: 'polity', lives: [life(UMAYYADS, 'The Umayyads')] },
  ],
  weaves: [
    {
      id: WEAVE,
      title: 'The four caliphs',
      href: `/r/5/weave?entities=${ALI}&mode=lanes`,
      count: 4,
      kind: 'lives',
    },
  ],
  paths: [{ id: PATH, title: 'From Mecca to Medina', href: `/r/5/paths/${PATH}`, events: 11 }],
  index: { lives: { [ALI]: { name: 'ʿAlī', total: 3 } }, paths: {} },
};

const ISOLATE = /<bdi lang="ar" dir="rtl"[^>]*>([^<]*)<\/bdi>/g;
const isolated = (html: string) => [...html.matchAll(ISOLATE)].map((match) => match[1] ?? '');
const words = (html: string) => html.replaceAll(/<[^>]+>/g, '');

const render = async () => renderToStaticMarkup(await HomePage());

describe('the home page', () => {
  beforeEach(() => {
    current.home.mockReset();
  });

  it('shows the headline, the sections, and links pinned to the live release', async () => {
    current.home.mockResolvedValue(home);
    const html = await render();
    expect(html).toContain('Start reading');
    expect(html).toContain('People');
    expect(html).toContain('Empires');
    expect(html).toContain(`href="/r/5/v2/lives/${ALI}/read"`);
    expect(html).toContain('How Siyar works');
    expect(html).toContain('Or open a weave');
    expect(html).toContain('4 lives ›');
    expect(html).toContain('The author’s tellings');
    expect(html).toContain('11 events ›');
    expect(html).toContain(`href="/r/5/paths/${PATH}"`);
    expect(html).not.toContain('Tribes');
  });

  it('opens with Siyar as a dictionary entry, the new intro and the three steps, in the new words', async () => {
    current.home.mockResolvedValue(home);
    const html = await render();
    expect(isolated(html)).toContain('سِيَر');
    expect(html).toMatch(
      /<h1[^>]*><span aria-hidden="true">si·yar<\/span><span class="visually-hidden">Siyar<\/span> <bdi[^>]*>سِيَر<\/bdi><\/h1>/,
    );
    expect(words(html)).toContain('/ˈsɪ.jar/ n. pl. (sing. sīra سِيرَة)');
    expect(isolated(html)).toContain('سِيرَة');
    expect(html).toMatch(/<ol[^>]*>.*Biographies; written accounts of a life\..*<\/ol>/s);
    expect(html).toContain('Lives, and the way they were lived.');
    expect(html).toContain('Journeys; paths travelled.');
    expect(words(html)).toContain('[Arabic, from sāra, to go, to travel.]');
    expect(html).not.toContain('The plural of sīra');
    expect(html).toContain('Read the early history of Islam, curated from authentic sources.');
    expect(html).toContain('Jump to any moment');
    expect(html).toContain(
      'Go to any year or period and see who was alive and what was happening.',
    );
    for (const gone of [
      'Islamic history · the first collection',
      'Start with a life',
      'Stop at any moment',
      'how old they were',
      'instead of choosing a date',
      'The early history of Islam,',
    ]) {
      expect(html).not.toContain(gone);
    }
  });

  it('has no "Continue reading" in the server HTML, whatever the reader has saved', async () => {
    current.home.mockResolvedValue(home);
    expect(await render()).not.toContain('Continue reading');
  });

  it('shows only the headline and how it works before a release is published', async () => {
    current.home.mockResolvedValue(null);
    const html = await render();
    expect(html).toContain('Siyar');
    expect(html).toContain('How Siyar works');
    for (const hidden of ['Start reading', 'Or open a weave', 'tellings', 'All lives']) {
      expect(html).not.toContain(hidden);
    }
  });

  it('leaves out a section the release has nothing for', async () => {
    current.home.mockResolvedValue({ ...home, tabs: [], weaves: [] });
    const html = await render();
    expect(html).not.toContain('Start reading');
    expect(html).not.toContain('Or open a weave');
    expect(html).toContain('The author’s tellings');
  });

  it('has no reader data in the HTML', async () => {
    current.home.mockResolvedValue(home);
    expect(await render()).not.toMatch(/tw_reader|cookie/i);
  });
});
