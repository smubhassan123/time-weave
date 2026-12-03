import { describe, expect, it } from 'vitest';

import { videoEmbedUrl } from './video-embed';

describe('the player of a video', () => {
  it('plays only the cited span, from the provider’s no-cookie host', () => {
    const url = videoEmbedUrl({
      provider: 'youtube',
      videoId: 'abc_123-X',
      start: '252',
      end: '570',
    });
    expect(url).not.toBeNull();
    const parsed = new URL(url ?? '');
    expect(parsed.origin).toBe('https://www.youtube-nocookie.com');
    expect(parsed.pathname).toBe('/embed/abc_123-X');
    expect(parsed.searchParams.get('start')).toBe('252');
    expect(parsed.searchParams.get('end')).toBe('570');
    expect(parsed.searchParams.get('autoplay')).toBe('1');
  });

  it('plays to the end of the video when the citation names no end', () => {
    const url = videoEmbedUrl({ provider: 'youtube', videoId: 'abc', start: '0', end: undefined });
    expect(new URL(url ?? '').searchParams.has('end')).toBe(false);
  });

  it('embeds nothing for another provider or an id that is not one', () => {
    expect(
      videoEmbedUrl({ provider: 'vimeo', videoId: 'abc', start: '0', end: undefined }),
    ).toBeNull();
    expect(
      videoEmbedUrl({ provider: 'youtube', videoId: 'a"><script>', start: '0', end: undefined }),
    ).toBeNull();
  });
});
