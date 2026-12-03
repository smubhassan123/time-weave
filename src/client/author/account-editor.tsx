'use client';

import { RichTextFieldEditor } from '@/client/components/rich-text-editor/rich-text-field-editor';
import type { RichTextFieldEditorProps } from '@/client/components/rich-text-editor/rich-text-field-editor';
import type { AccountField } from '@/shared/model';

/**
 * The account of a participant's part (W6t section 3): the rich-text editor with the narrative
 * tool set, bold, italic, people, event links, and honorifics. The record says what it is called
 * and where its working copy is kept; the editor does the rest.
 */
export function AccountEditor({
  onChange,
  ...editor
}: Omit<RichTextFieldEditorProps<'account'>, 'field' | 'value' | 'saved' | 'onChange'> & {
  readonly value: AccountField | null;
  readonly saved: AccountField | null;
  readonly onChange: (value: AccountField | null) => void;
}) {
  return (
    <RichTextFieldEditor
      field="account"
      {...editor}
      // The editor writes the current schema version, which is what a stored account holds.
      onChange={(next) => {
        onChange(next as AccountField | null);
      }}
    />
  );
}
