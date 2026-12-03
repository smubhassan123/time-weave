'use client';

import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import type { NodeViewProps } from '@tiptap/react';
import { useContext, useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';

import { ArabicText } from '@/client/components/arabic-text';
import { honorificForms, honorifics } from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { EditorLookupContext } from './editor-lookup';
import { threadColor } from './people';
import styles from './rich-text-editor.module.css';

const text = strings.richTextEditor.node;

/** The class of a node's view, with the outline of a selected one. */
const marked = (base: string | undefined, selected: boolean): string | undefined =>
  selected ? [base, styles.chipSelected].join(' ') : base;

/** A mention: the name as a chip with the thread color, as the story reads in the editor. */
function MentionView({ node, selected }: NodeViewProps) {
  const { people } = useContext(EditorLookupContext);
  const entityId = String(node.attrs.entityId);
  const person = people.get(entityId);
  const honorific =
    person?.honorificKey === null || person?.honorificKey === undefined
      ? undefined
      : honorificForms[person.honorificKey];
  return (
    <NodeViewWrapper as="span" className={marked(styles.chip, selected)} data-type="entityMention">
      <span
        aria-hidden="true"
        className={styles.threadMark}
        data-shape={person?.entityType === 'person' ? 'person' : 'group'}
        data-draft={person?.readiness === 'draft' ? '' : undefined}
        style={{ '--mark': threadColor(entityId) } as CSSProperties}
      />
      {person === undefined ? text.unknownPerson : person.displayName}
      {honorific !== undefined && (
        <>
          {' '}
          <ArabicText>{honorific.ligature}</ArabicText>
        </>
      )}
    </NodeViewWrapper>
  );
}

/** An honorific the reader can switch: shown in its Arabic form, named for the author. */
function HonorificView({ node, selected }: NodeViewProps) {
  const key = String(node.attrs.key);
  const known = Object.hasOwn(honorifics, key) ? honorifics[key as keyof typeof honorifics] : null;
  const forms = honorificForms[key];
  return (
    <NodeViewWrapper
      as="span"
      className={marked(styles.honorific, selected)}
      data-type="honorific"
      title={fillTemplate(text.honorificLabel, { name: known?.label ?? text.unknownHonorific })}
    >
      {forms === undefined ? text.unknownHonorific : <ArabicText>{forms.ligature}</ArabicText>}
    </NodeViewWrapper>
  );
}

/** An inline citation marker: the source and where in it. */
function CitationView({ node, selected }: NodeViewProps) {
  const { sources } = useContext(EditorLookupContext);
  const source = sources.get(String(node.attrs.sourceId));
  const locator = typeof node.attrs.locator === 'string' ? node.attrs.locator : null;
  const label = [text.citation, source?.title ?? text.unknownSource, locator]
    .filter((part) => part !== null)
    .join(', ');
  return (
    <NodeViewWrapper
      as="sup"
      className={marked(styles.citation, selected)}
      data-type="citation"
      aria-label={label}
      title={label}
    >
      [{source?.title ?? text.unknownSource}
      {locator === null ? '' : `, ${locator}`}]
    </NodeViewWrapper>
  );
}

/** A blank field is no field: the stored attribute is `null`, never an empty string. */
const orNull = (value: string): string | null => (value.trim() === '' ? null : value);

/** A quotation: the translation, the original in Arabic script, and a reference as text. */
function QuotationView({ node, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const { sources } = useContext(EditorLookupContext);
  const translation = useRef<HTMLTextAreaElement>(null);
  const {
    translation: said,
    original,
    reference,
  } = node.attrs as {
    translation: string;
    original: string | null;
    reference: { text?: string; sourceId?: string } | null;
  };
  const linked = reference?.sourceId === undefined ? undefined : sources.get(reference.sourceId);

  // A quotation just made with `>` waits for its translation.
  useEffect(() => {
    if (said === '') {
      translation.current?.focus();
    }
  }, [said]);

  return (
    <NodeViewWrapper
      as="figure"
      className={marked(styles.quotation, selected)}
      data-type="quotation"
    >
      <span className={styles.quotationHeading}>{text.quotation.heading}</span>
      <label className={styles.quotationField}>
        <span>{text.quotation.translation}</span>
        <textarea
          ref={translation}
          rows={2}
          value={said}
          placeholder={text.quotation.translationPlaceholder}
          onChange={(event) => {
            updateAttributes({ translation: event.target.value });
          }}
        />
      </label>
      <label className={styles.quotationField}>
        <span>{text.quotation.original}</span>
        <textarea
          rows={2}
          dir="rtl"
          lang="ar"
          className={styles.quotationOriginal}
          value={original ?? ''}
          onChange={(event) => {
            updateAttributes({ original: orNull(event.target.value) });
          }}
        />
      </label>
      <label className={styles.quotationField}>
        <span>{text.quotation.reference}</span>
        {linked === undefined ? (
          <input
            type="text"
            value={reference?.text ?? ''}
            placeholder={text.quotation.referencePlaceholder}
            onKeyDown={(event) => {
              // Enter here must not save the record's form.
              if (event.key === 'Enter') {
                event.preventDefault();
              }
            }}
            onChange={(event) => {
              const next = orNull(event.target.value);
              updateAttributes({ reference: next === null ? null : { text: next } });
            }}
          />
        ) : (
          <span className={styles.quotationLinked}>{linked.title}</span>
        )}
      </label>
      <button type="button" className={styles.quotationRemove} onClick={deleteNode}>
        {text.quotation.remove}
      </button>
    </NodeViewWrapper>
  );
}

/** 4:12 for 252 seconds into a video. */
function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** An image the story already holds. Adding and editing images belongs to the media tools. */
function ImageView({ node, selected }: NodeViewProps) {
  const caption = typeof node.attrs.caption === 'string' ? node.attrs.caption : null;
  return (
    <NodeViewWrapper as="figure" className={marked(styles.media, selected)} data-type="image">
      <strong>{text.image}</strong>
      {caption !== null && <span>{caption}</span>}
      <span className={styles.mediaNote}>{text.imageNote}</span>
    </NodeViewWrapper>
  );
}

/** A video the story already holds: where it plays from and to. */
function VideoView({ node, selected }: NodeViewProps) {
  const start = Number(node.attrs.start);
  const end = node.attrs.end === null ? null : Number(node.attrs.end);
  return (
    <NodeViewWrapper as="figure" className={marked(styles.media, selected)} data-type="video">
      <strong>{text.video}</strong>
      <span>
        {end === null
          ? fillTemplate(text.videoFrom, { start: clock(start) })
          : fillTemplate(text.videoSpan, { start: clock(start), end: clock(end) })}
      </span>
    </NodeViewWrapper>
  );
}

/** Every node that is more than text, and the view that shows it in the editor. */
export const NODE_VIEWS = {
  entityMention: ReactNodeViewRenderer(MentionView),
  honorific: ReactNodeViewRenderer(HonorificView),
  citation: ReactNodeViewRenderer(CitationView),
  quotation: ReactNodeViewRenderer(QuotationView),
  image: ReactNodeViewRenderer(ImageView),
  video: ReactNodeViewRenderer(VideoView),
} as const;
