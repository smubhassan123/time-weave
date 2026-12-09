import 'server-only';

import type { MemoryRelease } from '@/server/release/testing/memory-release';
import type { createRepositories } from '@/server/repo';
import { createMemoryWorkspace } from '@/server/workspace/testing/memory-workspace';

/**
 * The repositories the author services read and write, over the in-memory release world: what
 * `createRepositories` returns, as far as `checkWorkspace`, `publish`, `verifyRelease`, and the
 * operation and release reads use them. What the release world does not read one record at a
 * time (a version, its attachments and links, as a discard compares them) comes from the memory
 * workspace over the same rows.
 */
export function authorRepositories(world: MemoryRelease) {
  const repos = world.deps.repos;
  const verify = world.verifyDeps.repos;
  const { operations, siteState } = world.publishDeps;
  const reads = {
    ...repos,
    ...verify,
    assets: { ...repos.assets, ...verify.assets },
    results: { ...repos.results, ...verify.results },
    operations: {
      ...operations,
      get: (id: string) => Promise.resolve(world.operations.find((row) => row.id === id) ?? null),
    },
    siteState,
    workingCopies: {
      save: (copy: { updated_at: string }) => Promise.resolve(copy),
      remove: () => Promise.resolve(),
    },
    releases: {
      ...repos.releases,
      ...verify.releases,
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
  } as Record<string, object>;
  const records = createMemoryWorkspace(world.tables).deps.repos as unknown as Record<
    string,
    object
  >;
  return Object.fromEntries(
    [...new Set([...Object.keys(records), ...Object.keys(reads)])].map((key) => [
      key,
      { ...records[key], ...reads[key] },
    ]),
  ) as unknown as ReturnType<typeof createRepositories>;
}
