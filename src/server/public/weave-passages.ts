import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import { starterEras } from '@/shared/conventions';
import { compareText } from '@/shared/helpers';
import { comparePassageReferences, passageEraKeySchema, passageKindSchema } from '@/shared/model';
import type { PassageKind, PassageRelation, WeavePassage, WeavePassages } from '@/shared/model';

import { dateNotesOf } from './date-notes';
import type { PublicDeps } from './deps';
import { collectionsOf, eraEventsOf, referenceOf, referenceText } from './passages';
import { summariesOf } from './views';

/** The link that says when a passage was revealed or said; an `about` link places nothing. */
const PLACING: Record<PassageKind, PassageRelation> = {
  quran: 'revealed_during',
  hadith: 'said_during',
};

/**
 * What the weave's bands need of every passage of the release (M56), whichever lives are on the
 * weave: the events each was revealed or said during, or its era's period event, with their
 * resolved timing and date notes, so a passage is placed as the event is. A passage takes its
 * time from its events and has none of its own; an event the release cannot place stays
 * unplaced and the weave draws nothing for it.
 */
export async function getWeavePassages(
  deps: PublicDeps,
  release: PublishedRelease,
): Promise<WeavePassages> {
  const { content, timing } = deps.repos;
  const [found, allLinks] = await Promise.all([
    content.releasedPassages(release, {}),
    content.passageLinks(release, {}),
  ]);
  const known = new Set(found.map((passage) => passage.passage_id));
  const links = allLinks.filter((link) => known.has(link.passage_id));
  const eraKeys = found.flatMap((passage) => (passage.era_key === null ? [] : [passage.era_key]));
  const [collections, eraEvents] = await Promise.all([
    collectionsOf(deps, found),
    eraEventsOf(deps, release, eraKeys),
  ]);

  const linksOf = Map.groupBy(links, (link) => link.passage_id);
  const placedAt = (passage: (typeof found)[number]): string[] => {
    const relation = PLACING[passageKindSchema.parse(passage.kind)];
    return [
      ...new Set(
        (linksOf.get(passage.passage_id) ?? [])
          .filter((link) => link.relation === relation)
          .map((link) => link.event_id),
      ),
    ].sort(compareText);
  };
  const eventIds = [...new Set([...found.flatMap(placedAt), ...eraEvents.values()])];
  const resolved = await timing.resolved(release, eventIds);
  const [events, dateRules] = await Promise.all([
    summariesOf(deps, release, resolved),
    content.dateRules(release, eventIds),
  ]);
  // The era is the period event the release defines it by; without one the passage is not placed.
  const periods = new Set(
    events.filter((event) => event.displayClass === 'period').map((event) => event.id),
  );

  const passages = found
    .map((passage) => ({ passage, reference: referenceOf(passage) }))
    .sort(
      (a, b) =>
        comparePassageReferences(a.reference, b.reference) ||
        compareText(a.passage.passage_id, b.passage.passage_id),
    )
    .map(({ passage, reference }): WeavePassage => {
      const eraKey = passage.era_key === null ? null : passageEraKeySchema.parse(passage.era_key);
      const eraEventId = eraKey === null ? undefined : eraEvents.get(eraKey);
      return {
        id: passage.passage_id,
        kind: passageKindSchema.parse(passage.kind),
        referenceText: referenceText(reference, collections),
        eventIds: placedAt(passage),
        era:
          eraKey === null || eraEventId === undefined || !periods.has(eraEventId)
            ? null
            : {
                key: eraKey,
                name: starterEras.find((era) => era.key === eraKey)?.name ?? eraKey,
                eventId: eraEventId,
              },
      };
    });

  return {
    taggedEventIds: [...new Set(links.map((link) => link.event_id))].sort(compareText),
    passages,
    events,
    dateNotes: dateNotesOf(dateRules),
  };
}
