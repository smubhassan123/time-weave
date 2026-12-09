import { z } from 'zod';

import { idSchema } from './primitives';
import {
  accountDocSchema,
  accountFieldSchema,
  fieldSchema,
  passageNoteFieldSchema,
  storyDocSchema,
  storyDocV1Schema,
  storyFieldSchema,
} from './rich-text';

/**
 * What the rich-text editor (M27) needs from the workspace besides the people it mentions: the
 * sources a citation can point at, the working copy the editor restores, and the request that
 * saves one. The server in `src/server/author` builds them and the browser's API utility parses
 * them with these schemas.
 */

/** A source a citation can point at (plan 7.9, "Citations"). */
export const sourceOptionSchema = z.strictObject({ id: idSchema, title: z.string() });
export type SourceOption = z.infer<typeof sourceOptionSchema>;

/**
 * A story's working copy (plan 7.9, "Saving and undo"), as the editor restores it. It exists
 * only while its text is newer than the saved version: writing a version deletes it.
 * `baseRevision` is the revision the text was started from.
 */
const baseRevision = { baseRevision: z.int().min(1).nullable() };
export const storyDraftSchema = fieldSchema(storyDocV1Schema, storyDocSchema, baseRevision);
export type StoryDraft = z.infer<typeof storyDraftSchema>;

/** A participation narrative's working copy: the same, for an account. */
export const accountDraftSchema = fieldSchema(accountDocSchema, accountDocSchema, baseRevision);
export type AccountDraft = z.infer<typeof accountDraftSchema>;

const workingCopyTargetSchema = z.enum([
  'entity',
  'event',
  'participation',
  'reading_path_item',
  'passage',
]);
const workingCopyBase = {
  targetType: workingCopyTargetSchema,
  targetId: idSchema,
  baseRevision: z.int().min(1).nullable(),
};

/**
 * `PUT /author/working-copies`: the text of one field of one record. The field says which
 * schema the document must match: a body is an event's story, an about is a person's (the same schema), a narrative is an account, a note is a passage's.
 */
export const workingCopyRequestSchema = z.discriminatedUnion('field', [
  z.strictObject({ ...workingCopyBase, field: z.literal('body'), value: storyFieldSchema }),
  z.strictObject({ ...workingCopyBase, field: z.literal('about'), value: storyFieldSchema }),
  z.strictObject({ ...workingCopyBase, field: z.literal('narrative'), value: accountFieldSchema }),
  z.strictObject({ ...workingCopyBase, field: z.literal('note'), value: passageNoteFieldSchema }),
]);
export type WorkingCopyRequest = z.infer<typeof workingCopyRequestSchema>;

/**
 * `POST /author/working-copies/drop`: forgets the kept text of one field of one record, when the
 * author discards what they typed and did not save (M83).
 */
export const workingCopyKeySchema = z.strictObject({
  targetType: workingCopyTargetSchema,
  targetId: idSchema,
  field: z.enum(['body', 'about', 'narrative', 'note']),
});
export type WorkingCopyKey = z.infer<typeof workingCopyKeySchema>;

export const workingCopyDroppedSchema = z.strictObject({ dropped: z.literal(true) });

export const workingCopySavedSchema = z.strictObject({ updatedAt: z.string() });
export type WorkingCopySaved = z.infer<typeof workingCopySavedSchema>;
