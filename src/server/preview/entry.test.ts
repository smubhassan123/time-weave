import { describe, expect, it } from 'vitest';

import { previewEntryHref } from './entry';

const reposOf = (ids: readonly string[]) => ({
  entities: { list: () => Promise.resolve(ids.map((id) => ({ id }))) },
});

describe('the entry of the preview', () => {
  it('is the weave of the first life, in the preview', async () => {
    const href = await previewEntryHref(reposOf(['a1', 'b2']));
    expect(href).toBe('/author/preview/weave?entities=a1&mode=lanes');
  });

  it('is nothing before the first life', async () => {
    expect(await previewEntryHref(reposOf([]))).toBeNull();
  });
});
