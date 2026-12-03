import type { AnyExtension } from '@tiptap/core';

import type { RichTextField } from '../extensions';
import type { MentionIndex, MentionTarget } from '../mention-match';

import { direction } from './direction';
import { honorificInput } from './honorific-input';
import type { HonorificInputOptions } from './honorific-input';
import { possibleMentions } from './possible-mentions';
import { shortcutsFor } from './shortcuts';

export { possibleMentionAt } from './possible-mentions';
export type { HonorificTable } from './honorific-input';

export interface BehaviorOptions extends HonorificInputOptions {
  /** The names plain text is compared with, or `null` for no "Make this a mention" hint. */
  readonly mentionIndex: () => MentionIndex<MentionTarget> | null;
}

/**
 * What the editor does beyond the schema of a field (`extensionsFor`): shortcuts, honorific
 * typing, mixed directions, and the mention hint. It is all plain ProseMirror and Tiptap, so
 * the same behaviors run wherever the editor does.
 */
export function behaviorsFor(field: RichTextField, options: BehaviorOptions): AnyExtension[] {
  return [
    shortcutsFor(field),
    honorificInput(options),
    direction,
    possibleMentions.configure({ getIndex: options.mentionIndex }),
  ];
}
