import { describe, expect, it } from 'vitest';

import { FILTERS_PER_REQUEST, IDS_PER_REQUEST, inChunks } from './in-chunks';

const numbers = (count: number) => Array.from({ length: count }, (_, index) => index);

describe('inChunks', () => {
  it('reads each chunk and joins the answers in the order of the chunks', async () => {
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

  it('puts 150 ids in a chunk unless told otherwise', async () => {
    const sizes: number[] = [];
    await inChunks(numbers(400), (chunk) => {
      sizes.push(chunk.length);
      return Promise.resolve(chunk);
    });
    expect(IDS_PER_REQUEST).toBe(150);
    expect(sizes).toEqual([150, 150, 100]);
    expect(FILTERS_PER_REQUEST).toBeLessThan(IDS_PER_REQUEST);
  });

  it('reads the chunks at once, a few at a time', async () => {
    let inFlight = 0;
    let most = 0;
    const answers = await inChunks(
      numbers(10),
      async (chunk) => {
        inFlight += 1;
        most = Math.max(most, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight -= 1;
        return chunk;
      },
      1,
    );
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(4);
    expect(answers).toEqual(numbers(10));
  });

  it('keeps the order when a later chunk answers first', async () => {
    const answers = await inChunks(
      [1, 2, 3],
      async (chunk) => {
        await new Promise((resolve) => setTimeout(resolve, 20 - 5 * (chunk[0] ?? 0)));
        return chunk;
      },
      1,
    );
    expect(answers).toEqual([1, 2, 3]);
  });

  it('fails when a chunk fails', async () => {
    await expect(
      inChunks(
        [1, 2, 3],
        (chunk) => (chunk[0] === 2 ? Promise.reject(new Error('no')) : Promise.resolve(chunk)),
        1,
      ),
    ).rejects.toThrow('no');
  });
});
