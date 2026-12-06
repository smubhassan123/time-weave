import 'server-only';

import type { CitedSource, ReleasedDateRule } from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import { hrefs } from '@/shared/model';
import type { Source } from '@/shared/model';
import type { Json } from '@/shared/types';

import type { PublicDeps } from './deps';
import { citedSourceIds } from './rich-text';
import { sourceOf } from './views';

/**
 * The sources as a page shows them. A source's PDF is linked only when the release holds the
 * file (an event attachment or a text that shows it): a source never publishes a file by itself.
 */
async function viewsOf(
  deps: PublicDeps,
  release: PublishedRelease,
  records: readonly CitedSource[],
): Promise<Source[]> {
  const fileIds = [
    ...new Set(records.flatMap((record) => (record.asset_id === null ? [] : [record.asset_id]))),
  ];
  const held = new Set(
    (
      await Promise.all(
        fileIds.map(async (id) => ((await deps.repos.assets.released(release.id, id)) ? [id] : [])),
      )
    ).flat(),
  );
  return records.map((record) =>
    sourceOf(
      record,
      record.asset_id !== null && held.has(record.asset_id)
        ? hrefs.asset(release.number, record.asset_id)
        : null,
    ),
  );
}

/**
 * What a page lists as the sources of one record (FU-175): the sources linked to it, then the
 * ones its rich texts cite (`refs.sources`) that it does not link, each once, so every citation
 * in the text leads to an entry. `texts` are the `refs` of the record's rich-text fields.
 */
export async function listedSources(
  deps: PublicDeps,
  release: PublishedRelease,
  linked: readonly CitedSource[],
  texts: readonly (Json | null)[],
): Promise<Source[]> {
  const known = new Set(linked.map((record) => record.source_id));
  const unlinked = citedSourceIds(texts).filter((id) => !known.has(id));
  const found = unlinked.length === 0 ? [] : await deps.repos.content.sources(release, unlinked);
  const cited = unlinked.flatMap((id) => {
    const record = found.find((candidate) => candidate.source_id === id);
    return record === undefined ? [] : [{ ...record, citation_locator: null }];
  });
  return viewsOf(deps, release, [...linked, ...cited]);
}

/**
 * The sources the date rules of one end of an event cite ("Cited for the date"), each once, to
 * show under the date. `rules` are the date rules of that end (`dateRulesOf`).
 */
export async function dateSources(
  deps: PublicDeps,
  release: PublishedRelease,
  rules: readonly ReleasedDateRule[],
): Promise<Source[]> {
  if (rules.length === 0) {
    return [];
  }
  const cited = await deps.repos.content.sourcesOf(
    release,
    rules.map((rule) => ({ type: 'timing_rule', id: rule.rule_id, revision: rule.revision })),
  );
  const records = rules.flatMap((rule) => cited.get(`timing_rule:${rule.rule_id}`) ?? []);
  return viewsOf(
    deps,
    release,
    records.filter(
      (record, index) =>
        records.findIndex((other) => other.source_id === record.source_id) === index,
    ),
  );
}
