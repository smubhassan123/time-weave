import { describe, expect, it } from 'vitest';

import { inChunks } from './in-chunks';

describe('inChunks', () => {
  it('reads each chunk in order and joins the answers', async () => {
    const seen: number[][] = [];
    const answers = await inChunks(
      [1, 2, 3, 4, 5],
      (chunk) => {
        seen.push(chunk);
        return Promise.resolve(chunk.map((n) => n * 10));
      },
      2,
    );
    expect(seen).toEqual([[1, 2], [3, 4], [5]]);
    expect(answers).toEqual([10, 20, 30, 40, 50]);
  });

  it('reads nothing for no items', async () => {
    const answers = await inChunks([], () => Promise.reject(new Error('never called')));
    expect(answers).toEqual([]);
  });
});
