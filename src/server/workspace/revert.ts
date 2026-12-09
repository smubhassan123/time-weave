import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { pinKey, readLivePins } from '@/server/repo';
import type { LivePins, TableRow } from '@/server/repo';
import { fillTemplate } from '@/shared/helpers';
import type { DiscardPreview, Operation, Readiness, RecordType, ReleasePin } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { WorkspaceDeps } from './deps';
import {
  archiveStep,
  createDraft,
  dropWorkingCopies,
  readinessRow,
  readinessStep,
  reject,
  touch,
} from './draft';
import type { Draft } from './draft';
import { WorkspaceEditError } from './errors';
import { roleOf } from './lookups';
import { copyForward, differences, sameContent, snapshot, unarchive } from './restore';

/**
 * Discarding changes (M83): puts an item back to what the live release shows. The release pins
 * one revision of the item and of each part it owns, so "back" is a new revision that copies the
 * pinned one (a part that is archived now is unarchived, one that was created since is archived),
 * and the item is ready again, since everything pinned was ready. Nothing else changes: another
 * item's participations, the links of a passage, and the rules of other events stay as they are.
 *
 * The plan is worked out first and applied second, and the preview of the confirm dialog is the
 * same plan, so what it lists is what the save then does.
 */

const text = strings.author.discard;

type Op = Extract<Operation, { op: 'revert_to_release' }>;
type Part = 'event' | 'participation' | 'timing_rule';

/** A part the item owns that differs from the release. */
interface PartPlan {
  readonly type: Part;
  readonly id: string;
  readonly label: string;
  readonly current: number;
  /** `restore` puts the pinned revision back; `remove` archives a part the release does not hold. */
  readonly action: 'restore' | 'remove';
  /** For `restore`: the pinned revision, copied forward when the content differs. */
  readonly pinned: number;
  readonly copy: boolean;
  readonly unarchive: boolean;
}

interface RevertPlan {
  readonly release: number;
  readonly item: {
    readonly type: Op['type'];
    readonly id: string;
    readonly pinned: number;
    readonly current: number;
    readonly copy: boolean;
    /** The words of what differs, for the preview. */
    readonly fields: readonly string[];
    readonly readiness: Readiness;
  };
  readonly parts: readonly PartPlan[];
  /** An entity's lifespan event, whose readiness follows the entity. */
  readonly lifespanId: string | null;
  /** Every part the item owns, changed or not: the autosaved text of each ends with the discard. */
  readonly owned: readonly { readonly type: Part; readonly id: string }[];
}

/** What a column of a version says it is about, in the author's words. */
const FIELD_OF: Readonly<Record<string, keyof typeof text.fields>> = {
  display_name: 'name',
  names: 'name',
  name_search: 'name',
  title: 'title',
  title_ar: 'title',
  title_search: 'title',
  about: 'about',
  about_refs: 'about',
  about_schema_version: 'about',
  aliases: 'aliases',
  honorific_key: 'honorific',
  avatar_key: 'avatar',
  imagery_policy: 'images',
  is_ongoing: 'ongoing',
  summary: 'summary',
  body: 'story',
  body_refs: 'story',
  body_schema_version: 'story',
  kind: 'kind',
  display_class: 'kind',
  look: 'look',
  place_id: 'place',
  arabic: 'text',
  transliteration: 'text',
  translation: 'text',
  surah: 'reference',
  first_ayah: 'reference',
  last_ayah: 'reference',
  collection_key: 'reference',
  hadith_number: 'reference',
  era_key: 'placement',
  note: 'note',
  note_refs: 'note',
  note_schema_version: 'note',
  source_id: 'source',
  perspective_entity_id: 'perspective',
  display_calendars: 'calendars',
  entity_ids: 'lives',
  mode: 'layout',
  view_window: 'window',
  citations: 'citations',
  assets: 'files',
  items: 'steps',
  links: 'links',
};

/** The words of each thing that differs once, in the order the columns come. */
function fieldWords(columns: readonly string[]): string[] {
  const groups = columns.map((column) => FIELD_OF[column] ?? 'other');
  return [...new Set(groups)].map((group) => text.fields[group]);
}

function neverPublished(draft: Draft, type: RecordType, id: string): null {
  reject(draft, 'invalid', type, id, 'has never been published');
  return null;
}

