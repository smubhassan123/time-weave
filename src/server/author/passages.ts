import 'server-only';

import { createRepositories } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { hadithCollectionSchema, passageEditorPageSchema, readinessSchema } from '@/shared/model';
import type { NewHadithCollection, PassageEditorPage, ReleasePin } from '@/shared/model';

import { loadPassageNoteDraft } from './body-draft';
import type { BodyDraftRepos } from './body-draft';
import { candidateOf, readEntities } from './entities';
import { itemsOf, readEvents } from './events';
import type { EventPageRepos } from './events';
import { linkOfRow, listPassageCatalogFrom, passageVersionOfRow } from './passage-catalog';
import type { PassageCatalogRepos } from './passage-catalog';
import { readEditorPin } from './release-pin';
import { listSourceOptionsFrom } from './source-options';

/** The repository methods the passage pages read. A test can supply a smaller set. */
export interface PassagePageRepos extends EventPageRepos, BodyDraftRepos, PassageCatalogRepos {
  readonly passages: Pick<
    Repositories['passages'],
    | 'list'
    | 'getCurrentMany'
    | 'listAllLinks'
    | 'listCollections'
    | 'get'
    | 'getCurrent'
    | 'listLinks'
  >;
}

/**
 * What the passage editor starts from. With no `id` it is a new passage: no data, and what the
 * pickers offer. Otherwise `null` when there is no such passage or it is archived, so it is no
 * longer edited.
 */
export async function loadPassageEditor(
  repos: PassagePageRepos,
  id: string | null,
  pin: ReleasePin | null = null,
): Promise<PassageEditorPage | null> {
  const [events, entities, participations, sources, catalog] = await Promise.all([
    readEvents(repos),
    readEntities(repos),
    repos.participations.list(),
    listSourceOptionsFrom(repos),
    listPassageCatalogFrom(repos),
  ]);
  const options = {
    entities: entities.map(candidateOf),
    events: itemsOf(events, entities, participations),
    sources,
    catalog,
  };
  if (id === null) {
    return passageEditorPageSchema.parse({ data: null, options });
  }
  const [row, version] = await Promise.all([repos.passages.get(id), repos.passages.getCurrent(id)]);
  if (row?.archived_at !== null || version === null) {
    return null;
  }
  return passageEditorPageSchema.parse({
    data: {
      id,
      readiness: readinessSchema.parse(row.readiness),
      pin,
      version: passageVersionOfRow(version),
      revision: version.revision,
      links: (await repos.passages.listLinks(id, version.revision)).map(linkOfRow),
      noteDraft: await loadPassageNoteDraft(repos, id, version.revision),
    },
    options,
  });
}

export async function loadAuthorPassageEditor(
  db: SessionClient,
  id: string | null,
): Promise<PassageEditorPage | null> {
  const repos = createRepositories(db);
  return loadPassageEditor(repos, id, await readEditorPin(repos, 'passage', id));
}

/**
 * Adds a hadith collection (FU-189). A collection is reference data, not a versioned record:
 * it is one insert, which the database holds to its key and name rules, and a key that is taken
 * is a `conflict`. The key never changes and nothing deletes a collection.
 */
export async function addAuthorHadithCollection(
  db: SessionClient,
  collection: NewHadithCollection,
) {
  const added = await createRepositories(db).passages.addCollection({
    key: collection.key,
    name_en: collection.nameEn,
  });
  return hadithCollectionSchema.parse({
    key: added.key,
    nameEn: added.name_en,
    nameAr: added.name_ar,
  });
}
