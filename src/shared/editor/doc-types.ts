import type { StoryField } from '@/shared/model';

/**
 * The parsed document of any field: an account or path note is a story with fewer tools, so one
 * set of types reads all of them. Widen these when a schema version adds a node.
 */
export type Doc = StoryField['doc'];
export type Block = Doc['content'][number];
export type ListItem = Extract<Block, { type: 'bulletList' }>['content'][number];
export type Inline = NonNullable<Extract<Block, { type: 'paragraph' }>['content']>[number];
