import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { RepoError, createRepositories } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { compareText, normalizeSearchText } from '@/shared/helpers';
import { personEventSchema } from '@/shared/model';
import type { PersonEvent } from '@/shared/model';

/** The repository methods the "Their events" query reads. A test can supply a smaller set. */
export interface EntityEventsRepos {
  readonly events: Pick<Repositories['events'], 'list' | 'getCurrentMany'>;
  readonly participations: Pick<Repositories['participations'], 'listByEntity' | 'getCurrentMany'>;
  readonly roles: Pick<Repositories['roles'], 'list'>;
  readonly sources: Pick<Repositories['sources'], 'listLinksForTarget'>;
}

/**
 * Every event an entity takes part in (M51, "Their events"): its active participations joined
 * with each event's latest version, so a draft event and an archived event are listed too (the
 * public API only knows the published ones). One row for each event, with the entity's roles in
 * it; what each part is missing is read from the part's current revision. Rows are by title; the
 * editor puts them in time order, since the dates come from the rules' plan, not from here.
 */
export async function loadEntityEvents(
  repos: EntityEventsRepos,
  entityId: string,
): Promise<PersonEvent[]> {
  const parts = await repos.participations.listByEntity(entityId);
  const versions = new Map(
    (
      await inChunks(
        parts.map((part) => part.id),
        (ids) => repos.participations.getCurrentMany(ids),
      )
    ).map((version) => [version.participation_id, version]),
  );
  const eventIds = new Set(parts.map((part) => part.event_id));
  const events = (await repos.events.list({ includeArchived: true })).filter((row) =>
    eventIds.has(row.id),
  );
  const eventVersions = new Map(
    (
      await inChunks(
        events.map((row) => row.id),
        (ids) => repos.events.getCurrentMany(ids),
      )
    ).map((version) => [version.event_id, version]),
  );
  const roleLabels = new Map(
    (await repos.roles.list({ includeArchived: true })).map((role) => [role.key, role.label]),
  );

  // One request per participation, all at once; Promise.all keeps the order.
  const cited = new Map(
    await Promise.all(
      parts.map(async (part) => {
        const version = versions.get(part.id);
        const links =
          version === undefined
            ? []
            : await repos.sources.listLinksForTarget('participation', part.id, version.revision);
        return [part.id, links.length > 0] as const;
      }),
    ),
  );

  const rows = events.map((row): PersonEvent => {
    const version = eventVersions.get(row.id);
    if (version === undefined) {
      throw new RepoError(
        'not_found',
        { table: 'event_versions', operation: 'getCurrentMany' },
        `${row.id} has no version`,
      );
    }
    const own = parts
      .filter((part) => part.event_id === row.id)
      .map((part) => {
        const current = versions.get(part.id);
        if (current === undefined) {
          throw new RepoError(
            'not_found',
            { table: 'participation_versions', operation: 'getCurrentMany' },
            `${part.id} has no version`,
          );
        }
        return { part, current };
      })
      .sort(
        (a, b) =>
          a.current.editorial_order - b.current.editorial_order ||
          compareText(a.part.id, b.part.id),
      );
    const headlines = own.flatMap(({ current }) => {
      const headline = current.headline?.trim() ?? '';
      return headline === '' ? [] : [headline];
    });
    return personEventSchema.parse({
      eventId: row.id,
      title: version.title,
      readiness: row.readiness,
      archived: row.archived_at !== null,
      roles: own.map(({ current }) => {
        const named = current.role_label?.trim() ?? '';
        return named === '' ? (roleLabels.get(current.role_key) ?? current.role_key) : named;
      }),
      headlines,
      missing: {
        headline: headlines.length === 0,
        narrative: own.every(({ current }) => current.narrative === null),
        source: own.every(({ part }) => cited.get(part.id) !== true),
      },
    });
  });
  return rows.sort(
    (a, b) =>
      compareText(normalizeSearchText(a.title), normalizeSearchText(b.title)) ||
      compareText(a.eventId, b.eventId),
  );
}

export function loadAuthorEntityEvents(
  db: SessionClient,
  entityId: string,
): Promise<PersonEvent[]> {
  return loadEntityEvents(createRepositories(db), entityId);
}
