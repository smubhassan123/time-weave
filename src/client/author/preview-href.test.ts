import { describe, expect, it } from 'vitest';

import { MAX_SELECTED_ENTITIES } from '@/shared/model';

import { previewOfEvent, previewOfLife } from './preview-href';

describe('where the preview opens', () => {
  it('reads a life on its reading page, in the preview', () => {
    expect(previewOfLife('abc')).toBe('/author/preview/v2/lives/abc/read');
  });

  it('weaves the lives of an event, each once, with the event open', () => {
    expect(previewOfEvent('e1', ['a1', 'b2', 'a1', ''])).toBe(
      '/author/preview/weave?entities=a1,b2&mode=lanes&open=e1',
    );
  });

  it('weaves no more lives than a weave draws', () => {
    const many = Array.from(
      { length: MAX_SELECTED_ENTITIES + 5 },
      (_, index) => `p${String(index)}`,
    );
    const href = previewOfEvent('e1', many);
    expect(href.split('entities=')[1]?.split('&')[0]?.split(',')).toHaveLength(
      MAX_SELECTED_ENTITIES,
    );
  });

  it('opens the page of an event nobody takes part in', () => {
    expect(previewOfEvent('e1', [])).toBe('/author/preview/events/e1');
  });
});
