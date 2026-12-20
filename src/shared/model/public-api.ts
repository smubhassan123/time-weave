import { z } from 'zod';

import { assertNever } from '@/shared/helpers';

import {
  boundKindSchema,
  compareDecimalStrings,
  decimalStringSchema,
  numrangeBoundsSchema,
} from './bounds';
import {
  displayClassSchema,
  entityNamesSchema,
  eventKindSchema,
  sourceKindSchema,
} from './content';
import {
  crossSectionKnownSchema,
  crossSectionStatusSchema,
  derivationSchema,
  membershipAnswerSchema,
  orderAnswerSchema,
} from './engine-answers';
import { passageKindSchema } from './passage-reference';
import { passageRelationSchema } from './passages';
import { PREVIEW_RELEASE, PREVIEW_SEGMENT } from './preview';
import {
  comparisonModeSchema,
  dateWordsSchema,
  displayCalendarSchema,
  endpointSchema,
  entityTypeSchema,
  identifierSchema,
  idSchema,
  nonBlankSchema,
  personNamePartSchema,
  roleKeySchema,
  slugSchema,
} from './primitives';
import {
  defaultDisplaySettings,
  displayOverridesSchema,
  displaySettingValues,
} from './reader-cookie';
import type { DisplaySettings } from './reader-cookie';
import { sourcePrecisionSchema } from './rules';

/**
 * Public read responses (plan 9.5), built from reusable parts. Every object is strict, so a
 * field the plan rules out is rejected: there is no `displayDate` in timing (plan 9.5), and a
 * comparison carries participation headlines, never narratives.
 *
 * The routes of M32 are defined here: the current release, an entity, a life's contents, an event
 * (with a perspective), a page of participants, the comparison, order, and unplaced groups. The
 * cross-section (M33) composes the same parts, and search (M43) is at the end; the reading path (M45) follows the contents.
 *
 * A release is named by its number, a positive integer (ADR 0004: `getPublishedRelease(number)`),
 * in URLs (`/r/42/...`) and in every response (`"release": 42`).
 */

/** The public name of a published release. */
export const releaseNumberSchema = z.int().min(1);

/**
 * The release a read response says it was read from: a published release's number, or
 * `PREVIEW_RELEASE` for the author's preview (M70).
 */
export const readReleaseSchema = z.int().min(PREVIEW_RELEASE);

/** The `{release}` path segment of a published release: digits without a leading zero, never the preview. */
export const publishedReleaseParamSchema = z
  .string()
  .regex(/^[1-9][0-9]*$/)
  .transform(Number)
  .pipe(releaseNumberSchema);

/**
 * The `{release}` path segment of a reader page or public API route: a published release's
 * number, or `preview` for the author's preview (M70). The author's verify route keeps
 * `publishedReleaseParamSchema`: there is nothing to verify in a preview.
 */
export const releaseParamSchema = z.union([
  publishedReleaseParamSchema,
  z.literal(PREVIEW_SEGMENT).transform(() => PREVIEW_RELEASE),
]);

/** The most lives one comparison selects (the request and its lanes grow with the list). */
export const MAX_SELECTED_ENTITIES = 20;

/** `entities=` is one comma-separated value of life ids; a repeated id counts once. */
export const entityListSchema = z
  .string()
  .transform((text) => [...new Set(text.split(','))])
  .pipe(z.array(idSchema).min(1).max(MAX_SELECTED_ENTITIES));

/** The viewport `[from, to)` must start before it ends. */
const windowStartsBeforeEnd = ({
  from,
  to,
}: {
  from?: string | undefined;
  to?: string | undefined;
}) => from === undefined || to === undefined || (compareDecimalStrings(from, to) ?? 0) < 0;
const windowError = { error: 'The window must start before it ends', path: ['to'] };

/** The query of `GET /r/{release}/comparison`: a viewport `[from, to)` in axis seconds. */
export const comparisonQuerySchema = z
  .object({
    entities: entityListSchema,
    from: decimalStringSchema.optional(),
    to: decimalStringSchema.optional(),
    mode: comparisonModeSchema.default('lanes'),
    cursor: nonBlankSchema.optional(),
  })
  .refine(windowStartsBeforeEnd, windowError);

