import 'server-only';

import { authorRepositories } from '@/server/author/testing/author-repositories';
import { createMemoryRelease } from '@/server/release/testing/memory-release';
import type { Repositories } from '@/server/repo';
import { createMemoryWorkspace } from '@/server/workspace/testing/memory-workspace';
import { importRequestSchema } from '@/shared/model';
import type { ImportFormat, ImportRequest } from '@/shared/model';

/**
 * A memory workspace an import can be run against and then checked and published: the release
 * world's repositories for reading, and the workspace service's for writing, over the same rows.
 */
export function createImportWorld() {
  const world = createMemoryRelease();
  const workspace = createMemoryWorkspace(world.tables);
  const reads = authorRepositories(world) as unknown as Record<string, object>;
  const writes = workspace.deps.repos as unknown as Record<string, object>;
  // The release world holds the live pointer and the releases, so its repositories win for those.
  const ofWorld = new Set(['siteState', 'releases']);
  const repos = Object.fromEntries(
    [...new Set([...Object.keys(reads), ...Object.keys(writes)])].map((key) => [
      key,
      ofWorld.has(key) ? { ...writes[key], ...reads[key] } : { ...reads[key], ...writes[key] },
    ]),
  ) as unknown as Repositories;
  return { world, workspace, repos };
}

/** Uuids that are easy to tell apart: the first one a world makes ends in 1. */
export function sequentialIds(): () => string {
  let next = 0;
  return () => `10000000-0000-4000-8000-${String((next += 1)).padStart(12, '0')}`;
}

export function importRequest(fileName: string, format: ImportFormat, text: string): ImportRequest {
  return importRequestSchema.parse({ fileName, format, text });
}
