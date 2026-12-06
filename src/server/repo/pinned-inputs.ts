import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';

import type { Db, TableRow } from './db';
import { listAll, rows } from './outcome';
import { allPinsOf, orPinned, pairsOf } from './public-pins';
import type { PublishedRelease } from './public-release';
import type { ReleaseItemType } from './releases';

/**
 * What the restore check (`verifyRelease`) reads of one published release: the revisions it
 * pins of everything the timing engine reads, and every file those revisions refer to. It
 * reads only pinned (id, revision) pairs, as the public reads do (ADR 0004, rule 2), but whole,
 * where a public read asks for one page. Nothing of the workspace's current state is read.
 */

export type PinnedEntity = Pick<TableRow<'entities'>, 'id' | 'lifespan_event_id'> &
  Pick<TableRow<'entity_versions'>, 'is_ongoing' | 'about_refs'>;
export type PinnedEvent = Pick<TableRow<'event_versions'>, 'kind' | 'body_refs'> & {
  readonly id: string;
};
export type PinnedParticipation = Pick<
  TableRow<'participations'>,
  'id' | 'entity_id' | 'event_id' | 'role_key'
> &
  Pick<TableRow<'participation_versions'>, 'implied_rules_enabled'>;
export type PinnedAttachment = Pick<TableRow<'event_assets'>, 'event_id' | 'asset_id'>;

const at = (table: string, operation: string) => ({ table, operation });

export function createPinnedInputRepo(db: Db) {
  const allPins = (release: PublishedRelease, type: ReleaseItemType) =>
    allPinsOf(db, release, type);

  return {
    /** Every entity the release pins, with its lifespan event and the pinned revision's fields. */
    async entities(release: PublishedRelease): Promise<PinnedEntity[]> {
      const pins = await allPins(release, 'entity');
      const identities = await inChunks([...pins.keys()], async (chunk) =>
        rows(
          await db
            .from('entities')
            .select('id, lifespan_event_id')
            .in('id', chunk)
            .limit(chunk.length),
          at('entities', 'pinnedEntities'),
        ),
      );
      const versions = await inChunks(pairsOf(pins), async (chunk) =>
        rows(
          await db
            .from('entity_versions')
            .select('entity_id, is_ongoing, about_refs')
            .or(orPinned('entity_id', chunk))
            .limit(chunk.length),
          at('entity_versions', 'pinnedEntities'),
        ),
      );
      const byId = new Map(versions.map((version) => [version.entity_id, version]));
      return identities.flatMap((identity) => {
        const version = byId.get(identity.id);
        return version === undefined
          ? []
          : [{ ...identity, is_ongoing: version.is_ongoing, about_refs: version.about_refs }];
      });
    },

    /** Every event the release pins, with the pinned revision's kind. */
    async events(release: PublishedRelease): Promise<PinnedEvent[]> {
      const pins = await allPins(release, 'event');
      return (
        await inChunks(pairsOf(pins), async (chunk) =>
          rows(
            await db
              .from('event_versions')
              .select('event_id, kind, body_refs')
              .or(orPinned('event_id', chunk))
              .limit(chunk.length),
            at('event_versions', 'pinnedEvents'),
          ),
        )
      ).map(({ event_id: id, ...version }) => ({ id, ...version }));
    },

    /** Every participation the release pins, with its entity, event, role, and whether its roles imply rules. */
    async participations(release: PublishedRelease): Promise<PinnedParticipation[]> {
      const pins = await allPins(release, 'participation');
      const identities = await inChunks([...pins.keys()], async (chunk) =>
        rows(
          await db
            .from('participations')
            .select('id, entity_id, event_id, role_key')
            .in('id', chunk)
            .limit(chunk.length),
          at('participations', 'pinnedParticipations'),
        ),
      );
      const versions = await inChunks(pairsOf(pins), async (chunk) =>
        rows(
          await db
            .from('participation_versions')
            .select('participation_id, implied_rules_enabled')
            .or(orPinned('participation_id', chunk))
            .limit(chunk.length),
          at('participation_versions', 'pinnedParticipations'),
        ),
      );
      const byId = new Map(versions.map((version) => [version.participation_id, version]));
      return identities.flatMap((identity) => {
        const version = byId.get(identity.id);
        return version === undefined
          ? []
          : [{ ...identity, implied_rules_enabled: version.implied_rules_enabled }];
      });
    },

    /** The pinned revision of every timing rule the release holds, whole (the model reads them). */
    async rules(release: PublishedRelease): Promise<TableRow<'timing_rule_versions'>[]> {
      const pins = await allPins(release, 'timing_rule');
      return inChunks(pairsOf(pins), async (chunk) =>
        rows(
          await db
            .from('timing_rule_versions')
            .select()
            .or(orPinned('rule_id', chunk))
            .limit(chunk.length),
          at('timing_rule_versions', 'pinnedRules'),
        ),
      );
    },

    /** The files attached to the event revisions the release pins. */
    async attachments(release: PublishedRelease): Promise<PinnedAttachment[]> {
      const pins = await allPins(release, 'event');
      return inChunks(pairsOf(pins), async (chunk) =>
        listAll(
          () =>
            db
              .from('event_assets')
              .select('event_id, asset_id')
              .or(orPinned('event_id', chunk))
              .order('event_id')
              .order('asset_id'),
          at('event_assets', 'pinnedAttachments'),
        ),
      );
    },
  };
}

export type PinnedInputRepo = ReturnType<typeof createPinnedInputRepo>;
