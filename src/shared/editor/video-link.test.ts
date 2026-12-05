import { describe, expect, it } from 'vitest';

import { storyDocSchema } from '@/shared/model';

import { formatVideoTime, parseVideoTime, parseYouTubeLink } from './video-link';

describe('parseVideoTime', () => {
  it.each([
    ['90', 90],
    ['90s', 90],
    ['1m30s', 90],
    ['1h2m3s', 3723],
    ['1:30', 90],
    ['1:02:03', 3723],
    ['0', 0],
  ])('reads %s as %i seconds', (text, seconds) => {
    expect(parseVideoTime(text)).toBe(seconds);
  });

  it.each(['', 'soon', '1:5', '-3', '1.5'])('refuses %j', (text) => {
    expect(parseVideoTime(text)).toBeNull();
  });

  it('is the inverse of formatVideoTime', () => {
    for (const seconds of [0, 9, 59, 60, 252, 3599, 3600, 3723, 36000]) {
      expect(parseVideoTime(formatVideoTime(seconds))).toBe(seconds);
    }
  });
});

describe('parseYouTubeLink', () => {
  it('keeps the start time of the link', () => {
    expect(parseYouTubeLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s')).toEqual({
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      start: 90,
      end: null,
    });
    expect(parseYouTubeLink('https://youtu.be/dQw4w9WgXcQ?t=42')).toMatchObject({ start: 42 });
  });

  it('keeps an end time that comes after the start, and drops one that does not', () => {
    expect(
      parseYouTubeLink('https://www.youtube.com/embed/dQw4w9WgXcQ?start=10&end=20'),
    ).toMatchObject({ start: 10, end: 20 });
    expect(
      parseYouTubeLink('https://www.youtube.com/embed/dQw4w9WgXcQ?start=30&end=20'),
    ).toMatchObject({ start: 30, end: null });
  });

  it('starts at the beginning when the link has no time', () => {
    expect(parseYouTubeLink(' https://www.youtube.com/shorts/dQw4w9WgXcQ ')).toMatchObject({
      start: 0,
      end: null,
    });
  });

  it('is a video block the schema accepts', () => {
    const span = parseYouTubeLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10&end=20');
    expect(span).not.toBeNull();
    const result = storyDocSchema.safeParse({
      type: 'doc',
      content: [{ type: 'video', attrs: span }],
    });
    expect(result.success).toBe(true);
  });

  it.each([
    'https://example.com/watch?v=dQw4w9WgXcQ',
    'https://vimeo.com/123456789',
    'https://www.youtube.com/watch',
    'https://www.youtube.com/watch?v=<script>',
    'javascript:alert(1)',
    'dQw4w9WgXcQ',
    'see https://youtu.be/dQw4w9WgXcQ',
  ])('leaves %j as text', (text) => {
    expect(parseYouTubeLink(text)).toBeNull();
  });
});