/**
 * The `dates` setting a featured weave asks its readers for, from the calendars the author
 * listed (the first one leads). The default pair, Hijri then CE, asks for nothing, so a reader's
 * own choice stands unless the author chose something else.
 */
export function datesSettingOf(
  calendars: readonly z.infer<typeof displayCalendarSchema>[],
): DisplaySettings['dates'] | undefined {
  const [first, second] = calendars;
  if (first === undefined) {
    return undefined;
  }
  if (second === undefined || second === first) {
    return first === 'hijri' ? 'ah' : 'ce';
  }
  return first === 'hijri' ? undefined : 'ce-ah';
}

/** Where the bounds come from: the author's own date rules, or inferred by the engine (plan 5.4). */
export const timingBasisSchema = z.enum(['source', 'inferred']);

/** `status` classifies the event's endpoints with the bound kinds of ADR 0003. */
export const eventTimingSchema = z.strictObject({
  start: numrangeBoundsSchema,
  end: numrangeBoundsSchema,
  status: boundKindSchema,
  basis: timingBasisSchema,
  explanationId: nonBlankSchema.nullable(),
});
export type EventTiming = z.infer<typeof eventTimingSchema>;

export const laneSchema = z.strictObject({
  entityId: idSchema,
  type: entityTypeSchema,
  lifespanEventId: idSchema,
});
export type Lane = z.infer<typeof laneSchema>;

/** A participation as a lane mark and participant list show it: role and headline, no narrative. */
export const participationSummarySchema = z.strictObject({
  entityId: idSchema,
  eventId: idSchema,
  role: roleKeySchema,
  roleLabel: nonBlankSchema,
  headline: z.string().nullable(),
});
export type ParticipationSummary = z.infer<typeof participationSummarySchema>;

/** An event as a list shows it: no body, no participants. */
export const eventSummarySchema = z.strictObject({
  id: idSchema,
  title: nonBlankSchema,
  kind: eventKindSchema,
  displayClass: displayClassSchema,
  timing: eventTimingSchema,
});
export type EventSummary = z.infer<typeof eventSummarySchema>;

/** One end of an event, written `{eventId}.start` or `{eventId}.end` (plan 9.5). */
export const endpointRefSchema = z.string().regex(/^[0-9a-f-]{36}\.(start|end)$/i, {
  error: 'Expected an event id and an endpoint, such as <id>.start',
});

export const sourceSchema = z.strictObject({
  id: idSchema,
  kind: sourceKindSchema,
  title: nonBlankSchema,
  author: z.string().nullable(),
  locator: z.string().nullable(),
  /** Where in the source the citing page points ("p. 12"); `null` when the citation gives none. */
  citationLocator: z.string().nullable(),
  /** The source's PDF, only when the release holds the file (plan 13.1); `null` otherwise. */
  pdfHref: z.string().nullable(),
  url: z.string().nullable(),
  note: z.string().nullable(),
});
export type Source = z.infer<typeof sourceSchema>;

/** Sources, each once (the first of a source stands), for a page that lists them from several records. */
export function distinctSources(sources: readonly Source[]): Source[] {
  return sources.filter(
    (source, index) => sources.findIndex((other) => other.id === source.id) === index,
  );
}

export const placeSchema = z.strictObject({
  id: idSchema,
  name: nonBlankSchema,
  originalScriptName: z.string().nullable(),
  approxLat: z.number().nullable(),
  approxLon: z.number().nullable(),
});

/** Why a bound is what it is: the stored derivation, or `null` when it is stored as an artifact. */
export const explanationSchema = z.strictObject({
  id: idSchema,
  endpoint: endpointSchema,
  side: z.enum(['lower', 'upper']),
  derivation: derivationSchema.nullable(),
});

/** A participation with its part: the narrative as published HTML, and its own sources. */
export const participationDetailSchema = participationSummarySchema.extend({
  narrativeHtml: z.string().nullable(),
  sources: z.array(sourceSchema),
});
export type ParticipationDetail = z.infer<typeof participationDetailSchema>;

