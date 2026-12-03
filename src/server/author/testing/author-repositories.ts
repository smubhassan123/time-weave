import 'server-only';

import type { MemoryRelease } from '@/server/release/testing/memory-release';
import type { createRepositories } from '@/server/repo';

/**
 * The repositories the author services read and write, over the in-memory release world: what
 * `createRepositories` returns, as far as `checkWorkspace`, `publish`, and the operation and
 * release reads use them.
 */
export function authorRepositories(world: MemoryRelease) {
  const repos = world.deps.repos;
  const { operations, siteState } = world.publishDeps;
  return {
    ...repos,
    operations: {
      ...operations,
      get: (id: string) => Promise.resolve(world.operations.find((row) => row.id === id) ?? null),
    },
    siteState,
    workingCopies: {
      save: (copy: { updated_at: string }) => Promise.resolve(copy),
    },
    releases: {
      ...repos.releases,
      get: (id: string) => Promise.resolve(world.releases.find((row) => row.id === id) ?? null),
      listItems: (releaseId: string) =>
        Promise.resolve(world.items.filter((row) => row.release_id === releaseId)),
      list: (options: { published?: boolean } = {}) =>
        Promise.resolve(
          world.releases
            .filter(
              (row) =>
                options.published === undefined ||
                (row.published_at !== null) === options.published,
            )
            .reverse(),
        ),
    },
  } as unknown as ReturnType<typeof createRepositories>;
}