/**
 * The state of one record against the revision the release pins: archived or not, its current
 * revision, and the columns that differ (none when a newer revision holds the same content).
 */
async function compare(draft: Draft, type: RecordType, id: string, pinned: number) {
  const [current, identity] = await Promise.all([
    draft.access[type].current(id),
    draft.access[type].identity(id),
  ]);
  if (current === null || identity === null) {
    return null;
  }
  const archived = identity.archived_at !== null;
  if (current.revision === pinned) {
    return { archived, current: current.revision, columns: [] as string[] };
  }
  const [was, now] = await Promise.all([
    snapshot(draft, type, id, pinned),
    snapshot(draft, type, id, current.revision),
  ]);
  const same = was === null || now === null || sameContent(was, now);
  return {
    archived,
    current: current.revision,
    columns: same ? [] : differences(was, now),
  };
}

/** Whether the item itself differs from the revision the release pins. */
export async function itemDiffers(
  draft: Draft,
  type: Op['type'],
  id: string,
  pinned: number,
): Promise<boolean> {
  const found = await compare(draft, type, id, pinned);
  return found !== null && found.columns.length > 0;
}

/**
 * Of the items the release holds at an older revision than they are at now, the keys
 * (`type:id`) of those whose content is the same, as after a discard or an undo: a newer revision
 * that holds what the release holds is no change. Reads a few items at a time.
 */
export async function unchangedSincePin(
  deps: WorkspaceDeps,
  items: readonly { readonly type: Op['type']; readonly id: string; readonly revision: number }[],
  pinned: ReadonlyMap<string, number>,
): Promise<Set<string>> {
  const draft = createDraft(deps);
  const older = items.flatMap((item) => {
    const held = pinned.get(pinKey(item.type, item.id));
    return held === undefined || held === item.revision ? [] : [{ ...item, held }];
  });
  const same = await inChunks(
    older,
    (chunk) =>
      Promise.all(
        chunk.map(async (item) =>
          (await itemDiffers(draft, item.type, item.id, item.held))
            ? []
            : [pinKey(item.type, item.id)],
        ),
      ).then((found) => found.flat()),
    8,
  );
  return new Set(same);
}

/** A part the release holds: put back when archived or changed since. */
async function heldPart(
  draft: Draft,
  type: Part,
  id: string,
  pinned: number,
  label: () => Promise<string>,
): Promise<PartPlan | null> {
  const found = await compare(draft, type, id, pinned);
  if (found === null || (!found.archived && found.columns.length === 0)) {
    return null;
  }
  return {
    type,
    id,
    label: await label(),
    current: found.current,
    action: 'restore',
    pinned,
    copy: found.columns.length > 0,
    unarchive: found.archived,
  };
}

/** A part the release does not hold that is active now: made since, so archived. */
async function newPart(
  draft: Draft,
  type: Part,
  id: string,
  label: () => Promise<string>,
): Promise<PartPlan | null> {
  const [current, identity] = await Promise.all([
    draft.access[type].current(id),
    draft.access[type].identity(id),
  ]);
  if (current === null || identity?.archived_at !== null) {
    return null;
  }
  return {
    type,
    id,
    label: await label(),
    current: current.revision,
    action: 'remove',
    pinned: 0,
    copy: false,
    unarchive: false,
  };
}

/**
 * The timing rules that have the record as their first event, as the release holds them (by
 * the pinned revision) or, for a rule it does not hold, as they are now.
 */
async function ruleParts(draft: Draft, pins: LivePins, eventId: string): Promise<PartPlan[]> {
  const versions = await draft.deps.repos.timingRules.listVersionsReferencingEvent(eventId);
  const ids = [...new Set(versions.map((version) => version.rule_id))];
  const parts: PartPlan[] = [];
  for (const id of ids) {
    const pinned = pins.revisions.get(pinKey('timing_rule', id));
    const wording = async (revision: number | null) => {
      const version =
        revision === null
          ? await draft.access.timing_rule.current(id)
          : await draft.access.timing_rule.version(id, revision);
      return version !== null && 'original_text' in version && version.original_text !== null
        ? version.original_text
        : text.parts.rule;
    };
    if (pinned === undefined) {
      const current = await draft.access.timing_rule.current(id);
      if (current !== null && 'event_a_id' in current && current.event_a_id === eventId) {
        const part = await newPart(draft, 'timing_rule', id, () => wording(null));
        if (part !== null) {
          parts.push(part);
        }
      }
    } else if (
      versions.some(
        (version) =>
          version.rule_id === id && version.revision === pinned && version.event_a_id === eventId,
      )
    ) {
      const part = await heldPart(draft, 'timing_rule', id, pinned, () => wording(pinned));
      if (part !== null) {
        parts.push(part);
      }
    }
  }
  return parts;
}