/**
 * Words the author wrote beside a date that no bound carries: "around 595" (approximate wording,
 * which places nothing, plan 5.12) or a date not yet interpreted (pending, plan 5.6). `endpoint`
 * is the end of the event the wording belongs to, or `null` for a momentary event's own date;
 * `text` is the author's own wording, `null` when none was kept.
 */
export const dateWordingSchema = z.strictObject({
  endpoint: endpointSchema.nullable(),
  text: nonBlankSchema.nullable(),
});
export type DateWording = z.infer<typeof dateWordingSchema>;

/**
 * What the release's date rules say about an event that its timing does not (plan 10.3): the
 * precision the author gave a momentary event's own date ("known month" or "known year"), and
 * the approximate and pending wording. `precision` is meaningful only while the event's timing
 * has the `source` basis: once other rules narrow the bound, it is no longer a known month.
 */
export const dateNoteSchema = z.strictObject({
  precision: sourcePrecisionSchema.nullable(),
  approximate: z.array(dateWordingSchema),
  pending: z.array(dateWordingSchema),
});
export type DateNote = z.infer<typeof dateNoteSchema>;

export const comparisonResponseSchema = z.strictObject({
  release: readReleaseSchema,
  axis: z.strictObject({
    unit: z.literal('second'),
    policyVersion: nonBlankSchema,
    displayCalendars: z.array(displayCalendarSchema).min(1),
  }),
  lanes: z.array(laneSchema),
  events: z.array(eventSummarySchema),
  participations: z.array(participationSummarySchema),
  periods: z.array(z.strictObject({ id: idSchema, eventId: idSchema })),
  /** Only events with something to say: a precision, approximate wording, or a pending date. */
  dateNotes: z.record(idSchema, dateNoteSchema),
  orderSummary: z.record(nonBlankSchema, orderAnswerSchema),
  nextCursor: nonBlankSchema.nullable(),
});
export type ComparisonResponse = z.infer<typeof comparisonResponseSchema>;

export const currentReleaseResponseSchema = z.strictObject({ release: releaseNumberSchema });

export type CurrentReleaseResponse = z.infer<typeof currentReleaseResponseSchema>;

/** `GET /r/{release}/entities/{id}`: the summary, lifespan, phases, tenures, and participations. */
export const entityResponseSchema = z.strictObject({
  release: readReleaseSchema,
  entity: z.strictObject({
    id: idSchema,
    slug: slugSchema,
    type: entityTypeSchema,
    displayName: nonBlankSchema,
    names: entityNamesSchema,
    aliases: z.array(z.string()),
    summary: z.string().nullable(),
    aboutHtml: z.string().nullable(),
    isOngoing: z.boolean(),
    honorificKey: z.string().nullable(),
    avatarKey: z.string().nullable(),
  }),
  lifespan: eventSummarySchema,
  phases: z.array(eventSummarySchema),
  tenures: z.array(eventSummarySchema),
  participations: z.array(participationSummarySchema),
  sources: z.array(sourceSchema),
});
export type EntityResponse = z.infer<typeof entityResponseSchema>;

export const contentsOrderSchema = z.enum(['time', 'telling']);
export type ContentsOrder = z.infer<typeof contentsOrderSchema>;

/**
 * `GET /r/{release}/entities/{id}/contents`: a life's chapters (its phases and tenures, in time
 * order), the periods of history (the release's placed `period` events, in time order), and its
 * events. `chapterId` is set only when the engine entails that the event lies inside the chapter.
 * `periodId` is set when the engine entails it or the whole window the event may fall in lies
 * inside the period's, and the innermost period is the one named; an event that only might be in
 * a period has none. A chapter's `periodIds` are the periods it is certainly inside or certainly
 * overlaps, in time order. In time order the events that have no calendar bounds at all are
 * listed apart in `unplaced`; in the author's telling every step is an item, in the path's order.
 */
