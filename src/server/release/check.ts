import 'server-only';

import { REASON } from './catalog';
import type { RefType } from './catalog';
import type { Manifest } from './manifest';
import type { ItemRef, ValidationProblem } from './types';

/**
 * Plan 7.5 step 3 and 7.10: every reference of every item in the release leads to something in
 * the release, and every image is complete. All problems are listed, not only the first, so the
 * author can fix them together. It reads only the manifest, and writes nothing.
 */
export function checkManifest(manifest: Manifest): ValidationProblem[] {
  const { references } = manifest;
  const problems: ValidationProblem[] = [...manifest.problems];

  const subjectOf = (from: ItemRef): string => references.subject(from.type, from.id);

  /**
   * The `subject` (by default the item itself) refers to a record of `type`: a problem when
   * the release does not hold it.
   */
  const refer = (
    from: ItemRef,
    verb: string,
    type: RefType,
    id: string,
    subject = subjectOf(from),
  ): void => {
    const status = references.status(type, id);
    if (status === 'in_release') {
      return;
    }
    const redirect = status === 'archived' ? references.redirectOf(type, id) : null;
    const instead =
      redirect === null
        ? ''
        : ` (it leads to ${references.label(type, redirect)}: use that instead)`;
    problems.push({
      code: status,
      item: from,
      refers: { type, id },
      message: `${subject} ${verb} ${references.label(type, id)}, which ${REASON[status]}${instead}`,
    });
  };

  const ruleOwner = (id: string): ItemRef => ({ type: 'timing_rule', id });
  for (const { row, version } of manifest.rules) {
    if (version.event_b_id !== null) {
      refer(ruleOwner(row.id), 'refers to', 'event', version.event_b_id);
    }
  }

  for (const { row, version } of manifest.events) {
    if (version.place_id !== null) {
      refer({ type: 'event', id: row.id }, 'takes place at', 'place', version.place_id);
    }
  }

  for (const { row, version, items } of manifest.readingPaths) {
    const path: ItemRef = { type: 'reading_path', id: row.id };
    if (version.perspective_entity_id !== null) {
      refer(path, 'is told from the perspective of', 'entity', version.perspective_entity_id);
    }
    for (const item of items) {
      refer(path, `has a step (${String(item.position + 1)}) at`, 'event', item.event_id);
      if (item.perspective_entity_id !== null) {
        refer(
          path,
          `has a step (${String(item.position + 1)}) told from the perspective of`,
          'entity',
          item.perspective_entity_id,
        );
      }
    }
  }

  for (const { row, version } of manifest.comparisons) {
    for (const entityId of version.entity_ids) {
      refer({ type: 'featured_comparison', id: row.id }, 'compares', 'entity', entityId);
    }
  }

  for (const link of manifest.sourceLinks) {
    refer(link.target, 'cites', 'source', link.sourceId);
  }

  for (const text of manifest.texts) {
    const { owner, where, derived, images } = text;
    const own = `The ${where} of ${references.label(owner.type, owner.id)}`;
    for (const id of derived.refs.entities) {
      refer(owner, 'mentions', 'entity', id, own);
    }
    for (const id of derived.refs.events) {
      refer(owner, 'links to', 'event', id, own);
    }
    for (const id of derived.refs.sources) {
      refer(owner, 'cites', 'source', id, own);
    }
    for (const image of images) {
      const asset = manifest.assets.get(image.assetId);
      const refers = { type: 'asset', id: image.assetId } as const;
      if (asset?.status !== 'verified') {
        problems.push({
          code: 'asset_unavailable',
          item: owner,
          refers,
          message: `${own} has an image whose file (${image.assetId}) is ${asset === null || asset === undefined ? 'missing' : `not verified (${asset.status})`}`,
        });
      }
      const lacks = [
        isBlank(image.caption) ? 'caption' : null,
        image.classification === null || image.classification === undefined
          ? 'classification'
          : null,
      ].filter((name) => name !== null);
      if (lacks.length > 0) {
        problems.push({
          code: 'image_incomplete',
          item: owner,
          refers,
          message: `${own} has an image with no ${lacks.join(' or ')} (${image.assetId})`,
        });
      }
    }
  }

  for (const attachment of manifest.eventAssets) {
    const lacks = [
      isBlank(attachment.caption) ? 'caption' : null,
      attachment.classification === null ? 'classification' : null,
    ].filter((name) => name !== null);
    if (lacks.length > 0) {
      problems.push({
        code: 'image_incomplete',
        item: { type: 'event', id: attachment.event_id },
        refers: { type: 'asset', id: attachment.asset_id },
        message: `${references.label('event', attachment.event_id)} has an attachment with no ${lacks.join(' or ')} (${attachment.asset_id})`,
      });
    }
  }

  return problems;
}

function isBlank(text: string | null | undefined): boolean {
  return text === null || text === undefined || text.trim() === '';
}
