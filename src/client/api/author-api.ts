import {
  authorSessionResponseSchema,
  checkResponseSchema,
  editResponseSchema,
  publishResponseSchema,
  workingCopySavedSchema,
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

  /** Keeps the editor's text for one field of one record. It never writes a version. */
  saveWorkingCopy: (copy: WorkingCopyRequest) =>
    apiFetch('/author/working-copies', {
      method: 'PUT',
      body: copy,
      schema: workingCopySavedSchema,
    }),

  /** Publishes the ready items. A blocked or failed publish is data (FU-30). */
  publish: () =>
    apiFetch('/author/releases', { method: 'POST', body: {}, schema: publishResponseSchema }),
} as const;