export const contentsItemSchema = eventSummarySchema.extend({
  chapterId: idSchema.nullable(),
  periodId: idSchema.nullable(),
  participations: z.array(participationSummarySchema),
});
export const contentsChapterSchema = eventSummarySchema.extend({
  periodIds: z.array(idSchema),
});
export const contentsResponseSchema = z.strictObject({
  release: readReleaseSchema,
  entityId: idSchema,
  order: contentsOrderSchema,
  /** The reading path of the telling; `null` in time order. */
  pathId: idSchema.nullable(),
  chapters: z.array(contentsChapterSchema),
  periods: z.array(eventSummarySchema),
  items: z.array(contentsItemSchema),
  unplaced: z.array(contentsItemSchema),
});
export type ContentsResponse = z.infer<typeof contentsResponseSchema>;

/**
 * One step of a reading path (plan 2.7): a whole event, or one `endpoint` of an entity's lifespan
 * event. `itemId` names the step for good, whatever its position. `perspectiveEntityId` is the
 * step's own perspective, which overrides the path's (`stepPerspective`); `narrativeHtml` is the
 * author's note on the step. `event` carries the event's resolved timing, of both ends: a step at
 * one end reads that end's bound.
 */
export const pathItemSchema = z.strictObject({
  itemId: idSchema,
  eventId: idSchema,
  endpoint: endpointSchema.nullable(),
  perspectiveEntityId: idSchema.nullable(),
  narrativeHtml: z.string().nullable(),
  /** The sources the note cites (FU-175), listed with the event's on the step's page. */
  noteSources: z.array(sourceSchema),
  event: eventSummarySchema,
});
export type PathItem = z.infer<typeof pathItemSchema>;

/**
 * `GET /r/{release}/paths/{id}` (plan 9.5): a reading path with its notes and the resolved timing
 * of its events. The order is the author's and asserts no timing.
 */
export const pathResponseSchema = z.strictObject({
  release: readReleaseSchema,
  id: idSchema,
  title: nonBlankSchema,
  summary: z.string().nullable(),
  perspectiveEntityId: idSchema.nullable(),
  items: z.array(pathItemSchema),
});
export type PathResponse = z.infer<typeof pathResponseSchema>;

/**
 * Who a participant row names: the name in both scripts, the key of the honorific, if any, and
 * the key of the chosen avatar, if any (M82).
 */
export const participantEntitySchema = z.strictObject({
  id: idSchema,
  type: entityTypeSchema,
  name: nonBlankSchema,
  arabic: z.string().nullable(),
  honorificKey: z.string().nullable(),
  avatarKey: z.string().nullable(),
});
export type ParticipantEntity = z.infer<typeof participantEntitySchema>;

/**
 * A page of participants: their roles and headlines, and the entities they name (each once).
 * `total` is every participation that passes the filters, not counting the perspective entity's.
 */
export const participantsPageSchema = z.strictObject({
  items: z.array(participationSummarySchema),
  entities: z.array(participantEntitySchema),
  total: z.int().min(0),
  nextCursor: nonBlankSchema.nullable(),
});
export type ParticipantsPage = z.infer<typeof participantsPageSchema>;

/**
 * Who is in an event, whatever the filters: the participations by role (the role chips, in the
 * author's order) and by kind of entity ("312 people and 1 group"). Not counting the
 * perspective entity's own.
 */
export const compositionSchema = z.strictObject({
  people: z.int().min(0),
  groups: z.int().min(0),
  roles: z.array(
    z.strictObject({ role: roleKeySchema, roleLabel: nonBlankSchema, count: z.int().min(1) }),
  ),
});
export type Composition = z.infer<typeof compositionSchema>;

/** Participants per page (plan 9.7): an event with hundreds of them is never loaded whole. */
export const PARTICIPANT_PAGE_SIZE = 20;

/** `as=everyone`: an event read with no one's part leading. */
export const EVERYONE = 'everyone';

/** `as=`: the entity whose part leads an event, or everyone. */
export const readAsSchema = z.union([z.literal(EVERYONE), idSchema]);

/** The longest text a participant search takes. */
export const MAX_PARTICIPANT_QUERY = 100;

/**
 * The query of `GET /r/{release}/events/{id}/participants`. `role` keeps one role, `q` the
 * names and roles that contain a text, and `exclude` leaves out the entity that is shown apart.
 * All of them are bound into the cursor, so a cursor only continues the list it came from.
 */
