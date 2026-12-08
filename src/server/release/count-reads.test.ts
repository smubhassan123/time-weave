import { describe, expect, it } from 'vitest';

import { createStageTimer } from '@/server/helpers/stage-timer';

import { countReads } from './count-reads';

describe('counting the reads of the repositories', () => {
  const repos = {
    entities: {
      list: () => Promise.resolve([1, 2, 3]),
      get: (id: string) => Promise.resolve(id === 'a' ? { id } : null),
    },
    roles: { list: () => Promise.resolve([] as number[]) },
  };

  it('counts each read and its rows, and answers what the repository answers', async () => {
    const timer = createStageTimer();
    const counted = countReads(repos, timer);

    expect(await counted.entities.list()).toEqual([1, 2, 3]);
    expect(await counted.entities.get('a')).toEqual({ id: 'a' });
    expect(await counted.entities.get('b')).toBeNull();
    expect(await counted.roles.list()).toEqual([]);

    expect(timer.timings()).toMatchObject({ requests: 4, rows: 4 });
  });

  it('passes the arguments on, and counts nothing for a read that fails', async () => {
    const timer = createStageTimer();
    const counted = countReads(
      { events: { get: (id: string) => Promise.reject(new Error(`no ${id}`)) } },
      timer,
    );
    await expect(counted.events.get('x')).rejects.toThrow('no x');
    expect(timer.timings()).toMatchObject({ requests: 0, rows: 0 });
  });
});
