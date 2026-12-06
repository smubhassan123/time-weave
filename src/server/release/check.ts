import 'server-only';

import { entityAllowsFigurativeImages, isFigurativeImage } from '@/shared/conventions';
import { isImageMediaType } from '@/shared/model';

import { REASON } from './catalog';
import type { RefType } from './catalog';
import type { Manifest } from './manifest';
import { passageRuleProblems } from './passages';
import type { ItemRef, ValidationProblem } from './types';

/**
 * Plan 7.5 step 3 and 7.10: every reference of every item in the release leads to something in
 * the release, every image is complete, and no figurative image goes with an entity whose
 * imagery policy forbids it (plan 11.7), whether the image is attached to an event or placed in
 * the text of an event or an entity. All problems are listed, not only the first, so the author
 * can fix them together. It reads only the manifest, and writes nothing.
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

  // The entities an image goes with: an event's participants (and the entity whose lifespan it
  // is), or the entity whose text it is in.
  const participants = new Map<string, string[]>();
  for (const { row } of manifest.participations) {
    participants.set(row.event_id, [...(participants.get(row.event_id) ?? []), row.entity_id]);
  }
  const owners = new Map(
    manifest.events.flatMap(({ row }) =>
      row.owner_entity_id === null ? [] : [[row.id, row.owner_entity_id] as const],
    ),
  );
  const involvedIn = (owner: ItemRef): string[] => {
    if (owner.type === 'entity') {
      return [owner.id];
    }
    const lifespanOf = owners.get(owner.id);
    return [
      ...(participants.get(owner.id) ?? []),
      ...(lifespanOf === undefined ? [] : [lifespanOf]),
    ];
  };
  const entities = new Map(manifest.entities.map(({ row, version }) => [row.id, version]));

  /** A figurative image blocks the release when any entity it goes with does not allow one. */
  const figurative = (
    owner: ItemRef,
    subject: string,
    assetId: string,
    classification: string | null | undefined,
    involved: readonly string[],
  ): void => {
    if (!isFigurativeImage(classification)) {
      return;
    }
    const forbidding = [...new Set(involved)].filter((id) => {
      const entity = entities.get(id);
      return (
        entity !== undefined &&
        !entityAllowsFigurativeImages({
          honorificKey: entity.honorific_key,
          imageryPolicy: entity.imagery_policy,
        })
      );
    });
    if (forbidding.length > 0) {
      problems.push({
        code: 'imagery_policy',
        item: owner,
        refers: { type: 'asset', id: assetId },
        message: `${subject} has an image of a person (${assetId}), which the imagery policy of ${forbidding.map((id) => references.label('entity', id)).join(' and ')} does not allow (never for a prophet; otherwise allow it in the person's editor, or classify the image as what it shows)`,
      });
    }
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

  for (const { row, version, links } of manifest.passages) {
    const passage: ItemRef = { type: 'passage', id: row.id };
    if (version.source_id !== null) {
      refer(passage, 'cites', 'source', version.source_id);
    }
    for (const link of links) {
      refer(passage, 'is linked to', 'event', link.event_id);
    }
  }
  problems.push(...passageRuleProblems(manifest));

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
      const lacks = lackOf(image.caption, image.classification);
      if (lacks.length > 0) {
        problems.push({
          code: 'image_incomplete',
          item: owner,
          refers,
          message: `${own} has an image with no ${lacks.join(' or ')} (${image.assetId})`,
        });
      }
      figurative(owner, own, image.assetId, image.classification, involvedIn(owner));
    }
  }

  for (const attachment of manifest.eventAssets) {
    const owner: ItemRef = { type: 'event', id: attachment.event_id };
    const asset = manifest.assets.get(attachment.asset_id);
    const refers = { type: 'asset', id: attachment.asset_id } as const;
    const subject = references.subject('event', attachment.event_id);
    if (asset?.status !== 'verified') {
      problems.push({
        code: 'asset_unavailable',
        item: owner,
        refers,
        message: `${subject} has an attachment whose file (${attachment.asset_id}) is ${asset === null || asset === undefined ? 'missing' : `not verified (${asset.status})`}`,
      });
    }
    // A PDF is a document, not a picture: it has no classification to give.
    const isPicture = asset === null || asset === undefined || isImageMediaType(asset.media_type);
    const lacks = isPicture ? lackOf(attachment.caption, attachment.classification) : [];
    if (lacks.length > 0) {
      problems.push({
        code: 'image_incomplete',
        item: owner,
        refers,
        message: `${subject} has an attachment with no ${lacks.join(' or ')} (${attachment.asset_id})`,
      });
    }
    figurative(owner, subject, attachment.asset_id, attachment.classification, involvedIn(owner));
  }

  return problems;
}

/** What an image still needs before it can be published. */
function lackOf(
  caption: string | null | undefined,
  classification: string | null | undefined,
): string[] {
  return [
    isBlank(caption) ? 'caption' : null,
    classification === null || classification === undefined ? 'classification' : null,
  ].filter((name) => name !== null);
}

function isBlank(text: string | null | undefined): boolean {
  return text === null || text === undefined || text.trim() === '';
}
