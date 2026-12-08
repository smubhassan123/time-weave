import 'server-only';

import { NORMALIZER_VERSION } from '@/shared/calendar';
import { PREVIEW_RELEASE } from '@/shared/model';

import type { Db } from './db';
import { RepoError } from './errors';
import { row } from './outcome';

declare const publishedBrand: unique symbol;

/**
 * A release that is published and nothing else (ADR 0004, rule 2). Every public read takes one,
 * and only `getPublishedRelease` and `getCurrentRelease` make one, so a read cannot reach a
 * candidate. The one exception is the author's preview (M70), which `previewRelease` makes: it
 * stands for the workspace read through a plan in memory, never for a row. The public name of a
 * release is its `number`.
 */
export interface PublishedRelease {
  readonly id: string;
  readonly number: number;
  /** The version of the calendar axis the release's windows were normalized with. */
  readonly normalizerVersion: string;
  readonly [publishedBrand]: true;
}

const RELEASE_COLUMNS = 'id, number, normalizer_version, published_at';

interface ReleaseColumns {
  readonly id: string;
  readonly number: number | null;
  readonly normalizer_version: string;
  readonly published_at: string | null;
}

const at = (table: string, operation: string) => ({ table, operation });

function published(release: ReleaseColumns | null, context: ReturnType<typeof at>) {
  const number = release?.number ?? null;
  const publishedAt = release?.published_at ?? null;
  if (release === null || number === null || publishedAt === null) {
    throw new RepoError('not_found', context, 'no published release');
  }
  return {
    id: release.id,
    number,
    normalizerVersion: release.normalizer_version,
  } as PublishedRelease;
}

/**
 * The published release with this number, or a `not_found` error: a candidate has no number,
 * and an unknown number names nothing.
 */
export async function getPublishedRelease(
  db: Db,
  releaseNumber: number,
): Promise<PublishedRelease> {
  const context = at('releases', 'getPublishedRelease');
  const found = row(
    await db
      .from('releases')
      .select(RELEASE_COLUMNS)
      .eq('number', releaseNumber)
      .not('published_at', 'is', null)
      .single(),
    context,
  );
  return published(found, context);
}

/** The release the live pointer names, or a `not_found` error before the first publish. */
export async function getCurrentRelease(db: Db): Promise<PublishedRelease> {
  const context = at('site_state', 'getCurrentRelease');
  const state = row(
    await db
      .from('site_state')
      .select(`releases (${RELEASE_COLUMNS})`)
      .eq('singleton', true)
      .single(),
    context,
  );
  return published(state.releases, context);
}

/**
 * The release the author's preview reads (M70): number `PREVIEW_RELEASE`, with an id no row has.
 * Only the preview's own repositories (`src/server/preview`) accept it, and they answer from the
 * plan in memory, so it never reaches a query.
 */
export function previewRelease(): PublishedRelease {
  return {
    id: '00000000-0000-4000-8000-000000000000',
    number: PREVIEW_RELEASE,
    normalizerVersion: NORMALIZER_VERSION,
  } as PublishedRelease;
}
