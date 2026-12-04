'use client';

import { RichTextFieldEditor } from '@/client/components/rich-text-editor/rich-text-field-editor';
import type { RichTextFieldEditorProps } from '@/client/components/rich-text-editor/rich-text-field-editor';
import type { PathNoteField } from '@/shared/model';

/**
 * The note of a reading-path step (plan 7.9): the rich-text editor with the path-note tool set,
 * bold, italic, people, event links, and honorifics. The step says what it is called and where
 * its working copy is kept; the editor does the rest.
 */
export function PathNoteEditor({
  onChange,
  ...editor
}: Omit<RichTextFieldEditorProps<'pathNote'>, 'field' | 'value' | 'saved' | 'onChange'> & {
  readonly value: PathNoteField | null;
  readonly saved: PathNoteField | null;
  readonly onChange: (value: PathNoteField | null) => void;
}) {
  return (
    <RichTextFieldEditor
      field="pathNote"
      {...editor}
      // The editor writes the current schema version, which is what a stored note holds.
      onChange={(next) => {
        onChange(next as PathNoteField | null);
      }}
    />
  );
}