/** The participations of an event: back to the release's, and those made since taken out. */
async function participationParts(
  draft: Draft,
  pins: LivePins,
  rows: readonly TableRow<'participations'>[],
): Promise<PartPlan[]> {
  const parts: PartPlan[] = [];
  for (const row of rows) {
    const label = async () => {
      const person = await draft.access.entity.current(row.entity_id);
      const role = await roleOf(draft, row.role_key);
      return fillTemplate(text.parts.participation, {
        name: person !== null && 'display_name' in person ? person.display_name : row.entity_id,
        role: role?.label ?? row.role_key,
      });
    };
    const pinned = pins.revisions.get(pinKey('participation', row.id));
    // A person who is not in the release has no participation in it, so one of theirs is not
    // "made since": it is left as it is.
    const part =
      pinned !== undefined
        ? await heldPart(draft, 'participation', row.id, pinned, label)
        : pins.revisions.has(pinKey('entity', row.entity_id))
          ? await newPart(draft, 'participation', row.id, label)
          : null;
    if (part !== null) {
      parts.push(part);
    }
  }
  return parts;
}

/**
 * What discarding the changes of an item would do, or `null` with the reasons recorded when it
 * cannot be done: the item does not exist, is archived, is a lifespan (it follows its entity),
 * was never published, or has no changes.
 */
export async function planRevert(
  draft: Draft,
  pins: LivePins | null,
  type: Op['type'],
  id: string,
): Promise<RevertPlan | null> {
  const identity = await draft.access[type].identity(id);
  if (identity === null) {
    reject(draft, 'not_found', type, id, 'does not exist');
    return null;
  }
  if (identity.archived_at !== null) {
    reject(
      draft,
      'refused',
      type,
      id,
      'is archived, so there is nothing to discard (undo the archive in the edit history to bring it back)',
    );
    return null;
  }
  if ('owner_entity_id' in identity && identity.owner_entity_id !== null) {
    reject(
      draft,
      'refused',
      type,
      id,
      "follows its entity's changes: discard the entity's instead",
    );
    return null;
  }
  const pinned = pins?.revisions.get(pinKey(type, id));
  if (pins === null || pinned === undefined) {
    return neverPublished(draft, type, id);
  }
  const item = await compare(draft, type, id, pinned);
  if (item === null) {
    reject(draft, 'not_found', type, id, 'has no version');
    return null;
  }

  const lifespanId =
    type === 'entity' && 'lifespan_event_id' in identity ? identity.lifespan_event_id : null;
  const ownerOfParts = lifespanId ?? (type === 'event' ? id : null);
  const parts: PartPlan[] = [];
  if (lifespanId !== null) {
    const lifespanPin = pins.revisions.get(pinKey('event', lifespanId));
    const part =
      lifespanPin === undefined
        ? null
        : await heldPart(draft, 'event', lifespanId, lifespanPin, () =>
            Promise.resolve(text.parts.lifespan),
          );
    if (part !== null) {
      parts.push(part);
    }
  }
  const participations =
    type === 'event'
      ? await draft.deps.repos.participations.listByEvent(id, { includeArchived: true })
      : [];
  parts.push(...(await participationParts(draft, pins, participations)));
  if (ownerOfParts !== null) {
    parts.push(...(await ruleParts(draft, pins, ownerOfParts)));
  }

  const readiness = 'readiness' in identity ? identity.readiness : 'ready';
  const plan: RevertPlan = {
    release: pins.number,
    item: {
      type,
      id,
      pinned,
      current: item.current,
      copy: item.columns.length > 0,
      fields: fieldWords(item.columns),
      readiness: readiness === 'draft' ? 'draft' : 'ready',
    },
    parts,
    lifespanId,
    owned: [
      ...(lifespanId === null ? [] : [{ type: 'event' as const, id: lifespanId }]),
      ...participations.map((row) => ({ type: 'participation' as const, id: row.id })),
    ],
  };
  return plan;
}

