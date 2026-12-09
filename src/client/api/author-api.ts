import {
  assetResponseSchema,
  authorSessionResponseSchema,
  boundsResponseSchema,
  checkResponseSchema,
  deleteEntityResponseSchema,
  discardPreviewSchema,
  drawingResponseSchema,
  editResponseSchema,
  eventOrderResponseSchema,
  editSavedSchema,
  hadithCollectionSchema,
  importResponseSchema,
  pathTimingResponseSchema,
  publishResponseSchema,
  releaseVerificationSchema,
  uploadTicketSchema,
  workingCopyDroppedSchema,
  workingCopySavedSchema,
  type BoundsQuery,
  type DiscardQuery,
  type EventOrderQuery,
  type Drawing,
  type ImportRequest,
  type MarkAllReadyRequest,
  type NewHadithCollection,
  type PublishRequest,
  type UploadRequest,
  type WorkingCopyKey,
  type WorkingCopyRequest,
  type WorkspaceEdit,
} from '@/shared/model';

import { apiFetch } from './api-fetch';
import type { ApiResult } from './api-fetch';
import { announceWorkspaceChange } from './workspace-channel';

/**
 * A call that changes what the workspace holds: when it succeeds, every open preview is told
 * (M70). This is the one place a save announces itself; a new write goes through it too.
 */
async function written<T>(call: Promise<ApiResult<T>>): Promise<ApiResult<T>> {
  const result = await call;
  if (result.ok) {
    announceWorkspaceChange();
  }
  return result;
}

/** The query string that names an event (and an entity whose age is wanted): `?eventId=&entityId=`. */
const boundsQueryString = (query: BoundsQuery): string =>
  `?${new URLSearchParams({ eventId: query.eventId, ...(query.entityId === undefined ? {} : { entityId: query.entityId }) }).toString()}`;

/** What a save also asks for: the event's bounds (`?eventId=&entityId=`) or its order (`?order=`). */
const editQueryString = (options: {
  readonly bounds?: BoundsQuery;
  readonly order?: EventOrderQuery;
}): string =>
  options.bounds !== undefined
    ? boundsQueryString(options.bounds)
    : options.order !== undefined
      ? `?${new URLSearchParams({ order: options.order.eventId }).toString()}`
      : '';

/**
 * The author API's calls, each with its path and response schema stated once. Components use
 * these, never `apiFetch` with a path of their own.
 */
