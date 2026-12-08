import 'server-only';

import type { Manifest } from '@/server/release/manifest';
import type { AssetRepo, AttachmentRepo } from '@/server/repo';

/**
 * The files of the author's preview (M70): an asset is served only when the plan holds it, as
 * `tw_released_asset` holds it for a release. That is a verified asset attached to the current
 * revision of an event the plan holds, or shown in the story of such an event or in the About of
 * such a person. The bytes come through the same download path as a published release's.
 */
export function createPreviewFiles(
  manifest: Pick<Manifest, 'eventAssets' | 'texts' | 'assets'>,
  files: Pick<AttachmentRepo, 'download'>,
): {
  readonly assets: Pick<AssetRepo, 'released'>;
  readonly files: Pick<AttachmentRepo, 'download'>;
} {
  const held = new Set([
    ...manifest.eventAssets.map((attached) => attached.asset_id),
    ...manifest.texts
      .filter(({ owner }) => owner.type === 'event' || owner.type === 'entity')
      .flatMap(({ images }) => images.map((image) => image.assetId)),
  ]);
  return {
    assets: {
      released: (_releaseId, assetId) => {
        const asset = held.has(assetId) ? manifest.assets.get(assetId) : undefined;
        return Promise.resolve(
          asset?.status === 'verified'
            ? {
                storage_key: asset.storage_key,
                media_type: asset.media_type,
                content_hash: asset.content_hash,
              }
            : null,
        );
      },
    },
    files,
  };
}
