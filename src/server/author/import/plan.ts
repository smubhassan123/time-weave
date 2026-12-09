import 'server-only';

import { canonicalJson } from '@/server/helpers/canonical-hash';
import {
  createEntityOperation,
  dateWindow,
  lifespanSlugOf,
  passageLabel,
  passageSlugOf,
  slugOf,
} from '@/shared/authoring';
import {
  entityConventionIssues,
  entityNamesV1Schema,
  nameTexts,
  personNameParts,
} from '@/shared/conventions';
import { createMentionIndex } from '@/shared/editor';
import type { MentionIndex, MentionTarget } from '@/shared/editor';
import { fillTemplate, normalizeSearchText } from '@/shared/helpers';
import {
  PLACEMENT_MESSAGE,
  entityVersionSchema,
  eventVersionSchema,
  featuredComparisonVersionSchema,
  isPlacedOnce,
  parseReference,
  participationVersionSchema,
  passageLinksSchema,
  passageVersionSchema,
  readingPathVersionSchema,
  relationProblem,
  sourceVersionSchema,
} from '@/shared/model';
import type {
  Citation,
  ImportCounts,
  ImportFlag,
  ImportKind,
  ImportRowError,
  ImportSection,
  ImportUnmatchedPerson,
  ImportedEvent,
  Operation,
  PassageLink,
  PassageReference,
  ReadingPathItem,
  WorkspaceTarget,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { markdownToAccount, markdownToStory } from './markdown';
import type { Converted, NameLookup, PassageLookup, Unresolved } from './markdown';
import { referenceOfQuotation, sameReference, sortedLinks } from './passage-record';
import type { ImportRecords, Row } from './read-file';
import type { SourceCiteRecord } from './records';
import { dateFormOf, ruleOfRecord } from './rule-record';
import type { World } from './world';

const text = strings.author.workspace.import.errors;

export interface Plan {
  /** In the order they must be saved: sources, entities, events, passages, participations, rules. */
  readonly operations: readonly Operation[];
  readonly added: ImportCounts;
  readonly updated: ImportCounts;
  readonly unchanged: ImportCounts;
  readonly errors: readonly ImportRowError[];
  readonly warnings: readonly ImportRowError[];
  readonly flagged: readonly ImportFlag[];
  /** The row each written record came from, by `type:id` (the keys of a refused edit's problems). */
  readonly origins: ReadonlyMap<string, Where>;
  /** The events of the file, in order, and what the import does with each. */
  readonly events: readonly ImportedEvent[];
  /** What a draft could not match (see `PlanOptions`). */
  readonly unmatched: Unmatched;
}

/** The people and the place a file names that the workspace could not match. */
export interface Unmatched {
  readonly people: readonly ImportUnmatchedPerson[];
  readonly place: { readonly name: string; readonly reason: 'unknown' | 'ambiguous' } | null;
}

export interface PlanOptions {
  /**
   * Plan the one event of a file as a draft for the event form (M58): a person, a role, or a
   * place the workspace cannot match is left out and reported in `unmatched`, for the author to
   * fix in the form, instead of being an error.
   */
  readonly draft?: boolean;
}

/** A row of the file. */
export interface Where {
  readonly section: ImportSection;
  readonly row: number;
}

const emptyCounts = (): ImportCounts => ({
  person: 0,
  polity: 0,
  group: 0,
  event: 0,
  passage: 0,
  participation: 0,
  rule: 0,
  source: 0,
  path: 0,
  comparison: 0,
});

/** What the plan knows of an entity or event that a record may point at: in the file, or in the workspace. */
interface EntityState {
  readonly id: string;
  readonly archived: boolean;
  readonly title: string;
  /** Every text that names it, for `[[Name]]`. */
  forms: readonly string[];
}
interface PassageState {
  readonly id: string;
  readonly archived: boolean;
  readonly reference: PassageReference;
}
interface EventState {
  readonly id: string;
  readonly archived: boolean;
  readonly title: string;
  readonly ownerEntityId: string | null;
}

/** An id and a slug of a kind of record, each leading to its state. */
interface Directory<T extends { readonly id: string }> {
  readonly byId: Map<string, T>;
  readonly bySlug: Map<string, T>;
}

const directory = <T extends { readonly id: string }>(): Directory<T> => ({
  byId: new Map(),
  bySlug: new Map(),
});

/** The record an id or a slug names. An id is tried first, since an id is also a valid slug. */
const lookup = <T extends { readonly id: string }>(dir: Directory<T>, reference: string) =>
  dir.byId.get(reference) ?? dir.bySlug.get(reference);

interface State {
  readonly world: World;
  readonly newId: () => string;
  readonly errors: ImportRowError[];
  readonly warnings: ImportRowError[];
  readonly flagged: ImportFlag[];
  readonly added: ImportCounts;
  readonly updated: ImportCounts;
  readonly unchanged: ImportCounts;
  readonly operations: Record<ImportSection, Operation[]>;
  readonly origins: Map<string, Where>;
  /** The sources a record may cite. */
  readonly sourceIds: Set<string>;
  readonly entities: Directory<EntityState>;
  readonly events: Directory<EventState>;
  /** The passages of the workspace and the file, by id, with the reference each has once the file is imported. */
  readonly passages: Map<string, PassageState>;
  /** The file's records seen so far, by key, with the row they were first on. */
  readonly seen: Map<string, number>;
  readonly draft: boolean;
  readonly outcomes: ImportedEvent[];
  readonly unmatched: { people: ImportUnmatchedPerson[]; place: Unmatched['place'] };
  /** The sources the file names by title, by the title as the search folds it: found in the workspace, or made. */
  readonly sourcesByTitle: Map<string, readonly string[]>;
}

const fail = (
  state: State,
  section: ImportSection,
  row: number,
  column: string | null,
  message: string,
): void => {
  state.errors.push({ section, row, column, message });
};

const failIssues = (
  state: State,
  section: ImportSection,
  row: number,
  issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[],
  prefix = '',
): void => {
  for (const issue of issues) {
    const column = prefix + issue.path.map(String).join('.');
    fail(state, section, row, column === '' ? null : column, issue.message);
  }
};

/** Whether a key was met before in the file; if so, says so on this row. */
function repeated(state: State, section: ImportSection, row: number, key: string): boolean {
  const first = state.seen.get(`${section}:${key}`);
  if (first !== undefined) {
    fail(state, section, row, null, fillTemplate(text.twice, { row: first }));
    return true;
  }
  state.seen.set(`${section}:${key}`, row);
  return false;
}

/** What the file gives, or the current value when it leaves the field out (`null` clears). */
const given = <T>(value: T | undefined, current: T): T => (value === undefined ? current : value);

const sameSources = (a: readonly Citation[], b: readonly Citation[]): boolean =>
  canonicalJson(a.map((citation) => citation.sourceId).sort()) ===
  canonicalJson(b.map((citation) => citation.sourceId).sort());

/**
 * The sources a record cites, each of which must exist; the current citations when the file
 * says nothing. A file lists sources, not pages: a source the record already cites keeps its
 * locator, and a new one has none.
 */
function citationsOfFile(
  state: State,
  section: ImportSection,
  row: number,
  wanted: readonly string[] | undefined,
  current: readonly Citation[],
): Citation[] {
  if (wanted === undefined) {
    return [...current];
  }
  const held = new Map(current.map((citation) => [citation.sourceId, citation]));
  return [...new Set(wanted)].map((id) => {
    if (!state.sourceIds.has(id)) {
      fail(state, section, row, 'sourceIds', fillTemplate(text.unknownSource, { id }));
    }
    return held.get(id) ?? { sourceId: id };
  });
}

function flag(
  state: State,
  where: { section: ImportSection; row: number; title: string; target: WorkspaceTarget | null },
  column: string,
  unresolved: readonly Unresolved[],
): void {
  for (const { name, reason } of unresolved) {
    state.flagged.push({
      section: where.section,
      row: where.row,
      title: where.title,
      column,
      name,
      reason: reason === 'ambiguous' ? 'ambiguous' : 'unknown',
      target: where.target,
    });
  }
}

/** What the workspace holds of a record, or what the file would make of it. */
interface Version<T> {
  /** `null` for a stored version that cannot be read, which is never the same as the file's. */
  readonly version: T | null;
  /** Left out for a record that cites no sources. */
  readonly citations?: readonly Citation[];
}

/** The records an operation writes, as `type:id`: the keys a refused edit's problems name. */
function writtenBy(operation: Operation): string[] {
  if (operation.op === 'create_entity') {
    return [`entity:${operation.version.entityId}`, `event:${operation.lifespan.version.eventId}`];
  }
  if (operation.op === 'save_entity') {
    return [`entity:${operation.version.entityId}`];
  }
  if (operation.op === 'create_event' || operation.op === 'save_event') {
    return [`event:${operation.version.eventId}`];
  }
  if (operation.op === 'create_passage' || operation.op === 'save_passage') {
    return [`passage:${operation.passageId}`];
  }
  if (operation.op === 'save_participation') {
    return [`participation:${operation.participationId}`];
  }
  if (operation.op === 'save_rule') {
    return [`timing_rule:${operation.ruleId}`];
  }
  if (operation.op === 'save_reading_path') {
    return [`reading_path:${operation.pathId}`];
  }
  if (operation.op === 'save_featured_comparison') {
    return [`featured_comparison:${operation.comparisonId}`];
  }
  return operation.op === 'save_source' ? [`source:${operation.sourceId}`] : [];
}

/**
 * Settles one record of the file against the workspace: new when the workspace holds nothing,
 * unchanged when it holds what the file says (the version, and the sources when the record has
 * them), updated otherwise. Only a new or updated record is written: the add or update
 * operation is kept, and remembered with its row, in case the edit is refused.
 */
function settle<T>(
  state: State,
  where: Where,
  kind: ImportKind,
  held: Version<T> | undefined,
  next: Version<T> & { readonly version: T },
  operations: { readonly add: Operation; readonly update: Operation },
): ImportedEvent['outcome'] {
  const same =
    held !== undefined &&
    held.version !== null &&
    canonicalJson(held.version) === canonicalJson(next.version) &&
    sameSources(held.citations ?? [], next.citations ?? []);
  const outcome = held === undefined ? 'added' : same ? 'unchanged' : 'updated';
  state[outcome][kind] += 1;
  if (outcome !== 'unchanged') {
    const operation = outcome === 'added' ? operations.add : operations.update;
    state.operations[where.section].push(operation);
    for (const key of writtenBy(operation)) {
      state.origins.set(key, where);
    }
  }
  return outcome;
}

/**
 * What a row's id and slug name, when they name one record of `dir` or none. `known` is
 * undefined for a new record. A row whose id and slug name different records, or whose id is
 * not that of the record its slug names, is reported and gives null.
 */
function matchRecord<T extends { readonly id: string }>(
  state: State,
  where: Where,
  found: {
    readonly byId: T | undefined;
    readonly bySlug: T | undefined;
    readonly id: string | undefined;
  },
): { readonly known: T | undefined } | null {
  const known = found.byId ?? found.bySlug;
  if (
    (found.byId !== undefined && found.bySlug !== undefined && found.byId.id !== found.bySlug.id) ||
    (known !== undefined && found.id !== undefined && found.id !== known.id)
  ) {
    fail(state, where.section, where.row, 'slug', text.idAndSlugDiffer);
    return null;
  }
  return { known };
}

/** The one passage a quotation's reference text names, in the workspace or the file. */
function passageNamed(state: State, text: string): string | undefined {
  const reference = referenceOfQuotation(text, state.world.collections);
  if (reference === null) {
    return undefined;
  }
  const named = [...state.passages.values()].filter(
    (passage) => !passage.archived && sameReference(passage.reference, reference),
  );
  return named.length === 1 ? named[0]?.id : undefined;
}

/** A story or an account of a record: the file's Markdown when it has any, else what the record has. */
function richText<F>(
  state: State,
  at: Where & { readonly title: string; readonly target: WorkspaceTarget | null },
  column: string,
  markdown: string | null | undefined,
  current: F | null,
  convert: (markdown: string, lookup: NameLookup, passages: PassageLookup) => Converted<F>,
  nameLookup: NameLookup,
): F | null {
  const read =
    markdown === undefined
      ? null
      : convert(markdown ?? '', nameLookup, (reference) => passageNamed(state, reference));
  flag(state, at, column, read?.unresolved ?? []);
  return read === null ? current : read.value;
}

// Sources ------------------------------------------------------------------------------------

function planSources(state: State, rows: ImportRecords['sources']) {
  const held = new Map(state.world.sources.map((source) => [source.id, source]));
  for (const { row, record } of rows) {
    if (repeated(state, 'sources', row, record.sourceId)) {
      continue;
    }
    const existing = held.get(record.sourceId);
    if (existing?.archived === true) {
      fail(state, 'sources', row, 'sourceId', text.archived);
      continue;
    }
    const current = existing?.version;
    if (current === undefined && (record.kind === undefined || record.title === undefined)) {
      fail(
        state,
        'sources',
        row,
        record.kind === undefined ? 'kind' : 'title',
        text.sourceRequired,
      );
      continue;
    }
    const version = sourceVersionSchema.safeParse({
      kind: given(record.kind, current?.kind),
      title: given(record.title, current?.title),
      author: given(record.author, current?.author ?? null),
      locator: given(record.locator, current?.locator ?? null),
      // The file has no column in an import: a source keeps the PDF it points at.
      assetId: current?.assetId ?? null,
      url: given(record.url, current?.url ?? null),
      note: given(record.note, current?.note ?? null),
    });
    if (!version.success) {
      failIssues(state, 'sources', row, version.error.issues);
      continue;
    }
    const operation: Operation = {
      op: 'save_source',
      sourceId: record.sourceId,
      version: version.data,
    };
    settle(
      state,
      { section: 'sources', row },
      'source',
      existing,
      { version: version.data },
      {
        add: operation,
        update: operation,
      },
    );
  }
}

/**
 * The source a title names (M58): the one source of the workspace or the file that has it, as
 * titles are matched everywhere (accents, `ʿ`, and case do not matter), or a new book of that
 * title, made once for every record of the file that names it. `null` after reporting a title
 * that more than one source has.
 */
function sourceOfTitle(state: State, where: Where, column: string, title: string): string | null {
  const key = normalizeSearchText(title);
  const found = state.sourcesByTitle.get(key) ?? [];
  const [known] = found;
  if (found.length > 1) {
    fail(state, where.section, where.row, column, fillTemplate(text.ambiguousSource, { title }));
    return null;
  }
  if (known !== undefined) {
    return known;
  }
  const version = sourceVersionSchema.safeParse({
    kind: 'book',
    title,
    author: null,
    locator: null,
    assetId: null,
    url: null,
    note: null,
  });
  if (!version.success) {
    failIssues(state, where.section, where.row, version.error.issues, `${column}.`);
    return null;
  }
  const sourceId = state.newId();
  state.operations.sources.push({ op: 'save_source', sourceId, version: version.data });
  state.origins.set(`source:${sourceId}`, where);
  state.added.source += 1;
  state.sourceIds.add(sourceId);
  state.sourcesByTitle.set(key, [sourceId]);
  return sourceId;
}

/**
 * The sources an event cites: its `sourceIds` and its `sources` by title, each source once, the
 * first locator given for it winning, and a source it already cites keeping its locator unless
 * the file gives one. The current citations when the file says nothing.
 */
function citationsOfEvent(
  state: State,
  where: Where,
  record: {
    readonly sourceIds?: readonly string[] | undefined;
    readonly sources?: readonly SourceCiteRecord[] | undefined;
  },
  current: readonly Citation[],
): Citation[] {
  if (record.sourceIds === undefined && record.sources === undefined) {
    return [...current];
  }
  const held = new Map(current.map((citation) => [citation.sourceId, citation]));
  const cited = new Map<string, Citation>(
    citationsOfFile(state, where.section, where.row, record.sourceIds ?? [], current).map(
      (citation) => [citation.sourceId, citation],
    ),
  );
  (record.sources ?? []).forEach((cite, index) => {
    const id = sourceOfTitle(state, where, `sources.${String(index)}`, cite.title);
    if (id === null || cited.has(id)) {
      return;
    }
    const locator = cite.locator ?? held.get(id)?.locator;
    cited.set(id, locator === undefined ? { sourceId: id } : { sourceId: id, locator });
  });
  return [...cited.values()];
}

// Entities ------------------------------------------------------------------------------------

type WorldEntity = World['entities'][number];

/** An entity of the file, matched or new, once its name is known and before its story is read. */
interface EntityDraft {
  readonly row: number;
  readonly record: Row<ImportRecords['entities'][number]['record']>['record'];
  readonly id: string;
  readonly slug: string;
  readonly existing: WorldEntity | undefined;
  readonly lifespanEventId: string;
  readonly names: EntityNames;
}
type EntityNames = ReturnType<typeof entityNamesV1Schema.parse>;

/** Matches an entity of the file to the workspace by id, then slug; or makes it new. */
function openEntity(
  state: State,
  { row, record }: ImportRecords['entities'][number],
): EntityDraft | null {
  const { entities } = state.world;
  const matched = matchRecord(
    state,
    { section: 'entities', row },
    {
      byId: entities.find((entity) => entity.id === record.entityId),
      bySlug: entities.find((entity) => entity.slug === record.slug),
      id: record.entityId,
    },
  );
  if (matched === null) {
    return null;
  }
  const existing = matched.known;
  const id = existing?.id ?? record.entityId ?? state.newId();
  if (repeated(state, 'entities', row, id)) {
    return null;
  }
  if (existing?.archived === true) {
    fail(state, 'entities', row, null, text.archived);
    return null;
  }
  if (existing !== undefined && existing.entityType !== record.entityType) {
    fail(
      state,
      'entities',
      row,
      'entityType',
      fillTemplate(text.typeChanged, { was: existing.entityType }),
    );
    return null;
  }
  const names = entityNamesV1Schema.safeParse(
    record.names === undefined ? existing?.version.names : { version: 1, ...record.names },
  );
  if (!names.success) {
    if (record.names === undefined && existing === undefined) {
      fail(state, 'entities', row, 'names.english', text.nameRequired);
    } else {
      failIssues(state, 'entities', row, names.error.issues, 'names.');
    }
    return null;
  }
  if (record.entityType !== 'person') {
    const stray = personNameParts.filter((part) => names.data[part] !== undefined);
    for (const part of stray) {
      fail(
        state,
        'entities',
        row,
        `names.${part}`,
        fillTemplate(text.namePart, { type: record.entityType, part }),
      );
    }
    if (stray.length > 0) {
      return null;
    }
  }
  const slug = existing?.slug ?? record.slug ?? slugOf(names.data.english, id);
  if (repeated(state, 'entities', row, `slug ${slug}`)) {
    return null;
  }
  if (existing === undefined && state.events.bySlug.has(lifespanSlugOf(slug))) {
    fail(
      state,
      'entities',
      row,
      'slug',
      fillTemplate(text.slugTaken, { slug: lifespanSlugOf(slug) }),
    );
    return null;
  }
  return {
    row,
    record,
    id,
    slug,
    existing,
    lifespanEventId: existing?.lifespanEventId ?? state.newId(),
    names: names.data,
  };
}

/** `[[Name]]` is a mention when exactly one entity of the workspace or the file has that name. */
function nameLookupOf(state: State): NameLookup {
  const targets: MentionTarget[] = [...state.entities.byId.values()]
    .filter((entity) => !entity.archived)
    .map((entity) => ({ id: entity.id, forms: entity.forms }));
  const index: MentionIndex<MentionTarget> = createMentionIndex(targets);
  return (name) => {
    const owners = index.owners.get(normalizeSearchText(name));
    const [only] = owners ?? [];
    if (owners === undefined) {
      return { kind: 'unknown' };
    }
    return owners.size === 1 && only !== undefined
      ? { kind: 'one', entityId: only }
      : { kind: 'ambiguous' };
  };
}

/**
 * The Markdown an entity record gives for its About, and the column it was in. `body` was the
 * column's name until M51 and is read for one version more: it is the About, with a warning.
 * Giving both is a mistake the file must fix.
 */
function aboutOfRecord(
  state: State,
  row: number,
  record: EntityDraft['record'],
): { markdown: string | null | undefined; column: string } {
  if (record.body === undefined) {
    return { markdown: record.about, column: 'about' };
  }
  if (record.about !== undefined) {
    fail(state, 'entities', row, 'body', text.bodyAndAbout);
    return { markdown: record.about, column: 'about' };
  }
  state.warnings.push({
    section: 'entities',
    row,
    column: 'body',
    message: text.bodyIsAbout,
  });
  return { markdown: record.body, column: 'body' };
}

function finishEntity(state: State, draft: EntityDraft, nameLookup: NameLookup): void {
  const { row, record, id, existing, names } = draft;
  const current = existing?.version;
  const title = names.english;
  const { markdown, column } = aboutOfRecord(state, row, record);
  const about = richText(
    state,
    { section: 'entities', row, title, target: { type: 'entity', id } },
    column,
    markdown,
    current?.about ?? null,
    markdownToStory,
    nameLookup,
  );

  const version = entityVersionSchema.safeParse({
    entityId: id,
    displayName: names.english,
    names,
    aliases: given(record.aliases, current?.aliases ?? []),
    summary: given(record.summary, current?.summary ?? null),
    about,
    isOngoing: given(record.isOngoing, current?.isOngoing ?? false),
    honorificKey: given(record.honorificKey, current?.honorificKey ?? null),
    // An import has no avatar column (M82): an update keeps the one the author chose.
    avatarKey: current?.avatarKey ?? null,
    imageryPolicy: given(record.imageryPolicy, current?.imageryPolicy ?? 'default'),
  });
  if (!version.success) {
    failIssues(state, 'entities', row, version.error.issues);
    return;
  }
  for (const { column, message } of entityConventionIssues(version.data, record.entityType)) {
    fail(state, 'entities', row, column, message);
  }
  const citations = citationsOfFile(
    state,
    'entities',
    row,
    record.sourceIds,
    existing?.citations ?? [],
  );

  settle(
    state,
    { section: 'entities', row },
    record.entityType,
    existing,
    { version: version.data, citations },
    {
      add: createEntityOperation({
        slug: draft.slug,
        entityType: record.entityType,
        version: version.data,
        citations,
        lifespanEventId: draft.lifespanEventId,
      }),
      update: { op: 'save_entity', version: version.data, citations },
    },
  );
}

function planEntities(state: State, rows: ImportRecords['entities']): NameLookup {
  const drafts = rows.flatMap((entry) => {
    const draft = openEntity(state, entry);
    return draft === null ? [] : [draft];
  });
  // Every name is known before any story is read, so a story can mention an entity of the file.
  for (const draft of drafts) {
    const { id, slug, names, record, existing } = draft;
    const aliases = given(record.aliases, existing?.version.aliases ?? []);
    const entity: EntityState = {
      id,
      archived: false,
      title: names.english,
      forms: nameTexts(names.english, aliases, names),
    };
    state.entities.byId.set(id, entity);
    state.entities.bySlug.set(slug, entity);
    const lifespan: EventState = {
      id: draft.lifespanEventId,
      archived: false,
      title: fillTemplate(strings.author.entity.editor.lifespanTitle, { name: names.english }),
      ownerEntityId: id,
    };
    state.events.byId.set(lifespan.id, lifespan);
    state.events.bySlug.set(lifespanSlugOf(slug), lifespan);
  }
  const nameLookup = nameLookupOf(state);
  for (const draft of drafts) {
    finishEntity(state, draft, nameLookup);
  }
  return nameLookup;
}

/**
 * The place an event is at: the file's (a place of the workspace by id or by name), or the
 * current one when the file says nothing; `null` clears it. A place the
 * workspace has no one of, or more than one of, is reported (a draft says so in `unmatched`
 * instead) and the current place is kept.
 */
function placeOf(
  state: State,
  where: Where,
  written: string | null | undefined,
  current: string | null,
): string | null {
  if (written === undefined) {
    return current;
  }
  if (written === null) {
    return null;
  }
  const places = state.world.places.filter((place) => !place.archived);
  const wanted = normalizeSearchText(written);
  const named =
    places.filter((place) => place.id === written).length === 1
      ? places.filter((place) => place.id === written)
      : places.filter((place) => normalizeSearchText(place.name) === wanted);
  const [only] = named;
  if (only !== undefined && named.length === 1) {
    return only.id;
  }
  const reason = named.length === 0 ? 'unknown' : 'ambiguous';
  if (state.draft) {
    state.unmatched.place = { name: written, reason };
    return current;
  }
  const message = reason === 'unknown' ? text.unknownPlace : text.ambiguousPlace;
  fail(state, where.section, where.row, 'place', fillTemplate(message, { name: written }));
  return current;
}

// Events -------------------------------------------------------------------------------------

function planEvents(state: State, rows: ImportRecords['events'], nameLookup: NameLookup): void {
  const held = new Map(state.world.events.map((event) => [event.id, event]));
  for (const { row, record } of rows) {
    const matched = matchRecord(
      state,
      { section: 'events', row },
      {
        byId: record.eventId === undefined ? undefined : state.events.byId.get(record.eventId),
        bySlug: record.slug === undefined ? undefined : state.events.bySlug.get(record.slug),
        id: record.eventId,
      },
    );
    if (matched === null) {
      continue;
    }
    const { known } = matched;
    if (known?.ownerEntityId !== undefined && known.ownerEntityId !== null) {
      fail(state, 'events', row, null, text.lifespanOwned);
      continue;
    }
    if (known?.archived === true) {
      fail(state, 'events', row, null, text.archived);
      continue;
    }
    const existing = known === undefined ? undefined : held.get(known.id);
    const current = existing?.version;
    const title = given(record.title, current?.title);
    if (title === undefined) {
      fail(state, 'events', row, 'title', text.titleRequired);
      continue;
    }
    const id = known?.id ?? record.eventId ?? state.newId();
    if (repeated(state, 'events', row, id)) {
      continue;
    }
    const kind = given(record.kind, current?.kind ?? 'momentary');
    const displayClass = given(
      record.displayClass,
      current?.displayClass ?? (kind === 'duration' ? 'period' : 'event'),
    );
    if (displayClass === 'lifespan') {
      fail(state, 'events', row, 'displayClass', text.lifespanDisplay);
      continue;
    }
    const body = richText(
      state,
      { section: 'events', row, title, target: { type: 'event', id } },
      'body',
      record.body,
      current?.body ?? null,
      markdownToStory,
      nameLookup,
    );
    const place = placeOf(
      state,
      { section: 'events', row },
      record.place,
      current?.placeId ?? null,
    );
    const version = eventVersionSchema.safeParse({
      eventId: id,
      title,
      titleAr: given(record.titleAr, current?.titleAr ?? null),
      summary: given(record.summary, current?.summary ?? null),
      body,
      kind,
      displayClass,
      placeId: place,
      look: given(record.look, current?.look ?? 'default'),
    });
    if (!version.success) {
      failIssues(state, 'events', row, version.error.issues);
      continue;
    }
    const citations = citationsOfEvent(
      state,
      { section: 'events', row },
      record,
      existing?.citations ?? [],
    );
    const slug = existing?.slug ?? record.slug ?? slugOf(title, id, 'event');
    const event: EventState = { id, archived: false, title, ownerEntityId: null };
    state.events.byId.set(id, event);
    state.events.bySlug.set(slug, event);
    const outcome = settle(
      state,
      { section: 'events', row },
      'event',
      existing,
      { version: version.data, citations },
      {
        add: { op: 'create_event', slug, version: version.data, citations },
        update: { op: 'save_event', version: version.data, citations },
      },
    );
    state.outcomes.push({ row, title, slug, eventId: id, outcome });
  }
}

// Passages -----------------------------------------------------------------------------------

type WorldPassage = World['passages'][number];

/** A passage of the file, matched or new, once its reference is known and before its links are read. */
interface PassageDraft {
  readonly row: number;
  readonly record: ImportRecords['passages'][number]['record'];
  readonly id: string;
  readonly existing: WorldPassage | undefined;
  readonly reference: PassageReference;
}

/**
 * Matches a passage of the file to the workspace by `passageId`, else by its reference (the one
 * passage that is not archived and has exactly that reference); or makes it new. A reference two
 * passages share, or an id and a reference that name two passages, is an error. A passage is
 * known by its reference to the quotations of the file once it is opened.
 */
function openPassage(
  state: State,
  { row, record }: ImportRecords['passages'][number],
): PassageDraft | null {
  const { passages, collections } = state.world;
  const written =
    record.reference === undefined ? undefined : parseReference(record.reference, collections);
  if (written === null) {
    fail(state, 'passages', row, 'reference', text.badReference);
    return null;
  }
  const byId = passages.find((passage) => passage.id === record.passageId);
  const named =
    written === undefined
      ? []
      : passages.filter(
          (passage) => !passage.archived && sameReference(passage.version.reference, written),
        );
  const existing = record.passageId === undefined ? named[0] : byId;
  const taken = named.filter((passage) => passage.id !== existing?.id);
  if (record.passageId === undefined && named.length > 1) {
    fail(
      state,
      'passages',
      row,
      'reference',
      fillTemplate(text.referenceAmbiguous, {
        ids: named.map((passage) => passage.id).join(', '),
        reference: record.reference ?? '',
      }),
    );
    return null;
  }
  if (
    record.passageId !== undefined &&
    taken.length > 0 &&
    (existing === undefined ||
      (written !== undefined && !sameReference(existing.version.reference, written)))
  ) {
    fail(state, 'passages', row, 'passageId', text.idAndReferenceDiffer);
    return null;
  }
  if (existing?.archived === true) {
    fail(state, 'passages', row, null, text.archived);
    return null;
  }
  const reference = written ?? existing?.version.reference;
  if (reference === undefined) {
    fail(state, 'passages', row, 'reference', text.passageReferenceRequired);
    return null;
  }
  if (existing !== undefined && existing.version.reference.kind !== reference.kind) {
    fail(
      state,
      'passages',
      row,
      'reference',
      fillTemplate(text.kindChanged, { was: existing.version.reference.kind }),
    );
    return null;
  }
  const id = existing?.id ?? record.passageId ?? state.newId();
  if (
    repeated(state, 'passages', row, id) ||
    repeated(state, 'passages', row, `reference ${canonicalJson(reference)}`)
  ) {
    return null;
  }
  state.passages.set(id, { id, archived: false, reference });
  return { row, record, id, existing, reference };
}

/**
 * The links a passage ends with: the file's, each to an event of the workspace or the file that
 * is not archived and fits the passage's kind, or the current ones when the file says nothing.
 * `null` after reporting what is wrong.
 */
function linksOfPassage(
  state: State,
  draft: PassageDraft,
  current: readonly PassageLink[],
): PassageLink[] | null {
  const { row, record, reference } = draft;
  const wanted = record.links ?? record.addLinks;
  if (record.links !== undefined && record.addLinks !== undefined) {
    fail(state, 'passages', row, 'addLinks', text.linksAndAddLinks);
    return null;
  }
  if (wanted === undefined) {
    return [...current];
  }
  const before = state.errors.length;
  const named = record.links === undefined ? 'addLinks' : 'links';
  const resolved = wanted.flatMap((link, index): PassageLink[] => {
    const column = `${named}.${String(index)}`;
    const event = lookup(state.events, link.event);
    if (event === undefined || event.archived) {
      fail(
        state,
        'passages',
        row,
        `${column}.event`,
        event === undefined
          ? fillTemplate(text.unknownRecord, { ref: link.event, kind: text.kindOf.event })
          : text.archived,
      );
      return [];
    }
    const problem = relationProblem(reference.kind, link.relation);
    if (problem !== null) {
      fail(state, 'passages', row, `${column}.relation`, problem);
      return [];
    }
    return [
      {
        eventId: event.id,
        relation: link.relation,
        ...(link.note === undefined ? {} : { note: link.note }),
      },
    ];
  });
  if (state.errors.length > before) {
    return null;
  }
  // Links to add keep the ones the passage has, but a link to an event and relation again is the new one.
  const kept =
    record.links !== undefined
      ? []
      : current.filter(
          (link) =>
            !resolved.some((add) => add.eventId === link.eventId && add.relation === link.relation),
        );
  const links = [...kept, ...resolved];
  const checked = passageLinksSchema.safeParse(links);
  if (!checked.success) {
    for (const issue of checked.error.issues) {
      fail(state, 'passages', row, ['links', ...issue.path.map(String)].join('.'), issue.message);
    }
    return null;
  }
  return checked.data;
}

function finishPassage(state: State, draft: PassageDraft, nameLookup: NameLookup): void {
  const { row, record, id, existing, reference } = draft;
  const current = existing?.version;
  const arabic = given(record.arabic, current?.arabic);
  const translation = given(record.translation, current?.translation);
  if (arabic === undefined || translation === undefined) {
    fail(
      state,
      'passages',
      row,
      arabic === undefined ? 'arabic' : 'translation',
      arabic === undefined ? text.passageArabicRequired : text.passageTranslationRequired,
    );
    return;
  }
  const title = passageLabel(reference, state.world.collections);
  const note = richText(
    state,
    { section: 'passages', row, title, target: { type: 'passage', id } },
    'note',
    record.note,
    current?.note ?? null,
    markdownToAccount,
    nameLookup,
  );
  const sourceId = given(record.sourceId, current?.sourceId ?? null);
  if (typeof record.sourceId === 'string' && !state.sourceIds.has(record.sourceId)) {
    fail(
      state,
      'passages',
      row,
      'sourceId',
      fillTemplate(text.unknownSource, { id: record.sourceId }),
    );
  }
  const links = linksOfPassage(state, draft, existing?.links ?? []);
  const eraKey = given(record.era, current?.eraKey ?? null);
  if (links !== null && !isPlacedOnce(eraKey, links.length)) {
    fail(state, 'passages', row, 'era', PLACEMENT_MESSAGE);
    return;
  }
  const version = passageVersionSchema.safeParse({
    reference,
    arabic,
    transliteration: given(record.transliteration, current?.transliteration ?? null),
    translation,
    sourceId,
    note,
    eraKey,
  });
  if (!version.success) {
    failIssues(state, 'passages', row, version.error.issues);
    return;
  }
  if (links === null) {
    return;
  }
  const ordered = sortedLinks(links);
  settle(
    state,
    { section: 'passages', row },
    'passage',
    existing && { version: { version: existing.version, links: sortedLinks(existing.links) } },
    { version: { version: version.data, links: ordered } },
    {
      add: {
        op: 'create_passage',
        passageId: id,
        slug: passageSlugOf(reference, id, state.world.collections),
        version: version.data,
        links: ordered,
      },
      update: { op: 'save_passage', passageId: id, version: version.data, links: ordered },
    },
  );
}

// Participations -----------------------------------------------------------------------------

/** The entity a participation names: by id or slug, else by name as `[[Name]]` is matched. */
function entityOf(
  state: State,
  nameLookup: NameLookup,
  reference: string,
): { readonly entity: EntityState } | { readonly reason: 'unknown' | 'ambiguous' } {
  const direct = lookup(state.entities, reference);
  if (direct !== undefined) {
    return { entity: direct };
  }
  const named = nameLookup(reference);
  const entity = named.kind === 'one' ? state.entities.byId.get(named.entityId) : undefined;
  return entity === undefined
    ? { reason: named.kind === 'ambiguous' ? 'ambiguous' : 'unknown' }
    : { entity };
}

/** The key of the role a participation names, by its key or by its label (accents and case do not matter). */
function roleKeyOf(roles: ReadonlyMap<string, string>, written: string): string | undefined {
  if (roles.has(written)) {
    return written;
  }
  const wanted = normalizeSearchText(written);
  return [...roles].find(([, label]) => normalizeSearchText(label) === wanted)?.[0];
}

function planParticipations(
  state: State,
  rows: ImportRecords['participations'],
  nameLookup: NameLookup,
): void {
  const { world } = state;
  /** The next editorial order of each event: after the participations it has. */
  const nextOrder = new Map<string, number>();
  const orderAfter = (eventId: string): number => {
    const next =
      nextOrder.get(eventId) ??
      Math.max(
        -1,
        ...world.participations
          .filter((part) => part.version.eventId === eventId && !part.archived)
          .map((part) => part.version.editorialOrder),
      ) + 1;
    nextOrder.set(eventId, next + 1);
    return next;
  };
  for (const { row, record } of rows) {
    const event = lookup(state.events, record.event);
    const found = entityOf(state, nameLookup, record.entity);
    const roleKey = roleKeyOf(world.roles, record.roleKey);
    if (event === undefined) {
      fail(
        state,
        'participations',
        row,
        'event',
        fillTemplate(text.unknownRecord, { ref: record.event, kind: text.kindOf.event }),
      );
      continue;
    }
    if ('reason' in found || roleKey === undefined) {
      if (state.draft) {
        state.unmatched.people.push({
          name: record.entity,
          role: record.roleKey,
          entityId: 'entity' in found ? found.entity.id : null,
          roleKey: roleKey ?? null,
          reason: 'reason' in found ? found.reason : 'unknown',
        });
      } else if ('reason' in found) {
        const message =
          found.reason === 'ambiguous'
            ? fillTemplate(text.ambiguousPerson, { name: record.entity })
            : fillTemplate(text.unknownRecord, { ref: record.entity, kind: text.kindOf.entity });
        fail(state, 'participations', row, 'entity', message);
      } else {
        fail(
          state,
          'participations',
          row,
          'roleKey',
          fillTemplate(text.unknownRole, { role: record.roleKey }),
        );
      }
      continue;
    }
    const { entity } = found;
    if (entity.archived || event.archived) {
      fail(state, 'participations', row, entity.archived ? 'entity' : 'event', text.archived);
      continue;
    }
    if (repeated(state, 'participations', row, `${entity.id}:${event.id}:${roleKey}`)) {
      continue;
    }
    const existing = world.participations.find(
      ({ version }) =>
        version.entityId === entity.id &&
        version.eventId === event.id &&
        version.roleKey === roleKey,
    );
    if (existing?.archived === true) {
      fail(state, 'participations', row, null, text.archived);
      continue;
    }
    const current = existing?.version;
    const title = `${entity.title} · ${event.title}`;
    const target: WorkspaceTarget =
      event.ownerEntityId === null
        ? { type: 'event', id: event.id }
        : { type: 'entity', id: event.ownerEntityId };
    const narrative = richText(
      state,
      { section: 'participations', row, title, target },
      'narrative',
      record.narrative,
      current?.narrative ?? null,
      markdownToAccount,
      nameLookup,
    );
    const version = participationVersionSchema.safeParse({
      entityId: entity.id,
      eventId: event.id,
      roleKey,
      roleLabel: given(record.roleLabel, current?.roleLabel ?? null),
      headline: given(record.headline, current?.headline ?? null),
      narrative,
      editorialOrder: given(record.editorialOrder, current?.editorialOrder ?? orderAfter(event.id)),
      impliedRulesEnabled: given(record.impliedRulesEnabled, current?.impliedRulesEnabled ?? true),
    });
    if (!version.success) {
      failIssues(state, 'participations', row, version.error.issues);
      continue;
    }
    const citations = citationsOfFile(
      state,
      'participations',
      row,
      record.sourceIds,
      existing?.citations ?? [],
    );
    const operation: Operation = {
      op: 'save_participation',
      participationId: existing?.id ?? state.newId(),
      version: version.data,
      citations,
    };
    settle(
      state,
      { section: 'participations', row },
      'participation',
      existing,
      { version: version.data, citations },
      { add: operation, update: operation },
    );
  }
}

// Rules --------------------------------------------------------------------------------------

function planRules(state: State, rows: ImportRecords['rules']): void {
  const held = new Map(state.world.rules.map((rule) => [rule.id, rule]));
  const eventId = (reference: string): string | null => {
    const event = lookup(state.events, reference);
    return event === undefined || event.archived ? null : event.id;
  };
  for (const { row, record } of rows) {
    if (repeated(state, 'rules', row, record.ruleId)) {
      continue;
    }
    const existing = held.get(record.ruleId);
    if (existing?.archived === true) {
      fail(state, 'rules', row, 'ruleId', text.archived);
      continue;
    }
    const made = ruleOfRecord(record.rule, eventId);
    if (!made.ok) {
      fail(state, 'rules', row, 'rule', made.message);
      continue;
    }
    const citations = citationsOfFile(
      state,
      'rules',
      row,
      record.sourceIds,
      existing?.citations ?? [],
    );
    const operation: Operation = {
      op: 'save_rule',
      ruleId: record.ruleId,
      rule: made.rule,
      citations,
    };
    settle(
      state,
      { section: 'rules', row },
      'rule',
      existing && { version: existing.rule, citations: existing.citations },
      { version: made.rule, citations },
      { add: operation, update: operation },
    );
  }
}

// Reading paths and featured comparisons -----------------------------------------------------

/** The id of an entity a record names by id or slug, or `null` after saying what is wrong. */
function entityIdOf(state: State, where: Where, column: string, reference: string): string | null {
  const entity = lookup(state.entities, reference);
  if (entity === undefined) {
    fail(
      state,
      where.section,
      where.row,
      column,
      fillTemplate(text.unknownRecord, { ref: reference, kind: text.kindOf.entity }),
    );
    return null;
  }
  if (entity.archived) {
    fail(state, where.section, where.row, column, text.archived);
    return null;
  }
  return entity.id;
}

/** What the file gives for an optional entity (`null` clears it), or the current one. */
function optionalEntityOf(
  state: State,
  where: Where,
  column: string,
  reference: string | null | undefined,
  current: string | null,
): { readonly id: string | null } | null {
  if (reference === undefined) {
    return { id: current };
  }
  if (reference === null) {
    return { id: null };
  }
  const id = entityIdOf(state, where, column, reference);
  return id === null ? null : { id };
}

/** Takes the first of `pool` that `matches`, so no existing step is matched twice. */
function takeFirst<T>(pool: T[], matches: (item: T) => boolean): T | undefined {
  const at = pool.findIndex(matches);
  return at < 0 ? undefined : pool.splice(at, 1)[0];
}

/**
 * The steps of a path as the file gives them, each kept as the step it matches: the one with
 * its `itemId`, else the first not yet matched on the same event and endpoint, so importing the
 * same file again changes nothing and a reader's place survives. What a step leaves out it keeps
 * from the step it matches; a step that matches none is new. `null` after reporting a problem.
 */
function stepsOf(
  state: State,
  at: Where & { readonly title: string; readonly id: string },
  record: ImportRecords['paths'][number]['record'],
  held: readonly ReadingPathItem[],
  nameLookup: NameLookup,
): ReadingPathItem[] | null {
  if (record.steps === undefined) {
    return [...held];
  }
  const explicit = record.steps.flatMap((step) => (step.itemId === undefined ? [] : [step.itemId]));
  if (new Set(explicit).size !== explicit.length) {
    fail(state, at.section, at.row, 'steps', text.stepTwice);
    return null;
  }
  const pool = held.filter((item) => !explicit.includes(item.itemId));
  const target: WorkspaceTarget = { type: 'reading_path', id: at.id };
  const items: ReadingPathItem[] = [];
  const before = state.errors.length;
  record.steps.forEach((step, index) => {
    const column = `steps.${String(index)}`;
    const event = lookup(state.events, step.event);
    if (event === undefined || event.archived) {
      fail(
        state,
        at.section,
        at.row,
        `${column}.event`,
        event === undefined
          ? fillTemplate(text.unknownRecord, { ref: step.event, kind: text.kindOf.event })
          : text.archived,
      );
      return;
    }
    const endpoint = step.endpoint ?? null;
    if (endpoint !== null && event.ownerEntityId === null) {
      fail(state, at.section, at.row, `${column}.endpoint`, text.endpointNotLifespan);
      return;
    }
    const matched =
      step.itemId === undefined
        ? takeFirst(pool, (item) => item.eventId === event.id && item.endpoint === endpoint)
        : held.find((item) => item.itemId === step.itemId);
    const perspective = optionalEntityOf(
      state,
      at,
      `${column}.perspective`,
      step.perspective,
      matched?.perspectiveEntityId ?? null,
    );
    if (perspective === null) {
      return;
    }
    items.push({
      itemId: step.itemId ?? matched?.itemId ?? state.newId(),
      position: index,
      eventId: event.id,
      endpoint,
      narrative: richText(
        state,
        { ...at, target },
        `${column}.note`,
        step.note,
        matched?.narrative ?? null,
        markdownToAccount,
        nameLookup,
      ),
      perspectiveEntityId: perspective.id,
    });
  });
  return state.errors.length === before ? items : null;
}

function planPaths(state: State, rows: ImportRecords['paths'], nameLookup: NameLookup): void {
  const { paths } = state.world;
  for (const { row, record } of rows) {
    const where: Where = { section: 'paths', row };
    const matched = matchRecord(state, where, {
      byId: paths.find((path) => path.id === record.pathId),
      bySlug: paths.find((path) => path.slug === record.slug),
      id: record.pathId,
    });
    if (matched === null) {
      continue;
    }
    const existing = matched.known;
    if (existing?.archived === true) {
      fail(state, 'paths', row, null, text.archived);
      continue;
    }
    const current = existing?.version;
    const title = given(record.title, current?.title);
    if (title === undefined) {
      fail(state, 'paths', row, 'title', text.pathTitleRequired);
      continue;
    }
    const id = existing?.id ?? record.pathId ?? state.newId();
    const slug = existing?.slug ?? record.slug ?? slugOf(title, id, 'path');
    if (repeated(state, 'paths', row, id) || repeated(state, 'paths', row, `slug ${slug}`)) {
      continue;
    }
    const perspective = optionalEntityOf(
      state,
      where,
      'perspective',
      record.perspective,
      current?.perspectiveEntityId ?? null,
    );
    const items = stepsOf(
      state,
      { ...where, title, id },
      record,
      existing?.items ?? [],
      nameLookup,
    );
    if (perspective === null || items === null) {
      continue;
    }
    const version = readingPathVersionSchema.safeParse({
      title,
      summary: given(record.summary, current?.summary ?? null),
      perspectiveEntityId: perspective.id,
    });
    if (!version.success) {
      failIssues(state, 'paths', row, version.error.issues);
      continue;
    }
    settle(
      state,
      where,
      'path',
      existing && { version: { version: existing.version, items: existing.items } },
      { version: { version: version.data, items } },
      {
        add: { op: 'save_reading_path', pathId: id, slug, version: version.data, items },
        update: { op: 'save_reading_path', pathId: id, version: version.data, items },
      },
    );
  }
}

function planComparisons(state: State, rows: ImportRecords['comparisons']): void {
  const { comparisons } = state.world;
  for (const { row, record } of rows) {
    const where: Where = { section: 'comparisons', row };
    const matched = matchRecord(state, where, {
      byId: comparisons.find((comparison) => comparison.id === record.comparisonId),
      bySlug: comparisons.find((comparison) => comparison.slug === record.slug),
      id: record.comparisonId,
    });
    if (matched === null) {
      continue;
    }
    const existing = matched.known;
    if (existing?.archived === true) {
      fail(state, 'comparisons', row, null, text.archived);
      continue;
    }
    const current = existing?.version;
    const title = given(record.title, current?.title);
    if (title === undefined) {
      fail(state, 'comparisons', row, 'title', text.comparisonTitleRequired);
      continue;
    }
    if (current === undefined && record.entities === undefined) {
      fail(state, 'comparisons', row, 'entities', text.livesRequired);
      continue;
    }
    const id = existing?.id ?? record.comparisonId ?? state.newId();
    const slug = existing?.slug ?? record.slug ?? slugOf(title, id, 'comparison');
    if (
      repeated(state, 'comparisons', row, id) ||
      repeated(state, 'comparisons', row, `slug ${slug}`)
    ) {
      continue;
    }
    const lives = record.entities?.map((reference, index) =>
      entityIdOf(state, where, `entities.${String(index)}`, reference),
    );
    const window =
      record.window === undefined || record.window === null
        ? null
        : dateWindow(dateFormOf(record.window));
    if (window?.ok === false) {
      fail(
        state,
        'comparisons',
        row,
        'window',
        fillTemplate(text.windowDate, { message: window.message }),
      );
    }
    if (lives?.includes(null) === true || window?.ok === false) {
      continue;
    }
    const version = featuredComparisonVersionSchema.safeParse({
      title,
      summary: given(record.summary, current?.summary ?? null),
      entityIds: lives ?? current?.entityIds,
      mode: given(record.mode, current?.mode ?? 'lanes'),
      viewWindow:
        record.window === undefined ? (current?.viewWindow ?? null) : (window?.window ?? null),
      displayCalendars: given(
        record.displayCalendars,
        current?.displayCalendars ?? ['hijri', 'ce'],
      ),
    });
    if (!version.success) {
      failIssues(state, 'comparisons', row, version.error.issues);
      continue;
    }
    settle(
      state,
      where,
      'comparison',
      existing && { version: existing.version },
      { version: version.data },
      {
        add: {
          op: 'save_featured_comparison',
          comparisonId: id,
          slug,
          version: version.data,
        },
        update: { op: 'save_featured_comparison', comparisonId: id, version: version.data },
      },
    );
  }
}

// The plan -----------------------------------------------------------------------------------

function registerWorld(state: State): void {
  for (const entity of state.world.entities) {
    const { version } = entity;
    const names = entityNamesV1Schema.safeParse(version.names);
    const held: EntityState = {
      id: entity.id,
      archived: entity.archived,
      title: version.displayName,
      forms: nameTexts(version.displayName, version.aliases, names.success ? names.data : null),
    };
    state.entities.byId.set(entity.id, held);
    state.entities.bySlug.set(entity.slug, held);
  }
  for (const event of state.world.events) {
    const held: EventState = {
      id: event.id,
      archived: event.archived,
      title: event.version.title,
      ownerEntityId: event.ownerEntityId,
    };
    state.events.byId.set(event.id, held);
    state.events.bySlug.set(event.slug, held);
  }
  for (const passage of state.world.passages) {
    state.passages.set(passage.id, {
      id: passage.id,
      archived: passage.archived,
      reference: passage.version.reference,
    });
  }
  for (const source of state.world.sources) {
    if (!source.archived) {
      state.sourceIds.add(source.id);
      const key = normalizeSearchText(source.version.title);
      state.sourcesByTitle.set(key, [...(state.sourcesByTitle.get(key) ?? []), source.id]);
    }
  }
}

/**
 * What an import file would change in the workspace (plan 7.8): the operations of one workspace
 * edit, a count of what is new, changed, and already as the file says, the rows that cannot be
 * imported, and the names left as plain text. A file with any error imports nothing, so a caller
 * saves the operations only when `errors` is empty. `newId` allocates the id of a new record.
 */
export function planImport(
  records: ImportRecords,
  world: World,
  newId: () => string,
  options: PlanOptions = {},
): Plan {
  const state: State = {
    world,
    newId,
    draft: options.draft === true,
    outcomes: [],
    unmatched: { people: [], place: null },
    sourcesByTitle: new Map(),
    errors: [],
    warnings: [],
    flagged: [],
    added: emptyCounts(),
    updated: emptyCounts(),
    unchanged: emptyCounts(),
    operations: {
      sources: [],
      entities: [],
      events: [],
      passages: [],
      participations: [],
      rules: [],
      paths: [],
      comparisons: [],
    },
    origins: new Map(),
    sourceIds: new Set(),
    entities: directory(),
    events: directory(),
    passages: new Map(),
    seen: new Map(),
  };
  registerWorld(state);
  for (const { record } of records.sources) {
    state.sourceIds.add(record.sourceId);
  }
  planSources(state, records.sources);
  const nameLookup = planEntities(state, records.entities);
  // A passage is opened before the events, so a quotation in an event's body can point at it, and
  // finished after them, so its links can name an event of the file.
  const passages = records.passages.flatMap((entry) => {
    const draft = openPassage(state, entry);
    return draft === null ? [] : [draft];
  });
  planEvents(state, records.events, nameLookup);
  for (const draft of passages) {
    finishPassage(state, draft, nameLookup);
  }
  planParticipations(state, records.participations, nameLookup);
  planRules(state, records.rules);
  planPaths(state, records.paths, nameLookup);
  planComparisons(state, records.comparisons);
  const { operations } = state;
  return {
    operations: [
      ...operations.sources,
      ...operations.entities,
      ...operations.events,
      ...operations.passages,
      ...operations.participations,
      ...operations.rules,
      ...operations.paths,
      ...operations.comparisons,
    ],
    added: state.added,
    updated: state.updated,
    unchanged: state.unchanged,
    errors: state.errors,
    warnings: state.warnings,
    flagged: state.flagged,
    origins: state.origins,
    events: state.outcomes,
    unmatched: state.unmatched,
  };
}
