import { markAllAuthorReady } from '@/server/author';
import { authorRoute } from '@/server/http';
import { markAllReadyRequestSchema } from '@/shared/model';

// Marking hundreds of drafts ready is one edit written in one request (the reads are batched),
// so the platform must allow longer than its default. Next.js reads this as a literal.
export const maxDuration = 60;

/**
 * Marks every draft ready, or every draft of one type, as one edit that Undo reverses whole.
 * Answers with the saved edit and no check: the workspace screen that asks reads one when it
 * refreshes.
 */
export const POST = authorRoute({ body: markAllReadyRequestSchema }, ({ author, body }) =>
  markAllAuthorReady(author.db, body),
);
