import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { renderRichText } from '@/shared/editor';
import type { RenderContext } from '@/shared/editor';

import { ReadingChrome } from './reading-chrome';
import type { ReadingChromeProps } from './reading-chrome';
import { RichText } from './rich-text';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const LIFE = '00000000-0000-4000-8000-0000000000a1';
const [A, B] = [1, 2].map((n) => `0000000${String(n)}-0000-4000-8000-000000000000`) as [
  string,
  string,
];

const context: RenderContext = {
  entities: {},
  events: {},
  sources: {},
  assets: { img: { src: '/r/1/assets/img', srcset: '/r/1/assets/img 1x' } },
  honorifics: {},
};

describe('RichText', () => {
  it('puts the rendered HTML in the page and marks the story for a drop cap', () => {
    const html = '<p>Once.</p>';
    expect(renderToStaticMarkup(<RichText html={html} />)).toContain(html);
    expect(renderToStaticMarkup(<RichText html={html} dropCap />)).toMatch(/dropCap/);
    expect(renderToStaticMarkup(<RichText html={html} />)).not.toMatch(/dropCap/);
  });

  it('loads nothing from a video provider until the reader presses play', () => {
    const html = renderRichText(
      {
        type: 'doc',
        content: [
          {
            type: 'video',
            attrs: { provider: 'youtube', videoId: 'abc123', start: 252, end: 570 },
          },
          { type: 'image', attrs: { assetId: 'img', caption: 'A map', width: 'column' } },
        ],
      },
      context,
    );
    const page = renderToStaticMarkup(<RichText html={html} />);
    expect(page).not.toContain('<iframe');
    expect(page).not.toContain('https://www.youtube');
    expect(page).toContain('data-start="252"');
    expect(page).toContain('data-end="570"');
    expect(page).toContain('class="video-play"');
    // Figures keep their caption, and their image loads lazily at the sizes of the release.
    expect(page).toContain('<figcaption dir="auto">A map</figcaption>');
    expect(page).toContain('loading="lazy"');
    expect(page).toContain('srcset="/r/1/assets/img 1x"');
  });
});

const row = (id: string, title: string) => ({ id, chapterId: null, title, years: null });

const props: ReadingChromeProps = {
  release: 2,
  lifeId: LIFE,
  name: 'ʿAlī',
  arabic: undefined,
  honorific: undefined,
  order: 'time',
  hasTelling: true,
  chapters: [],
  items: [row(A, 'First'), row(B, 'Second')],
  unplaced: [],
  currentId: A,
  position: 1,
  previousHref: null,
  nextHref: `/r/2/lives/${LIFE}/read/${B}`,
};

describe('ReadingChrome', () => {
  it('has real previous and next buttons, and a disabled one where there is no event', () => {
    const html = renderToStaticMarkup(<ReadingChrome {...props} />);
    expect(html).toContain('aria-label="Next event"');
    expect(html).toContain(`href="/r/2/lives/${LIFE}/read/${B}"`);
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('1 of 2');
  });

  it('opens the display settings from the Aa button', () => {
    const html = renderToStaticMarkup(<ReadingChrome {...props} />);
    expect(html).toContain('Reading settings');
    expect(html).toContain('<dialog');
    expect(html.match(/<dialog/g)).toHaveLength(1);
  });

  it('does not offer a telling the life does not have', () => {
    expect(renderToStaticMarkup(<ReadingChrome {...props} hasTelling={false} />)).not.toContain(
      'Author’s telling',
    );
  });

  it('lists no chapter heading for a life with no chapters', () => {
    expect(renderToStaticMarkup(<ReadingChrome {...props} />)).not.toContain('<h3');
  });
});
