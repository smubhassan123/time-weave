import { z } from 'zod';

import { idSchema, identifierSchema, nonBlankSchema } from './primitives';

/**
 * Stored ProseMirror JSON for each rich-text field (plan 7.9 and 7.10). Structure only: the
 * Tiptap schema, the validation service, the derived search copies, and the renderer belong to
 * the editor module (M26), which builds its ProseMirror schema from {@link RICH_TEXT_FIELDS}.
 *
 * Names, honorifics, and URLs are never stored in the text: mentions and links hold ids and
 * keys. There is no link mark, so an outside link cannot be stored. Every object is strict, so
 * an unknown node, mark, or attribute is rejected.
 */

/**
 * Bump when a node or mark is added. A retained release may still use an older version, so the
 * model reads every version it has had (`fieldSchema`), and new saves use this one.
 * Version 2 (M54): a quotation may point at a passage (`passageId`).
 */
export const RICH_TEXT_SCHEMA_VERSION = 2;

const NODE = {
  doc: 'doc',
  text: 'text',
  paragraph: 'paragraph',
  heading: 'heading',
  bulletList: 'bulletList',
  orderedList: 'orderedList',
  listItem: 'listItem',
  entityMention: 'entityMention',
  honorific: 'honorific',
  quotation: 'quotation',
  image: 'image',
  video: 'video',
  citation: 'citation',
} as const;

const MARK = { bold: 'bold', italic: 'italic', eventRef: 'eventRef' } as const;

const SHORT_NODES = [
  NODE.doc,
  NODE.text,
  NODE.paragraph,
  NODE.entityMention,
  NODE.honorific,
] as const;
const SHORT_MARKS = [MARK.bold, MARK.italic, MARK.eventRef] as const;

/** What the long fields allow: an event's story and a person's About. */
const LONG_FIELD = {
  nodes: [
    ...SHORT_NODES,
    NODE.heading,
    NODE.bulletList,
    NODE.orderedList,
    NODE.listItem,
    NODE.quotation,
    NODE.image,
    NODE.video,
    NODE.citation,
  ],
  marks: SHORT_MARKS,
} as const;

/**
 * The nodes and marks each field allows. An account and a path note stay short: no headings,
 * lists, media, or quotations.
 */
export const RICH_TEXT_FIELDS = {
  /** An event's story. */
  story: LONG_FIELD,
  /** A person's About: the same tools as a story, under its own key. */
  about: LONG_FIELD,
  account: { nodes: SHORT_NODES, marks: SHORT_MARKS },
  pathNote: { nodes: SHORT_NODES, marks: SHORT_MARKS },
  /** A passage's note: short, like an account. */
  passage: { nodes: SHORT_NODES, marks: SHORT_MARKS },
} as const;

const boldMarkSchema = z.strictObject({ type: z.literal(MARK.bold) });
const italicMarkSchema = z.strictObject({ type: z.literal(MARK.italic) });
const eventRefMarkSchema = z.strictObject({
  type: z.literal(MARK.eventRef),
  attrs: z.strictObject({ eventId: idSchema }),
});
const markSchema = z.discriminatedUnion('type', [
  boldMarkSchema,
  italicMarkSchema,
  eventRefMarkSchema,
]);

const textNodeSchema = z.strictObject({
  type: z.literal(NODE.text),
  text: z.string().min(1),
  marks: z.array(markSchema).optional(),
});
const entityMentionNodeSchema = z.strictObject({
  type: z.literal(NODE.entityMention),
  attrs: z.strictObject({ entityId: idSchema }),
});
const honorificNodeSchema = z.strictObject({
  type: z.literal(NODE.honorific),
  attrs: z.strictObject({ key: identifierSchema }),
});
const citationNodeSchema = z.strictObject({
  type: z.literal(NODE.citation),
  attrs: z.strictObject({ sourceId: idSchema, locator: nonBlankSchema.nullish() }),
});

const shortInlineSchema = z.discriminatedUnion('type', [
  textNodeSchema,
  entityMentionNodeSchema,
  honorificNodeSchema,
]);
const storyInlineSchema = z.discriminatedUnion('type', [
  textNodeSchema,
  entityMentionNodeSchema,
  honorificNodeSchema,
  citationNodeSchema,
]);

const shortParagraphSchema = z.strictObject({
  type: z.literal(NODE.paragraph),
  content: z.array(shortInlineSchema).optional(),
});
const storyParagraphSchema = z.strictObject({
  type: z.literal(NODE.paragraph),
  content: z.array(storyInlineSchema).optional(),
});

/** Section heading (level 2) and subheading (level 3), typed as `##` and `###`. */
const headingNodeSchema = z.strictObject({
  type: z.literal(NODE.heading),
  attrs: z.strictObject({ level: z.union([z.literal(2), z.literal(3)]) }),
  content: z.array(storyInlineSchema).optional(),
});

