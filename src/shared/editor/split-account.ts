import { Node, Slice } from '@tiptap/pm/model';

import { RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';
import type { AccountField } from '@/shared/model';

import { fieldOfEditorDoc } from './editor-field';
import { richTextSchemas } from './prosemirror-schemas';

/**
 * A stretch of an account in ProseMirror positions, as the editor's selection reports it: `from`
 * and `to` count the characters and mentions between them, and one for each paragraph start and
 * end.
 */
export interface TextRange {
  readonly from: number;
  readonly to: number;
}

export type AccountSplit =
  | {
      readonly ok: true;
      /** What was cut out, as an account of its own. */
      readonly moved: AccountField;
      /** What is left; `null` when nothing is. */
      readonly kept: AccountField | null;
    }
  | { readonly ok: false; readonly reason: 'nothing' | 'invalid' };

/**
 * Splits an account in two for "Make a sub-event" (plan 7.9, "Moving text into a sub-event"): the
 * text in `range` (all of it when there is none) and the text around it. Mentions, event links,
 * honorifics, and marks in what moves are carried over exactly as they are; nothing is rewritten.
 * Both parts are checked as accounts by the one rule that checks the editor's text, so a split
 * never produces a document the field would refuse, and an empty part is no account.
 */
export function splitAccount(account: AccountField, range: TextRange | null): AccountSplit {
  const doc = Node.fromJSON(richTextSchemas.account, account.doc);
  // The ends of the text: a selection of everything may start before the first paragraph.
  const from = Math.max(range?.from ?? 0, 1);
  const to = Math.min(range?.to ?? doc.content.size, doc.content.size - 1);
  if (from >= to) {
    return { ok: false, reason: 'nothing' };
  }
  if (!doc.resolve(from).parent.isTextblock || !doc.resolve(to).parent.isTextblock) {
    return { ok: false, reason: 'invalid' };
  }
  const moved = fieldOfEditorDoc('account', doc.cut(from, to).toJSON());
  const kept = fieldOfEditorDoc('account', doc.replace(from, to, Slice.empty).toJSON());
  if (moved === null) {
    return { ok: false, reason: 'nothing' };
  }
  if (!moved.ok || (kept !== null && !kept.ok)) {
    return { ok: false, reason: 'invalid' };
  }
  // A field is only valid at the current schema version, so the field is the version and its doc.
  const fieldOf = (value: { doc: AccountField['doc'] }): AccountField => ({
    schemaVersion: RICH_TEXT_SCHEMA_VERSION,
    doc: value.doc,
  });
  return {
    ok: true,
    moved: fieldOf(moved.value),
    kept: kept === null ? null : fieldOf(kept.value),
  };
}