export const participantsQuerySchema = z.object({
  cursor: nonBlankSchema.optional(),
  role: roleKeySchema.optional(),
  q: z.string().max(MAX_PARTICIPANT_QUERY).optional(),
  exclude: idSchema.optional(),
});
export type ParticipantsQuery = z.infer<typeof participantsQuerySchema>;

/**
 * A file attached to an event, as the reader's page lists it: where it is served is the release
 * and the id (`hrefs.asset`). A PDF is offered to open; an image is a candidate for the page's
 * look. The file's own name is never published.
 */
export const attachmentSchema = z.strictObject({
  assetId: idSchema,
  mediaType: nonBlankSchema,
  caption: nonBlankSchema.nullable(),
});
export type Attachment = z.infer<typeof attachmentSchema>;

/**
 * A passage an event is tied to, as the event's page lists it: where it is from (`reference`,
 * "33:9-10" or "Bukhari 3041"), how it is tied to the event, and the start of its translation
 * (`translation`, cut at a word at about 160 characters), with `id` to open the whole passage.
 */
export const eventPassageSchema = z.strictObject({
  id: idSchema,
  kind: passageKindSchema,
  reference: nonBlankSchema,
  relation: passageRelationSchema,
  translation: nonBlankSchema,
});
export type EventPassage = z.infer<typeof eventPassageSchema>;

/**
 * `GET /r/{release}/events/{id}?perspective=`: the perspective entity's participations with
 * their narratives first, then the event's shared content, then the first page of the others.
 * `perspective` is `null` for the neutral view (no perspective, or an entity that does not
 * take part in the event). `composition` counts the whole cast, not just the first page.
 */
export const eventResponseSchema = z.strictObject({
  release: readReleaseSchema,
  perspective: z
    .strictObject({
      entityId: idSchema,
      participations: z.array(participationDetailSchema),
    })
    .nullable(),
  event: z.strictObject({
    id: idSchema,
    slug: slugSchema,
    title: nonBlankSchema,
    titleAr: z.string().nullable(),
    kind: eventKindSchema,
    displayClass: displayClassSchema,
    summary: z.string().nullable(),
    bodyHtml: z.string().nullable(),
    place: placeSchema.nullable(),
    /** The page look, as stored: a key of the conventions' page looks, or one they do not name. */
    look: identifierSchema,
    /** The files attached to the event, in the author's order. */
    attachments: z.array(attachmentSchema),
    timing: eventTimingSchema,
    explanations: z.array(explanationSchema),
    sources: z.array(sourceSchema),
    /** The Quran verses and hadith tied to the event: the Quran first, in ayah order, then hadith. */
    passages: z.array(eventPassageSchema),
  }),
  participants: participantsPageSchema,
  composition: compositionSchema,
});
export type EventResponse = z.infer<typeof eventResponseSchema>;

/** `GET /r/{release}/events/{id}/participants?cursor=`: a further page. */
export const participantsResponseSchema = z.strictObject({
  release: readReleaseSchema,
  eventId: idSchema,
  participants: participantsPageSchema,
});
export type ParticipantsResponse = z.infer<typeof participantsResponseSchema>;

/** `GET /r/{release}/order?a=&b=`: what is known about the order of two endpoints. */
export const orderResponseSchema = z.strictObject({
  release: readReleaseSchema,
  a: endpointRefSchema,
  b: endpointRefSchema,
  answer: orderAnswerSchema,
});
export type OrderResponse = z.infer<typeof orderResponseSchema>;

/**
 * `GET /r/{release}/unplaced?entities=`: events with no calendar bounds, in groups that are
 * partial orders (plan 10.6). `order` lists the order the engine entails between the starts of
 * two events of the group, reduced to the edges no other edge implies (a path through an event
 * that is not in the selection counts). Two groups are not aligned with each other.
 */
export const unplacedResponseSchema = z.strictObject({
  release: readReleaseSchema,
  groups: z.array(
    z.strictObject({
      id: idSchema,
      events: z.array(eventSummarySchema),
      order: z.array(z.strictObject({ before: idSchema, after: idSchema })),
    }),
  ),
});
export type UnplacedResponse = z.infer<typeof unplacedResponseSchema>;

