'use client';

import { useEffect, useMemo, useRef } from 'react';

import { DisplaySettingsButton } from '@/client/components/display-settings-button';
import { RichTextReferenceError } from '@/shared/editor';
import type { RichTextField, RichTextValue } from '@/shared/editor';
import { strings } from '@/shared/strings';

import styles from './rich-text-editor.module.css';
import { previewHtml } from './text-summary';
import type { TextWorld } from './text-summary';

const text = strings.richTextEditor.preview;

/** The draft as the public page's own renderer shows it, or `null` when it cannot be shown. */
function htmlOf(value: RichTextValue<RichTextField>, world: TextWorld): string | null {
  try {
    return previewHtml(value.doc, world);
  } catch (error) {
    if (error instanceof RichTextReferenceError) {
      return null;
    }
    throw error;
  }
}

/**
 * "Preview as a reader" (plan 7.9): the same `renderRichText` the public pages use, over the
 * draft, with the reader's display settings applied to it (the page's own switches). Links lead
 * nowhere from here.
 */
export function RichTextPreview({
  value,
  world,
}: {
  readonly value: RichTextValue<RichTextField> | null;
  readonly world: TextWorld;
}) {
  const body = useRef<HTMLDivElement>(null);
  const html = useMemo(() => (value === null ? '' : htmlOf(value, world)), [value, world]);

  // The renderer's output is the one string the public pages also put on the page: every
  // text and attribute in it is escaped there. Setting it in an effect keeps it out of React.
  useEffect(() => {
    const element = body.current;
    if (element === null) {
      return undefined;
    }
    element.innerHTML = html ?? '';
    // A link in the preview leads nowhere: the page it would open is not published.
    const stop = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a') !== null) {
        event.preventDefault();
      }
    };
    element.addEventListener('click', stop);
    return () => {
      element.removeEventListener('click', stop);
    };
  }, [html]);

  return (
    <div className={styles.previewFrame}>
      <div className={styles.previewBar}>
        <span>{text.note}</span>
        <DisplaySettingsButton shareable={false}>{text.settings}</DisplaySettingsButton>
      </div>
      {html === '' || html === null ? (
        <p className={styles.previewEmpty}>{html === null ? text.broken : text.empty}</p>
      ) : null}
      <div ref={body} className={styles.previewBody} hidden={html === '' || html === null} />
    </div>
  );
}
