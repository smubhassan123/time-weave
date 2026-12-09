import 'server-only';

/**
 * What the author API's routes (`src/app/author/*`) call (M23, plan 9.5). Each function takes
 * the session-bound client of the signed-in author and answers with what the response schema in
 * `src/shared/model/author-api.ts` describes.
 */
export {
  authorAssetDeps,
  readAssetFile,
  readDrawing,
  saveDrawing,
  startUpload,
  verifyUpload,
} from './assets';
export { readAuthorBounds, readAuthorPathTiming } from './bounds';
export { checkAuthorWorkspace } from './check';
export { readAuthorEventOrder } from './event-order';
export {
  listAuthorArchivedEntities,
  listAuthorEntities,
  listAuthorEntityCandidates,
  loadAuthorEntityEditor,
} from './entities';
export { loadAuthorEntityEvents } from './entity-events';
export { listAuthorEvents, loadAuthorEventEditor } from './events';
export { deleteAuthorEntity } from './delete-entity';
export { previewAuthorDiscard } from './discard';
export { saveAuthorEdit, saveAuthorEditUnchecked } from './edit';
export { addAuthorHadithCollection, loadAuthorPassageEditor } from './passages';
export { listAuthorPassages } from './passage-catalog';
export { listAuthorPaths, loadAuthorComparisonEditor, loadAuthorPathEditor } from './paths';
export { importAuthorFile } from './import';
export { markAllAuthorReady } from './mark-all-ready';
export { loadAuthorOverview } from './overview';
export { listAuthorSourceOptions } from './source-options';
export { listAuthorSources, loadAuthorSourceEditor } from './sources';
export { dropAuthorWorkingCopy, saveAuthorWorkingCopy } from './working-copies';
export { getPublishOperation } from './operations';
export { publishAsAuthor } from './publish';
export { listPublishedReleases } from './releases';
export { verifyAuthorRelease } from './verify';
