import {
  authorSessionResponseSchema,
  boundsResponseSchema,
  checkResponseSchema,
  editResponseSchema,
  importResponseSchema,
  pathTimingResponseSchema,
  publishResponseSchema,
  workingCopySavedSchema,
  type BoundsQuery,
  type ImportRequest,
  type PublishRequest,
  type WorkingCopyRequest,
  type WorkspaceEdit,
} from '@/shared/model';

import { apiFetch } from './api-fetch';

/**
 * The author API's calls, each with its path and response schema stated once. Components use
 * these, never `apiFetch` with a path of their own.
 */
export const authorApi = {
  /** Answers only to the signed-in author: 200 for them, 401 or 403 for everyone else. */
  session: () =>
    apiFetch('/author/session', { method: 'GET', schema: authorSessionResponseSchema }),

  /** The consistency of the workspace as it stands. */
  check: () => apiFetch('/author/check', { method: 'GET', schema: checkResponseSchema }),

  /**
   * Saves a batch of changes; answers with what changed and the check after it. `keepalive`
   * lets a save made as the page closes finish.
   */
  saveEdit: (edit: WorkspaceEdit, options: { readonly keepalive?: boolean } = {}) =>
    apiFetch('/author/edits', {
      method: 'POST',
      body: edit,
      schema: editResponseSchema,
      ...(options.keepalive === true ? { keepalive: true } : {}),
    }),

  /**
   * Imports a JSON or CSV file as drafts (plan 7.8). A file with a bad row is data, not an error:
   * the report says nothing was written and lists each row to fix.
   */
  importFile: (request: ImportRequest) =>
    apiFetch('/author/imports', { method: 'POST', body: request, schema: importResponseSchema }),

  /** Keeps the editor's text for one field of one record. It never writes a version. */
  saveWorkingCopy: (copy: WorkingCopyRequest) =>
    apiFetch('/author/working-copies', {
      method: 'PUT',
      body: copy,
      schema: workingCopySavedSchema,
    }),

  /**
   * What the rules solve one event to (and one entity's age at it), as the next release would
   * word it, or why that cannot be said yet.
   */
  bounds: (query: BoundsQuery) =>
    apiFetch(
      `/author/bounds?${new URLSearchParams({ eventId: query.eventId, ...(query.entityId === undefined ? {} : { entityId: query.entityId }) }).toString()}`,
      { method: 'GET', schema: boundsResponseSchema },
    ),

  /**
   * What the rules solve every event of the next release to, so a reading path can date its
   * steps and say when one comes before the last in time.
   */
  pathTiming: () =>
    apiFetch('/author/path-timing', { method: 'GET', schema: pathTimingResponseSchema }),

  /** Publishes the ready items. A blocked or failed publish is data (FU-30). */
  publish: (request: PublishRequest = {}) =>
    apiFetch('/author/releases', { method: 'POST', body: request, schema: publishResponseSchema }),
} as const;
