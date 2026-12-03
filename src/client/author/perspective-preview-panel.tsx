'use client';

import { useEffect, useMemo, useRef } from 'react';

import { ArabicText } from '@/client/components/arabic-text';
import { DisplaySettingsButton } from '@/client/components/display-settings-button';
import { PartSection } from '@/client/components/reading-article';
import { RichText } from '@/client/components/rich-text';
import { previewHtmlOrNull } from '@/client/components/rich-text-editor/text-summary';
import type { TextWorld } from '@/client/components/rich-text-editor/text-summary';
import type { Doc } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { BoundsAge, BoundsDates } from './bounds-words';
import controls from './form-controls.module.css';
import type { PerspectivePreview } from './perspective-preview';
import styles from './perspective-preview.module.css';
import { useBounds } from './use-bounds';

const text = strings.author.event.editor.who.preview;

/** The text as the public page's renderer draws it; `null` for no text or text it cannot draw. */
function htmlOf(value: { readonly doc: Doc } | null, world: TextWorld): string | null {
  return value === null ? null : previewHtmlOrNull(value.doc, world);
}

/**
 * The event read as one of its participants, built from the draft on this page (plan 2.9,
 * "Perspective view"; W6t section 3). Everything is drawn by the public page's own pieces: the
 * part of the person leads, then the story every reader sees, then everyone else. Links lead
 * nowhere from here.
 */
export function PerspectivePreviewPanel({
  preview,
  eventId,
  world,
  onClose,
}: {
  readonly preview: PerspectivePreview;
  /** The saved event, whose dates and the person's age the rules give; `null` before the first save. */
  readonly eventId: string | null;
  readonly world: TextWorld;
  readonly onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const bounds = useBounds(eventId, preview.entityId);
  const name = preview.name === '' ? text.unnamed : preview.name;
  const parts = useMemo(
    () => preview.parts.map((part) => ({ part, html: htmlOf(part.narrative, world) })),
    [preview.parts, world],
  );
  const story = useMemo(() => htmlOf(preview.body, world), [preview.body, world]);

  // A link in the preview leads nowhere: the page it would open is not published.
  useEffect(() => {
    const element = root.current;
    if (element === null) {
      return undefined;
    }
    const stop = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a') !== null) {
        event.preventDefault();
      }
    };
    element.addEventListener('click', stop);
    return () => {
      element.removeEventListener('click', stop);
    };
  }, []);

  return (
    <section ref={root} className={styles.frame} aria-label={fillTemplate(text.heading, { name })}>
      <div className={styles.bar}>
        <h3 className={styles.heading}>{fillTemplate(text.heading, { name })}</h3>
        <span className={controls.actions}>
          <DisplaySettingsButton>{strings.richTextEditor.preview.settings}</DisplaySettingsButton>
          <button type="button" className={controls.pillButton} onClick={onClose}>
            {text.close}
          </button>
        </span>
      </div>
      {preview.title === '' ? null : (
        <p className={styles.eventTitle}>
          {preview.titleAr === null ? null : (
            <>
              <ArabicText>{preview.titleAr}</ArabicText>{' '}
            </>
          )}
          {preview.title}
        </p>
      )}
      {bounds === null ? null : (
        <p className={styles.note}>
          <BoundsDates bounds={bounds} /> <BoundsAge bounds={bounds} />
        </p>
      )}
      <p className={styles.note}>{fillTemplate(text.note, { name })}</p>

      {parts.length === 0 ? (
        <p className={styles.note}>{text.noPart}</p>
      ) : (
        parts.map(({ part, html }, index) => (
          <div key={part.participationId}>
            <PartSection
              index={index}
              part={{ roleLabel: part.roleLabel, headline: part.headline, narrativeHtml: html }}
            />
            {part.narrative === null && <p className={styles.note}>{text.noAccount}</p>}
            {part.narrative !== null && html === null && (
              <p className={styles.note}>{strings.richTextEditor.preview.broken}</p>
            )}
          </div>
        ))
      )}

      {preview.summary === null ? null : <p className={styles.summary}>{preview.summary}</p>}
      {story === null ? null : (
        <section>
          <h4 className={styles.label}>{strings.reading.event.heading}</h4>
          <RichText html={story} dropCap />
        </section>
      )}

      <section>
        <h4 className={styles.label}>{text.others}</h4>
        {preview.others.length === 0 ? (
          <p className={styles.note}>{text.noOthers}</p>
        ) : (
          <ul className={styles.others}>
            {preview.others.map((other) => (
              <li key={other.participationId}>
                {fillTemplate(text.other, {
                  name: other.name === '' ? text.unnamed : other.name,
                  role: other.roleLabel,
                })}
                {other.headline === null ? null : (
                  <span className={styles.headline}> · {other.headline}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
