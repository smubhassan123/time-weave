'use client';

import { useEditorState } from '@tiptap/react';
import type { Editor } from '@tiptap/react';

import { containsHonorific } from '@/shared/conventions';
import { possibleMentionAt } from '@/shared/editor';
import type { PossibleMention } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import type { SimilarEntityCandidate } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './rich-text-editor.module.css';
import { insertMention } from './suggestions';

const text = strings.richTextEditor;

/**
 * The quiet lines under the writing surface: the offer to make plain text a mention when the
 * caret is in a name the editor knows (never done on its own), and the note that an honorific
 * typed as plain letters will not follow a reader's settings.
 */
export function EditorNotices({
  editor,
  people,
}: {
  readonly editor: Editor;
  readonly people: ReadonlyMap<string, SimilarEntityCandidate>;
}) {
  const { mention, literal } = useEditorState({
    editor,
    selector: ({ editor: current }): { mention: PossibleMention | null; literal: boolean } => ({
      mention: possibleMentionAt(current.state, current.state.selection.from),
      literal: containsHonorific(current.getText()),
    }),
  });
  const name = mention === null ? undefined : people.get(mention.id)?.displayName;
  return (
    <>
      {mention !== null && name !== undefined && (
        <div className={styles.mentionHint} role="status">
          <span>{fillTemplate(text.mention.note, { name })}</span>
          <button
            type="button"
            className={styles.panelButton}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              insertMention(editor, { from: mention.from, to: mention.to }, mention.id, false);
            }}
          >
            {fillTemplate(text.mention.make, { name })}
          </button>
        </div>
      )}
      {literal && <p className={styles.warning}>{text.literalHonorific}</p>}
    </>
  );
}