/** Whether the plan changes the item or a part (not counting putting a draft back on the site). */
const hasChanges = (plan: RevertPlan): boolean => plan.item.copy || plan.parts.length > 0;

/**
 * Applies the plan to the draft. Parts that are taken out go first, so a participation that is
 * put back never meets the active one it replaces (the database allows one per person, event
 * and role).
 */
async function applyPlan(draft: Draft, plan: RevertPlan): Promise<void> {
  const { item } = plan;
  const records = [
    { type: item.type, id: item.id },
    ...plan.parts.map(({ type, id }) => ({ type, id })),
  ];
  for (const record of records) {
    if (!touch(draft, record.type, record.id)) {
      return;
    }
  }
  for (const part of plan.parts.filter((candidate) => candidate.action === 'remove')) {
    archiveStep(draft, part.type, part.id, part.current);
  }
  for (const part of plan.parts.filter((candidate) => candidate.action === 'restore')) {
    if (part.copy) {
      await copyForward(draft, part.type, part.id, part.pinned);
    }
    if (part.unarchive) {
      const revision = part.copy ? part.current + 1 : part.current;
      await unarchive(draft, { type: part.type, id: part.id, revision, change: 'unarchived' });
    }
  }
  if (item.copy) {
    await copyForward(draft, item.type, item.id, item.pinned);
  }
  // What the author typed and did not save is discarded with the rest.
  const steps =
    item.type === 'reading_path'
      ? (await draft.deps.repos.readingPaths.listItems(item.id, item.current)).map(
          (step) => step.item_id,
        )
      : [];
  dropWorkingCopies(draft, item.type, item.id, steps);
  for (const owned of plan.owned) {
    dropWorkingCopies(draft, owned.type, owned.id);
  }
  if (item.readiness === 'draft') {
    readinessStep(draft, item.type, item.id, 'draft', 'ready');
    const lifespan =
      plan.lifespanId === null ? null : await readinessRow(draft, 'event', plan.lifespanId);
    if (lifespan !== null && lifespan.readiness === 'draft') {
      readinessStep(draft, 'event', lifespan.id, 'draft', 'ready');
    }
  }
}

/**
 * `revert_to_release`: plans the discard and, unless something stops it, adds it to the draft.
 * Answers the plan, which the preview describes. An item that already matches the release, and
 * is ready, is refused: there is nothing to discard.
 */
export async function revertToRelease(draft: Draft, op: Op): Promise<RevertPlan | null> {
  const pins = await readLivePins(draft.deps.repos);
  const plan = await planRevert(draft, pins, op.type, op.id);
  if (plan === null) {
    return null;
  }
  if (!hasChanges(plan) && plan.item.readiness === 'ready') {
    reject(
      draft,
      'invalid',
      op.type,
      op.id,
      `has no changes since release ${String(plan.release)}`,
    );
    return null;
  }
  await applyPlan(draft, plan);
  return plan;
}

/** What the live release's hold on an item looks like to its editor, or `null` when it holds none. */
export async function readReleasePin(
  deps: WorkspaceDeps,
  pins: LivePins | null,
  type: Op['type'],
  id: string,
): Promise<ReleasePin | null> {
  const draft = createDraft(deps);
  const plan = await planRevert(draft, pins, type, id);
  return plan === null ? null : { release: plan.release, changed: hasChanges(plan) };
}

/**
 * `GET /author/discard-preview`: what discarding would do, from the same plan the edit runs and
 * without writing anything. It refuses for the same reasons the edit would.
 */
export async function previewDiscard(
  deps: WorkspaceDeps,
  query: { readonly type: Op['type']; readonly id: string },
): Promise<DiscardPreview> {
  const draft = createDraft(deps);
  const plan = await revertToRelease(draft, { op: 'revert_to_release', ...query });
  if (plan === null || draft.failure !== null) {
    throw new WorkspaceEditError(draft.failure ?? 'invalid', draft.problems);
  }
  const labels = (action: PartPlan['action']) =>
    plan.parts.filter((part) => part.action === action).map((part) => part.label);
  return {
    release: plan.release,
    fields: [...plan.item.fields],
    restored: labels('restore'),
    removed: labels('remove'),
    backOnSite: plan.item.readiness === 'draft',
  };
}
