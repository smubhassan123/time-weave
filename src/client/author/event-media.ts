import { isImageMediaType } from '@/shared/model';
import type { AssetSummary, EventAsset, ImageClassification, StoryField } from '@/shared/model';

/**
 * The files attached to an event, as the editor changes them (W6t section 5). The list is the
 * form's `assets`; `ordering` is the position in it, set when the edit is made.
 */

/** The files the story holds as image blocks. */
export function inStoryIds(body: StoryField | null): ReadonlySet<string> {
  return new Set(
    (body?.doc.content ?? []).flatMap((block) =>
      block.type === 'image' ? [block.attrs.assetId] : [],
    ),
  );
}

/**
 * The list with a new file attached at the end. A file is attached once. `like` is an attached
 * file the new one stands in for (an edited drawing): it starts with that one's caption and
 * classification.
 */
export function attachFile(
  assets: readonly EventAsset[],
  file: AssetSummary,
  like?: string,
): EventAsset[] {
  if (assets.some((asset) => asset.assetId === file.id)) {
    return [...assets];
  }
  const from = assets.find((asset) => asset.assetId === like);
  return [
    ...assets,
    {
      assetId: file.id,
      caption: from?.caption ?? null,
      classification: from?.classification ?? null,
      ordering: assets.length,
    },
  ];
}

export interface FileDescription {
  readonly caption?: string | null;
  readonly classification?: ImageClassification | null;
}

/** The list with a file's caption or classification changed; a blank caption is none. */
export function describeFile(
  assets: readonly EventAsset[],
  assetId: string,
  change: FileDescription,
): EventAsset[] {
  return assets.map((asset) =>
    asset.assetId === assetId
      ? {
          ...asset,
          ...(change.caption === undefined
            ? {}
            : {
                caption:
                  change.caption === null || change.caption.trim() === '' ? null : change.caption,
              }),
          ...(change.classification === undefined ? {} : { classification: change.classification }),
        }
      : asset,
  );
}

/** The list without a file; the file itself is kept (only its place in this event goes). */
export function detachFile(assets: readonly EventAsset[], assetId: string): EventAsset[] {
  return assets
    .filter((asset) => asset.assetId !== assetId)
    .map((asset, ordering) => ({ ...asset, ordering }));
}

/** The attachments as the edit states them: in list order, each trimmed of a blank caption. */
export function attachmentsOf(assets: readonly EventAsset[]): EventAsset[] {
  return assets.map((asset, ordering) => ({
    ...asset,
    caption: asset.caption === null || asset.caption.trim() === '' ? null : asset.caption.trim(),
    ordering,
  }));
}

/** The first attached image: the one the event's page shows behind its title, when it asks to. */
export function lookImageOf(
  assets: readonly EventAsset[],
  files: ReadonlyMap<string, AssetSummary>,
): EventAsset | null {
  return (
    assets.find((asset) => {
      const file = files.get(asset.assetId);
      return file !== undefined && isImageMediaType(file.mediaType);
    }) ?? null
  );
}
