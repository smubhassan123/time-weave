import 'server-only';

import { createRepositories } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { WorkspaceEditError } from '@/server/workspace';
import { fillTemplate } from '@/shared/helpers';
import { importResponseSchema } from '@/shared/model';
import type { ImportRequest, ImportResponse, ImportRowError } from '@/shared/model';
import { strings } from '@/shared/strings';

import { saveEditFrom } from '../edit';

import { planImport } from './plan';
import type { Plan } from './plan';
import { readImportFile } from './read-file';
import { loadWorld } from './world';

const none = {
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
};

const rejected = (request: ImportRequest, errors: readonly ImportRowError[]): ImportResponse =>
  importResponseSchema.parse({
    fileName: request.fileName,
    status: 'rejected',
    added: none,
    updated: none,
    unchanged: none,
    errors,
    warnings: [],
    flagged: [],
    events: [],
    draft: null,
    editId: null,
    check: null,
  });

/**
 * The rows a refused edit is about. The workspace names each problem by record, so each is put
 * back on the row that produced that record; one about a record no row made (a source an
 * update cites that was archived since, say) is about the file, and says which record.
 */
function refusedRows(plan: Plan, error: WorkspaceEditError): ImportRowError[] {
  return error.problems.map(({ type, id, reason }) => {
    const where = plan.origins.get(`${type}:${id}`);
    return where === undefined
      ? { section: null, row: null, column: null, message: `${type} ${id}: ${reason}` }
      : { section: where.section, row: where.row, column: null, message: reason };
  });
}

/**
 * `POST /author/imports` (plan 7.8): reads the file, works out what it changes against the
 * workspace, and saves the changes as one workspace edit, so they are written together or not at
 * all and go through the checks every edit goes through. A file with any row error writes
 * nothing; so does an edit the workspace refuses, and its problems come back on their rows. A
 * file that says what the workspace already says writes nothing either. `newId` allocates the id of each new record.
 *
 * A preview (`request.preview`) does all of this but the save, and answers `previewed` with what
 * the import would do. A preview of a markdown file with one event also answers that event as a
 * draft for the new event form, with the names the workspace could not match left for the author
 * (M58); a file of several events, or imported for real, holds them to the same rules as any other.
 */
export async function importFrom(
  repos: Repositories,
  request: ImportRequest,
  newId: () => string,
): Promise<ImportResponse> {
  const file = readImportFile(request);
  if (file.errors.length > 0) {
    return rejected(request, file.errors);
  }
  const preview = request.preview === true;
  const asDraft = preview && request.format === 'markdown' && file.records.events.length === 1;
  const plan = planImport(file.records, await loadWorld(repos), newId, { draft: asDraft });
  if (plan.errors.length > 0) {
    return rejected(request, plan.errors);
  }
  const { added, updated, unchanged, warnings, flagged, events } = plan;
  const [only] = events;
  const response = {
    fileName: request.fileName,
    added,
    updated,
    unchanged,
    errors: [],
    warnings,
    flagged,
    events,
    draft:
      asDraft && only?.outcome === 'added'
        ? {
            eventId: only.eventId,
            slug: only.slug,
            operations: plan.operations,
            people: plan.unmatched.people,
            place: plan.unmatched.place,
          }
        : null,
  };
  if (plan.operations.length === 0) {
    return importResponseSchema.parse({
      ...response,
      status: 'unchanged',
      editId: null,
      check: null,
    });
  }
  if (preview) {
    return importResponseSchema.parse({
      ...response,
      status: 'previewed',
      editId: null,
      check: null,
    });
  }
  const saved = await saveEditFrom(repos, {
    summary: fillTemplate(strings.author.workspace.import.summary, { file: request.fileName }),
    operations: [...plan.operations],
  }).catch((error: unknown) => {
    if (error instanceof WorkspaceEditError) {
      return error;
    }
    throw error;
  });
  if (saved instanceof WorkspaceEditError) {
    return rejected(request, refusedRows(plan, saved));
  }
  return importResponseSchema.parse({
    ...response,
    status: 'imported',
    editId: saved.edit.editId,
    check: saved.check,
  });
}

/** The service the route calls: the author's own session, and uuids from the platform. */
export function importAuthorFile(
  db: SessionClient,
  request: ImportRequest,
): Promise<ImportResponse> {
  return importFrom(createRepositories(db), request, () => crypto.randomUUID());
}
