import 'server-only';

import { serviceRoleClient } from '@/server/supabase/service-role-client';

import { createArtifactRepo } from './artifacts';
import { createAssetRepo } from './assets';
import type { AssetRepo } from './assets';
import { createAttachmentRepo } from './attachments';
import type { AttachmentRepo } from './attachments';
import type { ArtifactRepo } from './artifacts';
import type { Db } from './db';
import { createPublicContentRepo } from './public-content';
import type { PublicContentRepo } from './public-content';
import { createPublicLinksRepo } from './public-links';
import type { PublicLinksRepo } from './public-links';
import { getCurrentRelease, getPublishedRelease } from './public-release';
import type { PublishedRelease } from './public-release';
import { createPublicTimingRepo } from './public-timing';
import type { PublicTimingRepo } from './public-timing';

/** Everything the public read API reads (ADR 0004). A service test supplies an in-memory one. */
export interface PublicRepos {
  /** The published release with this number, or a `not_found` error. */
  release(releaseNumber: number): Promise<PublishedRelease>;
  currentRelease(): Promise<PublishedRelease>;
  content: PublicContentRepo;
  links: PublicLinksRepo;
  timing: PublicTimingRepo;
  artifacts: Pick<ArtifactRepo, 'getJson'>;
  /** The files of a release: which asset it holds, and the object's bytes. */
  assets: Pick<AssetRepo, 'released'>;
  files: Pick<AttachmentRepo, 'download'>;
}

export function createPublicRepos(db: Db): PublicRepos {
  return {
    release: (number) => getPublishedRelease(db, number),
    currentRelease: () => getCurrentRelease(db),
    content: createPublicContentRepo(db),
    links: createPublicLinksRepo(db),
    timing: createPublicTimingRepo(db),
    artifacts: createArtifactRepo(db),
    assets: createAssetRepo(db),
    files: createAttachmentRepo(db),
  };
}

/**
 * The repositories of the running app: the one place that hands the service-role client to the
 * public repositories (ADR 0004, rule 1). Route handlers and services call this, never the
 * client.
 */
export function publicRepos(): PublicRepos {
  return createPublicRepos(serviceRoleClient());
}
