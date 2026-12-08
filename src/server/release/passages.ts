import 'server-only';

import type { TableRow } from '@/server/repo';
import { passageReferenceOf } from '@/server/repo/passages';
import type { PassagePlanVersion } from '@/server/repo/passages';
import { starterEras } from '@/shared/conventions';
import {
  formatReference,
  isPlacedOnce,
  passageRelationSchema,
  PLACEMENT_MESSAGE,
  relationProblem,
} from '@/shared/model';
import type { PassageReference } from '@/shared/model';

import { readEntries } from './catalog';
import type { Entry, EventEntry, References } from './catalog';
import type { ReleaseRepos } from './deps';
import type { ItemRef, ValidationProblem } from './types';

/**
 * Passages in a release (M53). A passage is in when it is ready (or, for the preview, a draft) and not archived; one that is
 * placed neither by links nor by an era is still in (it just shows no events). Its links go with
 * it, as the pinned revision has them.
 */

export type PassageEntry = Entry<TableRow<'passages'>, PassagePlanVersion> & {
  readonly reference: PassageReference;
  /** How a message and a search result name it: "33:9-10", "Bukhari 3041". */
  readonly label: string;
  readonly links: readonly TableRow<'passage_links'>[];
};

/**
 * The ready passages with their links, and the hadith collections a reference is named with. A
 * passage whose columns do not read as a reference is a problem of the passage, not an item.
 */
export async function readPassages(
  repos: ReleaseRepos,
  problems: ValidationProblem[],
  includeDrafts = false,
): Promise<{
  readonly passages: readonly PassageEntry[];
  readonly collections: readonly TableRow<'hadith_collections'>[];
}> {
  const collections = await repos.passages.listCollections();
  const names = collections.map((collection) => ({
    key: collection.key,
    nameEn: collection.name_en,
  }));
  const ready = await readEntries(
    'passages',
    async () =>
      (await repos.passages.list()).filter((row) => includeDrafts || row.readiness === 'ready'),
    (ids) => repos.passages.getCurrentManyForPlan(ids),
    (version) => version.passage_id,
  );
  const allLinks = await repos.passages.listAllLinks();
  const passages: PassageEntry[] = [];
  for (const { row, version } of ready.values()) {
    const reference = passageReferenceOf(version);
    if (typeof reference === 'string') {
      problems.push({
        code: 'invalid_data',
        item: { type: 'passage', id: row.id },
        refers: null,
        message: `Passage ${row.id} cannot be read: ${reference}`,
      });
      continue;
    }
    passages.push({
      row,
      version,
      reference,
      label: formatReference(reference, names),
      links: allLinks.filter(
        (link) => link.passage_id === row.id && link.passage_revision === version.revision,
      ),
    });
  }
  return { passages, collections };
}

/** Whether the release defines the era: it has a period event whose slug is the era's key (plan 3.2). */
const definesEra = (events: readonly EventEntry[], key: string): boolean =>
  events.some(({ row, version }) => row.slug === key && version.display_class === 'period');

/**
 * The rules of a passage that the database cannot hold (FU-191), checked again here because a
 * hand-written row could break them: links or an era, not both; a relation that fits the kind;
 * a hadith collection that exists. And the era the passage is placed in must be one the release
 * defines, so a reader is never told a passage is "in the Meccan phase" of a release that has no
 * such phase. References to other records are checked with the rest (`checkManifest`).
 */
export function passageRuleProblems(input: {
  readonly passages: readonly PassageEntry[];
  readonly events: readonly EventEntry[];
  readonly collections: readonly TableRow<'hadith_collections'>[];
  readonly references: References;
}): ValidationProblem[] {
  const { passages, events, collections, references } = input;
  const problems: ValidationProblem[] = [];
  for (const { row, version, reference, links } of passages) {
    const item: ItemRef = { type: 'passage', id: row.id };
    const subject = references.subject('passage', row.id);
    const invalid = (message: string, refers: ValidationProblem['refers'] = null) => {
      problems.push({ code: 'invalid_data', item, refers, message });
    };
    if (!isPlacedOnce(version.era_key, links.length)) {
      invalid(`${subject} has both event links and an era: ${PLACEMENT_MESSAGE}`);
    }
    for (const link of links) {
      const problem = relationProblem(reference.kind, passageRelationSchema.parse(link.relation));
      if (problem !== null) {
        invalid(`${subject} is linked to ${references.label('event', link.event_id)}: ${problem}`, {
          type: 'event',
          id: link.event_id,
        });
      }
    }
    if (
      reference.kind === 'hadith' &&
      !collections.some((collection) => collection.key === reference.collectionKey)
    ) {
      invalid(
        `${subject} names the hadith collection “${reference.collectionKey}”, which does not exist`,
      );
    }
    if (version.era_key !== null && !definesEra(events, version.era_key)) {
      const era = starterEras.find((candidate) => candidate.key === version.era_key);
      problems.push({
        code: 'missing',
        item,
        refers: null,
        message: `${subject} is placed in the ${era?.name ?? version.era_key}, but the release has no period event with the slug “${version.era_key}” to define it (publish that event, or place the passage on the events it is about)`,
      });
    }
  }
  return problems;
}