const listItemNodeSchema = z.strictObject({
  type: z.literal(NODE.listItem),
  content: z.array(storyParagraphSchema).min(1),
});
const bulletListNodeSchema = z.strictObject({
  type: z.literal(NODE.bulletList),
  content: z.array(listItemNodeSchema).min(1),
});
const orderedListNodeSchema = z.strictObject({
  type: z.literal(NODE.orderedList),
  content: z.array(listItemNodeSchema).min(1),
});

const quotationAttributes = {
  translation: nonBlankSchema,
  original: nonBlankSchema.nullish(),
  reference: z
    .union([z.strictObject({ text: nonBlankSchema }), z.strictObject({ sourceId: idSchema })])
    .nullish(),
};

/** Version 1: free text only. */
const quotationNodeV1Schema = z.strictObject({
  type: z.literal(NODE.quotation),
  attrs: z.strictObject(quotationAttributes),
});

/**
 * Version 2: a quotation may also say which passage it was taken from. The text, Arabic and
 * reference are a snapshot of the passage when it was chosen; the renderer reads only them.
 */
const quotationNodeSchema = z.strictObject({
  type: z.literal(NODE.quotation),
  attrs: z.strictObject({ ...quotationAttributes, passageId: idSchema.nullish() }),
});

/** Image classifications of plan 7.9; the same list is a database check on `event_assets`. */
export const imageClassificationSchema = z.enum([
  'map',
  'place',
  'manuscript',
  'calligraphy',
  'object',
  'photograph_of_person',
]);
export type ImageClassification = z.infer<typeof imageClassificationSchema>;

const imageNodeSchema = z.strictObject({
  type: z.literal(NODE.image),
  attrs: z.strictObject({
    assetId: idSchema,
    caption: nonBlankSchema.nullish(),
    classification: imageClassificationSchema.nullish(),
    width: z.enum(['column', 'full']),
  }),
});

/** Start and end are seconds into the video, not points on the time axis. */
const videoNodeSchema = z.strictObject({
  type: z.literal(NODE.video),
  attrs: z
    .strictObject({
      provider: z.enum(['youtube']),
      videoId: z.string().regex(/^[A-Za-z0-9_-]+$/),
      start: z.int().min(0),
      end: z.int().min(0).nullish(),
    })
    .refine((video) => video.end === null || video.end === undefined || video.end > video.start, {
      error: 'The end of a video span must be after its start',
      path: ['end'],
    }),
});

const storyBlockSchemas = [
  storyParagraphSchema,
  headingNodeSchema,
  bulletListNodeSchema,
  orderedListNodeSchema,
  imageNodeSchema,
  videoNodeSchema,
] as const;

export const storyDocV1Schema = z.strictObject({
  type: z.literal(NODE.doc),
  content: z
    .array(z.discriminatedUnion('type', [...storyBlockSchemas, quotationNodeV1Schema]))
    .min(1),
});
/** A story's document as new saves write it (the current schema version). */
export const storyDocSchema = z.strictObject({
  type: z.literal(NODE.doc),
  content: z
    .array(z.discriminatedUnion('type', [...storyBlockSchemas, quotationNodeSchema]))
    .min(1),
});
export const accountDocSchema = z.strictObject({
  type: z.literal(NODE.doc),
  content: z.array(shortParagraphSchema).min(1),
});

/**
 * A document with the schema version it was validated against (`body` plus `body_schema_version`,
 * or `about` plus `about_schema_version`). Every version the model has had is read; `v1` and `v2`
 * are the document schemas of versions 1 and 2.
 */
export function fieldSchema<
  V1 extends z.ZodType,
  V2 extends z.ZodType,
  Extra extends z.ZodRawShape,
>(v1: V1, v2: V2, extra: Extra) {
  return z.discriminatedUnion('schemaVersion', [
    z.strictObject({ schemaVersion: z.literal(1), doc: v1, ...extra }),
    z.strictObject({ schemaVersion: z.literal(2), doc: v2, ...extra }),
  ]);
}

/** An event's story and an entity's About. */
export const storyFieldSchema = fieldSchema(storyDocV1Schema, storyDocSchema, {});
/** A participation narrative. */
export const accountFieldSchema = fieldSchema(accountDocSchema, accountDocSchema, {});
/** A reading-path item note: the same tools as an account. */
export const pathNoteFieldSchema = accountFieldSchema;

/** A passage's note: the same tools as an account. */
export const passageNoteFieldSchema = accountFieldSchema;

export type StoryField = z.infer<typeof storyFieldSchema>;
export type AccountField = z.infer<typeof accountFieldSchema>;
export type PathNoteField = z.infer<typeof pathNoteFieldSchema>;
export type PassageNoteField = z.infer<typeof passageNoteFieldSchema>;
