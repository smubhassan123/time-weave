'use client';

import { RichTextFieldEditor } from '@/client/components/rich-text-editor/rich-text-field-editor';
import type { RichTextFieldEditorProps } from '@/client/components/rich-text-editor/rich-text-field-editor';
import type { StoryField } from '@/shared/model';

import controls from './form-controls.module.css';

/**
 * The story of a record (W6t section 4): the story editor in a section of the form. The record
 * says what it is called and where its working copy is kept; the editor does the rest.
 */
export function StorySection({
  id,
  title,
  error,
  onChange,
  ...editor
}: Omit<RichTextFieldEditorProps<'story'>, 'field' | 'label' | 'value' | 'saved' | 'onChange'> & {
  readonly id: string;
  readonly value: StoryField | null;
  readonly saved: StoryField | null;
  readonly onChange: (value: StoryField | null) => void;
  readonly title: string;
  /** Why the last attempt to add a person failed, if it did. */
  readonly error: string | null;
}) {
  return (
    <section aria-labelledby={id} className={controls.card}>
      <h2 id={id} className={controls.sectionTitle}>
        {title}
      </h2>
      <RichTextFieldEditor
        field="story"
        label={title}
        {...editor}
        // The editor writes the current schema version, which is what a stored story holds.
        onChange={(next) => {
          onChange(next as StoryField | null);
        }}
      />
      {error !== null && (
        <p role="alert" className={controls.note}>
          {error}
        </p>
      )}
    </section>
  );
}
