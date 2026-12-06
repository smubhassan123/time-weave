import { accountDocSchema, storyDocSchema, storyDocV1Schema } from '@/shared/model';

/**
 * The document schema of every field for each rich-text schema version, keyed by version. A
 * retained release may use an old version, so an entry is never removed. A new node or mark
 * bumps `RICH_TEXT_SCHEMA_VERSION` in the model and adds an entry here beside the old ones. The
 * model's field schemas (`fieldSchema`) read the same versions, which a test holds together.
 *
 * - 1: the first schemas.
 * - 2 (M54): a quotation may carry `passageId`, the passage it was taken from.
 */
export const RICH_TEXT_DOC_SCHEMAS = {
  1: {
    story: storyDocV1Schema,
    about: storyDocV1Schema,
    account: accountDocSchema,
    pathNote: accountDocSchema,
    passage: accountDocSchema,
  },
  2: {
    story: storyDocSchema,
    about: storyDocSchema,
    account: accountDocSchema,
    pathNote: accountDocSchema,
    passage: accountDocSchema,
  },
} as const;

export type RegisteredVersion = keyof typeof RICH_TEXT_DOC_SCHEMAS;

export function isRegisteredVersion(version: number): version is RegisteredVersion {
  return Object.hasOwn(RICH_TEXT_DOC_SCHEMAS, version);
}