/**
 * Where a cross-section is taken, as `at=` writes it (plan 9.3): `event:{id}`, `date:{seconds}`
 * for an instant, or `date:{from}..{to}` for a span, the half-open `[from, to)` of a day or a
 * year. The values are axis seconds. Reading a calendar date ("5 AH") into a span is the
 * client's job, with the calendar module (M40).
 */
const afterPrefix = (prefix: string) =>
  z
    .string()
    .startsWith(prefix)
    .transform((text) => text.slice(prefix.length));

export const crossSectionAtSchema = z.union(
  [
    afterPrefix('event:')
      .pipe(idSchema)
      .transform((eventId) => ({ kind: 'event' as const, eventId })),
    afterPrefix('date:')
      .pipe(decimalStringSchema)
      .transform((at) => ({ kind: 'instant' as const, at })),
    afterPrefix('date:')
      .transform((text) => text.split('..'))
      .pipe(z.tuple([decimalStringSchema, decimalStringSchema]))
      .refine(([from, to]) => (compareDecimalStrings(from, to) ?? 0) < 0, {
        error: 'A span must start before it ends',
      })
      .transform(([from, to]) => ({ kind: 'span' as const, from, to })),
  ],
  { error: 'Expected event:<id>, date:<seconds>, or date:<from>..<to>' },
);
export type CrossSectionAt = z.infer<typeof crossSectionAtSchema>;

/** A cross-section's cursor as `at=` and `cursor=` write it: the inverse of `crossSectionAtSchema`. */
export function crossSectionAtText(at: CrossSectionAt): string {
  switch (at.kind) {
    case 'event':
      return `event:${at.eventId}`;
    case 'instant':
      return `date:${at.at}`;
    case 'span':
      return `date:${at.from}..${at.to}`;
    default:
      return assertNever(at);
  }
}

/** Zoom levels of the weave: 0 is the widest view, `ZOOM_MAX` the closest (plan 9.6, 10.2). */
export const ZOOM_MAX = 100;

/** `zoom=` is a level: digits without a leading zero, from 0 to `ZOOM_MAX`. */
const zoomSchema = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,2})$/)
  .transform(Number)
  .pipe(z.int().max(ZOOM_MAX));

/**
 * The bands of passages the weave can draw beside the lives (M56): "Revelation" places the
 * Quran at the time of the events its verses were revealed in, and "Hadith" the hadith at the
 * events they were said in. Both are off unless the link names them.
 */
export const WEAVE_BANDS = ['revelation', 'hadith'] as const;
export const weaveBandSchema = z.enum(WEAVE_BANDS);
export type WeaveBand = z.infer<typeof weaveBandSchema>;

/**
 * `bands=revelation,hadith`: the bands that are on, each once and in the order of `WEAVE_BANDS`.
 * A name that is not a band is off, so a link from a later version still opens.
 */
const bandsSchema = z
  .string()
  .transform((text) => WEAVE_BANDS.filter((band) => text.split(',').includes(band)));

/** What the weave and weave v2 say in their query about where the view is: the same names, the same values. */
const weaveViewShape = {
  cursor: crossSectionAtSchema.optional(),
  shared: z.literal('1').optional(),
  bands: bandsSchema.optional().catch(undefined),
  view: z.literal('list').optional(),
  open: idSchema.optional(),
  as: readAsSchema.optional(),
  ...displayOverridesSchema.shape,
};

/**
 * The query of the weave page (plan 9.6): the comparison's lives, mode and window, plus where
 * the view is: `zoom` (a level), `cursor` (`event:{id}`, or `date:` as the cross-section writes
 * it), `shared=1` for the shared-moments-only filter, and `bands` for the bands of passages
 * that are on. `from` and `to` set the window the
 * view first shows, they do not filter what is drawn. `open` is the event open in the pane and
 * `as` the entity it is read as (an id, or `everyone`, which is also what no `as` means). `dates`
 * and `ages` are the display choices the link was shared with.
 */
