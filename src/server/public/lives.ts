import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import type { EntityType } from '@/shared/model';

import type { PublicDeps } from './deps';
import { lifeTabs, releasedLives } from './home';
import type { HomeLife } from './home';

/**
 * A row of the page of all lives: what a row shows (a card without its summary), and the other
 * names the filter looks through.
 */
export interface ListedLife extends Omit<HomeLife, 'summary'> {
  readonly aliases: readonly string[];
}

export interface ListedTab {
  readonly type: EntityType;
  readonly lives: readonly ListedLife[];
}

/** What the page of all lives shows of one release (W1's "All lives"). */
export interface Lives {
  readonly release: number;
  /** Every life, a tab for each kind that has any. */
  readonly tabs: readonly ListedTab[];
}

/** Every life of the release as a row, with the home page's order and none left out. */
export async function getLives(deps: PublicDeps, release: PublishedRelease): Promise<Lives> {
  const { entities, counts } = await releasedLives(deps, release);
  const aliasesOf = new Map(entities.map((entity) => [entity.id, entity.version.aliases]));
  const tabs = await lifeTabs(deps, release, entities, counts, Infinity);
  return {
    release: release.number,
    tabs: tabs.map(({ type, lives }) => ({
      type,
      lives: lives.map(({ summary: _summary, ...life }) => ({
        ...life,
        aliases: aliasesOf.get(life.id) ?? [],
      })),
    })),
  };
}

/** Every life of the release in one list, the kinds one after another in the order of the tabs. */
export const listedLives = (lives: Lives): readonly ListedLife[] =>
  lives.tabs.flatMap((tab) => tab.lives);

/** The ids that are lives of the release, in the order given and each once, without those in `except`. */
export function knownLifeIds(
  lives: readonly ListedLife[],
  ids: readonly string[],
  except: readonly string[] = [],
): string[] {
  const known = new Set(lives.map((life) => life.id));
  return ids.filter(
    (id, index) => known.has(id) && !except.includes(id) && ids.indexOf(id) === index,
  );
}