export const authorApi = {
  /** Answers only to the signed-in author: 200 for them, 401 or 403 for everyone else. */
  session: () =>
    apiFetch('/author/session', { method: 'GET', schema: authorSessionResponseSchema }),

  /** The restore check: can this release be rebuilt exactly from what the database holds? */
  verifyRelease: (number: number) =>
    apiFetch(`/author/releases/${String(number)}/verify`, {
      method: 'GET',
      schema: releaseVerificationSchema,
    }),

  /** The consistency of the workspace as it stands. */
  check: () => apiFetch('/author/check', { method: 'GET', schema: checkResponseSchema }),

  /**
   * Saves a batch of changes; answers with what changed and the check after it. `keepalive`
   * lets a save made as the page closes finish. With `bounds` (an editor that shows an event's
   * dates) or `order` (one that shows how its order was worked out) the answer
   * also holds that, from the same plan as the check, so the editor does not ask for it again.
   */
  saveEdit: (
    edit: WorkspaceEdit,
    options: {
      readonly keepalive?: boolean;
      readonly bounds?: BoundsQuery;
      readonly order?: EventOrderQuery;
    } = {},
  ) =>
    written(
      apiFetch(`/author/edits${editQueryString(options)}`, {
        method: 'POST',
        body: edit,
        schema: editResponseSchema,
        ...(options.keepalive === true ? { keepalive: true } : {}),
      }),
    ),

  /**
   * Saves a batch of changes and answers with what changed and no check: the workspace screen's
   * Draft/Ready toggle, which reads a check when it refreshes.
   */
  saveEditUnchecked: (edit: WorkspaceEdit) =>
    written(
      apiFetch('/author/edits/unchecked', { method: 'POST', body: edit, schema: editSavedSchema }),
    ),

  /**
   * Deletes an archived entity and its lifespan event for good. It cannot be undone, and it is
   * refused (409, with the reason as a detail) while the entity is not archived, a kept release
   * holds it, or another item's history refers to it. Answers with the check after it.
   */
  deleteEntity: (entityId: string) =>
    written(
      apiFetch(`/author/entities/${entityId}/delete`, {
        method: 'POST',
        schema: deleteEntityResponseSchema,
      }),
    ),

  /**
   * Marks every draft ready, or every draft of one type, as one edit that Undo reverses whole;
   * answers with the saved edit and no check.
   */
  markAllReady: (request: MarkAllReadyRequest) =>
    written(
      apiFetch('/author/edits/ready', {
        method: 'POST',
        body: request,
        schema: editSavedSchema,
      }),
    ),

  /**
   * Imports a JSON or CSV file as drafts (plan 7.8). A file with a bad row is data, not an error:
   * the report says nothing was written and lists each row to fix.
   */
  importFile: (request: ImportRequest) =>
    written(
      apiFetch('/author/imports', { method: 'POST', body: request, schema: importResponseSchema }),
    ),

  /** Keeps the editor's text for one field of one record. It never writes a version. */
  saveWorkingCopy: (copy: WorkingCopyRequest) =>
    apiFetch('/author/working-copies', {
      method: 'PUT',
      body: copy,
      schema: workingCopySavedSchema,
    }),

  /** Forgets the kept text of one field, when the author discards what they typed (M83). */
  dropWorkingCopy: (key: WorkingCopyKey) =>
    apiFetch('/author/working-copies/drop', {
      method: 'POST',
      body: key,
      schema: workingCopyDroppedSchema,
    }),

  /**
   * What "Discard changes" would do to an item: the release it goes back to, what differs, and the
   * parts put back or taken out. It writes nothing (M83).
   */
  discardPreview: (query: DiscardQuery) =>
    apiFetch(`/author/discard-preview?${new URLSearchParams(query).toString()}`, {
      method: 'GET',
      schema: discardPreviewSchema,
    }),

  /**
   * What the rules solve one event to (and one entity's age at it), as the next release would
   * word it, or why that cannot be said yet.
   */
  bounds: (query: BoundsQuery) =>
    apiFetch(`/author/bounds${boundsQueryString(query)}`, {
      method: 'GET',
      schema: boundsResponseSchema,
    }),

  /**
   * How the rules order one event against the events near it, and the rules that decide each
   * answer, or why that cannot be said yet.
   */
  eventOrder: (query: EventOrderQuery) =>
    apiFetch(`/author/event-order?${new URLSearchParams({ eventId: query.eventId }).toString()}`, {
      method: 'GET',
      schema: eventOrderResponseSchema,
    }),

  /**
   * What the rules solve every event of the next release to, so a reading path can date its
   * steps and say when one comes before the last in time.
   */
  pathTiming: () =>
    apiFetch('/author/path-timing', { method: 'GET', schema: pathTimingResponseSchema }),

  /** Adds a hadith collection a passage's reference can name (FU-189). */
  addHadithCollection: (collection: NewHadithCollection) =>
    written(
      apiFetch('/author/hadith-collections', {
        method: 'POST',
        body: collection,
        schema: hadithCollectionSchema,
      }),
    ),

  /** Starts an upload: the asset is made, and the answer says where to send the file. */
  startUpload: (request: UploadRequest) =>
    apiFetch('/author/assets', { method: 'POST', body: request, schema: uploadTicketSchema }),

  /** Checks the file that was sent, and makes it the asset (or rejects it). */
  verifyUpload: (assetId: string) =>
    written(
      apiFetch(`/author/assets/${assetId}/verify`, { method: 'POST', schema: assetResponseSchema }),
    ),

  /** Saves a drawing as a new asset. */
  saveDrawing: (drawing: Drawing) =>
    apiFetch('/author/drawings', {
      method: 'POST',
      body: { drawing },
      schema: assetResponseSchema,
    }),

  /** The strokes of a drawing made here, to edit it. */
  readDrawing: (assetId: string) =>
    apiFetch(`/author/assets/${assetId}/drawing`, { method: 'GET', schema: drawingResponseSchema }),

  /** Publishes the ready items. A blocked or failed publish is data (FU-30). */
  publish: (request: PublishRequest = {}) =>
    apiFetch('/author/releases', { method: 'POST', body: request, schema: publishResponseSchema }),
} as const;