export const weaveQuerySchema = z
  .object({
    entities: entityListSchema,
    from: decimalStringSchema.optional(),
    to: decimalStringSchema.optional(),
    mode: comparisonModeSchema.default('lanes'),
    zoom: zoomSchema.optional(),
    ...weaveViewShape,
  })
  .refine(windowStartsBeforeEnd, windowError);

/**
 * The query of weave v2's page (M85), `/weaves/v2`. `entities` are the lives and `period` one
 * period event (the canvas shows whichever is given; with neither, the landing opens), and the
 * rest says where the view is, as on the weave. `since` and `until` (M93) are a range of years in
 * words ("1 AH", "622 CE", "44 BCE"), either of them left out: they are read with `readYearRange`,
 * not here, so words that are not a year are the page's notice and never a query that fails.
 * `everyone=1` (M94) lists every event of the period or years, whoever took part; it needs one of
 * them, which the page checks. `release` pins a published release. `zoom`, `mode`, `from` and `to` mean nothing in v2: they
 * are not read, so an address of the current weave opens whatever they hold.
 */
export const weavesV2QuerySchema = z.object({
  entities: entityListSchema.optional(),
  period: idSchema.optional(),
  since: z.string().optional(),
  until: z.string().optional(),
  everyone: z.literal('1').optional().catch(undefined),
  release: publishedReleaseParamSchema.optional(),
  ...weaveViewShape,
});

/**
 * The query of the "Compare with…" page: the lives in view, the lives picked to weave in
 * (`with`), the event the reader was at (so the weave can open there), and the zoom to keep.
 */
export const compareQuerySchema = z.object({
  entities: entityListSchema,
  with: entityListSchema.optional(),
  event: idSchema.optional(),
  zoom: zoomSchema.optional(),
});

/** The query of the Weaves page: the lives picked so far, as the weave itself names them. */
export const weavesQuerySchema = z.object({ entities: entityListSchema.optional() });

export const agesSchema = z.enum(displaySettingValues.ages);

/** The query of `GET /r/{release}/cross-section`; `ages` defaults to the reader default (lunar). */
export const crossSectionQuerySchema = z.object({
  entities: entityListSchema,
  at: crossSectionAtSchema,
  ages: agesSchema.default(defaultDisplaySettings.ages),
});

/** An event that definitely or possibly contains the cursor; the event is in `events`. */
export const crossSectionMembershipSchema = z.strictObject({
  eventId: idSchema,
  membership: membershipAnswerSchema.exclude(['not']),
});

/**
 * An age is the engine's bound on `E.start - birth` in seconds (ADR 0003 bounds, never clamped),
 * with the whole years it allows in the chosen year type, rounded outward. `years` is `null`
 * where the calendar has no reading of it (an age before birth, or past its range), and
 * `maxYears` is `null` when the age has no upper limit. The age is omitted (`null`) when no
 * bound exists.
 */
export const crossSectionAgeSchema = z.strictObject({
  seconds: numrangeBoundsSchema,
  years: z
    .strictObject({ minYears: z.int().min(0), maxYears: z.int().min(0).nullable() })
    .nullable(),
});

export const crossSectionEntrySchema = z.strictObject({
  entityId: idSchema,
  status: crossSectionStatusSchema,
  known: crossSectionKnownSchema,
  age: crossSectionAgeSchema.nullable(),
  /** The life's participations in the cursor event, as the engine lists its roles. */
  roles: z.array(participationSummarySchema),
  office: z.array(crossSectionMembershipSchema),
  residence: z.array(crossSectionMembershipSchema),
  era: z.array(crossSectionMembershipSchema),
});

/**
 * `GET /r/{release}/cross-section?entities=&at=&ages=` (plan 9.3): who was alive, their ages,
 * roles, offices, residences, and era at a cursor. The offices, residences, and periods an
 * entry names are listed once in `events`. When the cursor is a date and none of the lives
 * takes part in an event that may be on it, `nearest` has the closest events before (`above`)
 * and after (`below`) it, either of which may be `null`; otherwise `nearest` is `null`.
 */
