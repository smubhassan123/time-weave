import { hrefs } from '@/shared/model';
import type { ContinueIndex, ReaderProgress } from '@/shared/model';

/** What "Continue reading" shows and where it goes. */
export interface ContinueTarget {
  readonly scope: ReaderProgress['scope'];
  readonly id: string;
  /** The life's or path's name in the current release. */
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: ContinueIndex['lives'][string]['honorific'];
  /** The title of the event when it was read. */
  readonly title: string;
  readonly position: number;
  readonly total: number;
  readonly href: string;
}

/**
 * The most recent place the reader stopped whose life or path is still in the current release.
 * Progress names its scope and event by id, so it survives a new release: the link is built with
 * the current release number, and a scope the release no longer has is skipped. `null` when
 * nothing can be continued.
 */
export function resolveContinue(
  progress: readonly ReaderProgress[],
  index: ContinueIndex,
  release: number,
): ContinueTarget | null {
  for (const saved of progress) {
    const place = { id: saved.id, title: saved.title };
    if (saved.scope === 'path') {
      const path = index.paths[saved.id];
      if (path !== undefined) {
        return {
          ...place,
          scope: 'path',
          name: path.title,
          arabic: undefined,
          honorific: undefined,
          position: Math.min(saved.position, path.total),
          total: path.total,
          href: hrefs.path(release, saved.id, saved.target),
        };
      }
      continue;
    }
    const life = index.lives[saved.id];
    if (life !== undefined) {
      return {
        ...place,
        scope: 'life',
        name: life.name,
        arabic: life.arabic,
        honorific: life.honorific,
        position: Math.min(saved.position, life.total),
        total: life.total,
        href: hrefs.lifeReading(release, saved.id, saved.target),
      };
    }
  }
  return null;
}