export const crossSectionResponseSchema = z.strictObject({
  release: readReleaseSchema,
  at: nonBlankSchema,
  ages: agesSchema,
  entries: z.array(crossSectionEntrySchema),
  events: z.array(eventSummarySchema),
  nearest: z
    .strictObject({
      above: eventSummarySchema.nullable(),
      below: eventSummarySchema.nullable(),
    })
    .nullable(),
});
export type CrossSectionResponse = z.infer<typeof crossSectionResponseSchema>;

/** The longest search text a request may carry. */
export const MAX_SEARCH_LENGTH = 200;

/** `GET /r/{release}/search?q=`: the text searched for. A blank text finds nothing. */
export const searchQuerySchema = z.object({ q: z.string().max(MAX_SEARCH_LENGTH).default('') });

/** A piece of a snippet: plain text, or text the query matched (`findMatches`). */
export const snippetSegmentSchema = z.strictObject({ text: z.string(), match: z.boolean() });

/**
 * What a result offers next (plan 11.2, W11): reading a life or weaving it in, opening an event
 * or showing it in a weave, starting a reading path, or, for a place, searching for its name.
 * `href` is a page of the same release, carrying the query so the page can highlight it.
 */
export const searchStepSchema = z.strictObject({
  kind: z.enum(['read', 'weave-in', 'open', 'show-in-weave', 'start', 'find-events']),
  href: nonBlankSchema,
});

/** What a result matched, best first: the label itself, a word of a name, a name, only the text. */
export const matchLevelSchema = z.enum(['label', 'name-word', 'name', 'text']);
export type MatchLevel = z.infer<typeof matchLevelSchema>;

/** The five groups of the answer, in the order the page lists them when it has no better one. */
export const searchGroupKeySchema = z.enum(['lives', 'events', 'places', 'paths', 'passages']);
export type SearchGroupKey = z.infer<typeof searchGroupKeySchema>;

/**
 * One result. `level` is what it matched. `matchedName` is the form of the name the query matched
 * when it is not the label ("al-Ṣiddīq" for Abu Bakr), `matchedPart` the part of a person's name
 * that form is (the title, the lineage) when it is one, and `mentions` the name of a person the text mentions whose name or
 * alias matched when the text itself has no such words (an Arabic-script mention found by
 * "siddiq"). `snippet` is the original text around the match, empty when there is none to show.
 * `entityType`, `honorificKey` and `avatarKey` are set for lives (they pick the avatar), `size` for reading paths (their steps). `dates` are a life's
 * years or an event's dates, and `null` where the release has none (or the result has no date).
 */
export const searchResultSchema = z.strictObject({
  id: idSchema,
  label: nonBlankSchema,
  level: matchLevelSchema,
  entityType: entityTypeSchema.nullable(),
  honorificKey: z.string().nullable(),
  avatarKey: z.string().nullable(),
  size: z.int().min(0).nullable(),
  dates: dateWordsSchema.nullable(),
  matchedName: nonBlankSchema.nullable(),
  matchedPart: personNamePartSchema.nullable(),
  mentions: nonBlankSchema.nullable(),
  snippet: z.array(snippetSegmentSchema),
  steps: z.array(searchStepSchema).min(1).max(2),
});
export type SearchResult = z.infer<typeof searchResultSchema>;

/**
 * `GET /r/{release}/search?q=`: the answers in five groups, each best match first. `best` is the
 * result that matches best across the groups (a label or name match, never only the text), and
 * `order` the groups that have answers, those with a name match first.
 */
export const searchResponseSchema = z.strictObject({
  release: readReleaseSchema,
  query: z.string(),
  best: z.strictObject({ group: searchGroupKeySchema, id: idSchema }).nullable(),
  order: z.array(searchGroupKeySchema),
  lives: z.array(searchResultSchema),
  events: z.array(searchResultSchema),
  places: z.array(searchResultSchema),
  paths: z.array(searchResultSchema),
  /** Quran passages and hadith, found by reference, Arabic, translation, or the name of the surah or collection. */
  passages: z.array(searchResultSchema),
});
export type SearchResponse = z.infer<typeof searchResponseSchema>;
